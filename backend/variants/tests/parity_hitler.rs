//! Offices, a finite deck, executive powers, the tracker and the veto.
use gambit_variants::{act, recommend, view};
use serde_json::{Value, json};
mod common;
use common::*;

fn table(n: usize, seed: u32) -> Value {
    deal(&preset("election"), n, seed)
}
fn captain(g: &Value) -> usize {
    g["captain"].as_u64().unwrap() as usize
}
fn name(i: usize) -> String {
    names(10)[i].clone()
}
fn stack(g: &mut Value, top: [bool; 3]) {
    // Orders are drawn from the end. Swap so the deck keeps its composition.
    let deck = g["cabinet"]["deck"].as_array_mut().unwrap();
    let n = deck.len();
    for (k, want) in top.into_iter().enumerate() {
        let at = n - 1 - k;
        let from = (0..=at).rev().find(|&j| deck[j] == json!(want)).unwrap();
        deck.swap(at, from);
    }
}
fn elect(g: &mut Value, deputy: usize) {
    let c = captain(g);
    assert_eq!(g["step"], "ticket");
    choose(g, c, &name(deputy));
    everyone(g, "Yes");
}
/// Any legal deputy who is not the Usurper.
fn safe(g: &Value) -> usize {
    let options = view(g, captain(g))["options"].to_string();
    (0..g["players"].as_array().unwrap().len())
        .find(|&i| options.contains(&name(i)) && g["players"][i]["role"] != "usurper")
        .unwrap()
}
fn pass_order(g: &mut Value, quiet: bool) {
    stack(g, [quiet; 3]);
    let d = safe(g);
    elect(g, d);
    assert_eq!(g["step"], "discardOrder");
    let c = captain(g);
    act(g, c, 0).unwrap();
    act(g, d, 0).unwrap();
}
fn reject(g: &mut Value) {
    let (c, d) = (captain(g), safe(g));
    choose(g, c, &name(d));
    everyone(g, "No");
}

#[test]
fn parties_and_the_deck_match_the_published_counts() {
    for (n, evil) in [(5, 2), (6, 2), (7, 3), (8, 3), (9, 4), (10, 4)] {
        let g = table(n, 8);
        let count = g["players"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|p| p["evil"] == true)
            .count();
        assert_eq!(count, evil, "{n} seats");
        let deck = g["cabinet"]["deck"].as_array().unwrap();
        assert_eq!(deck.len(), 17);
        assert_eq!(deck.iter().filter(|q| **q == json!(true)).count(), 11);
    }
}

#[test]
fn the_usurper_knows_allies_only_at_small_tables() {
    for n in 5..=10 {
        let g = table(n, 8);
        let u = holder(&g, "usurper");
        assert_eq!(
            view(&g, u)["log"].to_string().contains("Known Evil"),
            n <= 6
        );
        let ally = seat_where(&g, |p| p["evil"] == true && p["role"] != "usurper");
        let line = format!("{} is the Usurper", name(u));
        assert!(view(&g, ally)["log"].to_string().contains(&line));
        assert!(!public_log(&g).contains(&line));
    }
}

#[test]
fn the_usurper_must_be_elected_deputy_after_three_quiet_orders() {
    // Seed 241022102 used to end when the Usurper became captain.
    let mut g = table(8, 241_022_102);
    let u = holder(&g, "usurper");
    g["enacted"] = json!([0, 3]);
    g["cabinet"]["rotation"] = json!(u);
    while captain(&g) != u {
        reject(&mut g);
        g["cabinet"]["failures"] = json!(0);
        if g["winner"].is_string() {
            panic!("ended early")
        }
    }
    let d = safe(&g);
    elect(&mut g, d);
    assert!(g["winner"].is_null(), "a captain Usurper does not win");
    assert!(public_log(&g).contains("is not the Usurper"));
    for (quiet, wins) in [(2, false), (3, true)] {
        let mut g = table(8, 5);
        let u = holder(&g, "usurper");
        if captain(&g) == u {
            reject(&mut g)
        }
        g["enacted"] = json!([0, quiet]);
        elect(&mut g, u);
        assert_eq!(g["winner"] == "evil", wins);
    }
}

#[test]
fn term_limits_follow_the_last_elected_government() {
    let mut g = table(8, 5);
    let c = captain(&g);
    let d = safe(&g);
    stack(&mut g, [false; 3]);
    elect(&mut g, d);
    act(&mut g, c, 0).unwrap();
    act(&mut g, d, 0).unwrap();
    let options = view(&g, captain(&g))["options"].to_string();
    assert!(!options.contains(&name(c)) && (captain(&g) == d || !options.contains(&name(d))));
    // A rejected ticket changes nothing.
    reject(&mut g);
    let options = view(&g, captain(&g))["options"].to_string();
    assert!(!options.contains(&name(c)));
    // With five alive only the last deputy is barred.
    let mut g = table(5, 5);
    let c = captain(&g);
    pass_order(&mut g, false);
    assert!(
        view(&g, captain(&g))["options"]
            .to_string()
            .contains(&name(c))
    );
}

#[test]
fn a_third_failed_government_enacts_the_top_order_without_a_power() {
    let mut g = table(8, 5);
    pass_order(&mut g, false);
    g["enacted"] = json!([1, 1]);
    stack(&mut g, [true, false, false]);
    for _ in 0..3 {
        reject(&mut g);
    }
    assert_eq!(g["enacted"], json!([1, 2]));
    assert_eq!(g["step"], "ticket", "no investigation follows");
    assert_eq!(view(&g, 0)["table"]["failures"], 0);
    assert!(
        view(&g, 0)["table"]["officials"].is_null(),
        "term limits are forgotten"
    );
}

