# Gambit · Balance experiments

The study ran **7,980,000 games** across 104 configurations and seven strategies, including 10 fresh-seed checks. Each cell has 10,000 completed games. Percentages are **Good wins** unless labeled otherwise. Evil wins the remainder under shared personal goals. These are simulator estimates for Gambit, and human play can differ.

Across the picker and rule experiments we ran **15,060,000 simulations**. Alongside these experiments, the original 94 picker configurations used 5,640,000 runs across six table-wide strategies and 940,000 more with mixed seat strategies. Another 500,000 games tested suppressing a character’s powers. The [mixed picker data](../source/mixed-rates.json) reuse initial results for 67 experimental configurations. The total counts simulations run, including paired replays that share the same deals.

[Explore paired changes](index.html) · [Open the game builder](../gambit-characters.html#builder) · [Rankings](rankings.csv) · [All outcomes](outcomes.csv) · [Matched winner changes](paired-comparisons.csv) · [Power usage](power-usage.csv) · [Exact lineups](tables.json)

## Eight-player Avalon · Two character swaps

Both setups keep the Witness, Judge, five Good seats, three Evil seats and a single mission shot at 100%, 80%, 60%, 40% and 20% accuracy. The changes are a Vigilante in place of the Villager in seat 3 and a Saboteur in place of the Minion in seat 8. Every row compares the same deals under v8 adaptive reasoning. The last two columns repeat the comparison with an independent set of deals.

| Strategy | Witness and Judge | With swaps | Change (pp) | 95% paired interval | Fresh original | Fresh swaps |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Role defaults | 31.62% | 31.28% | -0.34 | -1.48 to +0.80 | 32.74% | 32.79% |
| Aggressive | 25.05% | 31.01% | +5.96 | +4.88 to +7.04 | 26.31% | 32.55% |
| Cautious | 37.47% | 37.42% | -0.05 | -1.23 to +1.13 | 37.57% | 37.03% |
| Opportunistic | 34.40% | 34.57% | +0.17 | -0.99 to +1.33 | 34.90% | 35.04% |
| Conservative | 35.89% | 36.64% | +0.75 | -0.42 to +1.92 | 36.01% | 37.06% |
| Random | 37.25% | 33.75% | -3.50 | -4.40 to -2.60 | 37.14% | 34.34% |
| Mixed seats | 32.77% | 33.92% | +1.15 | +0.01 to +2.29 | 32.62% | 32.61% |

The gap between aggressive and conservative play was 10.84 points with the original roster and 5.63 points with the swaps. At mixed tables, Good led on mission points in 36.06% of games with the original roster and 24.99% with the swaps. The final results include leader victories.

With mixed play, 41,704 of 64,392 optional Evil ballots were Fails on the original roster. With the swaps, 42,282 of 81,244 were Fails. The Saboteur can add an extra Fail separately, and the Vigilante can strike on a mission or save a strike for the finale.

## Which lineups to try

The shortlist minimizes the average absolute distance from 50% across role defaults, aggressive, cautious, opportunistic and conservative play within each experiment family. A smaller gap is better. Mixed draws a strategy separately for each seat. Neither mixed nor random play influenced the shortlist. The last two columns use new seeds after selection.

| Family | Rule and variant ID | Mean gap (pp) | Mixed | Fresh gap (pp) | Fresh mixed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Avalon | Vigilante and Saboteur (av-swaps) | 15.82 | 33.92% | 15.11 | 32.61% |
| Secret Hitler | Private orders (sh-orders) | 19.88 | 30.64% | 19.79 | 29.74% |
| BANG! · seven seats | Public Marshal 4–3 (badges-7-3-public) | 6.18 | 44.75% | 6.33 | 43.89% |
| Werewolf | Hunt and day vote (hollow-day) | 4.38 | 50.60% | 4.40 | 50.13% |
| Salem | Advance disclosure (salem-facts) | 9.90 | 40.43% | 10.03 | 41.52% |

These variants had the smallest initial gaps in the shortlist. Match the players’ likely styles and compare the fresh result against the paired control before adopting a change. The Werewolf shortlist includes different starting splits. The BANG! shortlist compares two ways of presenting the Marshal.

| Fresh comparison | Control gap | Variant gap | Control mixed | Variant mixed |
| --- | ---: | ---: | ---: | ---: |
| av-both → av-swaps | 16.49 | 15.11 | 32.62% | 32.61% |
| sh-joint → sh-orders | 21.99 | 19.79 | 27.44% | 29.74% |
| badges-7-3-hidden → badges-7-3-public | 17.65 | 6.33 | 29.84% | 43.89% |
| hollow-hunt → hollow-day | 33.14 | 4.40 | 16.80% | 50.13% |
| salem → salem-facts | 11.26 | 10.03 | 40.81% | 41.52% |

## What moved the result

These comparisons reuse the same seeds. Net change is the difference in Good wins. A mechanic can reverse many individual games in both directions while barely moving the aggregate. Positive numbers favor Good.

| Change from → to | Good before | Good after | Change (pp) | Paired 95% interval | Winners changed |
| --- | ---: | ---: | ---: | ---: | ---: |
| av-final → av-sure | 21.44% | 23.99% | +2.55 | +1.68 to +3.42 | 1,959 |
| av-sure → av-curve | 23.99% | 26.38% | +2.39 | +1.72 to +3.06 | 1,179 |
| av-curve → av-witness | 26.38% | 27.30% | +0.92 | +0.68 to +1.16 | 154 |
| av-judge → av-both | 31.27% | 32.77% | +1.50 | +1.16 to +1.84 | 302 |
| av-witness → av-both | 27.30% | 32.77% | +5.47 | +4.88 to +6.06 | 927 |
| av-both → av-swaps | 32.77% | 33.92% | +1.15 | +0.01 to +2.29 | 3,403 |
| sh-base → sh-scan | 21.87% | 24.01% | +2.14 | +1.68 to +2.60 | 548 |
| sh-base → sh-crew | 21.87% | 17.51% | -4.36 | -4.89 to -3.83 | 758 |
| sh-joint → sh-deputy | 28.62% | 28.60% | -0.02 | -0.05 to +0.01 | 2 |
| badges-6-2 → badges-6-3 | 49.38% | 25.48% | -23.90 | -25.08 to -22.72 | 4,190 |
| badges-7-3-hidden → badges-7-3-public | 30.27% | 44.75% | +14.48 | +13.37 to +15.59 | 3,432 |
| dealt → dealt-escape | 34.92% | 36.09% | +1.17 | +0.83 to +1.51 | 303 |
| ww → ww-scan | 20.06% | 24.39% | +4.33 | +3.84 to +4.82 | 635 |
| lone-scan → lone-hunt | 96.69% | 44.49% | -52.20 | -53.19 to -51.21 | 5,262 |
| hollow-scan → hollow-hunt | 67.21% | 17.57% | -49.64 | -50.73 to -48.55 | 5,540 |
| hollow-hunt → hollow-day | 17.57% | 50.60% | +33.03 | +31.94 to +34.12 | 4,191 |
| salem → salem-facts | 38.73% | 40.43% | +1.70 | +1.27 to +2.13 | 484 |
| salem → salem-wounds | 38.73% | 32.57% | -6.16 | -7.04 to -5.28 | 2,066 |
| salem-wounds → salem-medic | 32.57% | 31.84% | -0.73 | -1.13 to -0.33 | 415 |

## Which characters changed the most games?

The [role comparison](role-impact.csv) replays 500,000 additional mixed-strategy games across 10 fixed rosters. It uses the guide’s comparison switch to suppress one role’s powers and special ally knowledge while keeping its seat, team and ballot. The change shows Good’s win rate with that role active minus its rate with the role suppressed. It includes subsequent differences in player decisions. This is separate from changing only one ability.

| Variant | Suppressed role | Good with role | Good without | Change (pp) | Winners changed |
| --- | ---: | ---: | ---: | ---: | ---: |
| hollow | seer | 82.89% | 61.44% | +21.45 | 2,437 |
| av-final | assassin | 21.44% | 41.24% | -19.80 | 3,524 |
| badges-7-3 | vigilante | 32.50% | 14.20% | +18.30 | 2,242 |
| last-election | vigilante | 45.54% | 27.49% | +18.05 | 2,143 |
| av-swaps | assassin | 33.92% | 51.70% | -17.78 | 4,062 |
| av-both | assassin | 32.77% | 49.39% | -16.62 | 3,826 |
| court | seer | 45.84% | 29.69% | +16.15 | 2,847 |
| salem | vigilante | 38.73% | 24.80% | +13.93 | 1,859 |
| av-swaps | vigilante | 33.92% | 20.67% | +13.25 | 1,695 |
| court | assassin | 45.84% | 56.93% | -11.09 | 2,655 |

## Avalon · Timing and risk

The eight-player final-shot control deals Seer, four ordinary Good seats, Assassin, Insider and Minion. The Seer leads Good. The named Hidden Court lineup is a separate control. The new mission-shot versions remove the finale shot. A Witness is a duty on a Good seat. The Judge is an office on an ordinary Good seat.

| Variant | Mixed | Default | Aggressive | Conservative | Mean gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| av-final | 21.44% | 21.84% | 16.92% | 25.98% | 28.22 |
| av-sure | 23.99% | 24.04% | 18.86% | 31.03% | 26.09 |
| av-curve | 26.38% | 25.17% | 20.28% | 32.38% | 23.35 |
| av-witness | 27.30% | 26.01% | 20.89% | 32.68% | 22.58 |
| av-judge | 31.27% | 29.42% | 24.13% | 35.48% | 18.71 |
| av-both | 32.77% | 31.62% | 25.05% | 35.89% | 17.11 |
| av-swaps | 33.92% | 31.28% | 31.01% | 36.64% | 15.82 |
| av-zero | 36.42% | 31.23% | 27.58% | 43.34% | 13.32 |
| av-long | 33.81% | 37.54% | 31.18% | 31.61% | 17.09 |
| av-floor | 37.04% | 39.84% | 32.24% | 35.20% | 13.70 |
| court | 45.84% | 43.65% | 38.75% | 49.90% | 4.14 |
| court-curve | 47.78% | 45.98% | 42.38% | 52.98% | 3.57 |

In the control, Good led on points in 36.42% of games. Leader deaths changed 1,498 of those Good outcomes to Evil. The table below counts mission attempts and successful accuracy rolls before defenses. A 100% shot can still be blocked.

| Variant | Good | Attempts | Accurate | Identified | Tips | Public claims | Trials | Executions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| av-sure | 23.99% | 8867 | 8867 | 0 | 0 | 0 | 0 | 0 |
| av-curve | 26.38% | 9370 | 7402 | 0 | 0 | 0 | 0 | 0 |
| av-witness | 27.30% | 9370 | 7402 | 2824 | 0 | 2222 | 0 | 0 |
| av-judge | 31.27% | 9329 | 7362 | 0 | 0 | 0 | 7052 | 3883 |
| av-both | 32.77% | 9329 | 7362 | 2752 | 1401 | 758 | 7027 | 3852 |
| av-swaps | 33.92% | 9659 | 8268 | 2486 | 1367 | 608 | 7153 | 3723 |
| av-zero | 36.42% | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| av-long | 33.81% | 9943 | 8313 | 0 | 0 | 0 | 0 | 0 |
| av-floor | 37.04% | 9976 | 7569 | 0 | 0 | 0 | 0 | 0 |

With both Witness and Judge, identification succeeded on 59.82% of on-crew checks and 20.00% off crew. The ten-mission curves use 100/91/82/73/64/56/47/38/29/20 and 100/80/60/40/20 followed by five more 20s. Only missions actually played advance accuracy.

| Seats | Final shot | Declining shot | Change (pp) |
| --- | ---: | ---: | ---: |
| 5 | 22.54% | 21.37% | -1.17 |
| 6 | 22.08% | 33.38% | +11.30 |
| 7 | 21.41% | 16.39% | -5.02 |
| 8 | 21.44% | 26.38% | +4.94 |
| 9 | 32.43% | 35.63% | +3.20 |
| 10 | 20.93% | 22.03% | +1.10 |

## Secret Hitler · Why the election matters

The eight-seat study control uses five ordinary Good seats, the Usurper, Chamberlain and Insider. Each intervention runs independently. Compare deputy against joint to isolate the office. The crew version asks for approval after two actual failures. Compare the private orders and term limit tests against joint. The separate Last Election lineup also has a Chancellor, whose veto is disabled in joint elections.

| Variant | Good | Evil on crew | Eligible votes | Claims | Claim flips | Disputes | Next approval |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| sh-base | 21.87% | 80.89% | 18550 | 1546 | 0 | 0 | — |
| sh-scan | 24.01% | 79.76% | 18539 | 1514 | 0 | 0 | — |
| sh-crew | 17.51% | 82.33% | 23179 | 1054 | 0 | 0 | — |
| sh-joint | 28.62% | 79.00% | 18138 | 936 | 0 | 0 | — |
| sh-deputy | 28.60% | 79.00% | 18138 | 1628 | 2 | 0 | — |
| sh-orders | 30.64% | 77.97% | 18322 | 917 | 0 | 6986 | 59.59% |
| sh-term | 27.60% | 79.41% | 18212 | 995 | 0 | 0 | — |
| last-election | 45.54% | 74.70% | 18314 | 1455 | 123 | 0 | — |
| last-joint | 46.82% | 75.47% | 16229 | 885 | 0 | 0 | — |
| last-orders | 49.24% | 74.46% | 16285 | 872 | 0 | 6704 | 63.61% |

Claim flips count games where a winning election claim changed the points outcome. Eligible votes count election events after the failure threshold. A game can have several. Good investigated 9,910 times. The separate crew gate approved 7,998 of 13,887 proposals.

## BANG! · Faction counts, Marshal and Renegade

Each row identifies players, then Evil seats. The Renegade has a Good ballot. Badges are fixed. Hidden and public Marshal tests keep identical rosters, give the Vigilante the Marshal duty and exclude that seat from secret leadership. Six-player 3–3 replaces the ordinary Good seat with a Minion.

| Variant | Good | First approval | Rejected proposals | Marshal attacks | Nominations | Good nominees |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| badges-5-2 | 47.62% | 69.38% | 17213 | 0 | 0 | 0 |
| badges-6-2 | 49.38% | 63.17% | 20988 | 0 | 0 | 0 |
| badges-6-3 | 25.48% | 68.47% | 15600 | 0 | 0 | 0 |
| badges-7-3 | 32.50% | 74.22% | 12783 | 0 | 0 | 0 |
| badges-5-2-public | 54.12% | 71.87% | 15967 | 98 | 7372 | 5585 |
| badges-6-2-public | 62.91% | 70.03% | 15965 | 76 | 7443 | 6198 |
| badges-6-3-public | 27.41% | 63.06% | 19824 | 91 | 7133 | 4708 |
| badges-7-3-hidden | 30.27% | 74.65% | 12507 | 1810 | 6922 | 4143 |
| badges-7-3-public | 44.75% | 75.68% | 12581 | 56 | 7351 | 5793 |
| crossfire | 44.42% | 49.60% | 31589 | 0 | 0 | 0 |

At seven players, the dealt versions draw a second character for every seat from the prior 16-role deck. The static versions retain only the badges. The easier goal drops the leader death requirement. All four versions require survival and participation on one pass and one failure. The escape counters one direct hit. Displacement columns score the same finishes with exclusive Renegade victory taking priority.

| Variant | Good | Alive | Missions served | Leader fell | Escapes | Goal | Sole survivor | Displaced Good | Displaced Evil |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| dealt | 34.92% | 70.93% | 1.59 | 44.99% | 0 | 8.16% | 0 | 397 | 419 |
| dealt-easy | 34.92% | 70.93% | 1.59 | 44.99% | 0 | 16.23% | 0 | 502 | 1121 |
| dealt-escape | 36.09% | 92.68% | 1.73 | 44.49% | 3490 | 10.30% | 0 | 515 | 515 |
| dealt-both | 36.09% | 92.68% | 1.73 | 44.49% | 3490 | 21.88% | 0 | 681 | 1507 |
| badges-7-3 | 32.50% | 74.90% | 1.57 | 37.19% | 0 | 7.44% | 0 | 383 | 361 |
| static-easy | 32.50% | 74.90% | 1.57 | 37.19% | 0 | 17.95% | 0 | 506 | 1289 |
| static-escape | 33.68% | 98.06% | 1.72 | 36.58% | 2510 | 8.84% | 0 | 497 | 387 |
| static-both | 33.68% | 98.06% | 1.72 | 36.58% | 2510 | 24.12% | 0 | 683 | 1729 |

| Change from → to | Good before | Good after | Change (pp) | Paired 95% interval | Winners changed |
| --- | ---: | ---: | ---: | ---: | ---: |
| dealt → dealt-easy | 34.92% | 34.92% | 0.00 | 0.00 to 0.00 | 0 |
| dealt → dealt-escape | 34.92% | 36.09% | +1.17 | +0.83 to +1.51 | 303 |
| dealt-escape → dealt-both | 36.09% | 36.09% | 0.00 | 0.00 to 0.00 | 0 |
| dealt-easy → dealt-both | 34.92% | 36.09% | +1.17 | +0.83 to +1.51 | 303 |

## Werewolf · Isolating the hunt

All these tables have eight seats. The adapted study starts with three Evil players. The solo wolf and two-wolf controls use the earlier booklet counts. Scan gives the investigator a repeatable private read on apparent affiliation. Hunt adds a joint pack attack. Day adds a village vote. Long raises the cycle cap to ten. Pack and parity each add one ending to Long. Both enables immediate Good victory after pack elimination and an Evil parity check after the round.

### 3 Evil · Adapted · Original investigator

| Variant | Good | Evil on crew | Scans | Repeat scans | Hunts | Day verdicts | Parity wins | Pack cleared | Mean missions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ww | 20.06% | 85.46% | 0 | 0 | 0 | 0 | 0 | 0 | 3.94 |
| ww-scan | 24.39% | 83.60% | 24365 | 257 | 0 | 0 | 0 | 0 | 3.96 |
| ww-hunt | 8.16% | 82.47% | 21956 | 267 | 30894 | 0 | 0 | 0 | 4.33 |
| ww-day | 28.02% | 77.70% | 16617 | 275 | 26490 | 28443 | 0 | 0 | 4.06 |
| ww-long | 31.62% | 80.41% | 18720 | 969 | 29568 | 36570 | 0 | 0 | 4.96 |
| ww-pack | 33.90% | 82.12% | 18131 | 781 | 29568 | 35651 | 0 | 2006 | 4.85 |
| ww-parity | 17.79% | 69.97% | 13835 | 437 | 21425 | 18965 | 7990 | 0 | 2.88 |
| ww-both | 20.07% | 72.59% | 13246 | 249 | 21425 | 18046 | 7990 | 2006 | 2.77 |

### 1 Evil · One wolf · Original investigator

| Variant | Good | Evil on crew | Scans | Repeat scans | Hunts | Day verdicts | Parity wins | Pack cleared | Mean missions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| lone | 95.75% | 31.29% | 0 | 0 | 0 | 0 | 0 | 0 | 3.65 |
| lone-scan | 96.69% | 29.79% | 21428 | 128 | 0 | 0 | 0 | 0 | 3.63 |
| lone-hunt | 44.49% | 33.50% | 17424 | 146 | 38010 | 0 | 0 | 0 | 3.80 |
| lone-day | 80.51% | 26.79% | 13388 | 205 | 24154 | 29352 | 0 | 0 | 3.36 |
| lone-long | 80.51% | 22.72% | 17068 | 1664 | 25386 | 36443 | 0 | 0 | 4.24 |
| lone-pack | 81.74% | 37.99% | 9456 | 165 | 25386 | 21667 | 0 | 7928 | 2.54 |
| lone-parity | 78.05% | 22.72% | 17068 | 1664 | 25386 | 36443 | 2072 | 0 | 4.24 |
| lone-both | 79.28% | 37.99% | 9456 | 165 | 25386 | 21667 | 2072 | 7928 | 2.54 |

### 2 Evil · Two wolves · Original investigator

| Variant | Good | Evil on crew | Scans | Repeat scans | Hunts | Day verdicts | Parity wins | Pack cleared | Mean missions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| hollow | 82.89% | 46.26% | 0 | 0 | 0 | 0 | 0 | 0 | 3.95 |
| hollow-scan | 67.21% | 59.46% | 25331 | 217 | 0 | 0 | 0 | 0 | 4.08 |
| hollow-hunt | 17.57% | 65.92% | 19777 | 300 | 42585 | 0 | 0 | 0 | 4.36 |
| hollow-day | 50.60% | 56.81% | 14596 | 324 | 31705 | 27533 | 0 | 0 | 3.73 |
| hollow-long | 47.86% | 57.84% | 16260 | 1150 | 33963 | 31131 | 0 | 0 | 4.21 |
| hollow-pack | 52.15% | 64.27% | 14195 | 648 | 33963 | 27534 | 0 | 4337 | 3.79 |
| hollow-parity | 39.08% | 53.59% | 14720 | 769 | 30634 | 26872 | 5663 | 0 | 3.54 |
| hollow-both | 43.37% | 60.84% | 12655 | 267 | 30634 | 23275 | 5663 | 4337 | 3.12 |
| hollow-rest | 59.10% | 61.71% | 16929 | 927 | 22937 | 26998 | 4055 | 5879 | 4.00 |
| hollow-guard | 65.44% | 60.18% | 20293 | 1635 | 24641 | 29450 | 3337 | 6433 | 4.35 |
| hollow-rescue | 69.41% | 59.54% | 22951 | 2093 | 26413 | 31869 | 2851 | 6798 | 4.70 |
| hollow-strike | 69.30% | 59.74% | 20048 | 1471 | 24369 | 28612 | 2964 | 6837 | 4.27 |

The final four two-wolf runs add a rest after a hunt, rotating protection, a one-use rescue and a separate healer strike in sequence. The variants with the same participants and assignment but different endings can branch into different later missions.

## Salem · Disclosure and health

Night Watch uses the existing eight seats. Advance disclosure is a simultaneous choice before a night hit, even for a player who would never have been hit. Secrets offers a defensive reveal on a hit instead. Counts refer to events, including multiple events in a game.

| Variant | Good | Advance reveals | Night saves | Reveals on hit | Wounds | Treatments | Executions | Deaths |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| salem | 38.73% | 0 | 0 | 0 | 0 | 0 | 3323 | 18460 |
| salem-facts | 40.43% | 58043 | 2764 | 0 | 0 | 0 | 3511 | 16959 |
| salem-secrets | 30.78% | 0 | 0 | 12481 | 0 | 0 | 3378 | 6981 |
| salem-wounds | 32.57% | 0 | 0 | 0 | 15958 | 0 | 3225 | 3509 |
| salem-medic | 31.84% | 0 | 0 | 0 | 16180 | 5893 | 3243 | 3436 |

The next test keeps the eight-seat Avalon mission shot at 100%. A persistent injury, secret, one- or two-mission poison and three recovery choices replace classic damage. Poison and bruise variants override just the mission strike in a private copy of the character book. Only fully reproducible built-in settings enter the game builder’s picker.

| Variant | Good | Deaths | Poison deaths | Recovered | Returned after treatment | Missed seats | Crew mean | Early wound finales |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| av-sure | 23.99% | 8867 | 0 | 0 | 0 | 0 | 3.70 | 0 |
| av-wounds | 34.98% | 0 | 0 | 0 | 0 | 14776 | 3.70 | 0 |
| av-secrets | 34.69% | 1415 | 0 | 0 | 0 | 0 | 3.99 | 0 |
| poison-1 | 24.14% | 7521 | 7521 | 0 | 0 | 7521 | 3.70 | 0 |
| poison-1-medic | 31.18% | 3133 | 3133 | 0 | 4388 | 7521 | 3.79 | 0 |
| poison-2 | 27.81% | 4778 | 4778 | 0 | 0 | 12299 | 3.70 | 0 |
| poison-2-medic | 33.44% | 1644 | 1644 | 0 | 4888 | 9665 | 3.80 | 0 |
| bruise-natural | 36.46% | 0 | 0 | 7521 | 0 | 7521 | 3.87 | 0 |
| bruise-treatment | 35.74% | 0 | 0 | 0 | 5220 | 10602 | 3.80 | 0 |
| bruise-either | 36.46% | 0 | 0 | 3133 | 4388 | 7521 | 3.87 | 0 |

Missed seats count player-missions spent wounded, even if the captain would have left that player off the crew. A return means becoming eligible for a later crew. Timers count subsequent completed missions. A deadline that never arrives causes no death.

## Sabotage as a separate control

Keep the same seat strategies and alter only the ballot decision. The 25% and 75% arms override ordinary Evil ballot choices. Forced ballots and special mission rules are still binding. These arms use a custom behavior profile and are excluded from picker recommendations.

| Lineup | 25% Fail | Usual behavior | 75% Fail | Change from 25% to 75% |
| --- | ---: | ---: | ---: | ---: |
| av-curve | 63.11% | 26.38% | 32.10% | -31.01 pp |
| sh-base | 76.87% | 21.87% | 31.91% | -44.96 pp |
| badges-7-3 | 70.30% | 32.50% | 38.55% | -31.75 pp |
| ww-scan | 89.76% | 24.39% | 27.78% | -61.98 pp |
| salem | 72.08% | 38.73% | 44.01% | -28.07 pp |

## Reading the evidence

- Each of the 104 initial configurations uses 10,000 paired deals per profile. The 10 selected variants and controls repeat with a fresh seed range. The v8 model uses adaptive reasoning. Within each batch, the paired lineups share shuffled seat names and decision seeds. Changing decisions can change which events are reached. A paired difference measures the effect of a rule in this model.

- The five table-wide profiles set role defaults, aggressive, cautious, opportunistic and conservative choices. Random play is a stress test. Mixed assigns the five non-random styles independently to seats using the earlier study schedule. It is separate from the default Mixed Evil ballot setting.

- Mean gap is the average absolute deviation from 50% in percentage points. [Rankings](rankings.csv) lists each modeled strategy, including the random stress test. The picker includes 67 additional static configurations and supports six table-wide profiles plus the independently drawn mix of styles per seat. Choose the seat mix to compare rates with the mixed results on this page.

- [Outcome data](outcomes.csv) has Wilson 95% intervals for each Good share. [Paired comparisons](paired-comparisons.csv) include net changes in percentage points, approximate 95% intervals from per-deal differences and raw flips in each direction. Individual pair intervals do not account for searching many configurations. The fresh runs reduce that selection risk. At 10,000 games, a 50% share has about ±0.98 percentage points of sampling error before modeling error.

- [Power usage](power-usage.csv) counts games in which each powered character was present, activated or unused and totals its activations. A passive report can count as an activation. Added duties and global rules have event counts in the outcome file. [Lineups](tables.json) contain stable character IDs and exact rules. The study does not assign a causal interpretation to raw activation counts.

- [Raw totals](results.json) distinguish scoring, a single leader death, same-wave leader deaths, a sealed claim, pack elimination and parity. A claim flip compares the final winner with the mission score outcome on the same finish. An early-ending score is partial. [Winner bytes](winners.bin) are one byte per game in results-row order, then increasing game index. Good is one and Evil is zero.

## Reproduce

Run from the source directory in the delivered folder with Bun, Node.js and the Ajv installation described in the guide. The study itself uses only Node built-ins and the compiled guide. The seed for game i is the unsigned 32-bit sum of the starting seed and i × 0x9e3779b9. Starting seeds are 20001 and 90000001.

~~~sh
bun build.ts --prepare-study
node win-study.cjs
node v7-study.cjs
node mixed-study.cjs
node v7-attribution.cjs
node v7-report.cjs
bun build.ts
node v7-study-check.cjs
~~~

The extra BANG! cards are dealt without replacement from the same 16-card deck as the earlier study. The entire deal is redrawn on a side conflict. See [the variant definitions](../source/v7-variants.cjs) and [paired runner](../source/v7-study.cjs).

Simulation input digest · c81c50a3c986abd13ebaf5bea9e76f9d736127ecab04b1181e33191f198a7116
