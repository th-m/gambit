import { useRef, useState, type ReactNode } from "react";
import { BookOpen, Eye, ScrollText } from "lucide-react";
import { Link } from "react-router";
import type { VariantConfig, VariantView, View } from "./game";
import { RuleSummary } from "./character-lineup";
import { Backdrop, presets as artwork } from "./table-art";
import { SetupArt, type SetupId } from "./setup-art";
import type { TableProps } from "./lobby";
import classic from "./variant-classic.json";
import defaults from "./variant-defaults.json";
import "./variants.css";

type Presets = Record<VariantConfig["mode"], VariantConfig>;
const presets = defaults as Presets;
const classics = classic as Presets;
const starter = (config: VariantConfig) => (config.rules === 1 ? presets : classics)[config.mode];
const modes = Object.keys(presets) as Array<keyof typeof presets>;
const descriptions = {
  classic: {
    mission: "Select a crew and vote in secret. The fates of the leaders can change the outcome.",
    election: "Elect a government and decide which orders to enact.",
    hunt: "Hunt at night, investigate and vote at dawn.",
    hearing: "Expose secrets and bring suspects to a hearing.",
    marshal: "Use cards, equipment and range to outlast your opponents.",
  },
  reference: {
    mission: "Vote on each full crew. Once Good passes enough missions, Evil gets one guess at a Seer in play.",
    election: "Elect a captain and deputy, enact orders from a shared deck and use the powers they unlock.",
    hunt: "The wolves agree on a victim by night. The village decides who to eliminate by day.",
    hearing: "Accuse players to reveal their hidden trial cards. Allegiances can change hands.",
    marshal: "Everyone’s character is public and their identity is secret. Play cards to outlast your enemies.",
  },
};

// Optional modules for the reference rules. Every label names a table rule.
// A third entry limits the module to one edition.
const modules: Partial<Record<VariantConfig["mode"], [string, string, string?][]>> = {
  mission: [["lady", "Lantern · one player examines another after missions 2, 3 and 4"], ["extraFail", "Saboteur’s extra Fail, a Gambit house rule"], ["anyOrder", "The captain also chooses which mission to attempt"]],
  hunt: [
    ["sheriff", "Elect a Sheriff whose vote counts twice"],
    ["recruit", "Wolves recruit a Minion on the first night, who keeps their role", "ultimate"],
    ["together", "Everyone nominates at once, for shorter days", "ultimate"],
  ],
};
const fits = (option: string, edition?: string) => {
  const only = Object.values(modules).flat().find(([id]) => id === option)?.[2];
  return !only || only === edition;
};
const editions = {
  ultimate: [["packGone", 1], ["parity", 1]],
  millers: [["packGone", 1], ["goodGone", 1]],
} as const;
const identityNames: Record<string, string> = {marshal:"Marshal", deputy:"Deputy", outlaw:"Outlaw", renegade:"Renegade"};
export const identityName = (id: string) => identityNames[id] ?? id;

type Draft = { config: VariantConfig | null; n?: number; error?: string };

