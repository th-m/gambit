import type { World } from "./themes/shared";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Cat,
  Crosshair,
  Eye,
  Flame,
  Gavel,
  Hand,
  House,
  HeartHandshake,
  PawPrint,
  Split,
  Heart,
  Layers,
  MapPin,
  Moon,
  Sun,
  ScrollText,
  Skull,
  Users,
  VenetianMask,
  type LucideIcon,
} from "lucide-react";
import { CharacterArt } from "./character-art";
import { symbols } from "./character-symbols";
import { cardArt, Emblem } from "./illustrations";
import { ApproveMark, RejectMark, ExecuteMark, SabotageMark } from "./ballot-art";
import {
  CaptainMark, DeputyMark, SheriffMark, MarshalMark, SafeMark, WitchMark, ConstableMark,
} from "./office-art";
import type { View, Mission, VariantSeat } from "./game";
import { design, Hearts, presets, Trials } from "./table-art";

export const label = (s: string) => s.replace(/-/g, " ").replace(/\b\w/g, (x) => x.toUpperCase());
export const mode = (v: View) => v.variant?.mode ?? "classic";
// The coven wakes at the opening and each Night. One player can hold
// multiple Witch cards, and a clue about an eliminated partner stays in the log.
export function hasWitchPartner(v: View) {
  return v.variantView?.clues?.some(([i, evil]) => evil && i !== v.me && v.players[i]?.alive);
}

export function sideName(v: View, side: string) {
  if (side !== "evil" && side !== "good") return label(side);
  const evil = side === "evil";
  switch (mode(v)) {
    case "election": return evil ? "Quiet" : "Open";
    case "hunt": return evil ? "Pack" : "Village";
    case "hearing": return evil ? "Witch" : "Town";
    case "marshal": return evil ? "Outlaws" : "Marshal and deputies";
    default: return label(side);
  }
}

export function finalSide(v: View, i: number) {
  const p = v.variantView?.players[i];
  if (mode(v) === "marshal" && p?.identity) return label(p.identity);
  return sideName(v, p?.side ?? v.players[i].team ?? "");
}
export const missionNumber = (v: View) => v.variantView?.table?.mission ?? v.round;
// A server from before large tables only had the two-Fail fourth mission.
export const twoFails = (v: View) =>
  (v.variantView?.table?.failsNeeded ?? v.failsNeeded ?? (missionNumber(v) === 4 && v.size >= 7 ? 2 : 1)) > 1;
export const tracking = (v: View) => !v.variant || v.variant.mode === "mission";
export const who = (v: View, i: number) => {
  const name = v.players[i]?.name;
  return v.players.some((p, j) => j !== i && p.name === name) ? name + " · " + v.players[i].disguise : name;
};
export const actor = (v: View) =>
  v.decision?.kind === "public"
    ? (v.variantView?.actor ?? (v.phase === "team" ? v.leader : undefined))
    : undefined;
export function Count({
  icon: Icon,
  n,
  title,
  tone = "",
}: {
  icon: LucideIcon;
  n: number;
  title: string;
  tone?: string;
}) {
  return (
    <span className={"count " + tone} aria-label={n + " " + title} role="img">
      <Icon size={22} />
      <b>{n}</b>
    </span>
  );
}

