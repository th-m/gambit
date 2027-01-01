import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, ArrowRight, CircleAlert, DoorOpen, KeyRound, MessageSquareText, Shield, Swords, Users, X } from "lucide-react";
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams, useLocation } from "react-router";
import type { Session } from "@supabase/supabase-js";
import { activeRoom, command, CommandError, inspectCatalog, isDecision, keepUnsent, leaveRoom, localGame, localIdentity, readUnsent, sessionKey, stillOpen, supabase, type Unsent } from "./game";
import type { GameAction, InspectCatalog, Membership, View } from "./game";
import { forgetSeat, heldSeat, resumeGuest, SeatLostError, signOut, type HeldSeat } from "./held-seat";
import { Table } from "./table";
import { ReturnByName, ReturnNotices } from "./comeback";
import "./styles.css";

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "The action could not be completed.";

function Mark({ size = 20 }: { size?: number }) {
  return <span className="mark" aria-hidden="true"><Swords size={size} strokeWidth={1.6} /></span>;
}

function Header({ session }: { session?: Session | null }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [leaving, setLeaving] = useState(false);
  async function leave() {
    if (!session || leaving) return;
    setLeaving(true);
    try {
      await signOut(session, /^\/game\/([A-Z2-9]+)$/i.exec(pathname)?.[1].toUpperCase());
      navigate("/", { replace: true });
    } catch { /* Still signed in, so the button stays available. */ }
    setLeaving(false);
  }
  return <header className="site-header">
    <div className="site-width header-inner">
      <Link to="/" className="brand" aria-label="Gambit home"><Mark /><span>Gambit</span></Link>
      {session && <button className="button button-ghost sign-out" type="button" disabled={leaving} onClick={() => void leave()}>
        <DoorOpen size={17} aria-hidden="true" />Sign out
      </button>}
    </div>
  </header>;
}

function Landing({ children }: { children: ReactNode }) {
  return <main className="site-width welcome">
    <div className="welcome-intro">
      <div aria-hidden="true" className="seal">
        <div className="seal-ring"><Mark size={54} /></div>
      </div>
      <div>
        <p className="eyebrow">A game of hidden allegiances</p>
        <h1>Trust is a <em>gambit.</em></h1>
        <p className="welcome-copy">Choose your allies carefully. Three missions can save the realm, but one betrayal can turn the table.</p>
        <div className="welcome-details"><span><Users size={16} aria-hidden="true" />5–20 seats</span><span><Shield size={16} aria-hidden="true" />Hidden roles</span></div>
      </div>
    </div>
    <div className="welcome-controls">{children}</div>
  </main>;
}

function Alert({ message }: { message: string }) {
  return <p className="message error" role="alert"><CircleAlert size={18} aria-hidden="true" />{message}</p>;
}

function cleanCode(input: string) {
  return input.replace(/[\s-]/g, "").toUpperCase();
}

function validCode(code: string) {
  return /^(?:[A-Z2-9]{6}|[A-Z2-9]{8})$/.test(code);
}

function CodeField({ code, setCode }: { code: string; setCode: (value: string) => void }) {
  return <label>Room code
    <input data-testid="invitation-code" value={code} maxLength={16} autoComplete="off" autoCapitalize="characters"
      autoCorrect="off" spellCheck={false} placeholder="Enter your host’s code" className="code-input"
      onChange={(event) => setCode(cleanCode(event.target.value))} />
  </label>;
}

// Supabase exchanges successful PKCE callbacks during initialization. By
// the time the signed-out form renders, a remaining code means it failed.
function unfinishedSignIn() {
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  return ["error", "error_description", "error_code", "code"].some(
    key => url.searchParams.has(key) || hash.has(key),
  );
}

