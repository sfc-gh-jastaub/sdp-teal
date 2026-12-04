#!/bin/bash
# Builds the hosted "try the demo" into docs/try/ (GitHub Pages serves main:/docs).
#   scripts/build-try.sh
# 1. Captures /api/teal/state from the live Snowflake app (one call: the ML forecast, agent runs,
#    AI brief and drafts, counts) into public/static-api/teal_state.json, reset to the start of the
#    story: nothing sent, the agent's flood campaign awaiting approval, no emails.
# 2. Sets aside the API routes and the template's non-Teal pages (restored on exit, also on failure).
# 3. Static export with BUILD_TARGET=pages and basePath $PAGES_BASE_PATH -> docs/try/.
# In the hosted demo, src/lib/static-api.ts serves the snapshot and the buttons save progress in
# the visitor's browser only. Nothing reaches Snowflake.
#
# Env (defaults in brackets):
#   APP_URL          live app to capture from  [the SDP_TEAL App Runtime URL]
#   PAT_FILE         programmatic access token [~/.snowflake/staub_uswest_primary_pat.txt]
#   PAGES_BASE_PATH  where docs/try is served  [/sdp-teal/try]
set -euo pipefail
cd "$(dirname "$0")/.."

APP_URL="${APP_URL:-https://kzrt6u2hihe7p-apps.sfseeurope-demo-staub-us-west-2-primary.us-west-2.aws.snowflake.app}"
PAT_FILE="${PAT_FILE:-$HOME/.snowflake/staub_uswest_primary_pat.txt}"
PAGES_BASE_PATH="${PAGES_BASE_PATH:-/sdp-teal/try}"
[ -f "$PAT_FILE" ] || { echo "PAT_FILE not found: $PAT_FILE"; exit 1; }

# Teal screens; every other page in src/app comes from the template and is left out of the export.
KEEP="page.tsx layout.tsx providers.tsx globals.css editorial.css fonts dashboard scenario review hub under-the-hood"

# --- 1. Snapshot the state from the live app ---
mkdir -p public/static-api
SNAP=public/static-api/teal_state.json
curl -sf -m 180 -H "Authorization: Snowflake Token=\"$(cat "$PAT_FILE")\"" "$APP_URL/api/teal/state" -o "$SNAP" \
  || { echo "Could not read $APP_URL/api/teal/state"; exit 1; }
node -e '
const fs = require("fs"); const f = process.argv[1];
const d = JSON.parse(fs.readFileSync(f, "utf8"));
if (d.status !== "ok") { console.error("State call failed:", d.error); process.exit(1); }
for (const [b, c] of Object.entries(d.data.campaigns || {}))
  d.data.campaigns[b] = { hazeSetting: null, hazeSent: false, floodSetting: c.floodSetting, floodApproved: false, floodStatus: "AWAITING_APPROVAL" };
d.data.emails = {};
d.meta = { snapshot: true, capturedAt: new Date().toISOString() };
fs.writeFileSync(f, JSON.stringify(d));
const runs = Object.keys(d.data.runs || {}).length, facts = Object.keys(d.data.facts || {}).length;
if (runs < 3 || facts < 18) { console.error(`Snapshot looks incomplete: ${runs} agent runs, ${facts} scenario rows`); process.exit(1); }
console.log(`Snapshot: ${facts} scenario rows, ${runs} agent runs, ${Object.keys(d.data.drafts).length} drafts`);
' "$SNAP"

# --- 2. Set aside API routes and template pages (restored by trap) ---
BACKUP="$(mktemp -d "${TMPDIR:-/tmp}/teal-try.XXXXXX")"
restore() {
  if [ -d "$BACKUP/app" ]; then
    for p in "$BACKUP"/app/* "$BACKUP"/app/.[!.]*; do [ -e "$p" ] && mv "$p" src/app/; done
  fi
  rm -rf public/static-api "$BACKUP"
}
trap restore EXIT
mkdir -p "$BACKUP/app"
for p in src/app/*; do
  name="$(basename "$p")"
  case " $KEEP " in *" $name "*) ;; *) mv "$p" "$BACKUP/app/" ;; esac
done

# --- 3. Static export -> docs/try ---
rm -rf out .next
BUILD_TARGET=pages NEXT_PUBLIC_BASE_PATH="$PAGES_BASE_PATH" npx next build
rm -rf docs/try
mkdir -p docs
cp -R out docs/try
touch docs/.nojekyll
rm -rf out .next   # the next App Runtime build starts clean

echo "Hosted demo built -> docs/try/  (served at $PAGES_BASE_PATH)"
