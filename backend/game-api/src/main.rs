#[cfg(test)]
mod busy;
mod sms;

use std::sync::Arc;

use aws_sdk_lambda::{
    Client,
    primitives::Blob,
    types::{ExecutionStatus, InvocationType},
};
use gambit_rules::Game;
use game_api::{Actor, ServiceError, Snapshot, Supabase, invitation_code, required_env};
use lambda_http::{Body, Error, Request, Response, http::StatusCode, service_fn};
use rand::{RngCore, rngs::OsRng};
use serde_json::{Value, json};

// The kernel accepts 32 KiB setups plus the settings command envelope.
const MAX_COMMAND_BYTES: usize = 33 * 1024;

struct Api {
    store: Supabase,
    publishable_key: String,
    lambda: Client,
    workflow: String,
}

#[derive(Debug)]
struct ApiError {
    status: StatusCode,
    message: String,
}

impl ApiError {
    fn new(status: StatusCode, message: impl Into<String>) -> Self {
        Self {
            status,
            message: message.into(),
        }
    }

    fn bad(message: impl Into<String>) -> Self {
        Self::new(StatusCode::BAD_REQUEST, message)
    }

    fn missing() -> Self {
        Self::new(StatusCode::NOT_FOUND, "Game not found")
    }

    fn expired() -> Self {
        Self::new(
            StatusCode::NOT_FOUND,
            "This lobby has expired. Create or join another room.",
        )
    }

    fn active() -> Self {
        Self::new(
            StatusCode::CONFLICT,
            "Return to your active room or leave it before joining another.",
        )
    }

    fn conflict() -> Self {
        Self::new(
            StatusCode::CONFLICT,
            "Game revision changed. Refresh and try again.",
        )
    }
}

/// Longer than a healthy workflow needs to close an expired decision.
const OVERDUE_MS: u64 = 5_000;

impl From<ServiceError> for ApiError {
    fn from(error: ServiceError) -> Self {
        Self::new(StatusCode::SERVICE_UNAVAILABLE, error.to_string())
    }
}

fn response(status: StatusCode, value: Value) -> Result<Response<Body>, Error> {
    Ok(Response::builder()
        .status(status)
        .header("content-type", "application/json; charset=utf-8")
        .header("cache-control", "no-store")
        .body(Body::Text(value.to_string()))?)
}

fn recovery_needed(status: &ExecutionStatus) -> bool {
    matches!(status, ExecutionStatus::Failed | ExecutionStatus::TimedOut)
}

impl Api {
    async fn wake(&self, code: &str, callback_id: Option<&str>) -> Result<(), ApiError> {
        if let Some(callback_id) = callback_id {
            if self
                .lambda
                .send_durable_execution_callback_success()
                .callback_id(callback_id)
                .result(Blob::new(b"true".to_vec()))
                .send()
                .await
                .is_ok()
            {
                return Ok(());
            }
        }

        // A fixed name and payload make retries resolve to the same execution.
        let payload = json!({ "code": code }).to_string();
        let unavailable = || {
            ApiError::new(
                StatusCode::SERVICE_UNAVAILABLE,
                "The match workflow is unavailable. Retry the same command.",
            )
        };
        // Reuse the original execution unless AWS confirms a failure or timeout.
        // All concurrent senders choose the same single recovery name. A stopped
        // or paused workflow must stay under operator control.
        for suffix in ["", "-resume"] {
            let invocation = self
                .lambda
                .invoke()
                .function_name(&self.workflow)
                .durable_execution_name(format!("gambit-{code}{suffix}"))
                .invocation_type(InvocationType::Event)
                .payload(Blob::new(payload.as_bytes().to_vec()))
                .send()
                .await
                .map_err(|_| unavailable())?;
            let arn = invocation.durable_execution_arn().ok_or_else(unavailable)?;
            let execution = self
                .lambda
                .get_durable_execution()
                .durable_execution_arn(arn)
                .send()
                .await
                .map_err(|_| unavailable())?;
            if recovery_needed(execution.status()) {
                continue;
            }
            return match execution.status() {
                ExecutionStatus::Running | ExecutionStatus::Succeeded => Ok(()),
                _ => Err(unavailable()),
            };
        }
        Err(unavailable())
    }

