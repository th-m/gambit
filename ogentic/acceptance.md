# Gambit preview acceptance matrix

Scope: serverless preview only. Based on `technical-plan.md` and `ogentic/contract.md`. The preview contract governs commands, phases, bot filling and filtered player views. The server owns all game transitions.

## Player counts and missions

Verify each configured size, including bots. Mission columns give the required number of living players.

| Players | Good | Evil | R1 | R2 | R3 | R4 | R5 |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | 3 | 2 | 2 | 3 | 2 | 3 | 3 |
| 6 | 4 | 2 | 2 | 3 | 4 | 3 | 4 |
| 7 | 4 | 3 | 2 | 3 | 3 | 4 | 4 |
| 8 | 5 | 3 | 3 | 4 | 4 | 5 | 5 |
| 9 | 6 | 3 | 3 | 4 | 4 | 5 | 5 |
| 10 | 6 | 4 | 3 | 4 | 4 | 5 | 5 |

## Core gameplay

| ID | Exercise | Expected player-visible outcome |
|---|---|---|
| G01 | Create, join and leave | Shareable uppercase code, host indicator and synchronized roster. Invalid, full and started games reject new joins. |
| G02 | Configure and start | Only the host changes size or mode and starts. Sizes outside 5–10 are rejected. Empty seats become identified bots, including a solo host with four bots at size 5. |
| G03 | Start multiple games | Roles are randomized with the configured team balance. Each player receives their own character, alignment and permitted information. |
| G04 | Approve or reject the crown | Living players vote once. Submitted ballots show a waiting state. Approval opens team selection. Rejection rotates the crown and increments the visible rejection count. |
| G05 | Reject three consecutive leaders | Evil gains exactly one point without a mission ballot. Rejections reset for the next round unless the game ends. Approval breaks the rejection streak. |
| G06 | Select a mission team | Only the approved leader confirms exactly the required number of distinct living seats. Everyone sees the confirmed team. |
| G07 | Vote on a mission | Selected Good players can only pass. Selected Evil players can pass or fail. Other players cannot vote. Results reveal anonymous totals without ballot attribution. |
| G08 | Resolve missions | Zero fails scores for Good. One fail scores for Evil except in round 4 with 7–10 players, where one fail passes and two fail. Each round scores once. |
| G09 | Use or skip an ability | Eligible players can act before voting or decline for the phase. Only eligible decisions delay resolution. Used one-time abilities disappear. Skipping preserves an unused ability. |
| G10 | Eliminate a player | The roster marks elimination. Eliminated players cannot vote, lead, join missions or use abilities. Remaining players can continue. |

## Characters and private information

| ID | Exercise | Expected player-visible outcome |
|---|---|---|
| C01 | Compare Seer, Oracle and Evil views | Seer identifies Evil except Saboteur, who appears Good. Oracle sees Seer and Phantom as indistinguishable Seer candidates. Evil knows fellow Evil players. |
| C02 | Inspect Guardian, Tracker, Villager and Minion | Each sees only authorized hints and abilities. Villager has no special information or action. Minion knows Evil teammates and has no special action. |
| C03 | Tracker plants a beeper during `team` | Tracker selects exactly one living target. The server automatically pairs a living player of the opposite actual alignment. No second selection or alignment disclosure is required. Test both Good and Evil first targets. |
| C04 | Reveal the tagged mission vote | Only the two tagged players receive a unique private `beep` cue and vibration where supported. Unsupported devices continue normally. Refreshing does not repeat an already handled cue. |
| C05 | Guardian protects during `mission` | One protected target survives assassination that round. Protection expires before the next round. |
| C06 | Fixer rigs a mission | One use forces mission votes to pass, including submitted fail ballots. Subsequent rounds resolve normally. |
| C07 | Saboteur acts on a mission | Only an on-team Saboteur can add one extra fail once. The extra fail counts toward the applicable threshold. |

## Assassin settings and victory

The contract names the three modes without defining their use budgets. The following mode rows use a proposed interpretation for QA, pending confirmation.

| ID | Setting or scenario | Expected player-visible outcome |
|---|---|---|
| A01 | `single` | One shared attempt. An on-team mission assassination spends it. Saving it permits one final guess after Good reaches three points. |
| A02 | `double` | One on-team mission attempt plus one reserved final guess. Spending the mission attempt leaves the final guess available. |
| A03 | `final` | No mission assassination is offered. One final guess becomes available after Good reaches three points. |
| A04 | Mission assassination | Only an eligible on-team Assassin can act. An unprotected non-Seer is eliminated. Killing the Seer immediately ends the game for Evil. |
| A05 | Final guess | Only the living, eligible Assassin chooses a target. Others wait. Choosing the Seer wins for Evil. A wrong guess wins for Good. No repeat guess is allowed. |
| A06 | Good reaches three successes | Enter `final` only if an eligible Assassin has a remaining final opportunity. Otherwise Good wins immediately. |
| A07 | Other terminal conditions | Three failed missions or a living Evil majority wins for Evil. Eliminating all Evil wins for Good. |
| A08 | Finish and play again | All players see the same winner, reason and revealed roles. Further gameplay commands cannot change the result. Playing again starts with fresh scores, roles, statuses and ability allowances. |

## Browser and serverless verification

| ID | Exercise | Expected outcome |
|---|---|---|
| V01 | Complete solo games and a game in two isolated authenticated browser sessions | Bots advance automatically until human input is needed or the game finishes. Browsers agree on public state throughout. Exercise both winning teams and the final phase. |
| V02 | Inspect UI, command responses and logs before game over | Each session receives only its filtered view. No unauthorized roles, alignments, hints, individual mission ballots or private cues leak. Nonmembers cannot access the game. |
| V03 | Refresh, disconnect and reconnect mid-round | The same seat, private information, accepted decisions and current public state are restored from persisted state. |
| V04 | Retry a command with the same ID, race two submissions and replay workflow advancement | No duplicate ballots, ability effects, bot turns, cues or scores. Stale revisions refresh to the authoritative view. |
| V05 | Submit illegal actions directly | Wrong-phase, wrong-seat, invalid-target and exhausted-use commands return a 4xx error without changing game state. Controls match the server-provided legal actions. |

Record each case as pass, fail or blocked against the preview build, with browser evidence and redacted command traces for failures. This matrix specifies expected behavior and does not claim completed verification.
