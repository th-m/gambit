# Gambit preview

The serverless preview uses the static React Router app in `preview/` and Rust in `backend/`. The original Netlify entry point in `app/` remains separate. The [game contract](ogentic/contract.md) and [acceptance matrix](ogentic/acceptance.md) describe the preview.

## Play on this computer

Use npm for installation, Bun at the version in `.bun-version` and Rust 1.95 or newer on PATH. From this checkout run

```sh
npm ci --include=dev
bun run preview:local
```

Open [the table](http://127.0.0.1:4317/), choose **Create room**, confirm a name and choose 5–20 seats. Each setup includes its theme. Open **Rules** for the Assassin mode, alternate rules or an import. Save settings to update everyone. For solo play, choose Classic Gambit and let bots fill the other seats. For human play, use separate browser profiles and join by code.

Every player has 45 seconds to read their own role, goals and clues. Use the bottom-right player button to return to them. The bottom-left button restores a minimized move. Secret decisions run for 60 seconds. Public decisions stay open until complete or until a majority of connected players votes to end them after two minutes.

| Preset | Theme |
| --- | --- |
| Classic Gambit | Secret Agents |
| The silent crew | Dead Air |
| Orders under seal | The Velvet Court |
| The midnight watch | Bramble Bay |
| The inquest | Wick Hollow |
| Last train west | Red Mesa Junction |

### Room compatibility and rollout

Run `bun run preview:test:table` for the real-clock multiplayer checks and `bun run preview:test:legacy` for older room behavior. The combined `bun run preview:test` runs both. The two-minute check deliberately runs in real time.

Before enabling new rooms on a hosted stack, apply `20261224010000_gambit_table_presence.sql` and deploy the updated match worker and API. Set `GAMBIT_LEGACY_ROOMS=1` on the API while updating readers, then publish the compatible client. Remove the variable to enable the new behavior on creation. Reapply it to stop assigning new rooms during rollback. Keep the compatible readers and worker running until every existing room finishes. The variable does not convert saved matches. Test six hosted tables before promoting a release.

The local launcher builds the SPA and serves the actual Rust rules with an in-memory adapter on 127.0.0.1:4318. Each browser profile has a local seat ID. This mode skips hosted authentication and uses polling. Stop with Ctrl-C. Local rooms disappear on restart. Playwright uses 4417 and 4418. Set GAMBIT_LOCAL_PORT to use another loopback pair. The second port must also be available.

Returning guests add optional fields to the saved game and need no migration. Deploy the API and match workflow together, then the web client. An older workflow drops pending requests when it advances a room, so the guest has to ask again.

## Joining a hosted game

Choose **Sign in with Google** to host, then **Create room**. The email fallback requires opening the link in the browser where you requested it. Choose **Sign in by text** for a requested one-time code when enabled. **Try SMS sign-in** uses only the fictional fixture when paused. Share the six-character code at the top of the lobby or use **Copy invite**. Guests enter the code on the home screen and join without an email. Everyone confirms their own public name inside the lobby. The invite link skips the code field. Use the same browser to return to the same seat. Signing out while seated keeps the seat: a guest chooses **Return to your seat** on that browser, and an account signs in the same way as before. Anyone using that browser can return to a guest seat. A guest who switches phones or clears browser storage opens the room, chooses **Switched phones? Return to my seat** and enters their player name. Their new phone shows a four-digit number. The seat moves once the host, or the guest's old phone, enters it. Ask for the number face to face, because whoever holds it sees that player's secret role. The old phone has 15 seconds to refuse before the host can answer, and everyone is told when a seat moves. Only a signed-in, non-guest user can create a game. Enter the code before starting the match. Spaces, hyphens and lowercase are fine. Eight-character invitations still work. The API limits each authenticated player to 12 join attempts per minute. Only seated players can read the game.

Apply the short-code migration before deploying the new functions. It preserves existing rooms and adds a private counter per Auth identity. Keep the widened constraint on rollback while any short-code room exists.

Apply the guest migration and deploy the guest-aware API before enabling anonymous sign-ins in Supabase Auth. Check the restored project's seven legacy policies first. Guest IDs must have no legacy profile and must not be able to host. Keep the anonymous signup and join limits in place. Review abuse protection and guest retention before a public release.

The hosted sign-in control uses [Google’s official web button](https://developers.google.com/identity/branding-guidelines). Test it in a fresh browser with the deployed preview. Check that Google returns to the preview home, that **Create room** works after a refresh, and that cancelling still lets a guest enter a room code.

## Around the table

- Share the room code only with your group. Until you confirm, seated players see your host-assigned name or the full verified sign-in email or phone number. Guests and accounts without an unambiguous verified contact get a temporary player number. Google profile names and email usernames are editable suggestions. Choose a unique name of at most 32 characters. Other players see your confirmed name in the game and its history.
- As host, type a name for a connected player or reserve a seat for someone on the way. Reservations count against capacity. Approve requests or assign a seat directly. When every seat is occupied or reserved, the next arrival can still request a reservation without seeing the seated roster. Release unused reservations or remove an unconfirmed player. Start requires confirmed names, resolved claims and saved settings. An edit keeps the previous confirmation active until saved. Names and settings lock at Start.
- Set the vote, team choice and character clocks separately from 5 to 300 seconds. Defaults are 30, 60 and 30. Reference Werewolf adds a day discussion clock, which defaults to 180 seconds. A missed required move gets one bot decision. Closing a tab leaves control with you. Reopen the home page with the same session to resume. A deliberate **Leave game** marks your seat as a bot until you rejoin. Joining another table ends the right to reclaim that seat.
- Each player has one active room, including while waiting. **Leave lobby** frees your membership. If the host leaves, the next eligible signed-in player takes over. The lobby closes if nobody qualifies. After two hours without a change, a lobby expires even when tabs continue polling. The database checks expiry on access and clears expired memberships lazily.

## Table sound

The midnight watch on the reference rules can have music, from the SoundSculpt SDK, `@soundsculpt/sdk`. **The music is a placeholder**: SoundSculpt's test song, until Gambit has its own. Players don't see any of this unless they ask for it in a game's address. Classic Hunt and the other games have no music.

- `?score=play` adds a sound button. The music loads with the page and starts with a tap. It needs no access key and asks no other site for anything.
- `?score=log` writes what the music is told to the browser's console. It makes no sound.

| File | What it says |
| --- | --- |
| [`preview/score.ts`](preview/score.ts) | What the music may know. Only the fields of `PublicTable` can reach it, so every seat's speaker is told the same. |
| [`preview/score-files.ts`](preview/score-files.ts) | `score` is the composer's file: sections, parts, swells and hits. `game` joins Gambit's facts and events to it. |
| [`preview/score-music.ts`](preview/score-music.ts) | The placeholder song and its swells. |

Day is silent until tension reaches 0.66, which is four of eight left alive. The text beside the button then says that the quiet is on purpose.

To change the music, replace `score` and `score-music.ts` and keep the names in `game`. The SDK is a file from SoundSculpt, `vendor/soundsculpt-sdk-0.7.0.tgz`. It isn't in this repository, so put it there before `npm ci`. To update it, run `npm install ./vendor/<file>`. Browsers play the sound only on `https` or on this computer, so a phone needs a hosted build.

To try a match alone, open a lobby of The midnight watch and run `bun ogentic/fill-seats.ts <room code> <guests>`. Simulated guests take the empty seats and answer at random until the match ends.

## Exercise SMS without sending a text

The `/sms` registration form stays on-device. When paused, the separate hosted `/sms-preview` flow accepts only the displayed fictional number. Each explicit request calls the Rust API at `POST /sms/consent`. It validates the origin, request UUID, consent version, number and acceptance. A service-only database function writes the server time, release, wording, purpose, page, keyed number fingerprint and paused status. No player identity, raw number, code or session is stored in the receipt. Replaying the same request ID is idempotent. The server accepts up to 30 new preview requests per minute and 500 per day across the demo. Each new request removes test records older than seven days.

Apply the consent migration before updating the API and static site. Verify the public registration form still has `connect-src 'none'`, and that the test page can connect only to the consent endpoint. In paused mode the only successful response is `paused`. It never creates an account, schedules a message or grants permission for a later send. Supabase phone sign-in must stay disabled on the project during registration.

The Playwright build mode `sms-offline` tests the Auth exchange in isolation. It requires the test key and the reserved `.invalid` hosts in [the SMS tests](ogentic/sms-auth.spec.ts). The browser intercepts requests and blocks external connections. No test code is accepted by the app itself.

Run `bun run preview:test:legacy --grep SMS` for consent, retries, throttling, session handling, room creation and sign-out. To play a match with real local Supabase Auth, keep ports 4417 and 4418 free and run

```sh
bash ogentic/test-sms.sh
```

The Docker check uses cached `postgres:17-alpine`, `public.ecr.aws/supabase/gotrue:v2.199.0` and `oven/bun:1.4.3` images. Set `GAMBIT_TEST_BUN_IMAGE` to use another local Bun 1.4.3 image. The containers share a network namespace with only loopback, publish no ports and are removed on exit. A fictional number and a six-digit test code are configured only in that temporary Auth instance. The test maps its verified user IDs to the local Rust server, checks seven separate anonymous sign-ins and compares all eight final game screens.

## Requested SMS on the approved preview

Apply the sms_requests migration before enabling delivery. Never replay the paused receipts. The v2 RPC writes a keyed recipient fingerprint and disclosure in the private schema, refuses repeats and caps requests per recipient and across the preview. The Lambda makes one Auth call after authorization. An uncertain provider response consumes that request. The browser verifies the code with Supabase and requires a non-anonymous session for that number. No test OTP or auto-confirm is allowed on a hosted project.

The [Supabase Send SMS hook](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook) replaces native delivery. Auth signs the original request body. A separate [Rust Lambda](backend/game-api/src/bin/sms-hook.rs) authenticates the signature, checks the destination and claims a matching, unused sign-in receipt from the past 30 seconds. The database enforces a 60-second cooldown, so only one receipt can match a phone at a time. Unique constraints protect both the receipt and the signed event across concurrent requests and retries. The claim commits before sending. A claim means the permission was spent and does not prove delivery. Never retry an ambiguous send.

### Release the SMS hook

1. Check the approved Twilio sender, campaign, message wording and Auth limits. Use a dedicated key restricted to creating messages. Store `hookSecret` (a fresh, base64-encoded 32-byte key with the `v1,whsec_` prefix), `accountSid`, `messagingServiceSid`, `keySid` and `keySecret` together in the sandbox Secrets Manager secret `gambit/preview/sms-hook`. Never put values in CDK inputs, logs or browser builds.
2. Apply the [claim migration](supabase/migrations/20261218172000_gambit_sms_hook.sql). Confirm only the service role can invoke the claim through the Data API. The private claim table intentionally has no client policies.
3. Package the Rust binaries, upload `gambit/<commit>/sms-hook.zip` and synthesize the previews as below. Deploy the independent `GambitPreviewSms` stack with Release, ArtifactBucket, SenderSha256 (base64), SupabaseUrl, PreviewSecretArn and SmsSecretArn. Verify SenderArn, the published ZIP digest and an unsigned 401 from HookUri. Rotate credentials by publishing a new version with a fresh release ID.
4. Pause phone sign-in during cutover and wait for any outstanding 30-second grants to expire. Configure the Supabase Send SMS HTTPS hook with HookUri and the matching signing secret. Check the project and hook settings before restoring phone sign-in. Set CloudFormation SmsDelivery and the web build's GAMBIT_SMS_DELIVERY to enabled only on the approved preview. Both default to paused.
5. Verify that a direct Auth request using a reserved fictional number without consent returns a hook refusal and creates no claim. Then verify one explicitly requested text through the preview and a confirmed sign-in. Never use a fixed code in hosted Auth. Check Google sign-in and guest access remain enabled.

For an emergency stop, disable phone sign-in first. Keep the hook enabled or phone sign-in off during rollback. Disabling just the hook can reactivate native delivery without consent. Preserve existing claims and sessions.

Run `bash ogentic/test-sms-hook.sh` after the Rust tests with the same cached Docker images as the SMS game test. It exercises genuine signed events for new and returning users, expired and missing receipts, and replays without sending texts. The local sink runs the claim SQL and pipes a signed event into the Rust handler test with a mock sender. Do not set a test OTP for this fixture, which would bypass the hook.

## Artwork releases

The private, encrypted, versioned artwork archive is independent of the function package bucket. Upload and packaging sessions have separate object permissions. Read the source versions recorded in the private release manifest, check SHA-256, and prepare the WebP sheets, three thumbnails and isolated SVGs. Keep the original drawings in the archive. Preserve the expression mappings in [the cast record](preview/themes/spy/ARTWORK.md). Check in only web copies and their reviewed checksums in preview/themes. The Vite build checks them without AWS credentials, emits hashed WebPs and bundles the full agent cast behind the selected world's dynamic import. Refresh the private manifest with the commit, input pins, web paths, MIME types, digests and byte counts. Compare the deployed bytes before accepting a preview.

## Verify a candidate

```sh
bun run preview:check
bun run preview:build
bun run preview:synth
cargo test --locked --workspace --manifest-path backend/Cargo.toml
bash ogentic/test-database.sh
bun --bun playwright install chromium
bun run preview:test
```

The database check uses disposable PostgreSQL 17 with Auth fixtures and no exposed port. Browser checks cover an invitation, host permissions, reconnection, a five-identity round with duplicate requests, a mobile solo game, a mixed game and a complete game with eight independent players. Run just the eight-seat scenario with `bun run preview:test --grep 'eight players'`. It checks the private roles, reconnection, three full missions, the Assassin finale and all eight result screens. The mixed game uses two browser contexts and submits intermediate moves through the API. The [matrix](ogentic/acceptance.md) includes cases that require hosted credentials.

## Isolated AWS preview

[The deployment target](infra/lib/target.ts) names the only AWS account and region. Deploy GambitPreviewFoundation first, with SenderAddress set to a verified SES address. It creates the package bucket, the private artwork archive and the email user. Create that user’s access key by hand, derive the SMTP password and enter it in Supabase Auth. Never commit it. A new SES account can only send to verified addresses until AWS grants production access.

1. Use a reviewed, clean preview commit and an isolated Supabase project. Review the migration history before applying it. Confirm that only members see revision updates, that browsers cannot read private match state and that the preview revision table is in the Realtime publication. Configure the Google web client in Supabase Auth with the Supabase callback URI. Allow the exact preview origin with its trailing slash as the OAuth return URL. Keep the client secret in Supabase. The browser only needs the public project key. Use separate test identities.
2. Run `bash ogentic/package.sh` with Docker and Python 3. Keep the printed ZIP digests and SHA256SUMS. Store the immutable packages needed for each stack in the approved regional artifact bucket under `gambit/<commit>/`. The game uses `game-api.zip` and `match-workflow.zip`. The sender uses `sms-hook.zip`. The static ARM64 executables use the Lambda provided.al2023 runtime.
3. Run `bun run preview:synth` and inspect the GambitPreview CloudFormation change set. Supply Release (the same Git SHA), ApiSha256 and WorkflowSha256 (base64), ArtifactBucket, PreviewOrigin, SupabaseUrl and PreviewSecretArn. The preview-only Secrets Manager JSON uses serviceRoleKey and publishableKey. Keep secret values out of the frontend and logs. Record both published versions and ApiEndpoint. The HTTP API accepts authenticated POST /command and the restricted POST /sms/consent.
4. The preview site runs on Netlify. Build it with `bun --no-env-file ogentic/hosted-build.ts`. Its routes and cache rules come from [`_redirects`](preview/public/_redirects) and [`_headers`](preview/public/_headers) in the build. Copy `preview/dist` to an empty folder first, because the root `netlify.toml` belongs to the original app. Publish a draft with `netlify deploy --dir dist`, check a direct game URL there, then repeat with `--prod`. Set VITE_API_URL to ApiEndpoint, VITE_SUPABASE_URL to SupabaseUrl and VITE_SUPABASE_ANON_KEY to the public key. Pin GAMBIT_RELEASE to the same commit as the functions. Leave VITE_LOCAL_GAME unset. Verify the SPA fallback with a direct request to a game URL and check /version.json against the commit.
5. Play solo and with two real signed-in users. Check invitations, refresh, filtered responses and Realtime. Retry the same command and interrupt advancement. Confirm one accepted event and one result after replay. Verify bot decisions and timers while the local worker is offline. Retain redacted provider IDs, artifact hashes, commit, browser results and the preview URL in the run.

The durable coordinator starts for active play. Callback waits back off when idle. A later notification can start one deterministic recovery execution after a confirmed failure or timeout. Intentional stops and pauses require operator review. Test this on AWS before calling the preview verified. For rollback, disable preview traffic and restore the last verified static artifact and compatible Lambda versions. Preserve the database and running matches for review. Production remains on hold.

## Lobby release and hosted verification

Review and apply `supabase/migrations/20261219203802_gambit_lobby.sql` in a single transaction. Check for conflicting memberships and unfinished games first. The new wrappers accept old requests during rollout and reject writers that would erase new state. Drain old workflows before switching the version-specific callback permissions. Verify the seven legacy fences, the revision publication, service-only RPCs and PostgREST schema refresh. Preserve the separate SMS sender stack and current delivery mode. Deploy the API and workflow together, then the static site from the same commit. Keep old clients off new games if rolling back.

For an approved, unoccupied sandbox test account with no active room, run the following from the matching clean checkout with Chrome installed.

```sh
GAMBIT_RELEASE=$(git rev-parse HEAD) bun --no-env-file ogentic/verify-preview.ts --sandbox
```

Use Google in the new window, then leave the browser open. The runner checks the preview manifest and uses seven isolated guest contexts. It tests both reservation paths, replays Start, compares all eight results, checks Realtime frames and exercises a second game with intentional departure, recovery and a missed deadline. Confirm completion in the matching Lambda workflow. For host handoff use a separate lobby with a second eligible signed-in account. Keep aggregate results only. Do not enable tracing or persist authenticated browser state.

## Existing Gambit project

The original schema permits any signed-in player to read historical profiles and game rows. For the dormant database with the reviewed legacy users, execute `ogentic/isolate-legacy.sql` **in the same transaction** after the preview migration and before creating preview users. Check the current user count and identities against the approved snapshot first. Skip this file on a new isolated project. It freezes legacy membership at migration time, preserves existing policies and adds restrictive checks to the seven original tables. New accounts can play only in the preview. The Auth trigger still creates their profile, which is hidden from legacy clients. The preview uses its own membership and names.

To reverse the policy, first isolate the preview identities and ensure the original policies can safely apply. Drop only the seven preview_fence policies, then the legacy_access function and legacy_members snapshot. Keep the previews, original records and Auth users intact. Never open the original data to new accounts as a rollback shortcut.

## Production release

Use the dedicated production project. No preview users, games, anonymous sessions or credentials are copied. For an empty Supabase project, review the SQL from `bun --no-env-file ogentic/production-schema.ts --rehearse` and execute it as a single transaction. Repeat with `--install` after confirming rollback. This installs six game migrations. The public legacy tables and their profile trigger apply only to the old project. Keep anonymous sign-in and Google with an exact callback. Leave phone and email sign-in disabled until separately verified.

Run `bun --no-env-file infra/app.ts --production` for the production-only stacks. Deploy GambitProductionArtifacts first. Build the Lambda ZIPs from the checked export merge with `bash ogentic/package.sh`. Pin the signed-off release SHA, S3 version IDs and ZIP digests. Use only production secrets. Release the web and both game functions together. Keep GambitProductionSms independent and SMS paused until its signed-hook and consent tests pass.

For the web build set GAMBIT_ENVIRONMENT to production, GAMBIT_ORIGIN to the exact production HTTPS origin, GAMBIT_RELEASE to the checked export merge and the public VITE_API_URL, VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. Run `bun --no-env-file ogentic/hosted-build.ts` and publish that output only to the production environment. Read the version manifest and every served asset back before recording activation. Keep older function versions and active games intact during cutover. On a failed first release, stop new traffic. Never restore preview credentials or route production players to preview.

With an authorized Google account with no active seat, run `bun --no-env-file ogentic/verify-production.ts --production` with the same public release inputs. Complete Google sign-in in the new browser. The verifier creates seven isolated anonymous players and plays a full game. Save aggregate results only.
