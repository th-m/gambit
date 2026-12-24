import type { World } from "./themes/shared";
import { useRef } from "react";
import { LockKeyhole, Layers } from "lucide-react";
import type { GameAction, View, Choice } from "./game";
import type { TableProps } from "./lobby";
import { ApproveMark, RejectMark, ExecuteMark, SabotageMark } from "./ballot-art";
import { Emblem } from "./illustrations";
import { CardFace, Trials } from "./table-art";
import { hasWitchPartner, PrivateInfo, twoFails, who } from "./table-details";

export type Draft = { seats: number[]; hand?: number; choice?: number; guard?: number };
export function selection(v: View) {
  return v.variantView?.step === "crewPick"
    ? (v.variantView.table?.crewSize ?? 0)
    : v.phase === "team"
      ? v.missionSize
      : 0;
}
export function pillList(
  v: View,
  ids: number[],
  pick?: (i: number) => void,
  selected: number[] = [],
  limit = 1,
) {
  return (
    <div className="pills">
      {ids.map((i) =>
        pick ? (
          <button
            key={i}
            disabled={limit > 1 && selected.length === limit && !selected.includes(i)}
            aria-pressed={selected.includes(i)}
            onClick={() => pick(i)}
          >
            {who(v, i)}
          </button>
        ) : (
          <span key={i}>{who(v, i)}</span>
        ),
      )}
    </div>
  );
}
export function HandCards({ v, draft, select }: { v: View; draft: Draft; select: (i: number) => void }) {
  return (
    <div className="card-strip">
      {v.variantView?.handCards?.map((c, i) => (
        <button key={i} aria-pressed={draft.hand === i} onClick={() => select(i)}>
          <CardFace card={c} />
        </button>
      ))}
    </div>
  );
}

function turnTitle(choices: Choice[]) {
  if (choices.some((c) => c.action === "drawTwo")) return "Draw or play";
  return choices.length === 1 && choices[0].action === "end" ? "End your turn" : "Play or end turn";
}