    async fn notify_match(
        &self,
        code: &str,
        game: &Game,
        callback_id: Option<&str>,
    ) -> Result<(), ApiError> {
        // A departing owner gets an empty response. Use the committed state to
        // wake the workflow even if the last human intentionally left.
        if callback_id.is_some() || (!game.is_lobby() && !game.finished()) {
            self.wake(code, callback_id).await?;
        }
        Ok(())
    }

    async fn command(&self, request: Request) -> Result<Value, ApiError> {
        if request.uri().path() == "/sms/consent" {
            return sms::record(&self.store, &self.publishable_key, request).await;
        }
        if request.uri().path() != "/command" {
            return Err(ApiError::new(StatusCode::NOT_FOUND, "Route not found"));
        }
        if request.method() != lambda_http::http::Method::POST {
            return Err(ApiError::new(
                StatusCode::METHOD_NOT_ALLOWED,
                "Use POST /command",
            ));
        }

        let token = request
            .headers()
            .get("authorization")
            .and_then(|header| header.to_str().ok())
            .and_then(|header| header.split_once(' '))
            .filter(|(scheme, token)| {
                scheme.eq_ignore_ascii_case("bearer")
                    && !token.is_empty()
                    && !token.contains(char::is_whitespace)
            })
            .map(|(_, token)| token)
            .ok_or_else(|| ApiError::new(StatusCode::UNAUTHORIZED, "Sign in to play"))?;
        let user = self
            .store
            .actor(&self.publishable_key, token)
            .await?
            .ok_or_else(|| ApiError::new(StatusCode::UNAUTHORIZED, "Sign in to play"))?;

        let body: &[u8] = request.body().as_ref();
        if body.len() > MAX_COMMAND_BYTES {
            return Err(ApiError::new(
                StatusCode::PAYLOAD_TOO_LARGE,
                "Command is too large",
            ));
        }
        let mut command: Value =
            serde_json::from_slice(body).map_err(|_| ApiError::bad("Invalid command JSON"))?;
        let id = command_id(&command)?.to_owned();
        let kind = command
            .get("type")
            .and_then(Value::as_str)
            .ok_or_else(|| ApiError::bad("Command type is required"))?
            .to_owned();
        let actor = user.id.to_string();
        if kind == "active" {
            return self.active(&actor).await;
        }
        if kind == "create" {
            if user.is_anonymous {
                return Err(ApiError::new(
                    StatusCode::FORBIDDEN,
                    "Sign in with a host account to create a game.",
                ));
            }
            return self.create(&user, &id, command["tableVersion"] == 2).await;
        }

        let code = command
            .get("code")
            .and_then(Value::as_str)
            .and_then(invitation_code)
            .ok_or_else(|| ApiError::bad("Enter a valid invitation code"))?;
        command["code"] = json!(code);
        if kind == "inspectCatalog" {
            let snapshot = self.store.load(&code, None).await?;
            match snapshot.status.as_str() {
                "expired" => return Err(ApiError::expired()),
                "missing" => return Err(ApiError::missing()),
                _ => {}
            }
            return snapshot
                .game()?
                .inspect_catalog(&actor, &command)
                .map_err(ApiError::bad);
        }
        if kind == "view" {
            let snapshot = self.store.load(&code, None).await?;
            let view = private_view(&snapshot, &actor, &code, &kind)?;
            let game = snapshot.game()?;
            if game.has_table() && command["tableVersion"] != 2 {
                return Err(ApiError::bad("Reload Gambit to view this table."));
            }
            let now = chrono::Utc::now().timestamp_millis() as u64;
            if game.needs_presence(now) {
                let online = self
                    .store
                    .rpc::<Vec<String>>(
                        "preview_table_presence",
                        json!({"p_code":code,"p_actor":actor}),
                    )
                    .await?;
                let mut next = game.clone();
                next.observe_presence(&online, now).map_err(ApiError::bad)?;
                if next.revision != game.revision {
                    let saved:Snapshot=self.store.rpc("preview_game_advance",json!({
                     "p_code":code,"p_from_revision":game.revision,"p_state":next,"p_revision":next.revision,"p_finished":next.finished()
                    })).await?;
                    if saved.status == "ok" {
                        let _ = self
                            .notify_match(&code, saved.game()?, snapshot.callback_id.as_deref())
                            .await;
                        return private_view(&saved, &actor, &code, &kind);
                    }
                }
            }
            // The workflow closes a decision at its deadline. If it stopped, no
            // later answer is accepted, so a seated player's refresh restarts it.
            // The table is still worth showing when that fails; they refresh again.
            if game.deadline_ms().is_some_and(|due| now > due + OVERDUE_MS) {
                let _ = self
                    .notify_match(&code, game, snapshot.callback_id.as_deref())
                    .await;
            }
            return Ok(view);
        }

        if kind == "returnStatus" {
            let snapshot = self.store.load(&code, None).await?;
            return return_status(&snapshot, &actor);
        }
        if kind == "requestReturn" {
            let name = command["name"]
                .as_str()
                .ok_or_else(|| ApiError::bad("Enter your player name."))?
                .to_owned();
            command = admission(&kind, &id, Some(&code));
            command["name"] = json!(name);
            // Returning takes this identity's one room, so settle that before asking.
            if !self.active(&actor).await?["code"].is_null() {
                return Err(ApiError::active());
            }
        }
        if matches!(kind.as_str(), "join" | "rejoin") {
            // Do not copy names, account details, claimed eligibility or
            // unrelated fields into admission receipts from older clients.
            let supported = command["tableVersion"] == 2;
            command = admission(&kind, &id, Some(&code));
            if supported {
                command["tableVersion"] = json!(2)
            }
        }
        if matches!(kind.as_str(), "join" | "rejoin" | "requestReturn")
            && !self
                .store
                .rpc::<bool>("preview_game_allow_join", json!({ "p_actor": actor }))
                .await?
        {
            return Err(ApiError::new(
                StatusCode::TOO_MANY_REQUESTS,
                "Too many join attempts. Wait a minute and try again.",
            ));
        }
        self.submit(&code, &user, &id, &kind, &command).await
    }

