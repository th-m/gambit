//! Ultimate Werewolf by default, with Miller's Hollow as a second edition.
use gambit_variants::{act, recommend, view};
use serde_json::{Value, json};
mod common;
use common::*;

fn setup(roles: &[&str], edition: &str, options: &[&str]) -> Value {
    let mut c = preset("hunt");
    c["roles"] = json!(roles);
    c["edition"] = json!(edition);
    c["options"] = json!(options);
    if edition == "millers" {
        c["victory"] = json!([
            {"kind":"packGone","threshold":1,"timing":"now"},
            {"kind":"goodGone","threshold":1,"timing":"now"}
        ]);
    }
    c
}
const EIGHT: [&str; 8] = [
    "seer", "guardian", "hunter", "villager", "villager", "minion", "wolf", "wolf",
];
fn seats(g: &Value, role: &str) -> Vec<usize> {
    (0..g["players"].as_array().unwrap().len())
        .filter(|&i| g["players"][i]["role"] == role)
        .collect()
}
fn name(i: usize) -> String {
    names(10)[i].clone()
}
/// Answer everything passively until the named step opens.
fn until(g: &mut Value, step: &str) {
    for _ in 0..400 {
        if g["step"] == step || g["winner"].is_string() {
            return;
        }
        for i in pending(g) {
            let passive = view(g, i)["options"]
                .as_array()
                .unwrap()
                .iter()
                .position(|o| {
                    ["Accuse nobody", "Abstain", "Spare", "Hold", "Pass"]
                        .iter()
                        .any(|s| o.as_str().unwrap().contains(s))
                })
                .unwrap_or(0);
            act(g, i, passive).unwrap();
        }
    }
    panic!("never reached {step}, stuck at {}", g["step"]);
}
fn vote_out(g: &mut Value, t: usize) {
    until(g, "accusation");
    let voters = pending(g);
    let two: Vec<_> = voters.iter().copied().filter(|&i| i != t).take(2).collect();
    for i in voters {
        let label = if two.contains(&i) {
            name(t)
        } else {
            "Accuse nobody".into()
        };
        choose(g, i, &label);
    }
    assert_eq!(g["step"], "lynch");
    everyone(g, "Eliminate");
}

#[test]
fn wolves_scale_with_the_table() {
    for (n, wolves) in [(5, 1), (6, 1), (7, 1), (8, 1), (9, 2), (10, 2)] {
        let g = deal(&preset("hunt"), n, 4);
        assert_eq!(seats(&g, "wolf").len(), wolves);
        assert_eq!(seats(&g, "seer").len(), 1);
        assert_eq!(seats(&g, "villager").len(), n - wolves - 1);
    }
}

#[test]
fn ultimate_starts_with_a_quiet_night_and_millers_does_not() {
    let mut g = deal(&setup(&EIGHT, "ultimate", &[]), 8, 7);
    until(&mut g, "accusation");
    assert_eq!(g["round"], 1);
    assert!(
        g["players"]
            .as_array()
            .unwrap()
            .iter()
            .all(|p| p["dead"] == false)
    );
    let mut g = deal(&setup(&EIGHT, "millers", &[]), 8, 7);
    until(&mut g, "packVote");
    assert_eq!(g["round"], 1);
}

#[test]
fn the_pack_hunts_together_and_the_minion_never_does() {
    let mut g = deal(&setup(&EIGHT, "millers", &[]), 8, 7);
    let (wolves, minion) = (seats(&g, "wolf"), seats(&g, "minion")[0]);
    for &w in &wolves {
        let v = view(&g, w)["log"].to_string();
        assert!(v.contains(&name(minion)));
    }
    let v = view(&g, minion)["log"].to_string();
    assert!(wolves.iter().all(|&w| v.contains(&name(w))));
    until(&mut g, "packVote");
    assert_eq!(acting(&g), wolves);
    // A pack that never agrees goes hungry.
    let prey = seats(&g, "villager");
    for _ in 0..2 {
        sleep(&mut g);
        choose(&mut g, wolves[0], &name(prey[0]));
        choose(&mut g, wolves[1], &name(prey[1]));
    }
    assert_ne!(g["step"], "packSettle");
    until(&mut g, "plurality");
    assert!(
        g["players"]
            .as_array()
            .unwrap()
            .iter()
            .all(|p| p["dead"] == false)
    );
    assert!(!public_log(&g).contains("never agreed"));
}

#[test]
fn the_kill_survives_the_death_of_any_wolf() {
    let mut g = deal(&setup(&EIGHT, "ultimate", &[]), 8, 7);
    let wolves = seats(&g, "wolf");
    vote_out(&mut g, wolves[0]);
    assert_eq!(g["players"][wolves[0]]["dead"], true);
    until(&mut g, "packVote");
    assert_eq!(acting(&g), wolves[1..]);
}

