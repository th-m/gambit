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
  ShieldOff,
  Scale,
  Axe,
  type LucideIcon,
} from "lucide-react";
import { cardArt, landscapes } from "./illustrations";
import { WitchMark, ConstableMark, SafeMark } from "./office-art";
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
export function Backdrop({ id, full = false }: { id: SetupId; full?: boolean }) {
  // The top strip of the existing cast paintings is a full-resolution scene.
  // Clip above the portrait rows even when a tall phone header needs a crop.
  const sheet = full && landscapes[id];
  return (
    <span className={"option-art landscape scene-" + id} aria-hidden="true">
      {id === "classic" ? (
        [left, center, right].map((url) => <img src={url} key={url} alt="" />)
      ) : sheet ? (
        <svg viewBox="0 0 1254 490" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
          <image href={sheet} width="1254" height="1254" />
        </svg>
      ) : (
        <img src={backgrounds[id]} alt="" />
      )}
    </span>
  );
}

const designs: Record<string, [LucideIcon, string]> = {
  accuse: [ScrollText, "Add # accusation points toward a trial reveal."],
  alibi: [Feather, "Remove whole accusation cards worth up to three printed points."],
  arson: [Flame, "Burn another player’s hand."],
  curse: [ShieldOff, "Remove an attachment such as Black Cat or Safe house."],
  robbery: [HandCoins, "Give another player’s hand to someone else."],
  scapegoat: [ArrowRightLeft, "Move accusations, Stocks and attachments to a third player."],
  stocks: [Lock, "The target skips their next turn."],
  asylum: [House, "Protect this player from the Witches at night."],
  matchmaker: [HeartHandshake, "The paired players share their fate when one dies."],
  piety: [Church, "Double the points needed to reveal a trial card."],
  cat: [Cat, "A hidden trial card is exposed when Conspiracy strikes."],
  conspiracy: [Eye, "Resolve Black Cat, then take one hidden trial from the player to your left."],
  night: [Moon, "Everyone decides whether to reveal a safe card as the Witches hunt."],
  attack: [Crosshair, "Fire at someone within weapon range. An unanswered hit costs one health."],
  shield: [Shield, "Play in response to dodge a shot."],
  heal: [Bandage, "Restore one health with at least three players alive."],
  saloon: [Wine, "Everyone living recovers one health."],
  draw: [Layers, "Draw # cards."],
  store: [ShoppingBag, "Reveal a card per living player. Take one each in turn."],
  panic: [HandCoins, "At distance one, take chosen gear or a random hand card."],
  strip: [Axe, "Discard another player's chosen gear or random hand card."],
  gatling: [Zap, "Everyone else must dodge or lose one health."],
  raid: [Users, "Everyone else must spend a shot or lose one health."],
  duel: [Swords, "Trade shots until someone stops and loses one health."],
  mustang: [Footprints, "Other players see you one step farther away."],
  scope: [Telescope, "Other players are one step closer to you."],
  barrel: [CircleOff, "Draw for cover. A heart gives one dodge."],
  jail: [Lock, "Skip the next turn unless you draw a heart. The Marshal is immune."],
  dynamite: [Bomb, "Lose three health on 2–9 of spades. Otherwise pass the fuse."],
  volcanic: [Zap, "Fire any number of shots at range one."],
  reach: [Target, "Set your weapon range to #."],
};
export function design(c: Card): [LucideIcon, string] {
  const [Icon, text] = designs[c.effect] ?? [Layers, c.effect];
  return [Icon, text.replace("#", String(c.power)).replace("1 accusation points", "1 accusation point")];
}
export function CardFace({ card }: { card: Card }) {
  const [Icon, text] = design(card);
  const art = cardArt(card);
  return (
    <>
      <span className={"engraving " + card.effect}>
        {art ?? <Icon size={36} />}
        <span className="card-stamp" aria-hidden="true">
          <Icon size={15} />
          {["accuse", "draw", "reach"].includes(card.effect) && <b>{card.power}</b>}
        </span>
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
        const kind = name === "Witch" ? "witch" : name === "Constable" ? "constable" : "safe";
        const Icon = kind === "witch" ? WitchMark : kind === "constable" ? ConstableMark : SafeMark;
        return (
          <span key={i} className={name ? "up " + kind : ""} aria-label={name === "Not a Witch" ? "Not guilty" : name ?? "Face down"} role="img">
            {name && <Icon size={13} strokeWidth={2.6} />}
          </span>
        );
      })}
    </span>
  );
}
