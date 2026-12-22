//! Every reference table must reach a result through legal choices, whoever
//! makes them, and must never tell a seat something it may not know.
use gambit_variants::{
    act, advance_timeout, autoplay, catalog, defaults, recommend, start, validate, view,
};
use serde_json::{Value, json};

mod common;
use common::*;

/// Independent of the engine's own stream, so bots and dealing never align.
struct Dice(u64);
impl Dice {
    fn pick(&mut self, n: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 % n as u64) as usize
    }
}
fn random_game(cfg: &Value, n: usize, seed: u32) -> (Value, usize) {
    let mut g = start(cfg, names(n), seed).unwrap();
    let mut dice = Dice(u64::from(seed) * 7919 + 11);
    let mut moves = 0;
    while g["winner"].is_null() {
        let seats = pending(&g);
        let i = seats[dice.pick(seats.len())];
        let options = view(&g, i)["options"].as_array().unwrap().len();
        act(&mut g, i, dice.pick(options)).unwrap();
        moves += 1;
        assert!(
            moves < 60_000,
            "{} {n} {seed}: no end in sight",
            cfg["mode"]
        );
    }
    (g, moves)
}

#[test]
fn random_legal_play_always_reaches_a_reference_result() {
    let mut jobs = vec![];
    for mode in MODES {
        for n in 5..=10 {
            for seed in 1..=12 {
                jobs.push(move || {
                    let (g, _) = random_game(&preset(mode), n, seed);
                    assert_ne!(g["stalled"], true, "{mode} {n} {seed}: {}", g["reason"]);
                    assert!(!g["winners"].as_array().unwrap().is_empty());
                    String::new()
                });
            }
        }
    }
    parallel(jobs);
}

#[test]
fn bots_and_expired_timers_also_finish() {
    let mut jobs = vec![];
    for mode in MODES {
        for n in 5..=10 {
            for seed in 1..=12 {
                jobs.push(move || {
                    let r = autoplay(&preset(mode), names(n), seed).unwrap();
                    assert_eq!(r["stalled"], false, "{mode} {n} {seed} {r}");
                    if seed <= 3 {
                        let mut g = start(&preset(mode), names(n), seed).unwrap();
                        for _ in 0..60_000 {
                            if g["winner"].is_string() {
                                break;
                            }
                            advance_timeout(&mut g).unwrap();
                        }
                        assert!(
                            g["winner"].is_string(),
                            "{mode} {n} {seed}: timers never end"
                        );
                    }
                    String::new()
                });
            }
        }
    }
    parallel(jobs);
}

#[test]
fn all_characters_play_in_all_formats() {
    let mut jobs = vec![];
    for mode in MODES {
        for id in offered(&preset(mode)) {
            jobs.push(move || {
                let id = &id;
                let mut cfg = preset(mode);
                if id == "changeling" {
                    cfg["edition"] = json!("millers");
                    cfg["victory"] = json!([{"kind":"packGone","threshold":1,"timing":"now"},{"kind":"goodGone","threshold":1,"timing":"now"}]);
                }
                let mut roles = defaults(&cfg, 8).unwrap();
                if !roles.contains(id) {
                    let spare = if mode == "hunt" || side(&cfg, id) != "evil" {
                        3
                    } else {
                        7
                    };
                    roles[spare] = id.clone();
                }
                cfg["roles"] = json!(roles);
                if id == "medic" {
                    cfg["wounds"] = json!(true);
                }
                validate(&cfg, 8).unwrap_or_else(|e| panic!("{mode} {id}: {e}"));
                for seed in 1..=3 {
                    let r = autoplay(&cfg, names(8), seed)
                        .unwrap_or_else(|e| panic!("{mode} {id}: {e}"));
                    assert_eq!(r["stalled"], false, "{mode} {id} {seed} {r}");
                }
                String::new()
            });
        }
    }
    parallel(jobs);
}
/// A flexible character may be put on either side. The table must finish both
/// ways, and BANG! and Salem must ignore the setting, since they deal sides.
#[test]
fn flexible_characters_play_on_their_other_side() {
    let mut jobs = vec![];
    for mode in MODES {
        for id in offered(&preset(mode)) {
            jobs.push(move || {
                let id = &id;
                let mut cfg = preset(mode);
                let flexible = catalog(&cfg, 8)
                    .unwrap()
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|r| r["id"] == *id && r["alignment"] == "either");
                if !flexible {
                    return String::new();
                }
                let other = if side(&cfg, id) == "evil" {
                    "good"
                } else {
                    "evil"
                };
                let mut roles = defaults(&cfg, 8).unwrap();
                if !roles.contains(id) {
                    roles[if other == "evil" && mode != "hunt" {
                        7
                    } else {
                        3
                    }] = id.clone();
                }
                cfg["roles"] = json!(roles);
                cfg["sides"] = json!({id.as_str(): other});
                if let Err(why) = validate(&cfg, 8) {
                    return format!("{mode} {id}: {why}");
                }
                for seed in 1..=3 {
                    let g = start(&cfg, names(8), seed).unwrap();
                    let seat = holder(&g, id);
                    if !matches!(mode, "marshal" | "hearing") {
                        assert_eq!(view(&g, seat)["side"], other, "{mode} {id}");
                    }
                    let r = autoplay(&cfg, names(8), seed)
                        .unwrap_or_else(|e| panic!("{mode} {id}: {e}"));
                    assert_eq!(r["stalled"], false, "{mode} {id} {seed} {r}");
                }
                "ok".into()
            });
        }
    }
    let results = parallel(jobs);
    let refused: Vec<_> = results
        .iter()
        .filter(|r| !r.is_empty() && *r != "ok")
        .collect();
    assert!(refused.is_empty(), "{refused:#?}");
    assert!(results.iter().filter(|r| *r == "ok").count() >= 170);
}
fn side(cfg: &Value, id: &str) -> String {
    catalog(cfg, 8)
        .unwrap()
        .as_array()
        .unwrap()
        .iter()
        .find(|r| r["id"] == *id)
        .unwrap()["side"]
        .as_str()
        .unwrap()
        .to_owned()
}

