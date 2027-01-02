// The two files of The midnight watch's score. A composer replaces `score`; `game` stays Gambit's.
import type { ScoreConfigInput, ScoreGameInput, ScoreGameNames } from "@soundsculpt/sdk/score";

/** What the table is doing, as anyone in the room can see. Each has its own section. */
export const moments = ["lobby", "briefing", "night", "day", "vote", "good", "evil"] as const;

/** From here on Day is heard, lightly. With eight seats that is four left alive. */
export const dayIsHeardFrom = 0.66;
const light = 10 ** (-19 / 20);

const beat = 3840;
const phrase = 16 * beat;
const constant = <const V extends string | number>(value: V) => ({ kind: "constant", value }) as const;
const tension = (...points: { at: number; value: number }[]) =>
  ({ kind: "curve", source: { kind: "control", id: "tension" }, points }) as const;
const level = (id: string, stage: "role" | "section", name: string, value: number) =>
  ({ type: "number", id, address: { kind: "mix", stage, id: name, parameter: "gain" }, unit: "ratio", min: 0, max: 1, default: value }) as const;
const section = (id: typeof moments[number], half: 0 | 1) =>
  ({ id, composition: "placeholder", startTick: half * phrase, lengthTicks: phrase }) as const;
/** A result plays twice and then rests. The event `match.end` has its hit, so a draw gets one too. */
const result = { passes: 2, ending: true } as const;
const into = (id: typeof moments[number], sound: string, beats: number, from?: typeof moments[number]) =>
  ({ id: `${from ?? "any"}-to-${id}`, ...(from && { from }), to: id, boundary: "beat",
    fadeOut: { kind: "ms", ms: 400 }, swell: { sound, length: { kind: "ticks", ticks: beats * beat } } }) as const;
// One hit at a time. The final hit takes back an elimination on the same beat.
const hit = (id: string, priority: number, gainDb: number) =>
  ({ id, group: "hits", priority, boundary: "beat", deadlineMs: 1000, parts: [{ kind: "audio", sound: "hit", lengthMs: 400, gainDb }] }) as const;

/** PLACEHOLDER. SoundSculpt's test song stands in for Gambit's music, which nobody has composed yet. */
export const score = {
  contractVersion: 1,
  id: "midnight-watch",
  revision: "placeholder-2",
  compositions: [{ id: "placeholder", beatsPerMinute: 120 }],
  sections: [
    section("lobby", 0), section("briefing", 1), section("night", 1), section("day", 0), section("vote", 1),
    { ...section("good", 0), ...result }, { ...section("evil", 1), ...result },
  ],
  start: "lobby",
  controls: [{ type: "number", id: "tension", unit: "ratio", min: 0, max: 1, default: 0, required: true }],
  targets: [
    level("bass", "role", "bass", 0), level("drums", "role", "drums", 0),
    // People talk here.
    level("lobby-level", "section", "lobby", 0.1), level("day-level", "section", "day", 0),
  ],
  rules: [
    { id: "parts-follow-tension", set: [
      { target: "bass", value: tension({ at: 0.2, value: 0 }, { at: 0.4, value: 1 }), fade: { kind: "ms", ms: 1500 } },
      { target: "drums", value: tension({ at: 0.5, value: 0 }, { at: 0.8, value: 1 }), fade: { kind: "ms", ms: 1500 } },
    ] },
    { id: "tense-day-is-light", when: { kind: "range", source: { kind: "control", id: "tension" }, from: dayIsHeardFrom },
      set: [{ target: "day-level", value: constant(light), fade: { kind: "ms", ms: 1500 } }] },
  ],
  // Each swell sounds like the moment it leads into. Day and vote alternate, so theirs are short.
  // Its length is also where the peak lies in its recording.
  transitions: [
    into("vote", "swell-vote-short", 2, "day"), into("day", "swell-day-short", 2, "vote"),
    into("briefing", "swell-vote", 4), into("night", "swell-night", 4), into("day", "swell-day", 4),
    into("vote", "swell-vote", 4), into("good", "swell-day", 4), into("evil", "swell-night", 4),
  ],
  cueGroups: [{ id: "hits" }],
  cues: [hit("opening-hit", 5, -8), hit("elimination", 10, -4), hit("final-hit", 20, -4)],
} as const satisfies ScoreConfigInput;

/** What the game says, and what each of those does. */
export const game = {
  contractVersion: 1,
  score: { id: "midnight-watch" },
  facts: [
    { type: "choice", id: "moment", choices: moments },
    { type: "number", id: "tension", unit: "ratio", min: 0, max: 1 },
  ],
  bindings: [
    ...moments.map(moment => ({
      id: `plays-${moment}`, when: { kind: "is", source: { kind: "fact", id: "moment" }, value: moment },
      set: [{ target: "section", value: constant(moment) }],
    } as const)),
    { id: "tension", set: [{ target: "tension", value: { kind: "curve", source: { kind: "fact", id: "tension" },
      points: [{ at: 0, value: 0 }, { at: 1, value: 1 }] } }] },
  ],
  events: [
    { id: "match.start", cue: "opening-hit" }, { id: "player.out", cue: "elimination" }, { id: "match.end", cue: "final-hit" },
  ],
} as const satisfies ScoreGameInput;

export type Names = ScoreGameNames<typeof game>;
