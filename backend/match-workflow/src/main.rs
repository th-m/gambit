use std::time::Duration;

use aws_durable_execution_sdk::{
    self as durable, BoxError, CallbackErrorKind, DurableContext, OperationErrorKind,
};
use game_api::{ServiceError, Snapshot, Supabase, invitation_code};
use serde::{Deserialize, Serialize};
use serde_json::json;

const FIRST_CALLBACK_WAIT: Duration = Duration::from_secs(30);
const MAX_CALLBACK_WAIT: Duration = Duration::from_secs(15 * 60);

#[derive(Deserialize)]
struct Match {
    code: String,
}

#[derive(Deserialize, Serialize)]
struct Progress {
    revision: u64,
    finished: bool,
}

async fn advance_match(store: &Supabase, code: &str) -> Result<Progress, BoxError> {
    for _ in 0..8 {
        let loaded = store.load(code, None).await?;
        let mut game = loaded.game()?.clone();
        let from_revision = game.revision;
        if !game.finished() {
            game.advance()
                .map_err(|_| ServiceError::new("Match rules rejected advancement"))?;
        }

        if game.revision == from_revision {
            return Ok(Progress {
                revision: from_revision,
                finished: game.finished(),
            });
        }

        let saved: Snapshot = store
            .rpc(
                "preview_game_advance",
                json!({
                    "p_code": code, "p_from_revision": from_revision, "p_state": game,
                    "p_revision": game.revision, "p_finished": game.finished(),
                }),
            )
            .await?;
        match saved.status.as_str() {
            "stale" => continue,
            "ok" => {
                let committed = saved.game()?;
                return Ok(Progress {
                    revision: committed.revision,
                    finished: committed.finished(),
                });
            }
            _ => return Err(ServiceError::new("Could not commit match advancement").into()),
        }
    }
    Err(ServiceError::new("Match revision changed while advancing").into())
}

async fn play(event: Match, ctx: DurableContext, store: Supabase) -> Result<Progress, BoxError> {
    let code = invitation_code(&event.code)
        .filter(|code| code == &event.code)
        .ok_or_else(|| ServiceError::new("Invalid match workflow code"))?;

    let mut last_revision = None;
    let mut idle_wait = FIRST_CALLBACK_WAIT;
    loop {
        let database = store.clone();
        let match_code = code.clone();
        // Only checkpoint the revision and completion flag. Private match state stays in Postgres.
        let progress = ctx
            .step(move |_| async move { advance_match(&database, &match_code).await })
            .name("Advance match")
            .await?;
        if progress.finished {
            return Ok(progress);
        }

        idle_wait = if last_revision == Some(progress.revision) {
            (idle_wait * 2).min(MAX_CALLBACK_WAIT)
        } else {
            FIRST_CALLBACK_WAIT
        };
        last_revision = Some(progress.revision);

        let callback = ctx
            .create_callback::<bool>()
            .name("Next match command")
            .timeout(idle_wait)
            .await?;
        let database = store.clone();
        let match_code = code.clone();
        let callback_id = callback.id().to_owned();
        let waiting: bool = ctx
            .step(move |_| async move {
                let ready = database.rpc("preview_game_wait", json!({
                "p_code": match_code, "p_revision": progress.revision, "p_callback_id": callback_id,
            })).await?;
                Ok::<bool, BoxError>(ready)
            })
            .name("Register revision callback")
            .await?;

        // A command committed before the token was registered. Read it directly on the next iteration.
        if !waiting {
            continue;
        }
        match callback.result().await {
            Ok(_) => {}
            Err(error) => match error.kind() {
                OperationErrorKind::Callback(callback)
                    if matches!(callback.kind(), CallbackErrorKind::TimedOut { .. }) =>
                {
                    // The API committed before notifying, so a missed notification can be read safely.
                }
                _ => return Err(error.into()),
            },
        }
    }
}

#[tokio::main]
async fn main() -> Result<(), lambda_runtime::Error> {
    let store = Supabase::from_env()?;
    durable::run(move |event, ctx| play(event, ctx, store.clone())).await
}
