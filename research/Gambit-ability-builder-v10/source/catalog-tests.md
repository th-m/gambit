# Gambit catalog verification

## What the checks established

- All 61 original characters have distinct permanent IDs. The 64 powers cover all 18 step types. Villager and Minion have no powers.
- The version 2 JSON Schema accepts the complete catalog, each single-character export and rules with the three legacy arrays removed. The editor also rejects an unbound selection, an excessive minimum, a missing delivery round and delivery before observation. Glassblower intentionally warns that its signal reveals a hidden result.
- The baseline comparison used 20 seeds for each of nine presets at every table size from five through ten. Another 24 seeds for each of the 61 characters put less common triggers into play. These 2,544 games exercised all 64 powers in version 2.
- Version 1 and 2 agreed on the 19,788 seat names and leadership assignments. The private opening clues agreed on who received each clue and the player names disclosed in all 9,596 messages. The comparison ignores phrasing and name order.
- A second version 2 run recreated every character from the step palette, removed its old effects, choices and target arrays, assigned fresh names, character IDs, power IDs and lineup positions, and reran all 2,544 deals. After translating IDs back, the returned results matched exactly. This covers scores, outcomes, eliminations, personal goals, uses and game counters. The check creates these copies programmatically.
- A separate stress check played 5,000 mixed lineups. It compared every seventh automatic game with an interactive run accepting all default choices. The winner and use counts agreed in every comparison.

## What changed

The previous engine selected actions internally. The new engine records individual choices and allows players to decline, wait, time out or follow a branch. Random choices use seat and power order so that renaming, copying or moving a character does not change the draws. The opening deal keeps its original name and clue draws.

Across the 2,544 fixtures, the old engine produced 388 Good wins and the new one produced 655. The winner changed in 767 games. The fixtures deliberately include uneven rosters to exercise rare powers. Treat these figures as a regression comparison only. Reuse a version 2 replay for a controlled comparison of decisions.

Several counts below use different conventions in the two engines. A real warrant and its follow-up decision can each activate a separate power. An Informant can name an heir and later deliver a report. Deal modifiers activate even when no investigator is present. The Herald now offers Pass, Fail and Decline, and records a timeout separately. The new proof rules distinguish an anonymous signal from evidence about its content.

The original game had no input for replaying an identical sequence of manual choices. The baseline checks opening information and records autonomous results. It cannot establish turn-by-turn agreement between the two versions or determine whether a role is balanced in human play.

## Activations by character

The counts include passive activations and follow-ups. An activation can still end early or expire before it delivers information. The two repeatable characters should have zero activations.

| Character | Powers | Version 1 uses | Version 2 uses |
| --- | ---: | ---: | ---: |
| Oathkeeper | 1 | 624 | 624 |
| Standard Bearer | 1 | 115 | 115 |
| Seer | 1 | 216 | 216 |
| Oracle | 1 | 192 | 192 |
| Lamplighter | 1 | 122 | 101 |
| Surveyor | 1 | 24 | 24 |
| Archivist | 1 | 24 | 21 |
| Writ Bearer | 2 | 480 | 810 |
| Vigilante | 2 | 384 | 371 |
| Guardian | 1 | 694 | 685 |
| Soldier | 1 | 4 | 4 |
| Ferryman | 1 | 22 | 19 |
| Locksmith | 1 | 20 | 22 |
| Second Chair | 1 | 21 | 22 |
| Tracker | 1 | 430 | 402 |
| Courier | 1 | 21 | 22 |
| Dead Man’s Switch | 1 | 21 | 19 |
| Informant | 2 | 23 | 25 |
| Glassblower | 1 | 24 | 22 |
| Wakekeeper | 1 | 21 | 22 |
| Villager | 0 | 0 | 0 |
| Lookout | 1 | 35 | 32 |
| Crosswind | 1 | 24 | 24 |
| Night Clerk | 1 | 24 | 24 |
| Dissenter | 1 | 12 | 13 |
| Cartographer | 1 | 118 | 114 |
| Spy | 1 | 2752 | 2726 |
| Chamberlain | 1 | 93 | 93 |
| Assassin | 2 | 697 | 736 |
| Saboteur | 2 | 338 | 446 |
| Fixer | 1 | 72 | 123 |
| Minion | 0 | 0 | 0 |
| Cardsharp | 1 | 40 | 43 |
| Phantom | 1 | 192 | 192 |
| Counterfeiter | 1 | 97 | 104 |
| Signal Spoofer | 1 | 76 | 80 |
| Veilwright | 1 | 146 | 152 |
| Smuggler | 1 | 19 | 23 |
| Forger | 1 | 21 | 23 |
| Eavesdropper | 1 | 21 | 22 |
| Doorman | 1 | 6 | 8 |
| Tailor | 1 | 24 | 24 |
| Bookmaker | 1 | 136 | 125 |
| Undertaker | 1 | 22 | 20 |
| Last Word | 1 | 3 | 9 |
| Judge | 1 | 466 | 455 |
| Advocate | 1 | 15 | 11 |
| Pardoner | 1 | 13 | 29 |
| Herald | 1 | 24 | 24 |
| Coroner | 1 | 18 | 18 |
| Charmer | 1 | 542 | 537 |
| Renegade | 1 | 141 | 139 |
| Detective | 1 | 1953 | 1886 |
| Sleuth | 1 | 240 | 244 |
| Tail | 1 | 204 | 204 |
| Double Agent | 1 | 219 | 224 |
| Wiretapper | 1 | 261 | 264 |
| Inspector | 1 | 201 | 195 |
| Special Prosecutor | 1 | 101 | 98 |
| Kingmaker | 1 | 72 | 59 |
| Opportunist | 1 | 109 | 124 |

## Reproduce the checks

From the source folder, use the saved original guide alongside the version 2 source files. The validator uses the existing Ajv installation. Set `AJV_ROOT` to its absolute package path if it is installed elsewhere.

```sh
node verify-catalog.cjs
node catalog-baseline.cjs
node catalog-scenarios.cjs 5000
```

The verifier creates two local test fixtures. The game comparison prints the exact counts produced by the checked-out engine.