    /// A seat left earlier may since have moved to the player's other phone.
    async fn active(&self, actor: &str) -> Result<Value, ApiError> {
        let mut found: Value = self
            .store
            .rpc("preview_game_active", json!({"p_actor":actor}))
            .await?;
        if let Some(code) = found["rejoin"].as_str().map(str::to_owned) {
            let snapshot = self.store.load(&code, None).await?;
            if snapshot
                .state
                .as_ref()
                .is_some_and(|g| !g.can_reclaim(actor))
            {
                found["rejoin"] = Value::Null;
            }
        }
        Ok(found)
    }

    async fn create(&self, user: &Actor, id: &str, table: bool) -> Result<Value, ApiError> {
        let actor = user.id.to_string();
        let command = admission("create", id, None);
        for _ in 0..4 {
            let (code, seed) = new_invitation();
            let mut game = Game::create_hosted_lobby(&code, &actor, seed).map_err(ApiError::bad)?;
            if table && std::env::var_os("GAMBIT_LEGACY_ROOMS").is_none() {
                game.enable_table()
            }
            let snapshot: Snapshot = self
                .store
                .rpc(
                    "preview_game_create",
                    json!({
                        "p_code": code, "p_actor": actor, "p_command_id": id,
                        "p_command": command, "p_state": game, "p_contact": user.lobby_contact(),
                    }),
                )
                .await?;
            match snapshot.status.as_str() {
                "code-conflict" => continue,
                "id-conflict" => {
                    return Err(ApiError::new(
                        StatusCode::CONFLICT,
                        "Command ID was already used",
                    ));
                }
                "ok" => return private_view(&snapshot, &actor, &code, "create"),
                "active" => return Err(ApiError::active()),
                "expired" => return Err(ApiError::expired()),
                _ => return Err(ServiceError::new("Unexpected game creation result").into()),
            }
        }
        Err(ServiceError::new("Could not reserve an invitation code").into())
    }

