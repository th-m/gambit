import { useEffect, useState } from "react";
import type { CatalogPreview, InspectCatalog, VariantCharacter, VariantConfig } from "./game";

type Props = {
  config: VariantConfig;
  seats: number;
  edit: (patch: Partial<VariantConfig>) => void;
  inspect: InspectCatalog;
};

const sideName = {good:"Good", evil:"Evil", neutral:"Independent", either:"Either side"};

export function RuleSummary({character}: {character: VariantCharacter}) {
  return <div className="character-rule" data-testid="character-rule">
    <div className="variant-phases">
      {character.phase && <span>{character.phase}</span>}
      {character.adapted && <span>Adapted to this game</span>}
    </div>
    {character.ability && <p>{character.ability}</p>}
    {character.objective && <p><strong>Objective</strong> {character.objective}</p>}
    {character.blocked && <p className="name-warning">{character.blocked}</p>}
  </div>;
}

// Fetch the rules only when the host opens this editor. A newer local draft
// cancels the previous request. Ordinary lobby polling never resends the catalog.
function usePreview({config, seats, inspect}: Props) {
  const [value, setValue] = useState<{key:string; preview?:CatalogPreview; error?:string}>();
  const [attempt, setAttempt] = useState(0);
  const body = JSON.stringify(config);
  const key = seats + "/" + attempt + "/" + body;
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const preview = await inspect(JSON.parse(body), seats, controller.signal);
        if (!controller.signal.aborted) setValue({key,preview});
      } catch (err) {
        if (!controller.signal.aborted) setValue({key,error:err instanceof Error ? err.message : "Could not check the lineup."});
      }
    }, 160);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key,body,seats,inspect]);
  return {loading: value?.key !== key, preview:value?.preview, error:value?.error, retry:()=>setAttempt(n=>n+1)};
}

