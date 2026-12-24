//! Tables of eleven to twenty.
use gambit_variants::view;
use serde_json::{Value, json};
mod common;
use common::*;

/// Deal a cast that includes this character, or say why it cannot be dealt.
fn with(mode: &str, n: usize, id: &str) -> Option<Value> {
    let mut cfg = preset(mode);
    let mut cast = gambit_variants::defaults(&cfg, n).ok()?;
    if !cast.iter().any(|r| r == id) {
        let at = cast.iter().rposition(|r| r == "villager")?;
        cast[at] = id.into();
    }
    cfg["roles"] = json!(cast);
    gambit_variants::start(&cfg, names(n), 7).ok()
}
fn asked(mut g: Value, id: &str, n: usize) -> Option<Value> {
    let i = holder(&g, id);
    for _ in 0..4000 {
        if !g["winner"].is_null() {
            return None;
        }
        let options = g["prompts"][i]["options"].as_array().unwrap();
        let group = |o: &Value| ["triple", "pair", "bond"].iter().any(|a| o["action"] == *a);
        if g["prompts"][i]["answer"].is_null() && options.iter().any(group) {
            gambit_variants::enable_table(&mut g).unwrap();
            return Some(view(&g, i));
        }
        let k = *pending(&g).first()?;
        let c = gambit_variants::recommend(&g, k);
        gambit_variants::act(&mut g, k, c).unwrap();
    }
    panic!("{id} at {n} never ends")
}

#[test]
fn group_powers_name_exactly_the_players_they_pick() {
    for (id, mode, want) in [
        ("sleuth", "mission", 3),
        ("crosswind", "hunt", 2),
        ("glassblower", "mission", 2),
        ("cupid", "hunt", 2),
    ] {
        for n in [11, 20] {
            let v = asked(with(mode, n, id).unwrap(), id, n)
                .unwrap_or_else(|| panic!("{id} at {n} is never asked"));
            let mut seen = 0;
            for c in v["choices"].as_array().unwrap() {
                let Some(group) = c["group"].as_array() else {
                    continue;
                };
                seen += 1;
                let who: Vec<_> = group
                    .iter()
                    .map(|i| names(n)[i.as_u64().unwrap() as usize].clone())
                    .collect();
                assert_eq!(who.len(), want);
                let label = c["label"].as_str().unwrap().replace(" and ", ", ");
                assert_eq!(label, who.join(", "), "{id} at {n}");
            }
            assert!(seen >= 45, "{id} at {n} offered {seen}");
        }
        let small = asked(with(mode, 10, id).unwrap(), id, 10).unwrap();
        let listed = small["choices"].as_array().unwrap();
        assert!(listed.iter().all(|c| c["group"].is_null()));
    }
}
