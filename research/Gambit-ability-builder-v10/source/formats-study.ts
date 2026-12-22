// Run with Bun. Source snapshots and archived results are kept separate.
// GAMBIT_REPO can be set to the live checkout. By default use source/shared.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";

process.chdir(import.meta.dir);
const repo = resolve(process.env.GAMBIT_REPO || "shared");
const crate = join(repo, "backend/variants");
const read = (s: string) => readFileSync(s, "utf-8");
const defaults = JSON.parse(read(join(repo, "preview/variant-defaults.json")));
const catalog = JSON.parse(read("../gambit-characters.json")).characters;
const library = new Map<string, any>(catalog.map((r: any) => [r.id, r]));
assert.equal(library.size, 100);
const start = 241022101;
const modes = ["mission", "election", "hunt", "hearing", "marshal"];
const labels = ["Avalon", "Secret Hitler", "Werewolf", "Salem", "BANG!"];
const names = Object.fromEntries(modes.map((m, i) => [m, labels[i]]));
const smoke = process.argv.includes("--smoke");
const pilot = process.argv.includes("--pilot");
const dir =
  smoke || pilot
    ? resolve(process.env.TMPDIR || "/tmp", pilot ? "gambit-formats-pilot" : "gambit-formats-smoke")
    : resolve("../formats-study");
const save = (p: string, v: string | Buffer) => writeFileSync(join(dir, p), v);
const digest = (v: Buffer | string) => createHash("sha256").update(v).digest("hex");
const json = (v: any) => JSON.stringify(v, null, 2) + "\n";
const sha = () => {
  const files = [
    "Cargo.toml",
    "Cargo.lock",
    "examples/format_study.rs",
    ...readdirSync(join(crate, "src"), { recursive: true })
      .filter((f) => typeof f === "string" && f.endsWith(".rs"))
      .sort()
      .map((f) => "src/" + f),
  ];
  const src = Object.fromEntries(files.map((f) => [f, digest(readFileSync(join(crate, f)))]));
  src["preview/variant-defaults.json"] = digest(readFileSync(join(repo, "preview/variant-defaults.json")));
  src["preview/variant-catalog.json"] = digest(readFileSync(join(repo, "preview/variant-catalog.json")));
  src["gambit-characters.json"] = digest(readFileSync("../gambit-characters.json"));
  return src;
};
const engine = (jobs: any[]) => {
  const output = execFileSync(join(crate, "target/release/examples/format_study"), [], {
    encoding: "utf8",
    input: JSON.stringify(jobs),
    maxBuffer: 128 * 1024 * 1024,
  });
  const rows = JSON.parse(output);
  assert.equal(rows.length, jobs.length);
  return rows;
};
const std = (m: string) => defaults[m];
const sideSlots = { good: ["villager", "deputy"], evil: ["minion", "wolf", "outlaw"] };
const groupings = [
  [
    "mission",
    "Clashing clues",
    "Seer, Oracle and Phantom share the table. The Oracle must weigh conflicting candidates.",
    ["seer", "oracle", "villager", "villager", "villager", "assassin", "insider", "phantom"],
  ],
  [
    "mission",
    "The escort",
    "The Assassin faces a Guardian, a Ferryman and a Soldier. The first defends, the second intercepts and the third can resist a strike.",
    ["seer", "guardian", "ferryman", "soldier", "villager", "assassin", "insider", "minion"],
  ],
  [
    "mission",
    "Contested trial",
    "Judge, Special Prosecutor, Advocate and Pardoner share a courtroom with the Bookmaker.",
    ["seer", "judge", "special-prosecutor", "advocate", "pardoner", "assassin", "insider", "bookmaker"],
  ],
  [
    "election",
    "Under scrutiny",
    "Tracker and Lamplighter gather clues while the Doorman watches for a scan.",
    ["tracker", "lamplighter", "fortune-teller", "villager", "villager", "usurper", "insider", "doorman"],
  ],
  [
    "hunt",
    "Two tails",
    "Detective, Tail and Glassblower watch for activity. The Spy watches from the other side.",
    ["seer", "hunter", "tail", "detective", "glassblower", "villager", "wolf", "ash-regent"],
  ],
  [
    "hearing",
    "Inheritance",
    "Second Chair, Inheritor and Estate Keeper wait for losses. Scavenger can profit from them.",
    [
      "examiner",
      "magistrate",
      "second-chair",
      "inheritor",
      "estate-keeper",
      "nightbinder",
      "scavenger",
      "minion",
    ],
  ],
  [
    "marshal",
    "Borrowed resources",
    "Quartermaster, Gambler and Survivor share the table with a Thief, Scavenger and the Renegade.",
    ["marshal", "quartermaster", "gambler", "survivor", "renegade", "outlaw", "thief", "scavenger"],
  ],
] as const;

