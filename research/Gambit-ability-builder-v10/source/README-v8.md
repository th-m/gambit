# Gambit ability builder v8

[Open the guide](../gambit-characters.html) · [Release notes](../README.md) · [Simulation report](../study/REPORT.md) · [Approved scope](../APPROVED.md)

## Decision model and Avalon comparison

V8 is the default for new adaptive simulations. Use cfg.tactics = false for the previous adaptive policy. Classic sets cfg.social = false. Snapshots include the model choice. Records without a tactics flag are read with legacy tactics. The engine computes proposals from the public state and the acting seat’s own beliefs. The strategy resolver applies manual choices and explicit decision rules ahead of tactical suggestions. Random provides the legacy control.

The [matched comparison](../avalon/index.html) uses seed 810209923 from the prior balance study, plus picker seed 20001. The v8 picker separately checks the two lineups against seed 90000001. The [main runner](v8-avalon.cjs) records decisions, pairs winners by deal and validates archived controls. The [decision checks](decision-effects.cjs) substitute one policy at a time in an isolated in-memory test, using the compiled v8 catalog. The game code is unchanged. The report uses the shared offline comparison template. The v7 prefix in several filenames and preset IDs preserves references to existing configurations.

## Match and verify a lineup

The win-rate controls compare the original player count, ordered roster including offices, extra characters and objectives, leadership, trial and Assassin settings, normalized game rules and strategy. Edited rules have to match a measured setup to get an estimate. Results in the picker are exclusive to two-team outcomes. The simulator separately counts exclusive personal wins. Distances use unrounded win counts. When gaps tie, the current lineup wins, then the preset ID.

The original 64 presets and 30 additional fixed tables use win-study.cjs and rulebook-lineups.json. Another 67 configurations are reproducible directly from v7-variants.cjs and v7-study.cjs. The remaining study cells include controls, redeals, wound edits and sabotage tests. Mixed-seat results use mixed-study.cjs. The build checks both simulation fingerprints, validates every row, embeds the same seeded strategy assignment and displays fresh samples separately. The browser never uses the target percentage to control a game.

## Reproduce the release

The supplied measurements are sufficient for a normal rebuild. Run these commands from the source folder with the installed dependencies described under Rebuild.

~~~sh
bun build.ts
sh check-all.sh
node release.cjs
~~~

Only regenerate the study after changing simulation inputs. A preparation build omits the win-rate picker. Run all steps before distributing a new version. The optional WORKERS variable controls the study runners.

~~~sh
bun build.ts --prepare-study
node win-study.cjs
node v7-study.cjs
node mixed-study.cjs
node v7-attribution.cjs
node v7-report.cjs
node v8-avalon.cjs
node decision-effects.cjs
node avalon-chart.cjs
sh check-all.sh
node release.cjs
~~~

## Implementation map

- **rules-build.ts**, **rules-ui.js** and **rules-ui.css** integrate the game options, compatibility checks, saved rules and priority controls with the original offline guide.
- **catalog.js**, **editor.js** and **describe.js** define per-power probabilities, wounds, treatment, validation and descriptions. The 100 built-in characters use 23 step types. The Medic recipe and custom characters also use the heal step.
- **engine.js** controls the order of mission events, injury clocks, eligibility, evidence, trials and victory. **experiments.js** implements the optional election, Marshal, investigator, night and disclosure rules.
- **strategies.js** and **sim.js** handle seat choices, batch runs, per-player views, rewinds and team versus personal wins. **win-target.js** presents matching simulation data and a seven-style comparison.
- **v7-study-check.cjs** compares selected game objects and stored winner bytes, then repeats whole browser batches. **qa-win-target.cjs** traverses all 161 configurations. **qa-compatibility.cjs** creates three custom characters and checks the health restrictions in an offline browser.

## Salem update

**salem.ts** adds 17 characters and links five existing cards to their Salem counterparts. Select **Salem** in the gallery or seat picker. After rebuilding, run **node qa-salem-filter.cjs** to verify both menus, the card comparisons and saved notes in an isolated browser. The tests use a disposable local browser profile.

## Explore the diagrams

Open **Diagrams** in the guide header and use the menu to switch between the six builder diagrams and **Character flowchart**. The Crosswind and Writ Bearer examples link directly to their preset charts.

