import { CircleHelp } from "lucide-react";
import type { ComponentType } from "react";
import type { SetupId } from "./setup-art";
import { castArt } from "./illustrations";
import { symbols } from "./character-symbols";

const painted = new Set(["seer", "oracle", "guardian", "tracker", "villager", "soldier",
  "assassin", "fixer", "phantom", "saboteur", "minion"]);

// Public occupations are scoped to their ruleset. Never substitute a
// private masquerade portrait for an unrelated public character.
export function CharacterArt({ id, side, Portrait, mode }: {
  id: string; side?: string; Portrait?: ComponentType<{ role: string }>; mode?: SetupId;
}) {
  const Symbol = symbols[id] ?? CircleHelp;
  const painting = castArt(mode, id);
  const themed = mode !== "hearing" && mode !== "marshal" && painted.has(id);
  return <span className={"character-art" + (side ? " side-" + side : "")} aria-hidden="true">
    {painting ?? (themed && Portrait ? <Portrait role={id[0].toUpperCase() + id.slice(1)} />
      : <span className="character-symbol"><Symbol strokeWidth={1.25} /></span>)}
  </span>;
}
