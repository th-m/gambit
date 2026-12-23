import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { ActionProps, StageProps } from "../shared";
import { sheet } from "./art";
import "./orbit.css";

export { Disguise } from "./helmets";
export { characters, Portrait } from "./characters";

const letters = {
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  A: [14, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  R: [30, 17, 17, 30, 20, 18, 17],
};
const logo = Array.from("DEADAIR").flatMap((letter, index) =>
  letters[letter as keyof typeof letters].flatMap((row, y) =>
    Array.from({length: 5}, (_, x) => (row & (16 >> x))
      ? `M${index * 6 + (index >= 4 ? 2 : 0) + x} ${y}h1v1h-1Z` : "")
  )
).join("");

function useRadio() {
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  useEffect(() => () => { void audio.current?.close(); }, []);
  function transmit(chord = false) {
    // Always use the same cue for both choices. Audio must never identify a vote.
    try {
      const ctx = audio.current ??= new AudioContext();
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      (chord ? [220, 329.63, 659.25] : [329.63]).forEach((hz, index) => {
        const start = ctx.currentTime + index * 0.09;
        const wave = ctx.createOscillator();
        const gain = ctx.createGain();
        wave.type = "square";
        wave.frequency.value = hz;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.024, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.112);
        wave.connect(gain).connect(ctx.destination);
        wave.start(start);
        wave.stop(start + 0.13);
      });
    } catch {
      setSound(false);
    }
  }
  return { sound, transmit, toggle() {
    setSound(!sound);
    if (!sound) transmit(true);
  } };
}

export function Ballot({ view, busy, onAction }: ActionProps) {
  const election = view.phase === "leader";
  if (!view.actions.includes("vote") || (!election && view.phase !== "mission")) return null;
  const choices = election || view.actions.includes("fail") ? [true, false] : [true];
  return <div className="orbit-ballot" role="group" aria-label={election ? "Leader ballot" : "Secret mission ballot"}>
    {choices.map(vote => <button key={String(vote)} type="button" className={vote ? "orbit-send" : "orbit-send veto"}
      disabled={busy} onClick={() => onAction({ type: "vote", vote })}>
      <svg aria-hidden="true" viewBox="0 0 130 32" fill="none" stroke="currentColor" strokeWidth="2" shapeRendering="crispEdges">
        <path d="M1 5V1H6M124 1H129V5M1 27V31H6M124 31H129V27" opacity=".7"/>
        <path className="orbit-pulse" d="M2 16H14V11H18V21H21V16H26V6H30V26H35V12H38V16H48M82 16H89V22H94V9H98V27H102V5H106V17H111V13H115V16H128"/>
        <path strokeWidth="4" d={vote ? "M54 15L62 23L76 9" : "M57 8L73 24M73 8L57 24"}/>
      </svg>
      {election ? (vote ? "Approve leader" : "Reject leader") : (vote ? "Pass mission" : "Fail mission")}
    </button>)}
  </div>;
}

export default function Stage({ view, score, lobby, roleCard, banner, roster, controls, history }: StageProps) {
  const { sound, transmit, toggle } = useRadio();
  const reduce = useReducedMotion();
  const relay = String(view.round).padStart(2, "0");
  const signal = view.variantView && !view.winner ? `Relay ${relay} · ${view.variantView.phase}`
    : view.winner === "draw" ? "Signal held" : {
    lobby: "Linnet · Distress call",
    leader: `Relay ${relay} · Hailing crew`,
    team: `Relay ${relay} · Repair detail`,
    mission: "Linnet · Crew deployed",
    final: "Linnet · Last transmission",
    finished: view.winner === "good" ? "Signal restored" : "Signal lost",
  }[view.phase];
  return <div className="orbit-stage" data-phase={view.phase} data-outcome={view.winner}
    onClickCapture={event => {
      if (!sound || !(event.target instanceof Element)) return;
      if (event.target.closest("button:not(.orbit-sound):enabled, summary")) {
        transmit(!!event.target.closest(".orbit-send, .button-primary"));
      }
    }}
    onKeyDown={event => {
      if (event.key !== "Escape") return;
      const details = event.currentTarget.querySelector<HTMLDetailsElement>(".role-card[open]");
      if (details) {
        details.open = false;
        details.querySelector("summary")?.focus();
      }
    }}>
    <div className="orbit-bar">
      <span className="orbit-comms" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path fillRule="evenodd" d="M9 1H15V5H20V8H23V17H19V20H15V23H9V20H5V17H1V8H4V5H9ZM11 3V7H6V10H3V15H7V18H11V21H13V18H17V15H21V10H18V7H13V3Z"/>
          <path d="M7 11H10V14H7ZM14 11H17V14H14Z"/>
        </svg>
        <span>COMMS</span>
      </span>
      {score}
      <button className="orbit-sound" type="button" onClick={toggle} aria-pressed={sound} aria-label="Sound effects" title="Sound effects">
        {sound ? <Volume2 aria-hidden="true" size={18}/> : <VolumeX aria-hidden="true" size={18}/>}
      </button>
      {roleCard}
    </div>
    <div className="orbit-deck">
      <div className="orbit-station">
        <div className="orbit-heading">
          <svg className="orbit-logo" role="img" aria-label="Dead Air" viewBox="0 0 43 7" shapeRendering="crispEdges">
            <path d={logo} fill="currentColor"/>
          </svg>
          {banner}
        </div>
        <div className="orbit-scope">
          <div className="orbit-scene" role="img" aria-label="A battered salvage ship crosses the face of a red planet."
            style={{ backgroundImage: `url("${sheet}")` }}>
            {!reduce && <motion.span className="orbit-scan" key={view.phase} aria-hidden="true"
              initial={{top: "-12%"}} animate={{top: "105%"}} transition={{ duration: 0.72, ease: "linear" }}/>}
          </div>
          <div className="orbit-band"><i aria-hidden="true"/>{signal}</div>
        </div>
        {lobby}
        {!lobby && controls}
      </div>
      {roster}
      {lobby && controls}
    </div>
    {history}
  </div>;
}
