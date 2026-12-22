# Reproduce Gambit v11

[Game builder](../gambit-characters.html#formats) · [Report](../formats-study/index.html) · [Verification](../VERIFICATION.md)

## Build the guide

The distribution opens offline as supplied. To rebuild, use Bun 1.4.3, Rust 1.95 with Clippy and wasm32-unknown-unknown, Ajv 8, Node 22 or newer, Playwright and desktop Chrome. Run in this directory. Adapt the npm package paths to your checkout.

~~~sh
export PATH="$HOME/.cargo/bin:$PATH"
export AJV_ROOT="$(dirname "$(node -p 'require.resolve("ajv/package.json")')")"
export PLAYWRIGHT_PATH=playwright
bun build.ts
sh check-all.sh
~~~

The default input is [shared](shared/). To build against the multiplayer checkout, set GAMBIT_REPO to that checkout’s absolute path. build.ts validates catalog IDs, names and faction choices, then embeds Rust as WebAssembly alongside the five presets. Output goes to dist. A different binary can invalidate prior recordings. check-all.sh runs the native tests, offline Chrome checks, legacy regressions and study comparisons. For transfer tests, point OLD_GUIDE at a v8 guide and V9_GUIDE at v9. The defaults look for sibling release folders. Missing older releases skip their transfer tests.

## Two rulesets

The build embeds variant-defaults.json as Reference rules and variant-classic.json as Gambit classic. check-all.sh tests the reference rules first with [qa-v11-reference.cjs](qa-v11-reference.cjs). It then runs the v8 to v10 checks on a temporary copy of the same build that opens with classic selected. The published study describes Gambit classic.

## Reproduce the study

Use a separate copy of this folder and its parent release when regenerating results. The study writes into formats-study. From this directory, run the following commands.

~~~sh
bun formats-study.ts
bun formats-study.ts --run
bun qa-formats-evidence.ts
bun qa-formats-report.ts
~~~

The first command checks archived inputs and regenerates the tables and report. The second simulates every game again. The last two verify sampled outcomes against the packaged browser guide and exercise its report. See [study method](../formats-study/README.md) for seeds, caveats and the raw archive. New simulations require updated evidence if game logic changes.

## Where to make changes

| File | Purpose |
| --- | --- |
| [make-catalog.cjs](make-catalog.cjs) | Projects built-in character data from the guide export into the shared registry. Running it writes preview/variant-catalog.json under GAMBIT_REPO or shared. |
| [catalog.rs](shared/backend/variants/src/catalog.rs) | Chooses the active phase, side, conditional effects, compatibility and displayed objectives. |
| [talents.rs](shared/backend/variants/src/talents.rs) | Applies private clues, player decisions, reactions, charges, public announcements and personal objectives. |
| [ending.rs](shared/backend/variants/src/ending.rs) | Resolves team victories, fallbacks and the simulator’s action preferences. |
| [variants.js](variants.js) | Drives the browser picker, five-format comparison, drafts, setup export, replays and simulation. |
| [catalog_actions.rs](shared/backend/variants/tests/catalog_actions.rs) | Exercises information boundaries, conditional triggers, goals and recommendation regressions. |
| [formats-study.ts](formats-study.ts) and [format_study.rs](shared/backend/variants/examples/format_study.rs) | Schedule matched deals and collect outcomes. [formats-report.html](formats-report.html) renders them. |
| [v9 notes](README-v9.md) | Covers the separate classic mission lab, behavior model and earlier batch comparisons. |

The shared Rust source and both preview JSON files correspond to the separate multiplayer checkout. Its React app, room adapter and deployment tools stay in that repository.
