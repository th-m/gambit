# Can both lineups reach 50/50?

**The two extra roles get closest.** With their own settings, five of six strategies put Good between 45% and 55%. Conservative still favors Evil at 56.59%. No selected profile passed every strategy on fresh deals.

[Open the Avalon lab](../gambit-characters.html#avalon) and set the seed to **1691172581** for the fresh results. Select the same profile and play style for both lineups. Seed 810209923 reproduces the earlier v8 comparison.

The original lineup uses a Seer, four Villagers including the Judge, an Assassin, an Insider and a Minion. The second gives seat 3 the Vigilante and replaces the Minion in seat 8 with the Saboteur. Both include the Witness, a Seer leader for Good, a random Evil leader and mission-only Assassin chances of 100%, 80%, 60%, 40% and 20%.

Each cell uses 10,000 held-out games. The target applies to each of six styles separately. Random is an unscored stress test. The fixed rules and player inputs make it possible to compare the same deal across settings.

## Good wins by strategy

Use the **Shared** columns to compare the roles directly. A positive difference means the two replacements helped Good. Parentheses give paired 95% intervals in percentage points.

| Style | Original · shared | Swaps · shared | Swaps − original, pp | Original · own | Swaps · own |
| --- | --- | --- | --- | --- | --- |
| Role defaults | 49.86% | 60.83% | +10.97 (+9.83 to +12.11) | 51.44% | 53.96% |
| Aggressive | 39.33% | 49.47% | +10.14 (+9.02 to +11.26) | 40.46% | 45.49% |
| Cautious | 47.09% | 58.21% | +11.12 (+9.98 to +12.26) | 48.65% | 54.42% |
| Opportunistic | 46.82% | 59.47% | +12.65 (+11.52 to +13.78) | 48.13% | 52.52% |
| Conservative | 37.87% | 43.76% | +5.89 (+4.73 to +7.05) | 38.55% | 43.41% |
| Random | 36.61% | 33.77% | -2.84 (-3.75 to -1.93) | 36.61% | 33.77% |
| Mixed seats | 44.19% | 54.13% | +9.94 (+8.80 to +11.08) | 45.28% | 49.59% |

For Mixed seats the swaps gained **9.94 points** under identical behavior. Of 10,000 matched games, 2,229 switched to Good and 1,235 to Evil. Three styles then favored Good above 55% and Conservative stayed below 45%.

| Settings | In band | Limiting lineup | Limiting style | Good | Gap to 50 | Outside band |
| --- | --- | --- | --- | --- | --- | --- |
| Shared | 5 of 12 | Original | Conservative | 37.87% | 12.13 pp | 7.13 pp |
| Original only | 4 of 6 | Original | Conservative | 38.55% | 11.45 pp | 6.45 pp |
| Swaps only | 5 of 6 | Swaps | Conservative | 43.41% | 6.59 pp | 1.59 pp |

**Both teams.** Each cell below gives Good / Evil, then the absolute distance from 50% in points. Random is shown for reference only.

| Style | Original · shared | Swaps · shared | Original · own | Swaps · own |
| --- | --- | --- | --- | --- |
| Role defaults | 49.86% / 50.14% · 0.14 | 60.83% / 39.17% · 10.83 | 51.44% / 48.56% · 1.44 | 53.96% / 46.04% · 3.96 |
| Aggressive | 39.33% / 60.67% · 10.67 | 49.47% / 50.53% · 0.53 | 40.46% / 59.54% · 9.54 | 45.49% / 54.51% · 4.51 |
| Cautious | 47.09% / 52.91% · 2.91 | 58.21% / 41.79% · 8.21 | 48.65% / 51.35% · 1.35 | 54.42% / 45.58% · 4.42 |
| Opportunistic | 46.82% / 53.18% · 3.18 | 59.47% / 40.53% · 9.47 | 48.13% / 51.87% · 1.87 | 52.52% / 47.48% · 2.52 |
| Conservative | 37.87% / 62.13% · 12.13 | 43.76% / 56.24% · 6.24 | 38.55% / 61.45% · 11.45 | 43.41% / 56.59% · 6.59 |
| Random | 36.61% / 63.39% · 13.39 | 33.77% / 66.23% · 16.23 | 36.61% / 63.39% · 13.39 | 33.77% / 66.23% · 16.23 |
| Mixed seats | 44.19% / 55.81% · 5.81 | 54.13% / 45.87% · 4.13 | 45.28% / 54.72% · 4.72 | 49.59% / 50.41% · 0.41 |

Switching from shared to lineup-specific settings changes the behavior assumptions. For Swaps, 5% mistakes trim the high rates. Conservative moves by −0.35 points, with an interval from −1.43 to +0.73, so the direction is uncertain. Treat this as sensitivity to how humans play. The setting should never force a live player to make an error.

## Five controls, fixed rules

| Profile | Coordination | Deduction | Bluffing | Sharing | Mistakes |
| --- | --- | --- | --- | --- | --- |
| v8 | 100% | intermediate | medium | selective | 0% |
| Independent | 0% | intermediate | medium | selective | 0% |
| Shared | 25% | expert | low | open | 0% |
| Original | 0% | expert | low | open | 0% |
| Swaps | 25% | expert | low | open | 5% |

**Original** · The v8 default and independent control below use the same fresh deals as both selected settings. Independent switches off priority among known Evil allies. All other defaults remain active.

| Style | v8 | Independent | Shared | Own | Shared − v8, pp | Own − shared, pp |
| --- | --- | --- | --- | --- | --- | --- |
| Role defaults | 33.24% | 37.51% | 49.86% | 51.44% | +16.62 (+15.62 to +17.62) | +1.58 (+1.21 to +1.96) |
| Aggressive | 26.06% | 29.70% | 39.33% | 40.46% | +13.27 (+12.43 to +14.11) | +1.13 (+0.84 to +1.42) |
| Cautious | 37.52% | 42.76% | 47.09% | 48.65% | +9.57 (+8.54 to +10.60) | +1.56 (+1.20 to +1.92) |
| Opportunistic | 34.38% | 38.81% | 46.82% | 48.13% | +12.44 (+11.46 to +13.42) | +1.31 (+0.97 to +1.65) |
| Conservative | 36.04% | 37.37% | 37.87% | 38.55% | +1.83 (+0.87 to +2.79) | +0.68 (+0.35 to +1.01) |
| Random | 36.61% | 36.61% | 36.61% | 36.61% | 0.00 (0.00 to 0.00) | 0.00 (0.00 to 0.00) |
| Mixed seats | 32.01% | 36.61% | 44.19% | 45.28% | +12.18 (+11.22 to +13.14) | +1.09 (+0.76 to +1.42) |

**Swaps** · The v8 default and independent control below use the same fresh deals as both selected settings. Independent switches off priority among known Evil allies. All other defaults remain active.

| Style | v8 | Independent | Shared | Own | Shared − v8, pp | Own − shared, pp |
| --- | --- | --- | --- | --- | --- | --- |
| Role defaults | 31.77% | 47.76% | 60.83% | 53.96% | +29.06 (+27.96 to +30.16) | -6.87 (-7.88 to -5.86) |
| Aggressive | 30.72% | 40.81% | 49.47% | 45.49% | +18.75 (+17.82 to +19.68) | -3.98 (-4.90 to -3.06) |
| Cautious | 37.99% | 54.23% | 58.21% | 54.42% | +20.22 (+19.10 to +21.34) | -3.79 (-4.82 to -2.76) |
| Opportunistic | 35.53% | 49.63% | 59.47% | 52.52% | +23.94 (+22.87 to +25.01) | -6.95 (-7.96 to -5.94) |
| Conservative | 36.75% | 42.51% | 43.76% | 43.41% | +7.01 (+5.88 to +8.14) | -0.35 (-1.43 to +0.73) |
| Random | 33.77% | 33.77% | 33.77% | 33.77% | 0.00 (0.00 to 0.00) | 0.00 (0.00 to 0.00) |
| Mixed seats | 32.95% | 45.84% | 54.13% | 49.59% | +21.18 (+20.10 to +22.26) | -4.54 (-5.54 to -3.54) |

The 14 single changes and their control used a separate set of 10,000 deals per cell. Expert deduction alone helped the original lineup most. In Aggressive it raised Good from 24.91% to 31.69%. For Swaps, independent votes alone moved Aggressive from 30.33% to 40.21%. Neither change by itself reached the target. [All single-control effects](single.csv)

## How the decisions changed

Look at Conservative and Aggressive under the same shared settings. Conservative waits before the Assassin fires. Its Judge holds fewer trials, and more crews include Evil. Aggressive allies often both submit Fail early, giving the table a stronger clue when those votes appear in the public count.

| Lineup · style | Evil on crew | Fail votes | Both Fail, M1–2 | M1 shot | Trial | Good by score | Good overall |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Original · Aggressive | 60.3% | 89.4% | 62.0% | 44.3% | 89.3% | 42.59% | 39.33% |
| Original · Conservative | 69.1% | 65.1% | 16.3% | 0.0% | 22.1% | 47.75% | 37.87% |
| Original · Mixed seats | 61.8% | 72.1% | 27.8% | 27.9% | 66.7% | 50.45% | 44.19% |
| Swaps · Aggressive | 57.8% | 83.8% | 61.3% | 60.3% | 85.6% | 46.25% | 49.47% |
| Swaps · Conservative | 72.9% | 59.5% | 15.7% | 0.0% | 37.8% | 35.78% | 43.76% |
| Swaps · Mixed seats | 61.2% | 65.0% | 27.0% | 39.8% | 68.5% | 49.87% | 54.13% |

Crew rates use missions. Fail rates use unforced Evil ballots. Both Fail counts pairs of mutually informed Evil voters on missions 1 and 2, before a deciding score. A crew with three such voters supplies three pairs. Shot and trial rates use games. These are observed behaviors and can move together.

**Conservative, original lineup.** Better reads help Good reach 47.75% on mission points. Leader outcomes then cost a net 9.88 points. The Seer dies in 31.68% of games and the Evil leader in only 5.58%. Swaps reverses the pressure. Good wins just 35.78% on points but finishes at 43.76%.

| Lineup · Mixed seats | Early double Fail | Evil on crew | Trials | Good leader dies | Evil leader dies | Good by score | Good overall |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Original · v8 | 0.0% | 70.9% | 71.1% | 28.3% | 8.6% | 35.43% | 32.01% |
| Original · independent | 37.1% | 65.4% | 69.4% | 26.9% | 10.7% | 40.08% | 36.61% |
| Original · shared | 27.8% | 61.8% | 66.7% | 30.2% | 13.9% | 50.45% | 44.19% |
| Original · own | 36.9% | 60.4% | 66.2% | 29.8% | 14.2% | 52.13% | 45.28% |
| Swaps · v8 | 0.0% | 79.4% | 71.8% | 34.1% | 27.9% | 24.34% | 32.95% |
| Swaps · independent | 35.4% | 65.6% | 69.6% | 27.4% | 36.8% | 35.05% | 45.84% |
| Swaps · shared | 27.0% | 61.2% | 68.5% | 31.3% | 39.3% | 49.87% | 54.13% |
| Swaps · own | 26.7% | 64.0% | 70.1% | 29.6% | 36.3% | 44.03% | 49.59% |

**Why the swaps matter.** The Minion lacks an ally list. The Saboteur recognizes allies and can add a Fail. The Vigilante contributes a second source of lethal attacks. Under Shared with Mixed seats, the two leader death rates shift from 30.20% Good and 13.91% Evil to 31.29% and 39.30%. Swapping both at once measures their combined effect. In a real playtest, log the early double Fail rate and first Assassin shot before trusting these assumptions.

## Replay the hardest matchups

Each example shows the first held-out deal for the limiting style. The timeline includes private roles, strategic suggestions and the public sequence. Examples illustrate decisions and do not estimate rates.

| Replay | Good overall | Decisions | Snapshot |
| --- | --- | --- | --- |
| [Original · Shared · Conservative](replay-original-shared.html) | 37.87% | 125 | [Replay JSON](replay-original-shared.json) |
| [Original · Own · Conservative](replay-original-own.html) | 38.55% | 125 | [Replay JSON](replay-original-own.json) |
| [Swaps · Shared · Role defaults](replay-swaps-shared.html) | 60.83% | 141 | [Replay JSON](replay-swaps-shared.json) |
| [Swaps · Own · Conservative](replay-swaps-own.html) | 43.41% | 86 | [Replay JSON](replay-swaps-own.json) |

## Reproduction and limits

The six stages used **7,855,400 simulated games**. Ten thousand distinct deals were shared across all strategies and settings in validation. Each deal kept the lineup seats, names, initial captain order, leaders, Witness and mixed styles fixed across matching runs. The selected characters differ in seats 3 and 8. Decisions can change later captains, crews, actions, deaths and outcomes.

| Stage | Seed | Settings | Games per cell | Games | Data |
| --- | --- | --- | --- | --- | --- |
| Archive replay | 810209923 | 2 | 10,000 | 280,000 | [JSON](baseline.json) |
| Single control | 1327411993 | 15 | 10,000 | 2,100,000 | [JSON](single.json) |
| Grid screen | 355271047 | 675 | 300 | 2,835,000 | [JSON](screen.json) |
| Shortlist | 127202349 | 27 | 1,800 | 680,400 | [JSON](refine.json) |
| Finalists | 192432839 | 9 | 10,000 | 1,260,000 | [JSON](qualify.json) |
| Fresh validation | 1691172581 | 5 | 10,000 | 700,000 | [JSON](validate.json) |

The archive replay matched all 140,000 v8 winner bytes for these two lineups. The 14 independent Good counts and both directions of the winner changes matched the earlier cover experiments. Mixed seats reproduced 32.65% and 33.36% Good with priority, then 36.53% and 47.08% without it. Fresh draws naturally give different percentages. [Archive check](baseline.csv)

The screen crossed coordination at 0, 25, 50, 75 and 100%, three levels each for deduction, bluffing and sharing, and mistakes at 0, 5, 10, 15 and 20%. In each scope we ranked the largest absolute gap to 50% first, then mean absolute gap and settings ID. The top 12 from each scope advanced to refinement, then the top 3 per scope advanced to qualification. Each round kept v8 and independent as controls. Short trials can eliminate a strong candidate by chance.

We froze the three winners of qualification before running validation. A shared pass needs all 12 scored cells between 45% and 55% inclusive. An individual pass needs its six. Random stayed identical within each lineup and stage across settings. Its policy can force a verdict with one suspect, so it stays outside the score. Mixed deals draw the five nonrandom styles per seat.

The 95% intervals for differences use the paired sample standard error of Good indicators on matched seeds. Each pair contributes +1, 0 or −1. Intervals describe simulation noise under fixed settings, without a multiple-comparison adjustment. They do not account for real-world behavior, model error or search uncertainty. Individual win-rate intervals use the Wilson method.

**Decision model.** Coordination gates the agreed name order only when enough known allies have priority and the mission is away from match point. Lower coordination keeps the score and style logic. Novice, intermediate and expert deduction multiply uncertain reads by 0.5, 1 or 1.65 and retain 72%, 92% or 98% of prior suspicion each mission. Known facts stay fixed.

Secretive, selective and open sharing scale a seat’s chance to speak by 0.4, 1 or 1.65. Medium bluffing keeps v8 statement weights. Low and high use a noisy delivery strength of 0.58 or 1.42. A bluff sounds convincing 14.25% or 85.75% of the time. Other claims get a 50% chance. Listeners receive the delivery and statement. Mistakes switch to another legal choice when possible. Explicit seat and table rules, manual decisions and Random take priority.

**Verification files.** [All validation rates](rates.csv) · [Paired changes](paired.csv) · [Finalist effects](qualify.csv) · [Frozen selection](selection.json) · [Roster and abilities](reference.json) · [Validation decisions](observed.json) · [Winner bytes](validate-winners.bin.gz) · [Starting deals](validate-deals.bin.gz)

Each stage stores compressed winners in JSON row order with one byte per game, Good 1 or Evil 0. Each 27-byte starting record stores eight name indices, eight captain-order seat indices, Good and Evil leader indices, the Witness and eight style indices. Refer to the name and profile arrays in the runner for the index order. The records are grouped by style, then deal. A replay of all 700,000 validation games extracted the pair and shot counts and matched every archived result in that stage.

Run from the source folder with Node.js 22 or newer. The first three commands repeat the experiments. The last two check the decision model and regenerate this report from recorded games.

~~~sh
node v9-study.cjs
node v9-screen.cjs
node v9-observe.cjs
node v9-behavior-check.cjs
node v9-report.cjs
~~~

Deal j uses the unsigned low 32 bits of seed + j × 2654435769, beginning at j = 0. The model fingerprint includes the frozen reference fixture, simulator and policy source. [Runner](../source/v9-study.cjs) · [Search](../source/v9-screen.cjs) · [Decision audit](../source/v9-observe.cjs) · [Guide](../gambit-characters.html)