// Never interpret imported data as code. The kernel validates the full setup on
// save and again at the deal. These checks keep incomplete edits safe to render.
export function readSetup(raw: string | null): Draft {
  if (raw === null) return {config: null};
  try {
    const parsed = JSON.parse(raw);
    const config = parsed?.config ?? parsed;
    const n = parsed?.config ? parsed.n : undefined;
    if (n !== undefined && (!Number.isInteger(n) || n < 5 || n > 20))
      return {config: null, error: "A setup needs 5–20 players."};
    if (config?.version !== 1 || !modes.includes(config.mode) || typeof config.title !== "string" ||
        !Number.isInteger(config.limit) || typeof config.fallback !== "string" ||
        !Array.isArray(config.roles) || !config.roles.every((r: unknown) => typeof r === "string") ||
        !Array.isArray(config.phases) || !config.phases.every((p: {type?: unknown}) => typeof p?.type === "string"))
      return {config: null, error: "Use a version 1 setup from the game builder."};
    if (config.catalog !== undefined && config.catalog !== 1 && config.catalog !== 0)
      return {config:null, error:"This catalog version is unavailable."};
    if (config.rules !== undefined && config.rules !== 0 && config.rules !== 1)
      return {config:null, error:"These rules need a newer version of the game."};
    if (config.options !== undefined && (!Array.isArray(config.options) || !config.options.every((o: unknown) => typeof o === "string")))
      return {config:null, error:"Use a version 1 setup from the game builder."};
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

const kinds: Record<SetupId, string> = {
  classic: "Missions and hidden powers",
  mission: "Crew votes and secret missions",
  election: "Elections and sealed orders",
  hunt: "Night hunts and village votes",
  hearing: "Accusations and trials",
  marshal: "Cards and showdowns",
};
export const setupTitle = (id: SetupId, config?: { mode: string; title: string } | null) =>
  id === "classic" ? "Classic Gambit" : config?.mode === id && config.title.trim() ? config.title : presets[id].title;

export function SetupOption({id, title, themed}: {id: SetupId; title: string;themed?:boolean}) {
  return <>{themed ? <Backdrop id={id}/> : <SetupArt id={id} />}<span className="option-name"><strong>{title}</strong><small>{themed ? artwork[id].theme : kinds[id]}</small></span></>;
}

type SetupProps = { themed?:boolean;
  raw: string | null; draft: Draft; busy: boolean; seats: number;
  change: (next: string | null) => void;
};

// Pictures choose the game. The rule controls and JSON tools stay out of the way below.
export function SetupEditor({themed,raw, draft, busy, change, seats, children}: SetupProps & { children?: ReactNode }) {
  const [uploadError, setUploadError] = useState("");
  const {config, error} = draft;
  // Keep drafts only for this open editor. Never write host data to storage.
  const drafts = useRef(new Map<string, string>());
  function selectPreset(mode: SetupId) {
    if (config) keep(config);
    setUploadError("");
    change(mode === "classic" ? null : drafts.current.get(mode) ?? JSON.stringify(presets[mode], null, 2));
  }
  // Each ruleset keeps its own draft, so switching back loses nothing. The
  // player count belongs to the table, so a draft never brings back an old one.
  function keep(current: VariantConfig) {
    const saved = JSON.stringify(current);
    drafts.current.set(current.mode, saved);
    drafts.current.set(current.mode + "/" + (current.rules ?? 0), saved);
  }
  function selectRules(rules: number) {
    if (!config) return;
    keep(config);
    change(drafts.current.get(config.mode + "/" + rules) ?? JSON.stringify((rules ? presets : classics)[config.mode], null, 2));
  }
  const chosen = config?.mode ?? (raw === null ? "classic" : undefined);
  const edit = (patch: Partial<VariantConfig>) => change(JSON.stringify({...config, ...patch}, null, 2));
  return <div className="variant-editor">
    <fieldset className="picture-picker setup-picker" data-testid="game-setup" disabled={busy}>
      <legend className="visually-hidden">Game setup</legend>
      <div>{(["classic", ...modes] as const).map(id => <label key={id} className="picture-option">
        <input type="radio" name="setup" value={id} checked={chosen === id} onChange={() => selectPreset(id)} />
        <SetupOption themed={themed} id={id} title={setupTitle(id, config)} />
      </label>)}</div>
    </fieldset>
    <p className="setup-summary">{config ? descriptions[config.rules === 1 ? "reference" : "classic"][config.mode]
      : raw === null ? "Send crews on missions while the Assassin hunts for the Seer. Bots can fill empty seats in a local game." : "Finish editing this setup or choose a picture."}</p>
    {(error || uploadError) && <p className="name-warning" role="alert">{error || uploadError}</p>}
    <details className="setup-rules" data-testid="rules-and-timers">
      <summary>{themed ? "Rules" : "Rules and timers"}</summary>
      <fieldset disabled={busy} className="variant-editor">
        <legend className="visually-hidden">Rules</legend>
        {config && <>
          <label>Rules
            <select data-testid="ruleset" value={config.rules ?? 0} onChange={e => selectRules(Number(e.target.value))}>
              <option value={1}>Reference rules</option><option value={0}>Gambit classic</option>
            </select>
          </label>
          {config.rules === 1 && config.mode === "hunt" && <label>Edition
            <select data-testid="edition" value={config.edition} onChange={e => {
              const edition = e.target.value as keyof typeof editions;
              edit({edition, options: config.options?.filter(o => fits(o, edition)), victory: editions[edition].map(([kind, threshold]) => ({kind, threshold, timing: "now"}))});
            }}>
              <option value="ultimate">Quiet first night, majority vote, wolves win at parity</option>
              <option value="millers">Nightly hunts, plurality vote, wolves must outlast everyone</option>
            </select>
          </label>}
          {config.rules === 1 && modules[config.mode]?.filter(([id]) => fits(id, config.edition)).map(([id, label]) => <label key={id} className="variant-module">
            <input type="checkbox" checked={config.options?.includes(id) ?? false} onChange={e =>
              edit({options: e.target.checked ? [...config.options ?? [], id] : config.options?.filter(o => o !== id)})} />
            <span>{label}</span>
          </label>)}
          <p className="subtle">Each round: {config.phases.map(({type}) => type).join(", ")}.</p>
          <div className="settings-grid">
            <label>Round limit<input type="number" required min="1" max={config.rules === 1 ? 100 : 20} step="1" value={config.limit || ""}
              onChange={e => edit({limit: Number(e.target.value)})} /></label>
            <label>At the limit<select value={config.fallback} onChange={e => edit({fallback: e.target.value})}>
              <option value="draw">Draw</option><option value="survivors">Survivors</option>
              <option value="sudden">Sudden death</option><option value="vote">Final vote</option>
              <option value="good">Good wins</option><option value="evil">Evil wins</option>
            </select></label>
            {config.catalog === 1 && <label>Wounds<select value={config.wounds ? "on" : "off"} onChange={e=>edit({wounds:e.target.value==="on"})}>
              <option value="off">Off · Direct elimination</option>
              <option value="on">On · Allow treatment</option>
            </select></label>}
          </div>
        </>}
        {children}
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
                change(config ? JSON.stringify(starter(config), null, 2) : null);
              }}>Reset preset</button>
              {config && <a className="button button-secondary button-small" download="gambit-setup.json"
                href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify({config,n:seats}, null, 2))}>Export setup</a>}
            </div>
          </div>
        </details>
      </fieldset>
    </details>
  </div>;
}

