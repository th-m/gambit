// Playwright records every expect as a step. These checks run on every seat at
// every move, so they use plain assertions to keep long games fast.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import defaults from "../preview/variant-defaults.json";
import type { GameAction, Theme, Timers, VariantView, View } from "../preview/game";

/** The second Werewolf edition: a plurality vote, and the pack must outlast everyone. */
export const millers = { ...defaults.hunt, edition: "millers", victory: ["packGone", "goodGone"].map(kind => ({ kind, threshold: 1, timing: "now" })) };
export type Format = keyof typeof defaults;
export type Goal = "good" | "evil";
type Table = Awaited<ReturnType<typeof openTen>>;

// No name may contain another. Options identify a player by name.
const names = ["Adler", "Brook", "Coral", "Delta", "Elmer", "Fjord", "Golda", "Heath", "Ivory", "Jonas",
  "Karst", "Lumen", "Mirth", "Nyxie", "Orbit", "Perch", "Quill", "Rusty", "Sable", "Tully"];
// The table sees these characters. Only the paired identity or trial cards are secret.
const openCharacters = (mode: Format) => mode === "marshal" || mode === "hearing";

/** Fill a loopback room with people, ten unless told otherwise, through the same commands the browser sends. */
export async function openTen(endpoint: string, mode: Format, { size = 10, variant = defaults[mode], ...settings }: { size?: number; variant?: object; theme?: Theme; timers?: Timers } = {}) {
  const seats = names.slice(0, size).map((_, i) => i);
  const ids = seats.map(() => randomUUID());
  let code = "";
  const send = (i: number, action: Partial<GameAction> & { id?: string }) => fetch(endpoint, {
    method: "POST",
    headers: { authorization: "Bearer " + ids[i], "content-type": "application/json" },
    body: JSON.stringify({ id: randomUUID(), ...(code ? { code } : {}), ...action }),
  });
  async function play(i: number, action: Partial<GameAction> & { id?: string }): Promise<View> {
    const response = await send(i, action);
    if (!response.ok) throw Error(`${mode}: seat ${i} ${action.type}: ${await response.text()}`);
    return response.json();
  }
  let view = await play(0, { type: "create" });
  code = view.code;
  view = await play(0, { type: "confirm", revision: view.revision, name: names[0] });
  view = await play(0, { type: "settings", revision: view.revision, size, variant: variant as GameAction["variant"], ...settings });
  for (const i of seats.slice(1)) {
    view = await play(i, { type: "join", guest: true } as Partial<GameAction>);
    view = await play(i, { type: "confirm", revision: view.revision, name: names[i] });
  }
  const read = (i: number) => play(i, { type: "view" });
  return { mode, code, ids, send, play, read, all: () => Promise.all(seats.map(read)), lobby: view };
}

/** Start twice with one command ID. The second must not deal again or add time. */
export async function startTen(table: Table) {
  const start = { id: randomUUID(), type: "start" as const, revision: (await table.read(0)).revision };
  const first = await table.play(0, start);
  assert.deepEqual(await table.play(0, start), first, "a repeated Start changed the table");
  const views = await table.all();
  for (const v of views) {
    assert.equal(v.revision, first.revision);
    assert.equal(v.variantView!.wave, first.variantView!.wave);
  }
  return views;
}

