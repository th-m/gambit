use gambit_variants::{act, catalog, defaults, recommend, start, view};
use serde_json::{Value, json};

fn setup(mode: &str, cast: &[(usize, &str)]) -> Value {
    let presets: Value =
        serde_json::from_str(include_str!("../../../preview/variant-defaults.json")).unwrap();
    let mut cfg = presets[mode].clone();
    cfg["roles"] = json!(defaults(&cfg, 8).unwrap());
    for &(seat, id) in cast {
        cfg["roles"][seat] = json!(id);
    }
    cfg
}
fn deal(cfg: &Value, seed: u32) -> Value {
    start(cfg, (0..8).map(|i| format!("Seat{i}")).collect(), seed).unwrap()
}
fn holder(game: &Value, role: &str) -> usize {
    game["players"]
        .as_array()
        .unwrap()
        .iter()
        .position(|p| p["role"] == role)
        .unwrap()
}
fn resolved(cfg: &Value, role: &str) -> Value {
    catalog(cfg, 8)
        .unwrap()
        .as_array()
        .unwrap()
        .iter()
        .find(|p| p["id"] == role)
        .unwrap()
        .clone()
}
fn next(g: &Value) -> usize {
    g["prompts"]
        .as_array()
        .unwrap()
        .iter()
        .position(|p| p["answer"].is_null() && !p["options"].as_array().unwrap().is_empty())
        .unwrap()
}
fn advance(g: &mut Value) {
    let i = next(g);
    let choice = recommend(g, i);
    act(g, i, choice).unwrap()
}
#[test]
fn oracle_and_oathkeeper_receive_distinct_unmarked_private_clues() {
    let cfg = setup(
        "mission",
        &[(1, "oracle"), (2, "oathkeeper"), (7, "phantom")],
    );
    for seed in 1..=16 {
        let g = deal(&cfg, seed);
        let oracle = holder(&g, "oracle");
        let oath = holder(&g, "oathkeeper");
        for i in 0..8 {
            let v = view(&g, i);
            let notes = v["log"].as_array().unwrap();
            let clue = |prefix: &str| {
                notes
                    .iter()
                    .filter_map(Value::as_str)
                    .filter_map(|s| s.strip_prefix("Private · "))
                    .find(|s| s.starts_with(prefix))
            };
            let candidates = clue("Candidates for Seer");
            let mixed = clue("One Good and one Evil");
            assert_eq!(candidates.is_some(), i == oracle);
            assert_eq!(mixed.is_some(), i == oath);
            assert!(!v["publicLog"].to_string().contains("Candidates"));
            assert!(
                v["players"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .all(|p| p.get("role").is_none() && p.get("side").is_none())
            );
            if let Some(s) = candidates {
                for j in 0..8 {
                    assert_eq!(
                        s.contains(&format!("Seat{j}")),
                        j == holder(&g, "seer") || j == holder(&g, "phantom")
                    );
                }
                assert!(!s.contains("Phantom"));
            }
            if let Some(s) = mixed {
                let pair: Vec<_> = (0..8).filter(|j| s.contains(&format!("Seat{j}"))).collect();
                assert_eq!(pair.len(), 2);
                assert!(!pair.contains(&i));
                assert_ne!(g["players"][pair[0]]["evil"], g["players"][pair[1]]["evil"]);
            }
        }
    }
}
#[test]
fn sleeper_hidden_from_allies_but_visible_to_seer() {
    let g = deal(&setup("mission", &[(7, "sleeper")]), 64);
    let name = format!("Seat{}", holder(&g, "sleeper"));
    for role in ["seer", "assassin", "insider"] {
        let v = view(&g, holder(&g, role));
        let known = v["log"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(Value::as_str)
            .find(|s| s.starts_with("Private · Known Evil"))
            .unwrap();
        assert_eq!(known.contains(&name), role == "seer");
    }
}
#[test]
fn changing_lethality_in_one_format_changes_the_trigger_and_personal_goal() {
    let mut cfg = setup("election", &[(1, "bellkeeper"), (2, "last-witness")]);
    assert_eq!(resolved(&cfg, "bellkeeper")["phase"], "orders");
    assert!(
        resolved(&cfg, "last-witness")["objective"]
            .as_str()
            .unwrap()
            .contains("last order")
    );
    cfg["roles"][7] = json!("assassin");
    assert_eq!(resolved(&cfg, "bellkeeper")["phase"], "death");
    let witness = resolved(&cfg, "last-witness");
    assert!(
        witness["objective"]
            .as_str()
            .unwrap()
            .contains("last living")
    );
    let g = deal(&cfg, 14);
    assert_eq!(view(&g, holder(&g, "last-witness"))["character"], witness);
}
#[test]
fn nonlethal_orders_ring_once_and_resolve_the_last_official_goal() {
    let cfg = setup("election", &[(1, "bellkeeper"), (2, "last-witness")]);
    let mut seen = [false; 2];
    let mut bell = false;
    for seed in 1..=64 {
        let mut g = deal(&cfg, seed);
        let witness = holder(&g, "last-witness");
        for _ in 0..500 {
            if !g["winner"].is_null() {
                break;
            }
            advance(&mut g);
        }
        assert!(!g["winner"].is_null());
        let v = view(&g, witness);
        let count = v["publicLog"]
            .to_string()
            .matches("A low bell sounds.")
            .count();
        assert_eq!(count, usize::from(g["enacted"][1].as_u64().unwrap() > 0));
        bell |= count > 0;
        assert!(
            v["players"]
                .as_array()
                .unwrap()
                .iter()
                .all(|p| p["alive"] == true)
        );
        let qualifies = g["enacted"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(Value::as_u64)
            .sum::<u64>()
            >= 2
            && g["ledger"]["former_group"]
                .as_array()
                .unwrap()
                .contains(&json!(witness));
        assert_eq!(v["personalWin"], qualifies);
        seen[usize::from(qualifies)] = true;
        if bell && seen == [true, true] {
            return;
        }
    }
    panic!("Did not exercise both witness outcomes and at least one Quiet order");
}
#[test]
fn charmer_marks_only_chosen_players_and_keeps_their_factions() {
    for evil in [false, true] {
        let mut cfg = setup("election", &[(if evil { 7 } else { 1 }, "charmer")]);
        if evil {
            cfg["sides"] = json!({"charmer":"evil"})
        }
        let mut g = deal(&cfg, 23);
        let actor = holder(&g, "charmer");
        assert_eq!(g["players"][actor]["evil"], evil);
        for _ in 0..80 {
            if g["step"] == "talents" {
                break;
            }
            advance(&mut g);
        }
        let options = g["prompts"][actor]["options"].as_array().unwrap();
        let idx = options.iter().position(|o| o["action"] == "pair").unwrap();
        let pair = [options[idx]["target"].clone(), options[idx]["card"].clone()];
        let before = g["players"].clone();
        act(&mut g, actor, idx).unwrap();
        for i in 0..8 {
            let v = view(&g, i);
            assert_eq!(g["players"][i]["evil"], before[i]["evil"]);
            assert_eq!(
                v["log"].to_string().contains("You have been charmed"),
                pair.contains(&json!(i))
            );
            assert!(!v["publicLog"].to_string().contains("charmed"));
        }
    }
}

#[test]
fn automatic_chancellor_does_not_block_every_election() {
    for evil in [false, true] {
        let mut cfg = setup("election", &[(if evil { 7 } else { 1 }, "chancellor")]);
        if evil {
            cfg["sides"] = json!({"chancellor":"evil"})
        }
        let mut outcomes = [false; 2];
        let mut decided = false;
        for seed in 1..=24 {
            let g = deal(&cfg, seed);
            let i = holder(&g, "chancellor");
            let choice = recommend(&g, i);
            let action = &g["prompts"][i]["options"][choice]["action"];
            assert!(action == "veto" || action == "skip");
            if g["captain"] == i {
                assert_eq!(action, "skip");
            }
            outcomes[usize::from(action == "veto")] = true;
            let result =
                gambit_variants::autoplay(&cfg, (0..8).map(|j| format!("Seat{j}")).collect(), seed)
                    .unwrap();
            decided |= result["winner"] != "draw";
        }
        assert!(decided && outcomes == [true, true]);
    }
}
#[test]
fn automatic_deputies_oppose_execution_of_the_public_marshal() {
    let mut cfg = setup("marshal", &[(7, "judge")]);
    cfg["sides"] = json!({"judge":"evil"});
    for seed in 1..=12 {
        let mut g = deal(&cfg, seed);
        let marshal = holder(&g, "marshal");
        for _ in 0..150 {
            if !g["winner"].is_null() {
                break;
            }
            if g["step"] == "extraVote" && g["suspect"] == marshal {
                let mut tested = 0;
                for i in 0..8 {
                    if g["players"][i]["role"] == "deputy" && g["players"][i]["dead"] == false {
                        let choice = recommend(&g, i);
                        assert_eq!(g["prompts"][i]["options"][choice]["action"], "no");
                        tested += 1;
                    }
                }
                if tested > 0 {
                    return;
                }
            }
            advance(&mut g);
        }
    }
    panic!("No vote to execute the Marshal");
}
