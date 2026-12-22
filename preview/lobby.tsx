import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Check, Pencil, UserPlus, Users } from "lucide-react";
import type { GameAction, InspectCatalog, Reservation, View, WaitingPlayer } from "./game";
import "./lobby.css";

export type TableProps = {
  inspect?: InspectCatalog;
  view: View;
  busy: boolean;
  onAction: (action: GameAction) => Promise<boolean>;
};

function validName(name: string) {
  return !!name.trim() && Array.from(name.trim()).length <= 32;
}

// Identity suggestions stay on this device. The server controls what other seats see.
function suggestions(user?: User) {
  if (!user || user.is_anonymous) return [];
  const google = user.identities?.find(identity => identity.provider === "google")?.identity_data
    ?? (user.app_metadata?.provider === "google" ? user.user_metadata : undefined);
  const profile = [google?.full_name, google?.name, google?.given_name].find(
    name => typeof name === "string" && validName(name) && !name.includes("@") && !/^\+?[\d ().-]+$/.test(name));
  const email = user.email_confirmed_at && user.email?.trim();
  const phone = user.phone_confirmed_at && user.phone?.trim();
  const username = email && Array.from(email.split("@")[0]).slice(0, 32).join("");
  const choices = [profile?.trim(), username, email, phone && "+" + phone.replace(/^\+/, "")]
    .filter((name): name is string => !!name && validName(name));
  return [...new Set(choices)];
}

function ClaimSeat({ view, busy, onAction }: TableProps) {
  const reservations = view.reservations ?? [];
  const me = view.players[view.me] ?? view.waiters?.find(person => person.member === view.meMember);
  if (!reservations.length || view.me === view.host || !me) return null;
  const pending = reservations.find(seat => seat.id === me.requested);
  return <div className="seat-claims">
    {pending ? <>
      <span role="status">Waiting for the host to approve <strong>{pending.name}</strong>.</span>
      <button className="button button-secondary" data-testid="withdraw-request" disabled={busy}
        onClick={() => onAction({ type: "withdraw" })}>Withdraw request</button>
    </> : <>
      <strong>Is one of these seats yours?</strong>
      <div className="button-row">
        {reservations.map(seat => <button key={seat.id} className="button button-secondary" data-testid="request-seat"
          disabled={busy} onClick={() => onAction({ type: "request", reservation: seat.id })}>Request {seat.name}</button>)}
      </div>
      <p className="subtle">The host approves requests. Then you confirm your name.</p>
    </>}
  </div>;
}

export function NameCard({ user, ...props }: TableProps & { user?: User }) {
  const { view, busy, onAction } = props;
  const me = view.players[view.me];
  const [editing, setEditing] = useState(false);
  // An untouched field follows the host. A typed draft survives roster and theme updates.
  const [draft, setDraft] = useState<string>();
  function reset() { setEditing(false); setDraft(undefined); }
  if (!me) return <section className="panel seat-card">
    <div className="panel-heading"><Users aria-hidden="true" /><h2>Waiting for a seat</h2></div>
    <p>All seats are taken or reserved. Request your seat or ask the host to assign it to you.</p>
    <ClaimSeat {...props} />
  </section>;

  const confirmed = me.confirmed !== false;
  const choices = [...new Set([me.suggestion, ...suggestions(user)].filter((name): name is string => !!name))];
  const name = draft ?? (confirmed ? me.name : choices[0] ?? "");
  const key = (label: string) => label.trim().replace(/\s+/g, " ").toLowerCase();
  const normalized = key(name);
  const duplicate = !!normalized && (view.players.some((person, i) => i !== view.me && (person.confirmed || person.suggestion) && key(person.name) === normalized)
    || view.reservations?.some(seat => key(seat.name) === normalized));
  const pending = me.requested != null;
  if (confirmed && !editing) return <section className="panel seat-card seat-ready">
    <span><Check size={18} aria-hidden="true" />Playing as <strong>{me.name}</strong></span>
    {me.suggestion && me.suggestion !== me.name && <span role="status">Host pick · {me.suggestion}</span>}
    <button className="button button-secondary" data-testid="edit-name" onClick={() => setEditing(true)}>
      <Pencil size={15} aria-hidden="true" />Edit name
    </button>
  </section>;

  return <section className="panel seat-card">
    <form className="name-editor" onSubmit={async event => {
      event.preventDefault();
      if (!pending && validName(name) && !duplicate && await onAction({ type: "confirm", name: name.trim() })) reset();
    }}>
      <div className="seat-fields">
        <label>Player name<input data-testid="player-name" placeholder="What do friends call you?" value={name}
          autoComplete="off" disabled={busy} onChange={event => setDraft(event.target.value)}
          aria-describedby="name-help" aria-invalid={!!duplicate || (!!name.trim() && !validName(name))} /></label>
        <button className="button button-primary" data-testid="confirm-name" type="submit" disabled={busy || pending || !validName(name) || duplicate}>
          <Check size={17} aria-hidden="true" />Confirm name
        </button>
        {confirmed && <button type="button" className="button button-secondary" disabled={busy} onClick={reset}>Cancel</button>}
      </div>
      <p className="subtle" id="name-help">{confirmed
        ? <>You remain ready as <strong>{me.name}</strong> until you confirm a change. Names lock at game start.</>
        : <>Pick a unique name your friends recognize. Everyone sees it in play and in the game log.</>}</p>
      {duplicate && <p className="name-warning" role="alert">That name is taken or reserved. Choose a different name.</p>}
      {name.trim() && !validName(name) && <p className="name-warning" role="alert">Use up to 32 characters.</p>}
      {!!choices.length && <div className="name-options">
        {choices.map(choice => <button key={choice} type="button" className="button button-secondary button-small"
          aria-pressed={choice === name} disabled={busy} onClick={() => setDraft(choice)}>
          {choice === me.suggestion && "Host pick · "}{choice}
        </button>)}
      </div>}
    </form>
    {!confirmed && <ClaimSeat {...props} />}
  </section>;
}

