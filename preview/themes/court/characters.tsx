import { sheet, extras } from "./art";

// Tile order follows the two paintings. Roles are independent of public mask slots.
const cast = {
  Seer: {
    tile: 0,
    name: "Signora Alba Verri",
    story: "When Alba was a child, her father taught her to silver mirrors. He left one patch of bare glass in each, small enough to hide behind a painted rose. Tonight she watched the conspirators sign their pact through one of those roses. A single chair stood just outside her view.",
  },
  Assassin: {
    tile: 1,
    name: "Luca Corvo",
    story: "Luca carries a violin case with a false bottom and a dance card with one space left. The patron who hired him paid in pearls and offered a peculiar description of his quarry. At the first wrong note, look for the guest who turns toward the mirrors.",
  },
  Oracle: {
    tile: 2,
    name: "Contessa Leonora Sarti",
    story: "Leonora once read the fall of a crown in the grounds of her morning coffee. This evening the porcelain cracked in two. Each half bears the same little figure holding a mirror to the light. She has wrapped both pieces in her handkerchief and come to find the original.",
  },
  Phantom: {
    tile: 3,
    name: "Florio della Scena",
    story: "In the opera house Florio could imitate a duchess down to the tremor of her fan. Then a stranger bought out his contract and sent him a silvered mirror, a pot of rouge and a letter. Tonight his entire audience is one elderly countess.",
  },
  Guardian: {
    tile: 4,
    name: "Marshal Bastiano Riva",
    story: "Bastiano wore a breastplate for thirty years. Tonight the palace rules forbid armor, so he has sewn a square of mail into the lining of his cloak. When the orchestra strikes up the last waltz, he will have to decide whose shoulders look cold.",
  },
  Tracker: {
    tile: 5,
    name: "Mira del Ponte",
    story: "Mira runs the night ferries. She knows how far a whispered promise travels over still water, and which steps creak on the private landing. Two guests came ashore there tonight, each promising the boatman a fortune to keep the other from returning.",
  },
  Saboteur: {
    tile: 6,
    name: "Vito Malaspina",
    story: "Vito hung the great mirror in the council chamber himself. Before he drove the last nail, he moved his chair a handspan to the left. Now he can sit there quite comfortably, shaving the teeth off the key to the water gate.",
  },
  Fixer: {
    tile: 7,
    name: "Marchesa Celeste Neri",
    story: "Celeste bought the debts of every clerk in the palace. Tonight she has called in just one favor. An order bearing her white feather must arrive at its destination intact, even if the entire court has to carry it there. A spotless delivery makes a fine alibi.",
  },
  Villager: {
    tile: 8,
    name: "Piero Bellini",
    story: "Piero bakes the little almond cakes served at the ball. His invitation arrived by mistake, but the houses below the water gate will flood first if it opens, and his ovens are down there. He borrowed a coat and came to see who would vote to save them.",
  },
  Soldier: {
    tile: 9,
    name: "Sergeant Viola Ferretti",
    story: "Viola drew the short straw and spent last winter on the water gate. She can still hear the old timbers groan at high tide. When the council dismissed the danger, she laid a salt-stained plank across the supper table and took the chair beside it.",
  },
  Minion: {
    tile: 10,
    name: "Baron Aurelio Fonte",
    story: "Aurelio lost his fortune when the city built the water gate and ships stopped calling at his wharf. This morning he paid a boy to polish the brass letters above the old countinghouse. By dawn he expects to be back in business.",
  },
};

export const characters: Record<string, { name: string; story: string }> = cast;

export function Portrait({ role }: { role: string }) {
  if (!Object.hasOwn(cast, role)) return null;
  const { tile } = cast[role as keyof typeof cast];
  // The original 1254-square sheet starts with a full-width painting. Inset
  // each crop a little so the neighbouring paintings never bleed into view.
  const extra = tile >= 8;
  const crop = extra ? 0.32 : 304 / 1254;
  const x = extra ? (tile - 8 + 0.5) / 3 : (tile % 4 + 0.5) / 4;
  const y = extra ? 1 / 6 : (tile < 4 ? 686 : 1055.5) / 1254;
  const position = (center: number) => (100 * (center - crop / 2)) / (1 - crop);
  return <span className="court-portrait" aria-hidden="true" style={{
    backgroundImage: `url("${extra ? extras : sheet}")`,
    backgroundSize: `${100 / crop}% auto`,
    backgroundPosition: `${position(x)}% ${position(y)}%`,
  }} />;
}
