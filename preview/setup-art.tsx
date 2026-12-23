import type { ReactNode } from "react";
import type { VariantConfig } from "./game";

export type SetupId = VariantConfig["mode"] | "classic";

// Drawn to the same 288 × 116 frame as the painted world pictures.
const scenes: Record<SetupId, ReactNode> = {
  classic: <>
    <defs>
      <radialGradient id="setup-felt" cx=".5" cy=".35" r=".8"><stop stopColor="#3f7257" /><stop offset="1" stopColor="#102b24" /></radialGradient>
    </defs>
    <path fill="url(#setup-felt)" d="M0 0h288v116H0z" />
    <ellipse cx="144" cy="132" rx="172" ry="66" fill="none" stroke="#c9a45c" strokeWidth="2" opacity=".55" />
    <ellipse cx="144" cy="132" rx="160" ry="57" fill="none" stroke="#c9a45c" opacity=".35" />
    {[-30, -15, 0, 15, 30].map((turn, i) => <g key={turn} transform={`rotate(${turn} 144 190)`}>
      <rect x="120" y="22" width="48" height="72" rx="5" fill={i === 2 ? "#f6e8c8" : "#7c2430"} stroke={i === 2 ? "#b88a3d" : "#e0b768"} strokeWidth="1.5" />
      {i === 2 ? <>
        <path d="M130 62v-17l7 7 7-12 7 12 7-7v17z" fill="#a02b35" />
        <path d="M130 66h28v4h-28z" fill="#a02b35" />
        <circle cx="144" cy="37" r="2.4" fill="#a02b35" />
      </> : <path d="M144 38l12 20-12 20-12-20zM144 47l6 11-6 11-6-11z" fill="none" stroke="#e0b768" strokeWidth="1.3" />}
    </g>)}
    <g fill="#e6bd62" stroke="#7b5720"><circle cx="46" cy="92" r="9" /><circle cx="60" cy="100" r="9" /><circle cx="238" cy="95" r="9" /></g>
  </>,
  mission: <>
    <defs>
      <linearGradient id="setup-night" x2="0" y2="1"><stop stopColor="#0c1c3a" /><stop offset="1" stopColor="#35658a" /></linearGradient>
      <radialGradient id="setup-lantern"><stop stopColor="#ffd98a" /><stop offset="1" stopColor="#ffb547" stopOpacity="0" /></radialGradient>
    </defs>
    <path fill="url(#setup-night)" d="M0 0h288v116H0z" />
    <circle cx="224" cy="28" r="14" fill="#f5ecd0" />
    <g fill="#e6efff"><circle cx="30" cy="18" r="1.2" /><circle cx="72" cy="30" r="1" /><circle cx="112" cy="14" r="1.3" /><circle cx="172" cy="24" r="1" /><circle cx="264" cy="50" r="1.2" /></g>
    <path d="M0 70l34-24 26 16 34-30 40 38zM196 72l36-20 20 10 36-18v28z" fill="#13294a" />
    <path d="M0 72h288v44H0z" fill="#0e3350" />
    <path d="M206 78h36M196 86h54M210 94h30" stroke="#f5ecd0" strokeWidth="2" opacity=".5" strokeLinecap="round" />
    <circle cx="183" cy="60" r="34" fill="url(#setup-lantern)" />
    <path d="M183 78V54" stroke="#2d1c18" strokeWidth="2.5" /><path d="M178 50h10v13h-10z" fill="#ffdf96" stroke="#2d1c18" strokeWidth="2" />
    <g fill="#0a1424">{[88, 108, 128, 148, 166].map((x, i) => <path key={x} d={`M${x - 9} 88c0-13 2-19 5-21a6.5 6.5 0 1 1 8 0c3 2 5 8 5 21z`} opacity={i % 2 ? .92 : 1} />)}</g>
    <path d="M62 82c42 7 92 7 136 0-5 14-16 20-28 20H92c-13 0-24-8-30-20z" fill="#6c3a28" stroke="#2d1c18" strokeWidth="2" />
    <path d="M70 89c40 6 80 6 120 0" fill="none" stroke="#c98a52" strokeWidth="2" />
    <path d="M118 76l-28 32M144 77l26 31" stroke="#c98a52" strokeWidth="2.5" strokeLinecap="round" />
  </>,
  election: <>
    <defs>
      <linearGradient id="setup-desk" x2="1" y2="1"><stop stopColor="#6a3b23" /><stop offset="1" stopColor="#321912" /></linearGradient>
    </defs>
    <path fill="url(#setup-desk)" d="M0 0h288v116H0z" />
    <path d="M0 26c70 8 160-8 288 4M0 64c90-8 190 10 288 0M0 98c80 8 190-6 288 2" fill="none" stroke="#221009" opacity=".5" strokeWidth="2" />
    <g transform="rotate(-8 92 62)"><path d="M30 20h96v82H30z" fill="#e5d3a7" /><path d="M42 36h70M42 46h62M42 56h70M42 66h48" stroke="#8d7446" strokeWidth="2.5" /></g>
    <g transform="rotate(5 164 62)">
      <path d="M98 24h132v76H98z" fill="#f7eacb" stroke="#a5854f" strokeWidth="1.5" />
      <path d="M98 24l66 46 66-46M98 100l50-41M230 100l-50-41" fill="none" stroke="#b8975d" strokeWidth="1.8" />
      <path d="M164 49c5-4 9 0 14 2s8 6 7 12 2 9-3 13-9 7-16 6-13 0-17-5-5-9-4-15 3-8 8-10 7 1 11-3z" fill="#a52330" />
      <circle cx="165" cy="66" r="12" fill="none" stroke="#e67771" strokeWidth="1.5" />
      <path d="M157 71v-10l4 4 4-7 4 7 4-4v10z" fill="#f0a196" />
    </g>
    <path d="M276 6c-24 12-38 36-46 68l5 1c5-14 9-21 16-28 14-12 22-24 25-41z" fill="#e9eef0" stroke="#7e8a90" /><path d="M272 12c-20 18-32 40-42 74" fill="none" stroke="#7e8a90" strokeWidth="1.5" />
    <path d="M22 88h22l4 22H18z" fill="#141d2b" /><path d="M26 82h14v7H26z" fill="#33445c" />
  </>,
  hunt: <>
    <defs>
      <linearGradient id="setup-dusk" x2="0" y2="1"><stop stopColor="#1d1338" /><stop offset=".7" stopColor="#5b3a75" /><stop offset="1" stopColor="#a35d74" /></linearGradient>
    </defs>
    <path fill="url(#setup-dusk)" d="M0 0h288v116H0z" />
    <circle cx="190" cy="46" r="36" fill="#f7e7bd" /><g fill="#e2cb98"><circle cx="178" cy="34" r="6" /><circle cx="204" cy="56" r="8" /><circle cx="206" cy="30" r="3.5" /></g>
    <path d="M0 88l16-20 16 20 12-28 16 28 14-22 14 22v28H0zM238 90l12-26 12 26 12-34 14 28v32h-50z" fill="#20153a" />
    <g fill="#150d28"><path d="M22 116V86l18-14 18 14v30zM62 116V92l14-11 14 11v24z" /><path d="M47 70h6v12h-6z" /></g>
    <g fill="#ffc861"><path d="M35 92h9v10h-9zM72 97h7v8h-7z" /></g>
    <path d="M118 116c14-20 40-30 72-30s60 14 78 30z" fill="#150d28" />
    <path d="M168 90c-1-14 4-24 12-32 5-5 8-9 10-15l5-12 3 9 6-5-1 9c4 4 3 9 0 13-3 5-6 7-6 13 0 8 3 14 4 21h-7l-3-10-7 10zM168 88c-9 2-15-1-19-8 6 2 11 1 17-5z" fill="#0c0718" />
  </>,
  hearing: <>
    <defs>
      <linearGradient id="setup-hall" x2="0" y2="1"><stop stopColor="#26282b" /><stop offset="1" stopColor="#4a3a2f" /></linearGradient>
      <radialGradient id="setup-flame"><stop stopColor="#ffcf7a" stopOpacity=".85" /><stop offset="1" stopColor="#ff9d3c" stopOpacity="0" /></radialGradient>
    </defs>
    <path fill="url(#setup-hall)" d="M0 0h288v116H0z" />
    {[96, 144, 192].map(x => <g key={x}><path d={`M${x - 17} 74V32c0-12 8-20 17-26 9 6 17 14 17 26v42z`} fill="#7aa2aa" stroke="#15120f" strokeWidth="4" /><path d={`M${x} 6v68M${x - 17} 34h34M${x - 17} 54h34`} stroke="#15120f" strokeWidth="2" /></g>)}
    <path d="M0 84h288v32H0z" fill="#5b321f" /><path d="M0 84h288v5H0z" fill="#8a5330" />
    {[36, 252].map(x => <g key={x}><circle cx={x} cy="42" r="38" fill="url(#setup-flame)" /><path d={`M${x} 28c6 8 7 11 7 15a7 7 0 0 1-14 0c0-4 1-7 7-15z`} fill="#ffe3a0" /><path d={`M${x - 6} 52h12v32h-12z`} fill="#f1e3c2" /><path d={`M${x - 14} 82h28v5h-28z`} fill="#c59a4c" /></g>)}
    <g transform="rotate(-24 150 76)"><path d="M148 72h66v8h-66z" fill="#c98a4b" stroke="#2c160c" strokeWidth="2" /><path d="M124 56h28v40h-28z" fill="#a0592d" stroke="#2c160c" strokeWidth="2" /><path d="M120 54h36v8h-36zM120 90h36v8h-36z" fill="#d9a45e" stroke="#2c160c" strokeWidth="2" /></g>
    <path d="M98 104h62v9H98z" fill="#2c160c" />
  </>,
  marshal: <>
    <defs>
      <linearGradient id="setup-sunset" x2="0" y2="1"><stop stopColor="#b7382f" /><stop offset=".6" stopColor="#f49143" /><stop offset="1" stopColor="#ffd37a" /></linearGradient>
    </defs>
    <path fill="url(#setup-sunset)" d="M0 0h288v116H0z" />
    <circle cx="82" cy="62" r="28" fill="#fff0b8" />
    <path d="M0 78l10-32h36l8 32zM186 78l8-44h20l4 14h26l10 30zM112 78l6-18h22l8 18z" fill="#a4442f" />
    <path d="M0 78h288v38H0z" fill="#d98645" />
    <path d="M150 38c-12-14-30-4-42-14s-34-4-46-14c18 2 30-6 48 2s30 0 44 12z" fill="#ffe9cf" opacity=".85" />
    <g fill="#2a1a1e"><path d="M130 58h70v28h-70zM196 42h36v44h-36zM191 37h46v7h-46zM144 40h12v20h-12zM140 35h20v7h-20zM170 50h12v10h-12zM118 86l14-18v18zM242 52h46v34h-46z" /><path d="M232 78h12v5h-12z" /></g>
    <g fill="#ffcf69"><path d="M204 50h20v15h-20zM250 60h12v11h-12zM270 60h12v11h-12z" /><circle cx="132" cy="64" r="4" /></g>
    <g fill="#5b2b28" stroke="#2a1a1e" strokeWidth="3">{[144, 164, 184].map(x => <circle key={x} cx={x} cy="90" r="8" />)}{[208, 226, 254, 276].map(x => <circle key={x} cx={x} cy="92" r="6" />)}</g>
    <path d="M0 99h288" stroke="#2a1a1e" strokeWidth="3" /><path d="M0 105h288" stroke="#7c3d2a" strokeWidth="5" strokeDasharray="8 9" />
    <path d="M30 100V62m0 24H18V72m12 8h11V68" fill="none" stroke="#33502f" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
  </>,
};

export function SetupArt({ id }: { id: SetupId }) {
  return <svg className="option-art" viewBox="0 0 288 116" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{scenes[id]}</svg>;
}
