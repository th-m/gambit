# Gambit balance and victory rules

Help hosts find a lineup close to their target win rate for Good or Evil at their table size. Use the standalone Gambit character guide, game builder and simulator to compare rules and show how much different strategies change the result.

# In scope

- **Ability success rates · Decided.** In the character builder, let each ability use a fixed, increasing, decreasing or custom probability curve. For a custom curve, set the chance from 0% to 100% for each mission. Show the full sequence for the chosen game length.

- **Assassin.** Test one mission shot with no final action. The proposed hit chances are 100%, 80%, 60%, 40% and 20% across five missions. Every attempt, including a miss or blocked shot, provides evidence for a trial and triggers accusation abilities.

- **Witness.** Test a separate chance to identify the Assassin by player name whenever they fire, including a miss or a blocked shot. The proposed chance is 60% if the Witness is on the same mission and 20% otherwise. A failed identification leaves the evidence of the attempt intact.

- **Witness disclosure · Decided.** A successful identification privately tells the Witness which player fired. The Witness can stay silent, accuse someone publicly or send the Judge an anonymous, verified tip naming the shooter. The game does not authenticate a public accusation. The attempt alone gives the Judge grounds for a trial without revealing the shooter’s name.

- **Usurper and Renegade.** Compare ways to make an election matter and give the Renegade a realistic path to a personal or independent win.

- **Game options.** Let the host choose Classic, Wounds or Secrets for the game. Explore day and night play with missions as nights, up to ten missions and configurable victory conditions. Block impossible combinations and warn about balance risks.

- **Crew size · Decided.** Use the number of healthy players to size the next mission. Start the finale when fewer than two healthy players remain. Wounded players still vote and count toward their faction.

- **Win-rate picker.** Show the closest tested configurations for the requested table size, the observed win rate, the gap from the target and the strategy tested. Label estimates as simulation results. Keep the original seat count even when wounds shrink a crew.

- **Balance tests.** Compare the original study lineups and proposed changes across player counts and strategies. Track wins by cause, how often powers change the winner and how long players remain involved. Review other missing mechanics from the five reference games.

# Proposed tests

Keep the original study lineups and the guide’s named presets separate. In earlier eight-player runs with mixed play, Good won 30.34% in the Avalon study and 58.12% in Hidden Court. Different rosters can change which side needs help.

- **Assassin.** Compare the old final shot, a certain mission hit, declining accuracy, then a witness and a Judge. The original study had neither a witness nor a Judge. Count played missions so three rejected captains cannot weaken a shot. Separate proof of an attempt from the chance to identify the shooter.

- **Witness privacy.** Replay the same missed shot with a failed identification, a silent Witness, a public accusation and a verified tip. In every case the Judge can open a trial. Only the tip gives the Judge a verified name. Check that the tip hides its source and that a silent Witness leaves no public sign of a successful identification.

- **Probability checks.** For ten missions, compare a steady decline from 100% to 20% with a 20-point drop per played mission that stops at 20%. Check that 0% always fails and 100% always succeeds before defenses apply. Replay the same choices with the same seed to verify the hit and identification rolls separately.

- **Usurper · Decided.** Test three changes independently. In the earlier eight-player lineup, Evil won 60.64% of games and the election changed 115 of 10,000 winners. Keep that lineup, strategy and deal seeds matched across each comparison. In the baseline the Usurper earns a claim by winning the captain election after two failed missions. Rejected proposals do not count as failed missions.

  - **Earlier investigation.** Give Good one investigation after the first failed mission. Keep the captain trigger unchanged.

  - **Crew approval.** After two failed missions, the elected Usurper must also get their proposed crew approved to earn the claim.

  - **Deputy election.** Elect the captain and deputy together. After two failed missions, only the deputy can earn the claim. Count a rejected pair once. Compare with a joint election where only the captain qualifies to isolate the effect of changing offices.

  - **Results.** For each strategy, compare team win rates, Evil participation on missions, eligible elections, successful claims and how often a claim actually changed the winner. Keep private orders, deputy term limits and combinations of the three changes out of these runs.

- **Renegade · Decided.** Test all four combinations of the leader death requirement and a one-use escape. In the earlier seven-player study the Renegade completed the current objective in 799 of 10,000 games (7.99%) and never survived alone. Track these two outcomes separately.

- **Werewolf.** Let the pack act from any seat at night. Give the village a daytime vote. Try a ten-cycle limit with points as a tiebreaker. Compare pack elimination and equal numbers as alternative endings. Keep the investigator unchanged while isolating the hunt.

