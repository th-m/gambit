//! Information boundary: the policy depends exclusively on the same JSON sent to players.
//! Use public context for stable tie breaks so retries and reconnects make the same decision.
use serde_json::{Value, json};

pub(super) fn decide(view: &Value) -> Value {
    let players = view["players"].as_array().expect("player view");
    let me = view["me"].as_u64().unwrap() as usize;
    let role = players[me]["role"].as_str().unwrap();
    let evil = players[me]["team"] == "evil";
    let round = view["round"].as_u64().unwrap() as usize;
    let leader = view["leader"].as_u64().unwrap() as usize;
    let seed = view["code"]
        .as_str()
        .unwrap()
        .bytes()
        .fold(me + 31 * round + 13 * leader, |n, b| {
            n.wrapping_mul(16777619) ^ b as usize
        });
    let mut seats: Vec<_> = (0..players.len())
        .filter(|&j| players[j]["alive"] == true)
        .collect();
    seats.sort_by_key(|j| (seed ^ j).wrapping_mul(2654435761) % 65537);
    let known_evil = |j: usize| players[j]["hint"] == "Evil";
    let other = || {
        seats
            .iter()
            .copied()
            .find(|&j| j != me && !known_evil(j))
            .or_else(|| seats.iter().copied().find(|&j| j != me))
            .expect("living target")
    };
    match view["actions"][0].as_str().unwrap() {
        "vote" if view["phase"] == "leader" => {
            let approve = me == leader
                || known_evil(leader) && evil
                || !known_evil(leader) && (view["rejections"] == 2 || !seed.is_multiple_of(5));
            json!({"type":"vote","vote":approve})
        }
        "vote" => json!({"type":"vote","vote":!evil || (round==1 && seed.is_multiple_of(3))}),
        "team" => {
            seats.sort_by_key(|&j| (j != me, known_evil(j) != evil));
            seats.truncate(view["missionSize"].as_u64().unwrap() as usize);
            json!({"type":"team","seats":seats})
        }
        "guess" => json!({"type":"guess","target":other()}),
        "ability" => match role {
            "Assassin" if view["mode"] == "double" || (round >= 2 && seed.is_multiple_of(3)) => {
                json!({"type":"ability","target":other()})
            }
            "Guardian" if round >= 2 => json!({"type":"ability","target":seats[0]}),
            "Tracker" => json!({"type":"ability","target":other()}),
            "Saboteur" if round == 4 || view["size"].as_u64().unwrap() < 7 => {
                json!({"type":"ability"})
            }
            "Fixer" if round == 1 && seed.is_multiple_of(4) => json!({"type":"ability"}),
            _ => json!({"type":"skip"}),
        },
        _ => unreachable!("unsupported bot action"),
    }
}
