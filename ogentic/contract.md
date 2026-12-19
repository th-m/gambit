# Gambit preview interface v2

The preview accepts JSON at `POST /command` with a Supabase bearer access token. A guest gets an anonymous session on joining by code. A non-anonymous account is required to create a game or inherit hosting. The server verifies the session and uses the authenticated UUID for ownership. Only the loopback adapter accepts test identities and simulated guest status.

## Entry and recovery

Every request has a string `id` and `type`. Give each new action a unique ID. Retry an uncertain submission with exactly the same ID and payload. A mutation counts once. Reusing its ID with different parameters is an error. Successful calls return HTTP 200 with the viewer's current filtered view, except for the discovery and departure responses below. Invalid requests return a 4xx with `{error: string}`.

| Command | Additional fields | Behavior |
|---|---|---|
| `active` | None | Returns `{code: string \| null, rejoin?: string \| null, expired?: boolean}`. On session restoration load the active room automatically. Offer a separate reclaim action for `rejoin`. |
| `create` | None | Creates a lobby with an unconfirmed host. Generates a random six-character code from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`. |
| `join` | `code` | Enters the lobby immediately as an unconfirmed member. Existing eight-character invitations also work. The server ignores legacy admission names. |
| `view` | `code` | Returns the authorized player's latest view, including the same seat and accepted actions after reconnect. |
| `rejoin` | `code` | Reclaims the same seat after explicit in-game departure, while the match and reclaim right remain active. |
| `leave` | `code, revision` | Returns an empty roster. In a lobby, frees membership. During play, hands control to a publicly identified bot. |

One active membership per authenticated identity applies immediately, including waiting for a reservation. Simultaneous admissions across rooms must serialize. Removal, intentional departure, expiry and completion free that slot. Starting or entering a different room forfeits a previous reclaim right. Closing the page or losing connectivity never sends `leave`.

A lobby expires after **two hours without an accepted change**. Reads, retries and background polling cannot extend it. Stale codes and prior receipts cannot revive it. Matches in progress follow action deadlines instead.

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
| `settings` | Any of `size, mode, theme, timers` | Host only. Omitted settings retain their values. Invalid or stale updates change nothing. |
| `start` | None | Host only. Every seated player must have confirmed a unique name and all reservations and waiting claims must be resolved. Fill remaining seats with uniquely named bots. Lock settings and names. |

A full lobby with reservations accepts up to ten waiters. Each sees the reservations and only their own waiting row, with `me = -1`. Only the host can see the full waiting list. When ordinary space opens, admit waiters in order. When the last reservation disappears, release any remaining waiters who cannot fit. A full lobby without reservations rejects admissions.

If the host intentionally leaves a lobby, transfer hosting to the earliest remaining eligible seated member without a pending request. Preserve other seats, settings and outstanding reservations. Close the lobby and release memberships when no eligible successor exists.

### Public names and privacy

- Confirmed names are trimmed, contain 1–32 characters and exclude control characters. Compare names case-insensitively with whitespace runs collapsed. Confirmed names, active suggestions for unnamed seats and reserved names cannot collide. An unsaved edit leaves the last confirmed name usable.
- Before confirmation, display a host suggestion first, then the full verified email or phone when the server can identify one unambiguous verified contact, otherwise a numbered placeholder. Anonymous guests use the placeholder. Show the contact disclosure before admission.
- Offer the host's suggestion first in the editor, followed by available Google profile names, the email username, and suitable email or phone choices. A contact becomes a lasting public name only through explicit naming.
- The hosted adapter overlays temporary contacts on authorized rows. Keep fallback labels out of game checkpoints, admission receipts, logs and Realtime. Clear temporary contact data on confirmation, departure or start. Never include the private actor map in a view.

### Match settings

`size` is 5–10 including bots and reservations. Assassin `mode` is `single`, `double` or `final`. Shared `theme` is `court` (default), `orbit`, `bay` or `spy`. If supplied, `timers` must contain all three whole-second values between 5 and 300 inclusive. This example sets the defaults for the timers.

```json
{"id":"setup-1","type":"settings","code":"ABCDEF","revision":4,"size":8,"theme":"bay","mode":"final","timers":{"vote":30,"team":60,"action":30}}
```

## Play and deadlines

Gameplay uses **current zero-based seat indexes**. Every action requires `code` and `revision`. The game accepts a stale `vote` only while the same seat has continuously held that exact ballot and the deadline has not passed. A new proposal, changed ownership or resolved ballot ends eligibility. Other stale mutations require a refreshed view.

| Action | Payload | Timer |
|---|---|---|
| `vote` | Boolean `vote` to approve or reject leadership, or pass or fail a mission. A false mission vote requires `fail` permission. | `vote` |
| `team` | Distinct living seat indexes in `seats` | `team` |
| `ability`, `skip` | `target` for targeted abilities. Skip declines for this phase. | `action` |
| `guess` | Living `target` for the final Assassin guess | `action` |

The server starts an absolute deadline when a choice becomes available. A different player's action, refresh or retry cannot extend it. A missed required decision invokes the bot policy once using that player's filtered view. Control stays with the human for the next decision. An expired optional prompt skips silently without consuming the ability. Subsequent required actions get their own full time. Explicit departure is different. A bot controls the seat until the owner reclaims it or the match ends. Reclaim restores the same name, disguise, role and submitted decisions.

## Filtered views

- Shared fields include `code, revision, phase, host, me, meMember, size, mode, theme, timers, players, reservations, waiters, canStart, leader, round, good, evil, rejections, missionSize, team, actions, log`. Phases are `lobby, leader, team, mission, final, finished`. Host and seated viewer indexes refer to the current roster.
- Each seated row has `member, name, confirmed, bot, alive, disguise`. A lobby row may include `suggestion` and `requested` for that player and the host. Reservations have `id, name`. Waiting rows have `member, name` and optional `requested`. The host receives the `start` action only when ready.
- Disguises are unique numbers from 1–10 assigned independently of the private deck. Preserve a seat's disguise through roster shifts, theme changes, reloads, bot handoff and elimination. A lobby departure frees it. Never use it to address a command.
- Through `final`, show public disguises and reveal only the viewer's own `role`, `team` and authorized `hint` fields. Roles are capitalized and teams are `good` or `evil`. A private `beep` is a unique cue ID. Only the viewer receives their own `deadline` (Unix milliseconds, when pending) and `timeoutCount`. Do not expose other players' prompts or individual ballots.
- In `finished`, reveal all roles, `winner` and `reason`. Themes localize labels without changing role, hint or action identifiers.

## Rust integration

`backend/rules` owns the serializable, deterministic `gambit_rules::Game`. The adapter calls `Game::create_lobby(code, actor, seed)` and `submit_at(actor, command, eligible_host, now_ms)` with trusted identity and server time. Persist a successful command before invoking `advance_at(now_ms)`. Advancement resolves bots, deadlines and ready transitions, committing at most one additional revision. Repeating a wakeup without new work is a no-op. Use `deadline_ms()` to bound workflow waits, `actors()` for active members including waiters, and `can_reclaim(actor)` for a departed seat. Only `view(actor)` plus authorized lobby decorations may leave the server.

Older checkpoints retain confirmed names, default to court when needed, and receive missing disguises and member IDs in roster order. Outstanding human choices without a saved deadline receive a full interval at the first server advancement. Roll out the new checkpoint readers to both the API and workflow before enabling the new client. Review conflicting existing memberships before migrating.
