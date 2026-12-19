use std::time::{Duration, SystemTime, UNIX_EPOCH};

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
    // Keep replay independent of the wall clock, including old checkpoints.
    #[serde(default)]
    wake_in_secs: Option<u64>,
}

fn callback_wait(deadline_ms: Option<u64>, now: u64) -> Option<u64> {
    deadline_ms.map(|due| due.saturating_sub(now).div_ceil(1000).max(1))
}

fn progress(game: &gambit_rules::Game) -> Result<Progress, BoxError> {
    let now = SystemTime::now().duration_since(UNIX_EPOCH)?.as_millis() as u64;
    Ok(Progress {
        revision: game.revision,
        finished: game.finished(),
        wake_in_secs: callback_wait(game.deadline_ms(), now),
    })
}

async fn advance_match(store: &Supabase, code: &str) -> Result<Progress, BoxError> {
    for _ in 0..8 {
        let loaded = store.load(code, None).await?;
        let mut game = loaded.game()?.clone();
        let from_revision = game.revision;
        if !game.finished() {
            // Only consult wall time inside a recorded SDK step.
            let now = SystemTime::now().duration_since(UNIX_EPOCH)?.as_millis() as u64;
            game.advance_at(now)
                .map_err(|_| ServiceError::new("Match rules rejected advancement"))?;
        }

        if game.revision == from_revision {
            return progress(&game);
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
                return progress(committed);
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
        // Checkpoint the revision, completion flag and time until the next wake. Private match state stays in Postgres.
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
            .timeout(
                progress
                    .wake_in_secs
                    .map(Duration::from_secs)
                    .map_or(idle_wait, |wait| wait.min(idle_wait)),
            )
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deadlines_never_become_zero_or_schedule_early() {
        assert_eq!(callback_wait(None, 9), None);
        assert_eq!(callback_wait(Some(1), 9), Some(1));
        assert_eq!(callback_wait(Some(5009), 9), Some(5));
        assert_eq!(callback_wait(Some(5010), 9), Some(6));
        let old: Progress = serde_json::from_value(json!({"revision":3,"finished":false})).unwrap();
        assert_eq!(old.wake_in_secs, None);
    }
}