- **Health · Decided.** Simulate Classic, Wounds and Secrets separately with the same lineup, strategies and deal seeds. Compare wound types and one-turn versus two-turn deadlines. Track deaths by cause, missions missed, returns after healing, crew sizes, early finales caused by wounds, game length and winners. Test direct hits, verdicts and retaliation separately.

- **Other experiments.** Use the four playtests below to separate the effect of public offices, new clues and joint elections. Test changing sides separately because it changes the value of earlier clues.

- **Simulation design.** Propose 10,000 matched deals per lineup and strategy. Change one rule at a time. Vary sabotage rate separately from the rest of a strategy. Recheck promising combinations on new seeds. Report both team and individual wins, early exits and unused powers. These are proposed tests. All figures above come from prior runs.

# Mechanics review

Start with four separate playtests. The local review at `Gambit-mechanics-review/review.html#B01` compares 267 mechanics with the v6 guide. The 22 entries marked **First** are proposals unless marked as decided below. Keep the remaining entries in the review for later comparisons.

## B01 · Who sits at the table

Give one seat to the Marshal and one to the secret Renegade. The Renegade votes Good and pursues a personal goal. Keep eight-player Crossfire separate.

- **Five players.** One protector and two hunters give a 3–2 split.

- **Six players · Decided.** Offer both splits. Default to 4 Good and 2 Evil with a Villager in the sixth seat. For the experimental 3 Good and 3 Evil option, replace the Villager with a third hunter. Keep simulation results for each split separate.

- **Seven players.** Two protectors and three hunters give a 4–3 split.

**Compatibility check.** If a victory rule would end the game at the deal, block that combination and explain why. For example, 3–3 already satisfies a rule that awards Evil an immediate win at equal numbers.

In the v4 win-rate picker, the existing six-player BANG! lineup gave Good 4,893 wins in 10,000 games with role defaults. Compare first-vote approvals, rejected proposals and wins. Each new split and Marshal rule needs fresh results.

## Renegade · Four configurations at seven players

In every version, the Renegade must survive to the finale and serve on at least one passing mission and one failing mission. Use the same seven-player lineup, strategies and deal seeds across all four tests. Keep the Marshal rules and health settings fixed.

| Configuration | A leader must die | One-use escape |
| --- | --- | --- |
| Current | Yes | No |
| Easier objective | No | No |
| Improved survival | Yes | Yes |
| Combined | No | Yes |

**Proposed escape rule.** In both versions with an escape, the Renegade privately dodges the first direct hit that would reach them after shields and escort redirection. A miss or blocked hit leaves the escape available. Executions and death effects bypass it.

**How to compare results.** Compare each single change with the current rules, then compare the combined version with each single change. Report survival, mission participation, leader deaths, escapes used, personal wins and team wins by strategy. Score the same finished games again with exclusive Renegade victory ranked first at the finale. Count how often that would displace each team’s win. This isolates scoring changes before testing how players adapt their strategies.

## Four playtests

### Werewolf · W31

At eight, let an investigator in any seat privately check one other living player’s apparent side per played mission. Deliver the result at reveal. The act of scanning is detectable. The result gives no grounds for a trial. Keep pack attacks and parity off. Track repeat scans and how often Evil joins a mission.

In the earlier scan study, Good won 48.35% with mixed strategies and 27.94% with role defaults. Each result covered 10,000 games. The mixed profile assigns a style to each seat. The picker’s Mixed ballot setting controls sabotage and is a separate choice.

### Salem · S02, S24, S26

In the eight-player Night Watch, give each player two true facts that cannot identify a role, side or leader. After actions lock, give everyone the same private choice. Once per game, reveal one fact to avoid that night’s shared hit. Silence declines. Reveal paid facts together even if the attack was vetoed. Check for accidental identity leaks and extra waiting time.

### Secret Hitler · H08, H11, H19, H21

At eight, elect a captain and deputy together. A rejection costs one proposal. Disable the separate Chancellor veto. Draw three orders with replacement. The captain secretly discards one. The deputy chooses between the remaining two. Quiet gives the deputy a count of voluntary actors. Open gives it to everyone. Count each seat once and exclude ballots and automatic reports.

Reveal both officials’ claims together before actions lock. Deliver the count after the mission. Track disputed stories and the next captain vote. Keep the Usurper’s captain trigger for this bluffing test. Test the deputy trigger separately without private orders.

### BANG! · B05

At seven, compare a public Good Marshal with a hidden one. In both runs the Marshal cannot be the secret leader. The Marshal may nominate the next captain once after a mission. A rejection spends the nomination and restores normal rotation. Track attacks on the Marshal and who gets nominated. Keep wounds and independent victory off.