function plan() {
  const cases: any[] = [];
  for (const mode of modes) {
    const config = std(mode);
    const [roster, details] = engine(["deal", "catalog"].map((op) => ({ op, config })));
    assert.ok(Array.isArray(roster) && roster.length === 8, mode + " " + JSON.stringify(roster));
    assert.ok(Array.isArray(details), mode + " " + JSON.stringify(details));
    const mapped = new Map<string, any>(details.map((r: any) => [r.id, r]));
    const side = (id: string) => mapped.get(id)?.side;
    const tally = (ids: string[]) => ids.map(side).sort().join("/");
    assert.equal(roster.map(side).filter(Boolean).length, 8);
    const count = smoke ? 12 : pilot ? 1000 : 10000;
    cases.push({
      kind: "base",
      mode,
      config,
      title: config.title,
      setup: config,
      roster,
      seed: start,
      count,
    });
    for (const role of catalog) {
      const id = role.id;
      const profile = mapped.get(id);
      assert.ok(profile, mode + " • " + id);
      const primary = profile.side;
      assert(
        ["good", "evil", "neutral"].includes(primary),
        mode + " • " + id + " • " + JSON.stringify(profile),
      );
      const flexible = role.alignment === "either" && primary !== "neutral";
      for (const side of flexible ? [primary, primary === "good" ? "evil" : "good"] : [primary]) {
        const onOtherSide = side !== primary;
        const kind = onOtherSide ? "reverse" : "role";
        const slots = roster.slice();
        const old = slots.indexOf(id);
        const changed = old < 0 || onOtherSide;
        const sides: Record<string, string> | undefined = onOtherSide ? { [id]: side } : undefined;
        const changes: string[] = [];
        if (changed) {
          const basics = sideSlots[side as "good" | "evil"];
          assert(basics, mode + " " + id + " " + side);
          const index = slots.findLastIndex((r: string) => basics.includes(r));
          assert(index >= 0, mode + " " + id);
          if (old >= 0) {
            const swap = roster.find((r: string) => sideSlots[primary as "good" | "evil"].includes(r));
            assert.ok(swap);
            changes.push(`${id} → ${swap}`);
            slots[old] = swap;
          }
          changes.push(`${slots[index]} → ${id}`);
          slots[index] = id;
        }
        const candidate = { ...config, roles: slots, ...(sides ? { sides } : {}) };
        const factions = slots
          .map((r: string) => sides?.[r] ?? mapped.get(r).side)
          .sort()
          .join("/");
        assert.equal(factions, tally(roster), mode + " • " + id + " • " + factions);
        cases.push({
          kind,
          mode,
          id,
          name: role.name,
          side,
          changes,
          config: candidate,
          roster: slots,
          count: smoke ? 3 : pilot ? 75 : 500,
          seed: start,
        });
      }
    }
    for (const [m, title, detail, roles] of groupings.filter((r) => r[0] === mode)) {
      assert.equal(tally(roles.slice()), tally(roster), mode + " • " + title);
      cases.push({
        kind: "combo",
        mode: m,
        name: title,
        detail,
        config: { ...config, roles },
        roster: roles,
        seed: start,
        count: smoke ? 5 : pilot ? 200 : 2000,
      });
    }
  }
  const checks = engine(cases.map((r) => ({ op: "check", config: r.config })));
  const traits = engine(cases.map((r) => ({ op: "catalog", config: r.config })));
  for (const [i, r] of cases.entries()) {
    const list = traits[i];
    if (checks[i] !== true) {
      assert(["role", "reverse"].includes(r.kind), JSON.stringify([r.mode, r.name, checks[i]]));
      r.blocked = checks[i].error;
      continue;
    }
    assert(Array.isArray(list), JSON.stringify(list));
    const byId = new Map<string, any>(list.map((d: any) => [d.id, d]));
    r.members = Array.from(new Set<string>(r.roster)).map((id) => byId.get(id));
    assert(r.members.every(Boolean));
    if (r.id) {
      const row = byId.get(r.id);
      assert.equal(row?.side, r.side, r.mode + " • " + r.id + " • " + r.side);
      r.rule = row;
      assert(!row.blocked, JSON.stringify(row));
    }
  }
  return cases;
}

