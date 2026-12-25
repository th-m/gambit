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
/// The usual eight seats with these roles in place of its filler.
fn with(roles: &[&'static str]) -> [&'static str; 8] {
    let mut all = EIGHT;
    for (slot, role) in [3, 2, 1].into_iter().zip(roles) {
        all[slot] = role
    }
    all
}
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
                    [
                        "Accuse nobody",
                        "Nominate nobody",
                        "Do not second",
                        "Not this time",
                        "Abstain",
                        "Spare",
                        "Hold",
                        "Pass",
                    ]
                    .iter()
                    .any(|s| o.as_str().unwrap().contains(s))
                })
                .unwrap_or(0);
            act(g, i, passive).unwrap();
        }
    }
    panic!("never reached {step}, stuck at {}", g["step"]);
}
fn install(g: &mut Value, t: usize) {
    until(g, "candidate");
    let mut others = pending(g).into_iter().filter(|&i| i != t);
    let (a, b) = (others.next().unwrap(), others.next().unwrap());
    choose(g, a, &name(t));
    choose(g, b, "Second");
    everyone(g, "Elect");
}
fn vote_out(g: &mut Value, t: usize) {
    until(g, "floor");
    let mut others = pending(g).into_iter().filter(|&i| i != t);
    let (a, b) = (others.next().unwrap(), others.next().unwrap());
    choose(g, a, &name(t));
    choose(g, b, "Second");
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
    until(&mut g, "floor");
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
    until(&mut g, "floor");
    let t = seats(&g, "villager")[0];
    let others: Vec<_> = pending(&g).into_iter().filter(|&i| i != t).collect();
    // One name is enough to stop the discussion, whoever has answered so far.
    choose(&mut g, others[0], "Nominate nobody");
    choose(&mut g, others[1], &name(t));
    assert_eq!(g["step"], "seconding");
    assert!(public_log(&g).contains(&format!("{} nominates {}", name(others[1]), name(t))));
    let asked = pending(&g);
    assert!(!asked.contains(&others[1]) && !asked.contains(&t));
    everyone(&mut g, "Do not second");
    // Nobody seconded, so the day goes on without a vote.
    assert_eq!(g["step"], "floor");
    assert!(
        !pending(&g).contains(&others[1]),
        "one nomination each per day"
    );
    choose(&mut g, others[2], &name(t));
    choose(&mut g, others[0], "Second");
    assert_eq!(g["step"], "lynch");
    for (k, i) in pending(&g).into_iter().enumerate() {
        choose(&mut g, i, if k < 4 { "Eliminate" } else { "Spare" });
    }
    assert_eq!(
        g["players"][t]["dead"], false,
        "four of eight is not a majority"
    );
    // The day continues after an acquittal, and may still end in a death.
    assert_eq!(g["step"], "floor");
    choose(&mut g, others[3], &name(t));
    choose(&mut g, others[0], "Second");
    everyone(&mut g, "Eliminate");
    assert_eq!(g["players"][t]["dead"], true);
    assert_ne!(g["step"], "floor", "a death ends the day at once");
}
#[test]
fn the_day_ends_when_nobody_else_nominates() {
    let mut g = deal(&setup(&EIGHT, "ultimate", &[]), 8, 7);
    for day in 1..=3 {
        until(&mut g, "floor");
        assert_eq!(g["round"], day);
        let voters = pending(&g);
        assert_eq!(
            voters.len(),
            g["players"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|p| p["dead"] == false)
                .count()
        );
        everyone(&mut g, "Nominate nobody");
        if g["winner"].is_string() {
            return;
        }
        assert!(public_log(&g).contains("The day ends without an elimination"));
    }
}

