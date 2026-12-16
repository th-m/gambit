import { useState } from "react";
import { Bot, Check, Copy, Crosshair, Crown, Eye, ScrollText, Shield, Swords, Users, X } from "lucide-react";
import { Link } from "react-router";
import type { GameAction, Mode, View } from "./game";

type TableProps = { view: View; busy: boolean; onAction: (action: GameAction) => void };
const modes: Record<Mode, string> = {
  single: "One assassination attempt during play or at the finale.",
  double: "One assassination attempt during play and one at the finale.",
  final: "The Assassin can make a guess only at the finale.",
};
const roleDescriptions: Record<string, string> = {
  Seer: "You know most of the evil players. Keep your knowledge quiet.",
  Oracle: "One of your marked players may be the Seer.",
  Guardian: "Protect a living player, including yourself, during a mission.",
  Tracker: "Mark a living player. The game pairs them with a player on the other side for a private signal.",
  Villager: "Read the votes, talk to the table, and help good win three missions.",
  Soldier: "Help good complete three missions. You have no special ability.",
  Assassin: "Find the Seer and strike. One accurate guess can win the game.",
  Fixer: "Use your ability to force a mission to pass.",
  Phantom: "You look like the Seer to the Oracle.",
  Saboteur: "You appear good to the Seer. Use your ability to add a fail vote.",
  Minion: "Keep your allegiance hidden and sabotage the missions you join.",
};

function Invite({ code }: { code: string }) {
  const [notice, setNotice] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(`/game/${code}`, location.origin).href);
      setNotice("Invite copied");
    } catch {
      setNotice("Copy the room code to share it.");
    }
  }
  return <div className="invite">
    <div><span className="eyebrow">Room code</span><strong data-testid="room-code">{code}</strong></div>
    <div className="invite-action">
      <button type="button" className="button button-secondary button-small" onClick={() => void copy()}><Copy size={16} aria-hidden="true" />Copy invite</button>
      {notice && <span className="subtle" role="status">{notice}</span>}
    </div>
  </div>;
}

function Roster({ view }: { view: View }) {
  return <section className="panel roster">
    <div className="panel-heading"><Users size={18} aria-hidden="true" /><h2>At the table</h2><span className="seat-total">{view.players.length}/{view.size}</span></div>
    <ul className="seat-list">
      {view.players.map((player, index) => <li key={index} className={`seat ${player.alive ? "" : "seat-eliminated"} ${index === view.me ? "seat-self" : ""}`}>
        <span className="seat-avatar" aria-hidden="true">{player.bot ? <Bot size={18} /> : Array.from(player.name)[0]?.toUpperCase()}</span>
        <div className="seat-name">
          <strong>{player.name}{index === view.me && <span className="you">You</span>}</strong>
          <span className="seat-note">{[
            index === view.host && view.phase === "lobby" && "Host",
            index === view.leader && view.phase !== "lobby" && view.phase !== "finished" && "Leader",
            view.team.includes(index) && "On mission",
            player.bot && "Bot",
            !player.alive && "Eliminated",
            view.phase === "finished" && player.role,
          ].filter(Boolean).join(" · ")}</span>
        </div>
        {view.phase !== "lobby" && index === view.leader && <Crown size={17} className="gold" aria-hidden="true" />}
      </li>)}
      {view.phase === "lobby" && Array.from({ length: Math.max(0, view.size - view.players.length) }, (_, index) =>
        <li className="seat seat-open" key={`open-${index}`}><span className="seat-avatar" aria-hidden="true">+</span><span>Open seat</span></li>
      )}
    </ul>
  </section>;
}

function LobbySettings({ view, busy, onAction }: TableProps) {
  const [size, setSize] = useState(view.size);
  const [mode, setMode] = useState(view.mode);
  const dirty = size !== view.size || mode !== view.mode;
  return <section className="panel action-panel">
    <div className="panel-heading"><Crown size={20} aria-hidden="true" /><h2>Host controls</h2></div>
    {view.actions.includes("settings") && <form className="form-stack" onSubmit={(event) => {
      event.preventDefault();
      onAction({ type: "settings", size, mode });
    }}>
      <div className="settings-grid">
        <label>Table size<select value={size} onChange={(event) => setSize(Number(event.target.value))} disabled={busy}>
          {[5, 6, 7, 8, 9, 10].filter((seats) => seats >= view.players.length).map((seats) => <option key={seats} value={seats}>{seats} seats</option>)}
        </select></label>
        <label>Assassin mode<select value={mode} onChange={(event) => setMode(event.target.value as Mode)} disabled={busy}>
          <option value="single">Single</option><option value="double">Double</option><option value="final">Final only</option>
        </select></label>
      </div>
      <p className="subtle">{modes[mode]}</p>
      <button type="submit" className="button button-secondary" disabled={busy || !dirty}>Save settings</button>
    </form>}
    {view.actions.includes("start") && <div className="host-start">
      <button type="button" data-testid="start-game" className="button button-primary" disabled={busy || dirty}
        onClick={() => onAction({ type: "start" })}><Swords size={18} aria-hidden="true" />Start game</button>
      <p className="subtle">Empty seats fill with bots.</p>
    </div>}
  </section>;
}

