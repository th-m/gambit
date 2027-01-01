# Gambit preview interface v2

The preview accepts JSON at `POST /command` with a Supabase bearer access token. A guest gets an anonymous session on joining by code. A non-anonymous account is required to create a game or inherit hosting. The server verifies the session and uses the authenticated UUID for ownership. Only the loopback adapter accepts test identities and simulated guest status.

## Shared tables

The room protocol is independent of the imported rules version. Clients send `tableVersion: 2` on create, join, rejoin and view. The server selects the room protocol at creation. Saved rooms without a table state keep their original rules and timers. An incompatible client must reload before joining a shared table. The settings form sends the preset and size. Its stable mode selects the artwork even when the host changes the title.

Every active shared view includes `decision`. Use its `id`, `prompt`, `kind`, `startedAt` and nullable `closesAt` instead of inferring actionability from the presence of a deadline. Timestamps are server Unix milliseconds. The authorized seat's `actions` list decides whether a move is owed. A public decision has no expiry. The opening always lasts 45 seconds and each new secret decision lasts a full 60 seconds. Submission records a private choice until resolution.

Send the current `decision.id` as `decision` and `decision.prompt` as `prompt` with the normal command ID, code and revision. A different seat's write can advance the revision while the decision remains open. An earlier decision cannot complete a later move. Retrying a table command uses the same ID. Server receipts compare its envelope and omit the actual choice. Reusing a receipt never replaces an answer. Public sends can resume after reload for up to 15 seconds. Keep secret and opening payloads out of browser storage.

| Command | Additional data | Behavior |
| --- | --- | --- |
| `respond` | `wave` and `choice` | Index into this seat's choices. The Constable sends `guard` alongside the night reveal decision. |
| `respond` during crew selection | `wave` and `seats` | Submit the complete eligible crew atomically. Tentative picks stay on the device. |
| `target` | `wave` and `target` | A living Witch updates the coven's private selection. Continuous agreement for seven seconds locks the target. |
| `endVote` | `vote` | Set or change the seat's vote on ending a public decision. The ordinary ballot is separate. |

### Resolving a stalled table

At `decision.poll.at`, 120 seconds from the start, each connected player can vote to end. The current move remains legal. A strict majority is `floor(count / 2) + 1`. Each human has one vote across tabs. The owner has no override. Bots have no vote. During the last 25 seconds before the prompt and while it is open, authenticated reads refresh presence. Six seconds without a heartbeat starts ten seconds of grace. Explicit departure starts grace immediately. On expiry remove the disconnected seat and its vote to end from the count. Recompute immediately and keep any game actions already submitted. A successful write closes a decision only once, even across a workflow wake and concurrent client commands.

Count only submitted ballots. Skip an empty proposal or an incomplete crew, team or deputy selection without scoring or rejection. Draw two on an untouched Inquest turn when legal. Otherwise end that turn with the completed plays intact. Randomize a forced reveal or excess discards among legal cards. An unanswered shot deals damage. Sealed decisions follow the preset defaults.

### Seat visibility

A seat receives its own hand, actionable choices, clues and legal private targets. The roster shows public duties, effects and public characters only. A mission record has a number, leader, crew, public approval votes in seat order, result and two anonymous action totals. A missing vote is null. The previous event and the current decision replace public log history. Private clues stay in the seat view.

The opening Black Cat vote is separate from night. Tally submitted picks only. Resolve ties among leaders at random and fall back to all eligible players on silence. Clear ballots at resolution and show no voter or tally, including to other Witches. At night, collect safe reveals, protection and Witch selections concurrently. Only the coven receives picks and lock time. At expiry honor a lock or take a plurality, randomizing ties and choosing an eligible victim if nobody picked. Resolve protection and reveals before the attack.

The remaining sections document common room operations and the earlier protocol. Where their timing, world selector or retry behavior differs, the shared table rules above apply to version 2.

## Entry and recovery

Every request has a string `id` and `type`. Give each new action a unique ID. Retry an uncertain submission with exactly the same ID and payload. A mutation counts once. A conflicting receipt envelope is an error. Successful calls return HTTP 200 with the viewer's current filtered view, except for the discovery and departure responses below. Invalid requests return a 4xx with `{error: string}`.

