// What the table's music may know about a match, and how a match becomes facts and events.
import { Score, type LiveScore, type PlayerFactory } from "@soundsculpt/sdk/score";
import type { View } from "./game";
import { dayIsHeardFrom, game, score, type Names } from "./score-files";

/**
 * Facts the whole table can already see. Everything below reads only this, so a role, a
 * clue, an unfinished move or the name of a secret step has no path to the speaker.
 */
export type PublicTable = {
  revision: number;
  pace: "lobby" | "opening" | "secret" | "public" | "finished";
  /** The public step being decided. Absent while the table acts in secret. */
  step?: string;
  /** When the step began, in server time. It names what happened then. */
  startedAt?: number;
  seats: number;
  alive: number;
  winner?: string;
};

/** The pilot is The midnight watch on the reference rules. Classic Hunt has no music. */
export const hasScore = ({ variant }: View) => variant?.mode === "hunt" && variant.rules === 1;

export function publicTable(view: View): PublicTable | undefined {
  if (!hasScore(view)) return;
  const { decision, players, revision, variantView } = view;
  const seats = players.length;
  if (view.phase === "lobby") return { revision, pace: "lobby", seats, alive: seats };
  if (!decision || !variantView) return;
  return {
    revision,
    pace: decision.kind,
    ...(decision.kind === "public" && { step: variantView.step }),
    startedAt: decision.startedAt,
    seats,
    alive: players.filter(p => p.alive).length,
    ...(decision.kind === "finished" && { winner: view.winner }),
  };
}

// Everyone votes at once here. Every other public step is one voice and a listening table.
const ballots = new Set(["lynch", "install", "badge", "plurality", "accusation"]);

function momentOf({ pace, step, winner }: PublicTable): Names["facts"]["moment"] {
  switch (pace) {
    case "lobby": return "lobby";
    case "opening": return "briefing";
    case "secret": return "night";
    case "public": return step && ballots.has(step) ? "vote" : "day";
    // A draw, or a player who wins alone, goes back to the quiet of the lobby.
    case "finished": return winner === "good" || winner === "evil" ? winner : "lobby";
  }
}

export function factsOf(table: PublicTable): Names["facts"] {
  const { alive, seats } = table;
  return {
    moment: momentOf(table),
    // Every death brings the end closer. A match can run down to its last two players.
    tension: seats > 2 ? Math.min(1, (seats - alive) / (seats - 2)) : 0,
  };
}

/** The music rests now because people talk, not because something broke. */
export const isQuietOnPurpose = ({ moment, tension }: Names["facts"]) => moment === "day" && tension < dayIsHeardFrom;

/** What just happened in public. The score decides which one is heard when they meet. */
export function eventsBetween(before: PublicTable | undefined, after: PublicTable) {
  if (!before || after.revision <= before.revision) return [];
  const names: Names["event"][] = [];
  if (before.pace === "lobby" && after.pace !== "lobby") names.push("match.start");
  if (after.alive < before.alive) names.push("player.out");
  if (after.pace === "finished" && before.pace !== "finished") names.push("match.end");
  return names.map(name => ({ name, id: String(after.startedAt) }));
}

/** Follows one seat's view of a match. Pass every view, in any order, as often as it arrives. */
export function followMatch(player: PlayerFactory) {
  const live: LiveScore<Names> = Score.create<Names>({ score, game }, { player });
  let before: PublicTable | undefined;
  return {
    live,
    update(view: View) {
      const table = publicTable(view);
      if (!table || (before && table.revision <= before.revision)) return;
      live.update(factsOf(table));
      for (const { name, id } of eventsBetween(before, table)) live.event(name, { id });
      before = table;
    },
  };
}
