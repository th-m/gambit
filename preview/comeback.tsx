import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CircleAlert, Smartphone, X } from "lucide-react";
import { command, CommandError, returnRequest, type GameAction, type View } from "./game";

const message = (error: unknown) => error instanceof Error ? error.message : "Could not ask for your seat. Please try again.";

// The server keeps the request. This only says whether a reloaded page should look for it.
const key = (code: string) => "gambit-returning:" + code;
function remember(code: string, asking: boolean) {
  try {
    if (asking) localStorage.setItem(key(code), "1");
    else localStorage.removeItem(key(code));
  } catch { /* The request still works until the page closes. */ }
}
function remembered(code: string) {
  try { return localStorage.getItem(key(code)) !== null; } catch { return false; }
}

type ReturnProps = {
  code: string;
  token?: string;
  identity: () => Promise<string>;
  onWaiting: (waiting: boolean) => void;
  onReturned: (view: View) => void;
};

/** On the new phone: ask for a seat by name and show the number to read out. */
export function ReturnByName({ code, token, identity, onWaiting, onReturned }: ReturnProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(() => !!token && remembered(code));
  const [number, setNumber] = useState<string>();
  const [error, setError] = useState("");
  const latest = useRef({ token, onWaiting, onReturned });
  latest.current = { token, onWaiting, onReturned };

  function settle(waiting: boolean, problem = "") {
    remember(code, waiting);
    setAsking(waiting);
    if (!waiting) setNumber(undefined);
    setError(problem);
  }

  useEffect(() => { latest.current.onWaiting(asking); }, [asking]);
  useEffect(() => {
    if (!asking) return;
    const stop = new AbortController();
    let timer: number | undefined;
    const check = async () => {
      const token = latest.current.token;
      try {
        if (token && document.visibilityState === "visible") {
          const next = await returnRequest(token, { type: "returnStatus", code }, stop.signal);
          if (stop.signal.aborted) return;
          if (next.status === "approved") {
            const view = await command(token, { type: "join", code }, stop.signal);
            if (stop.signal.aborted) return;
            remember(code, false);
            return latest.current.onReturned(view);
          }
          if (next.status === "none") return settle(false, "That request was refused or ran out. Ask again if it’s your seat.");
          setNumber(next.number);
          setError("");
        }
      } catch (error) {
        if (stop.signal.aborted) return;
        if (error instanceof CommandError && ![429, 503].includes(error.status)) return settle(false, message(error));
        setError(message(error));
      }
      timer = window.setTimeout(() => void check(), 2000);
    };
    void check();
    return () => { stop.abort(); clearTimeout(timer); };
  }, [asking, code]);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await returnRequest(await identity(), { type: "requestReturn", code, name: name.trim() });
      setNumber(next.number);
      settle(true);
    } catch (error) { setError(message(error)); }
    setBusy(false);
  }

  return <div className="return-seat comeback">
    {asking ? <>
      <p>Read this number to your host:</p>
      <output className="return-number" data-testid="return-number">{number ?? "····"}</output>
      <p className="subtle">Your seat moves here once your host, or your old phone, enters it. Keep this page open.</p>
      <button type="button" className="button button-ghost" onClick={() => settle(false)}>Cancel</button>
    </> : open ? <form className="form-stack" onSubmit={event => void ask(event)}>
      <label>Your name in this game
        <input data-testid="return-name" value={name} maxLength={32} required autoComplete="off" autoFocus onChange={event => setName(event.target.value)} />
      </label>
      <button type="submit" className="button button-secondary" data-testid="ask-return" disabled={busy || !name.trim()}>{busy ? "Asking…" : "Ask for my seat"}</button>
    </form> : <button type="button" className="button button-ghost" data-testid="return-by-name" onClick={() => setOpen(true)}>
      <Smartphone size={18} aria-hidden="true" />Switched phones? Return to my seat
    </button>}
    {error && <p className="message error" role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
  </div>;
}