function ReservedSeat({ seat, candidates, busy, onAction }: Omit<TableProps, "view"> & {
  seat: Reservation; candidates: WaitingPlayer[];
}) {
  const [target, setTarget] = useState<number>();
  const selected = candidates.find(player => player.member === target);
  const reservation = seat.id;
  return <div className="seat-management">
    <div className="seat-ready">
      <strong>{seat.name}</strong>
      <button className="button button-secondary" data-testid="release-seat" disabled={busy}
        onClick={() => onAction({ type: "release", reservation })}>Release seat</button>
    </div>
    {candidates.filter(person => person.requested === reservation).map(({ member, name }) =>
      <div key={member} className="entry-request">
        <p><strong>{name}</strong> requests this seat</p>
        <div className="button-row">
          <button className="button button-primary" data-testid="approve-claim" disabled={busy}
            onClick={() => onAction({ type: "approve", reservation, member })}>Approve</button>
          <button className="button button-secondary" data-testid="deny-claim" disabled={busy}
            onClick={() => onAction({ type: "deny", reservation, member })}>Decline</button>
        </div>
      </div>)}
    {!!candidates.length && <div className="seat-fields">
      <label>Assign {seat.name} to
        <select data-testid="assign-player" disabled={busy} value={selected?.member ?? ""} onChange={e => setTarget(Number(e.target.value))}>
          <option value="" disabled>Choose a player</option>
          {candidates.map(player => <option key={player.member} value={player.member}>{player.name}</option>)}
        </select>
      </label>
      <button className="button button-secondary" data-testid="assign-seat" disabled={busy || !selected}
        onClick={() => onAction({ type: "assign", reservation, member: selected?.member })}>Assign seat</button>
    </div>}
  </div>;
}

export function HostSeats({ view, busy, onAction }: TableProps) {
  const [expected, setExpected] = useState("");
  const [target, setTarget] = useState<number>();
  const [suggestion, setSuggestion] = useState("");
  const reservations = view.reservations ?? [];
  const waiters = view.waiters ?? [];
  const seated = view.players.flatMap((player, i) => player.member == null ? [] : [{ ...player, member: player.member, self: i === view.me }]);
  const candidates = [...seated.filter(player => !player.confirmed), ...waiters];
  const others = [...seated.filter(player => !player.self), ...waiters.map(person => ({ ...person, waiting: true }))];
  const selected = others.find(player => player.member === target);
  const full = view.players.length + reservations.length >= view.size;
  return <section className="panel host-seats">
    <div className="panel-heading"><UserPlus size={19} aria-hidden="true" /><h2>Manage seats</h2></div>
    {!full && <form className="seat-fields" onSubmit={async event => {
      event.preventDefault();
      if (validName(expected) && await onAction({ type: "reserve", name: expected.trim() })) setExpected("");
    }}>
      <label>Expected player<input data-testid="reserve-name" placeholder="Enter a name" autoComplete="off"
        value={expected} disabled={busy} onChange={e => setExpected(e.target.value)} /></label>
      <button className="button button-secondary" data-testid="reserve-seat" type="submit"
        disabled={busy || !validName(expected)}>Reserve seat</button>
    </form>}
    {!!reservations.length && <p className="subtle">Assign each reservation to a player or release it before starting.</p>}
    {reservations.map(seat => <ReservedSeat key={seat.id} seat={seat} candidates={candidates} busy={busy} onAction={onAction} />)}
    {!!others.length && <div className="seat-management">
      <label>Connected player
        <select data-testid="suggest-target" value={selected?.member ?? ""} disabled={busy} onChange={e => {
          setTarget(Number(e.target.value)); setSuggestion("");
        }}>
          <option value="" disabled>Choose a player</option>
          {others.map(player => <option key={player.member} value={player.member}>{player.name}
            {"self" in player ? player.confirmed ? " · Ready" : "" : " · Waiting"}</option>)}
        </select>
      </label>
      {selected && "self" in selected && <form className="seat-fields" onSubmit={async event => {
        event.preventDefault();
        if (validName(suggestion) && await onAction({ type: "suggest", member: selected.member, name: suggestion.trim() })) setSuggestion("");
      }}>
        <label>Suggested name<input data-testid="suggest-name" value={suggestion} autoComplete="off" disabled={busy}
          placeholder={selected.suggestion ?? "Enter a name"} onChange={e => setSuggestion(e.target.value)} /></label>
        <button className="button button-secondary" data-testid="suggest-player" type="submit"
          disabled={busy || !validName(suggestion)}>Suggest name</button>
      </form>}
      {selected && <p className="subtle">Each player confirms their own name. A suggestion won’t replace a confirmed name.</p>}
      {selected && !("confirmed" in selected && selected.confirmed) && <button className="button button-risk" data-testid="remove-player" disabled={busy}
        onClick={() => onAction({ type: "remove", member: selected.member })}>Remove {selected.name}</button>}
    </div>}
    {full && !others.length && !reservations.length && <p className="subtle">Every seat is taken.</p>}
  </section>;
}
