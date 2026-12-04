// Collaborate — server-only helpers: mode, Slack request signing, webhook delivery.
import crypto from "crypto";

export const COLLAB_DB = process.env.SNOWFLAKE_DATABASE || "SDP_INSUREME";
export const T_CHANNEL = `${COLLAB_DB}.PUBLIC.DIM_COLLAB_CHANNEL`;
export const T_MESSAGE = `${COLLAB_DB}.PUBLIC.FACT_COLLAB_MESSAGE`;
export const T_ACTION = `${COLLAB_DB}.PUBLIC.FACT_COLLAB_ACTION`;

/** simulated (default) = log only; live = also POST to channel webhooks. */
export function collabMode(): "simulated" | "live" {
  return process.env.COLLAB_MODE === "live" ? "live" : "simulated";
}

/** Public base URL used for "Open in SDP" buttons in real Slack/Teams messages. */
export function collabAppUrl(): string | undefined {
  return process.env.COLLAB_APP_URL || undefined;
}

/** Slack interactive buttons require a reachable callback + signing secret. */
export function slackInteractive(): boolean {
  return Boolean(process.env.SLACK_SIGNING_SECRET && process.env.COLLAB_PUBLIC_CALLBACK === "true");
}

/**
 * Verify a Slack request signature (v0). Rejects requests older than 5 minutes (replay).
 * https://api.slack.com/authentication/verifying-requests-from-slack
 */
export function verifySlackSignature(rawBody: string, timestamp: string | null, signature: string | null, secret: string | undefined, nowSec = Math.floor(Date.now() / 1000)): boolean {
  if (!secret || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300) return false;
  const expected = "v0=" + crypto.createHmac("sha256", secret).update(`v0:${timestamp}:${rawBody}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const ALLOWED_HOSTS = [/^hooks\.slack\.com$/, /\.webhook\.office\.com$/, /\.logic\.azure\.com$/, /\.environment\.api\.powerplatform\.com$/];

/** Only Slack / Microsoft webhook hosts over HTTPS — prevents the route being used as an open proxy (SSRF). */
export function isAllowedWebhook(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && ALLOWED_HOSTS.some(r => r.test(u.hostname));
  } catch { return false; }
}

export async function postWebhook(url: string, payload: unknown, timeoutMs = 8000): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!isAllowedWebhook(url)) return { ok: false, status: 0, error: "Webhook host not allowed" };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: ctl.signal });
    return { ok: res.ok, status: res.status, error: res.ok ? undefined : (await res.text()).slice(0, 500) };
  } catch (e) {
    return { ok: false, status: 0, error: e instanceof Error ? e.message : "fetch failed" };
  } finally { clearTimeout(timer); }
}

export function maskUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try { const u = new URL(url); return `${u.protocol}//${u.hostname}/…${url.slice(-4)}`; } catch { return "…"; }
}