function ReturnSeat({ seat, onLost, onDecline }: { seat: HeldSeat; onLost: (message: string) => void; onDecline?: () => void }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function resume(token: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await resumeGuest(token);
      navigate("/game/" + seat.code, { replace: true });
    } catch (error) {
      if (error instanceof SeatLostError) return onLost(error.message);
      setError(errorMessage(error));
      setBusy(false);
    }
  }
  return <div className="return-seat">
    <p>You signed out of your seat in <strong>{seat.code}</strong>.{!seat.guest && " Sign in the same way as before to return to it."}</p>
    {seat.guest
      ? <button type="button" className="button button-primary" data-testid="return-to-seat" disabled={busy} onClick={() => void resume(seat.guest!)}>
        {busy ? "Returning…" : "Return to your seat"}
      </button>
      : onDecline && <Link className="button button-primary" data-testid="sign-in-to-return" to="/">Sign in</Link>}
    {onDecline && <button type="button" className="button button-ghost" disabled={busy} onClick={onDecline}>Join as someone else</button>}
    {error && <Alert message={error} />}
  </div>;
}

function SignIn() {
  const navigate = useNavigate();
  const [held, setHeld] = useState(heldSeat);
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState<"google" | "email" | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(() => unfinishedSignIn()
    ? "Sign-in didn’t finish. Try again or join with a room code."
    : "");

  useEffect(() => {
    if (unfinishedSignIn()) history.replaceState(history.state, "", location.pathname);
    // Back from Google's account chooser may restore the page from cache.
    const restore = () => setPending(null);
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  function continueToRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validCode(code)) return setError("Check the room code with your host. It should have six or eight characters.");
    navigate("/game/" + code);
  }

  async function signInWithGoogle() {
    if (!supabase || pending) return;
    setPending("google");
    setError("");
    setNotice("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: location.origin + "/" },
      });
      if (error) throw error;
    } catch {
      setError("Could not open Google sign-in. Please try again.");
      setPending(null);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || pending) return;
    setPending("email");
    setError("");
    setNotice("");
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(), options: { emailRedirectTo: location.origin + "/" },
      });
      if (error) throw error;
      setNotice("Check your email and open the sign-in link in this browser.");
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(null);
    }
  }

  return <Landing>
    <section className="panel entry-panel">
      <div className="panel-heading"><Users size={20} aria-hidden="true" /><h2>Join a game</h2></div>
      {held && <ReturnSeat seat={held} onLost={(message) => { setHeld(undefined); setError(message); }} />}
      <form className="form-stack" onSubmit={continueToRoom}>
        <CodeField code={code} setCode={setCode} />
        <button className="button button-primary" data-testid="continue-room" type="submit">Continue<ArrowRight size={18} aria-hidden="true" /></button>
        <p className="subtle">Guests only need a code and a nickname.</p>
      </form>
      <div className="divider"><span>Or sign in to host</span></div>
      {supabase ? <>
        <button type="button" data-testid="google-sign-in" className="google-sign-in"
          disabled={!!pending} aria-busy={pending === "google"} onClick={() => void signInWithGoogle()}>
          <img src="/google-sign-in.svg" width="180" height="40" alt="Sign in with Google" />
        </button>
        {import.meta.env.GAMBIT_CONSENT_URL && <a className="button button-secondary" href="/sms-preview">
          <MessageSquareText size={18} aria-hidden="true" />{import.meta.env.GAMBIT_SMS_SIGN_IN ? "Sign in by text" : "Try SMS sign-in"}
        </a>}
        {import.meta.env.GAMBIT_EMAIL_SIGN_IN && <details className="email-sign-in">
          <summary>Use email instead</summary>
          <form className="form-stack" onSubmit={(event) => void send(event)}>
            <label>Email address<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <button className="button button-secondary" type="submit" disabled={!!pending}>
              <KeyRound size={18} aria-hidden="true" />{pending === "email" ? "Sending link…" : "Email me a sign-in link"}
            </button>
          </form>
        </details>}
      </> : <Alert message="Sign-in is unavailable because the game has no authentication configuration." />}
      {!import.meta.env.GAMBIT_CONSENT_URL && <a className="sms-preview-link subtle" href="/sms">
        {import.meta.env.GAMBIT_PRODUCTION_ORIGIN ? "SMS consent and terms" : "Preview SMS sign-in"}
      </a>}
      {notice && <p className="message" role="status">{notice}</p>}
      {error && <Alert message={error} />}
    </section>
  </Landing>;
}

type EntryProps = {
  token?: string;
  invitation?: string;
  guest?: boolean;
  rejoin?: string;
  onGuestStart?: () => void;
  onJoined?: (view: View) => void;
};

