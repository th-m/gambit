import { forwardRef } from "react";
import { Crown, createLucideIcon, type LucideIcon, type LucideProps } from "lucide-react";

// Keep the same silhouettes in the roster, vote, history and icon guide.
export const CaptainMark: LucideIcon = forwardRef<SVGSVGElement, LucideProps>(
  function CaptainMark(props, ref) {
    return <Crown ref={ref} fill="currentColor" fillOpacity={0.23} {...props} />;
  },
);

export const DeputyMark = createLucideIcon("deputy-mark", [
  ["path", {
    d: "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74" +
      " 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z",
    key: "rosette",
  }],
  ["path", {
    d: "M12 7Q13 11 17 12Q13 13 12 17Q11 13 7 12Q11 11 12 7Z",
    fill: "currentColor", stroke: "none", key: "spark",
  }],
]);

export { Star as MarshalMark } from "lucide-react";

// The elected Sheriff wears a six-point badge. The Marshal has a five-point star.
export const SheriffMark = createLucideIcon("sheriff-mark", [
  ["path", { d: "M12 1.8 15 7H21L18 12 21 17H15L12 22.2 9 17H3L6 12 3 7H9Z", key: "badge" }],
  ["circle", { cx: "12", cy: "12", r: "2", key: "center" }],
]);

// Cut details out of the ink so the card stock shows through at any size.
function trialFace(name: string, d: string): LucideIcon {
  return createLucideIcon(name, [
    ["path", { d, fill: "currentColor", stroke: "none", fillRule: "evenodd", key: "face" }],
  ]);
}

export const WitchMark = trialFace(
  "witch-mark",
  "M5.7 12.6 11 2 20 5 15 6 18.3 12.6Q16 13 14 13L12.5 11.2 11 13Q8 13 5.7 12.6Z" +
  "M4 16 4.8 14.3Q8 15 11 15L12.5 16.6 14 15Q17 15 19.2 14.3L20 16Q12 19 4 16Z" +
  "M1 17.3Q12 20.3 23 17.3V20Q12 23 1 20Z",
);

export const ConstableMark = trialFace(
  "constable-mark",
  "M12 1 15.1 7.9 22.9 8.7 17.1 13.9 18.7 21.9 12 18 5.3 21.9 6.9 13.9 1.1 8.7 8.9 7.9Z" +
  "M9.1 12.5a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0-5.8 0Z" +
  "M11 12.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0Z",
);

export const SafeMark = trialFace(
  "safe-mark",
  "M12 1.7Q16 5 22 5V11C22 16 18.6 20.4 12 23C5.4 20.4 2 16 2 11V5Q8 5 12 1.7Z" +
  "M6.4 12.8a1.3 1.3 0 0 1 2-1.8l2.1 2.2 5.5-6a1.3 1.3 0 0 1 2 1.8l-6.5 7a1.3 1.3 0 0 1-2 0Z",
);
