//! Full crews, public votes, five rejections and the final guess.
use gambit_variants::{act, recommend, start, view};
use serde_json::{Value, json};
mod common;
use common::*;

fn table(n: usize, seed: u32) -> Value {
    deal(&preset("mission"), n, seed)
}
fn propose(g: &mut Value, crew: &[usize]) {
    let c = g["captain"].as_u64().unwrap() as usize;
    for &i in crew {
        assert_eq!(pending(g), [c]);
        choose(g, c, &names(10)[i]);
    }
    assert_eq!(g["step"], "crewVote");
}
fn size(g: &Value) -> usize {
    view(g, 0)["table"]["crewSize"].as_u64().unwrap() as usize
}
/// Run one mission with a crew containing `evil` saboteurs who all play Fail.
fn mission(g: &mut Value, fails: usize) {
    let n = g["players"].as_array().unwrap().len();
    let evil: Vec<_> = (0..n)
        .filter(|&i| g["players"][i]["evil"] == true)
        .collect();
    let good: Vec<_> = (0..n)
        .filter(|&i| g["players"][i]["evil"] == false)
        .collect();
    let need = size(g);
    let crew: Vec<_> = evil
        .iter()
        .copied()
        .take(fails)
        .chain(good)
        .take(need)
        .collect();
    propose(g, &crew);
    everyone(g, "Approve");
    let round = g["missions"].clone();
    while g["missions"] == round && g["winner"].is_null() {
        let i = pending(g)[0];
        let options = view(g, i)["options"].to_string();
        let label = if fails > 0 && options.contains("Fail") {
            "Fail"
        } else {
            "Success"
        };
        if options.contains(label) {
            choose(g, i, label)
        } else {
            act(g, i, 0).unwrap()
        }
    }
}

#[test]
fn the_captain_proposes_a_whole_crew_before_anyone_votes() {
    // Seed 241022101 used to approve a captain first.
    let mut g = table(8, 241_022_101);
    assert_eq!(g["step"], "crewPick");
    let c = g["captain"].as_u64().unwrap() as usize;
    let crew: Vec<_> = (0..8).filter(|i| *i != c).take(size(&g)).collect();
    propose(&mut g, &crew);
    assert_eq!(
        pending(&g).len(),
        8,
        "everyone votes, including the captain"
    );
    assert_eq!(view(&g, 3)["table"]["crew"], json!(crew));
    for i in 0..7 {
        choose(&mut g, i, "Approve");
        assert!(
            !public_log(&g).contains("Approved"),
            "votes appear together"
        );
    }
    choose(&mut g, 7, "Reject");
    assert!(public_log(&g).contains("Rejected · Hugo"));
}

#[test]
fn crew_sizes_match_the_published_table() {
    let want = [
        [2, 3, 2, 3, 3],
        [2, 3, 4, 3, 4],
        [2, 3, 3, 4, 4],
        [3, 4, 4, 5, 5],
        [3, 4, 4, 5, 5],
        [3, 4, 4, 5, 5],
    ];
    for n in 5..=10 {
        let mut g = table(n, 6);
        for (k, size_now) in want[n - 5].iter().enumerate() {
            g["missions"] = json!(k);
            assert_eq!(size(&g), *size_now, "{n} seats, mission {}", k + 1);
        }
        let evil = g["players"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|p| p["evil"] == true)
            .count();
        assert_eq!(evil, [2, 2, 3, 3, 3, 4][n - 5]);
    }
}

#[test]
fn a_tie_rejects_and_five_rejections_give_evil_the_game() {
    let mut g = table(8, 12);
    for k in 1..=5 {
        let first = g["captain"].as_u64().unwrap() as usize;
        let crew: Vec<_> = (0..size(&g)).collect();
        propose(&mut g, &crew);
        for i in 0..8 {
            choose(&mut g, i, if i < 4 { "Approve" } else { "Reject" });
        }
        if k < 5 {
            assert!(g["winner"].is_null());
            assert_eq!(g["captain"], (first + 1) % 8, "the captaincy moves on");
        }
    }
    assert_eq!(g["winner"], "evil");
    // An approval clears the count.
    let mut g = table(8, 12);
    let crew: Vec<_> = (0..size(&g)).collect();
    propose(&mut g, &crew);
    everyone(&mut g, "Reject");
    assert_eq!(view(&g, 0)["table"]["rejections"], 1);
    let crew: Vec<_> = (0..size(&g)).collect();
    propose(&mut g, &crew);
    everyone(&mut g, "Approve");
    assert_eq!(view(&g, 0)["table"]["rejections"], 0);
}

#[test]
fn only_evil_may_fail_and_the_assassin_cannot_shoot_on_a_mission() {
    for seed in 1..=20 {
        let mut g = table(8, seed);
        let crew: Vec<_> = (0..size(&g)).collect();
        propose(&mut g, &crew);
        everyone(&mut g, "Approve");
        for i in pending(&g) {
            let options = view(&g, i)["options"].to_string();
            assert!(crew.contains(&i));
            assert_eq!(options.contains("Fail"), g["players"][i]["evil"] == true);
            assert!(!options.to_lowercase().contains("shoot") && !options.contains("strike"));
        }
    }
}