#[test]
fn powers_follow_the_table_size() {
    // The rulebook prints this table only as a picture of each board.
    let small = ["", "", "peek", "execute", "execute"];
    let medium = ["", "investigate", "special", "execute", "execute"];
    let large = [
        "investigate",
        "investigate",
        "special",
        "execute",
        "execute",
    ];
    for (n, steps) in [
        (5, small),
        (6, small),
        (7, medium),
        (8, medium),
        (9, large),
        (10, large),
    ] {
        for (k, want) in steps.iter().enumerate() {
            let mut g = table(n, 5);
            g["enacted"] = json!([0, k]);
            let c = captain(&g);
            pass_order(&mut g, true);
            if ["", "peek"].contains(want) {
                assert_eq!(g["step"], "ticket");
                let told = view(&g, c)["log"].to_string().contains("next three orders");
                assert_eq!(told, *want == "peek");
                continue;
            }
            assert_eq!(
                (g["step"].as_str().unwrap(), pending(&g)),
                ("executive", vec![c])
            );
            let action = g["prompts"][c]["options"][0]["action"].clone();
            assert_eq!(action, *want, "{n} seats, order {}", k + 1);
        }
    }
}

#[test]
fn an_investigation_is_private_and_never_repeats() {
    let mut g = table(9, 5);
    let c = captain(&g);
    pass_order(&mut g, true);
    let u = holder(&g, "usurper");
    let t = if u == c { (c + 1) % 9 } else { u };
    choose(&mut g, c, &name(t));
    let side = if g["players"][t]["evil"] == true {
        "Evil"
    } else {
        "Good"
    };
    let line = format!("{} is {side}", name(t));
    for i in 0..9 {
        assert_eq!(view(&g, i)["log"].to_string().contains(&line), i == c);
    }
    assert_eq!(g["cabinet"]["inspected"], json!([t]));
}

#[test]
fn a_special_election_returns_to_the_regular_rotation() {
    let mut g = table(7, 5);
    g["enacted"] = json!([0, 2]);
    let c = captain(&g);
    pass_order(&mut g, true);
    let t = (c + 4) % 7;
    choose(&mut g, c, &name(t));
    assert_eq!(captain(&g), t);
    reject(&mut g);
    assert_eq!(captain(&g), (c + 1) % 7);
}

#[test]
fn executing_the_usurper_wins_for_good() {
    let mut g = table(7, 5);
    if g["players"][captain(&g)]["role"] == "usurper" {
        reject(&mut g)
    }
    g["enacted"] = json!([0, 3]);
    let c = captain(&g);
    pass_order(&mut g, true);
    let u = holder(&g, "usurper");
    let other = (0..7).find(|&i| i != c && i != u).unwrap();
    let mut missed = g.clone();
    choose(&mut g, c, &name(u));
    assert_eq!(g["winner"], "good");
    choose(&mut missed, c, &name(other));
    assert!(missed["winner"].is_null());
    // The dead are not named by party.
    let v = view(&missed, (other + 1) % 7);
    assert!(v["players"][other].get("role").is_none());
}

#[test]
fn a_veto_needs_five_quiet_orders_and_both_officials() {
    let mut g = table(8, 5);
    stack(&mut g, [true, true, true]);
    let d = safe(&g);
    elect(&mut g, d);
    let c = captain(&g);
    act(&mut g, c, 0).unwrap();
    assert!(!view(&g, d)["options"].to_string().contains("veto"));
    let mut g = table(8, 5);
    g["enacted"] = json!([0, 5]);
    stack(&mut g, [true, true, true]);
    let (c, d) = (captain(&g), safe(&g));
    elect(&mut g, d);
    act(&mut g, c, 0).unwrap();
    choose(&mut g, d, "veto");
    let mut refused = g.clone();
    choose(&mut g, c, "Agree");
    assert_eq!(g["enacted"], json!([0, 5]));
    assert_eq!(view(&g, 0)["table"]["failures"], 1);
    choose(&mut refused, c, "Refuse");
    assert!(!view(&refused, d)["options"].to_string().contains("veto"));
    act(&mut refused, d, 0).unwrap();
    assert_eq!(refused["winner"], "evil");
}

#[test]
fn orders_come_from_one_finite_deck() {
    for seed in 1..=20 {
        let mut g = table(8, seed);
        while let Some(&i) = pending(&g).first() {
            let c = &g["cabinet"];
            let mut all = [c["deck"].clone(), c["discard"].clone(), g["order"].clone()]
                .iter()
                .flat_map(|v| v.as_array().unwrap().clone())
                .map(|q| usize::from(q == json!(true)))
                .collect::<Vec<_>>();
            for (k, n) in g["enacted"].as_array().unwrap().iter().enumerate() {
                all.extend(std::iter::repeat_n(k, n.as_u64().unwrap() as usize));
            }
            assert_eq!((all.len(), all.iter().sum::<usize>()), (17, 11));
            for seat in 0..8 {
                let v = view(&g, seat);
                assert!(v["table"]["deck"].is_u64() && v["table"]["discard"].is_u64());
            }
            let pick = recommend(&g, i);
            act(&mut g, i, pick).unwrap();
        }
    }
}

#[test]
fn drawn_orders_are_private_to_the_two_officials() {
    let mut g = table(8, 5);
    stack(&mut g, [true, false, true]);
    let (c, d) = (captain(&g), safe(&g));
    elect(&mut g, d);
    choose(&mut g, c, "Quiet");
    for i in 0..8 {
        let log = view(&g, i)["log"].to_string();
        assert_eq!(log.contains("You drew"), i == c);
        assert_eq!(log.contains("You received"), i == d);
    }
    assert!(!public_log(&g).contains("drew"));
}