/** Every seat agrees on the public table, and nobody receives another seat's secrets. */
export function watch(mode: Format) {
  let before: View[] | undefined;
  return (views: View[]) => {
    const shared = (v: View) => {
      const { players, table, publicLog, phase, round, wave } = v.variantView!;
      return { players, table, publicLog, phase, round, wave, revision: v.revision, game: v.phase, winner: v.winner, reason: v.reason };
    };
    const over = views[0].phase === "finished";
    const pending = views.filter(v => v.actions.includes("respond"));
    for (const [i, v] of views.entries()) {
      assert.equal(v.me, i);
      assert.equal(v.variant!.mode, mode);
      assert.equal(v.variant!.rules, 1);
      assert(!("roles" in v.variant!), "the lineup leaked");
      assert.deepEqual(v.players.map(p => p.name), names.slice(0, views.length));
      assert(!v.players.some(p => p.bot || p.role));
      assert.deepEqual(shared(v), shared(views[0]), `seat ${i} sees a different table`);
      if (!over) for (const [j, p] of v.variantView!.players.entries()) {
        for (const secret of ["side", "hand", "trials", "log", "character"]) assert(!(secret in p), `seat ${i} received the ${secret} of seat ${j}`);
        const marshal = mode === "marshal" && j === v.variantView!.table?.marshal;
        if (p.alive) {
          assert.equal("role" in p, openCharacters(mode), `seat ${i} sees the wrong role detail for seat ${j}`);
          assert(marshal || !p.identity, `seat ${i} received the identity of seat ${j}`);
        }
      }
      if (before) {
        assert.equal(v.meMember, before[i].meMember);
        assert.equal(v.variantView!.role, before[i].variantView!.role);
        assert(v.revision >= before[i].revision);
        if (v.variantView!.wave === before[i].variantView!.wave && v.deadline) assert.equal(v.deadline, before[i].deadline, "a deadline moved");
      }
    }
    assert(new Set(pending.map(v => v.deadline)).size <= 1, "one decision has two deadlines");
    assert(over || pending.length > 0, "nobody can act");
    before = views;
    return pending;
  };
}

/**
 * Choose one of a seat's own legal options so the table drifts toward a goal.
 * The ten test players cooperate. The server still deals and rules on everything.
 */
export function steer(goal: Goal, view: View, views: View[]): number {
  const game = view.variantView!;
  const { prompt, options } = game;
  const side = (i: number) => views[i].variantView!.side;
  const role = (i: number) => views[i].variantView!.role;
  const target = (option: string) => names.findIndex(n => option.includes(n));
  const best = (score: (option: string, player: number) => number) => {
    const scores = options.map(o => score(o, target(o)));
    return scores.indexOf(Math.max(...scores));
  };
  const word = (pattern: RegExp) => Math.max(0, options.findIndex(o => pattern.test(o)));
  // Good needs every opponent gone, including independents. Evil needs Good gone.
  const foe = (i: number) => i >= 0 && (goal === "good" ? side(i) !== "good" : side(i) === "good");
  const friend = (i: number) => i >= 0 && !foe(i);
  const settle = (i: number) => (foe(i) ? 100 : 0) - i;

  switch (view.variant!.mode) {
    case "mission":
      if (prompt.startsWith("Propose")) return best((_, i) => friend(i) ? 1 : 0);
      if (prompt.startsWith("Send")) return word(/^Approve/);
      if (prompt.startsWith("Who is")) return best((_, i) => (role(i) === "seer") === (goal === "evil") ? 1 : 0);
      return goal === "evil" ? word(/fail/i) : word(/^Pass/);
    case "election":
      if (prompt.startsWith("Nominate")) return best((_, i) => goal === "evil" && game.table!.quiet! >= 3 && role(i) === "usurper" ? 2 : friend(i) ? 1 : 0);
      if (prompt.startsWith("Elect")) return word(/^Yes/);
      if (prompt.startsWith("Discard")) return word(goal === "good" ? /^Quiet/ : /^Open/);
      if (prompt.startsWith("Select")) return word(goal === "good" ? /^Open/ : /^Quiet/);
      if (prompt.startsWith("Execute")) return best((_, i) => goal === "good" && role(i) === "usurper" ? 200 : settle(i));
      return 0;
    case "hunt":
      if (/^(Nominate|Second)/.test(prompt)) return goal === "good" ? best((o, i) => foe(i) ? 2 : /nobody|not/.test(o) ? 1 : 0) : 0;
      if (prompt.startsWith("Who should be eliminated")) return best((_, i) => settle(i));
      if (prompt.startsWith("Eliminate")) return word(goal === "good" ? /^Eliminate/ : /^Spare/);
      // The pack must agree. The lowest living seat is an easy signal.
      if (/victim/.test(prompt)) return best((_, i) => (side(i) === "good" ? 100 : 0) - i);
      return 0;
    case "hearing":
      // Confessions resolve before the night's victim. Reveal a Witch card
      // when playing for Good, even if a Conspiracy moved it to a new seat.
      if (prompt.startsWith("Confess")) return goal === "good" ? word(/^Reveal Witch$/) : 0;
      // A Conspiracy can hand a Witch card to the Black Cat's holder. Exposing
      // the last one gives Good the game, so Evil turns up another card.
      if (/trial cards$/.test(prompt)) {
        const hidden = views[target(prompt)].variantView!.trials!.filter(t => !t.revealed);
        return Math.max(0, hidden.findIndex(t => (t.name === "Witch") === (goal === "good")));
      }
      if (/victim/.test(prompt)) return best((_, i) => (side(i) === "good" ? 100 : 0) - i);
      if (/Black Cat$/.test(prompt)) return best((_, i) => settle(i));
      if (/play any number/.test(prompt)) return best((o, i) =>
        /^(Whispered|Sworn|Star)/.test(o) && foe(i) ? 100 + (game.players[i].accusations ?? 0) * 10 - i : o.startsWith("Draw") ? 1 : 0);
      return 0;
    default: {
      const attacked = /^(A shot|Answer|Two dodges|This hit)/.test(prompt);
      if (attacked) return friend(view.me) ? options.length - 1 : 0;
      if (!prompt.startsWith("Play a card")) return 0;
      const marshal = game.table!.marshal;
      const thin = game.table!.deck! + game.table!.discard! < 4;
      return best((o, i) => {
        if (o.startsWith("End")) return 1;
        // With every other card in someone's hand, a draw card only draws itself again.
        if (i < 0) return thin || goal === "good" && /^(Crossfire|Standoff|Ambush)/.test(o) ? 0 : 2;
        if (goal === "evil") return i === marshal ? 4 : foe(i) ? 3 : 0;
        return foe(i) ? 3 : 0;
      });
    }
  }
}