function PersonTarget({ view, target, setTarget, includeSelf }: {
  view: View; target: number | undefined; setTarget: (seat: number) => void; includeSelf: boolean;
}) {
  return <label>Target<select value={target ?? ""} onChange={(event) => setTarget(Number(event.target.value))}>
    <option value="" disabled>Choose a player</option>
    {view.players.map((player, seat) => player.alive && (includeSelf || seat !== view.me) &&
      <option key={seat} value={seat}>{player.name}{seat === view.me ? " (you)" : ""}</option>)}
  </select></label>;
}

function GameActions({ view, busy, onAction }: TableProps) {
  const [team, setTeam] = useState<number[]>([]);
  const [target, setTarget] = useState<number>();
  const actions = new Set(view.actions);
  const role = view.players[view.me]?.role;
  if (!actions.size) return <section className="panel action-panel">
    <div className="panel-heading"><ScrollText size={20} aria-hidden="true" /><h2>{view.phase === "finished" ? "Game complete" : "Watch the table"}</h2></div>
    {view.phase === "finished" ? <Link to="/" className="button button-secondary">Back to home</Link>
      : <p className="subtle">Waiting for the other players to act.</p>}
  </section>;

  const abilityNeedsTarget = role === "Assassin" || role === "Guardian" || role === "Tracker";
  const validTarget = target !== undefined && !!view.players[target]?.alive && (role === "Guardian" || target !== view.me);
  const selected = team.filter((seat) => view.players[seat]?.alive);
  return <section className="panel action-panel">
    <div className="panel-heading"><Swords size={20} aria-hidden="true" /><h2>Your move</h2></div>
    {(actions.has("ability") || actions.has("skip")) && <div className="action-group">
      <h3>Role ability</h3>
      {role && <p className="subtle">{roleDescriptions[role]}</p>}
      {actions.has("ability") && abilityNeedsTarget && <PersonTarget view={view} target={target} setTarget={setTarget} includeSelf={role === "Guardian"} />}
      <div className="button-row">
        {actions.has("ability") && <button type="button" className="button button-primary" disabled={busy || (abilityNeedsTarget && !validTarget)}
          onClick={() => onAction({ type: "ability", ...(abilityNeedsTarget && { target }) })}>Use ability</button>}
        {actions.has("skip") && <button type="button" className="button button-secondary" disabled={busy} onClick={() => onAction({ type: "skip" })}>Skip ability</button>}
      </div>
    </div>}
    {actions.has("team") && <div className="action-group">
      <h3>Choose {view.missionSize} mission {view.missionSize === 1 ? "seat" : "seats"}</h3>
      <div className="team-options">
        {view.players.map((player, seat) => player.alive && <button key={seat} type="button"
          className="button button-secondary team-option" aria-pressed={selected.includes(seat)}
          disabled={busy || (selected.length >= view.missionSize && !selected.includes(seat))}
          onClick={() => setTeam((current) => current.includes(seat) ? current.filter((item) => item !== seat) : [...current, seat])}>
          {selected.includes(seat) && <Check size={17} aria-hidden="true" />}{player.name}
        </button>)}
      </div>
      <button type="button" className="button button-primary" disabled={busy || selected.length !== view.missionSize}
        onClick={() => onAction({ type: "team", seats: selected })}>Send team</button>
    </div>}
    {actions.has("vote") && <div className="button-row">
      <button type="button" className="button button-primary" disabled={busy} onClick={() => onAction({ type: "vote", vote: true })}>
        <Check size={18} aria-hidden="true" />{view.phase === "leader" ? "Approve leader" : "Pass mission"}
      </button>
      {(view.phase === "leader" || actions.has("fail")) && <button type="button" className="button button-risk" disabled={busy}
        onClick={() => onAction({ type: "vote", vote: false })}><X size={18} aria-hidden="true" />{view.phase === "leader" ? "Reject leader" : "Fail mission"}</button>}
    </div>}
    {actions.has("guess") && <div className="action-group">
      <p className="subtle">Choose the player you believe is the Seer.</p>
      <PersonTarget view={view} target={target} setTarget={setTarget} includeSelf={false} />
      <button type="button" className="button button-risk" disabled={busy || !validTarget}
        onClick={() => onAction({ type: "guess", target })}><Crosshair size={18} aria-hidden="true" />Confirm guess</button>
    </div>}
  </section>;
}

