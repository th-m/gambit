import { extras, sheet } from "./art";

// These portraits belong to roles. Public suit numbers never enter this lookup.
const cast = {
  Seer: {
    tile: 0,
    name: "Inez Vale",
    story: "Inez sold her bunk to buy a receiver nobody else wanted. Every night it picks up tomorrow’s roll call from the wreck of the Linnet. Tonight she heard a few familiar voices answering to the wrong names. She slept under the console with one hand on the dial.",
  },
  Oracle: {
    tile: 3,
    name: "Kit Ueno",
    story: "Kit grew up mixing the midnight request show on Dock Nine. Two callers keep asking for the same song on the Linnet’s emergency band. Their voices match down to the breath before the chorus. Only one remembers how the record used to skip.",
  },
  Guardian: {
    tile: 4,
    name: "Old Sol Brand",
    story: "Sol welded his first lifeboat shut by mistake. He spent six hours inside with a deckhand and half a tin of peaches. These days he checks every hatch twice, and there’s a spare length of rescue line clipped to his belt with room for one more suit.",
  },
  Tracker: {
    tile: 8,
    name: "Ocho Flint",
    story: "Ocho can play all eight parts of the docking hymn on the hull with a set of borrowed spoons. After the relay went quiet, he tried the first two notes on a coolant pipe. Two taps came back through the bulkhead from opposite ends of the ship.",
  },
  Villager: {
    tile: 7,
    name: "Captain Pudding",
    story: "The galley cat acquired her rank in a card game and her pressure dome by popular demand. At breakfast she sits on the logbook until somebody reads yesterday’s entries aloud. This morning she got through three versions of the same story before she let anyone turn the page.",
  },
  Soldier: {
    tile: 6,
    name: "Lev Pike",
    story: "Lev spent the blockade towing broken ferries out of the shipping lane. The last one carried his old school band, still in uniform. He keeps their battered brass whistle on a cord under his suit and sounds it every time a crew comes home.",
  },
  Assassin: {
    tile: 9,
    name: "Nell Sato",
    story: "Nell used to find lost surveyors by the faint squeal of a radio warming up. Her latest contract came with a single scrap of tape and a generous advance. Find the person listening to the Linnet, the note said. She has the squeal down to three cabins.",
  },
  Fixer: {
    tile: 1,
    name: "Mack Calder",
    story: "Mack can coax a clean signal out of a burnt antenna with a wrench and two feet of copper. He likes to do it where the whole crew can see. By the time the cheering stops, the people who paid him have usually slipped through the airlock.",
  },
  Phantom: {
    tile: 5,
    name: "Siv Vesper",
    story: "Siv learned to sing harmony with herself on the long haul from the blue moons. Lately she’s been rehearsing a voice she caught on Kit’s midnight show. She has the vowels right. All she needs now is a copy of that scratched old record.",
  },
  Saboteur: {
    tile: 2,
    name: "Patch 6",
    story: "Patch has passed every inspection since the yard stamped a little green seal on its chest. A loose screw rattles inside whenever it walks. The engineers have searched for it twice. Neither time did they count the screws still holding the relay together.",
  },
  Minion: {
    tile: 10,
    name: "Red Tobin",
    story: "Red paid for his new jaw by selling the salvage rights to a wreck the crew hadn’t found yet. Then the Linnet started broadcasting. If the ship makes contact with a living soul aboard, the deal falls through, and the collector knows exactly where to find him.",
  },
};

export const characters: Record<string, { name: string; story: string }> = cast;

export function Portrait({ role }: { role: string }) {
  if (!Object.hasOwn(cast, role)) return null;
  const { tile } = cast[role as keyof typeof cast];
  // Inset each tile. The two rows under the landscape have different heights.
  const extra = tile >= 8;
  const crop = extra ? 0.32 : 304 / 1254;
  const x = extra ? (tile - 8 + 0.5) / 3 : (tile % 4 + 0.5) / 4;
  const y = extra ? 0.5 : (tile < 4 ? 720 : 1071.5) / 1254;
  const position = (center: number) => (100 * (center - crop / 2)) / (1 - crop);
  return <span className="orbit-portrait" aria-hidden="true" style={{
    backgroundImage: `url("${extra ? extras : sheet}")`,
    backgroundSize: `${100 / crop}% auto`,
    backgroundPosition: `${position(x)}% ${position(y)}%`,
  }} />;
}
