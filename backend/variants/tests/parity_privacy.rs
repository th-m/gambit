//! A secret step must look the same from outside whatever happens in it. An
//! outsider can count waves and submissions, so both must follow public facts.
use gambit_variants::{act, defaults, recommend, validate, view};
use serde_json::{Value, json};
mod common;
use common::*;

/// One seat's view after every submission, up to the next public event.
fn watch(g: &mut Value, seat: usize, pick: impl Fn(&Value, usize) -> usize) -> Vec<Value> {
    let before = g["log"].clone();
    let mut seen = vec![view(g, seat)];
    for _ in 0..40 {
        for i in pending(g) {
            let choice = pick(g, i);
            act(g, i, choice).unwrap();
            if g["log"] != before {
                return seen;
            }
            seen.push(view(g, seat));
        }
    }
    panic!("the night never ended")
}
/// The group names `targets` in turn. Everyone else takes their first option.
fn vote_for(group: &[usize], targets: [usize; 2]) -> impl Fn(&Value, usize) -> usize {
    move |g, i| {
        let Some(k) = group.iter().position(|&w| w == i) else {
            return 0;
        };
        let label = names(10)[targets[k % 2]].clone();
        let options = view(g, i)["options"].clone();
        let options = options.as_array().unwrap();
        options
            .iter()
            .position(|o| o.as_str().unwrap().contains(&label))
            .unwrap_or(0)
    }
}
fn evil(g: &Value) -> Vec<usize> {
    (0..g["players"].as_array().unwrap().len())
        .filter(|&i| g["players"][i]["evil"] == true && g["players"][i]["dead"] == false)
        .collect()
}
fn living(g: &Value) -> Vec<usize> {
    (0..g["players"].as_array().unwrap().len())
        .filter(|&i| g["players"][i]["dead"] == false)
        .collect()
}
fn compare_votes(g: &Value, group: &[usize]) {
    let others: Vec<_> = living(g)
        .into_iter()
        .filter(|i| !group.contains(i))
        .collect();
    assert!(group.len() > 1 && others.len() > 2);
    let run = |targets, seat| watch(&mut g.clone(), seat, vote_for(group, targets));
    for &seat in &others {
        let agreed = run([others[0], others[0]], seat);
        let split = run([others[0], others[1]], seat);
        assert_eq!(agreed, split, "seat {seat} can tell the group disagreed");
    }
}

#[test]
fn nobody_can_tell_whether_the_wolves_agreed() {
    let mut c = preset("hunt");
    c["edition"] = json!("millers");
    c["roles"] = json!([
        "seer", "guardian", "hunter", "villager", "villager", "minion", "wolf", "wolf"
    ]);
    c["victory"] = json!([
        {"kind":"packGone","threshold":1,"timing":"now"},
        {"kind":"goodGone","threshold":1,"timing":"now"}
    ]);
    let mut g = deal(&c, 8, 7);
    bots_until(&mut g, |g| g["step"] == "packVote");
    let pack: Vec<_> = (0..8)
        .filter(|&i| g["players"][i]["role"] == "wolf")
        .collect();
    compare_votes(&g, &pack);
}

#[test]
fn nobody_can_tell_whether_the_witches_agreed() {
    for n in [6, 8, 10] {
        let mut g = deal(&preset("hearing"), n, 3);
        assert_eq!(g["step"], "tryalDawn");
        compare_votes(&g, &evil(&g));
        bots_until(&mut g, |g| g["step"] == "tryalCoven");
        if evil(&g).len() > 1 {
            compare_votes(&g, &evil(&g));
        }
    }
}

