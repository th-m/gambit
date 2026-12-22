import { useRef, useState, type ReactNode } from "react";
import { BookOpen, Eye, ScrollText } from "lucide-react";
import { Link } from "react-router";
import type { InspectCatalog, VariantConfig, VariantView, View } from "./game";
import { CharacterLineup, RuleSummary } from "./character-lineup";
import type { TableProps } from "./lobby";
import defaults from "./variant-defaults.json";
import "./variants.css";

const presets = defaults as Record<VariantConfig["mode"], VariantConfig>;
const modes = Object.keys(presets) as Array<keyof typeof presets>;
const descriptions = {
  mission: "Select a crew and vote in secret. The fates of the leaders can change the outcome.",
  election: "Elect a government and decide which orders to enact.",
  hunt: "Hunt at night, investigate and vote at dawn.",
  hearing: "Expose secrets and bring suspects to a hearing.",
  marshal: "Use cards, equipment and range to outlast your opponents.",
};

type Draft = { config: VariantConfig | null; n?: number; error?: string };

// Never interpret imported data as code. The kernel validates the full setup on
// save and again at the deal. These checks keep incomplete edits safe to render.
export function readSetup(raw: string | null): Draft {
  if (raw === null) return {config: null};
  try {
    const parsed = JSON.parse(raw);
    const config = parsed?.config ?? parsed;
    const n = parsed?.config ? parsed.n : undefined;
    if (n !== undefined && (!Number.isInteger(n) || n < 5 || n > 10))
      return {config: null, error: "A setup needs 5–10 players."};
    if (config?.version !== 1 || !modes.includes(config.mode) || typeof config.title !== "string" ||
        !Number.isInteger(config.limit) || typeof config.fallback !== "string" ||
        !Array.isArray(config.roles) || !config.roles.every((r: unknown) => typeof r === "string") ||
        !Array.isArray(config.phases) || !config.phases.every((p: {type?: unknown}) => typeof p?.type === "string"))
      return {config: null, error: "Use a version 1 setup from the game builder."};
    if (config.catalog !== undefined && config.catalog !== 1 && config.catalog !== 0)
      return {config:null, error:"This catalog version is unavailable."};
    if (config.sides !== undefined && (!config.sides || typeof config.sides !== "object" || Array.isArray(config.sides) ||
      Object.values(config.sides).some(s => s !== "evil" && s !== "good")))
      return {config:null, error:"Set character sides to good or evil."};
    if (new TextEncoder().encode(JSON.stringify(config)).length > 32_768)
      return {config: null, error: "Reduce this setup to 32 KiB or less."};
    return {config, n};
  } catch {
    return {config: null, error: "Paste a complete setup in JSON format."};
  }
}

export function SetupEditor({raw, draft, busy, change, seats, inspect}: {
  inspect?: InspectCatalog;
  raw: string | null; draft: Draft; busy: boolean; seats: number;
  change: (next: string | null) => void;
}) {
  const [uploadError, setUploadError] = useState("");
  const {config, error} = draft;
  // Keep drafts only for this open editor. Never write host data to storage.
  const drafts = useRef(new Map<VariantConfig["mode"], string>());
  function selectPreset(mode: VariantConfig["mode"] | "classic") {
    if (config) drafts.current.set(config.mode, JSON.stringify({config, n:seats}));
    setUploadError("");
    change(mode === "classic" ? null : drafts.current.get(mode) ?? JSON.stringify(presets[mode], null, 2));
  }
  const title = (key: keyof typeof presets) => config?.mode === key && config.title.trim() ? config.title : presets[key].title;
  const edit = (patch: Partial<VariantConfig>) => change(JSON.stringify({...config, ...patch}, null, 2));
  return <fieldset disabled={busy} className="variant-editor">
    <legend>Rules</legend>
    <label>Game setup
      <select data-testid="game-setup" value={config?.mode ?? (raw === null ? "classic" : "editing")} onChange={e => selectPreset(e.target.value as VariantConfig["mode"] | "classic")}>
        <option value="classic">Classic Gambit</option>
        {modes.map(key => <option value={key} key={key}>{title(key)} · {key}</option>)}
        {error && <option value="editing" disabled>Editing setup</option>}
      </select>
    </label>
    {config && <>
      <p className="subtle">{descriptions[config.mode]}</p>
      <div className="variant-phases">{config.phases.map(({type}, i) => <span key={i}>{type}</span>)}</div>
      <div className="settings-grid">
        <label>Round limit<input type="number" required min="1" max="20" step="1" value={config.limit || ""}
          onChange={e => edit({limit: Number(e.target.value)})} /></label>
        <label>At the limit<select value={config.fallback} onChange={e => edit({fallback: e.target.value})}>
          <option value="draw">Draw</option><option value="survivors">Survivors</option>
          <option value="sudden">Sudden death</option><option value="vote">Final vote</option>
          <option value="good">Good wins</option><option value="evil">Evil wins</option>
        </select></label>
      </div>
      {config.catalog === 1 && inspect
        ? <CharacterLineup key={config.mode} config={config} seats={seats} edit={edit} inspect={inspect} />
        : <div className="variant-import">
          <p className="subtle">Earlier setup · {config.roles.length ? config.roles.join(", ") : "Automatic roles"}</p>
          <button type="button" className="button button-secondary button-small" onClick={() => edit({catalog:1})}>Use adaptive characters</button>
        </div>}
      <p className="subtle">Rules v{config.version} · Settings lock when the game begins.</p>
    </>}
    <details>
      <summary>Import or edit setup</summary>
      <div className="variant-import">
        {config && <label>Setup title<input value={config.title} required onChange={e => edit({title:e.target.value})} /></label>}
        <label>Open a setup file<input type="file" accept=".json,application/json" onChange={async e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 128_000) return setUploadError("Choose a smaller setup file.");
          try { change(await file.text()); setUploadError(""); }
          catch { setUploadError("Could not read this setup file."); }
        }} /></label>
        <label>Setup JSON<textarea data-testid="setup-json" rows={8} spellCheck={false}
          placeholder="Paste a setup exported from the game builder" value={raw ?? ""}
          onChange={e => {setUploadError(""); change(e.target.value);}} /></label>
        <div className="button-row">
          <button type="button" className="button button-secondary button-small" onClick={() => {
            setUploadError("");
            change(config ? JSON.stringify(presets[config.mode], null, 2) : null);
          }}>Reset preset</button>
          {config && <a className="button button-secondary button-small" download="gambit-setup.json"
            href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify({config,n:seats}, null, 2))}>Export setup</a>}
        </div>
      </div>
    </details>
    {(error || uploadError) && <p className="name-warning" role="alert">{error || uploadError}</p>}
  </fieldset>;
}

