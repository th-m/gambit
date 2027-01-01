//! Loopback-only adapter. Match rules and deadline timestamps are shared with AWS.
use axum::{
    Json, Router,
    extract::State,
    http::{HeaderMap, StatusCode},
    routing::post,
};
use gambit_rules::Game;
use serde_json::{Value, json};
use std::{
    collections::{HashMap, HashSet},
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use uuid::Uuid;

const IDLE_MS: u64 = 2 * 60 * 60 * 1000;
struct Room {
    seen: HashMap<String, u64>,
    game: Game,
    last_change: u64,
}
#[derive(Default)]
struct Rooms {
    games: HashMap<String, Room>,
    // A receipt deduplicates a mutation, never authorizes a cached result.
    receipts: HashMap<(String, String), (Value, String)>,
    rejoin: HashMap<String, String>,
    expired: HashSet<String>,
}
type Db = Arc<Mutex<Rooms>>;
type Error = (StatusCode, Json<Value>);
fn reject(s: impl ToString) -> Error {
    (
        StatusCode::BAD_REQUEST,
        Json(json!({"error":s.to_string()})),
    )
}
fn missing() -> Error {
    (
        StatusCode::NOT_FOUND,
        Json(json!({"error":"Game not found"})),
    )
}
fn clock() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

impl Rooms {
    fn tick(&mut self, now: u64) {
        self.games.retain(|_, room| {
            if room.game.is_lobby() && now.saturating_sub(room.last_change) >= IDLE_MS {
                self.expired.extend(room.game.actors());
                return false;
            }
            if room.game.deadline_ms().is_some_and(|at| at <= now) && !room.game.finished() {
                let mut next = room.game.clone();
                if next.advance_at(now).is_ok() {
                    room.game = next
                }
            }
            true
        });
        self.rejoin.retain(|actor, code| {
            self.games
                .get(code)
                .is_some_and(|r| !r.game.finished() && r.game.can_reclaim(actor))
        });
    }

    fn active(&self, actor: &str) -> Option<String> {
        self.games
            .iter()
            .find(|(_, r)| !r.game.finished() && r.game.actors().iter().any(|id| id == actor))
            .map(|(k, _)| k.clone())
    }

    fn response(&self, actor: &str, code: &str, kind: &str) -> Result<Json<Value>, Error> {
        let game = &self.games.get(code).ok_or_else(missing)?.game;
        if matches!(kind, "requestReturn" | "returnStatus") {
            return Ok(Json(game.return_status(actor, clock())));
        }
        if kind == "leave" {
            return Ok(Json(
                json!({"code":code,"revision":game.revision,"phase":"lobby","host":0,"me":0,"size":0,"mode":"single","players":[],"leader":0,"round":0,"good":0,"evil":0,"rejections":0,"missionSize":0,"team":[],"actions":[],"log":[]}),
            ));
        }
        game.view(actor).map(Json).map_err(|_| missing())
    }

    fn handle(&mut self, actor: &str, mut cmd: Value, now: u64) -> Result<Json<Value>, Error> {
        self.tick(now);
        if let Some(code) = cmd["code"].as_str() {
            cmd["code"] = json!(code.to_ascii_uppercase());
        }
        let kind = cmd["type"]
            .as_str()
            .ok_or_else(|| reject("Missing command"))?;
        let id = cmd["id"]
            .as_str()
            .filter(|s| !s.is_empty() && s.len() <= 128)
            .ok_or_else(|| reject("Missing command id"))?;
        if kind == "active" {
            return Ok(Json(
                json!({"code":self.active(actor),"rejoin":self.rejoin.get(actor),"expired":self.expired.remove(actor)}),
            ));
        }
        if kind == "inspectCatalog" {
            let code = cmd["code"].as_str().ok_or_else(missing)?;
            let room = self.games.get(code).ok_or_else(missing)?;
            return room
                .game
                .inspect_catalog(actor, &cmd)
                .map(Json)
                .map_err(reject);
        }
        let key = (actor.to_owned(), id.to_owned());
        if let Some((prior, code)) = self.receipts.get(&key) {
            if prior != &gambit_rules::receipt(&cmd) {
                return Err(reject("Conflicting retry"));
            }
            return self.response(actor, code, kind);
        }
        let entering = matches!(kind, "create" | "join" | "rejoin");
        if (entering || kind == "requestReturn") && self.active(actor).is_some() {
            return Err(reject("Leave your current room first."));
        }
        let eligible = cmd["guest"] != true;
        let code = if kind == "create" {
            if !eligible {
                return Err(reject("Sign in to host a game."));
            }
            let code = (0..4)
                .map(|_| gambit_rules::room_code(Uuid::new_v4().as_fields().0))
                .find(|c| !self.games.contains_key(c))
                .ok_or_else(|| reject("Could not reserve a room code"))?;
            let mut game = Game::create_lobby(&code, actor, Uuid::new_v4().as_u128() as u64)
                .map_err(reject)?;
            if cmd["tableVersion"] == 2 && std::env::var_os("GAMBIT_LEGACY_ROOMS").is_none() {
                game.enable_table()
            }
            self.games.insert(
                code.clone(),
                Room {
                    seen: HashMap::new(),
                    game,
                    last_change: now,
                },
            );
            code
        } else {
            let code = cmd["code"]
                .as_str()
                .ok_or_else(|| reject("Missing code"))?
                .to_ascii_uppercase();
            if let Some(room) = self.games.get_mut(&code) {
                if room.game.has_table()
                    && matches!(kind, "view" | "join" | "rejoin")
                    && cmd["tableVersion"] != 2
                {
                    return Err(reject("Reload Gambit to join this table."));
                }
                if room.game.has_table() && room.game.actors().iter().any(|a| a == actor) {
                    room.seen.insert(actor.to_owned(), now);
                    if room.game.needs_presence(now) {
                        let online = room
                            .seen
                            .iter()
                            .filter(|(_, at)| now.saturating_sub(**at) < 6000)
                            .map(|(a, _)| a.clone())
                            .collect::<Vec<_>>();
                        room.game.observe_presence(&online, now).map_err(reject)?;
                    }
                }
            }
            if matches!(kind, "view" | "returnStatus") {
                return self.response(actor, &code, kind);
            }
            if kind == "rejoin" && self.rejoin.get(actor) != Some(&code) {
                return Err(missing());
            }
            let room = self.games.get_mut(&code).ok_or_else(missing)?;
            if !entering && kind != "requestReturn" && !room.game.accepts_revision(actor, &cmd) {
                return Err((
                    StatusCode::CONFLICT,
                    Json(json!({"error":"Stale revision"})),
                ));
            }
            let mut next = room.game.clone();
            next.submit_at(actor, &cmd, eligible, now).map_err(reject)?;
            next.advance_at(now).map_err(reject)?;
            if kind == "leave" && next.can_reclaim(actor) && !next.finished() {
                self.rejoin.insert(actor.to_string(), code.clone());
            }
            if room.game.revision != next.revision {
                room.last_change = now
            }
            room.game = next;
            code
        };
        if entering {
            self.expired.remove(actor);
            self.rejoin.remove(actor);
        }
        let result = self.response(actor, &code, kind);
        self.receipts
            .insert(key, (gambit_rules::receipt(&cmd), code));
        result
    }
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
    let actor = Uuid::parse_str(actor)
        .map_err(|_| reject("Invalid test identity"))?
        .to_string();
    db.lock()
        .map_err(|_| reject("Game unavailable"))?
        .handle(&actor, cmd, clock())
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
    let db = Db::default();
    let timer = db.clone();
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_millis(200));
        loop {
            interval.tick().await;
            if let Ok(mut rooms) = timer.lock() {
                rooms.tick(clock())
            }
        }
    });
    let app = Router::new()
        .route("/command", post(command))
        .route("/health", axum::routing::get(|| async { "ok" }))
        .with_state(db)
        .layer(cors);
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", port + 1))
        .await
        .unwrap();
    axum::serve(listener, app).await.unwrap();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn canonical_identity_and_invitation_match_hosted_behavior() {
        let db = Db::default();
        let id = Uuid::new_v4();
        let bearer = |token: String| {
            let mut headers = HeaderMap::new();
            headers.insert("authorization", format!("Bearer {token}").parse().unwrap());
            headers
        };
        let cmd = Json(json!({"type":"create","id":"1"}));
        let room = command(State(db.clone()), bearer(id.to_string()), cmd)
            .await
            .unwrap()
            .0;
        let duplicate = Json(json!({"type":"create","id":"2"}));
        assert!(
            command(
                State(db.clone()),
                bearer(id.simple().to_string()),
                duplicate
            )
            .await
            .is_err()
        );
        let join = Json(
            json!({"type":"join","id":"3","code":room["code"].as_str().unwrap().to_lowercase()}),
        );
        let guest = command(State(db), bearer(Uuid::new_v4().to_string()), join)
            .await
            .unwrap()
            .0;
        assert_eq!(guest["code"], room["code"]);
    }

    #[test]
    fn expiry_and_retry_do_not_restore_unauthorized_views() {
        let mut db = Rooms::default();
        let create = json!({"type":"create","id":"c"});
        let room = db.handle("alice", create.clone(), 0).unwrap().0;
        let join = json!({"type":"join","id":"j","code":room["code"]});
        let guest = db.handle("bob", join.clone(), 1).unwrap().0;
        assert!(db.handle("bob", create.clone(), 2).is_err());
        let leave =
            json!({"id":"l","type":"leave","revision":guest["revision"],"code":room["code"]});
        let _ = db.handle("bob", leave, 3).unwrap();
        assert!(db.handle("bob", join, 4).is_err());
        let _ = db.handle("alice", create.clone(), IDLE_MS + 2).unwrap();
        assert!(db.handle("alice", create, IDLE_MS + 3).is_err());
        assert!(db.active("alice").is_none());
    }
}
