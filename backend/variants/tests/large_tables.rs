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

fn setups() -> Vec<(&'static str, Value)> {
    let mut all: Vec<_> = MODES.iter().map(|&m| (m, preset(m))).collect();
    let mut millers = preset("hunt");
    millers["edition"] = json!("millers");
    millers["victory"][1]["kind"] = json!("goodGone");
    all.push(("millers", millers));
    all
}

#[test]
fn every_format_finishes_at_every_count() {
    let mut jobs = vec![];
    for (name, cfg) in setups() {
        for n in 11..=20 {
            // Some formats cannot seat everyone yet, and must say so.
            if let Err(e) = gambit_variants::validate(&cfg, n) {
                assert!(e.contains("seats up to"), "{name} {n}: {e}");
                continue;
            }
            for seed in 1..=10 {
                let cfg = cfg.clone();
                jobs.push(move || {
                    let r = gambit_variants::autoplay(&cfg, names(n), seed).unwrap();
                    assert_eq!(r["stalled"], false, "{name} {n} {seed}");
                    if seed == 1 {
                        let mut g = deal(&cfg, n, seed);
                        for _ in 0..60_000 {
                            if g["winner"].is_string() {
                                return String::new();
                            }
                            gambit_variants::advance_timeout(&mut g).unwrap();
                        }
                        panic!("{name} {n}: an absent table never finishes")
                    }
                    String::new()
                })
            }
        }
    }
    parallel(jobs);
}

#[test]
fn large_villages_start_with_the_planned_cast() {
    let count = |g: &Value, id: &str| {
        let all = g["players"].as_array().unwrap();
        all.iter().filter(|p| p["role"] == id).count()
    };
    let g = deal(&preset("hunt"), 19, 1);
    for (id, want) in [
        ("seer", 1),
        ("hunter", 1),
        ("guardian", 1),
        ("hedge-witch", 1),
        ("villager", 11),
        ("wolf", 3),
        ("minion", 1),
    ] {
        assert_eq!(count(&g, id), want, "{id}");
    }
    assert_eq!(count(&deal(&preset("hunt"), 20, 1), "wolf"), 4);
    assert_eq!(count(&deal(&preset("hunt"), 10, 1), "hunter"), 0);
}

#[test]
fn two_fails_are_announced_on_the_missions_that_need_them() {
    for (n, want) in [
        (10, [1, 1, 1, 2, 1]),
        (15, [1, 1, 2, 2, 1]),
        (20, [1, 1, 2, 2, 2]),
    ] {
        let mut g = deal(&preset("mission"), n, 2);
        for (k, fails) in want.iter().enumerate() {
            g["missions"] = json!(k);
            assert_eq!(view(&g, 0)["table"]["failsNeeded"], *fails, "{n} {k}");
        }
    }
}

/// Trading two strangers' secrets must not change what anyone else sees.
#[test]
fn privacy_holds_at_twenty() {
    for mode in ["mission", "election", "hunt"] {
        let mut tried = 0;
        for seed in 1..=6 {
            let g = deal(&preset(mode), 20, seed);
            let role = |i: usize| g["players"][i]["role"].as_str().unwrap();
            let plain = |i: &usize| role(*i) == "villager" && json!(*i) != g["captain"];
            let good: Vec<_> = (0..20).filter(plain).collect();
            let evil = (0..20).find(|&i| {
                g["players"][i]["evil"] == true && json!(i) != g["captain"] && role(i) != "usurper"
            });
            let (Some(b), a, viewer) = (evil, good[0], good[1]) else {
                continue;
            };
            let mut swapped = g.clone();
            swapped["players"][a] = g["players"][b].clone();
            swapped["players"][b] = g["players"][a].clone();
            for i in [a, b] {
                swapped["players"][i]["name"] = g["players"][i]["name"].clone();
            }
            swapped["prompts"][a] = g["prompts"][b].clone();
            swapped["prompts"][b] = g["prompts"][a].clone();
            assert_eq!(view(&g, viewer), view(&swapped, viewer), "{mode} {seed}");
            tried += 1;
        }
        assert!(tried > 0);
    }
}
