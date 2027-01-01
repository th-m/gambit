import { createClient } from "@supabase/supabase-js";

export type Phase = "lobby" | "leader" | "team" | "mission" | "final" | "finished";
export type Mode = "single" | "double" | "final";
export const themeIds = ["court", "orbit", "bay", "spy"] as const;
export type Theme = typeof themeIds[number];
type Side = "good" | "evil";
export type Timers = { vote: number; team: number; action: number; day?: number };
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
export type Card = {name:string; effect:string; power:number};
export type Effect = Card & {kind:"accusation"|"gear"|"stocks"; from:number|null};
export type Choice = {label:string;action:string;hand?:number;target?:number;group?:number[];slot?:number};
export type Mission = {number:number;leader:number;crew:number[];votes:(boolean|null)[];passed:boolean;executed:number;sabotaged:number};
export type Decision = {id:number;kind:"opening"|"secret"|"public"|"finished";startedAt:number;closesAt:number|null;prompt:string;
  poll?:{at:number;count:number;yes:number;needed:number;mine:boolean|null;grace:number|null;consequence?:string}};
export type VariantSeat = {
  faces?:({name:string;by:number|null}|null)[]; ability?:string; effects?:Effect[]; distance?:number; range?:number;
  name: string; alive: boolean; wounded: boolean; equipment: string[];
  role?: string; roleName?: string; side?: string; personalWin?: boolean;
  identity?: string; health?: number; maxHealth?: number; handCount?: number;
  trialsHidden?: number; trialsShown?: string[]; accusations?: number; stocks?: number;
};
export type VariantView = {
  impressions?: number[]; nightStep?: number;
  approvedVotes?:(boolean|null)[]; winRules?:string[]; range?:number; idle?:boolean; step?:string; actor?:number; submitted?:number; previous?:string; choices?:Choice[]; missions?:Mission[];
  handCards?:Card[]; clues?:[number,boolean][]; goals?:NonNullable<VariantConfig["victory"]>; protect?:number[];
  coven?:{targets:number[];picks:Record<number,number>;lockAt:number|null;locked:number|null};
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
    captain?: number; deputy?: number | null; crew?: number[]; failsNeeded?:number; crewSize?: number | null; rejections?: number; lantern?: number;
    mission?: number | null; board?: (boolean | null)[];
    open?: number; quiet?: number; failures?: number; deck?: number; discard?: number; veto?: boolean;
    sheriff?: number | null; turn?: number; marshal?: number;
  };
  /** Living players who take a turn before this one. */
  turnsAway?: number | null;
  winners?: number[]; stalled?: boolean;
  score?: {good: number; evil: number; strikes: number};
  personalWin?: boolean;
};
export type View = {
  tableVersion?:number;decision?:Decision;previous?:string;missions?:Mission[];leaderVotes?:(boolean|null)[];submitted?:number;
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
  // The largest table each format may open. Only lobbies carry it.
  maxSeats?: Record<string, number>;
  mode: Mode;
  theme: Theme;
  players: Player[];
  leader: number;
  round: number;
  good: number;
  evil: number;
  rejections: number;
  missionSize: number;
  failsNeeded?: number;
  team: number[];
  actions: string[];
  // Older matches and saved final views have no lobby or timer fields.
  reservations?: Reservation[];
  /** Seats someone wants back from another phone, shown only to whoever can answer. */
  returns?: { member: number; opensAt: number; closesAt: number }[];
  /** The last seat that changed phones. */
  moved?: { member: number; at: number };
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
  tableVersion?:number;decision?:number;prompt?:string;guard?:number;
  id?: string;
  type: "create" | "join" | "view" | "leave" | "settings" | "start" | "vote" | "team" | "ability" | "skip" | "guess"
    | "target" | "endVote" | "respond" | "confirm" | "suggest" | "reserve" | "release" | "request" | "withdraw" | "approve" | "deny" | "assign" | "remove" | "rejoin" | "approveReturn" | "refuseReturn";
  number?: string;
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
// Supabase's default name, spelled out because a guest's session can be set aside.
export const sessionKey = projectUrl ? `sb-${new URL(projectUrl).hostname.split(".")[0]}-auth-token` : "";
export const supabase = (!approvedOrigin || location.origin === approvedOrigin) && !localGame && projectUrl && publicKey ? createClient(projectUrl, publicKey, {
  auth: { storageKey: sessionKey, flowType: "pkce", detectSessionInUrl: !location.pathname.startsWith("/sms") },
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

/** A decision this tab has sent but the server has not confirmed. */
export type Unsent = { member?: number; phase: Phase; round: number; until: number; action: GameAction };
const decisions: string[] = ["endVote", "target", "vote", "team", "ability", "skip", "guess", "respond"];
const unsentKey = (code: string) => "gambit-unsent:" + code;

export const isDecision = (action: GameAction) => decisions.includes(action.type);

// Session storage survives a reload, stays in this tab and is cleared once the
// answer lands or its decision closes. Storage can be blocked, so never require it.
export function keepUnsent(code: string, unsent?: Unsent) {
  try {
    if (unsent) sessionStorage.setItem(unsentKey(code), JSON.stringify(unsent));
    else sessionStorage.removeItem(unsentKey(code));
  } catch { /* The answer still sends from memory. */ }
}

export function readUnsent(code: string): Unsent | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(unsentKey(code)) ?? "null");
    if (typeof value?.until === "number" && typeof value.action?.id === "string" && decisions.includes(value.action.type)) return value;
  } catch { /* Treat a damaged entry as absent. */ }
}