## What to test next

- **Information and trials · B06, S04, S27, S28, W11, W15.** Shuffle public talents separately from allegiance and check for clues that identify a leader. Try three suspicion marks to expose one fact per suspect per mission. Require a second for extra suspects and allow a defense. A clue, disclosure or accusation alone cannot start a trial. Keep deaths name-only by default.

- **Night actions · W07, W09, W34, W43.** A rejected proposal never advances the night. Give the pack one shared attack and one rest period, even if its spokesperson dies. Require all living pack members to agree on one living outsider serving on the mission. Add rotating guards, then a one-use rescue. Test a healer’s separate strike last.

- **Elections · H09, H16.** Test deputy term limits separately. With at least six living players, exclude both prior officials from the deputy slot. With five or fewer, exclude only the previous deputy. Keep captain rotation unchanged.

- **Damage and escape · B24, B09.** Try a single private dodge after shields and an escort redirect. Test the two-hit rule with persistent wounds before comparing other wound types. Keep Salem’s loss of secrets separate from physical wounds. Resolve deaths in waves before checking the winner. Defer private hands, equipment and range until each adds a useful decision.

- **Endings · B50, W18.** Record when the pack would reach parity or the rival would win alone. Finish the game under the current rules and compare winners before enabling early endings. For side changes, first decide who inherits leadership and keep past clues tied to the time they were learned.

## Health options

**Decided.** The host selects one model for the whole game. Wounds and Secrets apply to attacks, including the pack’s night attack, and to retaliation triggered by a death. Resolve defenses before applying the selected model.

| Model | What happens when a hit gets through |
| --- | --- |
| Classic | The player dies immediately. |
| Wounds | The injury keeps the player off future crews until healed. The wound type determines the danger. |
| Secrets | The player can reveal a private fact once to survive. Declining or taking another hit after spending the reveal means death. |

### Wound types

**Character-specific wounds · Decided.** In Wounds mode, each damaging ability defines its own injury type, severity and duration in the character builder. There is no game-wide wound type or fallback. Attacks and retaliation each use the settings of the ability that inflicted the injury. Classic and Secrets still resolve hits under their own rules.

**Example.** In one lineup, a Poisoner could inflict a fatal wound with a two-turn deadline, a Brawler could cause a nonlethal concussion and a gunshot could cause a persistent wound. Two abilities on the same character can inflict different injuries.

| Type | If left untreated | What makes it lethal |
| --- | --- | --- |
| Fatal | The player stays alive for a countdown of one or two turns. | The player dies when the countdown expires. |
| Nonlethal | The injury clears on its own only if the ability allows natural recovery. | This wound cannot kill. Other injuries resolve independently. |
| Persistent · BANG! style | The player remains wounded indefinitely unless healed. | A second unblocked hit before healing kills them. |

**Nonlethal recovery · Decided.** The character builder sets recovery separately for each ability that causes a nonlethal wound. Store the selected rule with each injury when it occurs.

| Recovery setting | When the wound clears | Builder controls |
| --- | --- | --- |
| Natural recovery only | The timer expires. Treatment cannot remove this wound early. | Set duration. |
| Treatment required | A compatible treatment succeeds. Waiting never clears it. | Select eligible treatments. |
| Either | The timer expires or treatment succeeds, whichever happens first. | Set duration and eligible treatments. |

**Recovery check.** Give one player a timed bruise and a sprain that requires treatment. When the bruise expires, the sprain still prevents mission participation. Treat the sprain first in a second run and verify that the bruise keeps its original timer. For a wound that permits either route, treatment and expiry on the same turn clear it only once.

**No compatible healer · Decided.** Warn the host during setup when a wound allows treatment but the roster has no way to provide it. Name the affected ability and explain the consequence. Allow the game and simulation to start. If a healer dies or runs out of uses, the original recovery rules still apply. A wounded healer can use an ability that works outside the crew, subject to its normal targeting rules.

**Untreated injuries.** Without treatment, a fatal wound keeps its deadline. A persistent wound leaves the player vulnerable to the next hit. A treatment-only injury keeps the player off future crews, while an injury with natural recovery still clears on schedule. The absence of a healer grants no extra treatment.

**Multiple wounds · Decided.** Track each injury separately, including repeated hits from the same ability. Each wound keeps its own source, severity, recovery rule, deadline if any, and treatment status. A new injury leaves earlier timers unchanged. Treating one wound clears only that wound. An existing persistent wound still makes the next unblocked hit lethal.

