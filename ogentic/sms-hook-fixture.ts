// Only run inside test-sms-hook.sh. The signed event is piped to the Rust hook
// test. A local sink keeps the OTP in memory just long enough to verify it.
import { SQL } from "bun";
import { createHmac, randomUUID } from "node:crypto";

const secret = process.env.GOTRUE_HOOK_SEND_SMS_SECRETS;
if (process.stdout.isTTY || !secret?.startsWith("v1,whsec_")) throw Error("Requires isolated hook test");
const key = Buffer.from(secret.slice("v1,whsec_".length), "base64");
const db = new SQL("postgres://postgres@127.0.0.1:5432/postgres");
const auth = "http://127.0.0.1:9999";
const phone = "+12025552345";
let sent = 0;
let token = "";
let envelope = "";
let denials = 0;

class FixtureError extends Error {}
function check(ok: boolean, label: string) {
  if (!ok) throw new FixtureError(label);
}

async function hook(request: Request) {
  const webhookId = request.headers.get("webhook-id");
  const webhookTimestamp = request.headers.get("webhook-timestamp");
  const webhookSignature = request.headers.get("webhook-signature");
  const body = await request.text();
  const tag = createHmac("sha256", key).update(`${webhookId}.${webhookTimestamp}.${body}`).digest("base64");
  check(webhookSignature === `v1,${tag}`, "Unexpected GoTrue signature");
  const { metadata, sms, user } = JSON.parse(body);
  check(metadata.name === "send-sms" && sms.phone === user.phone && /^\d{6}$/.test(sms.otp), "Wire format");
  const recipient = "+" + sms.phone.replace(/^\+/, "");
  const claim = () => db.begin(async tx => {
    await tx`set local role service_role`;
    const [row] = await tx`select public.preview_claim_sms(
      ${recipient}, ${metadata.uuid}::uuid, ${metadata.time}::timestamptz) as ok`;
    return row.ok;
  });
  if (!(await claim())) {
    denials++;
    return Response.json({ error: { http_code: 403, message: "Consent required." } });
  }
  check(!(await claim()), "Replayed event was accepted");
  sent++;
  token = sms.otp;
  envelope = JSON.stringify({ body, webhookId, webhookTimestamp, webhookSignature, secret });
  return Response.json({});
}

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 9191,
  fetch: hook,
  error: () => new Response(null, { status: 500 }),
});
const post = (path: string, fields: object) => fetch(auth + path, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields),
});
const request = () => post("/otp", { phone, channel: "sms", create_user: true });
async function verifyCode() {
  const response = await post("/verify", { phone, token, type: "sms" });
  const session = await response.json();
  check(response.ok && !!session.access_token && session.user?.is_anonymous === false, "Phone session");
  return session.user.id;
}

try {
  for (let i = 0; i < 70; i++) {
    if (await fetch(auth + "/health").then(r => r.ok, () => false)) break;
    await Bun.sleep(180);
  }
  check((await request()).status === 403 && denials === 1 && !sent, "Unconsented request");
  const authorize = async () => {
    const [receipt] = await db`select public.preview_authorize_sms(
      ${randomUUID()}::uuid, 'gambit-sms-2026-12-18-v2', ${phone}, true, repeat('f',40)) as result`;
    check(receipt.result === "authorized", "Fresh consent");
  };
  await authorize();
  await db`update gambit_preview.sms_requests set recorded_at = now() - interval '2 minutes'`;
  check((await request()).status === 403 && denials === 2 && !sent, "Expired receipt");
  await authorize();
  check((await request()).ok && sent === 1, "Consented request");
  const player = await verifyCode();
  // Wait out the local Auth throttle so the new event reaches the hook.
  await Bun.sleep(1100);
  check((await request()).status === 403 && denials === 3 && sent === 1, "Consumed receipt");
  // Move the fixture past its 60-second consent cooldown for a returning user.
  await db`update gambit_preview.sms_requests set recorded_at = now() - interval '2 minutes'`;
  await authorize();
  check((await request()).ok && sent === 2, "Returning sign-in");
  check((await verifyCode()) === player, "Same player");
  await Bun.write(Bun.stdout, envelope);
} catch (error) {
  console.error("Offline Auth hook failed at", error instanceof FixtureError ? error.message : "fixture setup or transport");
  process.exitCode = 1;
} finally {
  server.stop(true);
  await db.close();
}