// Targeted follow-up only. Change the companions surrounding a role and
// reuse the start of the same seed stream. These rows are never pooled with
// preset wins or single substitutions.
const personalRoles = ["renegade", "last-witness", "survivor", "charmer"];
const ordinary = ["minion", "villager"];
function challenge(r: any) {
  const special = r.id;
  const fixed = new Set([
    special,
    ...(
      {
        mission: ["seer", "assassin"],
        election: ["usurper"],
        hearing: ["nightbinder", "examiner", "magistrate"],
        hunt: ["seer", "hunter"],
        marshal: ["marshal", "renegade"],
      } as Record<string, string[]>
    )[r.mode],
  ]);
  const sides: Record<string, string> = { ...r.config.sides };
  const roles: string[] = r.roster.slice(),
    changes: string[] = [];
  const sideOf = (id: string) => {
    const side = library.get(id)?.alignment;
    return sides[id] || (["wolf", "outlaw"].includes(id) || side === "evil" ? "evil" : "good");
  };
  // Using both private scans and strikes gives reactive roles a chance to
  // fire. Preserve preset anchors and the original side counts.
  const [objective, allies] = (() => {
    if (special === "phantom") return ["Pair the Phantom with the Oracle.", ["oracle"]] as const;
    if (["doorman", "inkreader"].includes(special))
      return ["Add direct checks.", ["fortune-teller", "lamplighter", "opportunist", "martyr"]] as const;
    if (["second-chair", "inheritor", "estate-keeper", "echo"].includes(special))
      return [
        "Put shareable clues and transferable powers beside attacks.",
        ["scavenger", "fortune-teller", "vigilante", "quartermaster", "sniper"],
      ] as const;
    if (
      [
        "dissenter",
        "censor",
        "gallery-clerk",
        "judge",
        "magistrate",
        "special-prosecutor",
        "stonewall",
        "pardoner",
        "barrister",
        "advocate",
      ].includes(special)
    )
      return [
        "Add voting pressure, credible evidence and direct threats.",
        ["judge", "special-prosecutor", "chancellor", "bookmaker", "executioner"],
      ] as const;
    if (["cartographer", "kingmaker", "renegade"].includes(special))
      return [
        "Give both sides a chance to gain events.",
        ["guardian", "watch-captain", "ferryman", "turncoat", "fixer"],
      ] as const;
    return [
      "Add direct attacks to test protection, loss and survival.",
      ["vigilante", "gunslinger", "turncoat", "writ-bearer", "sniper", "executioner"],
    ] as const;
  })();
  for (const wanted of allies) {
    if (roles.includes(wanted)) {
      fixed.add(wanted);
      continue;
    }
    const needed = sideOf(wanted);
    const simple = sideSlots[needed as "good" | "evil"];
    const candidates = roles
      .map((v, i) => ({ v, i }))
      .filter((x) => !fixed.has(x.v) && sideOf(x.v) === needed);
    const slot =
      candidates.find((x) => simple.includes(x.v) && !["wolf", "outlaw"].includes(x.v)) ||
      candidates.find((x) => x.v !== "wolf" && x.v !== "outlaw") ||
      candidates.find((x) => roles.filter((q) => q === x.v).length > 1);
    if (!slot) continue;
    changes.push(slot.v + " → " + wanted);
    roles[slot.i] = wanted;
    fixed.add(wanted);
  }
  if (!changes.length) return null;
  assert(roles.includes(special));
  const config = { ...r.config, roles };
  return {
    kind: "support",
    id: r.id,
    name: r.name,
    mode: r.mode,
    side: r.side,
    config,
    roster: roles,
    seed: r.seed,
    count: smoke ? 2 : pilot ? 30 : 200,
    changes,
    detail: objective,
    reason: r.trials.activated.includes("1") ? "goal" : "marker",
  };
}
function play(cases: any[]) {
  const permitted = cases.filter((r) => !r.blocked);
  const games = permitted.reduce((a, v) => a + v.count, 0);
  console.log(
    "Queued",
    games,
    "games in",
    permitted.length,
    "cases.",
    cases.length - permitted.length,
    "blocked.",
  );
  const jobs = permitted.map(({ id, kind, config, count, seed }) => ({
    op: "run",
    base: kind === "base",
    id,
    config,
    count,
    seed,
  }));
  const trials = engine(jobs);
  for (const [i, t] of trials.entries()) {
    assert(!t.error, JSON.stringify([permitted[i].mode, permitted[i].name, t]));
    permitted[i].trials = t;
  }
}