type Stat = { title: string; mark: ReactNode; explanation: ReactNode };
const offices = {
  Leader: [CaptainMark, "Selects the team after the vote."],
  Captain: [CaptainMark, "Proposes a crew for the mission."],
  Crew: [Users, "Chosen to carry out the mission."],
  Team: [Users, "Chosen to carry out the mission."],
  Chair: [CaptainMark, "Nominates a deputy and discards one of three sealed orders."],
  Deputy: [DeputyMark, "Chooses which of the two remaining orders becomes law."],
  Sheriff: [SheriffMark, "The Sheriff’s village vote counts twice."],
  Marshal: [MarshalMark, "Protect the Marshal to keep the law in power."],
  Lantern: [Eye, "May inspect an allegiance when the lantern is passed."],
} satisfies Record<string, [LucideIcon, string]>;
function officeList(v: View, i: number) {
  const t = v.variantView?.table;
  const out: (keyof typeof offices)[] = [];
  if (!v.variant) {
    if (v.leader === i) out.push("Leader");
    if (v.team.includes(i)) out.push("Team");
  }
  if (t?.captain === i) out.push(mode(v) === "election" ? "Chair" : "Captain");
  if (t?.crew?.includes(i)) out.push("Crew");
  if (t?.deputy === i) out.push("Deputy");
  if (t?.marshal === i) out.push("Marshal");
  if (t?.sheriff === i) out.push("Sheriff");
  if (t?.lantern === i) out.push("Lantern");
  return out;
}
function stats(v: View, i: number): Stat[] {
  const a: Stat[] = [];
  const seat: VariantSeat | undefined = v.variantView?.players[i];
  const add = (title: string, mark: ReactNode, explanation: ReactNode) =>
    a.push({ title, mark, explanation });
  const count = (title: string, icon: LucideIcon, n: number, text: string) =>
    add(n + " " + title, <Count icon={icon} title={title} n={n} />, text);
  const range = v.variantView?.range ?? 1;
  if (!v.players[i].alive) add("Eliminated", <Skull />, "Out of play.");
  if (!seat) return a;
  if (seat.handCount != null)
    count("in hand", Layers, seat.handCount, "Cards held now. Cards already in play are separate.");
  if (seat.health != null)
    add(
      seat.health + " health",
      <Hearts hp={seat.health} />,
      "One quarter per health point. At zero, recover immediately or fall.",
    );
  if (i === v.me && seat.health != null)
    count("range", Crosshair, range, "The greatest distance your weapon can reach.");
  if (seat.distance != null)
    count(
      "distance",
      MapPin,
      seat.distance,
      (seat.distance <= range ? "In range" : "Out of range") +
        " · Your weapon reaches " +
        range +
        ". Distance follows the shorter path around living players, adjusted by equipment.",
    );
  if (seat.faces) {
    const cards = seat.faces.filter((f) => f != null);
    add(
      "Trial cards",
      <Trials names={seat.faces.map((f) => f?.name)} />,
      <>
        {cards.length} up · {seat.faces.length - cards.length} down
        {cards.map((f, k) => (
          <div key={k}>
            {f.name === "Not a Witch" ? "Not guilty" : f.name}
            {f.by != null ? " · " + who(v, f.by) : ""}
          </div>
        ))}
      </>,
    );
    const accusations = seat.effects?.filter((c) => c.kind === "accusation") ?? [];
    const sources = [...new Set(accusations.map((c) => c.from))];
    add(
      accusations.length + " accusation cards",
      <Count icon={ScrollText} title="accusation cards" n={accusations.length} />,
      sources.length
        ? sources.map((n) => (
            <div key={n}>
              {accusations.filter((c) => c.from === n).length} from {n != null ? who(v, n) : "the table"}
            </div>
          ))
        : "No accusations in play.",
    );
    count(
      "accusation points",
      Gavel,
      seat.accusations ?? 0,
      "The total after character effects. Seven normally forces a trial reveal.",
    );
  }
  const effects = seat.effects?.filter((c) => c.kind !== "accusation") ?? [];
  for (const effect of new Set(effects.map((c) => c.effect))) {
    const entries = effects.filter((c) => c.effect === effect);
    const [Icon] = design(entries[0]);
    add(
      entries[0].name,
      <Count n={entries.length} title={entries[0].name} icon={Icon} />,
      entries.map((c, k) => (
        <div key={k}>
          {design(c)[1]}{" "}
          {c.from != null
            ? "Played by " + who(v, c.from) + "."
            : c.effect === "cat"
              ? "Placed in secret."
              : ""}
        </div>
      )),
    );
  }
  return a;
}
// Shrink a name until its longest word fits on one line. Below 11px the word
// breaks instead, so an extreme name stays readable. Tapping a seat shows it in full.
function SeatName({ name, children }: { name: string; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const outer = box.current!, text = word.current!;
    function fit() {
      outer.style.fontSize = "";
      const room = outer.getBoundingClientRect().width;
      text.classList.add("measure");
      const longest = text.getBoundingClientRect().width;
      text.classList.remove("measure");
      if (!room || longest <= room) return;
      const size = parseFloat(getComputedStyle(outer).fontSize);
      // Leave a little slack because glyph widths do not scale exactly.
      outer.style.fontSize = Math.max(11, Math.floor((size * room * 9.8) / longest) / 10) + "px";
    }
    fit();
    const resized = new ResizeObserver(fit);
    resized.observe(outer.parentElement!);
    return () => resized.disconnect();
  }, [name]);
  return (
    <span className="name" ref={box}>
      {children}
      <span ref={word}>{name}</span>
    </span>
  );
}
export function Player({ v, i, Portrait, details = false }: {
  v: View; i: number; Portrait: World["Portrait"]; details?: boolean;
}) {
  const [open, setOpen] = useState("");
  const p = v.variantView?.players[i];
  const game = mode(v);
  const reference = (v.variantView?.rules ?? v.variant?.rules) === 1;
  // Only these two formats deal public characters independently of identity.
  // A fallen villager can be revealed by the server. Never read the local
  // player's private profile or use their side as a fallback in the roster.
  const visible = v.winner || (reference &&
    (game === "marshal" || game === "hearing" || (game === "hunt" && !v.players[i].alive)));
  const publicRole = visible ? (p?.role ?? v.players[i].role?.toLowerCase()) : undefined;
  const items = stats(v, i);
  const marks = officeList(v, i).map((key) => {
    const [Mark, text] = offices[key];
    const name = key === "Chair" ? "Captain" : key;
    return details ? (
      <p className="row" key={key}>
        <Mark />
        <strong>{name}</strong>
        {text}
      </p>
    ) : (
      <Mark key={key} aria-label={name} />
    );
  });
  const face = publicRole && (
    <CharacterArt id={publicRole} mode={reference ? game : undefined} Portrait={Portrait} />
  );
  if (!details)
    return (
      <>
        <SeatName name={who(v, i)}>
          {actor(v) === i && <Hand aria-label="Taking a turn" />}
          {face}
          {marks}
        </SeatName>
        {!!items.length && (
          <span className="metrics">
            {items.map((s) => (
              <span key={s.title}>{s.mark}</span>
            ))}
          </span>
        )}
      </>
    );
  const active = items.find((s) => s.title === open);
  return (
    <>
      <h2>{who(v, i)}</h2>
      {actor(v) === i && (
        <p className="row">
          <Hand />
          Taking a turn
        </p>
      )}
      {publicRole && !(i === v.me && v.variantView?.identity) && (
        <div className="row character-detail-row">
          {face}
          <div>
            <h3>{p?.roleName ?? label(publicRole)}</h3>
            {abilityText(v, publicRole, p?.ability)}
          </div>
        </div>
      )}
      {marks}
      {items.length > 0 && (
        <div className="metrics detail-metrics">
          {items.map((s) => (
            <button
              key={s.title}
              aria-label={s.title}
              aria-expanded={s.title === open}
              onClick={() => setOpen(open === s.title ? "" : s.title)}
            >
              {s.mark}
            </button>
          ))}
        </div>
      )}
      {active && (
        <div className="explain">
          <strong>{active.title}</strong>
          <div>{active.explanation}</div>
        </div>
      )}
      {!active?.title.endsWith("accusation cards") && p?.effects?.some((c) => c.kind === "accusation") && (
        <div>{items.find((item) => item.title.endsWith("accusation cards"))?.explanation}</div>
      )}
      {p?.effects?.map((c, k) => {
        const [Mark, text] = design(c);
        return (
          <div className="row effect" key={k}>
            <span className="effect-art">{cardArt(c) ?? <Mark />}</span>
            <div>
              <strong>{c.name}</strong>
              <div>
                {c.from != null
                  ? "Played by " + who(v, c.from)
                  : c.effect === "cat"
                    ? "Placed in secret"
                    : ""}
              </div>
              <small>{text}</small>
            </div>
          </div>
        );
      })}
      {v.winner && <p>{finalSide(v, i)}</p>}
    </>
  );
}