    async fn submit(
        &self,
        code: &str,
        user: &Actor,
        id: &str,
        kind: &str,
        command: &Value,
    ) -> Result<Value, ApiError> {
        let actor = &user.id.to_string();
        // Reload on a racing write. A full table can have nine other ballots
        // plus ability choices and bot advancement. Never rewrite the command:
        // its original revision bounds the vote and its receipt guards replay.
        let mut newer: Option<Snapshot> = None;
        for _ in 0..20 {
            let previous = match newer.take() {
                Some(snapshot) => snapshot,
                None => self.store.load(code, Some((actor, id))).await?,
            };
            if previous.status == "expired" {
                return Err(ApiError::expired());
            }
            if previous.status == "missing" {
                return Err(ApiError::missing());
            }
            if let Some(receipt) = previous.command.as_ref() {
                if receipt != &gambit_rules::receipt(command) {
                    return Err(ApiError::new(
                        StatusCode::CONFLICT,
                        "Command ID was already used",
                    ));
                }
                let view = private_view(&previous, actor, code, kind)?;
                self.notify_match(code, previous.game()?, previous.callback_id.as_deref())
                    .await?;
                return Ok(view);
            }

            let mut game = previous.game()?.clone();
            let revision = game.revision;
            if game.has_table() && matches!(kind, "join" | "rejoin") && command["tableVersion"] != 2
            {
                return Err(ApiError::bad("Reload Gambit to join this table."));
            }
            if !matches!(kind, "join" | "rejoin" | "requestReturn") {
                game.view(actor).map_err(|_| ApiError::missing())?;
                command
                    .get("revision")
                    .and_then(Value::as_u64)
                    .ok_or_else(|| ApiError::bad("Expected revision is required"))?;
                if !game.accepts_revision(actor, command) {
                    return Err(ApiError::conflict());
                }
            }
            let now = chrono::Utc::now().timestamp_millis() as u64;
            game.submit_at(actor, command, !user.is_anonymous, now)
                .map_err(ApiError::bad)?;
            let snapshot: Snapshot = self
                .store
                .rpc(
                    "preview_game_submit",
                    json!({
                        "p_code": code, "p_actor": actor, "p_command_id": id, "p_command": gambit_rules::receipt(command),
                        "p_from_revision": revision, "p_state": game, "p_revision": game.revision,
                        "p_finished": game.finished(), "p_members": game.actors(),
                        "p_contact": if kind == "join" && game.is_lobby() { user.lobby_contact() } else { None },
                    }),
                )
                .await?;
            match snapshot.status.as_str() {
                "active" => return Err(ApiError::active()),
                "expired" => return Err(ApiError::expired()),
                "stale"
                    if game.has_table()
                        || matches!(
                            kind,
                            "join"
                                | "rejoin"
                                | "vote"
                                | "respond"
                                | "requestReturn"
                                | "approveReturn"
                                | "refuseReturn"
                        ) =>
                {
                    // The losing write waited its turn on the room's row lock, so
                    // its reply already holds the table to answer. Databases
                    // without that migration send no state and need a reload.
                    newer = Some(snapshot).filter(|s| s.state.is_some());
                }
                "stale" => return Err(ApiError::conflict()),
                "missing" => return Err(ApiError::missing()),
                "finished" => return Err(ApiError::new(StatusCode::CONFLICT, "Game has finished")),
                "id-conflict" => {
                    return Err(ApiError::new(
                        StatusCode::CONFLICT,
                        "Command ID was already used",
                    ));
                }
                "ok" => {
                    let view = private_view(&snapshot, actor, code, kind)?;
                    let after = snapshot.game()?;
                    if !still_waiting(kind, previous.game()?, after, now) {
                        self.notify_match(code, after, snapshot.callback_id.as_deref())
                            .await?;
                    }
                    return Ok(view);
                }
                _ => return Err(ServiceError::new("Unexpected game command result").into()),
            }
        }
        Err(ApiError::conflict())
    }
}