function measure() {
  const hashes = sha();
  execFileSync(
    "cargo",
    ["build", "--locked", "--release", "--example", "format_study", "--target-dir", "target"],
    { cwd: crate, stdio: "inherit" },
  );
  const scenarios = plan();
  play(scenarios);
  const requests = scenarios
    .filter(
      (r) =>
        r.kind === "role" &&
        !r.blocked &&
        !ordinary.includes(r.id) &&
        (!r.trials.activated.includes("1") ||
          (personalRoles.includes(r.id) && !r.trials.goals.includes("1"))),
    )
    .map(challenge)
    .filter((r) => r !== null);
  const verified = engine(requests.map((r) => ({ op: "check", config: r.config })));
  const details = engine(requests.map((r) => ({ op: "catalog", config: r.config })));
  const supports = requests.map((support, i) => {
    assert.equal(verified[i], true, JSON.stringify([verified[i], support]));
    const rule = details[i].find((x: any) => x.id === support.id);
    assert.equal(rule.side, support.side);
    return { ...support, rule };
  });
  play(supports);
  scenarios.push(...supports);
  assert.deepEqual(sha(), hashes, "The engine changed during measurement. Rerun with a consistent build.");
  return { hashes, scenarios };
}
const frac = (top: number, n: number) => +((100 * top) / n).toFixed(3);
const count = (s: string, token: string) => s.split(token).length - 1;
function wilson(rate: number, n: number) {
  const z = 1.95996398454,
    zz = z * z,
    half = z * Math.sqrt((rate * (1 - rate) + zz / (4 * n)) / n),
    mid = rate + zz / (2 * n),
    den = 1 + zz / n;
  return [frac(mid - half, den), frac(mid + half, den)];
}

function endpoints(r: any) {
  const groups = Object.entries(r.trials.endpoints as Record<string, number>).map(([key, n]) => {
    const [winner, round, g, e, ind, strikes, played, living] = key.split("/");
    const alive = [Number(g), Number(e), Number(ind)];
    assert(["true", "false"].includes(living));
    assert([...alive, Number(round), Number(strikes), Number(played)].every(Number.isInteger), key);
    return {
      winner,
      round: Number(round),
      alive,
      nightHits: Number(strikes),
      missions: Number(played),
      nightbinderAlive: living === "true",
      count: n,
    };
  });
  type Row = (typeof groups)[number];
  const tally = (select: (x: Row) => boolean) => groups.reduce((n, x) => n + (select(x) ? x.count : 0), 0);
  const avg = (fn: (x: Row) => number) =>
    +(groups.reduce((n, x) => n + fn(x) * x.count, 0) / r.count).toFixed(3);
  const draw = (x: Row) => x.winner === "draw";
  const standing = (x: Row) => x.alive.reduce((s, n) => s + n, 0);
  const data = {
    draws: tally(draw),
    drawsAtCap: tally((x) => draw(x) && x.round === r.config.limit),
    drawsAllAlive: tally((x) => draw(x) && standing(x) === 8),
    drawsWithoutNightbinder: tally((x) => draw(x) && !x.nightbinderAlive),
    drawsWithEvil: tally((x) => draw(x) && x.alive[1] > 0),
    drawsWithGood: tally((x) => draw(x) && x.alive[0] > 0),
    drawsWithoutStrikes: tally((x) => draw(x) && x.nightHits === 0),
    drawsWithBothSides: tally((x) => draw(x) && x.alive[1] > 0 && x.alive[0] > 0),
    atRoundLimit: tally((x) => x.round === r.config.limit),
    meanMissions: avg((x) => x.missions),
    meanAlive: avg(standing),
    noDeaths: tally((x) => standing(x) === 8),
    meanStrikes: avg((x) => x.nightHits),
    noEvil: tally((x) => x.alive[1] === 0),
    noGood: tally((x) => x.alive[0] === 0),
  };
  assert.equal(
    tally((x) => Boolean(x)),
    r.count,
  );
  assert.equal(data.draws, count(r.trials.winners, "D"));
  return data;
}

