# Score SDK

Music that follows a game. The game describes the moment and a player decides how it sounds. The SDK has no dependencies. `score.ts` uses no browser features, so it is not tied to Gambit or to the web. The interface is a draft and can still change.

Two players come with it:

- `log-player.ts` makes no sound. It writes down what a real player would do.
- `frame-player.ts` plays a score from another site, in a frame that holds the sound button.

```ts
import { createScore } from "./score";
import { logPlayer } from "./log-player";

const song = {
  states: { menu: "calm", fight: "battle" },
  layers: [{ part: "drums", param: "danger", from: 0.3, to: 0.7 }],
  cues: { "boss.down": "fanfare" },
};
const score = createScore(logPlayer(song, console.log));

score.apply({ seq: 1, state: "fight", params: { danger: 0.5 } });
// section silence -> battle
// mix drums 50%
score.cue("boss.down", { id: "boss-1" });
// cue boss.down plays fanfare
```

- Send the complete scene on every update. There is no play or crossfade command, so a reload or a missed update cannot leave the music wrong.
- Raise `seq` each time. Older scenes are ignored. A scene that only changes `seq` never reaches the player.
- Give each cue a stable `id`. It plays once. A cue that arrives while the score cannot sound is dropped.
- A fault in the player ends the score with the status `failed`. It never throws into the game.

To make sound another way, implement `ScorePlayer` from `score.ts`. Report `locked` or `playing` once it is ready. It then receives the newest scene.

## In Gambit

[`preview/score.ts`](../preview/score.ts) maps The midnight watch. Only the fields of `PublicTable` can affect the music. Add `?score=log` to a game's address and open the console to follow a match.

At a local table, `?score=play` adds a sound button. It plays SoundSculpt's prototype with a rough placeholder song. Start that first, with `bun run prototype` in `business/public/audio/host-score-playback` of `sound-sculpt/mono-repo`. Hosted builds ignore `?score=play`.

Times come from the server, so a real player will also need the server's clock.
