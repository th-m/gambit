# Gambit preview acceptance matrix

Scope: serverless preview only. Based on `technical-plan.md` and `ogentic/contract.md`. The preview contract governs commands, phases, bot filling and filtered player views. The server owns all game transitions.

## Shared table acceptance

Use new rooms for these checks. Preserve the remaining checks for the earlier protocol.

| Scenario | Pass condition |
| --- | --- |
| Presets | Six distinct scenes, no world picker or timing fields. Renaming a preset keeps its theme. |
| Opening | All players see their own objective, character ability, team goals, game icons and clues. Ready hides private information. A 45-second opening cannot be shortened. Other seats cannot read the Black Cat ballots. |
| Phone | At 320 and 390 pixels, a long hand or detail view scrolls above the two reachable footer controls. Minimize, inspect a player, return and confirm the same selection. Escape mirrors the visible control. |
| Public turn | Use eight seats and two browsers. After 120 seconds everyone sees the prompt. Four votes preserve the move. Five resolve it once. Race the last vote against a real play and reload both browsers. |
| Reconnect | Two tabs for one seat count once. Return before grace expires and retain the end vote. Otherwise remove the vote and the seat, recompute and keep the underlying game ballot. |
| Secret phase | Commit every choice early. No counts, identities or results appear until 60 seconds. Other players cannot determine who sabotaged. |
| Missions | Five numbered slots show completed results in mission order. Each detail row shows one player with all applicable duties and the public vote. Execute and sabotage appear only as aggregate totals. |
| Night | Change a target just before seven seconds. Check that the uninterrupted period resets, only Witches see it and personal reveals continue after the lock. Check split, partial and missing picks. |
| Cards | Verify attributed accusations, actual trial faces, anonymous opening Cat, quarter-heart overflow, distance, gear, unanswered shots and forced discards. |
| Compatibility | Resume an older room, a new room and an imported preset. Reject obsolete clients joining new rooms. Check the service-only presence function with disposable PostgreSQL. |

## Player counts and missions

Verify each configured size. Classic loopback tests can fill seats with bots. Mission columns give the required number of living players.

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
| G01 | Create, join and leave | Shareable uppercase code, host indicator and synchronized roster. Invalid codes, full lobbies without reservations and started games reject new joins. |
| G02 | Configure and start | Only the host changes size, mode, theme or timers and starts once all names are confirmed. Sizes below 5 or above the format’s `maxSeats` are rejected, and so is a format too small for the people already in the room. New hosted rooms require human players in every seat. Classic local tests may use a solo host with four bots at size 5. |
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

Test each mode in a new game. The host selects the mode before starting.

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

## Table setup and recovery

| ID | Exercise | Expected outcome |
|---|---|---|
| L01 | Sign in with Google or SMS, then create or join. Join separately as a guest. | Only room choice and code entry precede lobby admission. The host and other players can see the new member before confirmation. Guests cannot create or inherit a room. |
| L02 | Compare temporary labels as host, seated player, waiter and outsider. | Before entry, the UI discloses contact sharing. An unconfirmed row uses host suggestion, full unambiguous verified contact or numbered fallback, in order. Waiters cannot inspect the roster. No actor IDs or temporary contact labels in checkpoints, admission receipts, logs or Realtime. |
| L03 | Suggest a name and edit it on the player's device. | Host suggestion comes first. Google name and email username are available when applicable. A long address can be shortened. A typed draft survives an unrelated update. The player confirms their own name. |
| L04 | Attempt duplicate names with case and spacing differences. Edit an already confirmed name and start while editing. | Duplicates, blank names and invalid lengths fail without mutating the roster. The last confirmed name remains active. Starting locks all names. Bots avoid existing names. |
| L05 | Reserve the last seat and invite two claimants. Request, withdraw, deny, request again and approve one. | Capacity includes reservations. Pending claimants cannot take a reserved seat without host approval. One claimant receives the seat and must confirm. Competing stale approvals fail. Displaced waiters no longer occupy an active game. |
| L06 | Assign a reservation directly to a seated player or waiter. Release a different reservation. | Assignment preserves membership and suggests the reserved name. No duplicate seat. Release clears claims on that reservation. Open ordinary seats admit waiters in order. |
| L07 | Attempt Start with pending names or reservations. Remove an unconfirmed player and reuse their position. | Start is unavailable and the server rejects it. Only the host can remove another unconfirmed member. A stale member ID cannot remove the replacement. Confirmed players stay. |
| L08 | Intentionally leave as host with guests and eligible players present. Repeat without a successor. | Earliest eligible seated member without a pending claim inherits hosting. Settings and reservations persist. With no eligible successor the lobby closes for everyone. |
| L09 | Race two admissions for the same identity, including a waiting membership. Reopen the browser with the same restored session. | At most one active room. Automatic recovery returns the correct lobby or match, seat and private state. A different account never inherits the seat. |
| L10 | Keep reading an idle lobby past two hours. Repeat after a real roster change. | Reads and duplicate retries do not refresh expiry. A successful change restarts the two-hour interval. Expiry releases all members and blocks stale joins, views and retries. An in-progress game does not expire as an idle lobby. |
| L11 | As a guest in a running game, open the room on a second phone and ask for the seat by name. Refuse it from the first phone. Ask again and approve with a wrong number, then the right one, from the first phone and as host. | A refusal or wrong number changes nothing. The new phone gets the same name, role and moves, the old phone loses the seat, and everyone is told. No view shows the number. |

## Server clock and substitute play