type NoticeProps = { view: View; busy: boolean; onAction: (action: GameAction) => Promise<boolean> };

/** At the table: answer a request, and tell everyone when a seat changes phones. */
export function ReturnNotices({ view, busy, onAction }: NoticeProps) {
  const now = Date.now();
  // The shared table fills the screen. Start small so a request never hides a move.
  const overlay = view.tableVersion === 2 && view.phase !== "lobby";
  const nameOf = (member: number) => view.players.find(player => player.member === member)?.name ?? "A player";
  const seen = "gambit-moved:" + view.code;
  const [dismissed, setDismissed] = useState(() => {
    try { return Number(sessionStorage.getItem(seen)); } catch { return 0; }
  });
  const moved = view.moved && view.moved.at > dismissed && now - view.moved.at < 5 * 60_000 && view.moved.member !== view.meMember
    ? view.moved : undefined;
  return <>
    {view.returns?.filter(request => request.closesAt > now).map(request => <ReturnRequest key={request.member}
      name={nameOf(request.member)} mine={request.member === view.meMember} request={request} overlay={overlay} busy={busy} onAction={onAction} />)}
    {moved && <div className="message private-cue" role="status" data-testid="seat-moved">
      <span><strong>{nameOf(moved.member)}</strong> is now playing from another phone. If that’s a surprise to them, stop and check.</span>
      <button type="button" className="button button-ghost" aria-label="Dismiss" onClick={() => {
        setDismissed(moved.at);
        try { sessionStorage.setItem(seen, String(moved.at)); } catch { /* Dismissed until reload. */ }
      }}><X size={22} aria-hidden="true" /></button>
    </div>}
  </>;
}

function ReturnRequest({ name, mine, overlay, request, busy, onAction }: Omit<NoticeProps, "view"> & {
  name: string; mine: boolean; overlay: boolean; request: NonNullable<View["returns"]>[number];
}) {
  const [number, setNumber] = useState("");
  const [open, setOpen] = useState(false);
  const [early, setEarly] = useState(() => Date.now() < request.opensAt);
  useEffect(() => {
    const wait = request.opensAt - Date.now();
    setEarly(wait > 0);
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setEarly(false), wait + 300);
    return () => clearTimeout(timer);
  }, [request.opensAt]);
  if (overlay && !open) return <div className="message return-bar" role="status" data-testid="return-request">
    <span>{mine ? "Someone wants to move your seat to another phone." : `${name} wants to return from another phone.`}</span>
    <button type="button" className="button button-primary" data-testid="answer-return" onClick={() => setOpen(true)}>Answer</button>
  </div>;
  return <form className="panel return-request" data-testid="return-request" onSubmit={event => {
    event.preventDefault();
    if (!early) void onAction({ type: "approveReturn", member: request.member, number });
  }}>
    <p role="status">{mine
      ? <><strong>Someone wants to move your seat to another phone.</strong> If that’s you, enter the number it shows.</>
      : <><strong>{name} wants to return from another phone.</strong> Ask {name} face to face for the number on it.</>}</p>
    <div className="return-answer">
      <label>Number
        <input data-testid="return-answer" value={number} inputMode="numeric" autoComplete="off" pattern="\d{4}" maxLength={4} required
          onChange={event => setNumber(event.target.value.replace(/\D/g, ""))} />
      </label>
      <button type="submit" className="button button-primary" data-testid="approve-return" disabled={busy || early || number.length !== 4}>{mine ? "Move my seat" : "Let them back in"}</button>
      <button type="button" className="button button-secondary" data-testid="refuse-return" disabled={busy}
        onClick={() => void onAction({ type: "refuseReturn", member: request.member })}>{mine ? "That’s not me" : "Refuse"}</button>
    </div>
    {overlay && <button type="button" className="button button-ghost" onClick={() => setOpen(false)}>Answer later</button>}
    {early && <p className="subtle">{name}’s other phone has a few seconds to refuse first.</p>}
  </form>;
}