#[test]
fn a_nominee_needs_a_second_and_more_than_half() {
    let mut g = deal(&setup(&EIGHT, "ultimate", &[]), 8, 7);
    until(&mut g, "accusation");
    let t = seats(&g, "villager")[0];
    let mut first = true;
    for i in pending(&g) {
        let label = if i != t && std::mem::take(&mut first) {
            name(t)
        } else {
            "Accuse nobody".into()
        };
        choose(&mut g, i, &label);
    }
    assert_ne!(g["step"], "lynch", "one accuser is not enough");
    let mut g = deal(&setup(&EIGHT, "ultimate", &[]), 8, 7);
    until(&mut g, "accusation");
    let t_name = name(t);
    for (k, i) in pending(&g).into_iter().filter(|&i| i != t).enumerate() {
        choose(
            &mut g,
            i,
            if k < 2 {
                t_name.as_str()
            } else {
                "Accuse nobody"
            },
        );
    }
    choose(&mut g, t, "Accuse nobody");
    for (k, i) in pending(&g).into_iter().enumerate() {
        choose(&mut g, i, if k < 4 { "Eliminate" } else { "Spare" });
    }
    assert_eq!(
        g["players"][t]["dead"], false,
        "four of eight is not a majority"
    );
}

#[test]
fn a_tied_plurality_spares_everyone_in_millers() {
    let mut g = deal(&setup(&EIGHT, "millers", &[]), 8, 7);
    until(&mut g, "plurality");
    let voters = pending(&g);
    let before = voters.len();
    for (k, &i) in voters.iter().enumerate() {
        let label = match k {
            0 => name(voters[1]),
            1 => name(voters[0]),
            _ => "Abstain".into(),
        };
        choose(&mut g, i, &label);
    }
    let alive = g["players"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|p| p["dead"] == false)
        .count();
    assert_eq!(alive, before);
}

#[test]
fn the_seer_reads_wolves_only() {
    for (role, answer) in [("wolf", "Evil"), ("minion", "Good"), ("villager", "Good")] {
        let mut g = deal(&setup(&EIGHT, "ultimate", &[]), 8, 7);
        let (seer, t) = (seats(&g, "seer")[0], seats(&g, role)[0]);
        for _ in 0..50 {
            if pending(&g).contains(&seer)
                && view(&g, seer)["options"].to_string().contains(&name(t))
            {
                break;
            }
            let i = pending(&g)[0];
            let c = recommend(&g, i);
            act(&mut g, i, c).unwrap();
        }
        let seen = view(&g, seer)["log"].as_array().unwrap().len();
        choose(&mut g, seer, &name(t));
        until(&mut g, "accusation");
        let log = view(&g, seer)["log"].clone();
        let fresh = json!(log.as_array().unwrap()[seen..]).to_string();
        assert!(
            fresh.contains(&name(t)) && fresh.contains(answer),
            "{role}: {fresh}"
        );
        assert!(!public_log(&g).contains("apparent"));
    }
}

#[test]
fn deaths_reveal_roles_and_the_hunter_fires_last() {
    let mut g = deal(&setup(&EIGHT, "ultimate", &[]), 8, 7);
    let hunter = seats(&g, "hunter")[0];
    let wolf = seats(&g, "wolf")[0];
    vote_out(&mut g, hunter);
    assert_eq!(view(&g, wolf)["players"][hunter]["role"], "hunter");
    assert_eq!(pending(&g), [hunter], "a fallen Hunter still answers");
    choose(&mut g, hunter, &name(wolf));
    assert_eq!(g["players"][wolf]["dead"], true);
    assert!(g["winner"].is_null());
}

#[test]
fn a_hunter_can_turn_parity_into_a_village_win() {
    let mut g = deal(
        &setup(
            &["seer", "hunter", "villager", "villager", "villager", "wolf"],
            "ultimate",
            &[],
        ),
        6,
        3,
    );
    let (hunter, wolf) = (seats(&g, "hunter")[0], seats(&g, "wolf")[0]);
    let spare = seats(&g, "villager")[0];
    for i in 0..6 {
        g["players"][i]["dead"] = json!(![hunter, wolf, spare].contains(&i));
    }
    // Three are left. Losing the Hunter would be parity, but the shot is first.
    for i in 0..6 {
        g["prompts"][i] = json!({"title":"","options":[],"answer":null});
    }
    g["step"] = json!("lynch");
    g["suspect"] = json!(hunter);
    for i in [hunter, wolf, spare] {
        g["prompts"][i] = json!({"title":"","answer":null,"options":[
            {"label":"Spare","action":"no","target":0,"card":0},
            {"label":"Eliminate","action":"yes","target":0,"card":0}]});
    }
    everyone(&mut g, "Eliminate");
    choose(&mut g, hunter, &name(wolf));
    assert_eq!(g["winner"], "good");
}

#[test]
fn parity_ends_ultimate_but_not_millers() {
    for (edition, over) in [("ultimate", true), ("millers", false)] {
        let mut g = deal(&setup(&EIGHT, edition, &[]), 8, 7);
        let keep = [seats(&g, "wolf"), seats(&g, "villager")].concat();
        for i in 0..8 {
            g["players"][i]["dead"] = json!(!keep.contains(&i));
            g["prompts"][i] = json!({"title":"","options":[],"answer":null});
        }
        g["step"] = json!(if over { "accusation" } else { "plurality" });
        for &i in &keep {
            g["prompts"][i] = json!({"title":"","answer":null,
                "options":[{"label":"Abstain","action":"skip","target":0,"card":0}]});
        }
        everyone(&mut g, "Abstain");
        assert_eq!(g["winner"] == "evil", over);
    }
}