#[test]
fn mission_four_needs_two_fails_from_seven_seats() {
    for (n, passes) in [(6, false), (7, true)] {
        let mut g = table(n, 2);
        for fails in [0, 1, 0] {
            mission(&mut g, fails);
        }
        assert_eq!(g["missions"], 3);
        assert_eq!(g["points"], json!([2, 1]));
        mission(&mut g, 1);
        assert_eq!(g["points"][0] == 3, passes);
    }
}

#[test]
fn three_passes_leave_one_guess_at_the_seer() {
    let mut g = table(8, 2);
    for _ in 0..3 {
        mission(&mut g, 0);
    }
    assert!(g["winner"].is_null());
    assert_eq!(g["step"], "finalGuess");
    let assassin = holder(&g, "assassin");
    assert_eq!(pending(&g), [assassin]);
    let seer = names(10)[holder(&g, "seer")].clone();
    let villager = names(10)[holder(&g, "villager")].clone();
    let mut missed = g.clone();
    choose(&mut g, assassin, &seer);
    assert_eq!(g["winner"], "evil");
    choose(&mut missed, assassin, &villager);
    assert_eq!(missed["winner"], "good");
}

#[test]
fn knowledge_matches_the_reference() {
    let mut c = preset("mission");
    c["roles"] = json!([
        "seer", "oracle", "villager", "villager", "villager", "assassin", "saboteur", "phantom",
        "sleeper", "minion"
    ]);
    let g = start(&c, names(10), 777).unwrap();
    let log = |i: usize| view(&g, i)["log"].to_string();
    let at = |r: &str| holder(&g, r);
    let n = |r: &str| names(10)[at(r)].clone();
    let seer = log(at("seer"));
    for r in ["assassin", "phantom", "sleeper", "minion"] {
        assert!(seer.contains(&n(r)));
    }
    assert!(
        !seer.contains(&n("saboteur")),
        "one Evil player hides from the Seer"
    );
    let oracle = log(at("oracle"));
    assert!(oracle.contains(&n("seer")) && oracle.contains(&n("phantom")));
    for r in ["assassin", "saboteur", "minion", "phantom"] {
        for ally in ["assassin", "saboteur", "minion", "phantom"] {
            assert!(r == ally || log(at(r)).contains(&n(ally)));
        }
        assert!(!log(at(r)).contains(&n("sleeper")));
    }
    assert!(!log(at("sleeper")).contains("Known Evil"));
    assert!(!log(at("villager")).contains("Known Evil"));
}

#[test]
fn the_lantern_passes_after_the_second_mission() {
    let mut c = preset("mission");
    c["options"] = json!(["lady"]);
    let mut g = deal(&c, 8, 2);
    let holder = view(&g, 0)["table"]["lantern"].as_u64().unwrap() as usize;
    mission(&mut g, 0);
    assert_ne!(g["step"], "lantern");
    mission(&mut g, 1);
    assert_eq!(g["step"], "lantern");
    assert_eq!(pending(&g), [holder]);
    let t = (holder + 1) % 8;
    choose(&mut g, holder, &names(10)[t]);
    let side = if g["players"][t]["evil"] == true {
        "Evil"
    } else {
        "Good"
    };
    let line = format!("{} is {side}", names(10)[t]);
    for i in 0..8 {
        assert_eq!(view(&g, i)["log"].to_string().contains(&line), i == holder);
    }
    assert_eq!(view(&g, 0)["table"]["lantern"], t);
}

