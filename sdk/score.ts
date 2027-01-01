// A game describes the moment. A player decides how it sounds. This file knows
// about neither a game nor a browser, so both sides can be replaced.
export type ParamValue = number | string | boolean;

/** Everything the score needs to know right now. Complete every time, never a delta. */
export type Scene = {
  /** Rises with every update. A scene that is not newer than the last one is ignored. */
  seq: number;
  /** A state named in the score map. */
  state: string;
  params: Record<string, ParamValue>;
  /** When this step began and will end, in server time. An open step has no end. */
  window?: { startsAt: number; endsAt: number | null };
};
/** What a player receives. Without `seq`, so it cannot count updates that changed nothing. */
export type Moment = Omit<Scene, "seq">;

export type ScoreStatus =
  | "loading"
  | "locked"       // Ready, waiting for the tap that browsers require before sound.
  | "playing" | "paused"
  | "interrupted"  // A phone call, another app or a locked screen.
  | "failed" | "closed";

export type ScoreEvents = {
  status: ScoreStatus;
  /** The music really changed. */
  section: { from: string | null; to: string };
  warning: { code: "unknown_state" | "unknown_cue"; detail: string };
};

/** How a player reports back. */
export type Report = <K extends keyof ScoreEvents>(event: K, value: ScoreEvents[K]) => void;

/** Whatever makes the sound. It starts as "loading" and reports "locked" or "playing" once ready. */
export interface ScorePlayer {
  start(report: Report): void;
  show(moment: Moment): void;
  cue(name: string): void;
  pause(): void;
  resume(): void;
  close(): void;
}

export interface ScoreSession {
  readonly status: ScoreStatus;
  /** Repeat freely. Never throws. */
  apply(scene: Scene): void;
  /** The same id plays once. A cue that cannot sound now is dropped, never saved for later. */
  cue(name: string, options: { id: string }): void;
  pause(): void;
  resume(): void;
  /** Returns a function that stops listening. */
  on<K extends keyof ScoreEvents>(event: K, run: (value: ScoreEvents[K]) => void): () => void;
  close(): void;
}

// The same facts in a different order are the same moment.
const fingerprint = ({ state, params, window }: Moment) =>
  JSON.stringify([state, Object.entries(params).sort(([a], [b]) => a < b ? -1 : 1), window?.startsAt, window?.endsAt]);

/** A game keeps running whatever the player does, so a fault ends the score and nothing else. */
export function createScore(player: ScorePlayer): ScoreSession {
  const listeners: { [K in keyof ScoreEvents]: Set<(value: ScoreEvents[K]) => void> } =
    { status: new Set(), section: new Set(), warning: new Set() };
  const played = new Set<string>();
  let status: ScoreStatus = "loading";
  let latest: Scene | undefined;
  let shown: string | undefined;

  const over = () => status === "failed" || status === "closed";
  const report: Report = (event, value) => {
    if (over()) return;
    if (event === "status") {
      if (value === status) return;
      status = value as ScoreStatus;
    }
    for (const run of listeners[event]) {
      try { run(value); } catch (error) { console.error(error); }
    }
    if (event === "status") show();
  };
  const ask = (run: () => void) => {
    if (over()) return;
    try { run(); } catch { report("status", "failed"); }
  };
  function show() {
    if (!latest || status === "loading") return;
    const { state, params, window } = latest;
    const moment: Moment = { state, params, ...(window && { window }) };
    const next = fingerprint(moment);
    if (next === shown) return;
    shown = next;
    ask(() => player.show(moment));
  }

  ask(() => player.start(report));
  return {
    get status() { return status; },
    apply(scene) {
      if (over() || (latest && scene.seq <= latest.seq)) return;
      // Keep a copy. The game may reuse its object.
      latest = { ...scene, params: { ...scene.params }, ...(scene.window && { window: { ...scene.window } }) };
      show();
    },
    cue(name, { id }) {
      if (played.has(id)) return;
      played.add(id);
      if (status === "playing") ask(() => player.cue(name));
    },
    pause() { ask(() => player.pause()); },
    resume() { ask(() => player.resume()); },
    on(event, run) {
      listeners[event].add(run);
      return () => { listeners[event].delete(run); };
    },
    close() {
      if (over()) return;
      try { player.close(); } catch { /* It is closing anyway. */ }
      report("status", "closed");
      for (const set of Object.values(listeners)) set.clear();
    },
  };
}
