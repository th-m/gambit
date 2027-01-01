import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Anchor, Check, X } from "lucide-react";
import type { ActionProps, StageProps } from "../shared";
import { sheet, extras } from "./art";
import "./bay.css";

export const characters: Record<string, { name: string; story: string }> = {
  Seer: {
    name: "Captain Rowan Redcoat",
    story: "Rowan was halfway up the lighthouse stairs when the lamp went out. In the last sweep of its beam the fox counted every boat slipping out of the smugglers’ cove. One slipped under the pier.",
  },
  Oracle: {
    name: "Pip Longshore",
    story: "Pip runs the little post office in a hollow beneath the quay. This morning the rabbit found two letters signed by the lighthouse witness, each with a different account of the night. Both smelled of lamp oil.",
  },
  Guardian: {
    name: "Mabel Drift",
    story: "Once, in a winter gale, Mabel swam the length of the bay with a lifeline between her teeth. The old otter keeps a coil beneath her yellow coat, just long enough to reach one sailor in trouble.",
  },
  Tracker: {
    name: "Kit Kittiwake",
    story: "From the roof of the fish market, Kit saw two wakes cross in the dark. One ran toward the rescue bell and the other toward the smugglers’ cove. The gull can still draw their curves in spilled salt.",
  },
  Villager: {
    name: "Maple Patterpaw",
    story: "Maple sells hot chestnuts in paper cones to the night watch. The squirrel keeps the empty cones from important evenings. Scribbled on each greasy fold is a promise somebody made down at the docks.",
  },
  Soldier: {
    name: "Barnaby Keel",
    story: "Barnaby held the old sea gate shut through the highest tide in living memory. The badger still walks its length every dawn, hammering loose nails back into place and whistling the harbor watch awake.",
  },
  Assassin: {
    name: "Saffron Silk",
    story: "Saffron was halfway through a saucer of cream when a silver coin rolled under the door. Wrapped around it was the order to silence the lighthouse witness. The cat has spent all morning asking who takes the stairs two at a time.",
  },
  Fixer: {
    name: "Commodore Brine",
    story: "Every skipper remembers the day Brine towed the mail fleet through the fog. The seal still has one favor left to call in. A safe crossing under his flag would make the smugglers look like heroes.",
  },
  Phantom: {
    name: "Professor Finchglass",
    story: "A retired owl with a cabinet full of borrowed spectacles, Finchglass spent the night practicing the captain’s signature. By daybreak even the postmaster had sent the professor a thank-you note meant for the fox.",
  },
  Saboteur: {
    name: "Rufus Ravel",
    story: "Rufus won a blue ribbon for the neatest knots in Bramble Bay. Ask the raccoon to show you his favorite and he’ll tie a perfect bowline. Give it a soak in salt water and it comes apart like sugar.",
  },
  Minion: {
    name: "Nell Halfpint",
    story: "Nell carries the weather reports across the bay tucked under a yellow hat. On days when the smugglers pay in fresh sprats, the puffin delivers yesterday’s forecast and takes the long way home.",
  },
};

// The upper 515 / 1254 of the harbor sheet is scenery. The portraits beneath
// are four across, followed by three more on the lowest row of the shared art.
const crew = ["Seer", "Oracle", "Guardian", "Tracker", "Soldier", "Assassin", "Phantom", "Saboteur", "Minion", "Fixer", "Villager"];

export function Portrait({ role }: {role: string}) {
  const index = crew.indexOf(role);
  if (index < 0) return null;
  const extra = index >= 8;
  const x = extra ? (index - 8) * 50 : index % 4 * 100 / 3;
  const y = extra ? 100 : index < 4 ? 56.75 : 95.8;
  return <span className="bay-sailor" aria-hidden="true" style={{
    backgroundImage: `url(${extra ? extras : sheet})`,
    backgroundSize: extra ? "300% auto" : "400% auto",
    backgroundPosition: `${x}% ${y}%`,
  }} />;
}