function EntryForm({ token, invitation, guest, onGuestStart, onJoined, rejoin }: EntryProps) {
  const navigate = useNavigate();
  const [code, setCode] = useState(invitation ?? "");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [returning, setReturning] = useState(false);
  const [refused, setRefused] = useState("");

  // Only a guest without a session needs a new identity.
  async function identity() {
    if (token) return token;
    if (!invitation || !supabase) throw new Error("Could not start a guest session. Please try again.");
    onGuestStart?.();
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
    if (!data.session) throw new Error("Could not start a guest session. Please try again.");
    return data.session.access_token;
  }

  async function enter(type: "create" | "join" | "rejoin") {
    if (busy) return;
    if (type === "join" && !validCode(code)) return setError("Check the room code with your host. It should have six or eight characters.");
    setBusy(type);
    setError("");
    try {
      const view = await command(await identity(), { type, code: type === "rejoin" ? rejoin : type === "join" ? code : undefined });
      if (view.code === invitation && onJoined) onJoined(view);
      else navigate("/game/" + view.code);
    } catch (error) {
      setError(errorMessage(error));
      if (type === "join" && !invitation && error instanceof CommandError) setRefused(code);
      // A second tab may have joined before this one finished.
      if (token && error instanceof CommandError && (error.status === 409 || /current room/i.test(error.message))) {
        const active = await activeRoom(token).catch(() => null);
        if (active?.code) navigate("/game/" + active.code, { replace: true });
      }
      setBusy("");
    }
  }
  return <section className="panel entry-panel">
    <div className="panel-heading"><Users size={20} aria-hidden="true" /><h2>{invitation ? "Join room " + invitation : "Take a seat"}</h2></div>
    {rejoin && <div className="return-seat">
      <p>Your seat is reserved in <strong>{rejoin}</strong>. Starting or joining another room gives up this seat.</p>
      <button type="button" data-testid="rejoin-game" className="button button-primary" disabled={!!busy} onClick={() => void enter("rejoin")}>
        {busy === "rejoin" ? "Returning…" : "Rejoin game"}
      </button>
    </div>}
    {!guest && !localGame && <p className="subtle lobby-notice">Until you confirm a name, everyone in the lobby can see your full sign-in email or phone number unless the host assigns you a name. <a href="/privacy" target="_blank" rel="noopener">Privacy</a></p>}
    {!returning && (!invitation || invitation !== rejoin) && <form className="form-stack" onSubmit={(event) => { event.preventDefault(); void enter("join"); }}>
      {!invitation && <CodeField code={code} setCode={setCode} />}
      <button className="button button-primary" type="submit" data-testid="join-room" disabled={!!busy}>{busy === "join" ? "Joining room…" : "Join room"}<ArrowRight size={18} aria-hidden="true" /></button>
      {guest && <p className="subtle">{invitation ? "No email needed. This browser keeps your seat." : "To host, sign out of your guest seat and choose a host sign-in method."}</p>}
      {!invitation && !guest && <>
        <div className="divider"><span>Hosting instead?</span></div>
        <button className="button button-secondary" type="button" data-testid="create-room" disabled={!!busy} onClick={() => void enter("create")}>{busy === "create" ? "Creating room…" : "Create room"}</button>
      </>}
    </form>}
    {error && <Alert message={error} />}
    {refused && refused === code && <p className="subtle">Had a seat in {refused} on another phone? <Link to={"/game/" + refused}>Return to it</Link></p>}
    {invitation && invitation !== rejoin && !busy && <ReturnByName code={invitation} token={token} identity={identity}
      onWaiting={setReturning} onReturned={view => onJoined ? onJoined(view) : navigate("/game/" + view.code)} />}
  </section>;
}

