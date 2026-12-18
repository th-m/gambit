import { spawnSync } from "node:child_process";
// Build only a configured, attributable preview. Never let a private key into Vite.
import { readFileSync, writeFileSync } from "node:fs";
const env = process.env;
const revision = env.GAMBIT_RELEASE ?? env.AWS_COMMIT_ID;
if (!revision || !/^[a-f0-9]{40}$/.test(revision)) throw Error("Expected the verified preview commit");
if (env.VITE_LOCAL_GAME && env.VITE_LOCAL_GAME !== "false") throw Error("Local seats cannot be deployed");
if (!/^https:\/\/[a-z0-9.-]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com\/?$/.test(env.VITE_API_URL ?? "")) {
  throw Error("Expected the preview API Gateway endpoint");
}
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(env.VITE_SUPABASE_URL ?? "")) {
  throw Error("Expected an isolated Supabase project");
}
const key = env.VITE_SUPABASE_ANON_KEY ?? "";
function publicKey(value: string) {
  if (/^sb_publishable_[a-zA-Z0-9_-]+$/.test(value)) return true;
  const parts = value.split(".");
  if (parts.length !== 3 || !parts[1]) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString());
    return payload.role === "anon" && new URL(env.VITE_SUPABASE_URL!).hostname === payload.ref + ".supabase.co";
  } catch {
    return false;
  }
}
if (!publicKey(key)) throw Error("Expected a Supabase publishable key or project anon key");
const result = spawnSync("bun", ["run", "preview:build"], { stdio: "inherit" });
if (result.status !== 0) process.exit(result.status ?? 1);
const consent = env.VITE_API_URL!.replace(/\/$/, "") + "/sms/consent";
const sms = readFileSync("preview/dist/sms-preview.html", "utf8");
const registration = readFileSync("preview/dist/sms.html", "utf8");
const live = env.GAMBIT_SMS_DELIVERY === "enabled";
const connect = live ? consent + " " + env.VITE_SUPABASE_URL!.replace(/\/$/, "") + "/auth/v1/" : consent;
if (!registration.includes("connect-src 'none'; form-action 'none'") ||
    !sms.includes("connect-src " + connect + "; form-action 'none'") ||
    sms.includes('readonly value="(202) 555-0136"') === live ||
    sms.includes("Delivery paused") === live) {
  throw Error("Unexpected SMS consent or authentication policy");
}
writeFileSync("preview/dist/version.json", JSON.stringify({ revision, environment: "preview", sms: live ? "enabled" : "paused" }) + "\n");