export function VariantBanner({view, game}: {view:View; game:VariantView}) {
  const winner = view.winner;
  const names = game.winners?.map(i => game.players[i].name).join(", ");
  const result = game.stalled ? "Game stopped" : winner === "draw" ? "A draw" : winner === "independent" ? names + " wins alone" : winner + " wins";
  return <div className="phase-banner variant-banner">
    <div>
      <p className="eyebrow">{view.variant?.title} · {view.variant?.rules === 1 ? "Reference rules" : "Gambit classic"}</p>
      <h1 data-testid="variant-phase">{winner ? result : game.phase}</h1>
      <p>{winner ? view.reason : "Round " + game.round + " of " + view.variant?.limit}</p>
      {winner && names && winner !== "independent" && <p>Winners · {names}</p>}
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
  const table = game.table;
  const seat = (i?: number | null) => i == null ? undefined : game.players[i]?.name;
  if (table) {
    const facts = [
      mode === "mission" && `Passed ${score.good}`, mode === "mission" && `Failed ${score.evil}`,
      !!table.mission && `Mission ${table.mission}`,
      !!table.board && `Missions left ${table.board.flatMap((done, i) => done === null ? [i + 1] : []).join(", ") || "none"}`,
      mode === "mission" && table.mission !== null && `Crew of ${table.crewSize}`, mode === "mission" && `Rejected in a row ${table.rejections} of 5`,
      mode === "election" && `Open ${table.open}`, mode === "election" && `Quiet ${table.quiet}`,
      mode === "election" && `Failed governments ${table.failures} of 3`,
      mode !== "mission" && mode !== "election" && `${alive.length} alive`,
      seat(table.captain) && `Captain ${seat(table.captain)}`, seat(table.deputy) && `Deputy ${seat(table.deputy)}`,
      !!table.crew?.length && `Crew ${table.crew.map(seat).join(", ")}`,
      seat(table.lantern) && `Lantern ${seat(table.lantern)}`, seat(table.sheriff) && `Sheriff ${seat(table.sheriff)}`,
      seat(table.turn) && `Turn ${seat(table.turn)}`,
      table.deck !== undefined && `Deck ${table.deck}`, table.discard !== undefined && `Discards ${table.discard}`,
    ].filter(Boolean);
    return <div className="score variant-phases" aria-label="Score">{facts.map(fact => <span key={fact as string}>{fact}</span>)}</div>;
  }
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
      <div><p className="eyebrow">{game.identity ? identityName(game.identity) : game.side}</p><h2 data-testid="variant-role">{game.character?.name ?? game.role}</h2></div>
    </div>
    {game.character && <RuleSummary character={game.objective ? {...game.character, objective: game.objective} : game.character} />}
    {!!game.trials?.length && <div className="variant-phases" aria-label="Your trial cards">{game.trials.map((card,i) =>
      <span key={i}>{card.name}{card.revealed && " · revealed"}</span>)}</div>}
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