#[test]
fn no_side_leaks_before_the_end() {
    for seed in 1..=10 {
        let mut g = table(8, seed);
        while let Some(&i) = pending(&g).first() {
            for seat in 0..8 {
                for p in view(&g, seat)["players"].as_array().unwrap() {
                    assert!(p.get("role").is_none() && p.get("side").is_none());
                }
            }
            let c = recommend(&g, i);
            act(&mut g, i, c).unwrap();
        }
    }
}
/// A table whose captain picks the mission as well as the crew.
fn free(n: usize, seed: u32) -> Value {
    let mut c = preset("mission");
    c["options"] = json!(["anyOrder"]);
    deal(&c, n, seed)
}
fn aim(g: &mut Value, k: usize) {
    let c = g["captain"].as_u64().unwrap() as usize;
    assert_eq!(
        (g["step"].as_str(), pending(g)),
        (Some("questPick"), vec![c])
    );
    choose(g, c, &format!("Mission {k}"));
}
fn offered_missions(g: &Value) -> Vec<usize> {
    let c = g["captain"].as_u64().unwrap() as usize;
    let options = view(g, c)["options"].to_string();
    (1..=5)
        .filter(|k| options.contains(&format!("Mission {k}")))
        .collect()
}
#[test]
fn the_captain_may_attempt_missions_in_any_order() {
    let mut g = free(8, 2);
    // The fifth stays closed until two others have passed.
    assert_eq!(offered_missions(&g), [1, 2, 3, 4]);
    aim(&mut g, 3);
    assert_eq!(size(&g), 4);
    let crew: Vec<_> = (0..4).collect();
    propose(&mut g, &crew);
    assert!(
        view(&g, 0)["prompt"]
            .as_str()
            .unwrap()
            .contains("mission 3")
    );
    everyone(&mut g, "Reject");
    // The next captain chooses afresh.
    assert_eq!(offered_missions(&g), [1, 2, 3, 4]);
    aim(&mut g, 4);
    mission(&mut g, 1);
    assert_eq!(
        g["points"],
        json!([1, 0]),
        "the fourth still needs two Fails"
    );
    assert!(public_log(&g).contains("Mission 4 passed"));
    assert_eq!(
        view(&g, 0)["table"]["board"],
        json!([null, null, null, true, null])
    );
    assert_eq!(offered_missions(&g), [1, 2, 3]);
    aim(&mut g, 2);
    mission(&mut g, 1);
    assert_eq!(
        g["points"],
        json!([1, 1]),
        "one Fail sinks any other mission"
    );
    assert_eq!(offered_missions(&g), [1, 3]);
    aim(&mut g, 1);
    mission(&mut g, 0);
    assert_eq!(offered_missions(&g), [3, 5]);
    aim(&mut g, 5);
    assert_eq!(size(&g), 5);
    mission(&mut g, 0);
    assert_eq!(g["step"], "finalGuess");
}
#[test]
fn missions_run_in_order_without_the_option() {
    let g = table(8, 2);
    assert_eq!(g["step"], "crewPick");
    assert!(view(&g, 0)["table"]["board"].is_null());
}

fn dealt(roles: &[&str]) -> Value {
    let mut c = preset("mission");
    c["roles"] = json!(roles);
    deal(&c, roles.len(), 1)
}
#[test]
fn a_phantom_without_an_oracle_is_an_ordinary_evil_player() {
    let mut g = dealt(&["seer", "villager", "villager", "assassin", "phantom"]);
    for i in 0..5 {
        assert!(
            !view(&g, i)["character"]["ability"]
                .to_string()
                .contains("trust")
        );
    }
    propose(&mut g, &[0, 1]);
    everyone(&mut g, "Approve");
    assert_eq!(g["step"], "ballot", "no extra step opens for anyone");
}
#[test]
fn an_oracle_without_a_seer_learns_no_good_player() {
    let g = dealt(&["oracle", "villager", "villager", "assassin", "minion"]);
    let o = holder(&g, "oracle");
    let log = view(&g, o)["log"].to_string();
    assert!(
        log.contains("No Seer was dealt") && !log.contains("Candidates"),
        "{log}"
    );
    let g = dealt(&["oracle", "villager", "villager", "assassin", "phantom"]);
    let (o, p) = (holder(&g, "oracle"), holder(&g, "phantom"));
    let log = view(&g, o)["log"].to_string();
    assert!(
        log.contains(&format!("Candidates for Seer · {}.", names(5)[p]))
            || log.contains(&format!("Candidates for Seer · {}\"", names(5)[p])),
        "{log}"
    );
}
#[test]
fn the_captain_keeps_the_title_until_the_crew_returns() {
    let mut g = table(5, 1);
    let c = g["captain"].clone();
    propose(&mut g, &[0, 1]);
    everyone(&mut g, "Approve");
    assert_eq!(g["step"], "ballot");
    assert_eq!(view(&g, 0)["table"]["captain"], c);
    everyone(&mut g, "Pass");
    assert_ne!(view(&g, 0)["table"]["captain"], c);
}
#[test]
fn no_crew_size_shows_before_a_mission_is_chosen() {
    let mut g = free(8, 2);
    assert!(view(&g, 0)["table"]["crewSize"].is_null());
    aim(&mut g, 3);
    assert_eq!(view(&g, 0)["table"]["crewSize"], 4);
}
#[test]
fn a_long_game_never_drops_what_was_learned_at_the_deal() {
    let mut g = table(8, 1);
    let i = holder(&g, "assassin");
    assert!(g["players"][i]["notes"].to_string().contains("Known Evil"));
    // A full private log, then one more note from the lantern.
    let notes = g["players"][i]["notes"].as_array_mut().unwrap();
    while notes.len() < 100 {
        notes.push(json!("Private · filler"))
    }
    g["cfg"]["options"] = json!(["lady"]);
    g["quest"]["token"] = json!(i);
    g["quest"]["holders"] = json!([i]);
    g["missions"] = json!(1);
    g["quest"]["results"] = json!([true]);
    g["points"] = json!([1, 0]);
    let size = size(&g);
    propose(&mut g, &(0..size).collect::<Vec<_>>());
    everyone(&mut g, "Approve");
    everyone(&mut g, "Pass");
    assert_eq!(g["step"], "lantern");
    act(&mut g, i, 0).unwrap();
    assert!(g["players"][i]["notes"].to_string().contains("Known Evil"));
    assert_eq!(g["players"][i]["notes"].as_array().unwrap().len(), 100);
}
