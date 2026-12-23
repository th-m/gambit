# Eight-player Avalon · Changing how players decide

**Good won 32.65% with the original lineup and 33.36% with the two swaps at mixed tables.** The swaps changed the winner in 34.33% of matched deals. The changes in opposite directions nearly canceled out, leaving a net +0.71 percentage points for Good.

Each strategy played **10,000 matched games per lineup and model**. The main comparison uses the same deals as the previous Avalon balance study. A second batch uses the guide’s starting seed. Both groups of deals were used in earlier research. No game rules changed between models.

**Original** uses Avalon · Witness and Judge. The Seer leads Good with four Villagers, including a Judge. The Assassin, Insider and Minion have a random Evil leader. A random Good player has Witness duty. The Assassin gets one mission shot at 100%, 80%, 60%, 40% or 20% accuracy in order of played missions.

**Swaps** replaces the Villager in seat 3 with the Vigilante and the Minion in seat 8 with the Saboteur. Both tables retain the same leadership settings, Judge, Witness and shot rules. A separate final-shot control appears below.

## Main comparison · seed 810209923

Cells show Good wins. Evil wins the remainder. Each change is measured in percentage points. The rightmost column compares both lineups with v8 reasoning.

| Strategy | Original v7 | Original v8 | Change | Swaps v7 | Swaps v8 | Change | Swaps − original |
|---|---:|---:|---:|---:|---:|---:|---:|
| Role defaults | 40.62% | 32.44% | -8.18 | 55.96% | 31.77% | -24.19 | -0.67 |
| Aggressive | 25.89% | 25.52% | -0.37 | 39.08% | 31.02% | -8.06 | +5.50 |
| Cautious | 66.46% | 37.55% | -28.91 | 63.43% | 37.50% | -25.93 | -0.05 |
| Opportunistic | 46.39% | 34.08% | -12.31 | 57.80% | 34.53% | -23.27 | +0.45 |
| Conservative | 88.31% | 35.76% | -52.55 | 68.60% | 36.78% | -31.82 | +1.02 |
| Random | 36.78% | 36.78% | 0.00 | 33.71% | 33.71% | 0.00 | -3.07 |
| Mixed seats | 50.44% | 32.65% | -17.79 | 56.02% | 33.36% | -22.66 | +0.71 |

### Sensitivity to play style

The absolute difference between aggressive and conservative tables moves from 62.42 to 10.24 points in the original and from 29.52 to 5.76 points with the swaps.

| Lineup and model | Good range | Worst miss from 50 | Worst across five styles | Mean across five styles |
|---|---:|---:|---:|---:|
| Witness and Judge · v7 | 25.89–88.31% | 38.31 | 38.31 | 18.37 |
| Witness and Judge · v8 | 25.52–37.55% | 24.48 | 24.48 | 16.93 |
| Vigilante and Saboteur · v7 | 33.71–68.60% | 18.60 | 18.60 | 11.34 |
| Vigilante and Saboteur · v8 | 31.02–37.50% | 18.98 | 18.98 | 15.68 |

All distances are percentage points. The five uniform styles exclude Random and Mixed seats. Random tests unstructured play. Mixed assigns one of the five styles independently to each seat for each deal.

### What changed inside the games

Each pair below runs from v7 to v8. The Fail rate counts eligible Evil ballots and excludes the Saboteur’s bonus. Mission failure counts only played missions. Hits are accurate mission shots before defenses. A reversal changes the winning side from the mission score to the final outcome.

| Lineup and strategy | Fail rate | Failed missions | Assassin shots | Hits | Trials | Reversals to Good | Reversals to Evil |
|---|---:|---:|---:|---:|---:|---:|---:|
| Original · aggressive | 90.06% → 76.71% | 64.32% → 64.13% | 9,533 → 9,572 | 8,030 → 8,086 | 8,894 → 8,884 | 382 → 302 | 461 → 515 |
| Original · conservative | 22.83% → 59.52% | 26.75% → 51.15% | 1,095 → 9,207 | 273 → 6,496 | 1,152 → 2,754 | 55 → 315 | 63 → 895 |
| Original · mixed | 54.87% → 64.53% | 47.89% → 56.27% | 6,311 → 9,368 | 4,258 → 7,372 | 6,905 → 7,075 | 278 → 347 | 637 → 671 |
| Swaps · aggressive | 89.98% → 59.67% | 63.36% → 67.78% | 9,643 → 9,651 | 8,768 → 8,769 | 8,480 → 8,474 | 1,179 → 1,135 | 310 → 244 |
| Swaps · conservative | 22.87% → 50.51% | 35.23% → 56.32% | 1,715 → 9,801 | 481 → 7,442 | 2,923 → 3,932 | 919 → 1,391 | 879 → 479 |
| Swaps · mixed | 51.48% → 52.08% | 52.82% → 60.91% | 6,190 → 9,625 | 4,575 → 8,242 | 7,258 → 7,144 | 1,351 → 1,248 | 377 → 346 |

At Good match point the tactical policy treats each available Fail as urgent. The count below measures votes on those missions. A single Fail may still be insufficient when the fourth mission takes two. Coordination counts a Pass when enough known allies had priority. The bonus is a separate Saboteur ability.

| v8 mixed seats | Match-point Fails / opportunities | Coordinated Passes | Saboteur bonus uses, v7 → v8 | Vigilante uses, v7 → v8 |
|---|---:|---:|---:|---:|
| Witness and Judge | 14,583 / 14,583 | 13,609 | — | — |
| Vigilante and Saboteur | 16,268 / 16,268 | 31,429 | 7,304 → 3,423 | 9,203 → 8,489 |

