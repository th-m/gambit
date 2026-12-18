import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, ArrowRight, CircleAlert, DoorOpen, KeyRound, MessageSquareText, Shield, Swords, Users } from "lucide-react";
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams } from "react-router";
import type { Session } from "@supabase/supabase-js";
import { command, CommandError, leaveRoom, localGame, localIdentity, supabase } from "./game";
import type { GameAction, View } from "./game";
import { Table } from "./table";
import "./styles.css";

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "The action could not be completed.";

function Mark({ size = 20 }: { size?: number }) {
  return <span className="mark" aria-hidden="true"><Swords size={size} strokeWidth={1.6} /></span>;
}

function Header({ signedIn }: { signedIn: boolean }) {
  return <header className="site-header">
    <div className="site-width header-inner">
      <Link to="/" className="brand" aria-label="Gambit home"><Mark /><span>Gambit</span></Link>
      {signedIn && !localGame && <button className="button button-ghost sign-out" type="button" onClick={() => void supabase?.auth.signOut()}>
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
        <div className="welcome-details"><span><Users size={16} aria-hidden="true" />5–10 seats</span><span><Shield size={16} aria-hidden="true" />Hidden roles</span></div>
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

function SignIn() {
  const navigate = useNavigate();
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
        <details className="email-sign-in">
          <summary>Use email instead</summary>
          <form className="form-stack" onSubmit={(event) => void send(event)}>
            <label>Email address<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <button className="button button-secondary" type="submit" disabled={!!pending}>
              <KeyRound size={18} aria-hidden="true" />{pending === "email" ? "Sending link…" : "Email me a sign-in link"}
            </button>
          </form>
        </details>
      </> : <Alert message="Sign-in is unavailable because the game has no authentication configuration." />}
      {!import.meta.env.GAMBIT_CONSENT_URL && <a className="sms-preview-link subtle" href="/sms">Preview SMS sign-in</a>}
      {notice && <p className="message" role="status">{notice}</p>}
      {error && <Alert message={error} />}
    </section>
  </Landing>;
}

type EntryProps = {
  token?: string;
  invitation?: string;
  guest?: boolean;
  onGuestStart?: () => void;
  onJoined?: (view: View) => void;
};

function EntryForm({ token, invitation, guest, onGuestStart, onJoined }: EntryProps) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [code, setCode] = useState(invitation ?? "");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function enter(type: "create" | "join") {
    if (busy) return;
    const displayName = name.trim();
    if (!displayName) return setError("Enter a player name.");
    if (type === "join" && !validCode(code)) return setError("Check the room code with your host. It should have six or eight characters.");
    setBusy(type);
    setError("");
    try {
      let accessToken = token;
      if (!accessToken && type === "join" && invitation && supabase) {
        onGuestStart?.();
        const { data, error } = await supabase.auth.signInAnonymously();
        if (error) throw error;
        accessToken = data.session?.access_token;
      }
      if (!accessToken) throw new Error("Could not start a guest session. Please try again.");
      const view = await command(accessToken, { type, name: displayName, ...(type === "join" && { code }) });
      if (view.code === invitation && onJoined) onJoined(view);
      else navigate("/game/" + view.code);
    } catch (error) {
      setError(errorMessage(error));
      setBusy("");
    }
  }
  return <section className="panel entry-panel">
    <div className="panel-heading"><Users size={20} aria-hidden="true" /><h2>{invitation ? "Join room " + invitation : "Take a seat"}</h2></div>
    <form className="form-stack" onSubmit={(event) => { event.preventDefault(); void enter("join"); }}>
      {!invitation && <CodeField code={code} setCode={setCode} />}
      <label>{guest ? "Nickname" : "Player name"}<input data-testid="player-name" maxLength={32} autoComplete="nickname" required value={name} placeholder={guest ? "Choose a nickname" : "Enter your name"} onChange={(event) => setName(event.target.value)} /></label>
      <button className="button button-primary" type="submit" data-testid="join-room" disabled={!!busy}>{busy === "join" ? "Joining room…" : "Join room"}<ArrowRight size={18} aria-hidden="true" /></button>
      {guest && <p className="subtle">{invitation ? "No email needed. Keep this browser signed in to return to your seat." : "To host, sign out of your guest seat and choose a host sign-in method."}</p>}
      {!invitation && !guest && <>
        <div className="divider"><span>Hosting instead?</span></div>
        <button className="button button-secondary" type="button" data-testid="create-room" disabled={!!busy} onClick={() => void enter("create")}>{busy === "create" ? "Creating room…" : "Create room"}</button>
      </>}
    </form>
    {error && <Alert message={error} />}
  </section>;
}

