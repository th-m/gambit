# Verification

[Report](REPORT.md) · [Matrix](matrix.csv)

These checks passed on the final rules, built from engine commit 247e32a.

| Area | Result |
| --- | --- |
| Shared rules | 173 Rust tests passed, 140 of them new parity tests. Clippy and formatting are clean. |
| Classic unchanged | Golden replays recorded before any change still match at every table size, for every character and format. |
| Reported draws | Both seeds reproduce under classic and reach a winner under reference rules. |
| No dead ends | Random legal play, automatic play and expired timers finish in every format at 5–10 seats. |
| Native and WebAssembly | 2,753 choices and 22,192 seat views matched over 21 games. A further 3,000 games finished in the browser engine. |
| Native and multiplayer | An adapter test plays every preset with eight human seats under both rulesets. Decisions and private views match the engine. It ran in the 61 workspace tests that passed. One SMS test was skipped, as it needs its own script. |
| Secret steps | Publicly identical games with different secrets look the same to outsiders, including room revisions and deadlines. Checked for every character in all five formats. |
| Guide | 35 checks passed in desktop Chrome, including saves, replays and imports from v8–v10. |
| Multiplayer browser | 48 tests passed in Chromium. The local database suite passed. |
| Type check and builds | preview:check, preview:synth and preview:build passed. Nothing was deployed. |
| Frozen evidence | Every checksum in the v10 guide and the parity study still matches. |

## Since then

- **Decks and powers:** new tests pin all 80 BANG! cards, the 59 Salem town cards and the Secret Hitler powers at every table size from five to ten.
- **Smaller tables:** each format, and Miller’s Hollow, reaches a win for either side at five to nine players in a local room. Every seat’s view was checked for leaks.
- **Preview website, ten seats:** one scripted game of each format finished in real browsers on 23 December 2026. Werewolf ran on website release `bc936e2`, the other four on `6b2fda8`. No answer was lost and no deadline was missed.
- **Preview website, smaller tables:** nine more scripted games finished on 23 December 2026, on website release `6b2fda8` and server release `76b2f8d`. Each reached the result its script played for. No answer was lost, no deadline was missed and no page reported an error. All ten temporary accounts were removed.

  | Format | Players | Winner |
  | --- | --- | --- |
  | Avalon | 5 | Evil |
  | Secret Hitler | 6 | Good |
  | Secret Hitler | 8 | Good |
  | Ultimate Werewolf | 8 | Good |
  | Miller’s Hollow | 8 | Good |
  | Miller’s Hollow | 7 | Evil |
  | Salem | 7 | Good |
  | BANG! | 5 | Evil |
  | BANG! | 8 | Evil |

- **Refused starts:** two of those nine games had their first start refused with a 503, and the automatic retry worked. AWS recorded no throttled requests and no function errors, so the request limit was not the cause. The likely cause is that the API asks for the match workflow’s status before AWS has registered it. This is not confirmed.

- **Whole games against restated rules:** `parity_audit.rs` plays random legal games of BANG!, Salem and both Werewolf editions. After every choice it checks card locations, health, legal targets, allegiances and the winner, without asking the engine. 4,800 games at five to ten seats broke no rule. Four deliberate rule errors were each caught.
- **Phone screens:** every format was opened in all four worlds at 375 pixels wide. The status line no longer stacks into a column in the Velvet Court and Dead Air, and Bramble Bay’s ribbon no longer covers the phase name.
- **Repeating draw card:** when players hold almost the whole BANG! deck, a draw card can draw itself again without end. The rulebook allows this, and a player can stop at any time. The scripted players did not, which stalled 12 of 3,000 simulated ten-player games. They now end the turn.
- **Werewolf days:** reference Werewolf's talk and nominations now have their own clock, 180 seconds by default and set by the host. They used the 30-second voting clock before. Classic Werewolf is unchanged.

## By eye

I looked at guide and multiplayer screens from scripted games. No table of people has played these rules yet.

## Independent reviews

**Stage 5.** Four reviews covered Avalon and Secret Hitler, Werewolf, Salem and BANG!, and every description. The Avalon rulebook was read from page images. One review played 32,160 random games of Avalon and Secret Hitler against its own model of the rules and found no difference in the default games. The [report](REPORT.md#second-rulebook-audit) lists what was corrected. The Secret Hitler role and power tables were first checked from memory, because the text file leaves them out. They have since been [checked against published sources](REPORT.md#card-sources).

**Stage 2.** A separate reviewer compared the code with the rulebooks and reported ten rule errors. I confirmed each one, wrote a failing test and fixed it. The reviewer could not read the Avalon rulebook, so I checked that one from its page images and text. Reading the Miller’s Hollow booklet later turned up one more, the Lovers’ vote.

## Reproduce

Run from the repository root.

~~~sh
cargo test --manifest-path backend/variants/Cargo.toml --locked
cargo test --manifest-path backend/Cargo.toml --workspace --locked
bun run preview:check
bun run preview:test
bun research/Gambit-mechanical-parity/matrix.ts
~~~

[Guide instructions](../Gambit-ability-builder-v11/source/README.md) cover the offline guide. The matrix script fails if a cited test does not exist.