/// Steps where the table can already see who is deciding.
const OPEN: [&str; 32] = [
    "duelCover",
    "candidate",
    "backing",
    "install",
    "floor",
    "seconding",
    "questPick",
    "duelGuard",
    "crewPick",
    "ballot",
    "finalGuess",
    "lantern",
    "ticket",
    "discardOrder",
    "enactOrder",
    "executive",
    "vetoReply",
    "successor",
    "lastShot",
    "duelDraw",
    "duelPlay",
    "duelDiscard",
    "duelMend",
    "duelDodge",
    "duelReturn",
    "duelStore",
    "duelRescue",
    "tryalMenu",
    "tryalSalvage",
    "tryalForesee",
    "tryalGive",
    "tryalExpose",
];
const OPEN_TOO: [&str; 2] = ["tryalCatPick", "tryalEstate"];

fn lineup(mode: &str, id: &str) -> Option<Value> {
    let mut cfg = preset(mode);
    if id == "changeling" {
        // It needs the edition with spare cards and a second Wolf.
        cfg["edition"] = json!("millers");
        cfg["victory"] = json!([{"kind":"packGone","threshold":1,"timing":"now"},{"kind":"goodGone","threshold":1,"timing":"now"}]);
    }
    let mut roles = defaults(&cfg, 8).unwrap();
    if !roles.iter().any(|r| r == id) {
        let good = catalog_side(&cfg, id) != "evil";
        roles[if mode == "hunt" || good { 3 } else { 7 }] = id.into();
    }
    cfg["roles"] = json!(roles);
    if id == "medic" {
        cfg["wounds"] = json!(true)
    }
    validate(&cfg, 8).ok().map(|_| cfg)
}
fn catalog_side(cfg: &Value, id: &str) -> String {
    gambit_variants::catalog(cfg, 8)
        .unwrap()
        .as_array()
        .unwrap()
        .iter()
        .find(|r| r["id"] == id)
        .and_then(|r| r["side"].as_str())
        .unwrap_or("good")
        .to_owned()
}

#[test]
fn a_secret_step_asks_every_living_player() {
    let mut jobs = vec![];
    for mode in MODES {
        for id in offered(&preset(mode)) {
            jobs.push(move || {
                let Some(cfg) = lineup(mode, &id) else {
                    return format!("skipped {mode} {id}");
                };
                let mut bad = vec![];
                for seed in 1..=2 {
                    let mut g = deal(&cfg, 8, seed);
                    let mut wave = Value::Null;
                    for _ in 0..4000 {
                        if g["winner"].is_string() {
                            break;
                        }
                        let asked = pending(&g);
                        if g["wave"] != wave {
                            wave = g["wave"].clone();
                            let step = g["step"].as_str().unwrap();
                            if asked != living(&g)
                                && !OPEN.contains(&step)
                                && !OPEN_TOO.contains(&step)
                            {
                                bad.push(format!("{mode} {id} {step}"));
                            }
                        }
                        let i = asked[0];
                        let c = recommend(&g, i);
                        act(&mut g, i, c).unwrap();
                    }
                }
                bad.sort();
                bad.dedup();
                bad.join("; ")
            })
        }
    }
    let found = parallel(jobs);
    let skipped = found.iter().filter(|s| s.starts_with("skipped")).count();
    let bad: Vec<_> = found
        .into_iter()
        .filter(|s| !s.is_empty() && !s.starts_with("skipped"))
        .collect();
    assert!(
        bad.is_empty(),
        "{} lineups leak:\n{}",
        bad.len(),
        bad.join("\n")
    );
    assert!(skipped < 30, "{skipped} lineups were not tested");
}

#[test]
fn default_games_never_pause_when_nobody_can_act() {
    let mut jobs = vec![];
    for mode in MODES {
        for n in 5..=10 {
            for seed in 1..=8 {
                jobs.push(move || {
                    let mut g = deal(&preset(mode), n, seed);
                    while g["winner"].is_null() {
                        assert!(!acting(&g).is_empty(), "{mode} {n} {seed} {}", g["step"]);
                        sleep(&mut g);
                        let i = acting(&g)[0];
                        let c = recommend(&g, i);
                        act(&mut g, i, c).unwrap();
                    }
                    String::new()
                })
            }
        }
    }
    parallel(jobs);
}

