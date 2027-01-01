// What the table's music may know about a match, and how The midnight watch uses it.
import type { View } from "./game";
import { createScore, type ScorePlayer, type Scene } from "../sdk/score";
import type { ScoreMap } from "../sdk/log-player";

/**
 * Facts the whole table can already see. Everything below reads only this, so a role, a
 * clue, an unfinished move or the name of a secret step has no path to the speaker.
 */
export type PublicTable = {
  revision: number;
  moment: "lobby" | "opening" | "secret" | "public" | "finished";
  /** The public step being decided. Absent while the table acts in secret. */
  step?: string;
  startsAt?: number;
  endsAt?: number | null;
  seats: number;
  alive: number;
  round: number;
  winner?: string;
};

/** Returns nothing for a game without a score yet, or a room on the older rules. */
export function publicTable(view: View): PublicTable | undefined {
  if (view.variant?.mode !== "hunt") return;
  const seats = view.players.length;
  if (view.phase === "lobby") return { revision: view.revision, moment: "lobby", seats, alive: seats, round: 0 };
  const { decision, variantView } = view;
  if (!decision || !variantView) return;
  return {
    revision: view.revision,
    moment: decision.kind,
    ...(decision.kind === "public" && { step: variantView.step }),
    startsAt: decision.startedAt,
    endsAt: decision.closesAt,
    seats,
    alive: view.players.filter(p => p.alive).length,
    round: view.round,
    ...(decision.kind === "finished" && { winner: view.winner }),
  };
}

// Everyone votes at once here. Every other public step is one voice and a listening table.
const ballots = new Set(["lynch", "install", "badge", "plurality", "accusation"]);

function stateOf({ moment, step, winner }: PublicTable) {
  switch (moment) {
    case "lobby": return "lobby";
    case "opening": return "briefing";
    case "secret": return "secret";
    case "public": return step && ballots.has(step) ? "ballot" : "table";
    case "finished": return winner === "good" || winner === "evil" ? `finished.${winner}` : "finished.other";
  }
}

export function sceneFor(table: PublicTable): Scene {
  const { seats, alive, round, startsAt, endsAt } = table;
  return {
    seq: table.revision,
    state: stateOf(table),
    params: {
      // Every death brings the end closer. A match can run down to its last two players.
      tension: seats > 2 ? Math.min(1, (seats - alive) / (seats - 2)) : 0,
      alive: seats ? alive / seats : 1,
      round,
    },
    ...(startsAt !== undefined && { window: { startsAt, endsAt: endsAt ?? null } }),
  };
}

/** Sounds for what just happened in public. The end comes last, because the last cue wins. */
export function cuesBetween(before: PublicTable | undefined, after: PublicTable) {
  if (!before || after.revision <= before.revision) return [];
  const names: string[] = [];
  if (before.moment === "lobby" && after.moment !== "lobby") names.push("match.start");
  if (after.alive < before.alive) names.push("player.out");
  if (after.moment === "finished" && before.moment !== "finished") names.push("match.end");
  return names.map(name => ({ name, id: `${name}:${after.startsAt}` }));
}

/** A starting point for the composer. */
export const midnightWatch: ScoreMap = {
  states: {
    lobby: "lobby", briefing: "briefing", secret: "night", table: "day", ballot: "vote",
    "finished.good": "good", "finished.evil": "evil", "finished.other": "lobby",
  },
  layers: [
    { part: "bass", param: "tension", from: 0.2, to: 0.4 },
    { part: "drums", param: "tension", from: 0.5, to: 0.8 },
  ],
  cues: { "match.start": "opening-bell", "player.out": "low-impact", "match.end": "final-hit" },
};

/** Follow one seat's view of a match. Pass every view, in any order, as often as it arrives. */
export function followMatch(player: ScorePlayer) {
  const score = createScore(player);
  let before: PublicTable | undefined;
  return {
    update(view: View) {
      const table = publicTable(view);
      if (!table || (before && table.revision <= before.revision)) return;
      score.apply(sceneFor(table));
      for (const { name, id } of cuesBetween(before, table)) score.cue(name, { id });
      before = table;
    },
    close: score.close,
  };
}
