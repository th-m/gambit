import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { StageProps, ActionProps } from "../shared";
import intelligencer from "./art/intelligencer.svg?raw";
import confidant from "./art/confidant.svg?raw";
import rebel from "./art/rebel.svg?raw";
import assassin from "./art/assassin.svg?raw";
import bigBoss from "./art/big-boss.svg?raw";
import deepFake from "./art/deep-fake.svg?raw";
import secretAgent from "./art/secret-agent.svg?raw";
import agent from "./art/agent.svg?raw";
import sentinel from "./art/sentinel.svg?raw";
import wiretap from "./art/wiretap.svg?raw";
import courier from "./art/courier.svg?raw";
import "./spy.css";

export const characters: Record<string, { name: string; story: string }> = {
  Seer: {
    name: "Intelligencer",
    story: "A clerk on the night train kept a second timetable in the lining of his coat. It lists every stop where a passenger changed sides. Someone has cut one station out with a razor.",
  },
  Oracle: {
    name: "Confidant",
    story: "Two voices check in with her at midnight. Both know the countersign and both remember the song her mother sang on the platform. Last night they spoke at the same time.",
  },
  Guardian: {
    name: "Sentinel",
    story: "She once got a whole orchestra through a checkpoint by borrowing the conductor’s hat. These days she walks the route twice, once as the escort and once as the person waiting in ambush.",
  },
  Tracker: {
    name: "Wiretap",
    story: "She learned her trade under the floorboards of the exchange. Every night two rival stations test their lines with the same four notes. She can hear which pair are talking, even through the rain.",
  },
  Villager: {
    name: "Courier",
    story: "The youngest rider in the dispatch office knows which doormen will take a parcel after dark. He never opens a seal, but he keeps a careful count of who signs for each delivery.",
  },
  Soldier: {
    name: "Rebel",
    story: "The morning the station fell silent, he climbed the clock tower and read the news through a brass horn. There is still a warrant out for the horn.",
  },
  Assassin: {
    name: "Assassin",
    story: "He left the service with one photograph, taken through the rain on a train window. The face in the glass belongs to the only witness who can put him back on the platform that night.",
  },
  Fixer: {
    name: "Big Boss",
    story: "His medals came from two governments that have never recognized each other. When a job starts going wrong, one call from his private line can make the official report read like a triumph.",
  },
  Phantom: {
    name: "Deep Fake",
    story: "He spent a winter learning the little cough that interrupts the Intelligencer’s broadcasts. By spring even the man who taught him Morse was sending him the original dispatches.",
  },
  Saboteur: {
    name: "Secret Agent",
    story: "Her record is immaculate, right down to the commendation for saving the relay station. Only the electrician knows who loosened the wires, and his transfer came through yesterday.",
  },
  Minion: {
    name: "Agent",
    story: "He used to sweep the mailroom. Now every pouch bound for the border passes through his hands. On certain evenings a small brass key leaves his pocket and a dispatch never arrives.",
  },
};

const pictures: Record<string, string> = {
  Seer: intelligencer, Oracle: confidant, Guardian: sentinel, Tracker: wiretap,
  Villager: courier, Soldier: rebel, Assassin: assassin, Fixer: bigBoss,
  Phantom: deepFake, Saboteur: secretAgent, Minion: agent,
};

// Bundle the full set together. Individual role assignments must never appear in asset requests.
// Some browsers ignore page media preferences inside SVG images, so select a still at page level.
// Reuse at most two URLs per immutable portrait for the document's lifetime.
// This keeps megabytes of SVG paths out of repeated DOM snapshots and traces.
const photos = new Map<string, [string, string]>();
function FilePhoto({ art, className }: { art: string; className: string }) {
  if (!photos.has(art)) {
    const uri = (source: string) => URL.createObjectURL(new Blob([source], { type: "image/svg+xml" }));
    photos.set(art, [uri(art.replace(/<style>[\s\S]*?<\/style>/, "<style>.f2,.f3{opacity:0}</style>")), uri(art)]);
  }
  const [still, moving] = photos.get(art)!;
  return <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcSet={moving} />
    <img className={className} src={still} width="144" height="207" alt="" draggable={false} />
  </picture>;
}

export function Portrait({ role }: { role: string }) {
  if (!Object.hasOwn(pictures, role)) return null;
  return <FilePhoto className="spy-photo" art={pictures[role]} />;
}