// Each seat keeps its own silhouette and pennant, independent of the secret cast.
const fleet = [
  <><path d="M32 49V5l-15 4 15 4" fill="#cc3523"/><path d="M29 15Q12 29 9 42l20-1Z" fill="#ef5840"/><path d="M35 15q14 13 20 28l-20-3Z" fill="#fff8ce"/><path d="M6 45q25 4 52-2l-9 11H16Z" fill="#b73328"/><path d="M14 49q16 3 36-1" stroke="#ffe6aa"/></>,
  <><path d="M18 29V13h9v16" fill="#ce492d"/><path d="M16 12h13v4H16Z" fill="#193e4d"/><path d="M12 44V29h16V19h17l2 24" fill="#ffcf6c"/><path d="M25 19h23M33 25h7v7h-7Z" fill="#32788a"/><path d="M6 39q22 4 52-3l-6 16-34 2Z" fill="#246e95"/><circle cx="19" cy="44" r="5" fill="#fff3cf"/><circle cx="43" cy="43" r="5" fill="#fff3cf"/></>,
  <><path d="M29 47V7M14 16h31"/><path d="M12 17h35q-4 9 0 21H12q5-10 0-21Z" fill="#fffbdf"/><path d="M20 18q3 9-1 19M30 18v19M40 18q-2 8 0 19" strokeWidth="5" stroke="#27765b"/><path d="M5 40q25 9 54-3l-9 15-32 2Z" fill="#1e7856"/></>,
  <><path d="M10 44l4-16h31l9 17" fill="#dd623c"/><path d="M21 29q0-11 5-14h11l2 14Z" fill="#913f31"/><path d="M10 28h39M24 15h15"/><path d="M6 42h52l-8 11H14Z" fill="#f6b52f"/><circle cx="29" cy="43" r="12" fill="#ba3d2a"/><path d="M18 43h22M29 32v21M21 35l16 16M21 51l16-16" stroke="#ffdc8c"/></>,
  <><path d="M39 46V5l12 5-12 3" fill="#f8932f"/><path d="M35 11Q3 24 8 42q12-8 27-4Z" fill="#904474"/><path d="M32 20Q20 25 15 34" stroke="#ffe9b8"/><path d="M42 20l13 21-12-2Z" fill="#fff6d5"/><path d="M5 46q29 1 53-6l-7 12H15Z" fill="#783e63"/></>,
  <><path d="M29 29V10m-8 0h17"/><path d="M9 42q8-19 26-18t19 23Q27 66 9 42Z" fill="#ffc23d"/><path d="M12 37 5 32v15l8-4" fill="#e2542f"/><circle cx="39" cy="35" r="6" fill="#36859b"/><circle cx="23" cy="37" r="4" fill="#36859b"/><path d="M21 47q12 3 20-1" stroke="#fff2c7"/></>,
  <><path d="M16 45V10l12 6-12 2M44 44V5l12 5-12 3" fill="#dc5d3a"/><path d="M19 21q12 7 17 17H19ZM41 13v24H23Z" fill="#f9efd3"/><path d="M4 39q28 12 55 0l-9 15H14Z" fill="#85462f"/><path d="M18 48h28" stroke="#ffc343"/></>,
  <><path d="M18 42V27q0-11 10-11h9q10 0 10 11v15" fill="#fff6d7"/><path d="M13 26q17-15 38 0Z" fill="#26777e"/><path d="M25 30v7m8-7v7m8-7v7"/><path d="M5 38q23 5 53 0l-4 15H12Z" fill="#229594"/><path d="M12 44h41" stroke="#ffe194"/></>,
  <><path d="M14 46V8m-5 2h10"/><path d="M16 13 48 31l-33 9Z" fill="#ff982d"/><path d="M23 23 34 30l-11 2Z" fill="#fff4cf"/><path d="M7 43q30 6 47-9 8-5 4-11l-5 1" strokeWidth="4"/><path d="M6 42q29 8 51-6l-9 16H15Z" fill="#b04b24"/></>,
  <><path d="M6 40h53L47 53H14Z" fill="#324684"/><path d="M15 39 29 23h13l6 16" fill="#f9eecc"/><path d="M24 24h21M35 23V9l-11 5 11 2" fill="#cc3627"/><path d="M32 31h7" strokeWidth="5"/><path d="M12 45h39" stroke="#99c9de"/></>,
  <><path d="M31 40V8"/><path d="M31 10 51 14v18l-20-3Z" fill="#e9f0d8"/><path d="m37 17 8 8m0-8-8 7" stroke="#b5402c"/><path d="M12 29h11v11H12Z" fill="#e0b060"/><path d="m12 29 11 11"/><rect x="8" y="45" width="13" height="9" rx="3" fill="#cf6a34"/><rect x="26" y="45" width="13" height="9" rx="3" fill="#cf6a34"/><rect x="44" y="45" width="13" height="9" rx="3" fill="#cf6a34"/><path d="M5 40h54v6H5Z" fill="#b98247"/><path d="M19 40v6m13-6v6m13-6v6"/></>,
  <><path d="M24 37V23q8-10 18 0v14" fill="#c23f4f"/><path d="M28 27q5-4 10 0" stroke="#ffd98a"/><path d="M6 22q3 22 18 27h20q13-4 15-24l-6-2q0 9-9 12H23Q12 33 11 20Z" fill="#3a4068"/><path d="M19 43h28" stroke="#ffd35c"/><path d="M52 7 33 54" stroke="#a8753c" strokeWidth="3"/><circle cx="9" cy="18" r="3.5" fill="#ffd35c"/></>,
  <><path d="m24 41 4-23h8l4 23" fill="#fff8e4"/><path d="m27 25 10 8m0-8-11 8"/><path d="M27 10h10v8H27Z" fill="#ffd84f"/><path d="M25 10q7-8 14 0Z" fill="#b8352c"/><path d="m21 11-8-3m7 7-8 2m31-6 8-3m-7 7 8 2" stroke="#e08a12"/><path d="M6 40h52l-7 13H14Z" fill="#c8392f"/><path d="M13 46h38" stroke="#fff3d2" strokeWidth="3"/></>,
  <><path d="M12 13 5 16l7 2" fill="#f08a2c"/><path d="M12 14q0-10 9-9 10 2 7 13-4 9 0 15h18q9-1 12-10 5 19-8 29H21Q9 47 15 32q5-7 5-13 0-5-4-4Z" fill="#fffaf0"/><path d="M27 40q11-13 25-8-5 13-19 13Z" fill="#c9dbe4"/><path d="m35 38 11-3M20 10h.5"/><path d="M24 24h5" stroke="#d6503a" strokeWidth="4"/></>,
  <><path d="M32 3q18 0 18 15 0 9-10 16H24q-10-7-10-16Q14 3 32 3Z" fill="#4fa3bd"/><path d="M32 3q8 4 8 15 0 9-4 16h-8q-4-7-4-16 0-11 8-15Z" fill="#fff1c9"/><path d="m25 34-5 9m19-9 5 9"/><path d="M12 42h40l-7 12H19Z" fill="#b4693a"/><path d="M17 48h30" stroke="#ffd98a"/></>,
  <><path d="M32 40V6"/><path d="M18 9h28q3 11-2 22H20q-5-11-2-22Z" fill="#7d3b74"/><path d="m32 12 7 8-7 8-7-8Z" fill="#ffd35c"/><path d="M8 24q-5 0-6-6 5-7 11-2 2 4-1 9 0 11 7 13h26q8-3 7-14-1-6 7-8 1 5-1 8 2 22-11 29H18Q5 45 8 24Z" fill="#a0632f"/><circle cx="20" cy="45" r="4.5" fill="#d6503a"/><circle cx="32" cy="46" r="4.5" fill="#f9eecc"/><circle cx="44" cy="45" r="4.5" fill="#36859b"/></>,
  <><path d="m18 42 15-27 14 27Z" fill="#7cab53"/><path d="m33 15-6 27h12Z" fill="#35553a"/><path d="m53 14-7 30"/><path d="M52 3h5l1 10-5 2q-4-6-1-12Z" fill="#d85b35"/><path d="M3 31q5 8 13 8h33q8 0 12-8 1 18-14 22H17Q2 49 3 31Z" fill="#d9b06a"/><path d="M12 46h40" stroke="#8a3f25" strokeDasharray="4 5"/></>,
  <><path d="M35 33V12"/><path d="M17 17Q20 3 35 3t18 14q-5-4-9 0-5-4-9 0-5-4-9 0-4-4-9 0Z" fill="#e0567f"/><path d="M35 3q-7 5-9 14 4-4 9 0 4-4 9 0-2-9-9-14Z" fill="#fff6d7"/><circle cx="21" cy="28" r="4" fill="#bfe8f2"/><circle cx="14" cy="27" r="5" fill="#dff6fa"/><path d="M8 33h48q0 20-12 21H20Q8 53 8 33Z" fill="#fbfdfb"/><path d="M5 33h54" strokeWidth="4" stroke="#c98a2b"/><path d="M17 41q2 6 6 7" stroke="#9fc3cc"/></>,
  <><path d="M12 31 4 19v17Z" fill="#8c2f2a"/><path d="M11 31q4-8 15-8h15q13 1 17 11-7 7-19 7H20q-9-2-9-10Z" fill="#d6503a"/><path d="M34 23h8l5 7H34Z" fill="#bfe8f2"/><path d="m20 15 4 15m18-15-3 15"/><path d="M9 10h46v6H9Z" fill="#e7b73c"/><path d="m22 41-3 6m21-6 4 6"/><path d="M9 47h47q0 7-9 7H17q-7 0-8-7Z" fill="#f6efd8"/><path d="M60 25v18" strokeWidth="3.5"/></>,
  <><path d="M24 42V5m20 37V12"/><path d="M24 7Q7 12 5 34l21 3q5-15-2-30Z" fill="#c4372c"/><path d="m13 15 13 1M8 24l19 2" stroke="#ffd98a"/><path d="M44 14Q34 20 33 35l18 1q0-13-7-22Z" fill="#f0a63a"/><path d="m36 25 13 1" stroke="#8c3a1e"/><path d="M4 37q10 5 24 5h17q9-1 13-9l2 9-9 12H15Z" fill="#6b4331"/><path d="M15 47h34" stroke="#ffd35c"/></>,
];

