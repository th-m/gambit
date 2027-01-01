import type { ReactNode } from "react";
import type { Card } from "./game";
import type { SetupId } from "./setup-art";
import identities from "./themes/table-art/identities.webp";
import wickCast from "./themes/table-art/wick-cast.webp";
import mesaCast from "./themes/table-art/mesa-cast.webp";
import wickMore from "./themes/table-art/wick-more.webp";
import mesaMore from "./themes/table-art/mesa-more.webp";
import wickCards from "./themes/table-art/wick-cards.webp";
import mesaCards from "./themes/table-art/mesa-cards.webp";
import { extras } from "./themes/extras";
import { sheet as court } from "./themes/court/art";
import { sheet as orbit } from "./themes/orbit/art";
import { sheet as bay } from "./themes/bay/art";

// These lists describe positions in the paintings, independent of deal order.
// In particular, a Frontier Soldier is not the Soldier from Secret Agents.
const town = [
  "deflector", "inkreader", "barrister", "twin-scribe",
  "stonewall", "estate-keeper", "echo", "unbound",
  "gallery-clerk", "recycler", "salvager", "magistrate",
  "augur", "examiner", "sanctuary",
];
const frontier = [
  "soldier", "martyr", "gambler", "turncoat",
  "pickpocket", "thief", "strategist", "fortune-teller",
  "recluse", "scavenger", "sniper", "survivor",
  "executioner", "improviser", "inheritor", "gunslinger",
];
// Characters added for larger tables have sheets of their own, three across
// in Wick Hollow and two across in Red Mesa.
const townMore = ["quartermaster", "locksmith", "advocate", "pickpocket", "improviser"];
const frontierMore = ["quartermaster", "medic", "undertaker", "vigilante"];
const other = [
  "wolf", "hunter", "hedge-witch", "cupid",
  "changeling", "usurper", "open", "quiet",
  "witch", "townsperson", "constable", "black-cat",
  "marshal", "deputy", "outlaw", "renegade",
];
const trialDeck = [
  "accuse:1", "accuse:3", "accuse:7", "alibi",
  "arson", "curse", "robbery", "scapegoat",
  "stocks", "asylum", "matchmaker", "piety",
  "cat", "conspiracy", "night",
];
const railDeck = [
  "attack", "shield", "heal", "saloon", "draw:2",
  "draw:3", "store", "panic", "strip", "gatling",
  "raid", "duel", "mustang", "scope", "barrel",
  "jail", "dynamite", "volcanic", "reach:2", "reach:3",
  "reach:4", "reach:5",
];

// Load by public preset, never by an individual assignment or a private draw.
// Classic uses its existing bundled set of eleven local SVGs.
export const landscapes: Partial<Record<SetupId, string>> = { mission: orbit, election: court, hunt: bay };
const sheets: Record<SetupId, string[]> = {
  classic: [],
  mission: [orbit, extras],
  election: [court, extras, identities],
  hunt: [bay, extras, identities],
  hearing: [wickCast, wickMore, wickCards, identities],
  marshal: [mesaCast, mesaMore, mesaCards, identities],
};
export function TableArtLinks({ mode }: { mode: SetupId }) {
  return sheets[mode].map((url, i) => <link key={i} rel="preload" as="image" href={url} />);
}

// The first paintings are four by four and the later casts three by three and
// two by two, all with equal cells. The fourth row of the Mesa
// deck is shorter. Keep the image square, inset enough to avoid adjacent art.
function Tile({ src, slot }: { src: string; slot: number }) {
  const mesa = src === mesaCards;
  const n = mesa ? 5 : src === wickMore ? 3 : src === mesaMore ? 2 : 4;
  const x = (slot % n + 0.5) / n;
  const row = Math.floor(slot / n);
  const y = mesa ? [125.5, 376, 626, 868, 1119.5][row] / 1254 : (row + 0.5) / n;
  const crop = mesa ? 226 / 1254 : 0.976 / n;
  const pos = (center: number) => (100 * (center - crop / 2)) / (1 - crop) + "%";
  return (
    <span className="painted-tile" aria-hidden="true" style={{
      backgroundImage: 'url("' + src + '")',
      backgroundSize: 100 / crop + "% auto",
      backgroundPosition: pos(x) + " " + pos(y),
    }} />
  );
}

// Only the caller can decide whether a character is public. This lookup is
// deliberately unaware of the player's allegiance, seat, clues or equipment.
export function castArt(mode: SetupId | undefined, id: string) {
  if (mode === "hearing" && town.includes(id)) return <Tile src={wickCast} slot={town.indexOf(id)} />;
  if (mode === "marshal" && frontier.includes(id)) return <Tile src={mesaCast} slot={frontier.indexOf(id)} />;
  if (mode === "hearing" && townMore.includes(id)) return <Tile src={wickMore} slot={townMore.indexOf(id)} />;
  if (mode === "marshal" && frontierMore.includes(id)) return <Tile src={mesaMore} slot={frontierMore.indexOf(id)} />;
  const slot = other.indexOf(id);
  if ((mode === "hunt" && slot >= 0 && slot <= 4) || (mode === "election" && id === "usurper"))
    return <Tile src={identities} slot={slot} />;
  return null;
}

export function Emblem({ name, children }: { name: string; children?: ReactNode }) {
  const slot = other.indexOf(name.toLowerCase());
  return slot < 0 ? <>{children}</> : <Tile src={identities} slot={slot} />;
}

export function cardArt({ effect, power }: Card) {
  const key = ["reach", "accuse", "draw"].includes(effect) ? effect + ":" + power : effect;
  const trial = trialDeck.indexOf(key);
  if (trial >= 0) return <Tile src={wickCards} slot={trial} />;
  const rail = railDeck.indexOf(key);
  return rail >= 0 ? <Tile src={mesaCards} slot={rail} /> : null;
}