| Command | Additional fields | Behavior |
|---|---|---|
| `active` | None | Returns `{code: string \| null, rejoin?: string \| null, expired?: boolean}`. On session restoration load the active room automatically. Offer a separate reclaim action for `rejoin`. |
| `create` | None | Creates a lobby with an unconfirmed host. Generates a random six-character code from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`. |
| `join` | `code` | Enters the lobby immediately as an unconfirmed member. Existing eight-character invitations also work. The server ignores legacy admission names. |
| `view` | `code` | Returns the authorized player's latest view, including the same seat and accepted actions after reconnect. |
| `rejoin` | `code` | Reclaims the same seat after explicit in-game departure, while the match and reclaim right remain active. |
| `requestReturn` | `code, name` | Ask for a guest's seat from another browser. Returns the same body as `returnStatus`. Shares the join rate limit. |
| `returnStatus` | `code` | Returns `{code, status, number}`, where `status` is `none`, `waiting` or `approved`. Once approved, `join` takes over the seat in a lobby or a running game. |
| `approveReturn` | `code, revision, member, number` | The seat's own phone, or the host after 15 seconds, approves the request that shows this number. |
| `refuseReturn` | `code, revision, member` | The same players can drop every request for that seat. |
| `leave` | `code, revision` | Returns an empty roster. In a lobby, frees membership. During play, mark the seat away and keep pending deadlines. |

One active membership per authenticated identity applies immediately, including waiting for a reservation. Simultaneous admissions across rooms must serialize. Removal, intentional departure, expiry and completion free that slot. Starting or entering a different room forfeits a previous reclaim right. Closing the page or losing connectivity never sends `leave`.

A lobby expires after **two hours without an accepted change**. Reads, retries and background polling cannot extend it. Stale codes and prior receipts cannot revive it. Matches in progress follow action deadlines instead.

### Moving a guest's seat

A guest's identity exists only in one browser, so a seat changes owner only through `requestReturn`. A seat held by an account never does, because the account can sign in again. The claimant is not a member. They receive no view, no revision events and no hint of who can answer. The number goes only to the claimant and never appears in a view. Players who can answer see `returns`, a list of `{member, opensAt, closesAt}`.

The seat's current browser can answer at once. The host waits 15 seconds so that browser can refuse, unless the seat was left. If the host has left, the first other seated player answers. Nothing changes until the claimant's own `join`, which swaps the owner, removes the old browser's access and its right to `rejoin`, and keeps the name, disguise, role and submitted moves. Every seat then sees `moved`, `{member, at}`. Requests and approvals lapse after ten minutes, and a room keeps at most 20.

A host who cheats could still ask for a sleeping guest's seat and approve it. The guest's phone loses the seat and the whole table is told.

## Lobby commands

All commands below require `code` and `revision`. Use stable numeric `member` and `reservation` IDs for lobby operations. A new membership receives a new ID even when it reuses a vacated position.

| Command | Additional fields | Allowed effect |
|---|---|---|
| `confirm` | `name` | A seated player confirms or replaces their own name after resolving any pending request. |
| `suggest` | `member, name` | The host proposes a name for a seated player. A confirmed name remains active until the player accepts a replacement. |
| `reserve` | `name` | The host holds one seat for an expected player. A reservation counts toward capacity and prevents bot filling. |
| `request`, `withdraw` | `reservation` for request only | An unconfirmed non-host requests a reserved seat. One request per member. Withdrawal keeps lobby membership. |
| `approve`, `deny` | `member, reservation` | Only the host can resolve a matching pending request. Approval consumes the reservation, seats the claimant once and suggests the reserved name. Denial retains the reservation. |
| `assign` | `member, reservation` | The host directly assigns a reservation to an unconfirmed member without requiring a prior request. The player must still confirm. |
| `release` | `reservation` | The host frees the seat and clears all requests against it. |
| `remove` | `member` | The host removes another unconfirmed player or waiter. |
| `settings` | Any of `size, mode, theme, timers, variant` | Host only. Omitted settings retain their values. Invalid or stale updates change nothing. |
| `start` | None | Host only. Every seated player must have confirmed a unique name and all reservations and waiting claims must be resolved. Require every seat to be filled in hosted rooms and all variants. Lock the rules version, settings and names. |

A full lobby with reservations accepts up to ten waiters. Each sees the reservations and only their own waiting row, with `me = -1`. Only the host can see the full waiting list. When ordinary space opens, admit waiters in order. When the last reservation disappears, release any remaining waiters who cannot fit. A full lobby without reservations rejects admissions.

If the host intentionally leaves a lobby, transfer hosting to the earliest remaining eligible seated member without a pending request. Preserve other seats, settings and outstanding reservations. Close the lobby and release memberships when no eligible successor exists.

### Public names and privacy

- Confirmed names are trimmed, contain 1–32 characters and exclude control characters. Compare names case-insensitively with whitespace runs collapsed. Confirmed names, active suggestions for unnamed seats and reserved names cannot collide. An unsaved edit leaves the last confirmed name usable.
- Before confirmation, display a host suggestion first, then the full verified email or phone when the server can identify one unambiguous verified contact, otherwise a numbered placeholder. Anonymous guests use the placeholder. Show the contact disclosure before admission.
- Offer the host's suggestion first in the editor, followed by available Google profile names, the email username, and suitable email or phone choices. A contact becomes a lasting public name only through explicit naming.
- The hosted adapter overlays temporary contacts on authorized rows. Keep fallback labels out of game checkpoints, admission receipts, logs and Realtime. Clear temporary contact data on confirmation, departure or start. Never include the private actor map in a view.

### Match settings

`size` is 5 up to the format’s entry in the lobby’s `maxSeats`, including reservations. Setups on the frozen classic rules stop at 10. Classic Assassin `mode` is `single`, `double` or `final`. Shared `theme` is `court` (default), `orbit`, `bay` or `spy`. If supplied, `timers` must contain all three whole-second values between 5 and 300 inclusive. This example sets the defaults for the timers.

```json
{"id":"setup-1","type":"settings","code":"ABCDEF","revision":4,"size":8,"theme":"bay","mode":"final","timers":{"vote":30,"team":60,"action":30}}
```

### Shared rules version 1

Select a preset from [the five shared defaults](../preview/variant-defaults.json), edit its round limit, fallback and Wounds setting, or import a JSON file in **Import or edit setup**. The lobby accepts a bare configuration or the guide’s `{config,n}` export. It sends the configuration as `variant` and the player count as `size`. Omit `variant` to retain the current choice or send `null` to select classic play. The server validates the setup against the seat count before saving and again when dealing.

The five starters enable `catalog: 1` for adaptive characters. An empty `roles` array uses the starter lineup for the current table size. An explicit array supplies one role ID per player, shuffled on dealing. Optional `sides` entries assign a flexible role to `good` or `evil`. The Marshal setup keeps the Renegade independent. Older setups omit `catalog` and retain the earlier rules until the host deliberately upgrades.

While the host edits an adaptive setup, the lobby’s **Characters** section issues the read-only `inspectCatalog` command with `id, code, size, variant` once per changed draft. Ordinary lobby polling never requests it. Only the current lobby host can use it. The result contains `defaults` for this size, `characters` with the effective timing, abilities, objectives, sides and conflicts, and a nullable `conflict` for the whole setup. A preview has no player identities and makes no membership, deadline, revision or deal changes. Character eligibility is checked again when saving and at start.

Each adaptive `variantView.character` describes only the viewer’s role. The private role disclosure displays its name, effective phase, ability and objective. Only the intended recipients of a signal get fresh `beep` IDs. A Tracker signal reaches its selected target and one member of the opposing side, while a bell can alert everyone. Client delivery uses vibration or a short tone when the device permits, with a dismissible message as fallback.

Only the lobby host receives the full configuration. Other players receive the public summary with `version, mode, title, limit`. When play starts the Rust kernel owns every decision, random draw and win check. The outer phase remains `mission` for active-room membership and switches to `finished` at resolution. Use `variantView.phase` for the actual game phase. Its `players` and `publicLog` describe table events. At the result, the roster displays each public `roleName`, falling back to the role ID for older games. Its `role, side, hand, equipment, log, prompt, options` belong to the authenticated seat. Keep private clues behind the role reveal. Do not broadcast a seat projection or persist it as a shared event.

Send the zero-based option index and the exact wave from that view. Empty options mean the seat has no pending choice.

```json
{"id":"decision-1","type":"respond","code":"ABCDEF","revision":18,"wave":1,"choice":0}
```

Responses may share the revision where their wave opened. The server requires a pending prompt for this player, the same wave, and a revision within that window. Duplicate IDs replay without counting again. A different ID cannot alter an accepted choice. Clients resend an unconfirmed choice under its original ID until the deadline. An answer that neither closes the wave nor changes its deadline does not wake the match workflow. A seated player's refresh wakes it when a deadline is more than five seconds overdue. Each wave has one absolute deadline. A timeout fills only missing choices via the kernel. An optional `timeout` map in the configuration associates phase names with default option indexes.

## Legacy Classic play and deadlines

Gameplay uses **current zero-based seat indexes**. Every action requires `code` and `revision`. The game accepts a stale `vote` only while the same seat has continuously held that exact ballot and the deadline has not passed. A new proposal, changed ownership or resolved ballot ends eligibility. Other stale mutations require a refreshed view.

| Action | Payload | Timer |
|---|---|---|
| `vote` | Boolean `vote` to approve or reject leadership, or pass or fail a mission. A false mission vote requires `fail` permission. | `vote` |
| `team` | Distinct living seat indexes in `seats` | `team` |
| `ability`, `skip` | `target` for targeted abilities. Skip declines for this phase. | `action` |
| `guess` | Living `target` for the final Assassin guess | `action` |

The server starts an absolute deadline when a choice becomes available. A different player's action, refresh or retry cannot extend it. New hosted rooms use fixed defaults. A missed captain vote counts as No, an unselected team rejects the captain, a missed mission vote counts as Pass and an expired final guess gives Good the win. Control stays with the human for the next decision. An expired optional prompt skips silently without consuming the ability. Subsequent required actions get their own full time. Departure preserves the timer and marks the seat away. Local classic games and pre-upgrade checkpoints retain bot handling. Reclaim restores the same name, disguise, role and submitted decisions.

## Filtered views

- Shared fields include `code, revision, phase, host, me, meMember, size, mode, theme, timers, players, reservations, waiters, canStart, leader, round, good, evil, rejections, missionSize, team, actions, log`. Phases are `lobby, leader, team, mission, final, finished`. Host and seated viewer indexes refer to the current roster.
- Each seated row has `member, name, confirmed, bot, alive, disguise`. A lobby row may include `suggestion` and `requested` for that player and the host. Reservations have `id, name`. Waiting rows have `member, name` and optional `requested`. The host receives the `start` action only when ready.
- Disguises are unique numbers from 1–10 assigned independently of the private deck. Preserve a seat's disguise through roster shifts, theme changes, reloads, bot handoff and elimination. A lobby departure frees it. Never use it to address a command.
- Through `final`, show public disguises and reveal only the viewer's own `role`, `team` and authorized `hint` fields. Roles are capitalized and teams are `good` or `evil`. A private `beep` is a unique cue ID. Only the viewer receives their own `deadline` (Unix milliseconds, when pending) and `timeoutCount`. Do not expose other players' prompts or individual ballots.
- In `finished`, reveal all roles, `winner` and `reason`. Themes localize labels without changing role, hint or action identifiers.

## Rust integration

`backend/rules` owns the serializable, deterministic `gambit_rules::Game`. The hosted adapter calls `Game::create_hosted_lobby(code, actor, seed)` while the loopback adapter calls `Game::create_lobby(code, actor, seed)`. Both call `submit_at(actor, command, eligible_host, now_ms)` with trusted identity and server time. Persist a successful command before invoking `advance_at(now_ms)`. Advancement resolves bots, deadlines and ready transitions, committing at most one additional revision. Repeating a wakeup without new work is a no-op. Use `deadline_ms()` to bound workflow waits, `actors()` for active members including waiters, and `can_reclaim(actor)` for a departed seat. Only `view(actor)` plus authorized lobby decorations may leave the server.

Older checkpoints retain confirmed names, default to court when needed, and receive missing disguises and member IDs in roster order. Outstanding human choices without a saved deadline receive a full interval at the first server advancement. Roll out the new checkpoint readers to both the API and workflow before enabling the new client. Review conflicting existing memberships before migrating.
