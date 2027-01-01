import { useId } from "react";

type Mask = {
  name: string;
  enamel: [string, string, string];
  outline: string;
  engraving: string;
  inlay: string;
  crest: string;
};

// Each drawing is the left half of a Venetian mask, from the nose to the temple
// and back to the brow. These belong to seats. No character information enters here.
const masks: Mask[] = [
  {
    name: "Solstice",
    enamel: ["#ffbc60", "#c43719", "#560d25"],
    outline: "M80 114 Q73 91 56 97 L37 108 39 98 16 100 26 88 6 81 22 72 5 57 25 59 12 36 35 49 28 20 50 43 53 13 67 38 80 5",
    engraving: "M22 72L7 57 47 63M25 59L12 36 54 62M35 49L28 20 61 62M50 43L53 13 68 66M67 38L80 5M26 88L41 84M39 98L49 89M56 97L61 89M67 71Q53 47 28 60",
    inlay: "M9 81L26 76 34 81 27 84ZM30 25L52 56 42 50ZM54 17L67 51 59 44ZM15 95L39 86 28 95Z",
    crest: "M80 20L74 46 80 68 86 46ZM80 78L74 90 80 113 86 90Z",
  },
  {
    name: "Stag",
    enamel: ["#bdf6cc", "#197967", "#06222b"],
    outline: "M80 119 Q69 96 45 95 L23 101 30 89 Q15 86 12 51 Q25 50 38 58 C33 43 8 42 7 13 Q11 22 21 29 L20 5 Q26 28 37 32 Q34 20 41 9 Q39 31 49 39 L57 19 Q57 46 71 53 L80 39",
    engraving: "M19 63Q34 53 68 70M28 89Q36 82 47 88 T70 84M15 57L29 72 26 63M48 56Q31 37 19 31M60 54Q47 44 42 31M25 95Q47 88 58 96M65 66Q56 62 65 56",
    inlay: "M19 59Q28 62 29 75L22 70ZM47 54Q35 35 15 29Q36 37 53 55ZM38 91L50 94 25 99Z",
    crest: "M80 27L68 53 80 74 92 53ZM80 81L74 101 80 117 86 101Z",
  },
  {
    name: "Swan",
    enamel: ["#fff8da", "#ccbcb2", "#534556"],
    outline: "M80 116 Q75 90 52 95 Q25 104 13 91 L26 87 Q11 85 6 74 L21 75 Q9 65 4 52 L22 61 Q4 45 7 29 L29 50 Q18 31 20 14 Q29 35 46 43 Q40 29 43 10 Q48 39 62 45 Q59 25 65 18 L80 54",
    engraving: "M30 75Q16 65 6 55M26 86Q14 82 8 76M33 68Q11 46 8 31M45 62Q24 31 21 18M56 62Q43 37 44 15M69 68Q64 44 65 21M25 88Q46 94 62 84Q71 79 71 88",
    inlay: "M8 31L29 52 36 68ZM22 17Q38 40 47 50L50 61ZM44 14Q48 35 59 47L63 62ZM27 88L52 94 17 92Z",
    crest: "M80 36C74 52 67 56 80 71C93 56 86 52 80 36ZM80 79L74 96 80 118 86 96Z",
  },
  {
    name: "Moonrise",
    enamel: ["#99bfff", "#4049ae", "#1c113f"],
    outline: "M80 111 Q67 89 51 97 C-4 123 -9 31 42 18 C12 39 31 62 52 47 L66 35 80 52",
    engraving: "M31 25C1 56 27 102 61 89Q71 85 72 95M17 75Q9 61 16 46M27 86Q33 93 46 92M37 57Q52 49 65 70M45 60Q49 48 61 52L66 40 77 60",
    inlay: "M34 21C-3 53 37 100 56 96C15 118-15 53 34 21ZM43 36L45 44 51 45 45 47 43 54 41 47 35 45 41 44ZM59 48L61 54 56 58 62 57 66 62 65 55 70 51 64 52 61 46Z",
    crest: "M80 13L83 40 99 45 84 50 80 70 76 50 61 45 77 40ZM80 89L76 104 80 117 84 104Z",
  },
  {
    name: "Peacock",
    enamel: ["#91faff", "#147ba2", "#0e2246"],
    outline: "M80 111 Q70 92 45 98 Q22 103 22 92 Q6 92 14 77 Q-2 62 16 53 Q1 35 27 35 Q22 8 45 21 Q49 1 66 20 Q73 8 80 8",
    engraving: "M13 77L31 79M16 53L37 67M27 35L43 62M45 21L56 61M66 20L70 69M21 91Q30 79 54 90 Q63 94 73 85M20 63 Q48 48 70 68",
    inlay: "M28 70C-9 65 16 40 28 70ZM37 60C-4 38 26 21 37 60ZM48 55C7 16 53 9 48 55ZM61 56C31 9 70 2 61 56ZM74 57Q62 19 78 12Z",
    crest: "M80 30C64 51 70 66 80 69C90 66 96 51 80 30ZM80 80L76 98 80 111 84 98Z",
  },
  {
    name: "Lynx",
    enamel: ["#ffd887", "#cc6928", "#572027"],
    outline: "M80 118 L65 102 Q45 101 42 95 L28 99 33 89 19 91 26 81 16 79 21 65 Q10 40 14 9 L22 21 22 9 31 26 56 47 80 39",
    engraving: "M22 66L46 53 38 49Q50 50 64 62M25 80Q47 95 65 86M30 85L42 92M46 90Q65 104 72 89M53 48L62 60M67 44L73 60",
    inlay: "M18 21Q26 36 44 48L25 58ZM28 65Q50 52 61 67L44 64ZM27 85L58 97 41 95ZM62 43L67 59 56 46Z",
    crest: "M80 41L75 44 80 63 85 44ZM80 95L70 103 80 116 90 103Z",
  },
  {
    name: "Harlequin",
    enamel: ["#ffb6d9", "#bc285f", "#410d35"],
    outline: "M80 111 Q62 85 49 99 L39 109 30 97 20 105 22 85 Q13 75 19 61 Q24 47 5 39 Q29 24 46 46 Q41 15 23 19 Q50 2 65 33 L80 52",
    engraving: "M27 21Q57 10 66 58M11 39Q32 34 36 58M20 61Q41 46 66 67M26 85Q54 93 67 84M39 91L39 109M69 69L80 55M49 99L59 90",
    inlay: "M22 60L33 51 45 58 34 68ZM44 55L54 44 66 56 55 63ZM18 76L26 63 32 76 25 86ZM31 86L40 94 31 98 24 91ZM44 89L52 85 62 92 52 97ZM8 38L18 35 30 38 22 50Z",
    crest: "M80 25L69 49 80 67 91 49ZM80 80L72 91 80 109 88 91Z",
  },
  {
    name: "Tide",
    enamel: ["#e9ebff", "#898dc5", "#362753"],
    outline: "M80 116 Q71 91 51 98 C8 116 -6 64 22 67 C13 78 31 84 30 68 C30 51 8 60 4 38 Q14 49 31 39 Q60 24 80 55",
    engraving: "M14 71C2 96 42 110 61 88M15 81Q23 95 39 86M23 77C41 86 43 54 23 52M10 45Q19 55 36 48Q54 37 70 58M39 60Q53 51 68 71M63 48Q57 34 42 37",
    inlay: "M17 73C11 94 50 92 58 86C41 102 8 97 17 73ZM5 40Q12 51 31 44Q58 28 70 54C51 13 23 58 5 40ZM39 58Q58 41 66 62Q53 51 39 58Z",
    crest: "M80 22C77 38 59 43 80 69C101 43 83 38 80 22ZM80 83C61 104 80 128 80 123C80 128 99 104 80 83Z",
  },
  {
    name: "Briar",
    enamel: ["#ffacb2", "#99203d", "#3f091c"],
    outline: "M80 108 Q59 86 44 98 L36 105 37 94 Q23 103 13 99 Q21 94 23 84 Q1 73 14 57 Q-2 31 23 31 Q23 10 46 26 Q59 22 57 39 Q72 31 80 51",
    engraving: "M12 56Q0 28 28 36C48 42 26 61 19 41Q23 50 31 44Q37 35 21 32M42 54Q55 25 26 24M20 53Q31 64 42 49Q47 34 36 32M37 93Q55 97 70 84M51 64Q66 57 55 54",
    inlay: "M9 24Q9 38 29 37Q24 28 9 24ZM39 45Q32 57 16 47Q28 66 39 45ZM38 56Q54 29 28 27Q58 20 50 43ZM12 61Q26 57 31 79Q12 76 12 61ZM16 96Q21 87 41 85Q36 95 16 96Z",
    crest: "M80 23Q75 41 66 44L80 65 94 44Q85 41 80 23ZM80 89L73 101 80 115 87 101Z",
  },
  {
    name: "Monarch",
    enamel: ["#f7e498", "#98a937", "#214c31"],
    outline: "M80 106 Q70 85 55 98 Q41 104 41 119 Q33 115 35 102 Q11 104 14 86 L24 79 Q3 64 9 56 Q-1 41 7 37 Q-4 9 17 18 Q52 27 70 52 L80 48",
    engraving: "M7 37Q24 33 64 62M9 56Q23 50 38 65M24 79Q32 84 42 85M35 102Q40 91 58 87M22 21L54 60M74 68Q59 29 41 19M58 90L40 111",
    inlay: "M9 23Q11 31 33 39Q23 22 9 23ZM13 42Q14 51 32 56Q24 39 13 42ZM28 27Q36 43 57 52Q47 34 28 27ZM17 90Q25 100 40 88Q33 82 17 90ZM43 95Q40 107 56 88Z",
    crest: "M80 31L74 55 80 69 86 55ZM80 81L75 94 80 118 85 94Z",
  },
  {
    name: "Ram",
    enamel: ["#e4d3b8", "#8a6a4d", "#33211d"],
    outline: "M80 116 Q70 94 50 96 Q30 100 24 84 Q4 88 4 66 Q4 44 24 44 Q36 45 34 57 Q40 50 36 38 Q28 24 12 30 Q22 8 46 16 Q64 24 68 44 L80 40",
    engraving: "M6 58L16 61M12 48L19 55M24 44L24 52M14 30Q36 22 46 48M30 18L32 27M46 16L44 30M60 26L54 38M28 86Q46 96 66 86",
    inlay: "M22 82Q8 80 9 66 10 52 24 50 14 58 15 68 16 77 22 82ZM40 20Q56 26 62 48 52 34 40 20ZM32 86L56 92 42 94Z",
    crest: "M80 22L70 44 80 70 90 44ZM80 82L74 98 80 116 86 98Z",
  },
  {
    name: "Raven",
    enamel: ["#9fb0cf", "#37405f", "#0d0e1c"],
    outline: "M80 124 Q74 98 60 98 L50 116 46 99 32 113 33 96 15 104 22 89 4 90 16 77 2 72 18 65 Q8 54 10 36 Q34 32 54 44 L80 36",
    engraving: "M16 77L36 80M22 89L42 86M33 96L50 90M46 99L56 91M18 65L32 66M14 40Q34 40 62 60M20 52Q36 50 56 60",
    inlay: "M15 41Q36 40 52 52 30 50 15 41ZM6 74L24 72 28 78ZM18 101L36 90 31 94ZM50 112L50 97 57 95Z",
    crest: "M80 34L72 52 80 74 88 52ZM80 80L71 96 80 124 89 96Z",
  },
  {
    name: "Bat",
    enamel: ["#d9a6ff", "#6d2f9c", "#220c3a"],
    outline: "M80 118 Q74 96 62 94 Q56 104 50 96 Q40 100 36 110 Q32 96 22 98 Q20 86 6 88 Q12 70 4 54 Q2 36 12 14 Q18 30 34 32 Q38 22 48 16 Q50 34 66 42 L72 26 80 42",
    engraving: "M12 14Q22 44 32 62M48 16Q48 40 58 60M6 88Q22 82 34 82M36 110Q38 98 46 90M22 98L38 86M4 54L30 66",
    inlay: "M13 24Q20 48 28 60 12 46 13 24ZM47 24Q46 42 54 56 40 44 47 24ZM12 84Q16 74 28 74L32 80Z",
    crest: "M80 38L73 54 80 72 87 54ZM80 82L73 96 80 118 87 96Z",
  },
  {
    name: "Coronet",
    enamel: ["#fff0a8", "#d59a1e", "#5e2c0a"],
    outline: "M80 112 Q70 92 52 96 Q30 100 18 86 Q10 74 14 58 L4 22 24 42 26 8 42 36 50 2 60 34 70 10 80 30",
    engraving: "M14 58Q40 44 72 66M24 42L30 54M42 36L44 52M60 34L60 54M20 84Q42 96 66 86",
    inlay: "M9 32L22 46 18 54ZM28 18L38 40 32 48ZM50 12L57 38 46 42ZM70 20L77 36 66 42Z",
    crest: "M80 4L73 30 80 66 87 30ZM80 80L74 94 80 112 86 94Z",
  },
  {
    name: "Owl",
    enamel: ["#f1dfc0", "#9b6b45", "#3b2216"],
    outline: "M80 122 Q76 104 64 102 Q40 112 22 98 Q6 84 8 62 Q10 46 18 38 Q14 22 6 10 Q30 14 44 28 Q66 32 80 50",
    engraving: "M14 66Q16 42 42 40 64 42 74 64M22 92Q44 106 68 92M12 16Q28 26 40 40M16 78L28 78M22 48L32 58M42 40L44 56M60 46L56 58",
    inlay: "M12 14Q28 20 38 32 24 32 12 14ZM12 72Q14 88 30 94 18 84 18 72ZM36 98Q54 102 66 94 54 108 36 98Z",
    crest: "M80 44L70 62 80 84 90 62ZM80 88L72 100 80 122 88 100Z",
  },
  {
    name: "Ember",
    enamel: ["#fff27d", "#f26a12", "#8a0f10"],
    outline: "M80 114 Q70 90 52 98 Q38 108 20 100 Q30 96 28 88 Q8 90 2 72 Q14 78 20 70 Q4 58 12 36 Q16 50 28 50 Q20 28 36 8 Q36 28 48 38 Q50 20 64 10 Q60 32 72 42 L80 34",
    engraving: "M12 42Q18 58 32 62M34 16Q32 38 50 60M62 16Q54 36 66 62M6 74Q22 82 32 76M24 99Q44 98 62 88",
    inlay: "M33 18Q28 36 44 52 40 36 33 18ZM61 18Q54 34 62 50 64 36 61 18ZM12 46Q14 58 26 64 22 54 12 46ZM28 99Q44 94 54 92 42 102 28 99Z",
    crest: "M80 10Q66 34 76 46 74 58 80 70 86 58 84 46 94 34 80 10ZM80 80L74 96 80 114 86 96Z",
  },
  {
    name: "Fern",
    enamel: ["#d8ffad", "#3d8f3a", "#0d3a20"],
    outline: "M80 112 Q70 92 54 96 Q48 108 36 106 Q40 98 36 94 Q22 102 12 92 Q22 90 22 84 Q6 84 2 70 Q14 72 18 66 Q4 58 6 42 Q16 50 24 48 Q16 34 24 20 Q32 32 40 34 Q38 18 50 8 Q54 24 60 30 Q66 18 80 16",
    engraving: "M50 8Q48 36 60 60M24 20Q30 42 50 60M6 42Q20 58 34 64M2 70Q18 76 32 74M12 92Q28 88 40 86M36 106Q46 98 54 90",
    inlay: "M49 16Q46 34 56 50 56 32 49 16ZM25 26Q28 42 42 54 38 38 25 26ZM10 48Q18 60 30 62 22 52 10 48ZM16 92Q28 92 36 88 26 96 16 92Z",
    crest: "M80 20Q70 38 74 50L80 68 86 50Q90 38 80 20ZM80 80L75 94 80 112 85 94Z",
  },
  {
    name: "Icicle",
    enamel: ["#ffffff", "#7cc7dc", "#2b5f86"],
    outline: "M80 120 L72 98 64 112 58 97 48 120 42 97 32 114 28 93 14 106 18 84 4 86 14 68 2 56 18 50 12 32 34 42 40 24 54 42 66 30 80 46",
    engraving: "M14 68L30 70M18 50L40 60M34 42L46 58M54 42L60 60M18 84L36 82M28 93L42 88M42 97L52 90M58 97L62 90",
    inlay: "M16 36L34 46 38 56ZM41 30L50 44 50 56ZM48 114L46 97 53 94ZM18 100L22 86 34 86ZM32 108L33 93 40 91Z",
    crest: "M80 34L74 52 80 72 86 52ZM80 82L75 98 80 120 85 98Z",
  },
  {
    name: "Serpent",
    enamel: ["#ff7a6b", "#7a1414", "#190608"],
    outline: "M80 114 Q72 94 54 98 Q34 108 22 96 Q2 96 4 78 Q6 66 20 68 Q8 56 12 42 Q18 28 32 34 Q26 18 40 10 Q56 6 60 20 Q58 28 50 24 Q48 32 60 40 L80 46",
    engraving: "M8 82Q14 90 26 86M16 46Q24 58 38 60M22 38Q34 44 46 58M36 16Q36 36 62 58M46 14L44 24M26 96Q46 98 64 88",
    inlay: "M9 80Q10 72 22 74L28 80Q18 86 9 80ZM17 44Q22 38 32 42L42 54Q26 54 17 44ZM41 16Q34 30 50 46 44 30 41 16Z",
    crest: "M80 38Q70 50 76 60L80 74 84 60Q90 50 80 38ZM80 82L77 100 73 114 80 108 87 114 83 100Z",
  },
  {
    name: "Lotus",
    enamel: ["#ffffff", "#f0a3c4", "#8d3f77"],
    outline: "M80 112 Q70 92 52 98 Q28 106 10 92 Q20 86 18 80 Q4 72 4 54 Q18 56 24 54 Q16 38 24 24 Q36 32 44 40 Q44 20 58 10 Q66 22 68 32 Q72 18 80 6",
    engraving: "M24 24Q30 46 48 60M58 10Q52 36 62 60M4 54Q20 66 32 66M10 92Q34 98 62 88M68 32Q68 50 74 64",
    inlay: "M27 32Q32 48 44 56 40 42 27 32ZM57 20Q52 38 60 52 64 36 57 20ZM10 60Q18 70 28 70 22 62 10 60ZM18 90Q36 92 50 92 34 100 18 90Z",
    crest: "M80 14Q70 36 74 50L80 66 86 50Q90 36 80 14ZM80 80L74 95 80 112 86 95Z",
  },
];

