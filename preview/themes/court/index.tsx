import type { CSSProperties } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { ActionProps, StageProps } from "../shared";
import { sheet } from "./art";
import "./court.css";

export { Disguise } from "./masks";
export { Portrait, characters } from "./characters";

function Fleuron() {
  return (
    <svg className="court-fleuron" viewBox="0 0 200 18" fill="none" stroke="currentColor" aria-hidden="true">
      <path d="M0 9H70L77 5L84 9L77 13L70 9M84 9H92L100 1L108 9H116L123 5L130 9H200M130 9L123 13L116 9M92 9L100 17L108 9" />
      <path d="M95 9L100 4L105 9L100 14Z" fill="currentColor" />
    </svg>
  );
}

// A single press seals the letter. Keyboard and pointer users submit the same
// action without a timed gesture or a second, local source of ballot state.
export function Ballot({ view, busy, onAction }: ActionProps) {
  const election = view.phase === "leader";
  if (!view.actions.includes("vote") || (!election && view.phase !== "mission")) return null;
  const votes = election || view.actions.includes("fail") ? [true, false] : [true];
  return <div className="court-ballots" role="group" aria-label={election ? "Leader ballot" : "Secret mission ballot"}>
    {votes.map(vote => (
      <button type="button" key={String(vote)} className={vote ? "court-letter" : "court-letter dissent"}
        disabled={busy} onClick={() => onAction({ type: "vote", vote })}>
        <span className="court-envelope" aria-hidden="true">
          <span className="court-flap" />
          <span className="court-wax">
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="24" cy="24" r="21" strokeWidth="1" />
              <circle cx="24" cy="24" r="18" strokeWidth="1.5" strokeDasharray="0.5 3.2" />
              <path d={vote ? "M13 24L21 31 35 16" : "M15 15L33 33M33 15L15 33"} strokeWidth="4" />
            </svg>
          </span>
        </span>
        <span>{election ? (vote ? "Approve leader" : "Reject leader") : (vote ? "Pass mission" : "Fail mission")}</span>
      </button>
    ))}
  </div>;
}

export default function Stage({ view, score, invite, roleCard, banner, roster, controls, history }: StageProps) {
  const reduce = useReducedMotion();
  const lobby = view.phase === "lobby";
  return (
    <div className="court-stage" data-moment={view.phase} data-outcome={view.winner}
      style={{ "--court-size": view.size, "--court-rows": Math.ceil(view.size / 2) } as CSSProperties}>
      <div className="court-scene" aria-hidden="true" style={{ backgroundImage: `url("${sheet}")` }}>
        <div className="court-candlelight" />
      </div>
      <div className="court-rail">
        {lobby ? invite : score}
        {roleCard}
      </div>
      <div className="court-title">
        <p className="court-name">The <em>Velvet</em> Court</p>
        {banner}
        <Fleuron />
      </div>
      {!view.variantView && roster}
      <motion.div className="court-ledger" key={view.phase} initial={reduce ? false : { opacity: 0.6, y: 6 }}
        animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.24 }}>
        {controls}
      </motion.div>
      {view.variantView && roster}
      {history}
    </div>
  );
}
