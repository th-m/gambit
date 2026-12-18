// Public art only. The shell, glass, antennae and instruments all follow the
// public suit number, even after the crew's identities are revealed.
const suits = [
  // shell, edge, shade, glass, reflection, instrument glow
  ["#c5def2", "#fffcee", "#6889b8", "#176da8", "#71faff", "#31e7ee"],
  ["#f55c65", "#ffc48d", "#aa254f", "#8b3958", "#ffdd63", "#ff7823"],
  ["#8c66df", "#ecaaff", "#473488", "#412486", "#fdabfc", "#f452d7"],
  ["#feba43", "#fff29d", "#cf541e", "#127482", "#86ffd5", "#5af0dd"],
  ["#259b9f", "#90ffe6", "#174775", "#276699", "#9adfff", "#629bfe"],
  ["#78c553", "#d4ff74", "#29815b", "#38694a", "#c8ff6f", "#5aff90"],
  ["#e86bad", "#ffe7f0", "#a53791", "#6841af", "#62fff5", "#ed57da"],
  ["#488bed", "#91e9ff", "#2a4096", "#9b393c", "#ffbd54", "#ee5751"],
  ["#d77842", "#ffdf8c", "#984049", "#7038a8", "#f9a4ff", "#aa73ff"],
  ["#414967", "#8f9bc7", "#242245", "#ad2957", "#ff7a75", "#e82e5c"],
];
const ink = "#090b23";
const white = "#ffffed";

// The headgear extends outside the common pressure seal.
function Headgear({ id, edge, light }: { id: number; edge: string; light: string }) {
  switch (id) {
    case 1: return <>
      <path d="M5 20V5H3V1H8V5H7V20Z" fill={ink}/>
      <path d="M6 19V4M7 3H4" stroke={edge} strokeWidth="2"/>
      <path d="M4 3H7" stroke={light}/>
    </>;
    case 2: return <>
      <path d="M6 15V3H9V5H12V7H14V11H26V7H28V5H31V3H34V15Z" stroke={ink} strokeWidth="2"/>
      <path d="M7 5H9V7H11V9H13V11H7ZM33 5H31V7H29V9H27V11H33Z" fill={edge}/>
    </>;
    case 3: return <>
      <path d="M17 11V5H12V3H8V1H15V3H23V5H26V11Z" stroke={ink} strokeWidth="2"/>
      <path d="M8 1H15V3H22V4H14V2H8Z" fill={edge}/>
    </>;
    case 4: return <>
      <path d="M9 13V5H12V3H28V5H31V13H27V7H13V13Z" stroke={ink} strokeWidth="2"/>
      <path d="M12 4H28V5H12ZM10 5H11V9H10Z" fill={edge}/>
    </>;
    case 5: return <>
      <path d="M9 16H4V13H2V5H4V8H7V10H11ZM31 16H36V13H38V5H36V8H33V10H29Z" stroke={ink} strokeWidth="2"/>
      <path d="M2 6H4V11H5V13H3V10H2ZM36 6H38V10H37V13H35V11H36Z" fill={edge}/>
    </>;
    case 6: return <>
      <path d="M4 22V7H7V22M33 22V7H36V22" stroke={ink} strokeWidth="2"/>
      <path d="M5 7V3M35 7V3" stroke={edge} strokeWidth="2"/>
      <path d="M3 2H7V6H3ZM33 2H37V6H33Z" fill={light}/>
    </>;
    case 7: return <>
      <path d="M7 14V8H1V4H12V7H15V14M33 14V8H39V4H28V7H25V14" stroke={ink} strokeWidth="2"/>
      <path d="M1 4H12V6H1ZM28 4H39V6H28Z" fill={edge}/>
    </>;
    case 8: return <>
      <path d="M14 10V5H17V1H23V5H26V10Z" stroke={ink} strokeWidth="2"/>
      <path d="M18 2H22V9H18Z" fill={light}/>
    </>;
    case 9: return <>
      <path d="M7 18H3V13H1V9H3V7H7V9H10V14M33 18H37V13H39V9H37V7H33V9H30V14" stroke={ink} strokeWidth="2"/>
      <path d="M3 10H7V14H3ZM33 10H37V14H33Z" fill={light}/>
    </>;
    default: return <>
      <path d="M6 19V1H8V4H10V8H12V15H28V8H30V4H32V1H34V19Z" stroke={ink} strokeWidth="2"/>
      <path d="M6 3H7V10H8V13H6ZM34 3H33V10H32V13H34Z" fill={edge}/>
    </>;
  }
}

