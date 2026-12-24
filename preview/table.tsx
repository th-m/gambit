import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, Clock, Copy, Crosshair, Crown, Eye, ScrollText, Shield, Swords, UserRound, Users } from "lucide-react";
import { Link } from "react-router";
import { themeIds, type InspectCatalog, type Mode, type Theme, type View } from "./game";
import type { User } from "@supabase/supabase-js";
import { HostSeats, NameCard, type TableProps } from "./lobby";
import type { World } from "./themes/shared";
import { CharacterLineup, ClassicLineup } from "./character-lineup";
import { readSetup, identityName, SetupEditor, SetupOption, setupTitle, VariantActions, VariantBanner, VariantRole, VariantScore } from "./variants";
import { scenes } from "./themes/scenes";
import "./themes/table.css";
const SharedTable = lazy(() => import("./shared-table"));

const titles: Record<Theme, string> = {
  court: "The Velvet Court", orbit: "Dead Air", bay: "Bramble Bay", spy: "Secret Agents",
};
function WorldPicker({ selected, choose, busy }: { selected: Theme; choose: (next: Theme) => void; busy: boolean }) {
  return <fieldset className="picture-picker world-picker" disabled={busy}>
    <legend>Game world</legend>
    <div>{themeIds.map(id => <label key={id} className={"picture-option pick-" + id}>
      <input type="radio" name="theme" value={id} checked={selected === id} onChange={() => choose(id)} />
      {id === "spy" ? <span className="option-art spy-preview" aria-hidden="true"><Eye /></span>
        : <img className="option-art" width="288" height="116" src={scenes[id]} alt="" />}
      <span className="option-name"><strong>{titles[id]}</strong></span>
    </label>)}</div>
  </fieldset>;
}
// Each world draws ten disguises. Seats past the tenth wear them again in other
// colors, with the seat's number, until they have art of their own.
function SeatArt({ Disguise, slot }: { Disguise: World["Disguise"]; slot: number }) {
  if (slot <= 10) return <Disguise slot={slot} />;
  return <span className="seat-recolored"><Disguise slot={slot - 10} /><b>{slot}</b></span>;
}
function seatLabel(view: View, index: number) {
  const player = view.players[index];
  return player.name + (view.players.filter(p => p.name === player.name).length > 1 ? " · #" + (player.disguise ?? index + 1) : "");
}

