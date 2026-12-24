//! Ten people answer at once. Run the real command path against loopback stand-ins
//! for Supabase and Lambda, and count the work each answer costs.
use super::*;
use aws_sdk_lambda::config::{BehaviorVersion, Config, Credentials, Region};
use axum::{
    Json, Router,
    extract::{Path, State},
    http::HeaderMap,
    routing::{get, post},
};
use std::{collections::HashMap, time::Duration};
use tokio::sync::Mutex;

const CODE: &str = "BUSYAA";

#[derive(Default)]
struct Room {
    state: Value,
    receipts: HashMap<(String, String), Value>,
    // The database before the matching migration returns only a status.
    old_database: bool,
    loads: usize,
    stale: usize,
    wakes: usize,
    lambda_down: bool,
}
type Shared = Arc<Mutex<Room>>;

impl Room {
    fn snapshot(&self, status: &str, command: Option<&Value>) -> Value {
        json!({"status":status, "state":self.state, "revision":self.state["revision"],
            "finished":self.state["phase"] == "finished", "callbackId":"wake", "command":command})
    }
}

async fn user(headers: HeaderMap) -> Json<Value> {
    let token = headers["authorization"].to_str().unwrap();
    Json(json!({"id":token.trim_start_matches("Bearer "), "is_anonymous":true}))
}

async fn rpc(
    State(room): State<Shared>,
    Path(name): Path<String>,
    Json(input): Json<Value>,
) -> Json<Value> {
    tokio::time::sleep(Duration::from_millis(5)).await;
    let mut room = room.lock().await;
    let key = (
        input["p_actor"].as_str().unwrap_or_default().to_owned(),
        input["p_command_id"]
            .as_str()
            .unwrap_or_default()
            .to_owned(),
    );
    let receipt = room.receipts.get(&key).cloned();
    Json(match name.as_str() {
        "preview_game_get" => {
            room.loads += 1;
            room.snapshot("ok", receipt.as_ref())
        }
        "preview_game_submit" if receipt.is_some() => room.snapshot("ok", receipt.as_ref()),
        "preview_game_submit" if input["p_from_revision"] != room.state["revision"] => {
            room.stale += 1;
            if room.old_database {
                json!({"status":"stale"})
            } else {
                room.snapshot("stale", None)
            }
        }
        "preview_game_submit" => {
            room.receipts.insert(key, input["p_command"].clone());
            room.state = input["p_state"].clone();
            room.snapshot("ok", Some(&input["p_command"]))
        }
        _ => panic!("Unexpected call to {name}"),
    })
}

async fn wake(State(room): State<Shared>) -> (axum::http::StatusCode, Json<Value>) {
    let mut room = room.lock().await;
    room.wakes += 1;
    let status = if room.lambda_down { 400 } else { 200 };
    (status.try_into().unwrap(), Json(json!({})))
}

fn seat(i: usize) -> String {
    format!("00000000-0000-4000-8000-{i:012}")
}

/// A full Werewolf table on its first night, when everyone must answer.
fn table(n: usize) -> Game {
    let mut game = Game::create_hosted_lobby(CODE, &seat(0), 7).unwrap();
    let mut sent = 0;
    let mut act = |game: &mut Game, i: usize, mut command: Value| {
        sent += 1;
        command["id"] = json!(format!("setup-{sent}"));
        command["code"] = json!(CODE);
        command["revision"] = json!(game.revision);
        let now = chrono::Utc::now().timestamp_millis() as u64;
        game.submit_at(&seat(i), &command, true, now).unwrap();
    };
    let setups: Value =
        serde_json::from_str(include_str!("../../../preview/variant-defaults.json")).unwrap();
    act(&mut game, 0, json!({"type":"confirm","name":"Player 0"}));
    act(
        &mut game,
        0,
        json!({"type":"settings","size":n,"variant":setups["hunt"]}),
    );
    for i in 1..n {
        act(&mut game, i, json!({"type":"join"}));
        act(
            &mut game,
            i,
            json!({"type":"confirm","name":format!("Player {i}")}),
        );
    }
    act(&mut game, 0, json!({"type":"start"}));
    game
}

async fn open(old_database: bool) -> (Arc<Api>, Shared, Game) {
    open_for(10, old_database).await
}

