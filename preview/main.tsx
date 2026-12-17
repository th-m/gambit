import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, ArrowRight, CircleAlert, DoorOpen, KeyRound, Shield, Swords, Users } from "lucide-react";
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

function SignIn() {
  const navigate = useNavigate();
  const route = (useParams().code ?? "").toUpperCase();
  const invitation = validCode(route) ? route : "";
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  function continueToRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validCode(code)) return setError("Check the room code with your host. It should have six or eight characters.");
    navigate("/game/" + code);
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const destination = invitation ? "/game/" + invitation : "/";
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: location.origin + destination } });
      if (error) throw error;
      setNotice(invitation ? "Check your email for a link back to room " + invitation + "." : "Check your email for a sign-in link.");
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (route && !invitation) return <Navigate to="/" replace />;
  return <Landing>
    <section className="panel entry-panel">
      <div className="panel-heading"><Users size={20} aria-hidden="true" /><h2>{invitation ? "Join room " + invitation : "Join a game"}</h2></div>
      {invitation ? <Link to="/" className="back-link"><ArrowLeft size={16} aria-hidden="true" />Use another code</Link> : <>
        <form className="form-stack" onSubmit={continueToRoom}>
          <CodeField code={code} setCode={setCode} />
          <button className="button button-primary" data-testid="continue-room" type="submit">Continue<ArrowRight size={18} aria-hidden="true" /></button>
        </form>
        <div className="divider"><span>Or sign in to host</span></div>
      </>}
      {supabase ? <form className="form-stack" onSubmit={(event) => void send(event)}>
        <label>Email address<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <button className={invitation ? "button button-primary" : "button button-secondary"} type="submit" disabled={busy}>
          <KeyRound size={18} aria-hidden="true" />{busy ? "Sending link…" : "Email me a sign-in link"}
        </button>
      </form> : <Alert message="Sign-in is unavailable because the game has no authentication configuration." />}
      {notice && <p className="message" role="status">{notice}</p>}
      {error && <Alert message={error} />}
    </section>
  </Landing>;
}

function EntryForm({ token, invitation, onJoined }: { token: string; invitation?: string; onJoined?: (view: View) => void }) {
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
      const view = await command(token, { type, name: displayName, ...(type === "join" && { code }) });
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
      <label>Player name<input data-testid="player-name" maxLength={32} autoComplete="nickname" required value={name} placeholder="Enter your name" onChange={(event) => setName(event.target.value)} /></label>
      <button className="button button-primary" type="submit" data-testid="join-room" disabled={!!busy}>{busy === "join" ? "Joining room…" : "Join room"}<ArrowRight size={18} aria-hidden="true" /></button>
      {!invitation && <>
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
        publish(await command(token, { ...action, code, revision: view.revision }));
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

  return <main className="site-width room">
    {connection && <Alert message={connection} />}
    {problem && <Alert message={problem} />}
    {cue && <div className="message private-cue" role="status">
      <span><strong>Private signal.</strong> The Tracker’s cue reached you.</span>
      <button type="button" className="button button-ghost" onClick={() => setCue(false)}>Dismiss</button>
    </div>}
    <Table view={view} busy={busy} onAction={act} />
  </main>;
}

function RoomRoute({ token }: { token: string }) {
  const code = (useParams().code ?? "").toUpperCase();
  if (!validCode(code)) return <Navigate to="/" replace />;
  return <Room key={code} token={token} code={code} />;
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
  return <>
    <Header signedIn={!!token} />
    {token ? <Routes key={identity ?? session?.user.id}>
      <Route path="/" element={<Landing><EntryForm token={token} /></Landing>} />
      <Route path="/game/:code" element={<RoomRoute token={token} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes> : supabase && session === undefined ? <main className="site-width room-loading"><p className="subtle" role="status">Checking your sign-in…</p></main>
      : <Routes>
        <Route path="/" element={<SignIn key="home" />} />
        <Route path="/game/:code" element={<SignIn key="join" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>}
  </>;
}

createRoot(document.getElementById("root")!).render(<BrowserRouter><App /></BrowserRouter>);
