import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import type { ScoreStatus } from "@soundsculpt/sdk/score";
import type { View } from "./game";

/**
 * Music for the table, asked for in a game's address while it is a placeholder.
 * `?score=play` adds a sound button. `?score=log` writes what the music is told to the console.
 */
function wanted() {
  const mode = new URLSearchParams(location.search).get("score");
  return mode === "play" || mode === "log" ? mode : undefined;
}

type Match = ReturnType<typeof import("./score").followMatch>;

export function TableSound({ view }: { view: View }) {
  const [mode] = useState(wanted);
  const [score, setScore] = useState<typeof import("./score")>();
  const [match, setMatch] = useState<Match>();
  const [status, setStatus] = useState<ScoreStatus | "unavailable">("loading");
  const [attempt, setAttempt] = useState(0);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    if (!mode) return;
    let gone = false;
    let next: Match | undefined;
    setStatus("loading");
    // Loaded before the tap, because a phone allows sound only inside the tap itself.
    Promise.all([import("./score"), import("@soundsculpt/sdk/score"),
      mode === "play" ? Promise.all([import("@soundsculpt/sdk/score/player"), import("./score-music")]) : undefined,
    ]).then(([rules, { Score }, sound]) => {
      if (gone) return;
      next = rules.followMatch(sound ? sound[0].createPlayer(sound[1].placeholderMusic) : Score.log(line => console.info("[score] " + line)));
      next.live.muted = muted;
      next.live.on("status", setStatus);
      next.live.on("refused", ({ reason, subject }) => console.info(`[score] refused ${subject}: ${reason}`));
      setStatus(next.live.status);
      setScore(rules);
      setMatch(next);
    }).catch(error => {
      // The game goes on without music.
      console.error(error);
      if (!gone) setStatus("unavailable");
    });
    return () => {
      gone = true;
      next?.live.close();
      setMatch(undefined);
    };
  }, [mode, attempt]);
  useEffect(() => match?.update(view), [match, view]);

  const table = score?.publicTable(view);
  if (mode !== "play" || (score && !table)) return null;
  const broken = status === "failed" || status === "unavailable";
  const started = status === "playing" || status === "interrupted";
  const on = started && !muted;
  // A muted score keeps its place in the music. Only the first tap has to start it.
  function toggle() {
    if (broken) return setAttempt(attempt + 1);
    if (!match) return;
    match.live.muted = on;
    setMuted(on);
    if (!started) match.live.resume();
  }
  return <div className="table-sound">
    <button type="button" className="button button-secondary button-small" disabled={!match && !broken} onClick={toggle}>
      {on ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
      {broken ? "Try the sound again" : on ? "Mute table sound" : "Play table sound"}
    </button>
    <span className="subtle" role="status">{
      broken ? "The sound stopped. The game goes on."
      : on && status === "interrupted" ? "Another app or call has the sound."
      : on && table && score?.isQuietOnPurpose(score.factsOf(table)) ? "Quiet on purpose while the table talks."
      : on ? "Sound is on. This is test music."
      : ""}</span>
  </div>;
}
