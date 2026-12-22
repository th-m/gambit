# Gambit v9 · Local verification

**Balance target missed.** The closest of the selected settings put five of six scored styles inside 45–55% Good for the lineup with the Vigilante and Saboteur. Its conservative result of 43.41% was 1.59 percentage points below the band. The shared setting covered five of twelve scored combinations. See the [full report](balance/index.html) for results, uncertainty and reproducible inputs.

## What passed

| Check | Evidence |
| --- | --- |
| Baseline and study | Reproduced all 140,000 v8 winner bytes and the 14 independent counts. Verified 7,855,400 games across the six stages. Validation used 700,000 games and a seed held out from selection. The decision audit replayed those same outcomes. |
| Behavior | 37,066 decisions across 336 games checked legal actions, clue weighting, explicit rules and manual choices. In the browser, four 10,000-game batches reproduced 4,959, 3,855, 4,419 and 5,413 Good wins. |
| Shared rules | 23 Rust tests passed. Native and embedded WebAssembly agreed on 507 decisions and 4,096 seat views. The guide completed 1,500 games over five formats and 5–10 players, plus 250 runs of the five named examples. |
| Play and edit | All five starters and five variants finished in private player, Director and batch mode. Tested rewind, replay, import, export, historical estimates, restoring a previous draft and mission timing. Tested editor widths from 320 to 1,280 pixels in desktop Chrome. |
| Earlier data | The 24 existing guide checks in check-all.sh passed. Verified all 158 entries in the original v8 checksum list. Transferred synthetic saves in isolated browser storage. The original v8 folder and personal browser storage were left alone. |
| Multiplayer | All 55 enabled workspace tests and 39 local Playwright tests passed. Eight-seat room tests covered setup round trips, legal choices, filtered views, lock at start, reconnects, private reactions, timeouts and retries. Two simultaneous shield offers with a disconnect, deadline and retry spent one card and preserved the pending choices. |
| Build | Type checks, local preview build, fixture-based hosted build, CDK synthesis and the three ARM64 Lambda archives passed locally. The hosted application code stays in the Gambit repository. |

## Limits

- Simulated win rates depend on assumed player behavior. They have no effect on the odds or choices in a human room. No human balance study was conducted.
- The new shared formats support 20 roles and a limited set of configurable effects. The 100-character mission editor and adaptive behavior model remain separate. The site lobby accepts a versioned setup file from the guide and supports basic edits and JSON editing.
- Playwright covered mobile widths in Chromium. Physical phones, other browser engines and dragging the transfer bookmark into the bookmarks bar were outside this run. The transfer test executed its URL in the old document using synthetic saves.
- The workspace leaves one offline GoTrue integration test ignored. That separate Docker fixture requires a PostgreSQL 17 Alpine image that was unavailable locally. No live SMS or sign-in requests were made.
- Vite warned about a JavaScript chunk larger than 500 kB in the preview build. This is a size warning, and the build completed.
- All tests were local. No cloud deployment, production change or PR merge was performed.

[Guide test record](source/verification-v9.log) · [Study summary](balance/summary.json) · [Run the checks](source/README.md)