function summarize(r: any, ref: any) {
  const { trials, config, members, ...out } = r;
  const n = r.count;
  if (r.blocked) return { ...out, count: 0 };
  for (const k of ["personal", "activated", "goals", "winners"]) {
    assert.equal(trials[k]?.length, n, k);
    assert((k === "winners" ? /^[GED]+$/ : /^[01]+$/).test(trials[k]));
  }
  let same = 0,
    up = 0,
    down = 0;
  const winners = trials.winners;
  for (let j = 0; j < n; j++) {
    const a = ref.trials.winners[j],
      b = winners[j];
    if (a === b) same++;
    if (a === "G" && b !== "G") down++;
    if (a !== "G" && b === "G") up++;
  }
  const delta = up - down;
  const sem = Math.sqrt(Math.max(0, up + down - (delta * delta) / n) / (n * (n - 1)));
  const good = count(winners, "G"),
    evil = count(winners, "E"),
    draw = count(winners, "D"),
    personal = count(trials.personal, "1"),
    goals = count(trials.goals, "1"),
    activated = count(trials.activated, "1");
  const { rounds, reasons, activationCounts, objectiveCounts } = trials;
  const sum = (v: Record<string, number>) => Object.values(v).reduce((a, b) => a + b, 0);
  assert.equal(sum(rounds), n);
  assert.equal(sum(reasons), n);
  assert.equal(good + evil + draw, n);
  assert(goals <= personal);
  if (r.kind === "base" || r.changes?.length === 0) assert.equal(same, n);
  if (r.id && r.id !== "villager" && r.id !== "minion") {
    assert.equal(activated, activationCounts[r.id] || 0);
    assert.equal(goals, objectiveCounts[r.id] || 0);
  }
  for (const field of [activationCounts, objectiveCounts]) {
    for (const [id, value] of Object.entries(field)) {
      assert(r.roster.includes(id), id + " not on roster");
      assert(Number(value) <= n);
    }
  }
  const mean = Object.entries(rounds).reduce((a, [k, v]) => a + Number(k) * Number(v), 0) / n;
  return {
    ...out,
    good,
    evil,
    draw,
    personal,
    goals,
    activated,
    goodPct: frac(good, n),
    evilPct: frac(evil, n),
    drawPct: frac(draw, n),
    personalPct: frac(personal, n),
    goalsPct: frac(goals, n),
    activatedPct: frac(activated, n),
    good95: wilson(good / n, n),
    evil95: wilson(evil / n, n),
    draw95: wilson(draw / n, n),
    avgRound: +mean.toFixed(3),
    rounds,
    reasons,
    activationCounts,
    objectiveCounts,
    ends: r.kind === "base" ? endpoints(r) : undefined,
    controlGood: good - delta,
    controlPct: frac(good - delta, n),
    swing: frac(delta, n),
    swing95:
      up + down ? [frac(delta, n) - 196 * sem, frac(delta, n) + 196 * sem].map((v) => +v.toFixed(3)) : null,
    up,
    down,
    changed: n - same,
  };
}

