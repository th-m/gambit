import { useEffect, useRef, useState, type ComponentType } from "react";
import { ArrowLeftRight, ChevronDown, Plus, X } from "lucide-react";
import { CharacterArt } from "./character-art";
import type { CatalogPreview, InspectCatalog, VariantCharacter, VariantConfig } from "./game";

type Props = {
  config: VariantConfig;
  seats: number;
  edit: (patch: Partial<VariantConfig>) => void;
  inspect: InspectCatalog;
  Portrait: ComponentType<{ role: string }>;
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

// Fetch the rules when the host's draft changes. A newer local draft cancels
// the previous request. Ordinary lobby polling never resends the catalog.
function usePreview({config, seats, inspect}: Pick<Props, "config" | "seats" | "inspect">) {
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

const groups = [["good", "Good"], ["evil", "Evil"], ["either", "Either side"]] as const;

// Fills an open place. With every place filled, it swaps the selected card instead.
function AddCharacter({characters, room, swap, pick, Portrait, config}: Pick<Props, "Portrait" | "config"> & {
  characters: VariantCharacter[]; room: number; swap?: string; pick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const toggle = useRef<HTMLButtonElement>(null);
  const query = search.trim().toLowerCase();
  const matches = characters.filter(c => !query ||
    [c.name,c.id,c.ability,c.objective,c.phase].join(" ").toLowerCase().includes(query))
    .sort((a,b) => a.name.localeCompare(b.name));
  function close() { setOpen(false); setSearch(""); toggle.current?.focus(); }
  const ready = room > 0 || !!swap;
  const expanded = open && ready;
  return <div className="character-add" onKeyDown={e => { if (e.key === "Escape" && expanded) close(); }}>
    <button ref={toggle} type="button" className="button button-secondary" data-testid="add-character"
      aria-expanded={expanded} aria-controls="character-menu" disabled={!ready}
      onClick={() => expanded ? close() : setOpen(true)}>
      {room || !swap ? <Plus size={18} aria-hidden="true" /> : <ArrowLeftRight size={18} aria-hidden="true" />}
      {room || !swap ? "Add a character" : `Swap ${swap}`}<ChevronDown size={18} aria-hidden="true" />
    </button>
    <p className="subtle" role="status">{room ? `${room} ${room === 1 ? "place" : "places"} open.`
      : swap ? `Every place is filled. Choose who replaces ${swap}.`
      : "Every place is filled. Remove a card to add someone, or select a card to swap it."}</p>
    {expanded && <div className="character-menu" id="character-menu">
      <label>Find a character<input type="search" autoFocus placeholder="Name or power" value={search}
        onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }} onChange={e => setSearch(e.target.value)} /></label>
      <div className="character-options">
        {groups.map(([side, label]) => {
          const group = matches.filter(c => c.alignment === side);
          return !!group.length && <div key={side} role="group" aria-label={label}>
            <h4>{label}</h4>
            {group.map(c => <button key={c.id} type="button" data-character={c.id} onClick={() => {
              pick(c.id);
              if (room < 2) close();
            }}>
              <CharacterArt id={c.id} mode={config.rules === 1 ? config.mode : undefined}
                side={config.rules === 1 && (config.mode === "marshal" || config.mode === "hearing") ? undefined : c.side} Portrait={Portrait} />
              <span><strong>{c.name}</strong><small>{c.blocked || c.ability || c.objective}</small></span>
            </button>)}
          </div>;
        })}
        {!matches.length && <p className="subtle">No matches. Try another name or power.</p>}
      </div>
    </div>}
  </div>;
}

export function CharacterLineup(props: Props) {
  const {config, seats, edit, Portrait} = props;
  const {loading, preview, error, retry} = usePreview(props);
  const [selected, setSelected] = useState<number>();
  const cards = useRef<HTMLUListElement>(null);
  const reset = <button type="button" className="button button-secondary button-small"
    onClick={() => { edit({roles:[],sides:{}}); setSelected(undefined); }}>Restore starter characters</button>;
  if (!preview) return loading ? <p role="status" className="subtle">Checking the characters…</p> :
    <div className="variant-import">
      <p role="alert" className="name-warning">{error}</p>
      <div className="button-row">
        <button type="button" className="button button-secondary button-small" onClick={retry}>Check again</button>
        {reset}
      </div>
    </div>;
  const characters = new Map(preview.characters.map(c => [c.id,c]));
  const starter = !config.roles.length;
  const roles = starter ? preview.defaults : config.roles;
  const room = Math.max(0, seats - roles.length);
  const extra = Math.max(0, roles.length - seats);
  const slot = selected !== undefined && selected < roles.length ? selected : undefined;
  const character = slot === undefined ? undefined : characters.get(roles[slot]);
  const sides = config.sides ?? {};
  function replace(next: string[]) {
    // Remove a side override only when its last copy leaves this lineup.
    edit({roles:next,sides:Object.fromEntries(Object.entries(sides).filter(([id])=>next.includes(id)))});
  }
  function remove(i: number) {
    replace(roles.filter((_, seat) => seat !== i));
    setSelected(undefined);
    // Keep keyboard focus in the lineup after its button disappears.
    requestAnimationFrame(() => cards.current?.querySelectorAll<HTMLElement>(".character-pick")[Math.min(i, roles.length - 2)]?.focus());
  }
  // Reference BANG! and Salem deal sides apart from characters.
  const secret = config.rules === 1 && (config.mode === "marshal" || config.mode === "hearing");
  const totals = {good:0, evil:0, neutral:0};
  for (const role of roles) {
    const c = characters.get(role);
    if (c) totals[c.side]++;
  }
  return <div className="character-editor" aria-busy={loading}>
    <p className="character-totals"><strong data-testid="character-count">{roles.length} of {seats} chosen</strong>
      <span aria-label="Team sizes" role="group">{secret ? "Sides dealt in secret" :
        `${totals.good} Good, ${totals.evil} Evil${totals.neutral ? `, ${totals.neutral} Independent` : ""}`}</span></p>
    <p className="subtle">{secret && starter
      ? "These are examples. Until you change them, each game deals characters at random from the full set."
      : "Each player is dealt one of these at random. Select a card to read its power."}</p>
    <ul className="character-cards" ref={cards} aria-label="Characters in this game">
      {roles.map((id,i) => {
        const c = characters.get(id);
        const name = c?.name ?? id;
        return <li key={i} className="character-card" data-testid={"role-slot-"+i} data-character={id}>
          <button type="button" className="character-pick" aria-pressed={slot===i}
            onClick={() => setSelected(slot===i ? undefined : i)}>
            <CharacterArt id={id} mode={config.rules === 1 ? config.mode : undefined} side={secret ? undefined : c?.side} Portrait={Portrait} />
            <span className="character-label"><strong>{name}</strong>{c && !secret && <small>{sideName[c.side]}</small>}</span>
          </button>
          {roles.length > 1 && <button type="button" className="character-remove" aria-label={`Remove ${name}`}
            onClick={() => remove(i)}><X size={16} aria-hidden="true" />Remove</button>}
        </li>;
      })}
      {Array.from({length:room}, (_,i) => <li key={"open"+i} className="character-card character-open"><span>Open place</span></li>)}
    </ul>
    {character && <div className="character-detail">
      <h3>{character.name}</h3>
      <RuleSummary character={character} />
      {!secret && character.alignment === "either" && character.side !== "neutral" &&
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
    </div>}
    {extra > 0 && <p className="name-warning" role="alert">You have {extra} more {extra === 1 ? "character" : "characters"} than players. Remove some or choose more players.</p>}
    {!loading && !room && !extra && preview.conflict && <div className="character-conflict">
      <p className="name-warning" role="alert">{preview.conflict}</p>
      {!config.wounds && /wounds/i.test(preview.conflict) && <button type="button" className="button button-secondary button-small"
        onClick={() => edit({wounds:true})}>Turn on Wounds</button>}
    </div>}
    <AddCharacter config={config} characters={preview.characters} room={room} swap={extra ? undefined : character?.name}
      pick={id => replace(room ? [...roles, id] : roles.map((role, i) => i === slot ? id : role))} Portrait={Portrait} />
    {(room > 0 || extra > 0 || !starter || Object.keys(sides).length > 0) && <div className="button-row">
      {room > 0 && <button className="button button-secondary button-small" type="button" disabled={loading}
        onClick={() => replace([...roles, ...preview.defaults.slice(roles.length)])}>Fill open places</button>}
      {extra > 0 && <button className="button button-secondary button-small" type="button"
        onClick={() => { replace(roles.slice(0,seats)); setSelected(undefined); }}>Trim lineup</button>}
      {reset}
    </div>}
  </div>;
}

const classicCast = ["Seer", "Assassin", "Oracle", "Guardian", "Tracker", "Villager", "Soldier", "Fixer", "Phantom", "Saboteur", "Minion"];
const classicEvil = new Set(["Assassin", "Fixer", "Phantom", "Saboteur", "Minion"]);

// Classic Gambit always draws its own cast, so these cards have nothing to change.
export function ClassicLineup({Portrait}: Pick<Props, "Portrait">) {
  return <div className="character-editor">
    <p className="subtle">Every game has a Seer and an Assassin. The rest are drawn at random from this cast. To choose your own, pick another game setup.</p>
    <ul className="character-cards" aria-label="Characters that can appear">
      {classicCast.map(role => {
        const side = classicEvil.has(role) ? "evil" : "good";
        return <li key={role} className="character-card"><div className="character-pick">
          <CharacterArt id={role.toLowerCase()} side={side} Portrait={Portrait} />
          <span className="character-label"><strong>{role}</strong><small>{sideName[side]}</small></span>
        </div></li>;
      })}
    </ul>
  </div>;
}