Select a character card and choose **Flowchart** to read its starting information, triggers, decisions and effects. The arrows switch characters. Each power starts at its own trigger. The two sides of a fork show the available paths. The chart shows the rules, while the simulator shows which path a player took.

In the character builder, **Live flowchart** follows the selected power as you edit. Select a step to jump to its controls. **Full flowchart** shows all powers in the unsaved draft. The guide builds these charts from the same definitions as the simulator, including saved custom characters.

Bookmarks include [Architecture](../gambit-characters.html#diagrams), [Crosswind](../gambit-characters.html#flow-crosswind) and [Writ Bearer](../gambit-characters.html#flow-writ-bearer). For another character, append `#flow-` and its definition ID to the guide URL.

![Writ Bearer can strike the warrant target or grant a pardon.](Writ-Bearer-flow.png)

## Map a lineup

Open [Interaction map](../gambit-characters.html#interactions) for your last saved lineup. In **Build a game**, choose **Map** beside **Redeal** or open **Interactions** to watch the matrix change while you swap characters. Resolve any blocking lineup warnings first.

- **Matrix** shows the whole lineup. Read from the player in a row to the player at the top of a column. Select a marked cell to inspect the connection. If the same two players have several links, use the arrows above the diagram to switch between them.
- **Player paths** centers the diagram on one seat. Arrows point from the subject of a clue or the source of an effect to the player who learns, responds or is affected. A clue about someone can be entirely passive. Select a connected player to see the explanation, then select a power to open its flowchart.
- **Opening deal only** uses the exact clues in the current sample deal. The designer can see which candidate is a decoy. The Oracle sees only the candidates in the private message. Choose **Redeal** to draw fresh clues.
- **Triggers** includes direct reactions and opportunities that depend on choices. For example, a witness may submit an anonymous tip, the Judge may open a trial, and the Pardoner may intervene when the vote takes place. A witness who received a signal can be a different player from the one who sent it.

Try **Trial by vote** with eight players. Select **Map**, **Player paths** and **Triggers**, then follow the player with the Judge office. Select the Pardoner to see when a pardon becomes available.

![Incoming evidence and the Judge’s connection to the Pardoner](Trial-paths.png)

This is a designer view. The map uses the actual deal and both primary and office abilities. Later links describe possible interactions, including both branches of custom decisions. They do not guarantee a legal sequence in a particular match. The diagram does not enumerate every combination of timing, player choices, transfers and deaths. Use **Director** in the simulator to check a specific playthrough.

## Build Crosswind

Open **Character schema** and expand **Build Crosswind from a blank character** for the in-guide recipe. You can also search for Crosswind and select **Use as preset**.

1. Start with a blank character, choose Good, open **Abilities** and add a power. Choose a mission commitment, rounds 1–2, any seat, once.
2. Add **Choose players**. Select two other living players and save the group as `targets`. Change **How many** to three or four for a wider watch.
3. Add **Observe activity**. Check whether anyone in `targets` used a voluntary power at the next played mission reveal. Store the answer in `found`.
4. Add **Deliver a report**. Give the ability owner a private, accurate answer from `found`. Set credible evidence to **Verified activity**. An ordinary negative result creates no proof.
5. For a delayed answer, set the report to a specific round reveal and choose round 4. Changing the observation instead watches round 4. Setting activation to round 4 changes when you pick the players. Watching the next mission from there may require round 5.

The timeline on the right jumps to each setting. Open **More settings** to choose skipped-round handling and what to do when the game ends early. A pending step normally expires at game end. If explicitly set to resolve in the final, an outstanding mission check uses the last played mission when available. A skipped round has no mission activity.

![A four-person watch that observes the next mission and delivers the answer in round 4](Crosswind-four.png)

## Adaptive reasoning

The default engine enables the observer in **engine.js**. Use **cfg.social = false** for the previous model. **cfg.bluff = false** suppresses otherwise-selected deceptive claims in adaptive simulations. The v8 Avalon batches retain bluffing. **specific.js** maps a delivered report to the recipient’s view. Raw ballots, judges’ evidence and unseen players in an aggregate report are excluded. **strategies.js** records the reasoning mode in a replay. **sim.js** restores old replays in Classic mode. Role data and scenario definitions remain unchanged.

**social-check.cjs** exercises private reports and anonymous signals, belief updates, corroboration, the previous model’s Starter 20009 rewind and Classic equivalence when the v3 folder is present. **qa-social-ui.cjs** checks the selector, event perspectives, aggregate metrics and existing replay compatibility in Chrome.

## Playtest the rules

Select **Save & simulate**. Check which seat the editor will replace before saving. If a rule requires another role, resolve lineup warnings first. The table has three modes.

- **Play as a character** pauses for your choices and shows that seat’s private messages and table events. The local guide is a design tool. The designer can separately inspect any seat in the game builder.
- **Director** exposes all events and decisions. Finish automatically, search the rewind list for an answer or ability, then rewind and answer differently. Earlier choices remain fixed. Later turns run again. **Original replay** restores the prior path.
- **Batch** plays 1–10,000 automatic games. Use the same lineup, seed and game count to compare two strategy settings. Seat rules run before table rules. The first applicable rule whose probability check succeeds wins. Scores use the seat’s own knowledge and preferences. The fallback uses the selected style.

Paired games disable one character’s full set of powers and special knowledge while keeping the same deals. The Good win-rate change is measured in percentage points. A flip means the winner changed. Use the example game to switch the powers on and off. Rewinding a single choice tests a narrower question. Manual games and cancelled batches do not contribute to batch totals.

Branch statistics count events. An individual vote can produce several responses. A group vote can resolve a single path for the group. A chosen branch can expire before its report arrives. A positive result, the private report, a public statement and admissible evidence are distinct. A false tip cannot establish that a player committed the act described.

## Storage and rollback

- Your custom characters, replays and lineups are local to this browser. Save replays explicitly. They include a copy of the active rules, setup, seed, strategies and responses. They have no cloud backup. Browser storage limits and clearing site data can affect them.
- The guide reads available version 1 and 2 saves, creates separate v3 storage copies and preserves the old library and lineups. Review notes retain their previous character IDs. Missing references are reported before saving the affected data.
- [Original guide and data](original) contains the three prior files. To revert, preserve the new files separately and restore all three originals to the original location. Version 1 will only read its older library and lineups.
- [Catalog](../gambit-characters.json) and [JSON Schema](../gambit-characters.schema.json) correspond to the built-in guide. A single-character download uses the same versioned wrapper with one character. Executable rules are in `powers[].steps`. Legacy arrays are optional migration fields. The editor performs additional checks on references, timing and nested branches.

## Verification

The [test log](final-tests.log) covers all 100 presets, 110 powers, 24 step types including the custom healer, strategy controls, editor, diagrams, invalid configurations, replay behavior and the study checks. The [prior audit regressions](audit.log) and [replay verification](../study/check.log) are separate. The [catalog report](catalog-tests.md) documents the first 61 characters as historical context. [Baseline results](baseline-results.txt) contain the comparison and per-character activation counts.

## Rebuild

The source folder contains the original guide, builder modules, CSS, transformation script and regression checks. Keep [the diagram source](../gambit-character-builder.html) alongside this folder when rebuilding. The build embeds all six figures in the offline guide and writes to a separate `dist` folder. It never updates the guide in Documents automatically.

Run `bun build.ts` from this folder using Bun 1.4.3 and Ajv 8.20.0. The default Ajv path points to the local Ogentic checkout. Set `AJV_ROOT` to the installed Ajv package directory when working elsewhere.

For the complete suite run `sh check-all.sh` with Node, Google Chrome and Playwright available (tested with 1.67.0-alpha-2026-12-17). Set `PLAYWRIGHT_PATH` to an existing Playwright package directory if it is outside normal Node resolution. Each browser test uses a temporary, isolated profile. No deployed application, backend or AWS account is required.


Run **sh check-audit.sh** to replay the original correction suite from the neighboring Gambit-audit-corrections folder against this build. The earlier guide and audit inputs stay untouched. The default build outputs go to **dist**. Compare the release copies against that directory after rebuilding.

The expansion catalog and seat assignments live in **expansion.ts**. The schema, editor controls, engine, projections and simulation tests share the same step names. **layers.ts** extends the original handbook, **seat-layers.js** implements the per-player controls, and **layer-checks.js** checks prerequisites across the full seat. **expansion-check.cjs** exercises the new exported lineups, compares the team totals to individual games and tests deterministic replays. **qa-v3.cjs** uses an offline browser to build, save, assign and simulate a new character.