/// The match workflow sleeps until the open decision's deadline. Waking it for a
/// ballot that neither closes the round nor changes that deadline does nothing
/// except use a Lambda slot while the rest of the table is answering.
fn still_waiting(kind: &str, before: &Game, after: &Game, now: u64) -> bool {
    if before.has_table()
        && after.has_table()
        && !after.finished()
        && before.deadline_ms() == after.deadline_ms()
        && before.deadline_ms().is_none()
    {
        return true;
    }
    if !matches!(kind, "vote" | "respond")
        || after.finished()
        || after.deadline_ms().is_none()
        || after.deadline_ms() != before.deadline_ms()
    {
        return false;
    }
    let mut next = after.clone();
    next.advance_at(now).is_ok() && next.revision == after.revision
}

fn admission(kind: &str, id: &str, code: Option<&str>) -> Value {
    let mut command = json!({"type":kind, "id":id});
    if let Some(code) = code {
        command["code"] = json!(code);
    }
    command
}

fn command_id(command: &Value) -> Result<&str, ApiError> {
    command
        .get("id")
        .and_then(Value::as_str)
        .filter(|id| {
            !id.is_empty()
                && id.len() <= 128
                && id
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
        })
        .ok_or_else(|| ApiError::bad("A valid command ID is required"))
}

fn new_invitation() -> (String, u64) {
    let mut rng = OsRng;
    let code = gambit_rules::room_code(rng.next_u32());
    (code, rng.next_u64())
}

/// A claimant is not a member. Show them their own request and nothing of the room.
fn return_status(snapshot: &Snapshot, actor: &str) -> Result<Value, ApiError> {
    match snapshot.status.as_str() {
        "expired" => return Err(ApiError::expired()),
        "missing" => return Err(ApiError::missing()),
        _ => {}
    }
    let now = chrono::Utc::now().timestamp_millis() as u64;
    Ok(snapshot.game()?.return_status(actor, now))
}