export function VariantBanner({view, game}: {view:View; game:VariantView}) {
  const winner = view.winner;
  return <div className="phase-banner variant-banner">
    <div>
      <p className="eyebrow">{view.variant?.title} · Rules v{view.variant?.version}</p>
      <h1 data-testid="variant-phase">{winner ? winner === "draw" ? "A draw" : winner + " wins" : game.phase}</h1>
      <p>{winner ? view.reason : "Round " + game.round + " of " + view.variant?.limit}</p>
      {winner && game.personalWin && <p>You completed your personal objective.</p>}
    </div>
    <span className="phase-emblem" aria-hidden="true"><BookOpen /></span>
  </div>;
}

export function VariantScore({game, view}: {game:VariantView; view:View}) {
  const score = game.score;
  if (!score) return null;
  const mode = view.variant?.mode;
  const alive = game.players.filter(p => p.alive);
  const wounded = alive.filter(p => p.wounded).length;
  return <div className="score variant-phases" aria-label="Score">
    {mode === "mission" || mode === "election" || !!(score.good + score.evil) ? <>
      <span>{mode === "election" ? "Open" : "Good"} {score.good}</span>
      <span>{mode === "election" ? "Quiet" : "Evil"} {score.evil}</span>
    </> : <span>{alive.length} alive</span>}
    {(mode === "hearing" || !!score.strikes) && <span>Strikes {score.strikes}</span>}
    {!!wounded && <span>{wounded} wounded</span>}
  </div>;
}

export function VariantRole({game}: {game:VariantView}) {
  const notes = game.log.filter(event => !game.publicLog?.includes(event));
  return <details className="panel role-card variant-role">
    <summary><Eye size={16} aria-hidden="true" />Your role and clues</summary>
    <div className="role-heading">
      <div><p className="eyebrow">{game.side}</p><h2 data-testid="variant-role">{game.character?.name ?? game.role}</h2></div>
    </div>
    {game.character && <RuleSummary character={game.character} />}
    {!!game.hand.length && <div className="variant-phases" aria-label="Your cards">{game.hand.map((card,i) => <span key={i}>{card}</span>)}</div>}
    {!!game.equipment.length && <p>Equipped · {game.equipment.join(", ")}</p>}
    {!!notes.length && <ol className="variant-notes" aria-label="Private clues">
      {notes.slice().reverse().map((event,i) => <li key={i}>{event}</li>)}
    </ol>}
  </details>;
}

export function VariantActions({view, game, busy, onAction, clock}: TableProps & {game:VariantView; clock:ReactNode}) {
  const ended = view.phase === "finished";
  return <section className="panel action-panel variant-actions" data-testid="variant-table" data-wave={game.wave}>
    <div className="panel-heading"><ScrollText size={18} aria-hidden="true" /><h2 aria-live="polite">
      {ended ? "Game complete" : game.prompt || "Waiting for the table"}</h2></div>
    {ended ? <Link className="button button-secondary" to="/">Back to home</Link>
      : game.options.length ? <>
        {clock}
        <div className="variant-options">
          {game.options.map((option, choice) => <button type="button" className="button button-secondary" key={choice}
            data-testid="variant-choice" disabled={busy} onClick={() => onAction({type:"respond", wave:game.wave, choice})}>{option}</button>)}
        </div>
      </> : <p className="subtle" role="status">The next decision appears here automatically.</p>}
  </section>;
}