export function MissionDetails({ v, n }: { v: View; n: number }) {
  const [row, setRow] = useState<number>();
  const result: Mission | undefined = (v.missions ?? v.variantView?.missions)?.find((m) => m.number === n);
  const t = v.variantView?.table;
  const active = n === missionNumber(v) && !v.winner && v.phase !== "final" && v.decision?.kind !== "opening";
  const leader = result?.leader ?? (active ? (t?.captain ?? v.leader) : undefined);
  const crew = result?.crew ?? (active ? (t?.crew ?? v.team) : []);
  const votes = result?.votes ?? (active ? (v.leaderVotes ?? v.variantView?.approvedVotes) : undefined);
  return (
    <>
      <h2>Mission {n}</h2>
      {result && (
        <div className="row totals">
          <strong>{result.passed ? "Passed" : "Failed"}</strong>
          <Count icon={ExecuteMark} title="executed" tone="good" n={result.executed} />
          <Count icon={SabotageMark} title="sabotaged" tone="bad" n={result.sabotaged} />
        </div>
      )}
      {!result && !active ? (
        <p>Unplayed</p>
      ) : (
        v.players.map((_, i) => {
          const up = votes?.[i];
          const Vote = up ? ApproveMark : RejectMark;
          const duty = [
            leader === i && (v.variant ? "Captain" : "Leader"),
            crew.includes(i) && (v.variant ? "Crew" : "Team"),
          ]
            .filter(Boolean)
            .join(" · ");
          const decision = up == null ? "No vote" : up ? "Approved" : "Rejected";
          return (
            <div key={i}>
              <button
                className="row record"
                aria-expanded={i === row}
                onClick={() => setRow(row === i ? undefined : i)}
              >
                <strong>{who(v, i)}</strong>
                {leader === i && <CaptainMark aria-label={v.variant ? "Captain" : "Leader"} />}
                {crew.includes(i) && <Users aria-label={v.variant ? "Crew" : "Team"} />}
                <span>
                  {up == null ? "—" : <Vote aria-label={decision} className={up ? "good" : "bad"} />}
                </span>
              </button>
              {i === row && <p>{[duty, decision].filter(Boolean).join(" · ")}</p>}
            </div>
          );
        })
      )}
    </>
  );
}
export function Goals({ v }: { v: View }) {
  const goals = v.variantView?.goals;
  const threshold = (key: string, n: number) => goals?.find((g) => g.kind === key)?.threshold ?? n;
  const points = threshold("points", 3);
  const rules: Record<string, string[]> = {
    classic: [
      "Good · Complete three missions and protect the Seer, or eliminate all Evil players.",
      "Evil · Score three failures, take a living majority or kill the Seer. Three rejected leaders cost Good a mission.",
    ],
    mission: [
      "Good · Complete " + points + " missions and protect the Seer.",
      "Evil · Sabotage " +
        points +
        " missions, reject five crews in a row or identify the Seer at the finale.",
    ],
    election: [
      "Open · Pass " + threshold("open", 5) + " Open orders or execute the Usurper.",
      "Quiet · Pass " +
        threshold("quiet", 6) +
        " Quiet orders" +
        (goals?.some((g) => g.kind === "usurper")
          ? " or elect the Usurper as deputy after " + threshold("usurper", 3) + " Quiet orders."
          : "."),
    ],
    hunt: [
      "Village · Eliminate the pack.",
      "Pack · " +
        (goals?.some((g) => g.kind === "parity")
          ? "Equal or outnumber the other survivors."
          : "Eliminate everyone else."),
      "Opposing Lovers · Be the last two alive.",
    ],
    hearing: ["Town · Reveal every Witch card.", "Witches · Eliminate everyone outside the coven."],
    marshal: [
      "Marshal and deputies · Defeat all Outlaws and Renegades with the Marshal alive.",
      "Outlaws · Eliminate the Marshal unless the Renegade wins.",
      "Renegade · Stand alone with the Marshal last to fall.",
    ],
  };
  const marks: Record<string, LucideIcon> = {
    Good: ExecuteMark, Evil: SabotageMark, Open: Sun, Quiet: Moon,
    Village: House, Pack: PawPrint, "Opposing Lovers": HeartHandshake,
    Town: SafeMark, Witches: WitchMark, "Marshal and deputies": MarshalMark,
    Outlaws: Skull, Renegade: Split,
  };
  return (
    <div className="goals">
      <h3>How to win</h3>
      {(v.variantView?.winRules ?? rules[mode(v)]).map((s) => {
        const Mark = marks[s.split(" · ")[0]];
        return <p key={s}>{Mark && <Mark size={19} aria-hidden="true" />}<span>{s}</span></p>;
      })}
    </div>
  );
}
const legends: Record<string, [LucideIcon, string][]> = {
  classic: [
    [CaptainMark, "Leader"],
    [Users, "Team"],
    [ExecuteMark, "Execute"],
    [SabotageMark, "Sabotage"],
    [ApproveMark, "Approve"],
    [RejectMark, "Reject"],
  ],
  mission: [
    [CaptainMark, "Captain"],
    [Users, "Crew"],
    [ExecuteMark, "Execute"],
    [SabotageMark, "Sabotage"],
    [ApproveMark, "Approve"],
    [RejectMark, "Reject"],
  ],
  election: [
    [CaptainMark, "Captain"],
    [DeputyMark, "Deputy"],
    [Sun, "Open order"],
    [Moon, "Quiet order"],
    [ApproveMark, "Approve"],
    [RejectMark, "Reject"],
  ],
  hunt: [
    [Moon, "Night"],
    [SheriffMark, "Sheriff"],
    [Eye, "Private clue"],
    [Skull, "Eliminated"],
  ],
  hearing: [
    [Layers, "In hand"],
    [SafeMark, "Not guilty"],
    [ConstableMark, "Constable"],
    [WitchMark, "Witch"],
    [ScrollText, "Accusations"],
    [Gavel, "Points"],
    [Cat, "Black Cat"],
  ],
  marshal: [
    [MarshalMark, "Marshal"],
    [Heart, "Health"],
    [Layers, "In hand"],
    [MapPin, "Distance"],
    [Crosshair, "Range"],
    [Flame, "Danger"],
  ],
};
function abilityText(v: View, id: string, text?: string) {
  return id === "barrister" && mode(v) === "hearing" && v.variantView?.rules === 1
    ? "Automatic · Sworn evidence counts as one accusation instead of three."
    : text;
}

