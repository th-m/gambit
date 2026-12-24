import type { World } from "./themes/shared";
import { useState, type ReactNode } from "react";
import {
  Badge,
  Cat,
  Crown,
  Crosshair,
  Eye,
  Flame,
  Gavel,
  Hand,
  Heart,
  Layers,
  MapPin,
  Moon,
  ScrollText,
  Shield,
  Skull,
  Star,
  ThumbsDown,
  ThumbsUp,
  Users,
  VenetianMask,
  type LucideIcon,
} from "lucide-react";
import { symbols, CharacterArt } from "./character-art";
import type { View, Mission, VariantSeat } from "./game";
import { design, Hearts, presets, Trials } from "./table-art";

export const label = (s: string) => s.replace(/-/g, " ").replace(/\b\w/g, (x) => x.toUpperCase());
export const mode = (v: View) => v.variant?.mode ?? "classic";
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
  Leader: [Crown, "Selects the team after the vote."],
  Captain: [Crown, "Proposes a crew for the mission."],
  Crew: [Users, "Chosen to carry out the mission."],
  Team: [Users, "Chosen to carry out the mission."],
  Chair: [Crown, "Nominates a deputy and discards one of three sealed orders."],
  Deputy: [Badge, "Chooses which of the two remaining orders becomes law."],
  Sheriff: [Badge, "Holds the elected village badge."],
  Marshal: [Star, "Protect the Marshal to keep the law in power."],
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
export function Player({ v, i, details = false }: { v: View; i: number; details?: boolean }) {
  const [open, setOpen] = useState("");
  const p = v.variantView?.players[i];
  const publicRole =
    p?.role && (mode(v) === "marshal" || mode(v) === "hearing" || !v.players[i].alive || !!v.winner);
  const Icon = symbols[p?.role ?? ""] ?? VenetianMask;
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
    <span className="medal">
      <Icon />
    </span>
  );
  if (!details)
    return (
      <>
        <span className="name">
          {actor(v) === i && <Hand aria-label="Taking a turn" />}
          {face}
          {marks}
          {who(v, i)}
        </span>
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
      {publicRole && (
        <div className="row">
          {face}
          <div>
            <h3>{p.roleName ?? label(p.role!)}</h3>
            {p.role === "barrister" && mode(v) === "hearing"
              ? "Automatic · Sworn evidence counts as one accusation instead of three."
              : p.ability}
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
      {p?.effects?.some((c) => c.kind === "accusation") && (
        <div>{items.find((item) => item.title.endsWith("accusation cards"))?.explanation}</div>
      )}
      {p?.effects?.map((c, k) => {
        const [Mark, text] = design(c);
        return (
          <div className="row effect" key={k}>
            <Mark />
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
      {v.winner && <p>{label(p?.identity ?? v.players[i].role ?? p?.side ?? "")}</p>}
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
          <Count icon={Shield} title="executed" tone="good" n={result.executed} />
          <Count icon={Skull} title="sabotaged" tone="bad" n={result.sabotaged} />
        </div>
      )}
      {!result && !active ? (
        <p>Unplayed</p>
      ) : (
        v.players.map((_, i) => {
          const up = votes?.[i];
          const Vote = up ? ThumbsUp : ThumbsDown;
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
                {leader === i && <Crown aria-label={v.variant ? "Captain" : "Leader"} />}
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
  return (
    <div className="goals">
      <h3>How to win</h3>
      {(v.variantView?.winRules ?? rules[mode(v)]).map((s) => (
        <p key={s}>{s}</p>
      ))}
    </div>
  );
}
const legends: Record<string, [LucideIcon, string][]> = {
  classic: [
    [Crown, "Leader"],
    [Users, "Team"],
    [Shield, "Execute"],
    [Skull, "Sabotage"],
    [ThumbsUp, "Approve"],
    [ThumbsDown, "Reject"],
  ],
  election: [
    [Crown, "Captain"],
    [Badge, "Deputy"],
    [ScrollText, "Open order"],
    [Moon, "Quiet order"],
    [ThumbsUp, "Approve"],
    [ThumbsDown, "Reject"],
  ],
  hunt: [
    [Moon, "Night"],
    [Badge, "Sheriff"],
    [Eye, "Private clue"],
    [Skull, "Eliminated"],
  ],
  hearing: [
    [Layers, "In hand"],
    [Shield, "Not guilty"],
    [Badge, "Constable"],
    [Skull, "Witch"],
    [ScrollText, "Accusations"],
    [Gavel, "Points"],
    [Cat, "Black Cat"],
  ],
  marshal: [
    [Star, "Marshal"],
    [Heart, "Health"],
    [Layers, "In hand"],
    [MapPin, "Distance"],
    [Crosshair, "Range"],
    [Flame, "Danger"],
  ],
};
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
  const Icon = symbols[role.toLowerCase()] ?? (role === "Witch" ? Moon : VenetianMask);
  const preset = presets[mode(v)];
  const guide = legends[mode(v)] ?? legends.classic;
  const clues = v.players.flatMap((p, i) => (p.hint ? [[i, p.hint] as const] : []));
  for (const [i, evil] of vv?.clues ?? [])
    clues.push([i, evil ? (mode(v) === "hearing" ? "Witch" : "Evil") : "Good"]);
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
          <span className="medal">
            <Icon />
          </span>
        ) : (
          <CharacterArt id={vv?.role ?? role.toLowerCase()} Portrait={Portrait} />
        )}
        <div>
          <small>{vv?.identity ? "Secret identity" : label(vv?.side ?? seat.team ?? "")}</small>
          <h2>{label(role)}</h2>
        </div>
      </div>
      <p className="personal">
        <strong>You win</strong> · {objective}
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
      {vv?.identity && profile && (
        <div className="row">
          <span className="medal">{iconFor(profile.id)}</span>
          <h3>{profile.name}</h3>
        </div>
      )}
      <p>
        {profile?.id === "barrister" && mode(v) === "hearing"
          ? "Automatic · Sworn evidence against you counts as one accusation instead of three. You don’t need to act."
          : (profile?.ability ?? descriptions[role])}
      </p>
      {vv?.trials && (
        <div className="row">
          <Trials names={vv.trials.map((x) => x.name)} />
          <small>
            {vv.trials.map((x) => (x.name === "Not a Witch" ? "Not guilty" : x.name)).join(" · ")}
          </small>
        </div>
      )}
      {vv?.identity === "Witch" && (
        <p>At night, agree on a target with the other Witches. Seven seconds of agreement locks your pick.</p>
      )}
      {vv?.trials?.some((c) => /constable/i.test(c.name) && !c.revealed) && (
        <p>Constable · Protect one other player at night while this card stays hidden.</p>
      )}
      {clues.map(([i, clue]) => (
        <div key={i + clue} className="row clue">
          {clue === "Evil" ? <Skull /> : clue === "Good" ? <Shield /> : clue === "Witch" ? <Moon /> : <Eye />}
          <b>{who(v, i)}</b> · {clue}
        </div>
      ))}
      {vv?.log
        .filter(
          (x) =>
            !/^Private · (You drew |Known Evil · |Known Good · )/.test(x) && !x.endsWith("is also a Witch."),
        )
        .map((x, i) => (
          <p className="clue" key={i}>
            {x.replace(/^Private · /, "")}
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
