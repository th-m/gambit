import { useEffect, useRef, useState } from "react";
import { localGame, type View } from "./game";

/** SoundSculpt's score prototype, running on the same computer. */
const prototype = "http://localhost:3061/?embed";
/** SoundSculpt issues it for this site's address. Without one there is no sound button. */
const key: string | undefined = import.meta.env.VITE_SOUNDSCULPT_KEY;

/**
 * Sound for the whole table, asked for in a game's address. `?score=log` writes what the
 * music would do to the console. `?score=play` adds a sound button, at a local table only,
 * and needs SoundSculpt's access key.
 */
function wanted() {
  const mode = new URLSearchParams(location.search).get("score");
  return mode === "log" || (mode === "play" && localGame && key) ? mode : undefined;
}

export function TableSound({ view }: { view: View }) {
  const [mode] = useState(wanted);
  const [match, setMatch] = useState<{ update(view: View): void }>();
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mode) return;
    let gone = false;
    let close: (() => void) | undefined;
    void Promise.all([import("./score"), import("@soundsculpt/sdk")]).then(
      ([score, { framePlayer, logPlayer }]) => {
        if (gone || !place.current) return;
        const next = score.followMatch(mode === "play" ? framePlayer({ key: key!, container: place.current, url: prototype })
          : logPlayer(score.midnightWatch, line => console.info("[score] " + line)));
        close = next.close;
        setMatch(next);
      }).catch(() => { /* The table never depends on its music. */ });
    return () => { gone = true; close?.(); };
  }, [mode]);
  useEffect(() => { match?.update(view); }, [match, view]);
  return mode ? <div ref={place} className="table-sound" /> : null;
}
