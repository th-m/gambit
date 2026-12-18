//! Ephemeral loopback transport for browser tests. Never built into either AWS function.
use axum::{
    Json, Router,
    extract::State,
    http::{HeaderMap, StatusCode},
    routing::post,
};
use gambit_rules::Game;
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};
use uuid::Uuid;

#[derive(Default)]
struct Rooms {
    games: HashMap<String, Game>,
    receipts: HashMap<(String, String), (Value, Value)>,
}
type Db = Arc<Mutex<Rooms>>;
type Error = (StatusCode, Json<Value>);
fn reject(s: impl ToString) -> Error {
    (
        StatusCode::BAD_REQUEST,
        Json(json!({"error":s.to_string()})),
    )
}

async fn command(
    State(db): State<Db>,
    headers: HeaderMap,
    Json(cmd): Json<Value>,
) -> Result<Json<Value>, Error> {
    let actor = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
        .ok_or_else(|| reject("Sign in first"))?;
    Uuid::parse_str(actor).map_err(|_| reject("Invalid test identity"))?;
    let mut db = db.lock().map_err(|_| reject("Game unavailable"))?;
    let kind = cmd["type"]
        .as_str()
        .ok_or_else(|| reject("Missing command"))?;
    let id = cmd["id"]
        .as_str()
        .ok_or_else(|| reject("Missing command id"))?;
    let key = (actor.to_owned(), id.to_owned());
    if let Some((prior, result)) = db.receipts.get(&key) {
        if prior != &cmd {
            return Err(reject("Conflicting retry"));
        }
        return Ok(Json(result.clone()));
    }
    let code = if kind == "create" {
        let code = (0..4)
            .map(|_| gambit_rules::room_code(Uuid::new_v4().as_fields().0))
            .find(|code| !db.games.contains_key(code))
            .ok_or_else(|| reject("Could not reserve a room code"))?;
        let seed = Uuid::new_v4().as_u128() as u64;
        let game = Game::create(&code, actor, cmd["name"].as_str().unwrap_or("Host"), seed)
            .map_err(reject)?;
        db.games.insert(code.clone(), game);
        code
    } else {
        cmd["code"]
            .as_str()
            .ok_or_else(|| reject("Missing code"))?
            .to_ascii_uppercase()
    };
    let game = db
        .games
        .get_mut(&code)
        .ok_or_else(|| reject("Game not found"))?;
    if kind != "create" && kind != "view" {
        if kind != "join" && !game.accepts_revision(actor, &cmd) {
            return Err((
                StatusCode::CONFLICT,
                Json(json!({"error":"Stale revision"})),
            ));
        }
        let mut candidate = game.clone();
        candidate.command(actor, &cmd).map_err(reject)?;
        *game = candidate;
    }
    let view = if kind == "leave" {
        json!({"code":code,"revision":game.revision,"phase":"lobby","host":0,"me":0,"size":0,"mode":"single","players":[],"leader":0,"round":0,"good":0,"evil":0,"rejections":0,"missionSize":0,"team":[],"actions":[],"log":[]})
    } else {
        game.view(actor).map_err(reject)?
    };
    if kind != "view" {
        db.receipts.insert(key, (cmd, view.clone()));
    }
    Ok(Json(view))
}

#[tokio::main]
async fn main() {
    let port = std::env::var("GAMBIT_LOCAL_PORT")
        .unwrap_or_else(|_| "4317".into())
        .parse::<u16>()
        .expect("Invalid loopback port");
    assert!((1024..65535).contains(&port));
    let cors = tower_http::cors::CorsLayer::new()
        .allow_origin([
            format!("http://127.0.0.1:{port}").parse().unwrap(),
            format!("http://localhost:{port}").parse().unwrap(),
        ])
        .allow_headers([
            axum::http::header::AUTHORIZATION,
            axum::http::header::CONTENT_TYPE,
        ])
        .allow_methods([axum::http::Method::POST]);
    let app = Router::new()
        .route("/command", post(command))
        .route("/health", axum::routing::get(|| async { "ok" }))
        .with_state(Db::default())
        .layer(cors);
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", port + 1))
        .await
        .unwrap();
    axum::serve(listener, app).await.unwrap();
}