function privateNote(entry: string, v: View) {
  const text = entry.replace(/^Private · /, "");
  if (mode(v) !== "hearing") return text;
  if (text === "You took Not a Witch.") return "You took Not guilty.";
  // A known coven member already has a named Witch clue. Other inspection
  // results are impressions, so keep their uncertainty when translating them.
  if (text.endsWith(" appears Evil.")) {
    const name = text.slice(0, -" appears Evil.".length);
    if (v.variantView?.log.includes("Private · " + name + " is also a Witch.")) return null;
    return name + " appears to be a Witch.";
  }
  return text.replace(/ appears Good\.$/, " appears to be with the Town.");
}

export function PrivateInfo({
  v,
  Portrait,
  descriptions,
}: {
  v: View;
  Portrait: World["Portrait"];
  descriptions: Record<string, string>;
}) {
  const vv = v.variantView;
  const seat = v.players[v.me];
  const profile = vv?.character;
  const role = vv?.identity ?? profile?.name ?? vv?.role ?? seat.role ?? "";
  const game = mode(v);
  const artMode = vv?.rules === 1 ? game : undefined;
  const isConstable = vv?.trials?.some((card) => card.name === "Constable" && !card.revealed);
  const identity = role === "Townsperson" && isConstable ? "Constable" : role;
  const preset = presets[mode(v)];
  const guide = legends[mode(v)] ?? legends.classic;
  const clues: [number, string, boolean][] = [];
  v.players.forEach((p, i) => {
    if (p.hint) clues.push([i, p.hint, false]);
  });
  // Keep one named row per reading. Older rooms only recorded uncertainty
  // in private notes. Match entire messages so e.g. Sam never matches Samuel.
  const represented = new Set<string>();
  for (const [i, evil] of vv?.clues ?? []) {
    const side = evil ? "Evil" : "Good";
    const prefix = "Private · " + v.players[i].name;
    const reading = prefix + " appears " + side + ".";
    const confirmed = prefix + " is " + side + ".";
    const impression = vv?.impressions?.includes(i) ||
      (!!vv?.log.includes(reading) && !vv.log.includes(confirmed) && !vv.log.includes(prefix + " is also a Witch."));
    represented.add(confirmed);
    represented.add(reading);
    clues.push([i, game === "hearing" ? sideName(v, side.toLowerCase()) : side, impression]);
  }
  // A team clue (including an apparent side or a possible Seer) never
  // grants the specific character. Use a common faction mark for that hint.
  const Ally = game === "election" ? Sun : game === "hunt" ? House : ExecuteMark;
  const Rival = game === "election" ? Moon : game === "hunt" ? PawPrint : SabotageMark;
  const objective =
    vv?.objective ??
    profile?.objective ??
    (seat.team === "evil"
      ? "Fail three missions, take a living majority or eliminate the Seer."
      : "Complete three missions and protect the Seer, or eliminate all Evil players.");
  return (
    <>
      <div className="intro">
        <preset.icon />
        {v.variant?.title ?? "Classic Gambit"}
      </div>
      <p>{preset.intro}</p>
      <div className="row identity">
        {vv?.identity ? (
          <span className="character-art" aria-hidden="true">
            <Emblem name={identity}>{iconFor(role.toLowerCase())}</Emblem>
          </span>
        ) : (
          <CharacterArt id={vv?.role ?? role.toLowerCase()} mode={artMode} Portrait={Portrait} />
        )}
        <div>
          <small>{vv?.identity ? "Secret identity" : sideName(v, vv?.side ?? seat.team ?? "")}</small>
          <h2>{label(identity)}</h2>
        </div>
      </div>
      <p className="personal">
        <strong>{v.winner ? "Your objective" : "You win"}</strong> · {objective}
      </p>
      {!vv && role === "Assassin" && (
        <p>
          {v.mode === "final"
            ? "Guess only after the third success."
            : v.mode === "double"
              ? "Strike once on a mission and once at the finale."
              : "One attempt, on a mission or at the finale."}
        </p>
      )}
      {vv?.identity && profile ? (
        <div className="row character-detail-row">
          <CharacterArt id={profile.id} mode={artMode} Portrait={Portrait} />
          <div>
            <small>Public character</small>
            <h3>{profile.name}</h3>
            <p>{abilityText(v, profile.id, profile.ability)}</p>
          </div>
        </div>
      ) : (
        <p>{profile?.ability ?? descriptions[role]}</p>
      )}
      {vv?.trials && (
        <div className="row">
          <Trials names={vv.trials.map((x) => x.name)} />
          <small>
            {vv.trials.map((x) => (x.name === "Not a Witch" ? "Not guilty" : x.name)).join(" · ")}
          </small>
        </div>
      )}
      {!v.winner && seat.alive && vv?.identity === "Witch" && (
        <p>{hasWitchPartner(v)
          ? "At night, choose a target together. The target locks when all living Witches agree for 7 seconds."
          : "At night, choose a target. When you act alone, your pick locks after 7 seconds."}</p>
      )}
      {!v.winner && isConstable && (
        <p>Constable · Protect one other player at night while this card stays hidden.</p>
      )}
      {clues.map(([i, clue, impression]) => (
        <div key={i + clue} className="row clue">
          {clue === "Evil" ? <Rival /> : clue === "Good" ? <Ally /> : clue === "Witch" ? (
            <span className="clue-art"><Emblem name="witch" /></span>
          ) : <Eye />}
          <span>
            <b>{who(v, i)}</b> · {impression && (game === "hunt" ? "appears to be with the " : "appears ")}
            {clue === "Good" || clue === "Evil" ? sideName(v, clue.toLowerCase()) : clue}
          </span>
        </div>
      ))}
      {vv?.log
        .filter(
          (x) =>
            !represented.has(x) &&
            !/^Private · (You drew |Known Evil · |Known Good · )/.test(x) && !x.endsWith("is also a Witch."),
        )
        .map((entry) => privateNote(entry, v))
        .filter((text) => text != null)
        .map((x, i) => (
          <p className="row clue" key={i}>
            {game === "election" && x.endsWith(" is the Usurper.") &&
              <span className="clue-art"><Emblem name="usurper" /></span>}
            {game === "hunt" && x.endsWith(" is the Minion.") &&
              <CharacterArt id="minion" mode="hunt" Portrait={Portrait} />}
            {x}
          </p>
        ))}
      <Goals v={v} />
      <details className="guide">
        <summary aria-label="Game icons">
          {guide.map(([Mark, name]) => (
            <Mark key={name} />
          ))}
        </summary>
        <div>
          {guide.map(([Mark, name]) => (
            <span key={name}>
              <Mark />
              {name}
            </span>
          ))}
        </div>
      </details>
    </>
  );
}
function iconFor(id: string) {
  const Icon = symbols[id] ?? VenetianMask;
  return <Icon />;
}
