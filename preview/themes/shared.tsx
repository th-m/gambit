import type { ComponentType, ReactNode } from "react";
import type { GameAction, View } from "../game";
export type ActionProps = { view: View; busy: boolean; onAction: (action: GameAction) => void };
export type StageProps = ActionProps & {
  controls: ReactNode; roster: ReactNode; history: ReactNode; roleCard: ReactNode;
  score: ReactNode; banner: ReactNode;
  // Players, world and invite. Present only before play, directly under the banner.
  lobby?: ReactNode;
};
export type World = {
  default: ComponentType<StageProps>;
  Ballot: ComponentType<ActionProps>;
  Disguise: ComponentType<{ slot: number }>;
  Portrait: ComponentType<{ role: string }>;
  characters: Record<string, {name:string;story:string}>;
};
