import { createLucideIcon, type LucideIcon } from "lucide-react";

// The gaps between fingers and the cuff diamond are transparent, so the same
// hand works on a filled selection, a dark button and a tiny vote record.
function voteHand(name: string, down: boolean): LucideIcon {
  const transform = down ? "rotate(180 12 12)" : "";
  return createLucideIcon(name, [
    ["path", {
      key: "hand", transform, stroke: "none", fill: "currentColor", fillRule: "evenodd",
      d: "M7.5 10 9.7 7.7Q11.4 6 12 2.5C12.4.1 17 2.1 15.2 8H20" +
        "C22.6 8 22.9 10.8 20.9 11.3H17a.7.7 0 0 0 0 1.4h3.8" +
        "q1.4 1 .1 2H16.5a.7.7 0 0 0 0 1.4h3.8q.5 1.1-1 1.9H16" +
        "a.7.7 0 0 0 0 1.4h2.9Q18.5 21.4 16 21.4H12Q10 21.4 7.5 20Z" +
        "M1.5 10H6v11H1.5ZM3.75 13.4l1.6 2.2-1.6 2.2-1.6-2.2Z",
    }],
    ["path", {
      key: "rays", transform, strokeWidth: "1.5", d: "M6.3 2.4 7.4 4.6M2.2 5 4.4 6.3M18.8 2.4 17.6 4.6",
    }],
  ]);
}

export const ApproveMark = voteHand("approve-mark", false);
export const RejectMark = voteHand("reject-mark", true);

// Keep the check and eyes clear of the number overlaid on the lower right.
export const ExecuteMark: LucideIcon = createLucideIcon("execute-mark", [
  ["path", { key: "shield", d: "M12 2Q8 5 3.6 5.4v7.1Q3.6 18.8 12 22q8.4-3.2 8.4-9.5V5.4Q16 5 12 2Z" }],
  ["path", { key: "check", d: "m8.4 11.6 2.5 2.5 4.9-5" }],
]);

export const SabotageMark: LucideIcon = createLucideIcon("sabotage-mark", [
  ["path", {
    key: "skull",
    d: "M7 18 4.5 17l.7-2.1A8.4 8.4 0 1 1 18.8 14.9l.7 2.1-2.5 1v2.7Q17 22 15.6 22H8.4Q7 22 7 20.7Z",
  }],
  ["path", {
    key: "face", stroke: "none", fill: "currentColor",
    d: "M6.6 11.1a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6.8 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 14l1.6 3h-3.2Z",
  }],
]);