**Example.** A player is poisoned and later suffers a concussion that allows treatment. Treating the concussion leaves the original poison deadline in place. Curing the poison first removes that deadline, but the concussion still keeps the player off the crew. The player can join a future mission once both injuries have cleared.

**Wound timers · Decided.** Each completed mission, whether it passes or fails, advances every existing fatal and natural recovery timer by one. A wound inflicted at reveal starts counting with the next completed mission. Captain rotations, elections, rejected proposals and trials never advance timers. A point awarded without playing a mission leaves all countdowns unchanged.

**Timing check.** Apply a two-mission poison and a one-mission bruise at the end of mission two. Reject two captains and hold a trial. Both timers stay unchanged. Mission three fails, clearing the bruise and leaving one mission on the poison. Mission four passes, bringing the poison to its deadline.

**Proposed resolution order.** Apply eligible treatment from mission four before checking the poison deadline. If the poison is still active, resolve the death and its effects before checking victory.

**Finale · Decided.** The finale adds no time to a wound countdown. If a fatal wound still has time remaining after the last completed mission, the player survives that wound. It triggers no death effect or leader death claim. Count the player as alive for survival objectives unless another effect kills them.

**Last mission check.** Poison a leader at the end of mission four and finish after mission five without treatment. A one-mission poison reaches zero on mission five, so resolve the death and its effects. A two-mission poison has one mission left, so the leader survives. Repeat with an early finale to verify that skipped missions never count.

**Wounded players · Decided.** A wound takes effect for future missions. Count any mission ballot and action already locked for the current reveal. A wounded player stays alive and counts toward faction totals. While any wound remains active, they cannot join a crew, submit a mission pass or fail, or use a power that requires a crew seat. A rejected proposal or the start of another round does not heal them.

**Votes and abilities · Decided.** Wounded players can vote in elections, crew approvals and trials. Count their votes and include them in any majority based on living players. They keep passive information and may use any ability that works without a crew seat, even if it triggers during a mission. All other timing, target and usage limits still apply.

**Examples.** The Tracker is wounded during mission two. Resolve their committed signal as usual. They can vote on the next crew but cannot join it or trigger another signal while wounded. Clearing the final wound restores eligibility for future crews and leaves ability usage limits intact. A wounded Guardian can still shield someone from outside the crew, and a wounded Detective still receives the usual report.

### Mission size and eligibility

**Decided.** Before forming the next crew, count living players with no active wounds. Use that count and the current mission number to look up the crew size. Recalculate after injuries and recoveries. Preserve the original table size for matching simulation results. All living players still count for voting and faction totals.

| Mission three with six players alive | Crew size | Eligible voters |
| --- | --- | --- |
| Six healthy | Four | Six |
| Five healthy | Two | Six |
| Three healthy | Two | Six |
| Two healthy | Two | Six |
| One or none healthy | Start the finale | Six remain eligible for any applicable vote |

**Finale check.** Resolve the current event, including any healing and death effects, before testing whether another mission can start. With fewer than two healthy players, move to the finale without a failed proposal, extra point or wound timer advance. Keep the existing finale rule for fewer than three living players even if both survivors are healthy. Respect any victory that has already resolved.

**Captain and voting checks.** The simulator currently puts the captain on the crew. Keep that rule by skipping wounded candidates in rotation and nominations without charging a rejected proposal. Once healed, a player is eligible again. Preserve the existing mission failure thresholds based on living players. Verify that a wounded player can vote while a healthy captain leads the smaller crew.

**Executions.** An execution kills the convicted player even at full health or with an unused secret. Only an ability that specifically prevents execution can save them. Such a save costs no health or secret. If the execution triggers a retaliatory strike, apply the chosen health model to that strike. In Wounds mode, use the retaliating ability’s injury settings.

**Checks.** Verify that a wounded player can cast a trial vote and receive a passive report but cannot join a crew or submit a mission ballot. Treat two overlapping wounds in both orders and check that only clearing the last one restores crew eligibility. If two fatal timers expire together, resolve one death and one set of death effects. Test a fatal wound with treatment before, on and after the deadline. Advance two turns with a nonlethal wound and verify that time alone causes no death. Test a persistent wound followed by retaliation, both with and without intervening healing.

**Death and evidence.** Trigger death effects and leader death claims only once, at actual death. An assassination attempt provides trial evidence immediately, even if the target survives. Test a verdict with and without a pardon. Track the Salem experiment with advance disclosure separately because a player can spend a fact there even if the pack never hits them.

