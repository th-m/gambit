# Reproduce Gambit v9

Open the [guide](../gambit-characters.html) or [study](../balance/index.html) directly. No build is needed to review the results.

## Build the offline guide

Use Bun 1.4.3, Rust 1.95 with the wasm32-unknown-unknown target and Clippy, and a local Ajv 8 installation. Browser checks use Node 22 or later, Playwright and desktop Chrome. Run from this directory. Supply the absolute paths for your local npm packages when needed.

~~~sh
export PATH="$HOME/.cargo/bin:$PATH"
export AJV_ROOT="$(dirname "$(node -p 'require.resolve("ajv/package.json")')")"
export PLAYWRIGHT_PATH=playwright
bun build.ts
sh check-all.sh
~~~

The build embeds the Rust rules and JSON presets from **shared/** into **dist/gambit-characters.html**. Set GAMBIT_REPO to the root of the multiplayer checkout to use its current rules instead. A changed binary can require a fresh replay and batch. The distribution includes a frozen archive for older estimates. The test suite uses the previous guide next to this release when present. To test migration on a different machine set OLD_GUIDE to its absolute path.

## Reproduce the comparison

Run **node v9-report.cjs** to verify the archived outcomes, ranking, match keys, paired estimates and replays. The [method and commands](../balance/README.md) also cover rerunning all stages and retaining the same holdout seeds. Work in a separate copy before regenerating results, since the scripts replace the local evidence files.

## Source map

| Files | Purpose |
| --- | --- |
| engine.js, strategies.js, sim.js | Mission engine, adjustable player decisions and interactive testing |
| variants.js, variants.html, variants.css | Game formats, setup editor, examples import, saved playtests, Director and Avalon lab |
| shared/backend/variants, shared/preview | Rust rules, WebAssembly interface, replay example and five preset definitions for the offline build |
| qa-v9-*.cjs | Native and browser parity, edits, timing, storage, replays, mobile layouts and study checks |
| v9-*.cjs | Measured lineups, behavior checks, parameter search, observation and reporting |

**Earlier work.** README-v8.md, check-v8.sh, release.cjs, earlier test logs and screenshots describe historical builds. Use check-all.sh for this version. Cargo target directories are build products and excluded from the package.