fn private_view(
    snapshot: &Snapshot,
    actor: &str,
    code: &str,
    kind: &str,
) -> Result<Value, ApiError> {
    match snapshot.status.as_str() {
        "expired" => return Err(ApiError::expired()),
        "missing" => return Err(ApiError::missing()),
        _ => {}
    }
    if kind == "requestReturn" {
        return return_status(snapshot, actor);
    }
    let game = snapshot.game()?;
    if kind == "leave" {
        return Ok(json!({
            "code": code, "revision": game.revision, "phase": "lobby", "host": 0, "me": 0,
            "size": 0, "mode": "single", "players": [], "leader": 0, "round": 0,
            "good": 0, "evil": 0, "rejections": 0, "missionSize": 0, "team": [], "actions": [], "log": [],
        }));
    }
    let mut view = game.view(actor).map_err(|_| ApiError::missing())?;
    if game.is_lobby() {
        game.decorate_lobby(&mut view, &snapshot.labels);
    }
    Ok(view)
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    let store = Supabase::from_env()?;
    let publishable_key = required_env("SUPABASE_PUBLISHABLE_KEY")?;
    let workflow = required_env("GAMBIT_WORKFLOW_ARN")?;
    let config = aws_config::load_defaults(aws_config::BehaviorVersion::latest()).await;
    let api = Arc::new(Api {
        store,
        publishable_key,
        lambda: Client::new(&config),
        workflow,
    });
    lambda_http::run(service_fn(move |request| {
        let api = api.clone();
        async move {
            match api.command(request).await {
                Ok(view) => response(StatusCode::OK, view),
                Err(error) => response(error.status, json!({ "error": error.message })),
            }
        }
    }))
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recovery_requires_confirmed_failure_or_timeout() {
        use ExecutionStatus::*;
        for status in [Failed, TimedOut] {
            assert!(recovery_needed(&status));
        }
        for status in [Paused, Pausing, Stopped, Deleting, Running, Succeeded] {
            assert!(!recovery_needed(&status));
        }
    }

    #[test]
    fn verified_labels_only_overlay_authorized_unconfirmed_lobby_rows() {
        let code = "ROOMAA";
        let email = "long.runner.name@example.invalid";
        let phone = "+12025550199";
        let mut game = Game::create_lobby(code, "runner", 1).unwrap();
        let join = admission("join", "j", Some(code));
        assert_eq!(join, json!({"type":"join","id":"j","code":code}));
        game.submit_at("friend", &join, true, 1).unwrap();
        // A snapshot may contain private labels. Neither the saved state nor
        // the outgoing view should contain the internal identity map.
        let snapshot = |game: &Game| -> Snapshot {
            serde_json::from_value(json!({
                "status":"ok", "revision":game.revision, "finished":false, "state":game,
                "labels":{"runner":email, "friend":phone}
            }))
            .unwrap()
        };
        let view = |game: &Game| private_view(&snapshot(game), "runner", code, "view").unwrap();
        let first = view(&game);
        assert_eq!(first["players"][0]["name"], email);
        assert_eq!(first["players"][1]["name"], phone);
        assert!(first.get("labels").is_none());
        let state = serde_json::to_string(&game).unwrap();
        assert!(!state.contains(email) && !state.contains(phone));
        assert_eq!(
            private_view(&snapshot(&game), "stranger", code, "view")
                .unwrap_err()
                .status,
            StatusCode::NOT_FOUND
        );
        let member = &first["players"][1]["member"];
        game.submit_at(
            "runner",
            &json!({"id":"suggest","code":code,"type":"suggest","revision":game.revision,
            "member":member, "name":"Friend"}),
            true,
            2,
        )
        .unwrap();
        assert_eq!(view(&game)["players"][1]["name"], "Friend");
        game.submit_at(
            "runner",
            &json!({"id":"confirm","code":code,"type":"confirm","revision":game.revision,
            "name":"Host"}),
            true,
            3,
        )
        .unwrap();
        let updated = view(&game);
        assert_eq!(updated["players"][0]["name"], "Host");
        assert!(!updated.to_string().contains(email) && !updated.to_string().contains(phone));
        game.submit_at(
            "friend",
            &json!({"id":"leave","code":code,"type":"leave","revision":game.revision}),
            true,
            4,
        )
        .unwrap();
        assert!(private_view(&snapshot(&game), "friend", code, "view").is_err());
        let left = private_view(&snapshot(&game), "friend", code, "leave").unwrap();
        assert_eq!(left["players"], json!([]));
        let expired = serde_json::from_value(json!({"status":"expired"})).unwrap();
        assert_eq!(
            private_view(&expired, "runner", code, "view")
                .unwrap_err()
                .status,
            StatusCode::NOT_FOUND
        );
    }

    #[test]
    fn command_ids_accept_client_uuids_but_reject_unbounded_or_empty_inputs() {
        assert!(command_id(&json!({"id":"e16b662b-92ff-4de5-9fba-0f042477397f"})).is_ok());
        assert!(command_id(&json!({"id":""})).is_err());
        assert!(command_id(&json!({"id":"r".repeat(129)})).is_err());
    }
}
