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

## By eye

I looked at guide and multiplayer screens from scripted games. No table of people has played these rules yet.

## Independent reviews

**Stage 5.** Four reviews covered Avalon and Secret Hitler, Werewolf, Salem and BANG!, and every description. The Avalon rulebook was read from page images. One review played 32,160 random games of Avalon and Secret Hitler against its own model of the rules and found no difference in the default games. The [report](REPORT.md#second-rulebook-audit) lists what was corrected. The Secret Hitler role and power tables were checked against the published counts from memory, because the text file leaves them out.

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
