// Fills the empty seats of a lobby with simulated guests, who then answer at random until the
// match ends. For trying a game alone, such as its sound on two phones.
//   bun ogentic/fill-seats.ts <code> <guests>             a table on this computer
//   bun ogentic/fill-seats.ts <code> <guests> --preview   the hosted preview, only when approved
// The preview also needs its public key in VITE_SUPABASE_ANON_KEY.
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { GameAction, View } from "../preview/game";
import { preview, publicKey } from "./hosted-config";
import { ports } from "./ports";

const [code = "", count = "", target] = process.argv.slice(2);
const guests = Number(count);
if (!/^[A-Z2-9]{6,8}$/.test(code) || !Number.isInteger(guests) || guests < 1 || guests > 29 ||
    (target !== undefined && target !== "--preview")) {
  throw Error("Usage: fill-seats.ts <room code> <1 to 29 guests> [--preview]");
}
const hosted = target === "--preview";
const endpoint = (hosted ? preview.api : ports(4317).apiOrigin) + "/command";

/** A local seat is any UUID. The preview wants a real guest session for each. */
async function guest() {
  if (!hosted) return randomUUID();
  const { auth } = createClient(preview.project, publicKey(process.env.VITE_SUPABASE_ANON_KEY, preview.project),
    { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.signInAnonymously();
  if (!data.session) throw Error(error?.message ?? "No guest session");
  return data.session.access_token;
}

async function send(token: string, action: GameAction): Promise<View> {
  const reply = await fetch(endpoint, { method: "POST", signal: AbortSignal.timeout(15_000),
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ id: randomUUID(), tableVersion: 2, code, ...action }) });
  const body = await reply.json().catch(() => null);
  if (!reply.ok) throw Error(body?.error ?? "HTTP " + reply.status);
  return body;
}

/** Someone else may move first, so look again and retry. */
async function settle<T>(run: () => Promise<T>) {
  for (let attempt = 1; ; attempt++) {
    try { return await run(); } catch (error) {
      if (attempt === 5) throw error;
      await sleep(300 * attempt);
    }
  }
}

const seats: string[] = [];
for (let i = 1; i <= guests; i++) {
  const token = await guest();
  const joined = await settle(() => send(token, { type: "join" }));
  let revision = joined.revision;
  await settle(async () => {
    try { await send(token, { type: "confirm", name: "Guest " + i, revision }); }
    catch (error) { revision = (await send(token, { type: "view" })).revision; throw error; }
  });
  seats.push(token);
}
console.log(guests + " guests are seated. Start the match when everyone is ready.");

for (let over = false; !over;) {
  await sleep(2500);
  for (const token of seats) {
    try {
      const view = await send(token, { type: "view" });
      if (over = view.phase === "finished") break;
      const { decision, variantView } = view;
      if (view.phase === "lobby") break;
      if (!decision || !variantView || view.actions[0] !== "respond") continue;
      await send(token, { type: "respond", revision: view.revision, choice: Math.floor(Math.random() * variantView.options.length),
        wave: variantView.wave, decision: decision.id, prompt: decision.prompt });
    } catch { /* The table moved on, or the line dropped. The next round looks again. */ }
  }
}
console.log("The match is over.");
