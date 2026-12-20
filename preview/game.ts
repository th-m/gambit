import { createClient } from "@supabase/supabase-js";

export type Phase = "lobby" | "leader" | "team" | "mission" | "final" | "finished";
export type Mode = "single" | "double" | "final";
export const themeIds = ["court", "orbit", "bay", "spy"] as const;
export type Theme = typeof themeIds[number];
type Side = "good" | "evil";
export type Timers = { vote: number; team: number; action: number };
export type Reservation = { id: number; name: string };
export type WaitingPlayer = { member: number; name: string; requested?: number };
export type Player = {
  member?: number;
  confirmed?: boolean;
  requested?: number;
  suggestion?: string;
  name: string; bot: boolean; alive: boolean; disguise: number; role?: string; team?: Side; hint?: string };
export type View = {
  code: string;
  revision: number;
  phase: Phase;
  host: number;
  me: number;
  size: number;
  mode: Mode;
  theme: Theme;
  players: Player[];
  leader: number;
  round: number;
  good: number;
  evil: number;
  rejections: number;
  missionSize: number;
  team: number[];
  actions: string[];
  // Older matches and saved final views have no lobby or timer fields.
  reservations?: Reservation[];
  waiters?: WaitingPlayer[];
  meMember?: number;
  timers?: Timers;
  canStart?: boolean;
  deadline?: number;
  timeoutCount?: number;
  beep?: string;
  winner?: Side;
  reason?: string;
  log: string[];
};

export type GameAction = {
  type: "create" | "join" | "view" | "leave" | "settings" | "start" | "vote" | "team" | "ability" | "skip" | "guess"
    | "confirm" | "suggest" | "reserve" | "release" | "request" | "withdraw" | "approve" | "deny" | "assign" | "remove" | "rejoin";
  timers?: Timers;
  member?: number;
  reservation?: number;
  code?: string;
  revision?: number;
  name?: string;
  size?: number;
  mode?: Mode;
  theme?: Theme;
  vote?: boolean;
  seats?: number[];
  target?: number;
};

export const isLoopback = (host: string) => host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost");
export const localGame = import.meta.env.VITE_LOCAL_GAME === "true" && isLoopback(location.hostname);

const projectUrl = import.meta.env.VITE_SUPABASE_URL;
const publicKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const approvedOrigin = import.meta.env.GAMBIT_PRODUCTION_ORIGIN;
export const supabase = (!approvedOrigin || location.origin === approvedOrigin) && !localGame && projectUrl && publicKey ? createClient(projectUrl, publicKey, {
  auth: { flowType: "pkce", detectSessionInUrl: !location.pathname.startsWith("/sms") },
}) : null;

export function localIdentity() {
  const key = "gambit-test-seat";
  const existing = localStorage.getItem(key);
  if (existing && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(existing)) return existing;
  const guest = crypto.randomUUID();
  localStorage.setItem(key, guest);
  return guest;
}

function commandEndpoint() {
  let url: URL;
  try {
    url = new URL(import.meta.env.VITE_API_URL ?? "");
  } catch {
    throw new Error("The game server URL is missing.");
  }
  if (url.username || url.password || (url.protocol !== "https:" && !(localGame && url.protocol === "http:" && isLoopback(url.hostname)))) {
    throw new Error("The game server URL is invalid.");
  }
  if (localGame && !isLoopback(url.hostname)) throw new Error("Test seats require a local game server.");
  return new URL(url.pathname.replace(/\/$/, "") + "/command", url.origin);
}

export class CommandError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function sendCommand(token: string, action: GameAction | { type: "active" }, signal?: AbortSignal) {
  const url = commandEndpoint();
  const body = JSON.stringify({ id: crypto.randomUUID(), ...action });
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      const timeout = AbortSignal.timeout(15_000);
      response = await fetch(url, { method: "POST", headers, body, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    } catch (error) {
      if (signal?.aborted) throw error;
      if (attempt === 0) continue;
      throw new Error("Could not reach the game. Check your connection and try again.");
    }
    if (response.status === 503 && attempt === 0) continue;
    const value = await response.json().catch(() => null);
    if (!response.ok) {
      throw new CommandError(typeof value?.error === "string" ? value.error : "The game could not accept that action.", response.status);
    }
    return value;
  }
}

export async function command(token: string, action: GameAction, signal?: AbortSignal): Promise<View> {
  const value = await sendCommand(token, action, signal);
  if (typeof value?.code !== "string" || !Number.isInteger(value.revision) || !Array.isArray(value.players) ||
    !Array.isArray(value.actions) || !Array.isArray(value.team) || !Array.isArray(value.log)) {
    throw new Error("The game server returned an invalid table.");
  }
  if (!themeIds.includes(value.theme) || value.players.some((player: Player) =>
    !Number.isInteger(player?.disguise) || player.disguise < 1 || player.disguise > 10) ||
    new Set(value.players.map((player: Player) => player.disguise)).size !== value.players.length) {
    throw new Error("The game server returned an invalid theme or disguise.");
  }
  return value as View;
}

export async function leaveRoom(token: string, code: string, revision: number) {
  await sendCommand(token, { type: "leave", code, revision });
}

export type Membership = { code: string | null; rejoin?: string; expired?: boolean };

export async function activeRoom(token: string, signal?: AbortSignal): Promise<Membership> {
  const value = await sendCommand(token, { type: "active" }, signal);
  const valid = (code: unknown) => typeof code === "string" && /^(?:[A-Z2-9]{6}|[A-Z2-9]{8})$/.test(code);
  if (!value || (value.code !== null && !valid(value.code)) || (value.rejoin != null && !valid(value.rejoin))) {
    throw new Error("Could not check your current room.");
  }
  return { code: value.code, rejoin: value.rejoin ?? undefined, expired: value.expired === true };
}