#[test]
fn the_sheriff_counts_twice_and_names_an_heir() {
    let mut g = deal(&setup(&EIGHT, "millers", &["sheriff"]), 8, 7);
    until(&mut g, "badge");
    let t = pending(&g)[0];
    everyone(&mut g, &name(t));
    assert_eq!(view(&g, 0)["table"]["sheriff"], t);
    assert_eq!(g["step"], "plurality");
    let voters = pending(&g);
    let (a, b) = (voters[1], voters[2]);
    for &i in &voters {
        let label = if i == t {
            name(a)
        } else if i == a {
            name(b)
        } else {
            "Abstain".into()
        };
        choose(&mut g, i, &label);
    }
    assert_eq!(g["players"][a]["dead"], true, "two votes beat one");
}

#[test]
fn lovers_die_together_and_a_mixed_couple_wins_alone() {
    let mut g = deal(&setup(&EIGHT, "millers", &["lovers"]), 8, 7);
    until(&mut g, "bond");
    let (w, v) = (seats(&g, "wolf")[0], seats(&g, "villager")[0]);
    let cupid = acting(&g)[0];
    let (a, b) = (w.min(v), w.max(v));
    choose(&mut g, cupid, &format!("{} and {}", name(a), name(b)));
    sleep(&mut g);
    for i in 0..8 {
        let told = view(&g, i)["log"].to_string().contains("are Lovers");
        assert_eq!(told, i == a || i == b);
    }
    assert!(!public_log(&g).contains("Lovers"));
    // The pack hunts somebody else tonight.
    until(&mut g, "packVote");
    let prey = name(seats(&g, "minion")[0]);
    agree(&mut g, &prey);
    let mut linked = g.clone();
    until(&mut linked, "plurality");
    // A Lover may never vote against their partner.
    for (i, partner) in [(v, w), (w, v)] {
        let options = view(&linked, i)["options"].to_string();
        assert!(!options.contains(&name(partner)), "{options}");
    }
    let ballot = name(v);
    for i in pending(&linked) {
        choose(&mut linked, i, if i == w { "Abstain" } else { &ballot });
    }
    assert_eq!(linked["players"][v]["dead"], true);
    assert_eq!(linked["players"][w]["dead"], true);
    until(&mut g, "plurality");
    let extra = (0..8)
        .find(|i| *i != a && *i != b && g["players"][*i]["dead"] == false)
        .unwrap();
    for i in 0..8 {
        if ![a, b, extra].contains(&i) {
            g["players"][i]["dead"] = json!(true);
            g["prompts"][i] = json!({"title":"","options":[],"answer":null});
        }
    }
    everyone(&mut g, &name(extra));
    if g["players"][extra]["role"] == "hunter" {
        choose(&mut g, extra, "Hold your fire");
    }
    assert_eq!(g["winner"], "independent");
    assert_eq!(g["winners"], json!([a, b]));
}

// ---- Corrections from the independent rulebook audit ----
#[test]
fn only_the_millers_guardian_may_protect_themself() {
    for (edition, allowed) in [("ultimate", false), ("millers", true)] {
        let mut g = deal(&setup(&EIGHT, edition, &[]), 8, 7);
        let s = seats(&g, "guardian")[0];
        if !pending(&g).contains(&s) {
            until(&mut g, "chosen")
        }
        let options = view(&g, s)["options"].to_string();
        assert!(options.contains("Pass"), "{edition} {options}");
        assert_eq!(options.contains(&name(s)), allowed, "{edition} {options}");
    }
}
#[test]
fn a_guardian_who_passes_may_return_to_the_same_player() {
    let mut g = deal(&setup(&EIGHT, "ultimate", &[]), 8, 7);
    // Unattended packs take the first name, so protect a later villager.
    let (s, t) = (seats(&g, "guardian")[0], seats(&g, "villager")[1]);
    choose(&mut g, s, &name(t));
    for again in [false, true] {
        until(&mut g, "accusation");
        everyone(&mut g, "Accuse nobody");
        while !(g["step"] == "chosen" && pending(&g).contains(&s)) {
            let i = pending(&g)[0];
            act(&mut g, i, 0).unwrap();
        }
        let options = view(&g, s)["options"].to_string();
        assert_eq!(g["players"][t]["dead"], false);
        assert_eq!(options.contains(&name(t)), again, "{options}");
        choose(&mut g, s, "Pass");
    }
}
#[test]
fn each_edition_deals_its_own_number_of_wolves() {
    for (edition, want) in [
        ("ultimate", [1, 1, 1, 1, 2, 2]),
        ("millers", [1, 1, 1, 2, 2, 2]),
    ] {
        for (n, wolves) in (5..=10).zip(want) {
            let g = deal(&setup(&[], edition, &[]), n, 3);
            assert_eq!(seats(&g, "wolf").len(), wolves, "{edition} {n}");
        }
    }
}