function Score({ view }: { view: View }) {
  return <div className="score">
    {([{ side: "good", icon: Shield }, { side: "evil", icon: Swords }] as const).map(({ side, icon: Icon }) => (
      <div className={`score-side score-${side}`} key={side}>
        <Icon size={21} aria-hidden="true" />
        <div><span>{side}</span><strong>{view[side]} / 3</strong></div>
        <span className="score-dots" aria-hidden="true">{[0, 1, 2].map((point) => <i key={point} className={view[side] > point ? "score-dot-filled" : ""} />)}</span>
      </div>
    ))}
  </div>;
}

function Role({ view }: { view: View }) {
  const player = view.players[view.me];
  if (!player?.role) return null;
  const marked = view.players.flatMap((seat, index) => seat.hint ? [{ seat, index }] : []);
  return <details className="panel role-card">
    <summary><Eye size={18} aria-hidden="true" />Reveal my role</summary>
    <div className="role-detail">
      <div className="role-emblem" aria-hidden="true">{player.team === "evil" ? <Swords size={30} /> : <Shield size={30} />}</div>
      <div><p className={`eyebrow role-${player.team}`}>{player.team}</p><h2>{player.role}</h2><p className="subtle">{roleDescriptions[player.role]}</p></div>
    </div>
    {!!marked.length && <ul className="role-hints" aria-label="Private information">
      {marked.map(({ seat, index }) => <li key={index}><strong>{seat.name}</strong><span>{seat.hint}</span></li>)}
    </ul>}
  </details>;
}

function History({ events }: { events: string[] }) {
  return <section className="panel history">
    <div className="panel-heading"><ScrollText size={18} aria-hidden="true" /><h2>Game log</h2></div>
    {events.length ? <ol aria-label="Newest events first">
      {events.slice().reverse().map((event, index) => <li key={events.length - index}>{event}</li>)}
    </ol> : <p className="subtle">No moves yet.</p>}
  </section>;
}

function PhaseBanner({ view }: { view: View }) {
  const leader = view.players[view.leader]?.name ?? "The nominated leader";
  const [headline, copy] = {
    lobby: ["Gather your party", "Share the invitation and wait for the host to start."],
    leader: ["Put trust to a vote", `${leader} is up for the crown. Decide if they should lead this mission.`],
    team: ["Assemble the team", `${leader} must choose ${view.missionSize} players for the mission.`],
    mission: ["The mission is underway", "Mission players submit their ballots in secret."],
    final: ["A final gambit", "The Assassin has one last chance to uncover the Seer."],
    finished: [view.winner === "good" ? "Good prevails" : "Evil prevails", view.reason ?? "The game has ended."],
  }[view.phase];
  return <div className={`phase-banner phase-${view.phase}`}>
    <div>
      <p className="eyebrow">{view.phase === "lobby" ? "Waiting room" : view.phase === "finished" ? "Game over" : `Mission ${view.round} · ${view.phase === "final" ? "Finale" : view.phase}`}</p>
      <h1>{headline}</h1><p>{copy}</p>
      {view.phase === "leader" && !!view.rejections && <p className="rejections">Leader rejections · {view.rejections}</p>}
    </div>
    <span className="phase-emblem" aria-hidden="true">{view.phase === "leader" ? <Crown /> : view.phase === "final" ? <Crosshair /> : <Swords />}</span>
  </div>;
}

export function Table({ view, busy, onAction }: TableProps) {
  const lobby = view.phase === "lobby";
  return <>
    <div className="room-top"><PhaseBanner view={view} />{lobby ? <Invite code={view.code} /> : <Score view={view} />}</div>
    <div className="table-layout">
      <div className="table-play">
        {lobby ? view.actions.includes("start") || view.actions.includes("settings")
          ? <LobbySettings key={`${view.size}/${view.mode}`} view={view} busy={busy} onAction={onAction} />
          : <section className="panel action-panel">
            <div className="panel-heading"><Crown size={20} aria-hidden="true" /><h2>Waiting for the host</h2></div>
            <p className="subtle">The host can start once everyone has joined. Any empty seats become bots.</p>
            {view.actions.includes("leave") && <button type="button" className="button button-secondary" disabled={busy} onClick={() => onAction({ type: "leave" })}>Leave room</button>}
          </section>
          : <>
            <GameActions key={`${view.round}/${view.phase}/${view.leader}`} view={view} busy={busy} onAction={onAction} />
            <Role view={view} />
          </>}
        <History events={view.log} />
      </div>
      <Roster view={view} />
    </div>
  </>;
}
