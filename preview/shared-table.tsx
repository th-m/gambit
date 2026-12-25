import type { World } from "./themes/shared";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronUp, Clock, Layers, Minus, Moon, Sun, Timer, X } from "lucide-react";
import { Link } from "react-router";
import type { View } from "./game";
import type { TableProps } from "./lobby";
import { ExecuteMark, SabotageMark } from "./ballot-art";
import { TableArtLinks } from "./illustrations";
import { Backdrop, presets } from "./table-art";
import {
  actor,
  finalSide,
  sideName,
  Count,
  Goals,
  missionNumber,
  MissionDetails,
  mode,
  Player,
  PrivateInfo,
  tracking,
  who,
} from "./table-details";
import { HandCards, Move, pillList, selection, type Draft } from "./table-move";
import "./shared-table.css";

type Panel = "action" | "profile" | "poll" | { player: number } | { mission: number };
type Props = TableProps & {
  Portrait: World["Portrait"];
  descriptions: Record<string, string>;
  children: ReactNode;
};
function clock(s: number) {
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
const stepTitle: Record<string, string> = {
  leader: "Leader election",
  team: "Team selection",
  mission: "Mission in progress",
  final: "Final guess",
  finalGuess: "Final guess",
  crewPick: "Crew selection",
  crewVote: "Crew vote",
  ballot: "Mission in progress",
  questPick: "Mission selection",
  ticket: "Deputy nomination",
  government: "Election",
  discardOrder: "Sealed orders",
  enactOrder: "Sealed orders",
  vetoReply: "Veto request",
  executive: "Captain’s decision",
  floor: "Village discussion",
  seconding: "Second the nomination",
  candidate: "Sheriff nomination",
  backing: "Second the candidate",
  install: "Sheriff vote",
  successor: "Choose a successor",
  lastShot: "Hunter’s last shot",
  accusation: "Village nominations",
  plurality: "Village vote",
  extraVote: "Extra vote",
  sentence: "Verdict",
  day: "Day vote",
  play: "Card play",
  crew: "Crew selection",
  approve: "Crew vote",
  nominate: "Deputy nomination",
  elect: "Election",
  tryalMenu: "Card turn",
  tryalExpose: "Trial reveal",
  tryalCatPick: "Black Cat",
  duelPlay: "Card turn",
  duelDiscard: "Discard",
  duelDodge: "Incoming shot",
  duelReturn: "Showdown",
  duelDraw: "Card draw",
  duelRescue: "Last chance to recover",
  duelMend: "Recover health",
  duelGuard: "Defend your hand",
  duelCover: "Take cover",
  duelStore: "Choose a card",
  tryalGive: "Give a card",
  tryalEstate: "Distribute cards",
  tryalSalvage: "Recover a card",
  tryalConfess: "Night",
  tryalSwap: "Conspiracy",
  badge: "Sheriff election",
  lynch: "Village vote",
};
function resultTitle(v: View) {
  if (!v.winner || v.winner === "draw") return "Draw";
  const game = mode(v);
  if (v.winner === "independent") {
    if (game === "hunt") return "Lovers win";
    if (game === "marshal") return "Renegade wins";
    return "Independent win";
  }
  if (game === "hearing" && v.winner === "evil") return "Witches win";
  return sideName(v, v.winner) + (game === "marshal" ? " win" : " wins");
}
function sequence(v: View) {
  if (v.winner) return ["", resultTitle(v), v.reason];
  if (v.decision?.kind === "opening") return ["Table ready", "Read your role", "Play begins"];
  const s = v.variantView?.step ?? v.phase;
  const player = actor(v);
  const night = mode(v) === "hunt" && v.decision?.kind === "secret";
  const step = v.variantView?.nightStep;
  const now = night ? (step ? "Night · Step " + step : "Night")
    : stepTitle[s] ?? (v.decision?.kind === "secret" ? "Secret actions" : "Table decision");
  const turn = v.variantView?.table?.turn;
  const following =
    turn == null
      ? undefined
      : Array.from({ length: v.size - 1 }, (_, i) => (turn + i + 1) % v.size).find(
          (i) => v.players[i].alive && !v.variantView?.players[i].stocks,
        );
  const nextTurn = following == null ? "Next turn" : who(v, following) + " up next";
  const next: Record<string, string> = {
    leader: "Team selection",
    team: "Mission",
    final: "Game result",
    finalGuess: "Game result",
    questPick: "Crew selection",
    crewPick: "Crew vote",
    crewVote: "Mission or new captain",
    ticket: "Election",
    government: "Orders or new captain",
    discardOrder: "Deputy chooses",
    enactOrder: "Order result",
    vetoReply: "Resolve orders",
    tryalConfess: "Dawn",
    tryalSwap: "Exchange hidden cards",
    duelPlay: nextTurn,
    duelDiscard: nextTurn,
    duelRescue: "Recovery or elimination",
    duelCover: "Resolve shot",
    duelDodge: "Resolve shot",
    duelReturn: "Resolve showdown",
    duelDraw: "Card turn",
    tryalMenu: nextTurn,
    floor: "Nomination or night",
    candidate: "Second a candidate",
    backing: "Sheriff vote or discussion",
    install: "Village discussion",
    badge: "Village discussion",
    seconding: "Village vote or discussion",
    lynch: "Verdict",
    accusation: "Village vote or night",
    plurality: "Verdict",
    ballot: "Mission result",
    mission: "Mission result",
  };
  const previous = v.variantView?.previous ?? v.previous;
  return [
    previous?.replace("Not a Witch", "Not guilty") || "Table ready",
    player != null ? who(v, player) + " · " + now : now,
    night ? "Dawn" : next[s] ?? (mode(v) === "election" ? "Next nomination" : "Resolve action"),
  ];
}
function consequence(v: View) {
  const s = v.variantView?.step ?? v.phase;
  if (["team", "crewPick", "questPick", "ticket", "nominate"].includes(s))
    return "Skip this proposal without a penalty.";
  if (["tryalExpose", "tryalCatPick"].includes(s))
    return "Reveal one eligible face-down trial card at random.";
  if (["duelDodge", "duelReturn"].includes(s)) return "Take the unanswered damage.";
  if (["duelDiscard", "duelPlay"].includes(s)) return "End this turn. Discard only excess cards at random.";
  if (s === "tryalMenu")
    return (
      v.decision?.poll?.consequence ?? "Draw two if legal. Otherwise keep the cards played and end the turn."
    );
  if (["leader", "government", "crewVote"].includes(s))
    return "Count submitted votes only. Skip the proposal if nobody voted.";
  return "Keep submitted moves and apply the default to any unfinished action.";
}
function Status({ v, open }: { v: View; open: (p: Panel) => void }) {
  const t = v.variantView?.table;
  const results = v.missions ?? v.variantView?.missions;
  if (tracking(v))
    return (
      <div className="tracker">
        {Array.from({ length: 5 }, (_, i) => {
          const n = i + 1;
          const m = results?.find((x) => x.number === n);
          return (
            <button
              key={n}
              aria-label={"Mission " + n + " · " + (m ? (m.passed ? "Passed" : "Failed") : "Unplayed")}
              className={n === missionNumber(v) && !m && !v.winner ? "current" : ""}
              onClick={() => open({ mission: n })}
            >
              {m ? m.passed ? <ExecuteMark className="good" /> : <SabotageMark className="bad" /> : <span>{n}</span>}
            </button>
          );
        })}
        {(t?.rejections ?? v.rejections) > 0 && <small>{t?.rejections ?? v.rejections} rejected</small>}
      </div>
    );
  return (
    <div className="table-stats">
      {t?.open != null && (
        <>
          <Count icon={Sun} title="Open orders" n={t.open} />
          <Count icon={Moon} title="Quiet orders" n={t.quiet ?? 0} />
          <small>{t.failures} rejected</small>
        </>
      )}
      {t?.deck != null && (
        <>
          <Count icon={Layers} title="in deck" n={t.deck} />
          <small>{t.discard} discarded</small>
          {!!v.variantView?.turnsAway && (
            <small>{v.variantView.turnsAway === 1 ? "You’re next" : `${v.variantView.turnsAway} turns until yours`}</small>
          )}
        </>
      )}
      {mode(v) === "hunt" && (
        <strong>
          {v.decision?.kind === "opening" ? "Opening" : (v.decision?.kind === "secret" ? "Night " : "Day ") + v.round}
        </strong>
      )}
    </div>
  );
}
export default function SharedTable(props: Props) {
  return <Session key={props.view.decision!.id} {...props} />;
}
function Session(props: Props) {
  const { view: v, onAction, busy, children, Portrait, descriptions } = props;
  const d = v.decision!;
  const { poll } = d;
  const vv = v.variantView;
  const id = mode(v);
  const preset = presets[id];
  const opening = d.kind === "opening";
  const [now, time] = useState(Date.now);
  const [draft, patch] = useState<Draft>({ seats: [] });
  const set = (p: Partial<Draft>) => patch((old) => ({ ...old, ...p }));
  const owed = !!v.actions.length;
  const alive = v.players[v.me].alive;
  const spectating = id === "hearing" && !alive && !v.winner;
  const night = vv?.step === "tryalConfess" && alive && !v.winner;
  const exchange = vv?.step === "tryalSwap" && alive && !v.winner;
  // Every living seat can revisit Night. Never open the private picks on
  // refresh once the personal decision has been submitted.
  const available = opening || owed || night;
  const [panel, show] = useState<Panel | null>(() => (opening || owed ? "action" : null));
  const [lastPrompt, remember] = useState(d.prompt);
  if (lastPrompt !== d.prompt) {
    remember(d.prompt);
    patch({ seats: [] });
    show(owed ? "action" : null);
  }
  const root = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLElement>(null);
  const dock = useRef<HTMLElement>(null);
  const asked = useRef(false);
  const prior = useRef<Panel | null>(null);
  const ready = poll && now >= poll.at;
  const minimize = panel === "action" || panel === "poll";
  const picking = selection(v);
  const remaining = d.closesAt != null ? Math.max(0, Math.ceil((d.closesAt - now) / 1000)) : null;
  const elapsed = Math.max(0, Math.floor((now - d.startedAt) / 1000));
  const timeline = sequence(v);
  const sub = vv?.submitted ?? v.submitted;
  const won = vv?.winners?.includes(v.me) ??
    (vv?.personalWin || (vv?.side ?? v.players[v.me].team) === v.winner);
  const committed =
    (vv?.step === "ballot" || (!vv && v.phase === "mission")) &&
    !owed &&
    (vv?.table?.crew ?? v.team).includes(v.me);
  function ask() {
    if (panel !== "poll") prior.current = panel;
    show("poll");
  }
  function close() {
    show(panel === "poll" ? prior.current : null);
  }
  function showOutcome() {
    const summary = result.current;
    if (!summary || !dock.current) return;
    summary.focus({ preventScroll: true });
    const bounds = summary.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > dock.current.getBoundingClientRect().top) {
      summary.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }
  // Move to the result once, even when the last move came in while reading
  // the bottom of a long roster. Later updates must leave the reader in place.
  useLayoutEffect(() => {
    if (v.winner) showOutcome();
  }, [v.winner]);
  useEffect(() => {
    const t = setInterval(() => time(Date.now()), 350);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (ready && poll.mine == null && !asked.current) {
      asked.current = true;
      ask();
    }
  }, [ready, poll?.mine]);
  useEffect(() => {
    if (!panel) return;
    const last = document.activeElement;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheet.current?.focus({ preventScroll: true });
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
      if (e.key !== "Tab") return;
      const list = [
        ...(root.current!.closest(".room") ?? root.current!).querySelectorAll<HTMLElement>(
          ".private-cue button,.sheet button:not(:disabled),.sheet summary,.dock button:not(:disabled)",
        ),
      ];
      const i = list.indexOf(document.activeElement as HTMLElement);
      if (i < 0 || (!e.shiftKey && i === list.length - 1) || (e.shiftKey && i === 0)) {
        e.preventDefault();
        list[e.shiftKey ? list.length - 1 : 0]?.focus();
      }
    }
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", key);
      (last instanceof HTMLElement && last.isConnected ? last : main.current)?.focus({ preventScroll: true });
    };
  }, [panel]);
  return (
    <div className={"shared-table skin-" + id} ref={root}>
      <TableArtLinks mode={id} />
      <div className="felt" inert={!!panel}>
        <header className="scene">
          <Backdrop id={id} full />
          <div className="intro">
            <preset.icon />
            {preset.theme}
          </div>
          <h1>{v.variant?.title ?? "Classic Gambit"}</h1>
          <Status v={v} open={show} />
          {ready && (
            <button className="poll-link" onClick={ask}>
              <Timer size={17} />
              {clock(elapsed)} · {poll.yes}/{poll.needed}
            </button>
          )}
        </header>
        {v.winner && (
          <section className="finish" ref={result} tabIndex={-1} aria-labelledby="outcome">
            <h2 id="outcome">{timeline[1]}</h2>
            {(v.winner !== "draw" || won) && <strong>{won ? "You won" : "You lost"}</strong>}
            <p>{v.reason}</p>
          </section>
        )}
        <div className="roster">
          {v.players.map((p, i) =>
            i === v.me ? null : (
              <button
                key={i}
                className={(actor(v) === i ? "turn " : "") + (p.alive ? "" : "out")}
                onClick={() => show({ player: i })}
              >
                <Player v={v} Portrait={Portrait} i={i} />
              </button>
            ),
          )}
        </div>
        {v.winner ? (
          <section className="final-roles" aria-label="Final roles">
            {v.players.map((_, i) => (
              <p key={i}>
                {who(v, i)} · {vv?.players[i]?.roleName ?? vv?.players[i]?.role ?? v.players[i].role} ·{" "}
                {finalSide(v, i)}
              </p>
            ))}
            <Link to="/">Return home</Link>
          </section>
        ) : (
          <div className="table-columns">
            <section className="sequence" aria-live="polite">
              <div className="intro">
                <Clock /> {tracking(v) ? "Mission " + missionNumber(v) : "Round " + v.round}
              </div>
              <div className="slides">
                <p>{timeline[0]}</p>
                <strong>{timeline[1]}</strong>
                <p>{timeline[2]}</p>
              </div>
              {sub != null && <small>{sub} submitted</small>}
              {vv?.table?.crew?.length ? pillList(v, vv.table.crew) : null}
            </section>
            {!opening && !!vv?.handCards?.length && (
              <section className="hand">
                <div className="intro">
                  <Layers />
                  Your hand
                </div>
                <HandCards
                  v={v}
                  draft={draft}
                  select={(hand) => {
                    set({ hand, choice: undefined });
                    if (owed) show("action");
                  }}
                />
              </section>
            )}
          </div>
        )}
        {opening && <Goals v={v} />}
        {children}
      </div>
      {panel && (
        <div className="shade">
          <section
            tabIndex={-1}
            role="dialog"
            ref={sheet}
            aria-label={
              panel === "poll"
                ? "End this phase?"
                : panel === "profile"
                  ? "Your roles and clues"
                  : panel === "action"
                    ? opening
                      ? "Get ready"
                      : "Your move"
                    : "Details"
            }
            className="sheet"
            key={JSON.stringify(panel)}
          >
            <header className="sheet-top">
              <span>
                {panel === "poll"
                  ? clock(elapsed)
                  : panel === "profile"
                    ? "Your roles and clues"
                    : panel === "action"
                      ? opening
                        ? "Get ready"
                        : id === "hunt" && d.kind === "secret"
                          ? "Night " + v.round + (vv?.nightStep ? " · Step " + vv.nightStep : "")
                        : tracking(v)
                          ? "Mission " + missionNumber(v)
                          : "Round " + v.round
                      : null}
              </span>
              <button aria-label={minimize ? "Minimize" : "Close"} onClick={close}>
                {minimize ? <Minus /> : <X />}
              </button>
            </header>
            {panel === "action" ? (
              <Move {...props} draft={draft} set={set} now={now} hide={close} />
            ) : (
              <div className="sheet-body">
                {panel === "poll" && poll ? (
                  <>
                    <h2>End this phase?</h2>
                    <p>{consequence(v)}</p>
                    <p>
                      {poll.yes} of {poll.needed} votes needed · {poll.count} connected
                    </p>
                    {poll.grace != null && (
                      <p>Reconnecting · {Math.max(0, Math.ceil((poll.grace - now) / 1000))}s</p>
                    )}
                    <div className="options">
                      {[false, true].map((y) => (
                        <button
                          key={String(y)}
                          aria-pressed={poll.mine === y}
                          disabled={busy}
                          onClick={async () => {
                            if (await onAction({ type: "endVote", vote: y })) close();
                          }}
                        >
                          {y ? "Vote to end" : "Keep playing"}
                        </button>
                      ))}
                    </div>
                  </>
                ) : panel === "profile" ? (
                  <>
                    <PrivateInfo Portrait={Portrait} v={v} descriptions={descriptions} />
                    <Player v={v} Portrait={Portrait} i={v.me} details />
                  </>
                ) : (
                  typeof panel === "object" &&
                  ("mission" in panel ? (
                    <MissionDetails v={v} n={panel.mission} />
                  ) : (
                    <Player v={v} Portrait={Portrait} i={panel.player} details />
                  ))
                )}
              </div>
            )}
          </section>
        </div>
      )}
      <footer className="dock" ref={dock}>
        <button
          ref={main}
          disabled={v.winner ? !!panel : !available}
          className={"restore " + (owed ? "owed" : "")}
          onClick={() => v.winner ? showOutcome() : show("action")}
        >
          <span>
            <strong>
              {spectating ? "You’re out" : opening ? "Get ready" : night || exchange
                ? timeline[1]
                : owed ? "Your move" : committed ? "Action committed" : timeline[1]}
            </strong>
            {spectating && <small>Spectating</small>}
            {(night || exchange) && <small>{owed ? "Your move" : "Choice submitted"}</small>}
            {picking > 0 && owed && (
              <small>
                {draft.seats.length} of {picking} selected
              </small>
            )}
          </span>
          {remaining != null && <b role="timer">{clock(remaining)}</b>}
          {(v.winner || (available && panel !== "action")) && <ChevronUp />}
        </button>
        <button
          className="profile"
          aria-label={"Your roles and clues · " + who(v, v.me)}
          onClick={() => show(panel === "profile" ? null : "profile")}
        >
          <Player v={v} Portrait={Portrait} i={v.me} />
        </button>
      </footer>
    </div>
  );
}