function RosterEditor(props: Props) {
  const {config, seats, edit} = props;
  const {loading, preview, error, retry} = usePreview(props);
  const [selected, setSelected] = useState(0);
  const [search, setSearch] = useState("");
  const [alignment, setAlignment] = useState("all");
  const slot = Math.min(selected,seats-1);
  const reset = <button type="button" className="button button-secondary button-small"
    onClick={() => { edit({roles:[],sides:{}}); setSelected(0); setSearch(""); setAlignment("all"); }}>Restore starter roles</button>;
  if (!preview) return loading ? <p role="status" className="subtle">Checking the lineup…</p> :
    <div className="variant-import">
      <p role="alert" className="name-warning">{error}</p>
      <div className="button-row">
        <button type="button" className="button button-secondary button-small" onClick={retry}>Check again</button>
        {reset}
      </div>
    </div>;
  const characters = new Map(preview.characters.map(c => [c.id,c]));
  const roles = config.roles.length ? config.roles : preview.defaults;
  const character = characters.get(roles[slot]);
  const query = search.trim().toLowerCase();
  const options = preview.characters.filter(c =>
    (alignment === "all" || c.alignment === alignment) &&
    (!query || [c.name,c.id,c.ability,c.objective,c.phase].join(" ").toLowerCase().includes(query))
  ).sort((a,b) => a.name.localeCompare(b.name));
  const sides = config.sides ?? {};
  function replace(next: string[]) {
    // Remove a side override only when its last copy leaves this lineup.
    edit({roles:next,sides:Object.fromEntries(Object.entries(sides).filter(([id])=>next.includes(id)))});
  }
  function choose(i: number) {
    setSelected(i);
    setSearch("");
    setAlignment("all");
  }
  if (roles.length !== seats) {
    const next = [...roles.slice(0,seats), ...preview.defaults.slice(roles.length)];
    return <div className="variant-import">
      <p className="name-warning">Your lineup has {roles.length} roles for {seats} players. Change the table size or
        {roles.length > seats ? " trim the final slots." : " fill the open slots from the preset."}</p>
      <div className="button-row">
        <button className="button button-secondary button-small" type="button" disabled={loading} onClick={() => replace(next)}>
          {roles.length > seats ? "Trim lineup" : "Fill open slots"}</button>
        {reset}
      </div>
    </div>;
  }
  // Reference BANG! and Salem deal sides apart from characters.
  const secret = config.rules === 1 && (config.mode === "marshal" || config.mode === "hearing");
  const totals = {good:0, evil:0, neutral:0};
  for (const role of roles) {
    const c = characters.get(role);
    if (c) totals[c.side]++;
  }
  return <div className="character-editor" aria-busy={loading}>
    <p className="subtle">Choose a slot and change its character. {secret && !config.roles.length ?
      "Until you do, each game deals characters at random from the whole reference set." : "Players receive these roles at random."}</p>
    <label>Wounds<select value={config.wounds ? "on" : "off"} onChange={e=>edit({wounds:e.target.value==="on"})}>
      <option value="off">Off · Direct elimination</option>
      <option value="on">On · Allow treatment</option>
    </select></label>
    <div aria-label="Team sizes" className="variant-phases">
      {secret ? <span>Sides dealt in secret</span> : <>
        <span>{totals.good} Good</span>
        <span>{totals.evil} Evil</span>
        {totals.neutral > 0 && <span>{totals.neutral} Independent</span>}
      </>}
    </div>
    <div role="group" aria-label="Character slots" className="character-slots">
      {roles.map((id,i) => {
        const c = characters.get(id);
        return <button key={i} type="button" data-testid={"role-slot-"+i} aria-pressed={slot===i} onClick={()=>choose(i)}>
          <span>{i+1} · {c?.name ?? id}</span>
          {c && !secret && <small>{sideName[c.side]}</small>}
        </button>;
      })}
    </div>
    <div className="character-fields">
      <label>Find a role<input type="search" placeholder="Name or power" value={search}
        onKeyDown={e=>{ if (e.key === "Enter") e.preventDefault(); }} onChange={e=>setSearch(e.target.value)} /></label>
      <label>Alignment<select value={alignment} onChange={e=>setAlignment(e.target.value)}>
        <option value="all">All</option><option value="good">Good</option><option value="evil">Evil</option>
        <option value="either">Either side</option>
      </select></label>
    </div>
    <label>Character in slot {slot+1}
      <select data-testid="slot-character" value={roles[slot]} onChange={e=>{
        replace(roles.map((r,i)=>i===slot ? e.target.value : r));
      }}>
        {!options.some(c=>c.id===roles[slot]) && <option value={roles[slot]}>{character?.name ?? roles[slot]} · selected</option>}
        {options.map(c=><option key={c.id} value={c.id}>{c.name} · {sideName[c.side === "neutral" ? "neutral" : c.alignment]}{c.blocked ? " · Needs changes" : ""}</option>)}
      </select>
    </label>
    <p className="subtle" role="status">{loading ? "Checking this setup…" :
      options.length ? options.length+" of "+characters.size+" options" : "No matches. Clear the search or choose a different alignment."}</p>
    {!secret && character?.alignment === "either" && character.side !== "neutral" &&
      <label>Side for {character.name}<select data-testid="slot-side" value={sides[character.id] ?? ""}
        onChange={e=>{
          const next = {...sides};
          if (e.target.value === "good" || e.target.value === "evil") next[character.id]=e.target.value;
          else delete next[character.id];
          edit({sides:next});
        }}>
        <option value="">Preset default · Good</option>
        <option value="good">Good</option><option value="evil">Evil</option>
      </select></label>}
    {!loading && preview.conflict && <p className="name-warning" role="alert">{preview.conflict}</p>}
    {!loading && character && <RuleSummary character={character} />}
    {(config.roles.length > 0 || Object.keys(sides).length > 0) && reset}
  </div>;
}

export function CharacterLineup(props:Props) {
  const [open, setOpen] = useState(false);
  return <details className="character-lineup" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Choose characters · {props.config.roles.length ? "Custom lineup" : "Starter lineup"}</summary>
    {open && <RosterEditor {...props}/>}
  </details>;
}