#[test]
fn recommendations_are_always_legal() {
    for mode in MODES {
        let mut g = start(&preset(mode), names(8), 77).unwrap();
        for _ in 0..300 {
            let Some(&i) = pending(&g).first() else { break };
            let c = recommend(&g, i);
            act(&mut g, i, c).unwrap();
        }
    }
}

#[test]
fn optional_editions_and_modules_also_finish() {
    let mut setups = vec![];
    for (mode, edition, options) in [
        ("mission", "", json!(["lady", "extraFail"])),
        ("mission", "", json!(["anyOrder", "lady"])),
        ("hunt", "ultimate", json!(["sheriff"])),
        (
            "hunt",
            "ultimate",
            json!(["sheriff", "recruit", "together"]),
        ),
        ("hunt", "ultimate", json!(["recruit"])),
        ("hunt", "millers", json!([])),
        ("hunt", "millers", json!(["sheriff"])),
    ] {
        let mut c = preset(mode);
        c["options"] = options;
        if mode == "hunt" {
            c["edition"] = json!(edition);
        }
        if edition == "millers" {
            c["victory"] = json!([
                {"kind":"packGone","threshold":1,"timing":"now"},
                {"kind":"goodGone","threshold":1,"timing":"now"}
            ]);
        }
        setups.push(c);
    }
    let mut night = setups.last().unwrap().clone();
    night["roles"] = json!([
        "seer",
        "hedge-witch",
        "cupid",
        "changeling",
        "villager",
        "hunter",
        "wolf",
        "wolf"
    ]);
    setups.push(night);
    let mut jobs = vec![];
    for c in &setups {
        let fixed = c["roles"].as_array().unwrap().len();
        for n in (5..=10).filter(|&n| fixed == 0 || n == fixed) {
            for seed in 1..=15 {
                jobs.push(move || {
                    let (g, _) = random_game(c, n, seed);
                    assert_ne!(g["stalled"], true, "{} {n} {seed}", c["edition"]);
                    let r = autoplay(c, names(n), seed).unwrap();
                    assert_eq!(r["stalled"], false, "{} {n} {seed}", c["edition"]);
                    String::new()
                });
            }
        }
    }
    parallel(jobs);
}
/// A simulated game must be the same game a table would see seat by seat, even
/// where the first player to speak settles a step.
#[test]
fn simulated_games_match_the_same_deal_played_seat_by_seat() {
    let mut jobs = vec![];
    for mode in MODES {
        for seed in 1..=12 {
            jobs.push(move || {
                let cfg = preset(mode);
                let quick = autoplay(&cfg, names(8), seed).unwrap();
                let mut g = deal(&cfg, 8, seed);
                bots_until(&mut g, |g| g["winner"].is_string());
                for k in ["winner", "reason", "round", "winners"] {
                    assert_eq!(quick[k], g[k], "{mode} {seed} {k}");
                }
                String::new()
            });
        }
    }
    parallel(jobs);
}