#[test]
fn a_spent_power_still_leaves_its_step_in_place() {
    let mut jobs = vec![];
    for mode in MODES {
        for id in offered(&preset(mode)) {
            jobs.push(move || {
                let Some(cfg) = lineup(mode, &id) else {
                    return String::new();
                };
                let mut fresh = deal(&cfg, 8, 5);
                let mut spent = fresh.clone();
                for p in spent["players"].as_array_mut().unwrap() {
                    p["history"]["charges"] = json!(99);
                    p["used"] = json!(["attack", "crosswind"]);
                }
                for _ in 0..200 {
                    // A spent rescue changes who dies, which everyone sees.
                    if fresh["winner"].is_string() || fresh["log"] != spent["log"] {
                        break;
                    }
                    if (&fresh["step"], &fresh["wave"], pending(&fresh))
                        != (&spent["step"], &spent["wave"], pending(&spent))
                    {
                        return format!("{mode} {id}: {} or {}", fresh["step"], spent["step"]);
                    }
                    let i = pending(&fresh)[0];
                    act(&mut fresh, i, 0).unwrap();
                    act(&mut spent, i, 0).unwrap();
                }
                String::new()
            })
        }
    }
    let bad: Vec<_> = parallel(jobs)
        .into_iter()
        .filter(|s| !s.is_empty())
        .collect();
    assert!(
        bad.is_empty(),
        "{} lineups leak:\n{}",
        bad.len(),
        bad.join("\n")
    );
}

#[test]
fn nobody_can_tell_what_the_hedge_witch_did_before_dawn() {
    let mut c = preset("hunt");
    c["edition"] = json!("millers");
    c["victory"] = json!([{"kind":"packGone","threshold":1,"timing":"now"},{"kind":"goodGone","threshold":1,"timing":"now"}]);
    c["roles"] = json!([
        "seer",
        "guardian",
        "hunter",
        "hedge-witch",
        "villager",
        "minion",
        "wolf",
        "wolf"
    ]);
    let mut g = deal(&c, 8, 7);
    bots_until(&mut g, |g| g["step"] == "brew");
    let witch = holder(&g, "hedge-witch");
    let options = view(&g, witch)["options"].as_array().unwrap().len();
    assert!(options > 10);
    for seat in (0..8).filter(|&i| i != witch) {
        let run = |c: usize| {
            watch(&mut g.clone(), seat, |g, i| {
                if i == witch && g["step"] == "brew" {
                    c
                } else {
                    0
                }
            })
        };
        let quiet = run(0);
        assert!(quiet.len() > 8);
        for c in 1..options {
            let other = run(c);
            let n = quiet.len().min(other.len());
            assert_eq!(quiet[..n], other[..n], "seat {seat} choice {c}");
        }
    }
}
#[test]
fn nobody_can_tell_whom_the_wolves_recruited() {
    let mut c = preset("hunt");
    c["options"] = json!(["recruit"]);
    c["roles"] = json!([
        "seer", "guardian", "hunter", "villager", "villager", "villager", "wolf", "wolf"
    ]);
    let mut g = deal(&c, 8, 7);
    bots_until(&mut g, |g| g["step"] == "recruitVote");
    let pack: Vec<_> = (0..8)
        .filter(|&i| g["players"][i]["role"] == "wolf")
        .collect();
    let others: Vec<_> = (0..8).filter(|i| !pack.contains(i)).collect();
    // A seat that is recruited in neither game sees two identical nights.
    for &seat in &others[2..] {
        let run = |t| watch(&mut g.clone(), seat, vote_for(&pack, t));
        let quiet = run([others[0], others[0]]);
        assert_eq!(quiet, run([others[1], others[1]]));
        assert_eq!(quiet, run([others[0], others[1]]));
    }
}
