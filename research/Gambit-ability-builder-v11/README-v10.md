# Gambit v10 · Characters across five formats

[Open the game builder](gambit-characters.html#formats) · [Browse all 100 characters](gambit-characters.html) · [Explore the simulations](formats-study/index.html) · [Bring over local saves](transfer.html)

Open the guide in a desktop browser. The rules run offline. Keep the folder together for links to the studies, example games and data.

## Try one character in different games

1. In **Game formats**, choose a starter and 5–10 seats. Open **Characters → Browse 100 characters**.
2. Search for **Last Witness**. Expand **Compare all five starter presets** to see the trigger and objective for each one. Choose a destination slot and assign the character. A change creates a local draft.
3. In an election with no lethal actions, the Last Witness wants to hold office on the last order, after at least two orders. Add an Assassin. The Last Witness now needs to be the last living member of their faction. The Bellkeeper’s trigger also moves from the first Quiet order to their own death.
4. Change the victory threshold, phase list or a flexible character’s faction. Read the updated details and resolve any conflicts. You can keep an incompatible draft while editing it.
5. Use **Simulate** to play from a private seat, inspect choices and rewind as Director or run a batch. The standalone guide is for testing. The local file holds all hidden roles. Real players should use separate authenticated seats in multiplayer.
6. **Saved games** lets you name a copy or export a setup. In the [report](formats-study/index.html), select a result and download its tested setup. Import it in **Saved games** to change one rule or try a different cast.

## What changed

All 100 built-in characters are available in each format. Medic, Hunter, Wolf, Marshal, Deputy and Outlaw remain available for existing setups. Flexible characters can join either faction. The card game keeps the Renegade independent. Villagers and Minions have no special power. A character can have information, a reaction or a personal goal without gaining a new button.

The same Rust rules supply the guide, automatic choices and multiplayer room logic. The formats use Gambit’s own rules inspired by the five reference games. The classic mission editor still supports its original branching custom characters and strategy experiments. This release brings the built-in cast to the five formats. Custom scripts from the classic editor stay in that editor.

## Read the results

The [eight-player study](formats-study/README.md) separates 50,000 games on the original starting rosters from 351,600 tests of substitutions, alternate sides and interactions. It includes complete setup files, per-character changes, uncertainty, end conditions and pilot corrections. The automatic player model favors some actions and can miss opportunities that people would recognize. Its percentages describe this model only.

## Earlier versions

- For v9, use the built-in backup in **Saved games** and the [restore instructions](transfer.html). Open an older setup as a draft and select **Characters → Enable the full catalog**. Resume an unfinished v9 playtest in v9. Existing browser storage is left in place.
- [v9 notes](README-v9.md) and [v9 verification](VERIFICATION-v9.md) cover the separate [Avalon strategy lab](balance/index.html). The five [example setups](examples/) also come from v9. The [v8 notes](README-v8.md), older studies and architecture sheet describe the original mission work.
- [Verification and limits](VERIFICATION.md) · [Build and test](source/README.md) · [Shared rules](source/shared/backend/variants/src/lib.rs)

The multiplayer changes are in the local Gambit checkout. The archive includes the standalone guide, evidence and shared rules. No change has been deployed.
