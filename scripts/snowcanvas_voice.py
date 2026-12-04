import os
#!/usr/bin/env python3
"""SnowCanvas HD voice pre-bake (runs on your Mac only).

Reads the ElevenLabs key from the macOS keychain (service 'cortex_elevenlabs') at runtime —
the key is never written to disk, the app, Snowflake or any skill. Generates dual-voice MP3s
(Adam + Bella) for a deck's narration script and uploads ONLY the audio to
{{DB_NAME}}.PUBLIC.SNOWCANVAS_AUDIO. The app then plays HD voice instead of browser voices.

Usage:  python3 snowcanvas_voice.py            # all decks without HD audio
        python3 snowcanvas_voice.py <deck_id>  # one deck
"""
import base64, json, subprocess, sys, urllib.request
import snowflake.connector

VOICES = {0: "pNInz6obpgDQGcFmaJgB", 1: "EXAVITQu4vr4xnSDxMaL"}  # Adam (stock), Bella
MODEL = "eleven_multilingual_v2"

def key() -> str:
    return subprocess.check_output(["security", "find-generic-password", "-s", "cortex_elevenlabs", "-w"]).decode().strip()

def tts(k: str, text: str, voice: str) -> str:
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{voice}", method="POST",
        headers={"xi-api-key": k, "Content-Type": "application/json", "Accept": "audio/mpeg"},
        data=json.dumps({"text": text, "model_id": MODEL, "voice_settings": {"stability": 0.5, "similarity_boost": 0.75, "style": 0.3}}).encode())
    return base64.b64encode(urllib.request.urlopen(req, timeout=120).read()).decode()

def main():
    con = snowflake.connector.connect(connection_name=os.environ.get("SNOWFLAKE_CONNECTION_NAME", "default"))
    cur = con.cursor()
    if len(sys.argv) > 1:
        cur.execute("SELECT ID, TITLE, SPEC FROM {{DB_NAME}}.PUBLIC.SNOWCANVAS_DECKS WHERE ID = %s", (sys.argv[1],))
    else:
        cur.execute("SELECT d.ID, d.TITLE, d.SPEC FROM {{DB_NAME}}.PUBLIC.SNOWCANVAS_DECKS d WHERE NOT EXISTS (SELECT 1 FROM {{DB_NAME}}.PUBLIC.SNOWCANVAS_AUDIO a WHERE a.DECK_ID = d.ID)")
    decks = cur.fetchall()
    if not decks: print("Nothing to voice."); return
    k = key()
    for deck_id, title, spec in decks:
        spec = json.loads(spec) if isinstance(spec, str) else spec
        print(f"Voicing {title} ({deck_id})")
        cur.execute("DELETE FROM {{DB_NAME}}.PUBLIC.SNOWCANVAS_AUDIO WHERE DECK_ID = %s", (deck_id,))
        for si, slide in enumerate(spec.get("slides", [])):
            for ci, ch in enumerate(slide.get("script") or []):
                v = 1 if ch.get("v") == 1 else 0
                b64 = tts(k, ch.get("t", ""), VOICES[v])
                cur.execute("INSERT INTO {{DB_NAME}}.PUBLIC.SNOWCANVAS_AUDIO (DECK_ID, SLIDE, CHUNK, VOICE, MP3_B64) VALUES (%s,%s,%s,%s,%s)", (deck_id, si, ci, v, b64))
            print(f"  slide {si + 1} ✓")
    con.close()

if __name__ == "__main__":
    main()