const modes: Record<Mode, string> = {
  single: "One assassination attempt during play or at the finale.",
  double: "One assassination attempt during play and one at the finale.",
  final: "The Assassin can make a guess only at the finale.",
};
const roleDescriptions: Record<string, string> = {
  Seer: "You know most of the evil players. Keep your knowledge quiet.",
  Oracle: "One of your marked players may be the Seer.",
  Guardian: "Once per game, protect a living player, including yourself, during a mission.",
  Tracker: "Once during a mission, mark another living player. The game pairs them with a player on the other side for a private signal.",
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

function Roster({ view, world: { Disguise, Portrait, characters } }: { view: View; world: World }) {
  const reservations = view.reservations ?? [];
  const reference = view.variantView?.rules === 1;
  // Everything here is already public to every seat.
  const publicFacts = (index: number) => {
    const p = view.variantView?.players[index];
    if (!p || !reference) return [];
    return [
      view.phase !== "finished" && p.roleName,
      p.identity && identityName(p.identity),
      p.health !== undefined && p.alive && `${p.health} of ${p.maxHealth} health`,
      p.handCount !== undefined && p.alive && `${p.handCount} ${p.handCount === 1 ? "card" : "cards"}`,
      p.trialsHidden !== undefined && p.alive && `${p.trialsHidden} hidden trial ${p.trialsHidden === 1 ? "card" : "cards"}`,
      !!p.trialsShown?.length && `Revealed ${p.trialsShown.join(", ")}`,
      !!p.accusations && `${p.accusations} ${p.accusations === 1 ? "accusation" : "accusations"}`,
      !!p.stocks && "In the stocks",
    ];
  };
  const occupied = view.players.length + reservations.length;
  return <section className="panel roster">
    <div className="panel-heading"><Users size={18} aria-hidden="true" /><h2>{{court:"The assembly", orbit:"Crew manifest", bay:"In the harbor", spy:"Field agents"}[view.theme ?? "court"]}</h2><span className="seat-total">{occupied}/{view.size}</span></div>
    <ul className="seat-list">
      {view.players.map((player, index) => <li key={player.disguise ?? index} data-disguise={player.disguise ?? index+1} className={`seat ${player.alive ? "" : "seat-eliminated"} ${index === view.me ? "seat-self" : ""}`}>
        <span className="seat-avatar" aria-hidden="true"><SeatArt Disguise={Disguise} slot={player.disguise ?? index+1} /></span>
        <div className="seat-name">
          <strong>{seatLabel(view,index)}{index === view.me && <span className="you">You</span>}</strong>
          <span className="seat-note">{[
            index === view.host && view.phase === "lobby" && "Host",
            !view.variantView && index === view.leader && view.phase !== "lobby" && view.phase !== "finished" && "Leader",
            view.team.includes(index) && "On mission",
            view.phase === "lobby" && player.confirmed === false && (player.requested != null ? "Claim pending" : "Choosing a name"),
            view.phase === "lobby" && player.confirmed && "Ready",
            player.bot && "Bot",
            player.away && "Away",
            ...publicFacts(index),
            view.variantView?.players[index].equipment.join(", "),
            view.phase === "finished" && (view.variantView?.players[index].roleName ?? view.variantView?.players[index].role),
            view.phase === "finished" && view.variantView?.players[index].side,
            view.phase === "finished" && view.variantView?.players[index].personalWin && "Personal win",
            !reference && player.alive && player.wounded && "Wounded",
            !player.alive && "Eliminated",
            view.phase === "finished" && player.role,
          ].filter(Boolean).join(" · ")}</span>
          {view.phase === "finished" && player.role && characters[player.role] && <details className="unmasked">
            <summary><span className="cast-portrait"><Portrait role={player.role} /></span>{characters[player.role].name}</summary>
            <p>{characters[player.role].story}</p>
          </details>}
        </div>
        {!view.variantView && view.phase !== "lobby" && index === view.leader && <Crown size={17} className="gold" aria-hidden="true" />}
      </li>)}
      {reservations.map(seat => <li className="seat seat-open seat-reserved" key={`reserved-${seat.id}`}>
        <span className="seat-avatar" aria-hidden="true"><Users size={18} /></span>
        <span className="seat-name"><strong>{seat.name}</strong><span className="seat-note">Reserved</span></span>
      </li>)}
      {view.phase === "lobby" && Array.from({ length: Math.max(0, view.size - occupied) }, (_, index) =>
        <li className="seat seat-open" key={`open-${index}`}><span className="seat-avatar" aria-hidden="true">+</span><span>Open seat</span></li>
      )}
    </ul>
  </section>;
}

const people = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
/** The largest table this setup may open. The server decides, and older ones stop at ten. */
function seatLimit(view: View, config: { mode: string; rules?: number } | null) {
  if (config && config.rules !== 1) return 10;
  return view.maxSeats?.[config ? config.mode : "agents"] ?? 10;
}

// One draft spans the controls under the banner, the setup sections and the
// save bar. It restarts when the server confirms different settings.
function useLobbyDraft({ view, inspect }: Pick<TableProps, "view" | "inspect">) {
  const saved = view.timers ?? { vote: 30, team: 60, action: 30 };
  const initial = () => ({
    size: view.size, mode: view.mode, theme: view.theme ?? "court" as Theme,
    raw: view.variant ? JSON.stringify(view.variant, null, 2) : null,
    timers: { vote: String(saved.vote), team: String(saved.team), action: String(saved.action), day: String(saved.day ?? 180) },
  });
  const source = JSON.stringify([view.size, view.mode, view.theme, view.timers, view.variant]);
  const [state, setState] = useState(() => ({ source, ...initial() }));
  let current = state;
  if (state.source !== source) {
    current = { source, ...initial() };
    setState(current);
  }
  const update = (patch: Partial<ReturnType<typeof initial>>) => setState(now => ({ ...now, ...patch }));
  const { mode, theme, raw } = current;
  const draft = useMemo(() => readSetup(raw), [raw]);
  const { config } = draft;
  const reserved = view.reservations?.length ?? 0;
  const occupied = view.players.length + reserved;
  const limit = seatLimit(view, config);
  const size = Math.max(Math.min(current.size, limit), occupied);
  // A server from before the day clock would refuse the extra field.
  const timers = { vote: Number(current.timers.vote), team: Number(current.timers.team), action: Number(current.timers.action),
    ...(saved.day === undefined ? {} : { day: Number(current.timers.day) }) };
  const dirty = JSON.stringify(config) !== JSON.stringify(view.variant ?? null) || size !== view.size || mode !== view.mode || theme !== (view.theme ?? "court")
    || timers.vote !== saved.vote || timers.team !== saved.team || timers.action !== saved.action || timers.day !== saved.day;
  function changeSetup(next: string | null) {
    const parsed = readSetup(next);
    // The guide exports {config,n}. Bind the suggested size once, then let
    // the host edit it and the setup independently.
    if (parsed.n && parsed.config) update({ size: parsed.n, raw: JSON.stringify(parsed.config, null, 2) });
    else update({ raw: next });
  }
  // Bind a returned conflict to the exact draft. Changing the setup or
  // table size must never leave a stale error blocking a different draft.
  const [issue, setIssue] = useState<{key:string; message:string} | null>(null);
  const check = useMemo<InspectCatalog | undefined>(() => !inspect ? undefined : async (rules, n, signal) => {
    const result = await inspect(rules, n, signal);
    if (!signal.aborted) setIssue(result.conflict ? {key:JSON.stringify([rules,n]), message:result.conflict} : null);
    return result;
  }, [inspect]);
  const gap = config?.catalog === 1 && config.roles.length ? size - config.roles.length : 0;
  const characters = (count: number) => people(count, "character", "characters");
  const conflict = occupied > limit ? `This game seats up to ${limit}. ${people(occupied, "person is", "people are")} here.`
    : gap > 0 ? `Add ${characters(gap)} or choose fewer players.`
    : gap < 0 ? `Remove ${characters(-gap)} or choose more players.`
    : issue?.key === JSON.stringify([config,size]) ? issue.message : "";
  const pending = view.players.filter(player => player.confirmed === false).length;
  const blocked = draft.error || conflict || (dirty ? "Save your settings before starting."
    : reserved ? "Assign or release the remaining reservations."
    : pending ? `Waiting for ${pending} ${pending === 1 ? "player" : "players"} to confirm a name.`
    : view.humanOnly && view.size > occupied ? `Waiting for ${view.size - occupied} more to join.`
    : !view.actions.includes("start") || view.canStart === false ? "Waiting for the table to be ready."
    : "");
  return { size, limit, occupied, mode, theme, raw, draft, config, inputs: current.timers, dirty, blocked, check, update, changeSetup,
    savable: dirty && !draft.error && !conflict,
    settings: { type: "settings" as const, size, mode, ...(view.tableVersion===2 ? {} : {theme,timers}), variant: config } };
}
type LobbyDraft = ReturnType<typeof useLobbyDraft>;

function LobbyTop({ view, busy, draft }: { view: View; busy: boolean; draft?: LobbyDraft }) {
  return <section className="lobby-top" aria-label="Players and invite">
    {draft ? <>
      <fieldset className="player-count" disabled={busy}>
        <legend>How many players?</legend>
        <div>{Array.from({ length: Math.max(draft.limit, draft.size) - 4 }, (_, i) => i + 5).map(seats => <label key={seats}>
          <input type="radio" name="seats" value={seats} aria-label={`${seats} players`} checked={draft.size === seats}
            disabled={seats < draft.occupied} onChange={() => draft.update({ size: seats })} />
          <span>{seats}</span>
        </label>)}</div>
      </fieldset>
      {view.tableVersion!==2 && <WorldPicker selected={draft.theme} choose={theme => draft.update({ theme })} busy={busy} />}
    </> : <p className="player-total"><UserRound size={18} aria-hidden="true" />A game for {view.size} players</p>}
    <Invite code={view.code} />
  </section>;
}

function LobbySettings({ view, busy, onAction, draft, world }: TableProps & { draft: LobbyDraft; world: World }) {
  const { config, check, update, inputs, mode, size } = draft;
  const clocks: Partial<Record<keyof typeof inputs, string>> = { vote: "Voting", team: "Team", action: "Actions" };
  // Only Werewolf under reference rules has a day to talk through.
  const days = config?.mode === "hunt" && config.rules === 1 && view.timers?.day !== undefined;
  if (days) clocks.day = "Day discussion";
  return <form id="lobby-settings" className="game-settings"
    // A hidden field cannot show its own message, so open the section around it.
    onInvalidCapture={event => {
      for (let node = (event.target as Element).closest("details"); node; node = node.parentElement?.closest("details") ?? null) node.open = true;
    }}
    onSubmit={event => {
      event.preventDefault();
      if (draft.savable) void onAction(draft.settings);
    }}>
    <section className="panel action-panel lobby-section">
      <div className="panel-heading"><Swords size={20} aria-hidden="true" /><h2>Game setup</h2></div>
      <SetupEditor themed={view.tableVersion===2} raw={draft.raw} draft={draft.draft} change={draft.changeSetup} seats={size} busy={busy}>
        {!config && <label>Assassin mode<select value={mode} onChange={event => update({ mode: event.target.value as Mode })}>
          <option value="single">Single</option><option value="double">Double</option><option value="final">Final only</option>
        </select><span className="subtle">{modes[mode]}</span></label>}
        {view.tableVersion===2 ? <p className="subtle">45 seconds to prepare · 60 seconds for secret moves. Public turns wait for the table.</p> : <><fieldset className="game-timers">
          <legend>Timers, 5 to 300 seconds</legend>
          <div>{(Object.keys(clocks) as Array<keyof typeof inputs>).map(key =>
            <label key={key}>{clocks[key]}<input required type="number" inputMode="numeric" step={1} min={5} max={300}
              data-testid={`timer-${key}`} value={inputs[key]} onChange={event => update({ timers: { ...inputs, [key]: event.target.value } })} /></label>)}</div>
        </fieldset>
        <p className="subtle">{config || view.classicBots === false
          ? "Every seat needs a player. Missed decisions use the rules’ timeouts."
          : "A bot handles only the move you miss."}</p></>}
      </SetupEditor>
    </section>
    {!draft.draft.error && <section className="panel action-panel lobby-section">
      <div className="panel-heading"><Users size={20} aria-hidden="true" /><h2>Characters</h2></div>
      <fieldset className="character-lineup" disabled={busy}>
        <legend className="visually-hidden">Characters</legend>
        {!config ? <ClassicLineup Portrait={world.Portrait} />
          : config.catalog === 1 && check
          ? <CharacterLineup key={config.mode + "/" + (config.rules ?? 0)} config={config} seats={size} inspect={check} Portrait={world.Portrait}
            edit={patch => draft.changeSetup(JSON.stringify({ ...config, ...patch }, null, 2))} />
          : <div className="variant-import">
            <p className="subtle">Earlier setup: {config.roles.length ? config.roles.join(", ") : "automatic roles"}</p>
            <button type="button" className="button button-secondary button-small"
              onClick={() => draft.changeSetup(JSON.stringify({ ...config, catalog: 1 }, null, 2))}>Use adaptive characters</button>
          </div>}
      </fieldset>
    </section>}
  </form>;
}

// Saving and starting stay in reach wherever the host is on the page.
function LobbyDock({ view, busy, onAction, draft }: TableProps & { draft: LobbyDraft }) {
  return <div className="panel lobby-dock">
    <p role="status">{draft.blocked || (view.humanOnly ? "Everyone is ready." : "Empty seats fill with bots.")}</p>
    <div className="button-row">
      <button type="submit" form="lobby-settings" className="button button-secondary" disabled={busy || !draft.savable}>Save settings</button>
      <button type="button" data-testid="start-game" className="button button-primary" disabled={busy || !!draft.blocked}
        onClick={() => onAction({ type: "start" })}><Swords size={18} aria-hidden="true" />Start game</button>
    </div>
  </div>;
}

function ActionClock({ deadline, optional, fallback }: { deadline: number; optional: boolean; fallback?: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  return <div className="action-clock" data-testid="action-clock">
    <Clock size={18} aria-hidden="true" />
    <span role="timer">{seconds ? `${seconds}s left` : "Checking turn…"}</span>
    <span className="subtle">{optional ? "Time out to skip this ability." : fallback ?? "A bot covers this move if time runs out."}</span>
  </div>;
}

function LeaveGame({ view, busy, onAction }: TableProps) {
  const [confirming, setConfirming] = useState(false);
  return <div className="panel leave-game">
    {confirming ? <>
      <p>{view.humanOnly || view.decision ? "You can rejoin your seat." : "A bot will play as you until you rejoin."} The game can finish while you’re away.</p>
      <div className="button-row">
        <button className="button button-secondary" disabled={busy} onClick={() => setConfirming(false)}>Stay</button>
        <button className="button button-risk" data-testid="confirm-leave" disabled={busy}
          onClick={() => onAction({ type: "leave" })}>{view.humanOnly || view.decision ? "Leave table" : "Leave with a bot"}</button>
      </div>
    </> : <button className="button button-secondary" disabled={busy} data-testid="leave-game"
      onClick={() => setConfirming(true)}>Leave game</button>}
  </div>;
}

function LeaveRoom({ view, busy, onAction }: TableProps) {
  return <div className="panel leave-game">
    <p className="subtle">This lobby expires after two hours of inactivity.
      {view.host === view.me && " Leaving passes hosting to another signed-in player or closes the room if no one can host."}</p>
    <button data-testid="leave-room" className="button button-secondary" disabled={busy}
      onClick={() => onAction({ type: "leave" })}>Leave room</button>
  </div>;
}

function PersonTarget({ view, target, setTarget, includeSelf }: {
  view: View; target: number | undefined; setTarget: (seat: number) => void; includeSelf: boolean;
}) {
  return <label>Target<select value={target ?? ""} onChange={(event) => setTarget(Number(event.target.value))}>
    <option value="" disabled>Choose a player</option>
    {view.players.map((player, seat) => player.alive && (includeSelf || seat !== view.me) &&
      <option key={seat} value={seat}>{seatLabel(view, seat)}{seat === view.me ? " (you)" : ""}</option>)}
  </select></label>;
}

function GameActions({ view, busy, onAction, world: {Ballot, Disguise} }: TableProps & {world: World}) {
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
    {view.deadline != null && <ActionClock deadline={view.deadline} optional={actions.has("skip")} fallback={view.humanOnly ? ({
        leader: "A missed vote counts as No.", team: "If time runs out, the captain is rejected.",
        mission: "A missed mission vote counts as Pass.", final: "If time runs out, Good wins.",
      } as Record<string, string>)[view.phase] : undefined} />}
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
          <span className="team-art" aria-hidden="true"><SeatArt Disguise={Disguise} slot={player.disguise ?? seat+1} /></span>
          {selected.includes(seat) && <Check size={17} aria-hidden="true" />}{seatLabel(view,seat)}
        </button>)}
      </div>
      <button type="button" className="button button-primary" disabled={busy || selected.length !== view.missionSize}
        onClick={() => onAction({ type: "team", seats: selected })}>Send team</button>
    </div>}
    {actions.has("vote") && <Ballot view={view} busy={busy} onAction={onAction} />}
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