export const nominating = (game: VariantView) => /^(Nominate a player|Second the nomination)/.test(game.prompt);

/** Play to the reveal. Simultaneous answers arrive together, as ten phones would send them. */
export async function finishTen(table: Table, goal: Goal, check = watch(table.mode)) {
  const answers: number[] = [];
  for (let step = 0; step < 1200; step++) {
    const views = await table.all();
    const pending = check(views);
    if (views[0].phase === "finished") return { views, answers };
    // The first nomination settles an open floor, so only one person speaks.
    const speaking = nominating(pending[0].variantView!)
      ? [pending.find(v => steer(goal, v, views) > 0)].filter(v => v !== undefined) : pending;
    const moves = (speaking.length ? speaking : pending).map(v => ({
      seat: v.me, id: randomUUID(), type: "respond" as const, revision: v.revision,
      wave: v.variantView!.wave, choice: steer(goal, v, views),
    }));
    answers.push(moves.length);
    // Every other group decision has one early answer. It must not move anyone's
    // deadline or show the others anything new.
    const rest = [...moves];
    if (moves.length > 1 && step % 2) {
      const { seat, ...move } = rest.shift()!;
      await table.play(seat, move);
      const waiting = check(await table.all()).map(v => v.me);
      assert.deepEqual(waiting, rest.map(m => m.seat), "an early answer changed who must act");
    }
    // One phone in each wave sends its move twice, as a retry would.
    const { seat: again, ...retry } = rest[step % rest.length];
    await Promise.all([...rest.map(({ seat, ...move }) => table.play(seat, move)), table.play(again, retry)]);
    const next = await table.read(0);
    assert.equal(next.revision, views[0].revision + moves.length, "an answer was lost or counted twice");
  }
  throw Error(`${table.mode} did not reach a result`);
}
