import {
  Anchor, Archive, Armchair, AudioLines, AudioWaveform, Axe, BadgeCheck, Bed, Bell, BellRing, Binoculars,
  Bird, Bomb, BookOpen, BowArrow, Boxes, BrickWall, Briefcase, Bug, Camera, Castle, ChessKnight, Church,
  ClipboardList, CloudLightning, Compass, Cross, Crosshair, Crown, Dices, DoorOpen, Drama, Ear, Eye, EyeOff,
  Feather, FileText, FileWarning, Flag, Flame, FlaskConical, Flower2, Footprints, Gavel, Gem, Ghost, Glasses,
  GraduationCap, HandHeart, Headphones, Heart, HeartPulse, Hourglass, House, IdCard, KeyRound, Lamp, Landmark,
  LifeBuoy, Lightbulb, Lock, Mail, Map, Megaphone, MessageCircle, Microscope, Moon, MoonStar, NotebookPen,
  Orbit, Package, PawPrint, PenTool, Quote, Radar, Recycle, RefreshCw, Route, Scale, ScanEye, Scissors,
  Scroll, ScrollText, Search, Shield, ShieldHalf, Ship, Shovel, Shuffle, Skull, Spade, Sparkles, Stamp, Star,
  Sword, Target, Tent, ThumbsDown, Tornado, Trees, Unlink, Vault, VenetianMask, Wallet, Waves, Wind, Wine,
  Wrench, Zap,
  CircleHelp, type LucideIcon,
} from "lucide-react";
import type { ComponentType } from "react";

// One symbol per catalog character, so no two cards in a lineup look alike.
export const symbols: Record<string, LucideIcon> = {
  oathkeeper: Scale, "standard-bearer": Flag, seer: Eye, oracle: Sparkles, lamplighter: Lamp,
  surveyor: Compass, archivist: Archive, "writ-bearer": FileText, vigilante: Crosshair, guardian: Shield,
  soldier: ShieldHalf, ferryman: Ship, locksmith: Lock, "second-chair": Armchair, tracker: Radar,
  courier: Mail, bellkeeper: BellRing, informant: MessageCircle, glassblower: Wine, wakekeeper: Flower2,
  villager: House, lookout: Binoculars, crosswind: Wind, "night-clerk": MoonStar, dissenter: ThumbsDown,
  cartographer: Map, "ash-regent": Flame, chamberlain: KeyRound, assassin: Sword, saboteur: Bomb,
  fixer: Wrench, minion: Bug, cardsharp: Spade, phantom: Ghost, counterfeiter: Stamp, mimic: AudioLines,
  veilwright: VenetianMask, smuggler: Package, forger: PenTool, eavesdropper: Ear, doorman: DoorOpen,
  tailor: Scissors, bookmaker: BookOpen, undertaker: Shovel, "last-word": Quote, judge: Gavel,
  advocate: Briefcase, pardoner: HandHeart, herald: Megaphone, coroner: Microscope, charmer: Heart,
  renegade: Tornado, detective: Search, sleuth: Footprints, tail: Route, "double-agent": Drama,
  wiretapper: Headphones, inspector: ScanEye, "special-prosecutor": FileWarning, kingmaker: Crown,
  opportunist: Hourglass, sleeper: Bed, insider: IdCard, usurper: Castle, chancellor: Landmark,
  censor: EyeOff, martyr: Cross, gambler: Dices, turncoat: Shuffle, pickpocket: Wallet, thief: Gem,
  strategist: ChessKnight, "fortune-teller": Orbit, recluse: Tent, scavenger: Bird, sniper: Target,
  survivor: LifeBuoy, executioner: Axe, improviser: Lightbulb, inheritor: ScrollText, gunslinger: Zap,
  quartermaster: Boxes, "last-witness": Camera, nightbinder: Moon, "watch-captain": Bell, deflector: Waves,
  inkreader: Feather, barrister: GraduationCap, "twin-scribe": NotebookPen, stonewall: BrickWall,
  "estate-keeper": Vault, echo: AudioWaveform, unbound: Unlink, "gallery-clerk": ClipboardList,
  recycler: Recycle, salvager: Anchor, magistrate: Scroll, augur: CloudLightning, examiner: Glasses,
  sanctuary: Church, medic: HeartPulse, hunter: Trees, wolf: PawPrint, marshal: Star, deputy: BadgeCheck,
  outlaw: Skull, "hedge-witch": FlaskConical, changeling: RefreshCw, cupid: BowArrow,
};
const painted = new Set(["seer", "oracle", "guardian", "tracker", "villager", "soldier",
  "assassin", "fixer", "phantom", "saboteur", "minion"]);

// Each world paints eleven roles. Every other character gets its own symbol in the same frame.
export function CharacterArt({ id, side, Portrait }: {
  id: string; side?: string; Portrait: ComponentType<{ role: string }>;
}) {
  const Symbol = symbols[id] ?? CircleHelp;
  return <span className={"character-art" + (side ? " side-" + side : "")} aria-hidden="true">
    {painted.has(id) ? <Portrait role={id[0].toUpperCase() + id.slice(1)} />
      : <span className="character-symbol"><Symbol strokeWidth={1.25} /></span>}
  </span>;
}