| ID | Exercise | Expected outcome |
|---|---|---|
| T01 | Set each timer to 5 and 300 seconds. Try 4, 301, fractions, missing values, non-host edits and midgame edits. | Valid lobby settings persist. Invalid requests leave all settings unchanged. Defaults are 30 seconds per ballot, 60 for team choice and 30 for other actions. |
| T02 | Disconnect while waiting for someone else, then while a decision is due. Repeat while still connected. | Disconnect alone changes no seat. At the server deadline the configured default resolves the missed choice. The owner keeps control and sees the missed count. Other players see no private timer or timeout count. |
| T03 | Let an optional ability expire before a required action. | No power is spent. The subsequent action receives its full interval. Elimination cancels pending choices. |
| T04 | Race votes from the same revision, then replay a timeout and submit a late ballot. | Continuous eligibility permits simultaneous votes. A submitted ballot stays fixed. Expired votes and votes from an earlier proposal fail. A repeated wakeup cannot change a result or extend a running timer. |
| T05 | Intentionally leave during play and reclaim before and after an expired ballot. Attempt the same from another account. | Everyone sees the away indicator. Older games and local classic games retain their bot indicator. Only the owner may reclaim. Same role, disguise, name, ability budget and accepted ballots persist. No double vote, stale vote or deadline extension. Entering another room or reaching the result ends the reclaim right. |
| T06 | Stop every client and advance only via scheduled wakeups. Restore an older checkpoint with no timers. | An unattended match reaches one result. Older open decisions receive one full interval on upgrade. Later wakeups retain absolute deadlines. |

## Versioned multiplayer setups

| ID | Exercise | Expected outcome |
|---|---|---|
| R01 | Select all five presets and import a guide export. Change player count, settings and rules version. | Only the host can edit. Reject invalid configurations without mutation. Require every seat before dealing. |
| R02 | Replay each preset with identical deal, choices and players through the kernel and room adapter. | All eight seat projections, options, event histories and winners agree. No other hand, pending choice or hidden role leaks. |
| R03 | Race responses, a duplicate, departure and reconnect against the deadline. | Preserve the original deadline and accepted choices. Apply defaults to unanswered seats once. Reject late responses and earlier waves. |
| R04 | Restore an older game with no variant fields or a saved setup without a catalog. | Existing roles, bot policy and accepted choices survive unchanged. |
| R05 | As host, remove a character card by hover, keyboard and touch, add others from the menu and swap a selected card in an eight-seat draft. Change a flexible character’s side and preview the same role under other presets. | The 100 library and six support roles are searchable and each has artwork. Save stays unavailable until the cards match the player count. Side, objective and timing follow the active rules. Preview reads never deal or extend the lobby expiry. |
| R06 | Preview a duplicate role, a prohibited side assignment or a missing prerequisite. Submit the same setup directly to the API. | An actionable warning appears and the server rejects invalid changes. The last saved lineup stays intact. |
| R07 | Deal all five presets and an edited version. Request the draft catalog as a guest or in a started room. | The server denies unauthorized catalog reads. Only the viewer’s rules and clues appear during play. At the result, all eight participants agree on the outcome and public character names. |
| R08 | Deal each character in each format. Try both sides for flexible characters and enable Wounds for the Medic. | The host preview agrees with the private card for every assignment. The Marshal setup keeps its Renegade independent. |
| R09 | Trigger Tracker in a hunt and restore the game. | Only the selected player and an opposing player receive private notes and unique cues. Reconnect preserves those cue IDs. |
| R10 | Fill ten seats in each reference format. Finish once with a Good win and once with an Evil win in ten browsers. Disconnect all ten through a deadline. | Every seat agrees on the public table at every step and receives no other seat's secrets. Retries count once, an early answer never moves the deadline, and everyone returns to the same seat and role. |
| R11 | Refuse an answer repeatedly, reload while it is sending, let its deadline pass, and play ten browsers through five request slots. | The page says it is sending. The answer arrives once under its original ID, including after a reload. A late answer is explained and never blocks the next choice. |
| R12 | Change the table after the live channel is joined but before it sends changes, on first load and on reconnect. | The page refreshes quickly until changes are ready, then reads once more. The new table appears without waiting for the slow backup refresh. |

Run `cargo test --locked --manifest-path backend/Cargo.toml -p gambit-rules variant::tests` and `bun run preview:test variants.spec.ts` locally.

Run `bun run preview:test ten.spec.ts` for R10. It uses the loopback server only and never contacts the hosted preview. Run `busy.spec.ts` the same way for R11 and `live.spec.ts` for R12.

## Browser and serverless verification

| ID | Exercise | Expected outcome |
|---|---|---|
| V01 | Complete solo and two-browser games on loopback in classic mode | Bots advance automatically until human input is needed or the game finishes. Browsers agree on public state throughout. Exercise both winning teams and the final phase. |
| V02 | Inspect UI, command responses and logs before game over | Each session receives only its filtered view. No unauthorized roles, alignments, hints, individual mission ballots or private cues leak. Nonmembers cannot access the game. |
| V03 | Refresh, disconnect and reconnect mid-round | The same seat, private information, accepted decisions and current public state are restored from persisted state. |
| V04 | Retry a command with the same ID, race two submissions and replay workflow advancement | No duplicate ballots, ability effects, bot turns, cues or scores. Stale revisions refresh to the authoritative view. |
| V05 | Submit illegal actions directly | Wrong-phase, wrong-seat, invalid-target and exhausted-use commands return a 4xx error without changing game state. Controls match the server-provided legal actions. |

Record each case as pass, fail or blocked against the preview build, with browser evidence and redacted command traces for failures. This matrix specifies expected behavior and does not claim completed verification.