async fn open_for(n: usize, old_database: bool) -> (Arc<Api>, Shared, Game) {
    let game = table(n);
    let room = Shared::new(Mutex::new(Room {
        state: serde_json::to_value(&game).unwrap(),
        old_database,
        ..Default::default()
    }));
    let app = Router::new()
        .route("/auth/v1/user", get(user))
        .route("/rest/v1/rpc/{name}", post(rpc))
        .fallback(wake)
        .with_state(room.clone());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let origin = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    let lambda = Client::from_conf(
        Config::builder()
            .behavior_version(BehaviorVersion::latest())
            .region(Region::new("us-west-2"))
            .credentials_provider(Credentials::new("test", "test", None, None, "test"))
            .endpoint_url(&origin)
            .build(),
    );
    let api = Api {
        store: Supabase::new(&origin, "test".into()).unwrap(),
        publishable_key: "test".into(),
        lambda,
        workflow: "workflow".into(),
    };
    (Arc::new(api), room, game)
}

async fn answer(api: &Api, game: &Game, i: usize, id: &str) -> Result<Value, ApiError> {
    let wave = game.view(&seat(i)).unwrap()["variantView"]["wave"].clone();
    let body = json!({"id":id,"code":CODE,"type":"respond","revision":game.revision,
        "wave":wave,"choice":0});
    let request = lambda_http::http::Request::post("/command")
        .header("authorization", format!("Bearer {}", seat(i)))
        .body(Body::Text(body.to_string()))
        .unwrap();
    api.command(request).await
}

async fn look(api: &Api, actor: &str) -> Result<Value, ApiError> {
    let request = lambda_http::http::Request::post("/command")
        .header("authorization", format!("Bearer {actor}"))
        .body(Body::Text(
            json!({"id":"look","code":CODE,"type":"view"}).to_string(),
        ))
        .unwrap();
    api.command(request).await
}

async fn all_answer(api: &Arc<Api>, game: &Game) {
    let jobs: Vec<_> = (0..game.actors().len())
        .map(|i| {
            let (api, game) = (api.clone(), game.clone());
            tokio::spawn(async move { answer(&api, &game, i, "vote").await.unwrap() })
        })
        .collect();
    for job in jobs {
        job.await.unwrap();
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn simultaneous_answers_load_once_each_and_wake_the_match_once() {
    for n in [10, 20] {
        let (api, room, game) = open_for(n, false).await;
        all_answer(&api, &game).await;
        let room = room.lock().await;
        assert_eq!(room.state["revision"], game.revision + n as u64);
        assert_eq!(room.receipts.len(), n);
        assert!(room.stale > 0, "the answers never raced");
        assert_eq!(room.loads, n, "a racing answer loaded the room again");
        assert_eq!(
            room.wakes, 1,
            "only the answer that closes the round matters"
        );
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn a_new_api_still_works_before_the_database_is_updated() {
    let (api, room, game) = open(true).await;
    all_answer(&api, &game).await;
    let room = room.lock().await;
    assert_eq!(room.state["revision"], game.revision + 10);
    assert_eq!(room.loads, 10 + room.stale);
}

#[tokio::test]
async fn a_repeated_answer_wakes_the_match_again_in_case_the_first_wake_failed() {
    let (api, room, game) = open(false).await;
    let first = answer(&api, &game, 3, "vote").await.unwrap();
    assert_eq!(room.lock().await.wakes, 0);
    assert_eq!(answer(&api, &game, 3, "vote").await.unwrap(), first);
    let room = room.lock().await;
    assert_eq!(room.wakes, 1);
    assert_eq!(room.state["revision"], game.revision + 1);
}

/// A workflow can die after the last answer that woke it. Answers after the
/// deadline are refused, so an absent player would otherwise strand the room.
#[tokio::test]
async fn looking_at_an_overdue_room_wakes_the_match() {
    let (api, room, _) = open(false).await;
    look(&api, &seat(3)).await.unwrap();
    assert_eq!(room.lock().await.wakes, 0, "the decision is still open");

    let past = chrono::Utc::now().timestamp_millis() - 60_000;
    for player in room.lock().await.state["players"].as_array_mut().unwrap() {
        if !player["deadline"].is_null() {
            player["deadline"] = json!(past);
        }
    }
    assert!(look(&api, &seat(42)).await.is_err());
    assert_eq!(room.lock().await.wakes, 0, "a stranger must not wake it");
    look(&api, &seat(3)).await.unwrap();
    assert_eq!(room.lock().await.wakes, 1);

    room.lock().await.lambda_down = true;
    assert!(
        look(&api, &seat(3)).await.is_ok(),
        "a failed wake hid the table"
    );
}