// Equipment issued to a seat is independent of the player’s secret assignment.
const equipment = [
  <><path d="M5 13h7l3-5h10l3 5h7v19H5z"/><circle cx="20" cy="22" r="6"/><path d="M30 17h1"/></>,
  <><rect x="5" y="13" width="30" height="19" rx="3"/><path d="M14 13V8h12v5M5 20h30M12 19v4m16-4v4"/></>,
  <><path d="M10 16V6l22 5v6"/><rect x="5" y="16" width="30" height="16" rx="3"/><circle cx="15" cy="24" r="4"/><path d="M24 22h6m-6 5h6"/></>,
  <><path d="M5 10h30v21H5zM5 11l15 12 15-12M5 31l11-11m8 0 11 11"/></>,
  <><circle cx="17" cy="17" r="10"/><path d="m24 25 10 10M12 17q0-5 6-5"/></>,
  <><path d="M5 24l6-14h6v14m6 0V10h6l6 14M18 16h4"/><circle cx="11" cy="25" r="6"/><circle cx="29" cy="25" r="6"/></>,
  <><rect x="13" y="5" width="14" height="18" rx="7"/><path d="M8 17a12 12 0 0 0 24 0M20 29v6m-7 0h14M13 13h5m-5 5h5"/></>,
  <><circle cx="20" cy="22" r="12"/><path d="M17 5h6M20 5v5m10 4 3-4M20 15v8l-5 2"/></>,
  <><path d="M7 28V17a13 13 0 0 1 26 0v11M6 18h8v13H6zm20 0h8v13h-8zM26 31l-5 4h-5"/></>,
  <><path d="M7 19V9h26v10M7 27v5h26v-5M11 19v8m5-8v8m6-8v8m7-8v8M7 14h26"/><circle cx="20" cy="9" r="4"/></>,
  <><path d="M4 20a16 14 0 0 1 32 0q-4-4-8 0-4-4-8 0-4-4-8 0-4-4-8 0zM20 6V3m0 17v11q0 4 4 4t4-4"/></>,
  <><circle cx="12" cy="12" r="8"/><circle cx="11" cy="11" r="1.5"/><path d="m18 18 16 16M26 26l4-4m0 8 4-4"/></>,
  <><path d="M3 25q17 10 34 0M10 27l2-16q4-4 8-1 4-3 8 1l2 16M11 20q9 4 18 0"/></>,
  <><path d="M4 15v-2q0-6 6-6h20q6 0 6 6v3h-7v-4H11v4H4zM13 17 7 33h26l-6-16"/><circle cx="20" cy="25" r="4"/></>,
  <><circle cx="19" cy="19" r="14"/><circle cx="19" cy="11" r="3"/><circle cx="11" cy="19" r="3"/><circle cx="27" cy="19" r="3"/><circle cx="19" cy="27" r="3"/><path d="M19 33h17"/></>,
  <><rect x="7" y="17" width="26" height="18" rx="3"/><path d="M12 17v-4a8 8 0 0 1 16 0v4M20 24v5"/></>,
  <><path d="M4 17a16 13 0 0 1 32 0zM4 17l13 13m19-13L23 30M15 17l3 13m7-13-3 13M15 30h10v6H15z"/></>,
  <><path d="M7 9a17 17 0 0 0 23 22zM18 20l8-8M17 31l-3 5m-6 0h17"/><circle cx="28" cy="10" r="3"/></>,
  <><rect x="8" y="4" width="24" height="32" rx="3"/><circle cx="20" cy="16" r="7"/><path d="M13 16h14M20 9q-5 7 0 14 5-7 0-14M14 30h12"/></>,
  <><path d="m25 4 11 11-15 15-15 5 5-15zM21 8l11 11M6 35l10-10"/></>,
];

export function Disguise({ slot }: { slot: number }) {
  return <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">{equipment[slot - 1]}</svg>;
}