## Character and rule compatibility

**Decided.** Block combinations that cannot work. Let hosts play and simulate unusual combinations that do work. Explain each restriction next to the affected choice and show how to fix it.

| Host selection | Builder response |
| --- | --- |
| Six seats split 3–3 with an immediate win at parity | Block starting or simulating the game. Suggest 4–2 or changing the victory rule. |
| Classic health with a character whose only function is healing wounds | Disable that character. Explain that healing requires Wounds. |
| A character can heal wounds and investigate under Classic health | Disable healing only. Keep the investigation available. |
| Writ Bearer and Vigilante together, or an Assassin without a protective counter | Warn about the risk and let the host continue. |
| A Poisoner with no compatible treatment in the lineup | Explain when the poison will kill. Let the host keep the lineup or add a compatible healer. |

**Check the whole game.** An ability is incompatible only when no legal sequence of events can trigger it. A power that may unlock later stays available. Ordinary Knights and Minions remain valid without powers. Recheck the roster when settings change and show affected choices before play.

**Builder and simulator check.** Switch the same lineup from Wounds to Classic and back. Verify that healing becomes unavailable and then returns, while investigation remains usable throughout. The simulator and win-rate picker must use the same active abilities as the builder. Missing simulation data prevents a win-rate estimate and still permits a legal game. Change only one ability’s fatal countdown from two turns to one. Verify that other powers keep their settings and the picker does not reuse the two-turn result. Remove the only compatible healer and check that the warning appears without blocking play. Restore the healer and check that the warning clears.

## Which results the win-rate picker can use

Match the player count, faction split, roster, powers, probability curves, health model, which events it covers, each damaging ability’s wound type, severity, duration and recovery setting, crew sizing and finale thresholds, mission restrictions, healing rules, voting rules, victory timing, how long each claim lasts, priority order, personal objective settings and play style. Keep results for each version separate. If no matching data exists, say so.

Count each game once in the main result. Report objective completions and personal wins separately. A shared win adds a player to the winners without changing the winning team’s percentage. An exclusive win needs its own outcome alongside Good and Evil. Until the picker supports all three outcomes, exclude configurations that allow an exclusive win from two-team recommendations.

For a tabletop check, play the original setup and one variant with the same group. Rotate seats, record time spent on the new choice and ask which clue changed the next vote. Replay confusing turns from each affected player’s view.

# Victory timing and priority

**Decided.** The host chooses when each victory condition can end the game. Each rule can take effect immediately, at the end of the current round or at the finale. A single game can use all three settings.

**Decided.** For each delayed victory condition, the host chooses **Lock in when earned** or **Recheck at resolution**. A locked claim stays eligible even if circumstances change. A condition set to recheck must still hold at the chosen time. Apply the priority order only to eligible claims.

**Decided.** Each preset recommends a priority order. During setup, the host can drag victory conditions into a different order. When multiple conditions can end the game at the same time, the highest-ranked eligible condition decides the winner.

For example, Good kills the Evil leader and the Renegade qualifies for an exclusive win. If both conditions resolve at the finale, putting leader assassination first gives Good the win. Reversing the order gives the Renegade the win.

In a game that rechecks pack parity at the end of the round, three villagers and two wolves remain. A lethal night attack leaves two of each and creates grounds for a trial. If three of the four living players vote to execute a wolf, the pack loses parity before the check.

| Timing | Effect on this game |
| --- | --- |
| After the attack and its death effects | The pack wins before the trial. |
| After this round’s trial and reactions | A conviction could restore a two-to-one village majority. |
| At the finale | The game continues under the mission rules. |

**Proposed defaults.** Lock in a qualifying Usurper election so the claim survives the Usurper’s death. Recheck pack parity after the round’s hearing and death effects. Keep the base game’s leader result hidden until the finale. For immediate wins, finish the triggering event and its death effects before checking for a winner.

## Personal objectives

**Decided.** The host chooses how each objective affects the result. Different objectives in one game can use different settings.

- **Shared victory.** The player wins alongside the winning team, even if their own team lost.

- **Exclusive victory.** The player can win alone. The claim follows the configured timing and priority rules.

- **Achievement only.** Recognize completion without awarding a personal win or changing the team result.

- **Team victory required.** Award the personal win only when the player completes the objective and their own team wins.

**Playtest check.** Give a Good Charmer a completed objective in a game where Evil wins on points. Verify that the Charmer shares the win in shared mode, wins alone if an exclusive claim takes priority, earns only recognition in achievement mode, and misses the personal win when a Good victory is required.