function summarizeAll(record: any) {
  assert.deepEqual(record.hashes, sha(), "Different source snapshot.");
  const { scenarios } = record;
  const outputs = scenarios.map((r: any) =>
    summarize(
      r,
      scenarios.find((x: any) => x.kind === "base" && x.mode === r.mode),
    ),
  );
  const bases = outputs.filter((r: any) => r.kind === "base");
  const supports = outputs.filter((r: any) => r.kind === "support");
  const interactions = outputs.filter((r: any) => r.kind === "combo");
  const variations = outputs.filter((r: any) => r.kind === "role" || r.kind === "reverse");
  assert.equal(bases.length, 5);
  assert.equal(interactions.length, groupings.length);
  for (const mode of modes) {
    const keys = variations.filter((r: any) => r.kind === "role" && r.mode === mode).map((r: any) => r.id);
    assert.deepEqual(keys, Array.from(library.keys()));
    const base = scenarios.find((x: any) => x.kind === "base" && x.mode === mode);
    assert.deepEqual(base.config, std(mode));
    assert.equal(base.count, smoke ? 12 : pilot ? 1000 : 10000);
  }
  const tally = (kind: string) => {
    const all = outputs.filter((r: any) => r.kind === kind);
    const eligible = all.filter((r: any) => !r.blocked);
    return {
      valid: eligible.length,
      blocked: all.length - eligible.length,
      adapted: eligible.filter((r: any) => r.rule?.adapted).length,
      games: eligible.reduce((s: number, r: any) => s + r.count, 0),
      marked: eligible.filter((r: any) => r.activated > 0).length,
      sameRoster: eligible.filter((r: any) => r.changes?.length === 0).length,
      personal: eligible.filter((r: any) => r.goals > 0).length,
    };
  };
  const overview = Object.fromEntries(
    ["base", "role", "reverse", "combo", "support"].map((k) => [k, tally(k)]),
  );
  const n = outputs.reduce((s: number, r: any) => s + r.count, 0);
  const roleEvents = [
    ...new Set(
      outputs
        .flatMap((r: any) => Object.keys(r.activationCounts || {}))
        .filter((id: string) => library.has(id)),
    ),
  ].sort();
  const summary = {
    names,
    modes,
    seed: start,
    seats: 8,
    formatVersion: 1,
    overview,
    n,
    bases,
    interactions,
    variations,
    supports,
    roleEvents,
    pilotCheck:
      smoke || pilot
        ? []
        : JSON.parse(read("formats-pilot.json")).rows.map((past: any) => {
            const index = scenarios.findIndex(
              (row: any) => row.mode === past.mode && row.id === past.id && row.side === past.side,
            );
            const actual = outputs[index];
            assert.deepEqual(scenarios[index].config, past.config);
            assert.equal(actual.seed, past.seed);
            assert.equal(actual.count, past.winners.length);
            return {
              mode: actual.mode,
              id: actual.id,
              name: actual.name,
              side: actual.side,
              count: actual.count,
              before: ["G", "E", "D"].map((k) => count(past.winners, k)),
              after: [actual.good, actual.evil, actual.draw],
            };
          }),
  };
  return summary;
}
const quoted = (cell: any) =>
  '"' +
  String(
    Array.isArray(cell)
      ? cell.join(" / ")
      : typeof cell === "object" && cell
        ? JSON.stringify(cell)
        : (cell ?? ""),
  ).replaceAll('"', '""') +
  '"';
