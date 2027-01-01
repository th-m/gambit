import type { Report, ScoreEvents, ScorePlayer, ScoreStatus } from "./score";

const statuses: ScoreStatus[] = ["locked", "playing", "paused", "interrupted", "failed"];
const isText = (value: unknown) => typeof value === "string";

/** Another page sends these, so only known events with the right shape pass. */
function pass(data: unknown, report: Report) {
  const { event, value } = (data ?? {}) as { event?: unknown; value?: unknown };
  const fields = (value ?? {}) as Record<string, unknown>;
  if (event === "status" && statuses.includes(value as ScoreStatus)) report(event, value as ScoreStatus);
  if (event === "section" && isText(fields.to) && (fields.from === null || isText(fields.from)))
    report(event, value as ScoreEvents["section"]);
  if (event === "warning" && (fields.code === "unknown_state" || fields.code === "unknown_cue") && isText(fields.detail))
    report(event, value as ScoreEvents["warning"]);
}

/**
 * Plays a score that lives on another site, in a frame inside `container`. The frame holds
 * the sound button, because a browser starts sound only from a tap in the page that makes it.
 * The two sides talk over a private port, handed only to the address in `url`.
 */
export function framePlayer(container: HTMLElement, url: string, patience = 10_000): ScorePlayer {
  const frame = document.createElement("iframe");
  const { port1: port, port2: theirs } = new MessageChannel();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const end = () => {
    clearTimeout(timer);
    port.close();
    frame.remove();
  };
  return {
    start(report) {
      const fail = () => {
        end();
        report("status", "failed");
      };
      port.onmessage = ({ data }) => {
        clearTimeout(timer);
        pass(data, report);
      };
      let greeted = false;
      frame.onload = () => {
        // A frame that loads again has lost the score and the tap that allowed sound.
        if (greeted) return fail();
        greeted = true;
        frame.contentWindow!.postMessage({ type: "score:hello", version: 1 }, new URL(url).origin, [theirs]);
      };
      frame.title = "Table sound";
      frame.allow = "autoplay";
      frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
      frame.src = url;
      // A frame that never answers leaves no empty box behind.
      timer = setTimeout(fail, patience);
      container.append(frame);
    },
    show(moment) { port.postMessage({ type: "show", moment }); },
    cue(name) { port.postMessage({ type: "cue", name }); },
    pause() { port.postMessage({ type: "pause" }); },
    resume() { port.postMessage({ type: "resume" }); },
    close: end,
  };
}
