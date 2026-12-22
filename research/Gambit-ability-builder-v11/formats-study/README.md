# Gambit • Eight-player simulations

[Open the interactive report](index.html) · [Build a game](../gambit-characters.html#formats)

## Five unchanged starters

| Preset | Games | Good | Evil | Draw | Personal wins | Mean rounds |
| --- | --- | --- | --- | --- | --- | --- |
| Avalon | 10,000 | 14.51% | 85.49% | 0.00% | 0 | 3.79 |
| Secret Hitler | 10,000 | 53.74% | 46.26% | 0.00% | 0 | 5.60 |
| Werewolf | 10,000 | 18.36% | 81.64% | 0.00% | 0 | 2.40 |
| Salem | 10,000 | 1.29% | 58.52% | 40.19% | 0 | 6.27 |
| BANG! | 10,000 | 30.38% | 28.84% | 40.78% | 1,218 | 12.15 |

All team percentages use all games, including draws. The Personal wins column counts games where anyone met a personal objective. That can overlap any team result. The default table has one independent Renegade in the card format. In the other four, every seat belongs to Good or Evil.

### Check the endings

- In the mission game, 3,406 games ended on a leader claim. The table completed 3.79 missions on average.
- In the election game, 2,498 games ended with the Usurper elected after the required quiet orders.
- In the hunt, Evil reached pack parity after the vote in 8,164 games.
- In the hearing, 4,019 of 4,019 draws ended without the Nightbinder (100.00%). When that role is eliminated the remaining Evil players cannot initiate the preset’s night strike. A lack of fresh evidence can also prevent a hearing.
- In the card game, 4,078 of 4,078 draws reached the round limit. Both factions still had survivors in 4,078 draws. The decisive rate alone would hide how often the game runs out of rounds.

## Testing every character

The study scheduled 401,600 simulations across the starting games and separate character experiments. 50,000 belong to the five unchanged starters.

- Default character side • 500 valid of 500, 0 blocked. 250,000 games. 17 rows explicitly repeat roles already present, checking against the same default games. These replays add no independent evidence.
- Alternate side • 174 valid, 0 blocked. 87,000 games. Flexible roles play on Evil as well as Good, except the independent Renegade in the card game.
- Follow-up rosters • 3 additional setups and 600 games. When a default substitution logged no event or did not reach its personal objective, a support test added appropriate companions such as a scanner, inheritable actions, a voting office or attacks. Ordinary Minions and Villagers have no special power. These follow-ups are exploratory and selected after the primary run.
- Interaction tests • 7 groups and 14,000 games. These include conflicting information, protection, trials, tracking, observation, inheritance and resource use. Each group changes more than one role.

Each character comparison uses 500 starts against the same seeds in the starter. Replace the last available basic seat of the same faction. The fallback roles are Villager, Minion, Wolf, Deputy and Outlaw. When testing a flexible role already present on Good, put a basic Good character in its place and replace a basic Evil seat with the selected role. Team sizes stay fixed. The independent card-game Renegade remains in that game.

A marker means some activity was recorded for a seat holding that role. This can include clues, powers, objectives, a Judge duty or participation in an Evil strike. A marker on a repeated basic role covers any holder. A zero can reflect an unmet condition, a passive rule or a lack of a dedicated marker. These counts show which rules were exercised. They do not prove that every ability branch was reached.

The guide test also plays through four targeted situations separately from those simulations. It verifies the Dissenter’s private result on a 4–4 vote in the mission and election formats, an allied Assassin firing into Sanctuary’s protection, and the Cartographer comparing sides after a night without a strike. The test checks the recipient’s log and verifies that the message stays out of other logs and the public feed.

Each paired difference uses the Good indicator on the replacement game minus the same indicator in the unchanged game. Draws count as zero for both teams. The 95% interval uses the paired sample standard error. No interval is given if the Good indicator never differs. Individual preset percentages use Wilson intervals. These are exploratory results, with no multiple-comparison adjustment. Common seeds do not force identical deals after a setup changes.

## Changes after the pilot

A Chancellor was vetoing every election. The new chooser checks allies and rivals and can let a proposal through. A veto lasts for one proposal. Extra votes now account for self-preservation and known allies, and Good defends the public Marshal. The pilot rows below use the same rosters and seeds. They are excluded from the final study counts. Each triplet gives Good wins, Evil wins and draws in 500 games.

| Format | Character | Side | Pilot | Current |
| --- | --- | --- | --- | --- |
| Secret Hitler | Chancellor | good | 0 / 0 / 500 | 281 / 214 / 5 |
| Secret Hitler | Chancellor | evil | 0 / 0 / 500 | 254 / 236 / 10 |
| BANG! | Judge | good | 214 / 117 / 169 | 214 / 116 / 170 |
| BANG! | Judge | evil | 2 / 498 / 0 | 153 / 141 / 206 |
| BANG! | Magistrate | good | 214 / 117 / 169 | 214 / 116 / 170 |
| BANG! | Magistrate | evil | 2 / 498 / 0 | 153 / 141 / 206 |

[Pilot outcomes and earlier source hashes](../source/formats-pilot.json). The bundled engine reproduces the current results.

## Reproduction

Open a game or character in the report, download the setup and import it under Saved games. Run 10,000 games for a starter using seed 241022101. For a single substitution or interaction group, use the count shown in its details. Each game advances the seed by one.

The native Rust runner uses the guide’s automatic choices. Evil usually plays Fail when given a secret ballot and favors Quiet orders. The pack favors strikes. The chooser also favors Yes on many votes and concentrates daytime votes on a predictable seat. It does not simulate human bluffing or the separate Avalon strategy lab. The names and decisions are synthetic. No remote services are used.

Run from the included source directory with Bun and Rust available. The first command verifies stored game records and reconstructs the report. The second repeats the entire study and replaces this folder’s results. The third compares the catalog bindings, winners, seat events and personal wins from a sample of every tested configuration against the guide’s embedded WebAssembly module. The final check uses Playwright and desktop Chrome. Set PLAYWRIGHT_PATH if the package lives outside the current directory.

~~~sh
bun formats-study.ts
bun formats-study.ts --run
bun qa-formats-evidence.ts
bun qa-formats-report.ts
~~~

The default rules location is source/shared. GAMBIT_REPO can point at the root of a separate Gambit checkout. The runner requires matching Rust sources, the catalog, the preset definitions and the guide’s exported character list.

[Presets](preset-results.csv) · [Role substitutions](character-effects.csv) · [Interaction groups](interaction-results.csv) · [Follow-ups](support-results.csv) · [Full summary](summary.json) · [All setups](setups.json) · [Source hashes](source-hashes.json) · [Raw games](archive.json.gz)

The archive contains the exact tested configurations and outcome strings in increasing seed order. G means Good, E means Evil and D means draw. Each 0 or 1 in personal, goals and activated records whether any objective succeeded, whether the tested role achieved a personal win, and whether its effect marker was present. Endpoints aggregate the winner, round, surviving Good, Evil and independent counts, night hits, completed missions and Nightbinder survival. No player secrets or identifying data are included.