function writeRows(path: string, rows: any[]) {
  const keys = [
    "mode",
    "kind",
    "name",
    "id",
    "side",
    "roster",
    "changes",
    "detail",
    "reason",
    "blocked",
    "phase",
    "adapted",
    "ability",
    "objective",
    "seed",
    "count",
    "good",
    "evil",
    "draw",
    "goodPct",
    "evilPct",
    "drawPct",
    "good95",
    "evil95",
    "draw95",
    "personal",
    "personalPct",
    "goals",
    "goalsPct",
    "activated",
    "activatedPct",
    "controlGood",
    "controlPct",
    "swing",
    "swing95",
    "up",
    "down",
    "changed",
    "avgRound",
    "ends",
    "reasons",
    "rounds",
    "activationCounts",
    "objectiveCounts",
  ];
  save(
    path,
    [keys.join(","), ...rows.map((r) => keys.map((k) => quoted(r[k] ?? r.rule?.[k])).join(","))].join(
      "\n",
    ) + "\n",
  );
}
function notes(s: any) {
  const obs = s.overview;
  const em = (v: number) => v.toLocaleString("en-US");
  const headers = ["Preset", "Games", "Good", "Evil", "Draw", "Personal wins", "Mean rounds"];
  const table = s.bases.map((r: any) => [
    names[r.mode],
    em(r.count),
    r.goodPct.toFixed(2) + "%",
    r.evilPct.toFixed(2) + "%",
    r.drawPct.toFixed(2) + "%",
    em(r.personal),
    r.avgRound.toFixed(2),
  ]);
  const why = (m: string) => s.bases.find((r: any) => r.mode === m);
  const h = why("hearing"),
    t = why("marshal"),
    m = why("mission"),
    e = why("election"),
    w = why("hunt");
  const pc = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(2) + "%" : "n/a");
  return [
    "# Gambit • Eight-player simulations",
    "[Open the interactive report](index.html) · [Build a game](../gambit-characters.html#formats)",
    "## Five unchanged starters",
    [headers, headers.map(() => "---"), ...table].map((row) => "| " + row.join(" | ") + " |").join("\n"),
    "All team percentages use all games, including draws. The Personal wins column counts games where anyone met a personal objective. That can overlap any team result. The default table has one independent Renegade in the card format. In the other four, every seat belongs to Good or Evil.",
    "### Check the endings",
    [
      "- In the mission game, " +
        em(m.reasons["Leader elimination"] || 0) +
        " games ended on a leader claim. The table completed " +
        m.ends.meanMissions.toFixed(2) +
        " missions on average.",
      "- In the election game, " +
        em(e.reasons["The Usurper was elected after enough Quiet orders"] || 0) +
        " games ended with the Usurper elected after the required quiet orders.",
      "- In the hunt, Evil reached pack parity after the vote in " +
        em(w.reasons["Pack parity after the day vote"] || 0) +
        " games.",
      "- In the hearing, " +
        em(h.ends.drawsWithoutNightbinder) +
        " of " +
        em(h.draw) +
        " draws ended without the Nightbinder (" +
        pc(h.ends.drawsWithoutNightbinder, h.draw) +
        "). When that role is eliminated the remaining Evil players cannot initiate the preset’s night strike. A lack of fresh evidence can also prevent a hearing.",
      "- In the card game, " +
        em(t.ends.drawsAtCap) +
        " of " +
        em(t.draw) +
        " draws reached the round limit. Both factions still had survivors in " +
        em(t.ends.drawsWithBothSides) +
        " draws. The decisive rate alone would hide how often the game runs out of rounds.",
    ].join("\n"),
    "## Testing every character",
    "The study scheduled " +
      em(s.n) +
      " simulations across the starting games and separate character experiments. " +
      em(obs.base.games) +
      " belong to the five unchanged starters.",
    [
      "- Default character side • " +
        em(obs.role.valid) +
        " valid of 500, " +
        em(obs.role.blocked) +
        " blocked. " +
        em(obs.role.games) +
        " games. " +
        obs.role.sameRoster +
        " rows explicitly repeat roles already present, checking against the same default games. These replays add no independent evidence.",
      "- Alternate side • " +
        em(obs.reverse.valid) +
        " valid, " +
        em(obs.reverse.blocked) +
        " blocked. " +
        em(obs.reverse.games) +
        " games. Flexible roles play on Evil as well as Good, except the independent Renegade in the card game.",
      "- Follow-up rosters • " +
        obs.support.valid +
        " additional setups and " +
        em(obs.support.games) +
        " games. When a default substitution logged no event or did not reach its personal objective, a support test added appropriate companions such as a scanner, inheritable actions, a voting office or attacks. Ordinary Minions and Villagers have no special power. These follow-ups are exploratory and selected after the primary run.",
      "- Interaction tests • " +
        obs.combo.valid +
        " groups and " +
        em(obs.combo.games) +
        " games. These include conflicting information, protection, trials, tracking, observation, inheritance and resource use. Each group changes more than one role.",
    ].join("\n"),
    "Each character comparison uses " +
      em(s.variations.find((r: any) => r.count).count) +
      " starts against the same seeds in the starter. Replace the last available basic seat of the same faction. The fallback roles are Villager, Minion, Wolf, Deputy and Outlaw. When testing a flexible role already present on Good, put a basic Good character in its place and replace a basic Evil seat with the selected role. Team sizes stay fixed. The independent card-game Renegade remains in that game.",
    "A marker means some activity was recorded for a seat holding that role. This can include clues, powers, objectives, a Judge duty or participation in an Evil strike. A marker on a repeated basic role covers any holder. A zero can reflect an unmet condition, a passive rule or a lack of a dedicated marker. These counts show which rules were exercised. They do not prove that every ability branch was reached.",
    "The guide test also plays through four targeted situations separately from those simulations. It verifies the Dissenter’s private result on a 4–4 vote in the mission and election formats, an allied Assassin firing into Sanctuary’s protection, and the Cartographer comparing sides after a night without a strike. The test checks the recipient’s log and verifies that the message stays out of other logs and the public feed.",
    "Each paired difference uses the Good indicator on the replacement game minus the same indicator in the unchanged game. Draws count as zero for both teams. The 95% interval uses the paired sample standard error. No interval is given if the Good indicator never differs. Individual preset percentages use Wilson intervals. These are exploratory results, with no multiple-comparison adjustment. Common seeds do not force identical deals after a setup changes.",
    ...(s.pilotCheck.length
      ? [
          "## Changes after the pilot",
          "A Chancellor was vetoing every election. The new chooser checks allies and rivals and can let a proposal through. A veto lasts for one proposal. Extra votes now account for self-preservation and known allies, and Good defends the public Marshal. The pilot rows below use the same rosters and seeds. They are excluded from the final study counts. Each triplet gives Good wins, Evil wins and draws in 500 games.",
          [
            "| Format | Character | Side | Pilot | Current |",
            "| --- | --- | --- | --- | --- |",
            ...s.pilotCheck.map(
              (r: any) =>
                "| " +
                [names[r.mode], r.name, r.side, r.before.join(" / "), r.after.join(" / ")].join(" | ") +
                " |",
            ),
          ].join("\n"),
          "[Pilot outcomes and earlier source hashes](../source/formats-pilot.json). The bundled engine reproduces the current results.",
        ]
      : []),
    "## Reproduction",
    "Open a game or character in the report, download the setup and import it under Saved games. Run " +
      em(s.bases[0].count) +
      " games for a starter using seed " +
      String(s.seed) +
      ". For a single substitution or interaction group, use the count shown in its details. Each game advances the seed by one.",
    "The native Rust runner uses the guide’s automatic choices. Evil usually plays Fail when given a secret ballot and favors Quiet orders. The pack favors strikes. The chooser also favors Yes on many votes and concentrates daytime votes on a predictable seat. It does not simulate human bluffing or the separate Avalon strategy lab. The names and decisions are synthetic. No remote services are used.",
    "Run from the included source directory with Bun and Rust available. The first command verifies stored game records and reconstructs the report. The second repeats the entire study and replaces this folder’s results. The third compares the catalog bindings, winners, seat events and personal wins from a sample of every tested configuration against the guide’s embedded WebAssembly module. The final check uses Playwright and desktop Chrome. Set PLAYWRIGHT_PATH if the package lives outside the current directory.",
    "~~~sh\\nbun formats-study.ts\\nbun formats-study.ts --run\\nbun qa-formats-evidence.ts\\nbun qa-formats-report.ts\\n~~~".replaceAll(
      "\\n",
      "\n",
    ),
    "The default rules location is source/shared. GAMBIT_REPO can point at the root of a separate Gambit checkout. The runner requires matching Rust sources, the catalog, the preset definitions and the guide’s exported character list.",
    "[Presets](preset-results.csv) · [Role substitutions](character-effects.csv) · [Interaction groups](interaction-results.csv) · [Follow-ups](support-results.csv) · [Full summary](summary.json) · [All setups](setups.json) · [Source hashes](source-hashes.json) · [Raw games](archive.json.gz)",
    "The archive contains the exact tested configurations and outcome strings in increasing seed order. G means Good, E means Evil and D means draw. Each 0 or 1 in personal, goals and activated records whether any objective succeeded, whether the tested role achieved a personal win, and whether its effect marker was present. Endpoints aggregate the winner, round, surviving Good, Evil and independent counts, night hits, completed missions and Nightbinder survival. No player secrets or identifying data are included.",
    "",
  ].join("\n\n");
}