function Glass({ id, tint, light }: { id: number; tint: string; light: string }) {
  switch (id) {
    case 1: return <>
      <path d="M10 15H12V13H27V14H30V23H28V25H12V24H10Z"/>
      <path d="M11 16H14V14H27V16H22V18H18V20H15V21H11ZM24 24V22H27V20H29V23H27V24Z" fill={tint}/>
      <path d="M12 16H14V15H20V16H17V18H14V20H12ZM27 22H29V23H27Z" fill={light}/>
      <path d="M13 16H16V17H13ZM24 16H25V17H24Z" fill={white}/>
    </>;
    case 2: return <>
      <path d="M9 13H13V14H17V15H23V14H27V13H31V21H28V23H24V24H16V23H12V21H9Z"/>
      <path d="M10 15H14V16H18V21H14V20H12V19H10ZM30 15H26V16H22V21H26V20H28V19H30Z" fill={tint}/>
      <path d="M11 16H15V17H18V19H14V18H11ZM29 16H25V17H22V19H26V18H29Z" fill={light}/>
      <path d="M19 23H21V26H24V28H16V26H19Z"/>
    </>;
    case 3: return <>
      <path d="M8 14H32V20H26V22H22V27H18V22H14V20H8Z"/>
      <path d="M10 16H30V18H23V19H21V24H19V19H17V18H10Z" fill={tint}/>
      <path d="M11 16H29V17H20V21H19V17H11Z" fill={light}/>
      <path d="M11 25V23H13V25H15V27H13V25ZM29 25V23H27V25H25V27H27V25Z"/>
    </>;
    case 4: return <>
      <path d="M8 15H10V13H30V15H32V22H30V24H10V22H8Z"/>
      <path d="M9 16H11V15H18V22H11V21H9ZM31 16H29V15H22V22H29V21H31Z" fill={tint}/>
      <path d="M11 16H17V20H11ZM29 16H23V20H29Z" fill={light}/>
      <path d="M12 16H15V17H12ZM24 16H27V17H24Z" fill={white}/>
      <path d="M14 26H26V28H14Z"/>
    </>;
    case 5: return <>
      <path d="M9 16H12V14H14V12H17V11H23V12H26V14H28V16H31V22H27V24H24V26H16V24H13V22H9Z"/>
      <path d="M13 16H15V14H17V13H23V14H25V16H27V21H25V23H23V24H17V23H15V21H13Z" fill={tint}/>
      <path d="M16 16H18V15H22V16H24V21H22V22H18V21H16Z" fill={light}/>
      <path d="M19 16H21V21H19Z"/>
      <path d="M16 15H19V17H16Z" fill={white}/>
    </>;
    case 6: return <>
      <path d="M9 12H31V22H28V24H12V22H9Z"/>
      <path d="M10 14H30V16H10ZM11 20H29V21H11Z" fill={tint}/>
      <path d="M12 18H13V16H14V20H16V15H18V19H21V17H24V14H25V19H27V17H29V20H26V21H23V18H22V20H17V21H12Z" fill={light}/>
      <path d="M15 26H17V28H15ZM19 26H21V28H19ZM23 26H25V28H23Z"/>
    </>;
    case 7: return <>
      <path d="M10 13H30V16H32V22H30V24H10V22H8V16H10Z"/>
      <path d="M10 15H18V21H16V23H11V21H10ZM30 15H22V21H24V23H29V21H30Z" fill={tint}/>
      <path d="M12 18H14V16H16V18H18V20H16V22H14V20H12ZM28 18H26V16H24V18H22V20H24V22H26V20H28Z" fill={light}/>
      <path d="M18 25H22V27H18Z"/>
    </>;
    case 8: return <>
      <path d="M9 13H31V20H27V22H22V21H18V22H13V20H9Z"/>
      <path d="M10 15H30V18H26V20H23V19H17V20H14V18H10Z" fill={tint}/>
      <path d="M11 15H29V17H11Z" fill={light}/>
      <path d="M15 25H17V23H23V25H25V28H15Z"/>
      <path d="M18 25H22V26H18Z" fill={light}/>
    </>;
    case 9: return <>
      <path d="M10 14H13V12H27V14H30V23H27V25H13V23H10Z"/>
      <path d="M11 16H13V13H26V15H20V17H15V20H11ZM21 24V22H26V20H29V22H26V24Z" fill={tint}/>
      <path d="M13 15H18V16H15V18H13ZM22 22H25V23H22ZM26 20H28V21H26Z" fill={light}/>
      <path d="M19 18H26V19H19ZM22 15H23V22H22Z" fill={white}/>
    </>;
    default: return <>
      <path d="M8 13H12V14H15V15H25V14H28V13H32V20H28V22H23V24H17V22H12V20H8Z"/>
      <path d="M9 15H13V16H17V17H23V16H27V15H31V18H26V19H14V18H9Z" fill={tint}/>
      <path d="M10 16H13V17H17V18H23V17H27V16H30V18H26V19H14V18H10Z" fill={light}/>
      <path d="M14 27H16V25H18V29H14ZM26 27H24V25H22V29H26Z"/>
    </>;
  }
}