export function Ballot({ view, busy, onAction }: ActionProps) {
  const [key, setKey] = useState<boolean>();
  const still = useReducedMotion();
  if (!view.actions.includes("vote")) return null;
  const leader = view.phase === "leader";
  const options = leader || view.actions.includes("fail") ? [true, false] : [true];
  const command = (vote: boolean) => leader
    ? vote ? "Approve leader" : "Reject leader"
    : vote ? "Pass mission" : "Fail mission";
  return <div className="spy-relay">
    <div className="spy-printer" aria-hidden="true">
      <span className="spy-spool" />
      <div className="spy-slip">
        <motion.b key={busy ? "feed" : "ready"} initial={still || !busy ? false : {y: 28}} animate={{y: 0}} transition={{ duration: .18 }}>
          {busy ? "Transmitting" : key === undefined ? "Awaiting signal" : command(key)}
        </motion.b>
      </div>
      <span className="spy-spool" />
    </div>
    <div className="spy-keys">
      {options.map((vote) => <motion.button key={String(vote)} type="button" disabled={busy}
        className={vote ? "spy-yes" : "spy-no"}
        whileTap={still ? undefined : {y: 5}}
        onMouseEnter={() => setKey(vote)} onMouseLeave={() => setKey(undefined)}
        onFocus={() => setKey(vote)} onBlur={() => setKey(undefined)}
        onClick={() => {setKey(undefined); onAction({type: "vote", vote})}}>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
          <path d={vote ? "M2 9l5 5L16 4" : "M3 3l12 12M3 15L15 3"}/>
        </svg>
        {command(vote)}
      </motion.button>)}
    </div>
  </div>;
}

// A fixed cover illustration. No public visual is selected using private player state.
function Cover() {
  return <div className="spy-cover" aria-hidden="true">
    <svg className="spy-city" viewBox="0 0 740 300" preserveAspectRatio="xMidYMax slice">
      <circle cx="490" cy="166" r="143" fill="#eb533b"/>
      <path d="M463 30L45 280L710 129L300 234L446 51L377 297L725 206" fill="none" stroke="#f8c884" opacity=".32" />
      <path fill="#293951" d="M0 300l55-80h53v-67h34v41h42v-87h29v74h57V95h29V61h23v53h17v43h28v-40h60v109h74v-54h49v39h33v-80h36v39h21V40h34v139h20v-69h50v104h24v100z"/>
      <path fill="#141d30" d="M30 310V210h76v32h53V121h14V95h12v29h12v114h22v-53h57v61h54V120h33v64h38v87h65v-56h51v53h34V115h15V48h14v67h51v95h52v-73h18v-23h27v130h42v69z"/>
      <path d="M177 15v99m385-88v60m75-60v86m57-34v46M176 43l-88 82m91-82 108 72" stroke="#19283c" strokeWidth="3"/>
      <path stroke="#fbc05f" strokeWidth="4" strokeDasharray="6 9" opacity=".72"
        d="M94 226h9m60-77h33m-2 14h-30m5 36h22m39 4h35m12-91h30m-28 10h16m52 77h28m210-79h32m-37 16h37m20-66h26m-30 23h30m25 52h33m-38 25h32m-22 48h15"/>
      <g fill="#f8d45d"><circle cx="177" cy="16" r="4"/><circle cx="562" cy="26" r="3"/><circle cx="637" cy="26" r="3"/></g>
      <g className="spy-waves" stroke="#f8d45d" opacity=".5" fill="none"><circle cx="177" cy="16" r="20"/><circle cx="177" cy="16" r="34"/><circle cx="177" cy="16" r="49"/></g>
    </svg>
    <FilePhoto className="spy-left" art={intelligencer} />
    <FilePhoto className="spy-right" art={secretAgent} />
    <FilePhoto className="spy-center" art={wiretap} />
  </div>;
}

const transmissions = {
  lobby: "Open channel", leader: "Nomination", team: "Orders", mission: "In transit",
  final: "Last intercept", finished: "Declassified",
};

export default function Stage({view, controls, roster, history, roleCard, score, lobby, banner}: StageProps) {
  return <div className="spy-desk">
    <div className="spy-case">
      <div className="spy-mast">
        <span><i aria-hidden="true"/>Bureau of Signals</span>
        <span>{view.variantView && !view.winner ? view.variantView.phase : transmissions[view.phase]}</span>
      </div>
      <div className="spy-jacket">
        <Cover />
        {banner}
      </div>
      {lobby || score}
    </div>
    <div className="spy-files">
      <div className="spy-orders">
        {controls}
        {!lobby && roleCard}
        {history}
      </div>
      {roster}
    </div>
  </div>;
}