function Room({ token, code }: { token: string; code: string }) {
  const navigate = useNavigate();
  const [view, setView] = useState<View>();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [problem, setProblem] = useState("");
  const [connection, setConnection] = useState("");
  const [offeredSeat, setOfferedSeat] = useState(false);
  const [voteRevision, setVoteRevision] = useState<number>();
  const [cue, setCue] = useState(false);
  const tokenRef = useRef(token);
  const phaseRef = useRef<View | undefined>(undefined);
  tokenRef.current = token;
  phaseRef.current = view;

  const publish = useCallback((next: View) => {
    setOfferedSeat(false);
    setView((previous) => previous && previous.revision > next.revision ? previous : next);
  }, []);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const incoming = await command(tokenRef.current, { type: "view", code }, signal);
      if (signal?.aborted) return;
      publish(incoming);
      setConnection("");
    } catch (error) {
      if (signal?.aborted) return;
      if (!phaseRef.current && error instanceof CommandError && [400, 403, 404].includes(error.status)) setOfferedSeat(true);
      else setConnection(errorMessage(error));
    }
  }, [code, publish]);

  useEffect(() => {
    const controller = new AbortController();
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
      try { await refresh(controller.signal); }
      finally {
        inFlight = false;
        last = Date.now();
        if (shouldRefresh) {
          shouldRefresh = false;
          void load();
        }
      }
    };
    void load();
    window.addEventListener("focus", load);
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - last >= (connected ? 12_000 : 1900)) void load();
    }, 2000);
    const channel = supabase?.channel(`gambit-preview:${code}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "preview_revisions", filter: `code=eq.${code}` }, () => void load())
      .subscribe((status) => { connected = status === "SUBSCRIBED"; });
    return () => {
      controller.abort();
      window.removeEventListener("focus", load);
      window.clearInterval(poll);
      if (channel) void supabase?.removeChannel(channel);
    };
  }, [code, refresh]);

  useEffect(() => {
    const beep = view?.beep;
    if (!beep || sessionStorage.getItem(`gambit-cue:${code}`) === beep) return;
    sessionStorage.setItem(`gambit-cue:${code}`, beep);
    navigator.vibrate?.([110, 60, 110]);
    setCue(true);
  }, [code, view?.beep]);

  async function act(action: GameAction) {
    if (!view || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setProblem("");
    try {
      if (action.type === "leave") {
        await leaveRoom(token, code, view.revision);
        navigate("/");
      } else {
        const next = await command(token, { ...action, code, revision: view.revision });
        publish(next);
        setVoteRevision(action.type === "vote" ? next.revision : undefined);
      }
    } catch (error) {
      if (error instanceof CommandError && (error.status === 409 || /stale|revision/i.test(error.message))) {
        await refresh();
        setProblem("The table moved on. Review the current turn and try again.");
      } else {
        setProblem(errorMessage(error));
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (!view) return <main className="site-width room-loading">
    <Link className="back-link" to="/"><ArrowLeft size={16} aria-hidden="true" />Back to home</Link>
    {offeredSeat ? <EntryForm token={token} invitation={code} onJoined={publish} /> : <div className="panel entry-panel">
      <h1>Room {code}</h1>
      {connection ? <><Alert message={connection} /><button type="button" className="button button-secondary" onClick={() => void refresh()}>Retry</button></>
        : <p className="subtle" role="status">Loading the table…</p>}
    </div>}
  </main>;

  return <main className={"site-width room world-" + (view.theme ?? "court")} data-theme={view.theme ?? "court"}>
    {connection && <Alert message={connection} />}
    {problem && <Alert message={problem} />}
    {cue && <div className="message private-cue" role="status">
      <span><strong>Private signal.</strong> The Tracker’s cue reached you.</span>
      <button type="button" className="button button-ghost" onClick={() => setCue(false)}>Dismiss</button>
    </div>}
    {voteRevision === view.revision && <p className="vote-confirmed" role="status">Your ballot was accepted.</p>}
    <Table view={view} busy={busy} onAction={act} />
  </main>;
}

function RoomRoute({ token, loading }: { token?: string; loading: boolean }) {
  const code = (useParams().code ?? "").toUpperCase();
  if (!validCode(code)) return <Navigate to="/" replace />;
  if (loading) return <Loading />;
  return <RoomGate key={code} code={code} token={token} />;
}

function RoomGate({ code, token }: { code: string; token?: string }) {
  // Auth publishes the new session before the join resolves. Keep the form
  // mounted through both operations so failed joins can retry the same identity.
  const [joining, setJoining] = useState(false);
  if (token && !joining) return <Room token={token} code={code} />;
  return <Landing>
    <EntryForm token={token} invitation={code} guest onGuestStart={() => setJoining(true)} onJoined={() => setJoining(false)} />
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
    const { data } = store.auth.onAuthStateChange((_event, session) => setSession(session));
    return () => data.subscription.unsubscribe();
  }, []);
  const token = identity ?? session?.access_token;
  const loading = !!supabase && session === undefined;
  const guest = session?.user.is_anonymous === true;
  return <>
    <Header signedIn={!!token} />
    <Routes>
      <Route path="/" element={loading ? <Loading /> : token
        ? <Landing><EntryForm key={identity ?? session?.user.id} token={token} guest={guest} /></Landing>
        : <SignIn />} />
      <Route path="/game/:code" element={<RoomRoute token={token} loading={loading} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </>;
}

createRoot(document.getElementById("root")!).render(<BrowserRouter><App /></BrowserRouter>);
