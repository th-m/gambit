# Gambit v9 · Game formats and Avalon balance

[Open the guide](gambit-characters.html) · [Game formats](gambit-characters.html#formats) · [Avalon lab](gambit-characters.html#avalon) · [Read the results](balance/index.html) · [Move earlier saves](transfer.html)

Open **gambit-characters.html** in a desktop browser. Use **Build a game** to find both tools. The guide works offline with its rules embedded. Keep the folder together for linked studies and example files.

## A first playtest

1. Open **Game formats** and choose an inspiration and a table size from 5 to 10 people.
2. Change a rule to start a draft. Inspect **Characters** for role eligibility and **Phases** for when actions happen. Check the interaction diagram for the consequences. Resolve blocking messages before starting.
3. Use **Simulate** for a batch, a private player seat or Director mode. Director can inspect every hand and rewind decisions. The guide runs locally on one device, so use synthetic data for testing. A local file is unsuitable for enforcing private roles between real players.
4. In **Saved games**, name a copy or export a versioned setup. Import the JSON in another guide or in the new multiplayer lobby under **Import or edit setup**. The lobby uses the player count in the file. Every seat needs a human in these games.
5. For a comparison of the original eight-player lineups, go to **Avalon lab**. Choose Shared and Mixed seats to isolate the effect of changing two roles. Choose Swaps and Conservative to see the most difficult remaining matchup. Start a new 10,000-game batch or open the study.

## Five example files

Use **Game formats → Saved games → Import setup** to open these editable eight-seat games. They are original Gambit adaptations. The inspiration names organize play styles.

| File | What to check |
| --- | --- |
| [Field hospital](examples/mission.json) | Turn off Wounds. The Medic keeps a separate investigation that activates at council, observes the mission and reports at trial. |
| [Three Quiet orders](examples/election.json) | The Usurper now needs a later election after three Quiet orders. The original preset still uses two. |
| [Crosswind at dawn](examples/hunt.json) | Select two players at night. Observe the next hunt and receive the private report at dawn. |
| [Six nights](examples/hearing.json) | If no rule settles the game after six nights, count living faction members. A tie is a draw. |
| [Simultaneous shields](examples/marshal.json) | All players answer privately. If multiple shields qualify, only one leaves a hand. Compare with the sequential starter preset. |

The new formats support 20 roles. Ability rows support healing, protection, investigation, strikes and Crosswind observation. The card editor supports attacks, shields, treatment, range equipment and draws. Timing, role eligibility, deck rules and victory settings are checked by the same Rust code offline and in multiplayer. The lobby can edit basic fields and import a detailed guide setup. Its server validates and freezes the setup at the deal.

The original mission studio retains 100 characters and its branching editor. Its player strategies and two measured Avalon lineups use the original mission rules. The new formats have a separate automatic decision model and a smaller set of configurable effects. A batch estimate belongs to its engine and setup. No measured Avalon percentage transfers to a new format. Renaming a setup keeps its estimate. A changed rule or power makes the earlier result historical.

## What to try at a real table

The Vigilante and Saboteur lineup is the strongest candidate. Its own settings gave Good **49.59%** at mixed tables, with five of six scored styles in the 45–55% band. Conservative produced **43.41%**. No tested setting covered every style. The [comparison](balance/README.md) includes both team rates, paired uncertainty, seeds, replays and the single-control experiments.

Use expert deduction, low bluffing, open sharing, 25% Evil coordination and 5% mistakes to reproduce that model. For a comparison with identical assumptions use 0% mistakes in both lineups. In a human playtest, track how often informed Evil teammates both play Fail early and when the Assassin takes the first shot. These are simulator settings only. Human choices remain intact.

## Saves and verification

- [Transfer instructions](source/qa-v9-transfer.md) cover browser storage tied to a specific file. Keep personal backups private. A restore only fills missing collections.
- [Verification and limits](VERIFICATION.md) · [Build and test](source/README.md) · [Source for the shared rules](source/shared/backend/variants/src/lib.rs)
- [Earlier v8 findings](README-v8.md), `avalon/`, `study/`, `simulation-results.json`, `APPROVED.md`, `MECHANICS.md` and the architecture sheet describe the earlier mission experiments. The new study is in **balance/**.
- This package is local. Multiplayer source is in the separate Gambit repository. No hosted deployment is included.