### Why the two mixed tables finished so close

The lineup with the Vigilante and Saboteur put Evil on more crews. It also gave Good another way to kill the Evil leader. Here is how mission points and leader outcomes combined on those same plays.

| v8 mixed seats | Evil captains | Evil on crew | Good on points | Net from reversals | Final Good |
|---|---:|---:|---:|---:|---:|
| Witness and Judge | 47.24% | 70.75% | 35.89% | -3.24 pp | 32.65% |
| Vigilante and Saboteur | 58.86% | 79.61% | 24.34% | +9.02 pp | 33.36% |

The point result keeps earlier deaths and crew changes. Net reversals measure only the difference between that result and the winner after leader resolution. These numbers describe where the gap appears in the simulation. They cannot establish what would happen if assassination were removed altogether.

### Same deals, different rosters under v8

| Strategy | Changed to Good | Changed to Evil | Net change | Paired 95% interval |
|---|---:|---:|---:|---:|
| Role defaults | 1,672 | 1,739 | -0.67 | -1.815 to +0.475 |
| Aggressive | 1,800 | 1,250 | +5.50 | +4.423 to +6.577 |
| Cautious | 1,770 | 1,775 | -0.05 | -1.217 to +1.117 |
| Opportunistic | 1,789 | 1,744 | +0.45 | -0.715 to +1.615 |
| Conservative | 1,805 | 1,703 | +1.02 | -0.141 to +2.181 |
| Random | 940 | 1,247 | -3.07 | -3.985 to -2.155 |
| Mixed seats | 1,752 | 1,681 | +0.71 | -0.438 to +1.858 |

The two swaps are one combined intervention. These results do not isolate each character’s contribution.

## Picker replication · seed 20001

Cells show Good wins. Evil wins the remainder. Each change is measured in percentage points. The rightmost column compares both lineups with v8 reasoning.

| Strategy | Original v7 | Original v8 | Change | Swaps v7 | Swaps v8 | Change | Swaps − original |
|---|---:|---:|---:|---:|---:|---:|---:|
| Role defaults | 41.06% | 31.62% | -9.44 | 56.34% | 31.28% | -25.06 | -0.34 |
| Aggressive | 25.61% | 25.05% | -0.56 | 38.54% | 31.01% | -7.53 | +5.96 |
| Cautious | 65.90% | 37.47% | -28.43 | 62.70% | 37.42% | -25.28 | -0.05 |
| Opportunistic | 46.19% | 34.40% | -11.79 | 57.57% | 34.57% | -23.00 | +0.17 |
| Conservative | 88.55% | 35.89% | -52.66 | 67.54% | 36.64% | -30.90 | +0.75 |
| Random | 37.25% | 37.25% | 0.00 | 33.75% | 33.75% | 0.00 | -3.50 |
| Mixed seats | 50.10% | 32.77% | -17.33 | 56.76% | 33.92% | -22.84 | +1.15 |

## Secondary control · Avalon with a final shot

The rulebook-inspired preset uses the original eight character seats without Witness or Judge. The Assassin can use the final shot when Evil trails. This table checks the older meaning of “original Avalon” separately on the main seed.

| Strategy | v7 Good | v8 Good | Change | Paired 95% interval |
|---|---:|---:|---:|---:|
| Role defaults | 26.47% | 21.45% | -5.02 | -5.706 to -4.334 |
| Aggressive | 17.15% | 16.81% | -0.34 | -1.070 to +0.390 |
| Cautious | 39.28% | 22.49% | -16.79 | -17.859 to -15.721 |
| Opportunistic | 27.50% | 20.31% | -7.19 | -8.074 to -6.306 |
| Conservative | 44.26% | 25.50% | -18.76 | -19.887 to -17.633 |
| Random | 27.11% | 27.11% | 0.00 | 0.000 to 0.000 |
| Mixed seats | 29.76% | 20.84% | -8.92 | -9.817 to -8.023 |

## How to read and reproduce

The same seed, crew rules, leadership settings, role definitions and strategy assignments are used within each matched pair. Games may diverge after any choice. The two main tables account for 140,000 updated-model games in each batch. Including the separate control, both models and both batches brings the total to 840,000 executions. The seed sequences do not overlap. All 280,000 available archived v7 winners matched individually.

A win rate near 50% has a nominal 95% sampling margin near one percentage point. Paired intervals use the sample standard error of the per-deal difference in Good wins (−1, 0, +1), multiplied by 1.96. These are individual comparisons within the simulator. They do not include uncertainty about human behavior.

Run <code>node v8-avalon.cjs</code> from the source directory to reproduce this comparison after building the guide. Run <code>node v8-avalon.cjs --verify</code> to check the stored results against the rebuilt picker. Each binary row contains 10,000 winner bytes in deal order, 1 for Good and 0 for Evil. The results file lists the row order for both binary files. Mission-only Assassin counters exclude the final shot. The assassinUses column includes final activations.

[Game builder](../gambit-characters.html#builder) · [Rates and events](rates.csv) · [Paired differences](paired.csv) · [Balance by model](balance.csv) · [Definitions and raw counts](results.json) · [Winners](winners.bin) · [Archived controls](controls.bin) · [Runner](../source/v8-avalon.cjs)