export function Move({
  view: v,
  busy,
  onAction,
  draft,
  set,
  now,
  Portrait,
  descriptions,
  hide,
}: TableProps & {
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
  now: number;
  Portrait: World["Portrait"];
  descriptions: Record<string, string>;
  hide: () => void;
}) {
  const vv = v.variantView;
  const ballot = useRef<HTMLHeadingElement>(null);
  const targets = useRef<HTMLDivElement>(null);
  const choices = vv?.choices ?? [];
  const step = vv?.step ?? v.phase;
  const allowed = v.actions;
  const opening = v.decision?.kind === "opening";
  const picking = selection(v);
  const { seats, choice, guard, hand } = draft;
  const crew = vv?.table?.crew ?? v.team;
  const coven = vv?.coven;
  const lockSeconds = coven?.lockAt == null ? null
    : Math.min(7, Math.max(0, Math.ceil((coven.lockAt - Math.max(now, Date.now())) / 1000)));
  const trialOwner = choices.find((c) => c.slot != null)?.target;
  const faces = trialOwner == null ? undefined : vv?.players[trialOwner]?.faces;
  const selected = choice == null ? undefined : choices[choice];
  const crewVote = step === "crewVote";
  const ticket = step === "government";
  const approve = crewVote || ticket || step === "leader" || step === "install";
  const mission = vv ? step === "ballot" : v.phase === "mission" && allowed.includes("vote");
  const leader = vv?.table?.captain ?? v.leader;
  const canFail = vv ? choices.some((c) => c.action === "fail") : allowed.includes("fail");
  const role = v.players[v.me].role;
  const ability = allowed.includes("ability");
  const target =
    allowed.includes("guess") || (ability && ["Tracker", "Assassin", "Guardian"].includes(role ?? ""));
  const playerIds = v.players.flatMap((p, i) => (p.alive ? [i] : []));
  const handCards = vv?.handCards ?? [];
  const showHand =
    handCards.length > 0 &&
    ["duelPlay", "duelDiscard", "tryalMenu", "duelDodge", "duelReturn", "duelRescue", "duelMend"].includes(
      step,
    );
  const relevant = (o: Choice) =>
    o.hand !== undefined && hand !== undefined && handCards[o.hand]?.name === handCards[hand]?.name;
  const cards = choices.filter(relevant);
  const missionLabel = canFail ? "Execute or sabotage?" : "Execute the mission";
  const title = picking
    ? "Choose " + picking + " players"
    : crewVote
      ? "Approve this crew?"
      : ticket
        ? "Approve this ticket?"
        : step === "install"
          ? vv?.prompt
          : approve
            ? "Elect " + who(v, leader) + "?"
            : mission
              ? missionLabel
              : ability
                ? role + " ability"
                : target
                  ? "Identify the Seer"
                  : step === "tryalMenu"
                    ? turnTitle(choices)
                    : step === "tryalConfess"
                      ? "Reveal a Not guilty card?"
                      : vv?.prompt || "Your move";
  // Large tables name the players in each pair, so they are picked one by one.
  const groups = choices.filter((c) => c.group);
  const groupSize = Math.max(0, ...groups.map((c) => c.group!.length));
  const toggle = (i: number) => {
    const next = seats.includes(i)
      ? seats.filter((x) => x !== i)
      : seats.length < (picking || groupSize)
        ? [...seats, i]
        : seats;
    if (!groupSize) return set({ seats: next });
    const at = choices.findIndex(
      (c) => c.group?.length === next.length && c.group.every((x) => next.includes(x)),
    );
    set({ seats: next, choice: at < 0 ? undefined : at });
  };
  const pick = (c: Choice) => set({ choice: choices.indexOf(c), ...(groupSize ? { seats: [] } : {}) });
  const option = (c: Choice) => (
    <button key={choices.indexOf(c)} aria-pressed={choice === choices.indexOf(c)} onClick={() => pick(c)}>
      {v.variant?.mode === "election" && (c.action === "discard" || c.action === "selectOrder") &&
        (c.label === "Open" || c.label === "Quiet") && <span className="order-seal"><Emblem name={c.label} /></span>}
      {c.action === "drawTwo" && <Layers />}
      {mission
        ? c.label.replace(/Pass/g, "Execute").replace(/Fail/g, "Sabotage")
        : c.label.replace("Not a Witch", "Not guilty")}
    </button>
  );
  let cmd: GameAction | undefined;
  const respond = { type: "respond", wave: vv?.wave } as const;
  if (picking && seats.length === picking) cmd = vv ? { ...respond, seats } : { type: "team", seats };
  else if (choice != null) {
    if (vv && (!vv.protect || guard != null)) cmd = { ...respond, choice, guard };
    if (!vv) {
      if (approve || mission) cmd = { type: "vote", vote: choice === 1 };
      else if (ability && choice === -1) cmd = { type: "skip" };
      else if (ability || target)
        cmd = { type: ability ? "ability" : "guess", ...(target ? { target: choice } : {}) };
    }
  }
  const pair = (positive: boolean) => {
    const id = vv
      ? choices.findIndex(
          (c) => c.action === (mission ? (positive ? "skip" : "fail") : positive ? "yes" : "no"),
        )
      : Number(positive);
    if (id < 0) return null;
    const Icon = mission ? (positive ? ExecuteMark : SabotageMark) : positive ? ApproveMark : RejectMark;
    const title = mission ? (positive ? "Execute" : "Sabotage") : positive ? "Approve" : "Reject";
    return (
      <button
        className={positive ? "good" : "bad"}
        aria-label={title}
        title={title}
        aria-pressed={choice === id}
        onClick={() => set({ choice: id })}
      >
        <Icon size={35} />
      </button>
    );
  };
  const controls = allowed.length > 0;
  return (
    <>
      <div className="sheet-body">
        {opening && <PrivateInfo Portrait={Portrait} v={v} descriptions={descriptions} />}
        {coven && (
          <section>
            <h3>{hasWitchPartner(v) ? "Witches" : "Witch"} · Choose a target</h3>
            {coven.locked == null ? (
              pillList(
                v,
                coven.targets,
                (i) => {
                  if (!busy) void onAction({ type: "target", wave: vv.wave, target: i });
                },
                [coven.picks[v.me]],
              )
            ) : (
              <p className="row">
                <LockKeyhole /> {who(v, coven.locked)}
              </p>
            )}
            {Object.entries(coven.picks).map(([i, t]) => (
              <div className="selection" key={i}>
                {who(v, +i)} → {who(v, t)}
              </div>
            ))}
            {coven.locked == null && lockSeconds != null && (
              <strong>{lockSeconds > 0 ? "Locks in " + lockSeconds + "s" : "Locking…"}</strong>
            )}
          </section>
        )}
        {!controls && step === "tryalConfess" && <p>Night · Choice submitted</p>}
        {controls && (
          <>
            <h2 tabIndex={-1} ref={ballot} className="row">
              {opening && v.variant?.mode === "hearing" && (
                <span className="clue-art"><Emblem name="black-cat" /></span>
              )}
              {title}
            </h2>
            {picking > 0 &&
              pillList(v, vv ? choices.map((c) => c.target!) : playerIds, toggle, seats, picking)}
            {groupSize > 0 && (
              <>
                <p>
                  {seats.length} of {groupSize} players chosen
                </p>
                {pillList(
                  v,
                  [...new Set(groups.flatMap((c) => c.group!))].sort((a, b) => a - b),
                  toggle,
                  seats,
                  groupSize,
                )}
              </>
            )}
            {(crewVote || mission) && pillList(v, crew)}
            {ticket &&
              pillList(
                v,
                [leader, vv?.table?.deputy].filter((i): i is number => i != null),
              )}
            {(mission || picking > 0 || crewVote) && twoFails(v) && <p>Two sabotages needed to fail.</p>}
            {(approve || mission) && (
              <div className="pair">
                {pair(true)}
                {(!mission || canFail) && pair(false)}
              </div>
            )}
            {ability && <p>{descriptions[role ?? ""]}</p>}
            {target &&
              pillList(
                v,
                playerIds.filter((i) => role === "Guardian" || i !== v.me),
                (i) => set({ choice: i }),
                choice != null ? [choice] : [],
              )}
            {ability && (
              <div className="options">
                {!target && (
                  <button aria-pressed={choice === 1} onClick={() => set({ choice: 1 })}>
                    Use ability
                  </button>
                )}
                <button aria-pressed={choice === -1} onClick={() => set({ choice: -1 })}>
                  Skip
                </button>
              </div>
            )}
            {vv?.protect && (
              <>
                <h3>Protect someone</h3>
                {pillList(v, vv.protect, (i) => set({ guard: i }), guard != null ? [guard] : [])}
              </>
            )}
            {showHand && (
              <>
                <div className="options">{choices.filter((o) => o.hand == null).map(option)}</div>
                <HandCards
                  v={v}
                  draft={draft}
                  select={(i) => {
                    const list = choices.filter(
                      (o) => o.hand != null && handCards[o.hand]?.name === handCards[i]?.name,
                    );
                    set({ hand: i, choice: list.length === 1 ? choices.indexOf(list[0]) : undefined });
                    requestAnimationFrame(() => targets.current?.scrollIntoView({ block: "nearest" }));
                  }}
                />
                {hand != null &&
                  (cards.length ? (
                    <div ref={targets} className="options targets">
                      {cards.map(option)}
                    </div>
                  ) : (
                    <p>This card can’t be played right now.</p>
                  ))}
              </>
            )}
            {faces && (
              <div className="trial-slots">
                {faces.map((face, slot) => {
                  const c = choices.find((o) => o.slot === slot);
                  const name = face?.name === "Not a Witch" ? "Not guilty" : face?.name;
                  return (
                    <button
                      key={slot}
                      disabled={!c}
                      aria-label={c ? c.label.replace("Not a Witch", "Not guilty")
                        : "Card " + (slot + 1) + " · " + (name ?? "Unavailable")}
                      aria-pressed={!!c && c === selected}
                      onClick={() => c && pick(c)}
                    >
                      <Trials names={[name]} />
                      {slot + 1}
                    </button>
                  );
                })}
              </div>
            )}
            {!showHand && !picking && (
              <div className="options">
                {choices
                  .filter((c) => !c.group)
                  .filter((c) => !faces || c.slot == null)
                  .filter((c) =>
                    approve
                      ? !["yes", "no"].includes(c.action)
                      : mission
                        ? !["skip", "fail"].includes(c.action)
                        : true,
                  )
                  .map(option)}
              </div>
            )}
          </>
        )}
      </div>
      {controls && selected?.hand != null && selected.target != null && (
        <strong className="chosen-play">{selected.label}</strong>
      )}
      {opening && controls && !cmd ? (
        <button
          className="submit"
          onClick={() => {
            ballot.current?.focus();
            ballot.current?.scrollIntoView({ block: "start" });
          }}
        >
          Choose Black Cat recipient
        </button>
      ) : controls ? (
        <button className="submit" disabled={!cmd || busy} onClick={() => cmd && void onAction(cmd)}>
          {mission ? "Commit" : opening ? "Place Black Cat" : "Submit"}
        </button>
      ) : (
        <button className="submit" onClick={hide}>
          {opening ? "Ready" : "Back to table"}
        </button>
      )}
    </>
  );
}
