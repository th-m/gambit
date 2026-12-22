// Compare the shipped guide’s WebAssembly rules to the measured native trials.
// Use the same names, automatic choices, configurations and seed sequences.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";

process.chdir(import.meta.dir);
const guide = readFileSync(process.env.GUIDE || "../gambit-characters.html", "utf8");
const archive = resolve(process.env.FORMATS_STUDY || "../formats-study", "archive.json.gz");
const { scenarios } = JSON.parse(gunzipSync(readFileSync(archive)).toString("utf8"));
const wasm = guide.match(/const kernelBytes="([^"]+)";/)?.[1];
const defaults = guide.match(/const variantDefaults=(.*);\n/)?.[1];
assert.ok(wasm && defaults, "Guide is missing the current rules.");
const presets = JSON.parse(defaults);
const wrapper = readFileSync("variants.js", "utf8").split("function installFormats()")[0];
assert(guide.includes(wrapper), "Guide changed its rules bridge.");
const engine = new Function(wrapper + ";return createRuleEngine")()(wasm);
const outcomes: Record<string, string> = { good: "G", evil: "E", draw: "D" };
const bit = (v: boolean) => (v ? "1" : "0");
let games = 0,
  cases = 0,
  blocked = 0,
  originals = 0,
  bindings = 0;
for (const row of scenarios) {
  const { config, mode, trials, roster, count, seed, id } = row;
  const label = [mode, row.kind, id || row.name || "default", row.side].filter(Boolean).join(" / ");
  const invoke = (op: string, key?: number) => engine({ op, config, n: 8, seed: key });
  if (row.blocked) {
    assert.throws(
      () => invoke("validate"),
      (ex: Error) => ex.message === row.blocked,
      label,
    );
    blocked++;
    continue;
  }
  if (row.kind === "base") {
    assert.deepEqual(config, presets[mode], label);
    originals++;
  }
  assert.equal(invoke("validate"), true, label);
  assert.deepEqual(invoke("defaults"), roster, label);
  const roles = new Map(invoke("catalog").map((c: any) => [c.id, c]));
  for (const member of row.members || [row.rule]) {
    assert.deepEqual(roles.get(member.id), member, label + " / " + member.id);
    bindings++;
  }
  const offsets = new Set<number>([
    0,
    Math.floor(count / 2),
    count - 1,
    trials.activated.indexOf("1"),
    trials.goals.indexOf("1"),
    trials.personal.indexOf("1"),
  ]);
  for (const k of offsets) {
    if (k < 0) continue;
    const key = (seed + k) >>> 0,
      note = label + " / " + key;
    const result = invoke("auto", key);
    assert.equal(outcomes[result.winner], trials.winners[k], note);
    assert.equal(bit(result.personalWins.length > 0), trials.personal[k], note);
    assert.equal(bit(result.personalRoles.includes(id)), trials.goals[k], note);
    assert.equal(bit(result.activated.includes(id)), trials.activated[k], note);
    assert(trials.rounds[result.round] && trials.reasons[result.reason], note);
    if (row.kind === "base") {
      const end = [
        result.winner,
        result.round,
        ...result.standing,
        result.nightHits,
        result.played,
        result.nightbinderAlive,
      ].join("/");
      assert(trials.endpoints[end], note);
    }
    games++;
  }
  cases++;
}
assert.equal(originals, 5);
assert.equal(cases + blocked, scenarios.length);
assert(cases >= 500);
console.log("Matched guide and native study", { cases, blocked, bindings, games });

// Script legal choices for conditional powers which the default strategy rarely
// encounters. Never edit a game state or count these plays in the simulation.
function checkPrivate(
  mode: string,
  id: string,
  kind: string,
  message: string,
  choose: (seat: number, view: any, names: Record<string, string>) => string | undefined,
) {
  const { config, seed } = scenarios.find((r: any) => r.mode === mode && r.id === id && r.kind === kind);
  let turn = engine({ op: "start", config, n: 8, seed });
  const names = Object.fromEntries(turn.views.map((p: any, i: number) => [p.role, p.players[i].name]));
  for (let n = 0; n < 120; n++) {
    const holder = turn.views.find((p: any) => p.role === id);
    if (holder.log.some((x: string) => x.includes(message))) {
      assert(holder.players[turn.views.indexOf(holder)].alive);
      for (const v of turn.views) {
        if (v.role !== id) assert(!v.log.some((x: string) => x.includes(message)), id + " clue leaked");
        assert(!v.publicLog.some((x: string) => x.includes(message)), id + " message leaked");
      }
      console.log("Private trigger confirmed", mode, id, message, "after", n, "choices");
      return;
    }
    const seat = turn.choices.findIndex((i: number | null) => i !== null);
    if (seat < 0) break;
    const view = turn.views[seat];
    const option = choose(seat, view, names);
    const choice = option === undefined ? turn.choices[seat] : view.options.indexOf(option);
    assert(choice >= 0, id + " · " + option + " · " + JSON.stringify(view.options));
    turn = engine({ op: "act", state: turn.state, n: 8, seat, choice });
  }
  assert.fail(mode + " / " + id + " missed private trigger");
}
// Four voters approve, four reject. Only the Dissenter learns the answer.
for (const mode of ["mission", "election"]) {
  checkPrivate(mode, "dissenter", "role", "An Evil player approved", (seat, view) =>
    view.options.includes("Abstain") ? (seat < 4 ? "Yes" : "No") : undefined,
  );
}
// The Assassin can legally strike an ally. Sanctuary resists the first hit.
checkPrivate("mission", "sanctuary", "reverse", "Your protection stopped a hit.", (_, view, names) => {
  if (view.options.includes("Abstain")) return "Yes";
  if (view.prompt.startsWith("Choose a crewmate") && view.options.includes(names.assassin))
    return names.assassin;
  if (view.role === "assassin" && view.prompt.startsWith("Commit your secret ballot"))
    return "Pass + strike " + names.sanctuary;
});
// A skipped night strike provides a favorable result for a subsequent check.
checkPrivate("hunt", "cartographer", "role", "Matching apparent sides", (_, view, names) => {
  if (view.options.includes("Stand down")) return "Stand down";
  if (view.phase === "vote" && view.options.includes(names.wolf)) return names.wolf;
  if (view.role === "cartographer" && view.phase === "hunt") return view.options.at(-1);
});