export function Disguise({ slot }: { slot: number }) {
  const id = useId();
  const mask = masks[slot - 1] ?? masks[0];
  const gold = `url(#${id}-gold)`;
  const silk = `url(#${id}-silk)`;
  return (
    <svg viewBox="0 0 160 128" className="court-mask" aria-hidden="true" focusable="false" data-mask={mask.name}>
      <defs>
        <linearGradient id={`${id}-gold`} x2=".32" y2="1">
          <stop stopColor="#fff5b9" />
          <stop offset=".26" stopColor="#b16323" />
          <stop offset=".55" stopColor="#ffec98" />
          <stop offset=".87" stopColor="#b56d2c" />
          <stop offset="1" stopColor="#ffecc1" />
        </linearGradient>
        <radialGradient id={`${id}-silk`} cx=".65" cy=".36" r=".62">
          <stop stopColor={mask.enamel[0]} />
          <stop offset=".5" stopColor={mask.enamel[1]} />
          <stop offset="1" stopColor={mask.enamel[2]} />
        </radialGradient>
      </defs>
      <g strokeLinejoin="round" strokeLinecap="round">
        {[false, true].map((flip) => (
          <g key={String(flip)} transform={flip ? "translate(160) scale(-1 1)" : undefined}>
            <path d={mask.outline} fill={silk} stroke={gold} strokeWidth="2.1" />
            <path d={mask.engraving} fill="none" stroke={gold} strokeWidth="1.7" />
            <path d={mask.inlay} fill={gold} />
            <path d="M27 64Q50 49 70 74Q77 86 64 91Q69 88 65 85Q43 94 31 74Z" fill={mask.enamel[2]} />
            <path d="M29 64 Q54 58 68 79 Q43 92 29 64Z" fill="#130b15" stroke={gold} strokeWidth="2.7" />
            <path d="M34 66Q52 66 62 76" fill="none" stroke="#fff4c5" strokeWidth="1.2" />
            <circle cx="28" cy="62" r="2.8" fill={gold} />
            <circle cx="69" cy="79" r="2.1" fill="#ffeec4" />
          </g>
        ))}
        <path d={mask.crest} fill={gold} stroke="#ffde8b" strokeWidth=".8" />
        <path d="M80 42L75 53 80 63 85 53Z" fill={mask.enamel[2]} stroke="#fff3bc" />
        <path d="M80 44L77 53 80 55Z" fill={mask.enamel[0]} />
      </g>
    </svg>
  );
}
