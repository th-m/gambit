import {
  Cat,
  Crosshair,
  Swords,
  Orbit,
  Moon,
  TrainFront,
  ScrollText,
  Flame,
  HandCoins,
  HeartHandshake,
  Layers,
  Shield,
  Skull,
  ArrowRightLeft,
  Lock,
  House,
  Church,
  Eye,
  Users,
  Feather,
  Wine,
  ShoppingBag,
  Target,
  Zap,
  Footprints,
  Bandage,
  Telescope,
  Bomb,
  CircleOff,
  Badge,
  ShieldOff,
  Scale,
  Axe,
  type LucideIcon,
} from "lucide-react";
import type { Card } from "./game";
import type { SetupId } from "./setup-art";
import { scenes } from "./themes/scenes";
import wick from "./themes/scenery/wick.svg";
import mesa from "./themes/scenery/mesa.svg";
import left from "./themes/spy/art/courier.svg";
import center from "./themes/spy/art/sentinel.svg";
import right from "./themes/spy/art/wiretap.svg";
import "./table-art.css";

export const presets = {
  classic: {
    theme: "Secret Agents",
    icon: Swords,
    intro: "Elect a leader and send a team on missions while the Assassin hunts the Seer.",
  },
  mission: {
    theme: "Dead Air",
    icon: Orbit,
    intro: "Approve a repair crew. Only its members know what they did on the mission.",
  },
  election: {
    theme: "The Velvet Court",
    icon: ScrollText,
    intro: "Elect a captain and deputy to pass sealed orders.",
  },
  hunt: {
    theme: "Bramble Bay",
    icon: Moon,
    intro: "Find the pack in the daytime before it hunts again at night.",
  },
  hearing: {
    theme: "Wick Hollow",
    icon: Scale,
    intro: "Play accusations to turn over trial cards and uncover hidden Witches.",
  },
  marshal: {
    theme: "Red Mesa Junction",
    icon: TrainFront,
    intro: "Trade shots, equip weapons and decide who stands with the Marshal.",
  },
};
const backgrounds = {
  mission: scenes.orbit,
  election: scenes.court,
  hunt: scenes.bay,
  hearing: wick,
  marshal: mesa,
};
export function Backdrop({ id }: { id: SetupId }) {
  return (
    <span className={"option-art landscape scene-" + id} aria-hidden="true">
      {id === "classic" ? (
        [left, center, right].map((url) => <img src={url} key={url} alt="" />)
      ) : (
        <img src={backgrounds[id]} alt="" />
      )}
    </span>
  );
}

const designs: Record<string, [LucideIcon, string]> = {
  accuse: [ScrollText, "Add # accusation points. Enough points force a trial card to flip."],
  alibi: [Feather, "Remove up to three accusation points in whole cards."],
  arson: [Flame, "Burn another player’s hand."],
  curse: [ShieldOff, "Remove one effect from another player."],
  robbery: [HandCoins, "Give another player’s hand to someone else."],
  scapegoat: [ArrowRightLeft, "Move the cards played against someone to another player."],
  stocks: [Lock, "Lose the next turn."],
  asylum: [House, "Protect this player from the Witches at night."],
  matchmaker: [HeartHandshake, "The paired players share their fate when one dies."],
  piety: [Church, "It takes more accusation points to force a trial reveal."],
  cat: [Cat, "A hidden trial card is exposed when Conspiracy strikes."],
  conspiracy: [Eye, "Pass hidden trial cards and expose a card under the Black Cat."],
  night: [Moon, "Everyone decides whether to reveal a safe card as the Witches hunt."],
  attack: [Crosshair, "Fire at someone within weapon range. An unanswered hit costs one health."],
  shield: [Shield, "Play in response to dodge a shot."],
  heal: [Bandage, "Restore one health. Unavailable in the final duel."],
  saloon: [Wine, "Everyone living recovers one health."],
  draw: [Layers, "Draw # cards."],
  store: [ShoppingBag, "Reveal a card per living player. Take one each in turn."],
  panic: [HandCoins, "Take a card from someone at distance one."],
  strip: [Axe, "Discard a card belonging to another player."],
  gatling: [Zap, "Everyone else must dodge or lose one health."],
  raid: [Users, "Everyone else must spend a shot or lose one health."],
  duel: [Swords, "Trade shots until someone stops and loses one health."],
  mustang: [Footprints, "Other players see you one step farther away."],
  scope: [Telescope, "Other players are one step closer to you."],
  barrel: [CircleOff, "Make a chance check to dodge a shot."],
  jail: [Lock, "A failed chance check costs the next turn."],
  dynamite: [Bomb, "A bad chance check costs three health. Otherwise pass the fuse."],
  volcanic: [Zap, "Fire any number of shots at range one."],
  reach: [Target, "Set your weapon range to #."],
};
export function design(c: Card): [LucideIcon, string] {
  const [Icon, text] = designs[c.effect] ?? [Layers, c.effect];
  return [Icon, text.replace("#", String(c.power)).replace("1 accusation points", "1 accusation point")];
}
export function CardFace({ card }: { card: Card }) {
  const [Icon, text] = design(card);
  return (
    <>
      <span className={"engraving " + card.effect}>
        <i />
        <Icon size={36} />
      </span>
      <strong>{card.name}</strong>
      <small>{text}</small>
    </>
  );
}
const quadrants = [
  "M20 15.5H2.3C.1 3.6 12 -2 20 7.3Z",
  "M20 15.5H2.3C3.3 21.2 13.2 29.7 20 34Z",
  "M20 15.5H37.7C36.7 21.2 26.8 29.7 20 34Z",
  "M20 15.5H37.7C39.9 3.6 28 -2 20 7.3Z",
];
export function Hearts({ hp }: { hp: number }) {
  return (
    <span className="hearts" aria-label={hp + " health"} role="img">
      {Array.from({ length: Math.max(1, Math.ceil(hp / 4)) }, (_, k) => (
        <svg
          key={k}
          viewBox="0 0 40 36"
          aria-hidden="true"
          width="30"
          height="29"
          data-quarters={Math.max(0, Math.min(4, hp - 4 * k))}
        >
          {quadrants.map((d, q) => (
            <path key={q} d={d} fill={q + 4 * k < hp ? "#ff7966" : "#70392e"} />
          ))}
          <path d="M20 6.6V34M2.1 15.5H37.9" fill="none" stroke="#341e1b" strokeWidth="2" />
          <path
            d="M20 7.3C12 -2 .1 3.6 2.3 15.5C3.3 21.2 13.2 29.7 20 34C26.8 29.7 36.7 21.2 37.7 15.5C39.9 3.6 28 -2 20 7.3Z"
            fill="none"
            stroke="#ffc3ad"
            strokeWidth="1.6"
          />
        </svg>
      ))}
    </span>
  );
}
export function Trials({ names }: { names: (string | undefined)[] }) {
  return (
    <span className="trials">
      {names.map((name, i) => {
        const Icon =
          name?.toLowerCase() === "witch"
            ? Skull
            : name?.toLowerCase().includes("constable")
              ? Badge
              : Shield;
        return (
          <span key={i} className={name ? "up" : ""} aria-label={name ?? "Face down"} role="img">
            {name && <Icon size={13} strokeWidth={2.6} />}
          </span>
        );
      })}
    </span>
  );
}