function Role({ view, world: {Portrait, characters} }: { view: View; world: World }) {
  const player = view.players[view.me];
  if (!player?.role) return null;
  const marked = view.players.flatMap((seat, index) => seat.hint ? [{ seat, index }] : []);
  return <details className="panel role-card">
    <summary><Eye size={18} aria-hidden="true" />Reveal my role</summary>
    <div className="role-detail">
      <div className="role-emblem" aria-hidden="true"><Portrait role={player.role} /></div>
      <div><p className={`eyebrow role-${player.team}`}>{player.team}</p><h2>{player.role}</h2><strong className="character-name">{characters[player.role]?.name}</strong><p className="subtle">{roleDescriptions[player.role]}</p></div>
    </div>
    <p className="character-story">{characters[player.role]?.story}</p>
    {!!marked.length && <ul className="role-hints" aria-label="Private information">
      {marked.map(({ seat, index }) => <li key={index}><strong>{seatLabel(view,index)}</strong><span>{seat.hint}</span></li>)}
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
  const leader = view.players[view.leader] ? seatLabel(view,view.leader) : "The nominated leader";
  const [headline, copy] = {
    lobby: ["Gather your party", view.me === view.host ? "Share your room code. Start once everyone confirms a name." : "Confirm your name, then wait for the host to start."],
    leader: ["Put trust to a vote", `${leader} is nominated. Decide if they should lead this mission.`],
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

function GameTable({ view, busy, onAction, world, inspect }: TableProps & { world: World }) {
  const draft = useLobbyDraft({ view, inspect });
  if (view.me < 0) return null;
  const Stage = world.default;
  const lobby = view.phase === "lobby";
  const props = { view, busy, onAction };
  const game = view.variantView;
  if (game) {
    const clock = view.deadline != null && <ActionClock deadline={view.deadline} optional={false}
      fallback="Your setup’s default applies if time runs out." />;
    return <div className="lobby-frame"><Stage {...props}
      controls={<VariantActions {...props} key={game.wave} game={game} clock={clock} />}
      banner={<VariantBanner view={view} game={game} />}
      score={<VariantScore game={game} view={view} />} roleCard={<VariantRole game={game} />}
      roster={<Roster view={view} world={world} />} history={<History events={game.publicLog ?? []} />} /></div>;
  }
  const host = lobby && (view.actions.includes("start") || view.actions.includes("settings"));
  const chosen = view.variant?.mode ?? "classic";
  const controls: ReactNode = !lobby
    ? <GameActions key={`${view.round}/${view.phase}/${view.leader}`} {...props} world={world} />
    : host
      ? <div className="host-tools">
        <LobbySettings {...props} draft={draft} world={world} />
        <HostSeats {...props} />
      </div>
      : <section className="panel action-panel lobby-section">
        <div className="panel-heading"><Swords size={20} aria-hidden="true" /><h2>Game setup</h2></div>
        <div className="setup-chosen">
          <div className="picture-option"><SetupOption themed={view.tableVersion===2} id={chosen} title={setupTitle(chosen, view.variant)} /></div>
          <div>
            <p>The host is choosing the game.</p>
            {view.variant && <p className="subtle">{view.variant.rules === 1 ? "Reference rules" : "Gambit classic"}, up to {view.variant.limit} rounds.</p>}
            <p className="subtle">{view.humanOnly ? "Every seat needs a player." : "Empty seats fill with bots."}</p>
            {view.tableVersion!==2 && view.timers && <p className="subtle">You get {view.timers.vote} seconds to vote, {view.timers.team} to pick a team and {view.timers.action} for other actions.{view.variant?.mode === "hunt" && view.variant.rules === 1 && view.timers.day && ` Each Werewolf discussion lasts up to ${view.timers.day}.`}</p>}
          </div>
        </div>
      </section>;
  if (lobby && view.tableVersion === 2) {
    return <div className="lobby-frame shared-lobby">
      <div className="panel"><LobbyTop view={view} busy={busy} draft={host ? draft : undefined} /></div>
      {controls}
      <Roster view={view} world={world} />
      {host && <LobbyDock {...props} draft={draft} />}
    </div>;
  }
  const stage = <Stage {...props} controls={controls} banner={<PhaseBanner view={view} />}
    lobby={lobby && <LobbyTop view={view} busy={busy} draft={host ? draft : undefined} />} score={!lobby && <Score view={view} />}
    roleCard={!lobby && <Role key={view.phase} view={view} world={world} />}
    roster={<Roster view={view} world={world} />} history={(!lobby || !!view.log.length) && <History events={view.log} />} />;
  // The same wrapper stays mounted when play starts, so a world keeps its own state.
  return <div className="lobby-frame">{stage}{host && <LobbyDock {...props} draft={draft} />}</div>;
}

function loadWorld(load: () => Promise<World>) {
  return lazy(async () => {
    const world = await load();
    return { default: (props: TableProps) => props.view.decision?
     <SharedTable {...props} Portrait={world.Portrait} descriptions={roleDescriptions}>
      {props.view.phase!=="finished" && <LeaveGame {...props}/>}
     </SharedTable>: <GameTable {...props} world={world} /> };
  });
}
const worlds = {
  court: loadWorld(() => import("./themes/court")),
  orbit: loadWorld(() => import("./themes/orbit")),
  bay: loadWorld(() => import("./themes/bay")),
  spy: loadWorld(() => import("./themes/spy")),
};
export function Table({ user, ...props }: TableProps & { user?: User }) {
  const { view } = props;
  const Active = worlds[view.theme] ?? worlds.court;
  const lobby = view.phase === "lobby";
  const [acknowledged, setAcknowledged] = useState(0);
  const missed = view.timeoutCount ?? 0;
  return <>
    {lobby && <NameCard user={user} {...props} />}
    {missed > acknowledged && <div className="panel leave-game" role="status">
      <p>{view.humanOnly ? "The rules applied the default for" : "A bot handled"} {missed - acknowledged === 1 ? "a missed move" : `${missed - acknowledged} missed moves`} for you. You still control your seat.</p>
      <button className="button button-secondary" onClick={() => setAcknowledged(missed)}>Dismiss</button>
    </div>}
    <Suspense fallback={<p role="status">Opening the table…</p>}><Active {...props} /></Suspense>
    {lobby && view.actions.includes("leave") && <LeaveRoom {...props} />}
    {!lobby && !view.decision && view.phase !== "finished" && <LeaveGame {...props} />}
  </>;
}