function Home({ token, guest }: { token: string; guest: boolean }) {
  const { state } = useLocation();
  const [membership, setMembership] = useState<Membership>();
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailure("");
    activeRoom(token, controller.signal)
      .then(result => { if (!controller.signal.aborted) setMembership(result); })
      .catch(error => { if (!controller.signal.aborted) setFailure(errorMessage(error)); });
    return () => controller.abort();
  }, [token, attempt]);
  if (membership?.code) return <Navigate to={"/game/" + membership.code} replace />;
  if (!membership && !failure) return <Loading />;
  return <Landing>
    {membership?.expired || state?.expired
      ? <p className="message" role="status">This lobby expired after two hours of inactivity. Choose another room.</p>
      : state?.removed && <p className="message" role="status">Your seat is no longer available. If it moved to another phone without you, tell your host.</p>}
    {failure ? <section className="panel entry-panel">
      <Alert message={failure} />
      <button className="button button-secondary" onClick={() => setAttempt(n => n+1)}>Check room again</button>
    </section> : <EntryForm token={token} guest={guest} rejoin={membership?.rejoin} />}
  </Landing>;
}

// Unlock the fallback sound only after a table interaction. Mobile browsers
// can still decline audio, so the accessible visual cue always accompanies it.
function useGameSignal(code: string, beep: string | undefined) {
  const [cue, setCue] = useState(false);
  const audio = useRef<AudioContext | undefined>(undefined);
  const seen = useRef<string | undefined>(undefined);
  useEffect(() => {
    function unlock() {
      if (typeof AudioContext === "undefined") return;
      try {
        const context = audio.current ??= new AudioContext();
        if (context.state === "suspended") void context.resume().catch(() => {});
      } catch { /* The screen notice works without an audio device. */ }
    }
    document.addEventListener("pointerup", unlock);
    document.addEventListener("keydown", unlock);
    return () => {
      document.removeEventListener("pointerup", unlock);
      document.removeEventListener("keydown", unlock);
      void audio.current?.close().catch(() => {});
      audio.current = undefined;
    };
  }, []);
  useEffect(() => {
    if (!beep) return;
    const key = "gambit-cue:" + code;
    if (seen.current === key + "/" + beep) return;
    seen.current = key + "/" + beep;
    try {
      if (sessionStorage.getItem(key) === beep) return;
      sessionStorage.setItem(key, beep);
    } catch { /* Some private tabs disable storage. */ }
    setCue(true);
    try {
      if (navigator.vibrate?.([110, 60, 110])) return;
    } catch { /* Fall back to sound if vibration is unavailable. */ }
    try {
      const context = audio.current;
      if (!context || context.state !== "running") return;
      for (const delay of [0, .18]) {
        const tone = context.createOscillator();
        const gain = context.createGain();
        const start = context.currentTime + delay;
        tone.frequency.value = 940;
        gain.gain.setValueAtTime(0,start);
        gain.gain.linearRampToValueAtTime(.05,start+.015);
        gain.gain.linearRampToValueAtTime(0,start+.11);
        tone.connect(gain).connect(context.destination);
        tone.start(start);
        tone.stop(start+.12);
      }
    } catch { /* Device policies can block both vibration and audio. */ }
  }, [code, beep]);
  return [cue, setCue] as const;
}

/** Adding ?score=log to a game's address writes what the music would do to the console. Nothing plays. */
function useScoreLog(view?: View) {
  const [match, setMatch] = useState<{ update(view: View): void }>();
  useEffect(() => {
    if (new URLSearchParams(location.search).get("score") !== "log") return;
    let gone = false;
    let close: (() => void) | undefined;
    void Promise.all([import("./score"), import("../sdk/log-player")]).then(([score, { logPlayer }]) => {
      if (gone) return;
      const next = score.followMatch(logPlayer(score.midnightWatch, line => console.info("[score] " + line)));
      close = next.close;
      setMatch(next);
    }).catch(() => { /* The table never depends on its music. */ });
    return () => { gone = true; close?.(); };
  }, []);
  useEffect(() => { if (view) match?.update(view); }, [match, view]);
}

const late = "Time ran out before your answer arrived. The table used the default choice.";

