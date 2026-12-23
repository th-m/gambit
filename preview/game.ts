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
  away?: boolean;
  wounded?: boolean;
  requested?: number;
  suggestion?: string;
  name: string; bot: boolean; alive: boolean; disguise: number; role?: string; team?: Side; hint?: string };
export type VariantSummary = {
  version: number; mode: "mission" | "election" | "hunt" | "hearing" | "marshal";
  title: string; limit: number;
  // Absent or 0 keeps Gambit classic. 1 follows the reference game.
  rules?: number;
  edition?: string;
};
export type VariantCharacter = {
  id: string; name: string; alignment: Side | "either"; side: Side | "neutral";
  ability: string; objective: string; phase: string; adapted: boolean; blocked: string;
};
export type VariantConfig = VariantSummary & {
  catalog?: number;
  wounds?: boolean;
  sides?: Record<string, Side>;
  fallback: string;
  options?: string[];
  victory?: { kind: string; threshold: number; timing: string }[];
  roles: string[];
  phases: { type: string; reaction: string }[];
};
export type VariantSeat = {
  name: string; alive: boolean; wounded: boolean; equipment: string[];
  role?: string; roleName?: string; side?: string; personalWin?: boolean;
  identity?: string; health?: number; maxHealth?: number; handCount?: number;
  trialsHidden?: number; trialsShown?: string[]; accusations?: number; stocks?: number;
};
export type VariantView = {
  character?: VariantCharacter;
  beep?: number;
  wave: number; phase: string; round: number;
  prompt: string; options: string[]; log: string[];
  role: string; side: string; hand: string[]; equipment: string[];
  publicLog?: string[];
  players: VariantSeat[];
  // Present only under reference rules.
  rules?: number; objective?: string; identity?: string;
  trials?: {name: string; revealed: boolean}[];
  table?: {
    captain?: number; deputy?: number | null; crew?: number[]; crewSize?: number | null; rejections?: number; lantern?: number;
    mission?: number | null; board?: (boolean | null)[];
    open?: number; quiet?: number; failures?: number; deck?: number; discard?: number; veto?: boolean;
    sheriff?: number | null; turn?: number; marshal?: number;
  };
  winners?: number[]; stalled?: boolean;
  score?: {good: number; evil: number; strikes: number};
  personalWin?: boolean;
};
export type View = {
  variant?: VariantConfig | VariantSummary | null;
  variantView?: VariantView;
  humanOnly?: boolean;
  classicBots?: boolean;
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
  winner?: Side | "draw" | "independent";
  reason?: string;
  log: string[];
};

export type GameAction = {
  type: "create" | "join" | "view" | "leave" | "settings" | "start" | "vote" | "team" | "ability" | "skip" | "guess"
    | "respond" | "confirm" | "suggest" | "reserve" | "release" | "request" | "withdraw" | "approve" | "deny" | "assign" | "remove" | "rejoin";
  timers?: Timers;
  variant?: VariantConfig | null;
  wave?: number;
  choice?: number;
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

type InspectAction = { type: "inspectCatalog"; code: string; size: number; variant: VariantConfig };
export type CatalogPreview = {defaults: string[]; characters: VariantCharacter[]; conflict: string | null};
export type InspectCatalog = (variant: VariantConfig, size: number, signal: AbortSignal) => Promise<CatalogPreview>;

export async function inspectCatalog(token:string, code:string, variant: VariantConfig, size:number, signal:AbortSignal): Promise<CatalogPreview> {
  const value = await sendCommand(token, {type: "inspectCatalog", code, variant, size}, signal);
  if (!Array.isArray(value?.defaults) || value.defaults.length !== size || !Array.isArray(value?.characters) ||
    !value.characters.every((c: VariantCharacter) => typeof c?.name === "string" && typeof c.id === "string")) {
    throw new Error("The table could not preview these character rules.");
  }
  return value;
}

async function sendCommand(token: string, action: GameAction | InspectAction | { type: "active" }, signal?: AbortSignal) {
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
    // A vote can wake every browser at once. Spread retries across the next
    // few seconds and reuse the original command ID so a move runs only once.
    if (response.status === 503 && attempt < 4) {
      await response.body?.cancel().catch(() => {});
      const delay = Math.min(1200, 200 * 2 ** attempt) * (1 + Math.random());
      await new Promise(resolve => setTimeout(resolve, delay));
      signal?.throwIfAborted();
      continue;
    }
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