export function Disguise({ slot }: { slot: number }) {
  const [shell, edge, shade, tint, light, glow] = suits[slot - 1] ?? suits[0];
  return <svg className="orbit-suit" viewBox="0 0 40 40" aria-hidden="true" shapeRendering="crispEdges">
    <path fill="#171632" d="M0 0H40V40H0Z"/>
    <path fill={glow} opacity=".24" d="M0 3H40V4H0ZM3 0H4V40H3ZM36 0H37V40H36ZM0 8H40V10H0ZM0 14H40V15H0ZM0 27H40V30H0Z"/>
    <path fill={glow} d="M0 10H2V15H0ZM37 5H40V6H37ZM32 2H34V3H32ZM1 26H6V27H1ZM36 24H39V27H36Z"/>
    <path fill={white} d="M1 5H2V6H1ZM13 2H14V3H13ZM37 16H38V18H37ZM5 29H6V30H5Z"/>
    <g fill={shell}>
      <path d="M0 40V36H3V33H8V31H14V27H26V31H32V33H37V36H40V40Z" stroke={ink} strokeWidth="2"/>
      <path d="M0 39H4V36H7V34H13V38H10V40H0ZM26 33H31V35H36V38H40V40H30V37H26Z" fill={shade}/>
      <path d="M1 36H3V34H9V35H6V37H1ZM32 33H36V35H32Z" fill={edge}/>
      <path d="M9 30H31V35H28V37H25V40H15V37H12V35H9Z" fill={ink}/>
      <path d="M12 33H28V35H25V36H15V35H12Z" fill={shade}/>
      <path d="M17 37H23V39H17Z" fill={light}/>
      <Headgear id={slot} edge={edge} light={light}/>
      <path d="M7 14H9V10H12V8H15V6H25V8H28V10H31V14H33V24H31V27H28V30H25V32H15V30H12V27H9V24H7Z" stroke={ink} strokeWidth="2"/>
      <path d="M8 18H10V24H13V27H16V29H25V26H28V23H30V12H31V15H33V24H31V27H28V30H25V32H15V30H12V27H9V24H8Z" fill={shade}/>
      <path d="M9 11H12V9H15V7H24V8H20V9H15V11H12V14H9ZM10 24H12V26H10Z" fill={edge}/>
      <path d="M13 9H15V10H13ZM16 7H19V8H16Z" fill={white}/>
      <path d="M30 11H31V14H30ZM28 25H30V26H28ZM26 27H28V28H26Z" fill={glow}/>
      <g fill={ink}><Glass id={slot} tint={tint} light={light}/></g>
      <path d="M5 16H8V25H5V23H4V18H5ZM35 16H32V25H35V23H36V18H35Z" fill={shade} stroke={ink} strokeWidth="2"/>
      <path d="M5 17H7V21H5ZM33 18H35V23H33Z" fill={edge}/>
      <path d="M14 29H16V30H14ZM24 29H26V30H24ZM7 37H10V40H7ZM30 37H33V40H30Z" fill={ink}/>
      <path d="M19 30H23V31H19ZM31 38H32V39H31Z" fill={light}/>
    </g>
  </svg>;
}