function render() {
  const measuring = process.argv.includes("--run") || smoke || pilot;
  mkdirSync(dir, { recursive: true });
  const record = measuring
    ? measure()
    : JSON.parse(gunzipSync(readFileSync(join(dir, "archive.json.gz"))).toString("utf8"));
  const summary = summarizeAll(record);
  const archive = gzipSync(JSON.stringify(record));
  const art = read("formats-report.html").replace("<!--DATA-->", () =>
    JSON.stringify(summary).replaceAll("<", "\\u003c"),
  );
  if (measuring) save("archive.json.gz", archive);
  save("summary.json", json(summary));
  save("source-hashes.json", json(record.hashes));
  save("index.html", art);
  save("README.md", notes(summary));
  writeRows("preset-results.csv", summary.bases);
  writeRows("character-effects.csv", summary.variations);
  writeRows("interaction-results.csv", summary.interactions);
  writeRows("support-results.csv", summary.supports);
  save(
    "setups.json",
    json(
      record.scenarios
        .filter((r: any) => !r.blocked)
        .map(({ name, config, kind, side, mode, id }: any) => ({
          name,
          config,
          kind,
          side,
          mode,
          id,
          n: 8,
        })),
    ),
  );
  console.table(
    summary.bases.map(({ mode, good, evil, draw, personal, avgRound }: any) => ({
      mode,
      good,
      evil,
      draw,
      personal,
      avgRound,
    })),
  );
  console.table(summary.overview);
  console.log("Verified", summary.n, "simulated games at", dir);
}
render();
