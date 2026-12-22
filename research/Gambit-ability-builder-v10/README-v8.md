# Gambit v8 · How strategy changes Avalon

[Compare the two lineups and models](avalon/index.html) · [Open the game builder](gambit-characters.html#builder) · [Read the matched study](avalon/README.md) · [Explore all presets](study/index.html)

**Good won about one game in three at mixed tables.** With the new decision model, play style mattered much less. Evil still won more often under every style we tested. The swaps were most useful at aggressive tables, where they raised Good’s win rate by 5.50 percentage points. At mixed tables the gain was 0.71 points, with a paired 95% interval from −0.44 to +1.86. On an independent check the two mixed tables finished one game apart.

## Compare at eight seats

Select **Avalon · Witness and Judge** under Lineup. The other preset, **Avalon · Vigilante and Saboteur**, replaces the Villager in seat 3 and the Minion in seat 8. Both keep the Judge in seat 2, the random Good Witness, the Seer as Good leader, a random Evil leader and one mission-only shot at 100%, 80%, 60%, 40% or 20%. The separate final-shot control in the report is the older rulebook lineup.

1. Open **Simulate**. Set **10,000** games, seed **810209923**, Mixed Evil ballots and **Adaptive (v8)**. Turn off paired character impact to reproduce a regular batch quickly.
2. Expand **Player strategies** and choose **Mixed seats** for the whole table. Keep seat overrides and custom rules empty. Select **Run games**. Switch to Adaptive (v7) to compare the earlier model with the same deals.
3. Change the lineup and repeat. The interactive comparison’s **Main deals** use that same seed. **Picker deals** use 20001. The guide’s **Target win rate** picker always uses the new model. Its separate fresh sample starts at 90000001.

| Mixed seats · 10,000 games per column | v7 main | v8 main | v8 picker | v8 fresh |
|---|---:|---:|---:|---:|
| Witness and Judge | 50.44% | 32.65% | 32.77% | 32.62% |
| Vigilante and Saboteur | 56.02% | 33.36% | 33.92% | 32.61% |

These are percentages of Good wins. Evil won the remaining games. The main comparison reuses the earlier Avalon study deals to isolate changes. The picker and fresh columns check how stable the estimates are on other deals.

## How decisions changed

- Each nonrandom Evil player weighs the public score, personal exposure, remaining opportunities and number of Fails needed. If either team could clinch, Evil tries to Fail. Quiet early play remains available.
- Before a deciding point, informed allies use alphabetical order on their public names to coordinate. A seat that knows enough earlier allies can vote Pass. The order comes from the deal’s shuffled names. Uninformed players decide independently. A player cannot inspect another ballot.
- The Assassin weighs the current hit chance, the next chance, how clearly a suspect stands out and the risk of missing the opportunity. The Saboteur saves the extra Fail for a two-Fail mission. Aggressive players stop taking random risks in team and target selection when the outcome is at stake.
- Players can still override suggestions. Manual responses and explicit seat and table rules take precedence. Random is an unchanged stress control. Older snapshots retain their original behavior when replayed.

## Why the swaps did so little overall

On mixed tables, Evil appeared on 70.75% of original crews and 79.61% after the swaps. Good led on mission points in 35.89% and 24.34% respectively. Leader outcomes cost Good 3.24 points on the original roster and added 9.02 points on the swapped roster. These opposing effects left the two final results close.

**The most important playtest question is whether people can coordinate like the simulator.** In the swapped lineup, every Evil character knows their allies. With an ordinary Minion, one teammate has no ally list. The simulator gives informed players a shared convention. At a real table, the players have to discover or agree on a convention for themselves.

### Decision checks on the same mixed deals

Each row restores just one earlier behavior or removes a specific tactic, keeping all other v8 decisions active. The first row is the full new model. Changes overlap and should not be added together.

| Decision model | Original Good | Swaps Good |
|---|---:|---:|
| Full v8 | 32.65% | 33.36% |
| Restore v7 Evil ballots | 43.73% | 46.39% |
| Remove only alphabetical coordination | 36.53% | 47.08% |
| Restore v7 Assassin timing | 37.51% | 36.92% |
| Restore v7 Saboteur timing | No Saboteur | 39.38% |
| Restore earlier aggressive risk taking | 31.87% | 32.46% |

[Decision check results](avalon/decision-effects.csv) include 10,000 paired games per available check and strategy. The effect column gives the full model minus the comparison model in percentage points. These experiments change only automated choices. They never change hit rates, ballot thresholds, role knowledge or victory conditions. A failure to coordinate in this experiment means independent votes under the same score-aware policy. It is one way to stress the assumption.

## What to try next

Play these two rosters with the same people. Record how often informed Evil players both submit Fail on an ordinary mission, when the Assassin actually fires, and whether Evil voluntarily lets Good score its third point. Use those observations to calibrate the decision model. The current assumptions have no human playtest calibration. A tighter simulated spread across styles does not establish fairness.

## Files and verification

- [Full comparison and methods](avalon/README.md), [paired differences](avalon/paired.csv), [event counts](avalon/rates.csv) and [exact controls](avalon/results.json).
- [Updated win-rate picker](gambit-characters.html#win-target) and [export](simulation-results.json) for 161 lineups. The target ranks measured results. It never changes a roll or a winner.
- [All experiments](study/REPORT.md), [character impact](study/role-impact.csv) and [prior design scope](APPROVED.md).
- [Rebuild and checks](source/README.md) and [test output](source/final-tests.log). The self-contained guide runs offline. The adjacent study folders supply detailed reports, scripts and data. Keep the v7 guide available for saves tied to its file path. No shared service or production rules changed.
