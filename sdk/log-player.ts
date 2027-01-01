import type { Moment, Report, ScorePlayer } from "./score";

/** Turns a game's words into musical ones. It belongs to the song, so a composer can change it alone. */
export type ScoreMap = {
  /** The section for each state. A state without one keeps the current music. */
  states: Record<string, string>;
  /** Parts that fade in as a parameter moves across a range. */
  layers: { part: string; param: string; from: number; to: number }[];
  /** The sound for each cue. */
  cues: Record<string, string>;
};

/** A silent stand-in. It writes down what a real player would do with the same score map. */
export function logPlayer(map: ScoreMap, write: (line: string) => void): ScorePlayer {
  let report: Report = () => {};
  let section: string | null = null;
  let mix = "";
  const known = <T>(table: Record<string, T>, name: string) => Object.hasOwn(table, name) ? table[name] : undefined;

  function levels(params: Moment["params"]) {
    return map.layers.map(({ part, param, from, to }) => {
      const value = Number(params[param] ?? 0);
      const level = Math.min(1, Math.max(0, (value - from) / (to - from)));
      return `${part} ${Math.round(level * 100)}%`;
    }).join(", ");
  }

  return {
    start(to) {
      report = to;
      report("status", "playing");
    },
    show({ state, params, window }) {
      const next = known(map.states, state);
      if (next === undefined) {
        write(`unknown state ${state}, keeping ${section ?? "silence"}`);
        report("warning", { code: "unknown_state", detail: state });
      } else if (next !== section) {
        const from = section;
        section = next;
        const seconds = window?.endsAt ? `, resolves after ${Math.round((window.endsAt - window.startsAt) / 1000)}s` : "";
        write(`section ${from ?? "silence"} -> ${next}${seconds}`);
        report("section", { from, to: next });
      }
      const now = levels(params);
      if (now !== mix) write(`mix ${mix = now}`);
    },
    cue(name) {
      const sound = known(map.cues, name);
      if (sound) return write(`cue ${name} plays ${sound}`);
      write(`unknown cue ${name}`);
      report("warning", { code: "unknown_cue", detail: name });
    },
    pause() { write("pause"); report("status", "paused"); },
    resume() { write("resume"); report("status", "playing"); },
    close() { write("close"); },
  };
}