#[test]
fn simultaneous_nominations_stay_available() {
    let mut g = deal(&setup(&EIGHT, "ultimate", &["together"]), 8, 7);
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
    let mut g = deal(&setup(&EIGHT, "ultimate", &["together"]), 8, 7);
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
        until(&mut g, "floor");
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
        g["step"] = json!(if over { "floor" } else { "plurality" });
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
    let mut g = deal(&setup(&with(&["cupid"]), "millers", &[]), 8, 7);
    until(&mut g, "bond");
    let (w, v) = (seats(&g, "wolf")[0], seats(&g, "villager")[0]);
    let cupid = acting(&g)[0];
    assert_eq!(g["players"][cupid]["role"], "cupid");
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
        until(&mut g, "floor");
        everyone(&mut g, "Nominate nobody");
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

#[test]
fn ultimate_elects_a_new_sheriff_instead_of_naming_an_heir() {
    let mut g = deal(&setup(&EIGHT, "ultimate", &["sheriff"]), 8, 7);
    let t = seats(&g, "villager")[0];
    install(&mut g, t);
    assert_eq!(view(&g, 0)["table"]["sheriff"], t);
    vote_out(&mut g, t);
    assert_eq!(g["players"][t]["dead"], true);
    assert_ne!(g["step"], "successor");
    assert!(view(&g, 0)["table"]["sheriff"].is_null());
    until(&mut g, "candidate");
    assert_eq!(g["round"], 2);
    let next = pending(&g)[0];
    install(&mut g, next);
    assert_eq!(view(&g, 0)["table"]["sheriff"], next);
}
#[test]
fn wolves_recruit_a_minion_who_keeps_their_role() {
    let mut lineup = EIGHT;
    lineup[5] = "villager";
    let cfg = setup(&lineup, "ultimate", &["recruit"]);
    let mut g = deal(&cfg, 8, 7);
    until(&mut g, "recruitVote");
    let (wolves, seer) = (seats(&g, "wolf"), seats(&g, "seer")[0]);
    let other = seats(&g, "hunter")[0];
    assert_eq!(acting(&g), wolves);
    agree(&mut g, &name(seer));
    let v = view(&g, seer);
    assert_eq!((&v["side"], &v["role"]), (&json!("evil"), &json!("seer")));
    assert_eq!(v["character"]["alignment"], "evil");
    assert!(v["objective"].to_string().contains("pack"));
    assert!(
        !v["objective"]
            .to_string()
            .contains("Eliminate the whole pack")
    );
    for &w in &wolves {
        assert!(v["log"].to_string().contains(&name(w)));
        assert!(
            view(&g, w)["log"]
                .to_string()
                .contains(&format!("{} is now your Minion", name(seer)))
        );
    }
    for i in (0..8).filter(|i| *i != seer && !wolves.contains(i)) {
        assert!(!view(&g, i)["log"].to_string().contains("Minion"));
    }
    // The role still works, the pack never grows, and it wins with the wolves.
    until(&mut g, "packVote");
    assert_eq!(acting(&g), wolves);
    for i in (0..8).filter(|i| ![seer, other].contains(i) && !wolves.contains(i)) {
        g["players"][i]["dead"] = json!(true);
        g["prompts"][i] = json!({"title":"","options":[],"answer":null});
    }
    agree(&mut g, &name(other));
    until(&mut g, "nothing");
    assert_eq!(g["winner"], "evil");
    assert!(g["winners"].as_array().unwrap().contains(&json!(seer)));
}
#[test]
fn a_recruited_minion_reads_as_good() {
    let mut lineup = EIGHT;
    lineup[5] = "villager";
    let mut g = deal(&setup(&lineup, "ultimate", &["recruit"]), 8, 7);
    until(&mut g, "recruitVote");
    let (t, seer) = (seats(&g, "villager")[0], seats(&g, "seer")[0]);
    agree(&mut g, &name(t));
    for _ in 0..40 {
        if acting(&g).contains(&seer) && view(&g, seer)["options"].to_string().contains(&name(t)) {
            break;
        }
        let i = pending(&g)[0];
        act(&mut g, i, 0).unwrap();
    }
    let seen = view(&g, seer)["log"].as_array().unwrap().len();
    choose(&mut g, seer, &name(t));
    until(&mut g, "floor");
    let log = view(&g, seer)["log"].clone();
    let fresh = json!(log.as_array().unwrap()[seen..]).to_string();
    assert!(fresh.contains("Good") && !fresh.contains("Evil"), "{fresh}");
}
#[test]
fn ultimate_modules_stay_out_of_the_other_edition() {
    let check = |roles: &[&str], edition, option| {
        gambit_variants::validate(&setup(roles, edition, &[option]), 8)
    };
    for option in ["recruit", "together"] {
        assert!(check(&[], "ultimate", option).is_ok());
        assert!(check(&[], "millers", option).is_err());
    }
    // A dealt Minion is the printed alternate to recruiting one.
    assert!(check(&EIGHT, "ultimate", "recruit").is_err());
}

// ---- Hedge Witch, Changeling and Cupid ----
fn dead(g: &Value) -> Vec<usize> {
    (0..g["players"].as_array().unwrap().len())
        .filter(|&i| g["players"][i]["dead"] == true)
        .collect()
}
/// A Miller's table where the pack has just chosen `prey`.
fn brewing(prey: impl Fn(&Value) -> usize) -> (Value, usize, usize) {
    let mut g = deal(&setup(&with(&["hedge-witch"]), "millers", &[]), 8, 7);
    let (witch, t) = (seats(&g, "hedge-witch")[0], prey(&g));
    hunt(&mut g, t);
    (g, witch, t)
}
fn hunt(g: &mut Value, t: usize) {
    until(g, "packVote");
    agree(g, &name(t));
    assert_eq!(g["step"], "brew");
}
fn brew(g: &mut Value, witch: usize, label: &str) {
    choose(g, witch, label);
    sleep(g);
    until(g, "plurality");
}
fn villager(g: &Value) -> usize {
    seats(g, "villager")[0]
}

#[test]
fn the_hedge_witch_heals_one_victim_per_game() {
    let (mut g, witch, t) = brewing(villager);
    assert_eq!(acting(&g), [witch]);
    for i in 0..8 {
        let v = view(&g, i);
        let told = v["prompt"].to_string().contains(&name(t));
        assert_eq!(told, i == witch, "seat {i} {v}");
    }
    brew(&mut g, witch, &format!("Heal {}", name(t)));
    assert!(dead(&g).is_empty());
    assert!(!public_log(&g).contains(&name(t)), "{}", public_log(&g));
    hunt(&mut g, t);
    let options = view(&g, witch)["options"].to_string();
    assert!(!options.contains("Heal") && options.contains("Poison"));
    brew(&mut g, witch, "Keep");
    assert_eq!(dead(&g), [t]);
}

#[test]
fn the_hedge_witch_may_save_herself_and_poison_on_the_same_night() {
    let (mut g, witch, _) = brewing(|g| seats(g, "hedge-witch")[0]);
    let t = villager(&g);
    let label = format!("Heal {} and poison {}", name(witch), name(t));
    brew(&mut g, witch, &label);
    assert_eq!(dead(&g), [t]);
    let next = seats(&g, "minion")[0];
    hunt(&mut g, next);
    let options = view(&g, witch)["options"].clone();
    assert_eq!(options.as_array().unwrap().len(), 1, "{options}");
}

#[test]
fn poison_adds_a_second_death_unless_the_guardian_is_watching() {
    let (mut g, witch, t) = brewing(villager);
    let other = seats(&g, "minion")[0];
    let (mut watched, guard) = (g.clone(), seats(&g, "guardian")[0]);
    brew(&mut g, witch, &format!("Poison {}", name(other)));
    let mut both = [t, other];
    both.sort();
    assert_eq!(dead(&g), both);
    watched["guards"] = json!([other]);
    assert!(guard != other);
    brew(&mut watched, witch, &format!("Poison {}", name(other)));
    assert_eq!(dead(&watched), [t]);
}

#[test]
fn the_hedge_witch_wakes_every_night_until_her_death_is_public() {
    // The quiet first night has no victim, yet she may still use her poison.
    let mut g = deal(&setup(&with(&["hedge-witch"]), "ultimate", &[]), 8, 7);
    let witch = seats(&g, "hedge-witch")[0];
    until(&mut g, "brew");
    assert_eq!(g["round"], 1);
    let options = view(&g, witch)["options"].to_string();
    assert!(!options.contains("Heal") && options.contains("Poison"));
    let (mut g, witch, _) = brewing(|g| seats(g, "hedge-witch")[0]);
    brew(&mut g, witch, "Keep");
    assert_eq!(dead(&g), [witch]);
    until(&mut g, "packVote");
    let t = villager(&g);
    agree(&mut g, &name(t));
    assert_ne!(g["step"], "brew");
}

fn spares(g: &Value) -> Vec<String> {
    serde_json::from_value(g["village"]["spares"].clone()).unwrap()
}
/// The first deal where the Changeling sits at the table and `f` holds.
fn swapping(f: impl Fn(&[String]) -> bool) -> (Value, usize) {
    let c = setup(&with(&["changeling", "cupid"]), "millers", &[]);
    (1..2000)
        .map(|seed| deal(&c, 8, seed))
        .find(|g| !seats(g, "changeling").is_empty() && f(&spares(g)))
        .map(|g| {
            let i = seats(&g, "changeling")[0];
            (g, i)
        })
        .unwrap()
}

#[test]
fn a_changeling_adds_two_villagers_and_sets_two_cards_aside() {
    let roles = with(&["changeling", "cupid"]);
    let c = setup(&roles, "millers", &[]);
    let mut want: Vec<_> = roles.iter().map(|s| s.to_string()).collect();
    want.extend(["villager".into(), "villager".into()]);
    want.sort();
    for seed in 1..=60 {
        let g = deal(&c, 8, seed);
        assert_eq!(g["step"], "swap");
        let mut all = spares(&g);
        assert_eq!(all.len(), 2);
        all.extend((0..8).map(|i| g["players"][i]["role"].as_str().unwrap().to_owned()));
        all.sort();
        assert_eq!(all, want);
        assert_eq!(pending(&g).len(), 8);
        // Nobody has met their allies while the swap is still open.
        for i in 0..8 {
            assert!(!view(&g, i)["log"].to_string().contains("Known Evil"));
        }
    }
}

#[test]
fn the_changeling_may_keep_their_card_or_become_a_spare() {
    let (g, i) = swapping(|s| s.contains(&"seer".into()) && s.contains(&"villager".into()));
    assert_eq!(acting(&g), [i]);
    for seat in 0..8 {
        let told = view(&g, seat)["log"].to_string().contains("Seer");
        assert_eq!(told, seat == i);
    }
    let mut kept = g.clone();
    choose(&mut kept, i, "Stay the Changeling");
    sleep(&mut kept);
    assert_eq!(view(&kept, i)["role"], "changeling");
    assert_eq!(view(&kept, i)["side"], "good");
    let mut took = g.clone();
    choose(&mut took, i, "Become the Seer");
    sleep(&mut took);
    assert_eq!(view(&took, i)["role"], "seer");
    assert!(spares(&took).contains(&"changeling".into()));
    until(&mut took, "chosen");
    while !acting(&took).contains(&i) || took["phase"] == "hunt" && took["step"] != "chosen" {
        let at = pending(&took)[0];
        act(&mut took, at, 0).unwrap();
    }
    assert!(!public_log(&took).contains("Changeling"));
}

#[test]
fn two_spare_wolves_force_the_swap_and_the_new_pack_meets_afterwards() {
    let (mut g, i) = swapping(|s| s.iter().all(|r| r == "wolf"));
    let options = view(&g, i)["options"].clone();
    assert_eq!(options, json!(["Become the Wolf"]));
    everyone(&mut g, "");
    assert_eq!(seats(&g, "wolf"), [i]);
    assert_eq!(view(&g, i)["side"], "evil");
    let minion = seats(&g, "minion")[0];
    assert!(view(&g, minion)["log"].to_string().contains(&name(i)));
    let (mut g, i) = swapping(|s| s.contains(&"wolf".into()) && s.contains(&"villager".into()));
    let old = seats(&g, "wolf")[0];
    choose(&mut g, i, "Become the Wolf");
    sleep(&mut g);
    assert!(view(&g, old)["log"].to_string().contains(&name(i)));
    until(&mut g, "packVote");
    let mut pack = [old, i];
    pack.sort();
    assert_eq!(acting(&g), pack);
}

#[test]
fn cards_left_aside_still_leave_their_night_steps_in_place() {
    let c = setup(
        &with(&["changeling", "cupid", "hedge-witch"]),
        "millers",
        &[],
    );
    for (role, step) in [
        ("cupid", "bond"),
        ("hedge-witch", "brew"),
        ("seer", "chosen"),
    ] {
        let mut g = (1..500)
            .map(|seed| deal(&c, 8, seed))
            .find(|g| spares(g).contains(&role.into()))
            .unwrap();
        let mut met = false;
        for _ in 0..200 {
            met |= g["step"] == step && acting(&g).is_empty();
            if met || g["step"] == "plurality" {
                break;
            }
            let i = pending(&g)[0];
            act(&mut g, i, 0).unwrap();
        }
        assert!(met, "{role} was missed");
    }
}

#[test]
fn new_werewolf_roles_are_offered_only_where_their_rules_exist() {
    let ids = ["hedge-witch", "changeling", "cupid"];
    let card = |c: &Value, id: &str| {
        let all = gambit_variants::catalog(c, 8).unwrap();
        let mut all = all.as_array().unwrap().clone().into_iter();
        all.find(|r| r["id"] == id)
    };
    for mode in MODES {
        for id in ids {
            assert_eq!(card(&preset(mode), id).is_some(), mode == "hunt");
        }
    }
    let classic: Value =
        serde_json::from_str(include_str!("../../../preview/variant-classic.json")).unwrap();
    assert!(card(&classic["hunt"], "cupid").is_none());
    // Ultimate has no such role, and one lone Wolf could end up set aside.
    let thief = with(&["changeling"]);
    let valid = |r: &[&str], e| gambit_variants::validate(&setup(r, e, &[]), 8);
    assert!(valid(&thief, "millers").is_ok());
    assert!(valid(&thief, "ultimate").is_err());
    let mut lone = thief;
    lone[7] = "villager";
    assert!(valid(&lone, "millers").is_err());
    assert!(valid(&with(&["cupid", "hedge-witch"]), "ultimate").is_ok());
}

/// Everyone who dies in one night is dead before anyone reacts to it.
#[test]
fn a_hunter_cannot_shoot_someone_poisoned_the_same_night() {
    for edition in ["ultimate", "millers"] {
        let roles = with(&["hedge-witch"]);
        let mut g = deal(&setup(&roles, edition, &[]), 8, 7);
        if edition == "ultimate" {
            until(&mut g, "floor");
        }
        let (hunter, seer) = (holder(&g, "hunter"), holder(&g, "seer"));
        until(&mut g, "packVote");
        hunt(&mut g, hunter);
        let witch = holder(&g, "hedge-witch");
        choose(&mut g, witch, &format!("Poison {}", name(seer)));
        until(&mut g, "lastShot");
        assert_eq!(g["step"], "lastShot", "{edition}");
        assert_eq!(g["players"][seer]["dead"], true, "{edition}");
        let menu = view(&g, hunter)["options"].to_string();
        assert!(!menu.contains(&name(seer)), "{edition}: {menu}");
    }
}

#[test]
fn a_dying_sheriff_cannot_name_someone_poisoned_the_same_night() {
    let roles = with(&["hedge-witch"]);
    let mut g = deal(&setup(&roles, "millers", &["sheriff"]), 8, 7);
    let (t, seer, minion) = (villager(&g), holder(&g, "seer"), holder(&g, "minion"));
    hunt(&mut g, minion);
    until(&mut g, "badge");
    everyone(&mut g, &name(t));
    hunt(&mut g, t);
    let witch = holder(&g, "hedge-witch");
    choose(&mut g, witch, &format!("Poison {}", name(seer)));
    until(&mut g, "successor");
    assert_eq!(g["step"], "successor");
    assert!(!view(&g, t)["options"].to_string().contains(&name(seer)));
}

#[test]
fn the_millers_seer_is_shown_the_card_and_the_ultimate_seer_only_a_side() {
    for (edition, text) in [("millers", "is the Hunter"), ("ultimate", "appears Good")] {
        let mut g = deal(&setup(&EIGHT, edition, &[]), 8, 7);
        let (seer, hunter) = (holder(&g, "seer"), holder(&g, "hunter"));
        for _ in 0..200 {
            if acting(&g).contains(&seer)
                && view(&g, seer)["options"]
                    .to_string()
                    .contains(&name(hunter))
            {
                break;
            }
            for i in pending(&g) {
                act(&mut g, i, 0).unwrap()
            }
        }
        choose(&mut g, seer, &name(hunter));
        until(
            &mut g,
            if edition == "millers" {
                "plurality"
            } else {
                "floor"
            },
        );
        let log = view(&g, seer)["log"].to_string();
        assert!(log.contains(&format!("{} {text}", name(hunter))), "{log}");
    }
}

#[test]
fn nobody_hears_that_a_guardian_saved_someone() {
    let (mut g, witch, t) = brewing(villager);
    g["guards"] = json!([t]);
    brew(&mut g, witch, "Keep");
    assert!(dead(&g).is_empty());
    let log = public_log(&g);
    assert!(
        !log.contains("Protection") && !log.contains(&name(t)),
        "{log}"
    );
}

#[test]
fn the_ultimate_sheriff_needs_a_second_and_more_than_half() {
    let mut g = deal(&setup(&EIGHT, "ultimate", &["sheriff"]), 8, 7);
    until(&mut g, "candidate");
    assert_eq!(g["step"], "candidate");
    choose(&mut g, 0, &name(2));
    assert!(pending(&g).iter().all(|&i| i != 0 && i != 2));
    choose(&mut g, 1, "Second");
    assert_eq!(g["step"], "install");
    // Four of eight is not more than half.
    for i in pending(&g) {
        act(&mut g, i, usize::from(i < 4)).unwrap()
    }
    assert!(view(&g, 0)["table"]["sheriff"].is_null());
    assert_eq!(g["step"], "candidate");
    assert!(!pending(&g).contains(&0), "one nomination each");
    choose(&mut g, 1, &name(2));
    choose(&mut g, 0, "Second");
    for i in pending(&g) {
        act(&mut g, i, usize::from(i < 5)).unwrap()
    }
    assert_eq!(view(&g, 0)["table"]["sheriff"], 2);
    // The day's own nominations start afresh.
    assert_eq!(g["step"], "floor");
    assert_eq!(pending(&g).len(), 8);
}

#[test]
fn a_dealt_minion_and_the_wolves_know_who_is_who() {
    let mut roles = EIGHT.to_vec();
    roles.push("villager");
    let g = deal(&setup(&roles, "ultimate", &[]), 9, 3);
    let minion = holder(&g, "minion");
    for w in seats(&g, "wolf") {
        let log = view(&g, w)["log"].to_string();
        assert!(
            log.contains(&format!("{} is the Minion", name(minion))),
            "{log}"
        );
    }
    assert!(!public_log(&g).contains("is the Minion"));
}

#[test]
fn parity_is_not_a_millers_victory() {
    let mut c = preset("hunt");
    c["edition"] = json!("millers");
    assert!(gambit_variants::validate(&c, 8).is_err());
}

#[test]
fn lovers_are_told_how_a_mixed_pair_wins_without_learning_that_they_are_one() {
    let mut g = deal(&setup(&with(&["cupid"]), "millers", &[]), 8, 7);
    until(&mut g, "bond");
    sleep(&mut g);
    let cupid = holder(&g, "cupid");
    act(&mut g, cupid, 0).unwrap();
    let pair = g["village"]["lovers"].as_array().unwrap().clone();
    for x in pair {
        let log = view(&g, x.as_u64().unwrap() as usize)["log"].to_string();
        assert!(log.contains("opposing sides"), "{log}");
    }
}

#[test]
fn one_live_table_clock_covers_hunt_and_investigation() {
    use gambit_variants::{close_table, enable_table, is_public, table_action};
    for n in 5..=8 {
        let mut g = deal(&preset("hunt"), n, 17);
        enable_table(&mut g).unwrap();
        let wolf = holder(&g, "wolf");
        let seer = holder(&g, "seer");
        let victim = holder(&g, "villager");
        assert_eq!(acting(&g), vec![seer]); // first night is peaceful
        close_table(&mut g).unwrap();
        assert_eq!(g["step"], "floor");
        close_table(&mut g).unwrap();
        assert_eq!(g["step"], "villageNight");
        assert!(!is_public(&g));
        assert_eq!(acting(&g).len(), 2);
        assert_eq!(pending(&g).len(), n);
        assert_eq!(view(&g, wolf)["prompt"], "Choose tonight’s victim");
        assert_eq!(view(&g, victim)["idle"], true);
        assert!(
            !view(&g, wolf)["character"]["ability"]
                .as_str()
                .unwrap()
                .contains("Agree")
        );
        for i in pending(&g) {
            let ix = if i == wolf || i == seer {
                let t = if i == wolf { victim } else { wolf };
                g["prompts"][i]["options"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .position(|o| o["target"] == t && o["action"] != "skip")
                    .unwrap()
            } else {
                0
            };
            table_action(&mut g, i, &json!({"type":"respond","choice":ix}), 1).unwrap();
        }
        // Even the last submission cannot end the night early.
        assert_eq!(g["step"], "villageNight");
        assert_eq!(view(&g, seer)["clues"], json!([]));
        assert_eq!(view(&g, victim)["players"][victim]["alive"], true);
        close_table(&mut g).unwrap();
        assert_eq!(g["step"], "floor");
        assert_eq!(view(&g, victim)["players"][victim]["alive"], false);
        assert_eq!(view(&g, seer)["clues"], json!([[wolf, true]]));
        assert_eq!(view(&g, seer)["impressions"], json!([wolf]));
        assert_eq!(view(&g, victim)["impressions"], json!([]));
        g["players"][seer]["dead"] = json!(true);
        if n >= 7 {
            close_table(&mut g).unwrap();
            assert_eq!(g["step"], "villageNight");
            assert_eq!(acting(&g), vec![wolf]);
            close_table(&mut g).unwrap();
            assert_eq!(g["step"], "floor");
        }
    }
}

#[test]
fn larger_tables_keep_independent_pack_consensus() {
    use gambit_variants::{close_table, enable_table};
    let mut g = deal(&preset("hunt"), 10, 25);
    enable_table(&mut g).unwrap();
    close_table(&mut g).unwrap();
    close_table(&mut g).unwrap();
    assert_eq!(g["step"], "packVote");
    assert_eq!(acting(&g).len(), 2);
    close_table(&mut g).unwrap();
    assert_eq!(g["step"], "packSettle");
    for seat in pending(&g) {
        assert_eq!(view(&g, seat)["nightStep"], 2);
    }
    close_table(&mut g).unwrap();
    assert_eq!(g["step"], "chosen");
    assert_eq!(view(&g, 0)["nightStep"], 3);
}