/** The same player still faces the same open decision. */
export function stillOpen(unsent: Unsent, view: View) {
  if(view.decision) {
    const a=unsent.action;
    return unsent.member===view.meMember && view.decision.id===a.decision &&
      (a.type==="endVote" || a.type==="target" || (a.prompt===view.decision.prompt && view.actions.includes(a.type)));
  }
  return unsent.member === view.meMember && unsent.phase === view.phase && unsent.round === view.round &&
    view.actions.includes(unsent.action.type) &&
    (unsent.action.type !== "respond" || unsent.action.wave === view.variantView?.wave);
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

// A stalled reply can hide an accepted move. Keep the first request alive and
// reuse its exact command once. Both requests share the original time limit.
async function sendDecision(post: (signal: AbortSignal) => Promise<View>, signal: AbortSignal, until: number) {
  const stop = new AbortController();
  const pending = AbortSignal.any([signal, stop.signal]);
  const first = post(pending);
  let timer: number | undefined;
  try {
    const slow = new Promise<undefined>(resolve => {
      // Stagger phones that all voted at the same time.
      timer = window.setTimeout(resolve, 2500 + Math.random() * 500);
    });
    const early = await Promise.race([first, slow]);
    if (early !== undefined) return early;
    if (pending.aborted || Date.now() >= until) return await first;

    // Only a complete table can win. A failed retry must never preempt a valid first reply.
    // If both fail, preserve the first error for normal retry handling.
    return await Promise.any([first.then(tableView), post(pending).then(tableView)]).catch(() => first);
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
}

async function sendCommand(token: string, action: GameAction | InspectAction | ReturnAction | { type: "active" }, signal?: AbortSignal, until?: number) {
  const url = commandEndpoint();
  const body = JSON.stringify({ id: crypto.randomUUID(), ...(["create","view","join","rejoin"].includes(action.type) ? {tableVersion:2} : {}), ...action });
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  const decision = "decision" in action && action.decision !== undefined && action.id && isDecision(action);
  // A decision keeps trying until its deadline. A fast device clock must not cost
  // it the attempts every other command gets.
  const again = (attempt: number, limit: number) => attempt < limit || (until !== undefined && Date.now() < until);
  const pause = async (attempt: number) => {
    const delay = Math.min(1200, 200 * 2 ** attempt) * (1 + Math.random());
    await new Promise(resolve => setTimeout(resolve, delay));
    signal?.throwIfAborted();
  };
  for (let attempt = 0; ; attempt++) {
    const post = async (requestSignal: AbortSignal) => {
      const response = await fetch(url, { method: "POST", headers, body, signal: requestSignal });
      if (response.status === 503 && again(attempt, 4)) {
        await response.body?.cancel().catch(() => {});
        throw new CommandError("The game is busy.", 503);
      }
      if (!response.ok) {
        const value = await response.json().catch(() => null);
        throw new CommandError(typeof value?.error === "string" ? value.error : "The game could not accept that action.", response.status);
      }
      // A connection can also drop after the headers arrive. A partial reply
      // leaves a decision unconfirmed and must follow the same retry path.
      return decision ? response.json() : response.json().catch(() => null);
    };
    try {
      const timeout = AbortSignal.timeout(15_000);
      const limit = signal ? AbortSignal.any([signal, timeout]) : timeout;
      if (attempt === 0 && decision && until !== undefined) {
        return await sendDecision(post, limit, until);
      }
      return await post(limit);
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error instanceof CommandError) {
        if (error.status !== 503 || !again(attempt, 4)) throw error;
        await pause(attempt);
        continue;
      }
      if (again(attempt, 1)) {
        if (until !== undefined) await pause(attempt);
        continue;
      }
      throw new Error("Could not reach the game. Check your connection and try again.");
    }
  }
}

export async function command(token: string, action: GameAction, signal?: AbortSignal, until?: number): Promise<View> {
  return tableView(await sendCommand(token, action, signal, until));
}

function tableView(value: View): View {
  if (typeof value?.code !== "string" || !Number.isInteger(value.revision) || !Array.isArray(value.players) ||
    !Array.isArray(value.actions) || !Array.isArray(value.team) || !Array.isArray(value.log)) {
    throw new Error("The game server returned an invalid table.");
  }
  if (!themeIds.includes(value.theme) || value.players.some((player: Player) =>
    !Number.isInteger(player?.disguise) || player.disguise < 1 || player.disguise > 20) ||
    new Set(value.players.map((player: Player) => player.disguise)).size !== value.players.length) {
    throw new Error("The game server returned an invalid theme or disguise.");
  }
  return value;
}

type ReturnAction = { type: "requestReturn"; code: string; name: string } | { type: "returnStatus"; code: string };
export type ReturnStatus = { status: "none" | "waiting" | "approved"; number?: string };

/** Ask for a seat from another phone, or check on that request. */
export async function returnRequest(token: string, action: ReturnAction, signal?: AbortSignal): Promise<ReturnStatus> {
  const value = await sendCommand(token, action, signal);
  if (!["none", "waiting", "approved"].includes(value?.status) || (value.status === "waiting" && !/^\d{4}$/.test(value.number))) {
    throw new Error("Could not check your request. Please try again.");
  }
  return { status: value.status, number: value.number ?? undefined };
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