type RoomProps = { token: string; code: string; session?: Session | null };
function Room({ token, code, session }: RoomProps) {
  const navigate = useNavigate();
  const [view, setView] = useState<View>();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const sending = useRef<{ unsent: Unsent; timeouts: number; stop: AbortController } | undefined>(undefined);
  const [waiting, setWaiting] = useState(false);
  const [problem, setProblem] = useState("");
  const [connection, setConnection] = useState("");
  const [offer, setOffer] = useState<Membership>();
  const [voteRevision, setVoteRevision] = useState<number>();
  const [cue, setCue] = useGameSignal(code, view?.beep);
  useScoreLog(view);
  const tokenRef = useRef(token);
  const phaseRef = useRef<View | undefined>(undefined);
  tokenRef.current = token;
  phaseRef.current = view;

  const inspect = useCallback<InspectCatalog>((config, size, signal) =>
    inspectCatalog(tokenRef.current, code, config, size, signal), [code]);
  const publish = useCallback((next: View) => {
    setOffer(undefined);
    setView((previous) => previous && previous.revision > next.revision ? previous : next);
  }, []);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const incoming = await command(tokenRef.current, { type: "view", code }, signal);
      if (signal?.aborted) return;
      publish(incoming);
      setConnection("");
      return true;
    } catch (error) {
      if (signal?.aborted) return;
      if (error instanceof CommandError && [400, 403, 404, 410].includes(error.status)) {
        const expired = error.status === 410 || /expired/i.test(error.message);
        if (phaseRef.current || expired) {
          navigate("/", { replace: true, state: { expired, removed: !expired } });
          return;
        }
        // A different invitation must never displace a seat in another room.
        try {
          const active = await activeRoom(tokenRef.current, signal);
          if (!signal?.aborted) setOffer(active);
        } catch (e) {
          if (!signal?.aborted) setConnection(errorMessage(e));
        }
      } else setConnection(errorMessage(error));
    }
  }, [code, publish, navigate]);

  useEffect(() => {
    const controller = new AbortController();
    if (offer) return;
    let connected = false;
    let inFlight = false;
    let shouldRefresh = false;
    let last = 0;
    const load = async () => {
      if (controller.signal.aborted) return;
      if (inFlight) {
        shouldRefresh = true;
        return;
      }
      inFlight = true;
      let loaded: boolean | undefined;
      try { loaded = await refresh(controller.signal); }
      finally {
        inFlight = false;
        // A refused read must not leave the table stale until the next slow poll.
        last = loaded ? Date.now() : 0;
        if (shouldRefresh) {
          shouldRefresh = false;
          void load();
        }
      }
    };
    void load();
    window.addEventListener("focus", load);
    const poll = window.setInterval(() => {
      const d = phaseRef.current?.decision;
      const watching = d?.poll && Date.now() >= d.poll.at - 32_000;
      if (document.visibilityState === "visible" && Date.now() - last >= (connected && !watching ? 12_000 : 1500)) void load();
    }, 2000);
    // Batch revision notifications during ballots. Stagger reads across seats
    // and skip revisions already returned by the player's own command.
    let pending: number | undefined;
    let wanted = -1;
    let missed = false;
    const soon = () => {
      if (pending !== undefined) return;
      pending = window.setTimeout(() => {
        pending = undefined;
        if (!missed && (phaseRef.current?.revision ?? -1) >= wanted) return;
        missed = false;
        void load();
      }, 120 + Math.random() * 650);
    };
    const channel = supabase?.channel(`gambit-preview:${code}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "preview_revisions", filter: `code=eq.${code}` }, event => {
        if (!("revision" in event.new) || typeof event.new.revision !== "number") return void load();
        wanted = Math.max(wanted, event.new.revision);
        soon();
      })
      // SUBSCRIBED only means the channel was joined. Changes start with this later
      // message, on every reconnect too, so read once for anything missed before it.
      .on("system", {}, ({ extension, status }) => {
        if (extension !== "postgres_changes") return;
        connected = status === "ok";
        if (connected) {
          missed = true;
          soon();
        }
      })
      .subscribe((status) => { if (status !== "SUBSCRIBED") connected = false; });
    return () => {
      controller.abort();
      window.removeEventListener("focus", load);
      window.clearInterval(poll);
      window.clearTimeout(pending);
      if (channel) void supabase?.removeChannel(channel);
    };
  }, [code, refresh, offer]);

  useEffect(() => {
    if (!view?.deadline) return;
    // Only the server resolves timeouts. This refresh also works without Realtime.
    const controller = new AbortController();
    const timer = window.setTimeout(() => void refresh(controller.signal), Math.max(0, view.deadline - Date.now()) + 600);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [view?.deadline, refresh]);

  // Send one decision until it lands or its deadline closes. The saved copy lets a
  // reloaded page finish the job under the same command ID, so it counts once.
  async function deliver(unsent: Unsent, from: View) {
    const stop = new AbortController();
    sending.current = { unsent, timeouts: from.timeoutCount ?? 0, stop };
    if (!from.decision || from.decision.kind === "public") keepUnsent(code, unsent);
    const notice = window.setTimeout(() => setWaiting(true), 500);
    try {
      const next = await command(token, unsent.action, stop.signal, unsent.until);
      publish(next);
      setVoteRevision(!from.decision && unsent.action.type === "vote" ? next.revision : undefined);
      return true;
    } catch (error) {
      // The table moved on. The effect below explains it if time ran out.
      if (stop.signal.aborted) return false;
      if (Date.now() >= unsent.until && (!(error instanceof CommandError) || error.status === 503)) {
        setProblem(from.decision ? "Checking whether your move arrived…" : late);
        void refresh();
        return false;
      }
      throw error;
    } finally {
      clearTimeout(notice);
      setWaiting(false);
      keepUnsent(code);
      sending.current = undefined;
    }
  }

  useEffect(() => {
    if (!view) return;
    const current = sending.current;
    if (current) {
      if (!stillOpen(current.unsent, view)) {
        if ((view.timeoutCount ?? 0) > current.timeouts) setProblem(late);
        current.stop.abort();
      }
      return;
    }
    const saved = readUnsent(code);
    if (!saved || submitting.current) return;
    if (Date.now() >= saved.until || !stillOpen(saved, view)) return keepUnsent(code);
    submitting.current = true;
    setBusy(true);
    void deliver(saved, view).catch(error => setProblem(errorMessage(error))).finally(() => {
      submitting.current = false;
      setBusy(false);
    });
  });

  async function act(action: GameAction) {
    if (!view || submitting.current) return false;
    submitting.current = true;
    setBusy(true);
    setProblem("");
    try {
      if (action.type === "leave") {
        await leaveRoom(token, code, view.revision);
        navigate("/", { replace: true });
      } else {
        const full = { ...action, id: crypto.randomUUID(), code, revision: view.revision };
        if (isDecision(action) && view.decision) {
          const { id, prompt, closesAt } = view.decision;
          const until = Math.min(closesAt ?? Infinity, Date.now()+15_000);
          return await deliver({ member:view.meMember, phase:view.phase, round:view.round, until,
            action:{ ...full, decision:id, prompt } },view);
        }
        if (isDecision(action) && view.deadline) {
          return await deliver({ member: view.meMember, phase: view.phase, round: view.round, until: view.deadline, action: full }, view);
        }
        publish(await command(token, full));
        setVoteRevision(undefined);
      }
      return true;
    } catch (error) {
      if (error instanceof CommandError && (error.status === 409 || /stale|revision/i.test(error.message))) {
        await refresh();
        setProblem(view.phase === "lobby" ? "The lobby changed. Check the roster and try again." : "The table moved on. Review the current turn and try again.");
      } else {
        setProblem(errorMessage(error));
      }
      return false;
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (!view) return <main className="site-width room-loading">
    <Link className="back-link" to="/"><ArrowLeft size={16} aria-hidden="true" />Back to home</Link>
    {offer?.code ? <div className="panel entry-panel">
      <h1>You already have a seat</h1>
      <p>Leave or finish your current game before joining another room.</p>
      <Link className="button button-primary" to={"/game/" + offer.code}>Return to {offer.code}</Link>
    </div> : offer ? <EntryForm token={token} invitation={code} guest={session?.user.is_anonymous} rejoin={offer.rejoin} onJoined={publish} /> : <div className="panel entry-panel">
      <h1>Room {code}</h1>
      {connection ? <><Alert message={connection} /><button type="button" className="button button-secondary" onClick={() => void refresh()}>Retry</button></>
        : <p className="subtle" role="status">Loading the table…</p>}
    </div>}
  </main>;

  return <main className={"site-width room world-" + (view.theme ?? "court")} data-theme={view.theme ?? "court"}>
    {connection && <Alert message={connection} />}
    {problem && <Alert message={problem} />}
    {waiting && <p className="vote-confirmed" role="status">Sending your answer… Keep this page open.</p>}
    {cue && <div className="message private-cue" role="status">
      <span>{view.variantView
        ? <><strong>Signal received.</strong> Check your roles and clues.</>
        : <><strong>Private signal.</strong> The Tracker’s cue reached you.</>}</span>
      <button type="button" className="button button-ghost" aria-label="Dismiss" onClick={() => setCue(false)}>
        <X size={22} aria-hidden="true" />
      </button>
    </div>}
    {voteRevision === view.revision && <p className="vote-confirmed" role="status">Your ballot was accepted.</p>}
    <ReturnNotices view={view} busy={busy} onAction={act} />
    <Table view={view} busy={busy} onAction={act} inspect={inspect} user={session?.user} />
  </main>;
}

function RoomRoute({ token, loading, session }: { token?: string; loading: boolean; session?: Session | null }) {
  const code = (useParams().code ?? "").toUpperCase();
  if (!validCode(code)) return <Navigate to="/" replace />;
  if (loading) return <Loading />;
  return <RoomGate key={code} code={code} token={token} session={session} />;
}

function RoomGate({ code, token, session }: { code: string; token?: string; session?: Session | null }) {
  // Auth publishes the new session before the join resolves. Keep the form
  // mounted through both operations so failed joins can retry the same identity.
  const [joining, setJoining] = useState(false);
  // Joining here starts a new guest, who can't take over a seat this browser
  // already holds in the room. Offer that seat first.
  const seatHere = () => {
    const seat = heldSeat();
    return seat?.code === code ? seat : undefined;
  };
  const [held, setHeld] = useState(seatHere);
  const [lost, setLost] = useState("");
  // Another tab can sign out while this one stays on the room.
  useEffect(() => { if (!token) setHeld(seatHere()); }, [token, code]);
  if (token && !joining) return <Room key={session?.user.id} token={token} code={code} session={session} />;
  return <Landing>
    {lost && <Alert message={lost} />}
    {held && !token ? <section className="panel entry-panel">
      <div className="panel-heading"><Users size={20} aria-hidden="true" /><h2>Return to room {code}</h2></div>
      <ReturnSeat seat={held} onLost={(message) => { setHeld(undefined); setLost(message); }} onDecline={() => setHeld(undefined)} />
    </section> : <EntryForm token={token} invitation={code} guest onGuestStart={() => setJoining(true)} onJoined={() => setJoining(false)} />}
    {!held && !token && <p className="subtle">Already seated with an account? <Link to="/">Sign in</Link> to return to your seat.</p>}
    <Link to="/" className="back-link change-code"><ArrowLeft size={16} aria-hidden="true" />Use another code</Link>
  </Landing>;
}

function Loading() {
  return <main className="site-width room-loading"><p className="subtle" role="status">Checking your sign-in…</p></main>;
}

function App() {
  const [identity] = useState(() => localGame ? localIdentity() : undefined);
  const [session, setSession] = useState<Session | null>();
  useEffect(() => {
    const store = supabase;
    if (!store) return;
    const { data } = store.auth.onAuthStateChange((_event, session) => {
      // An account finds its room from the server once it is signed in.
      if (session && !session.user.is_anonymous && !heldSeat()?.guest) forgetSeat();
      setSession(session);
    });
    // Setting a guest seat aside in one tab signs out the others too.
    const cleared = (event: StorageEvent) => {
      if (event.key === sessionKey && event.newValue === null) setSession(null);
    };
    window.addEventListener("storage", cleared);
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener("storage", cleared);
    };
  }, []);
  const token = identity ?? session?.access_token;
  const loading = !!supabase && session === undefined;
  const guest = session?.user.is_anonymous === true;
  return <>
    <Header session={session} />
    <Routes>
      <Route path="/" element={loading ? <Loading /> : token
        ? <Home key={identity ?? session?.user.id} token={token} guest={guest} />
        : <SignIn />} />
      <Route path="/game/:code" element={<RoomRoute token={token} loading={loading} session={session} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </>;
}

createRoot(document.getElementById("root")!).render(<BrowserRouter><App /></BrowserRouter>);