export function Disguise({ slot }: {slot: number}) {
  return <svg className="bay-ship" viewBox="0 0 64 64" width={64} height={64} fill="none" aria-hidden="true"
    stroke="#293938" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    {fleet[slot - 1]}
    <path d="M5 55q6 4 13 0 7 5 14 0 8 5 15 0 6 4 12 0" stroke="#258087" strokeWidth="3"/>
  </svg>;
}

export function Ballot({ view, busy, onAction }: ActionProps) {
  const [sent, setSent] = useState<boolean>();
  const still = useReducedMotion();
  if (!view.actions.includes("vote")) return null;
  const leader = view.phase === "leader";
  const choices = leader || view.actions.includes("fail") ? [true, false] : [true];
  return <div className="bay-mail" role="group" aria-label="Send a ballot">
    {choices.map(vote => {
      const label = leader ? vote ? "Approve leader" : "Reject leader" : vote ? "Pass mission" : "Fail mission";
      const Mark = vote ? Check : X;
      return <motion.button key={label} type="button" className={vote ? "bay-letter" : "bay-letter bay-red"}
        disabled={busy} whileHover={still || busy ? undefined : { y: -4 }}
        whileTap={still ? undefined : { scale: .95 }} onClick={() => {
          setSent(vote);
          onAction({ type: "vote", vote });
        }}>
        <span className="bay-envelope" aria-hidden="true">
          <motion.span className="bay-seal" initial={false}
            animate={still || !(busy && sent === vote) ? { scale: 1 } : { scale: [1.4, .86, 1] }}
            transition={{duration: .22}}><Mark size={24} strokeWidth={3} /></motion.span>
        </span>
        {label}
      </motion.button>;
    })}
  </div>;
}

export default function Stage({ view, controls, roster, history, roleCard, score, lobby, banner }: StageProps) {
  const ended = view.phase === "finished";
  return <div className={`bay-table bay-${view.phase}`}>
    <div className="bay-mast">
      <span className="bay-title"><Anchor aria-hidden="true" />Bramble Bay</span>
      {score}{roleCard}
    </div>
    <div className="bay-inlet">
      <div className="bay-scene" aria-hidden="true" style={{ backgroundImage: `url(${sheet})` }}>
        <i className="bay-light" />
      </div>
      {banner}
      {!ended && roster}
    </div>
    {lobby}
    <div className="bay-quay">
      {controls}
      {history}
    </div>
    {ended && roster}
  </div>;
}
