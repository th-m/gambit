//! Hidden trial cards, accusations, the Conspiracy and one shared night kill.
use gambit_variants::{act, autoplay, view};
use serde_json::{Value, json};
mod common;
use common::*;

fn table(n: usize, seed: u32) -> Value {
    deal(&preset("hearing"), n, seed)
}
fn trials(g: &Value, i: usize) -> Vec<(String, bool)> {
    g["tryal"]["trials"][i]
        .as_array()
        .unwrap()
        .iter()
        .map(|t| (t["kind"].as_str().unwrap().into(), t["up"] == true))
        .collect()
}
/// Deal explicit trial cards: `w`, `c` or `s` for each card of each seat.
fn set_trials(g: &mut Value, hands: &[&str]) {
    for (i, h) in hands.iter().enumerate() {
        g["tryal"]["trials"][i] = h
            .chars()
            .map(|c| json!({"kind": match c {'w'=>"witch",'c'=>"constable",_=>"safe"}, "up":false}))
            .collect();
        g["players"][i]["evil"] = json!(h.contains('w'));
        g["players"][i]["clues"] = json!([]);
        // No town power unless a test asks for one.
        g["players"][i]["role"] = json!("villager");
    }
}
fn card_id(g: &Value, effect: &str) -> usize {
    let mut base = 0;
    for c in g["cfg"]["cards"]["deck"].as_array().unwrap() {
        if c["effect"] == effect {
            return base;
        }
        base += c["copies"].as_u64().unwrap() as usize;
    }
    panic!("no {effect}")
}
fn card_named(g: &Value, name: &str) -> usize {
    let mut base = 0;
    for c in g["cfg"]["cards"]["deck"].as_array().unwrap() {
        if c["name"] == name {
            return base;
        }
        base += c["copies"].as_u64().unwrap() as usize;
    }
    panic!("no {name}")
}
/// Put a card on top of the deck, wherever it was.
fn stack(g: &mut Value, id: usize) {
    take(g, id);
    g["deck"].as_array_mut().unwrap().push(json!(id));
}
fn take(g: &mut Value, id: usize) {
    let drop = |v: &mut Value| v.as_array_mut().unwrap().retain(|k| *k != json!(id));
    drop(&mut g["deck"]);
    drop(&mut g["discard"]);
    for p in g["players"].as_array_mut().unwrap() {
        drop(&mut p["hand"]);
        drop(&mut p["gear"]);
    }
}
fn give(g: &mut Value, i: usize, id: usize) {
    take(g, id);
    g["players"][i]["hand"]
        .as_array_mut()
        .unwrap()
        .push(json!(id));
}
fn dawn(g: &mut Value, target: &str) {
    assert_eq!(g["step"], "tryalDawn");
    agree(g, target);
    assert_eq!(g["step"], "tryalMenu");
}

#[test]
fn trial_cards_follow_the_published_counts() {
    for (n, each, witches) in [
        (5, 5, 1),
        (6, 5, 2),
        (7, 5, 2),
        (8, 4, 2),
        (9, 4, 2),
        (10, 3, 2),
    ] {
        for seed in 1..=20 {
            let g = table(n, seed);
            let all: Vec<_> = (0..n).flat_map(|i| trials(&g, i)).collect();
            assert_eq!(all.len(), n * each);
            assert_eq!(all.iter().filter(|t| t.0 == "witch").count(), witches);
            assert_eq!(all.iter().filter(|t| t.0 == "constable").count(), 1);
            for i in 0..n {
                assert_eq!(trials(&g, i).len(), each);
                assert_eq!(
                    g["players"][i]["evil"] == true,
                    trials(&g, i).iter().any(|t| t.0 == "witch")
                );
            }
        }
    }
    let deck = preset("hearing")["cards"]["deck"].clone();
    let total: u64 = deck
        .as_array()
        .unwrap()
        .iter()
        .map(|c| c["copies"].as_u64().unwrap())
        .sum();
    assert_eq!(total, 59);
}

#[test]
fn the_reported_dead_end_now_reaches_a_result() {
    // Seed 894520007 could never end once the Nightbinder died.
    for n in 5..=10 {
        let r = autoplay(&preset("hearing"), names(n), 894_520_007).unwrap();
        assert_eq!(r["stalled"], false);
        assert_ne!(r["winner"], "draw");
    }
}

#[test]
fn the_night_kill_survives_the_death_of_one_witch() {
    let mut g = table(8, 3);
    set_trials(
        &mut g,
        &[
            "wsss", "wsss", "csss", "ssss", "ssss", "ssss", "ssss", "ssss",
        ],
    );
    // Reopen dawn for the new coven through a save edited before any answer.
    reopen_dawn(&mut g, &[0, 1]);
    dawn(&mut g, "Dara");
    // One witch is hanged. The other still hunts alone.
    g["players"][0]["dead"] = json!(true);
    for t in g["tryal"]["trials"][0].as_array_mut().unwrap() {
        t["up"] = json!(true);
    }
    let night = card_id(&g, "night");
    stack(&mut g, night);
    choose(&mut g, 3, "Draw two cards");
    assert_eq!(g["step"], "tryalCoven");
    assert_eq!(acting(&g), [1]);
    agree(&mut g, "Eli");
    assert_eq!(g["step"], "tryalGuard");
    choose(&mut g, 2, "Finn");
    sleep(&mut g);
    everyone(&mut g, "Stay silent");
    assert_eq!(g["players"][4]["dead"], true);
    assert!(g["winner"].is_null());
}
fn reopen_dawn(g: &mut Value, coven: &[usize]) {
    let sample = g["prompts"]
        .as_array()
        .unwrap()
        .iter()
        .find(|p| p["options"].as_array().unwrap().len() > 1)
        .unwrap()
        .clone();
    for i in 0..g["players"].as_array().unwrap().len() {
        g["prompts"][i] = if coven.contains(&i) {
            sample.clone()
        } else {
            json!({"title":"","options":[],"answer":null})
        };
    }
}

#[test]
fn witches_must_agree_and_the_constable_saves_their_target() {
    let mut g = table(8, 3);
    set_trials(
        &mut g,
        &[
            "wsss", "wsss", "csss", "ssss", "ssss", "ssss", "ssss", "ssss",
        ],
    );
    reopen_dawn(&mut g, &[0, 1]);
    choose(&mut g, 0, "Dara");
    choose(&mut g, 1, "Eli");
    assert_eq!(g["step"], "tryalDawnSettle", "a split asks once more");
    everyone_acting(&mut g, "Dara");
    assert_eq!(g["step"], "tryalMenu");
    let night = card_id(&g, "night");
    stack(&mut g, night);
    choose(&mut g, 3, "Draw two cards");
    agree(&mut g, "Eli");
    // The holder of the Constable card protects, but never themself.
    assert_eq!(acting(&g), [2]);
    assert!(!view(&g, 2)["options"].to_string().contains("Cy"));
    choose(&mut g, 2, "Eli");
    sleep(&mut g);
    everyone(&mut g, "Stay silent");
    assert_eq!(g["players"][4]["dead"], false);
    // The interrupted turn resumes with the same player.
    assert_eq!(g["tryal"]["seat"], 4);
    assert_eq!(g["round"], 2);
}

#[test]
fn a_confession_reveals_a_card_and_survives_the_night() {
    let mut g = table(8, 3);
    set_trials(
        &mut g,
        &[
            "wsss", "wsss", "csss", "ssss", "ssss", "ssss", "ssss", "ssss",
        ],
    );
    reopen_dawn(&mut g, &[0, 1]);
    dawn(&mut g, "Dara");
    let night = card_id(&g, "night");
    stack(&mut g, night);
    choose(&mut g, 3, "Draw two cards");
    agree(&mut g, "Eli");
    choose(&mut g, 2, "Finn");
    sleep(&mut g);
    choose(&mut g, 4, "Reveal Not a Witch");
    everyone(&mut g, "Stay silent");
    assert_eq!(g["players"][4]["dead"], false);
    assert_eq!(trials(&g, 4).iter().filter(|t| t.1).count(), 1);
}

#[test]
fn seven_accusations_reveal_one_card_and_only_the_last_witch_card_kills() {
    let mut g = table(8, 3);
    // Seat 3 has both Witch cards in one hand.
    set_trials(
        &mut g,
        &[
            "ssss", "ssss", "csss", "wwss", "ssss", "ssss", "ssss", "ssss",
        ],
    );
    reopen_dawn(&mut g, &[3]);
    dawn(&mut g, "Ada");
    let star = card_named(&g, "Star witness");
    give(&mut g, 0, star);
    g["prompts"][0]["options"] = json!([
        {"label":"Star witness → Dara","action":"accuse","target":3,"card":star}
    ]);
    choose(&mut g, 0, "Star witness");
    assert_eq!(g["step"], "tryalExpose");
    // The accuser picks blind. No label says what a card is.
    let shown = view(&g, 0)["options"].to_string();
    assert!(!shown.contains("Witch") && !shown.contains("Constable"));
    act(&mut g, 0, 0).unwrap();
    assert_eq!(
        g["players"][3]["dead"], false,
        "a second Witch card remains"
    );
    assert!(public_log(&g).contains("another Witch card"));
    assert!(g["tryal"]["red"][3].as_array().unwrap().is_empty());
    assert!(g["winner"].is_null());
    g["tryal"]["red"][3] = json!([star]);
    g["discard"]
        .as_array_mut()
        .unwrap()
        .retain(|k| *k != json!(star));
    let one = card_named(&g, "Whispered suspicion");
    give(&mut g, 0, one);
    g["prompts"][0]["options"] = json!([
        {"label":"Whispered suspicion → Dara","action":"accuse","target":3,"card":one}
    ]);
    choose(&mut g, 0, "Whispered");
    act(&mut g, 0, 0).unwrap();
    assert_eq!(g["winner"], "good");
    assert_eq!(g["reason"], "Every Witch card was revealed");
}

#[test]
fn the_conspiracy_moves_allegiance_and_the_constable() {
    let mut g = table(8, 3);
    set_trials(
        &mut g,
        &[
            "wsss", "wsss", "csss", "ssss", "ssss", "ssss", "ssss", "ssss",
        ],
    );
    // Leave one hidden card each so every choice is forced.
    for i in 0..8 {
        for k in 1..4 {
            g["tryal"]["trials"][i][k]["up"] = json!(true)
        }
    }
    reopen_dawn(&mut g, &[0, 1]);
    g["players"][7]["role"] = json!("unbound");
    // The Unbound ignores the Black Cat, so nobody is exposed here.
    dawn(&mut g, "Hugo");
    let c = card_id(&g, "conspiracy");
    stack(&mut g, c);
    choose(&mut g, 7, "Draw two cards");
    assert_eq!(g["step"], "tryalSwap");
    for i in pending(&g) {
        assert!(!view(&g, i)["options"].to_string().contains("Witch"));
        act(&mut g, i, 0).unwrap();
    }
    // Each card moved one seat. A former witch stays one for the whole game.
    let holds = |i: usize, k: &str| trials(&g, i).iter().any(|t| t.0 == k && !t.1);
    assert!(holds(7, "witch") && holds(0, "witch") && holds(1, "constable"));
    for i in [0, 1, 7] {
        assert_eq!(g["players"][i]["evil"], true);
        assert_eq!(view(&g, i)["identity"], "Witch");
    }
    assert_eq!(view(&g, 2)["identity"], "Townsperson");
    assert!(!public_log(&g).contains("now a Witch"));
}

#[test]
fn witches_win_only_when_no_townsperson_remains() {
    let mut g = table(5, 9);
    set_trials(&mut g, &["wssss", "cssss", "sssss", "sssss", "sssss"]);
    reopen_dawn(&mut g, &[0]);
    dawn(&mut g, "Ada");
    for i in 2..5 {
        g["players"][i]["dead"] = json!(true);
    }
    let night = card_id(&g, "night");
    stack(&mut g, night);
    choose(&mut g, 0, "Draw two cards");
    assert!(g["winner"].is_null(), "one townsperson still plays");
    agree(&mut g, "Beck");
    choose(&mut g, 1, "Ada");
    sleep(&mut g);
    everyone(&mut g, "Stay silent");
    assert_eq!(g["winner"], "evil");
    assert_eq!(g["winners"], json!([0]));
}

#[test]
fn trial_cards_stay_private_until_revealed() {
    for seed in 1..=10 {
        let mut g = table(8, seed);
        for _ in 0..80 {
            let Some(&i) = pending(&g).first() else { break };
            for seat in 0..8 {
                let v = view(&g, seat);
                let mine = v["trials"].as_array().unwrap();
                assert_eq!(mine.len(), trials(&g, seat).len());
                for (t, p) in v["players"].as_array().unwrap().iter().enumerate() {
                    assert!(p.get("trials").is_none() && p.get("side").is_none());
                    let up = trials(&g, t).iter().filter(|c| c.1).count();
                    assert_eq!(p["trialsShown"].as_array().unwrap().len(), up);
                }
                let knows = v["log"].to_string().contains("also a Witch");
                assert!(!knows || g["players"][seat]["evil"] == true);
            }
            let c = gambit_variants::recommend(&g, i);
            act(&mut g, i, c).unwrap();
        }
    }
}

#[test]
fn every_card_stays_in_exactly_one_place() {
    for seed in 1..=15 {
        let mut g = table(6, seed);
        while let Some(&i) = pending(&g).first() {
            let c = gambit_variants::recommend(&g, i);
            act(&mut g, i, c).unwrap();
            let mut ids: Vec<u64> = vec![];
            let mut add =
                |v: &Value| ids.extend(v.as_array().unwrap().iter().map(|k| k.as_u64().unwrap()));
            add(&g["deck"]);
            add(&g["discard"]);
            for k in ["red", "stocks"] {
                for pile in g["tryal"][k].as_array().unwrap() {
                    add(pile)
                }
            }
            for p in g["players"].as_array().unwrap() {
                add(&p["hand"]);
                add(&p["gear"]);
            }
            for e in g["errands"].as_array().into_iter().flatten() {
                add(&e["cards"])
            }
            ids.sort_unstable();
            let expected = if g["tryal"]["started"] == true {
                59
            } else {
                58
            };
            let total = ids.len();
            ids.dedup();
            assert_eq!(
                (ids.len(), total),
                (expected, expected),
                "seed {seed} at {}",
                g["step"]
            );
        }
    }
}

/// Seat 0 plays one named card on a target from a hand built for the test.
fn accuse(g: &mut Value, name: &str, action: &str, target: usize) {
    let id = card_named(g, name);
    give(g, 0, id);
    g["prompts"][0]["options"] =
        json!([{"label":"play","action":action,"target":target,"card":id}]);
    act(g, 0, 0).unwrap();
}
fn town(roles: &[(usize, &str)]) -> Value {
    let mut g = table(8, 3);
    set_trials(
        &mut g,
        &[
            "ssss", "ssss", "csss", "ssss", "ssss", "ssss", "wsss", "wsss",
        ],
    );
    for (i, r) in roles {
        g["players"][*i]["role"] = json!(r);
    }
    reopen_dawn(&mut g, &[6, 7]);
    dawn(&mut g, "Ada");
    g
}
fn evidence(g: &mut Value, target: usize, points: usize) {
    let first = card_named(g, "Whispered suspicion");
    for k in 0..points {
        take(g, first + 10 + k);
        g["tryal"]["red"][target]
            .as_array_mut()
            .unwrap()
            .push(json!(first + 10 + k));
    }
}

#[test]
fn accusation_thresholds_follow_each_character() {
    // The Stonewall needs eight.
    let mut g = town(&[(1, "stonewall")]);
    accuse(&mut g, "Star witness", "accuse", 1);
    assert_eq!(g["step"], "tryalMenu");
    accuse(&mut g, "Whispered suspicion", "accuse", 1);
    assert_eq!(g["step"], "tryalExpose");
    // The Magistrate accuses at six, or seven against the Stonewall.
    for (role, points) in [("villager", 5), ("stonewall", 6)] {
        let mut g = town(&[(0, "magistrate"), (1, role)]);
        evidence(&mut g, 1, points - 1);
        accuse(&mut g, "Whispered suspicion", "accuse", 1);
        assert_eq!(g["step"], "tryalMenu");
        accuse(&mut g, "Whispered suspicion", "accuse", 1);
        assert_eq!(g["step"], "tryalExpose");
    }
    // Sworn evidence is worth one against the Barrister.
    let mut g = town(&[(1, "barrister")]);
    evidence(&mut g, 1, 4);
    accuse(&mut g, "Sworn evidence", "accuse", 1);
    assert_eq!(view(&g, 0)["players"][1]["accusations"], 5);
    assert_eq!(g["step"], "tryalMenu");
    // The Examiner turns an alibi into seven.
    let mut g = town(&[(0, "examiner")]);
    accuse(&mut g, "Alibi", "testify", 1);
    assert_eq!(g["step"], "tryalExpose");
    // Good standing doubles the total.
    let mut g = town(&[]);
    accuse(&mut g, "Good standing", "piety", 1);
    accuse(&mut g, "Star witness", "accuse", 1);
    assert_eq!(g["step"], "tryalMenu");
}

#[test]
fn an_alibi_removes_three_accusations() {
    let mut g = town(&[]);
    evidence(&mut g, 1, 5);
    accuse(&mut g, "Alibi", "alibi", 1);
    assert_eq!(view(&g, 0)["players"][1]["accusations"], 2);
}

#[test]
fn reveals_trigger_the_deflector_and_the_gallery_clerk() {
    let mut g = town(&[(0, "deflector"), (4, "gallery-clerk")]);
    evidence(&mut g, 0, 4);
    let before = g["players"][4]["hand"].as_array().unwrap().len();
    accuse(&mut g, "Star witness", "accuse", 1);
    choose(&mut g, 0, "Trial card 2");
    assert_eq!(view(&g, 0)["players"][0]["accusations"], 0);
    assert_eq!(
        g["players"][4]["hand"].as_array().unwrap().len(),
        before + 1
    );
}

#[test]
fn the_estate_keeper_inherits_and_the_salvager_keeps_half() {
    let mut g = town(&[(4, "estate-keeper"), (3, "salvager")]);
    for k in 1..4 {
        g["tryal"]["trials"][1][k]["up"] = json!(true);
    }
    let had = g["players"][1]["hand"].as_array().unwrap().len();
    assert_eq!(had, 3);
    accuse(&mut g, "Star witness", "accuse", 1);
    choose(&mut g, 0, "Trial card 1");
    assert_eq!(g["players"][1]["dead"], true);
    let before = g["players"][4]["hand"].as_array().unwrap().len();
    for _ in 0..3 {
        assert_eq!(pending(&g), [4]);
        act(&mut g, 4, 1).unwrap();
    }
    assert_eq!(
        g["players"][4]["hand"].as_array().unwrap().len(),
        before + 3
    );
    assert_eq!(g["step"], "tryalMenu", "the accuser’s turn resumes");
    // Three known cards, none of them the Bonfire itself.
    let first = card_named(&g, "Whispered suspicion") + 20;
    g["players"][3]["hand"] = json!([]);
    (first..first + 3).for_each(|id| give(&mut g, 3, id));
    accuse(&mut g, "Bonfire", "arson", 3);
    assert_eq!(g["players"][3]["hand"].as_array().unwrap().len(), 2);
    accuse(&mut g, "Bonfire", "arson", 2);
    assert!(g["players"][2]["hand"].as_array().unwrap().is_empty());
}

#[test]
fn bound_fates_fall_together_and_the_echo_copies_its_right() {
    let mut g = town(&[(2, "echo"), (1, "stonewall")]);
    // The Echo borrows the Stonewall’s threshold from its right.
    accuse(&mut g, "Star witness", "accuse", 2);
    assert_eq!(g["step"], "tryalMenu");
    let bond = card_named(&g, "Bound fates");
    for (i, id) in [(4, bond), (5, bond + 1)] {
        take(&mut g, id);
        g["players"][i]["gear"] = json!([id]);
    }
    for k in 1..4 {
        g["tryal"]["trials"][4][k]["up"] = json!(true);
    }
    accuse(&mut g, "Star witness", "accuse", 4);
    choose(&mut g, 0, "Trial card 1");
    assert_eq!(g["players"][4]["dead"], true);
    assert_eq!(g["players"][5]["dead"], true);
}

// ---- Corrections from the independent rulebook audit ----
#[test]
fn the_protected_player_is_named_before_anyone_confesses() {
    let mut g = town(&[]);
    let night = card_id(&g, "night");
    stack(&mut g, night);
    choose(&mut g, 0, "Draw two");
    agree(&mut g, "Beck");
    assert_eq!(g["step"], "tryalGuard");
    choose(&mut g, 2, "Beck");
    sleep(&mut g);
    assert_eq!(g["step"], "tryalConfess");
    assert!(public_log(&g).contains("The Constable protects Beck."));
}
#[test]
fn the_magistrates_discount_needs_an_accusation() {
    let mut g = town(&[(0, "magistrate")]);
    evidence(&mut g, 2, 6);
    accuse(&mut g, "Forced gift", "robbery", 1);
    choose(&mut g, 0, "Cy");
    assert_eq!(g["step"], "tryalMenu");

    let mut g = town(&[(0, "magistrate")]);
    evidence(&mut g, 2, 6);
    let house = card_named(&g, "Safe house");
    take(&mut g, house);
    g["players"][2]["gear"] = json!([house]);
    accuse(&mut g, "Lifted ward", "curse", 2000 + house);
    assert_eq!(g["step"], "tryalMenu");

    let mut g = town(&[(0, "magistrate")]);
    evidence(&mut g, 2, 5);
    accuse(&mut g, "Whispered suspicion", "accuse", 2);
    assert_eq!(g["step"], "tryalExpose");
}
#[test]
fn the_estate_keeper_and_echo_take_turns() {
    let mut g = town(&[(4, "estate-keeper"), (5, "echo")]);
    let first = card_named(&g, "Whispered suspicion") + 20;
    g["players"][1]["hand"] = json!([]);
    for k in 0..6 {
        give(&mut g, 1, first + k)
    }
    for k in 1..4 {
        g["tryal"]["trials"][1][k]["up"] = json!(true)
    }
    accuse(&mut g, "Star witness", "accuse", 1);
    choose(&mut g, 0, "Trial card 1");
    let mut order = vec![];
    while g["step"] == "tryalEstate" {
        let i = pending(&g)[0];
        assert_eq!(pending(&g).len(), 1);
        order.push(i);
        act(&mut g, i, 1).unwrap();
    }
    assert_eq!(order, [4, 5, 4, 5, 4, 5]);

    // Leaving the rest hands it to the other heir.
    let mut g = town(&[(4, "estate-keeper"), (5, "echo")]);
    g["players"][1]["hand"] = json!([]);
    for k in 0..4 {
        give(&mut g, 1, first + k)
    }
    for k in 1..4 {
        g["tryal"]["trials"][1][k]["up"] = json!(true)
    }
    accuse(&mut g, "Star witness", "accuse", 1);
    choose(&mut g, 0, "Trial card 1");
    choose(&mut g, 4, "Leave the rest");
    for _ in 0..3 {
        assert_eq!(pending(&g), [5]);
        act(&mut g, 5, 1).unwrap();
    }
    assert_ne!(g["step"], "tryalEstate");
}
#[test]
fn accusations_are_counted_again_when_a_shield_dies() {
    let mut g = town(&[(1, "barrister"), (2, "echo")]);
    let sworn = card_named(&g, "Sworn evidence");
    for k in 0..3 {
        take(&mut g, sworn + k);
        g["tryal"]["red"][2]
            .as_array_mut()
            .unwrap()
            .push(json!(sworn + k));
    }
    for k in 1..4 {
        g["tryal"]["trials"][1][k]["up"] = json!(true)
    }
    assert_eq!(view(&g, 0)["players"][2]["accusations"], 3);
    accuse(&mut g, "Star witness", "accuse", 1);
    choose(&mut g, 0, "Trial card 1");
    assert_eq!(g["step"], "tryalExpose");
    choose(&mut g, 0, "Trial card 1 of Cy");
    assert_eq!(view(&g, 0)["players"][2]["accusations"], 0);
}
#[test]
fn the_recycler_can_take_two_cards_of_one_name() {
    let mut g = town(&[(0, "recycler")]);
    let first = card_named(&g, "Whispered suspicion") + 20;
    for k in 0..5 {
        take(&mut g, first + k);
        g["discard"].as_array_mut().unwrap().push(json!(first + k));
    }
    accuse(&mut g, "Stocks", "stocks", 1);
    let before = g["players"][0]["hand"].as_array().unwrap().len();
    choose(&mut g, 0, "Recover two");
    choose(&mut g, 0, "Whispered suspicion");
    choose(&mut g, 0, "Whispered suspicion");
    assert_eq!(
        g["players"][0]["hand"].as_array().unwrap().len(),
        before + 2
    );
}
#[test]
fn drawing_powers_add_the_right_number_of_cards() {
    let named = |g: &Value, name: &str, k: usize| card_named(g, name) + k;
    let size = |g: &Value, i: usize| g["players"][i]["hand"].as_array().unwrap().len();
    // The Inkreader draws one more for each of their own revealed cards.
    for shown in 0..3 {
        let mut g = town(&[(0, "inkreader")]);
        for k in 0..shown {
            g["tryal"]["trials"][0][k]["up"] = json!(true)
        }
        for k in 0..6 {
            let id = named(&g, "Whispered suspicion", 20 + k);
            stack(&mut g, id)
        }
        let before = size(&g, 0);
        choose(&mut g, 0, "Draw two");
        assert_eq!(size(&g, 0), before + 2 + shown);
    }
    // The Twin Scribe earns a third card only when both are accusations.
    for (both, want) in [(true, 3), (false, 2)] {
        let mut g = town(&[(0, "twin-scribe")]);
        let top = if both {
            named(&g, "Whispered suspicion", 21)
        } else {
            card_id(&g, "stocks")
        };
        for id in [
            named(&g, "Whispered suspicion", 23),
            named(&g, "Whispered suspicion", 22),
            top,
        ] {
            stack(&mut g, id)
        }
        let before = size(&g, 0);
        choose(&mut g, 0, "Draw two");
        assert_eq!(size(&g, 0), before + want, "{both}");
    }
}
#[test]
fn the_augur_reads_the_deck_alone_and_sets_the_next_draws() {
    let mut g = town(&[(0, "augur")]);
    let top = card_named(&g, "Whispered suspicion") + 20;
    stack(&mut g, top);
    choose(&mut g, 0, "Look through");
    let told = |g: &Value, i: usize| view(g, i)["log"].to_string().contains("deck from the top");
    assert!(told(&g, 0));
    assert!((1..8).all(|i| !told(&g, i)));
    choose(&mut g, 0, "Stocks");
    choose(&mut g, 0, "Keep the rest");
    // Two copies share the name, and either one satisfies the choice.
    let last = g["deck"].as_array().unwrap().last().unwrap().clone();
    let stocks = card_id(&g, "stocks");
    assert!([json!(stocks), json!(stocks + 1)].contains(&last));
    // Only once per game.
    assert!(!view(&g, 0)["options"].to_string().contains("Look through"));
}
#[test]
fn the_augur_may_put_the_whole_deck_in_any_order() {
    let mut g = town(&[(0, "augur")]);
    choose(&mut g, 0, "Look through");
    let before = g["deck"].as_array().unwrap().clone();
    let mut wanted = vec![];
    // Take the last name offered every time, which no single rule produces.
    for k in 0..before.len() {
        let options = view(&g, 0)["options"].as_array().unwrap().clone();
        let lifts: Vec<_> = (1..options.len())
            .filter(|&i| !options[i].as_str().unwrap().contains("bottom"))
            .collect();
        if g["step"] != "tryalForesee" {
            assert_eq!(k, before.len() - 1, "only the last card places itself");
            break;
        }
        let at = *lifts.last().unwrap();
        wanted.push(options[at].clone());
        act(&mut g, 0, at).unwrap();
    }
    let deck = g["deck"].as_array().unwrap();
    let sorted = |v: &[Value]| {
        let mut v: Vec<_> = v.iter().map(|x| x.as_u64().unwrap()).collect();
        v.sort();
        v
    };
    assert_eq!(sorted(deck), sorted(&before), "no card is lost");
    let mut names = vec![];
    for c in g["cfg"]["cards"]["deck"].as_array().unwrap() {
        for _ in 0..c["copies"].as_u64().unwrap() {
            names.push(c["name"].clone())
        }
    }
    let order: Vec<_> = deck
        .iter()
        .rev()
        .map(|id| names[id.as_u64().unwrap() as usize].clone())
        .collect();
    assert_eq!(order[..wanted.len()], wanted[..]);
}
#[test]
fn the_augur_can_bury_the_night_card() {
    let mut g = town(&[(0, "augur")]);
    let (night, plot) = (card_id(&g, "night"), card_id(&g, "conspiracy"));
    stack(&mut g, night);
    choose(&mut g, 0, "Look through");
    choose(&mut g, 0, "Night to the bottom");
    assert_eq!(g["deck"][0], night);
    if g["deck"].as_array().unwrap().contains(&json!(plot)) {
        choose(&mut g, 0, "Conspiracy to the bottom");
        assert_eq!(
            (&g["deck"][0], &g["deck"][1]),
            (&json!(night), &json!(plot))
        );
    }
    assert!(!view(&g, 0)["options"].to_string().contains("Night"));
    choose(&mut g, 0, "Keep the rest");
    assert_eq!(g["step"], "tryalMenu");
}

#[test]
fn witches_win_the_moment_a_confession_removes_the_last_townsperson() {
    let mut g = table(5, 3);
    set_trials(&mut g, &["s", "s", "s", "sssw", "s"]);
    for i in 0..3 {
        g["players"][i]["dead"] = json!(true);
        g["tryal"]["trials"][i][0]["up"] = json!(true);
    }
    reopen_dawn(&mut g, &[3]);
    dawn(&mut g, "Dara");
    let night = card_id(&g, "night");
    stack(&mut g, night);
    choose(&mut g, 3, "Draw two cards");
    agree(&mut g, "Dara");
    sleep(&mut g);
    choose(&mut g, 4, "Reveal Not a Witch");
    choose(&mut g, 3, "Stay silent");
    assert_eq!(g["winner"], "evil", "{}", g["log"]);
    assert_eq!(g["players"][3]["dead"], false);
}

// ---- Powers the second audit found described but never exercised ----
/// The Witches come for Eli tonight, and the Constable guards Finn.
fn night_on_eli(g: &mut Value) {
    let night = card_id(g, "night");
    stack(g, night);
    choose(g, 0, "Draw two");
    agree(g, "Eli");
    choose(g, 2, "Finn");
    sleep(g);
    assert_eq!(g["step"], "tryalConfess");
}
#[test]
fn sanctuary_survives_the_night_without_showing_a_card() {
    let mut g = town(&[(4, "sanctuary")]);
    night_on_eli(&mut g);
    choose(&mut g, 4, "Claim sanctuary");
    everyone(&mut g, "Stay silent");
    assert_eq!(g["players"][4]["dead"], false);
    assert!(trials(&g, 4).iter().all(|t| !t.1));
}
#[test]
fn a_safe_house_stops_the_night_kill() {
    for safe in [true, false] {
        let mut g = town(&[]);
        if safe {
            let id = card_named(&g, "Safe house");
            take(&mut g, id);
            g["players"][4]["gear"] = json!([id]);
        }
        night_on_eli(&mut g);
        everyone(&mut g, "Stay silent");
        assert_eq!(g["players"][4]["dead"], !safe);
    }
}
#[test]
fn the_unbound_outlives_a_partner_who_cannot_outlive_them() {
    for (falls, stays) in [(4, 5), (5, 4)] {
        let mut g = town(&[(5, "unbound")]);
        let bond = card_named(&g, "Bound fates");
        for (i, id) in [(4, bond), (5, bond + 1)] {
            take(&mut g, id);
            g["players"][i]["gear"] = json!([id]);
        }
        for k in 1..4 {
            g["tryal"]["trials"][falls][k]["up"] = json!(true);
        }
        accuse(&mut g, "Star witness", "accuse", falls);
        choose(&mut g, 0, "Trial card 1");
        assert_eq!(g["players"][falls]["dead"], true);
        assert_eq!(g["players"][stays]["dead"], stays == 4);
    }
}
#[test]
fn stocks_cost_a_turn_and_shifted_blame_moves_every_card() {
    let mut g = town(&[]);
    accuse(&mut g, "Stocks", "stocks", 1);
    evidence(&mut g, 1, 2);
    accuse(&mut g, "Shifted blame", "scapegoat", 1);
    choose(&mut g, 0, "Dara");
    assert!(g["tryal"]["red"][1].as_array().unwrap().is_empty());
    assert_eq!(g["tryal"]["red"][3].as_array().unwrap().len(), 2);
    assert_eq!(g["tryal"]["stocks"][3].as_array().unwrap().len(), 1);
    choose(&mut g, 0, "End");
    for i in [1, 2] {
        assert_eq!(g["tryal"]["seat"], i);
        let quiet: Vec<_> = (0..2)
            .map(|k| card_named(&g, "Whispered suspicion") + 20 + 2 * i + k)
            .collect();
        for id in quiet {
            stack(&mut g, id)
        }
        choose(&mut g, i, "Draw two");
    }
    assert_eq!(g["tryal"]["seat"], 4, "Dara sits out");
    assert!(public_log(&g).contains("Dara sits in the stocks"));
}

/// Counts for the standard edition. The Deluxe box differs.
#[test]
fn the_town_deck_matches_the_standard_edition() {
    let cfg = preset("hearing");
    let have: Vec<(&str, u64, u64)> = cfg["cards"]["deck"]
        .as_array()
        .unwrap()
        .iter()
        .map(|c| {
            (
                c["effect"].as_str().unwrap(),
                c["power"].as_u64().unwrap(),
                c["copies"].as_u64().unwrap(),
            )
        })
        .collect();
    let want = [
        ("accuse", 1, 35),
        ("accuse", 3, 5),
        ("accuse", 7, 1),
        ("alibi", 1, 3),
        ("arson", 1, 1),
        ("curse", 1, 1),
        ("robbery", 1, 1),
        ("scapegoat", 1, 2),
        ("stocks", 1, 3),
        ("asylum", 1, 1),
        ("matchmaker", 1, 2),
        ("piety", 1, 1),
        ("cat", 1, 1),
        ("conspiracy", 1, 1),
        ("night", 1, 1),
    ];
    assert_eq!(have, want);
    assert_eq!(have.iter().map(|c| c.2).sum::<u64>(), 59);
}

// ---- The characters that only large tables deal ----
fn cards_of(g: &Value, i: usize) -> usize {
    g["players"][i]["hand"].as_array().unwrap().len()
}
fn dealt(n: usize, mut cast: Vec<&str>) -> Value {
    let mut cfg = preset("hearing");
    cast.resize(n, "villager");
    cfg["roles"] = json!(cast);
    deal(&cfg, n, 5)
}
#[test]
fn the_quartermaster_starts_with_two_extra_cards() {
    let g = dealt(8, vec!["quartermaster"]);
    for i in 0..8 {
        let extra = g["players"][i]["role"] == "quartermaster";
        assert_eq!(cards_of(&g, i), if extra { 5 } else { 3 });
    }
}
#[test]
fn the_locksmith_never_misses_a_turn() {
    for (role, next) in [("locksmith", 1), ("villager", 2)] {
        let mut g = town(&[(1, role)]);
        let first = card_named(&g, "Stocks");
        for id in [first, first + 1] {
            take(&mut g, id);
        }
        g["tryal"]["stocks"][1] = json!([first, first + 1]);
        accuse(&mut g, "Whispered suspicion", "accuse", 3);
        choose(&mut g, 0, "End your turn");
        assert_eq!(g["tryal"]["seat"], next, "{role}");
        let left = g["tryal"]["stocks"][1].as_array().unwrap().len();
        assert_eq!(left, if role == "locksmith" { 0 } else { 1 });
    }
}
#[test]
fn the_advocates_alibi_clears_six_accusations() {
    let mut g = town(&[(0, "advocate")]);
    evidence(&mut g, 1, 6);
    accuse(&mut g, "Alibi", "alibi", 1);
    assert_eq!(view(&g, 0)["players"][1]["accusations"], 0);
}
#[test]
fn the_pickpocket_takes_a_card_from_a_survivor_of_an_accusation() {
    let mut g = town(&[(0, "pickpocket")]);
    let theirs = g["players"][1]["hand"].clone();
    accuse(&mut g, "Star witness", "accuse", 1);
    let before = cards_of(&g, 0);
    choose(&mut g, 0, "Trial card 1");
    assert_eq!([cards_of(&g, 0), cards_of(&g, 1)], [before + 1, 2]);
    let taken = g["players"][0]["hand"].as_array().unwrap().last().unwrap();
    assert!(theirs.as_array().unwrap().contains(taken));
    // Nobody else is told which card it was.
    let name = "You took";
    assert!(!public_log(&g).contains(name));

    // The dead keep their hand for the estate.
    let mut g = town(&[(0, "pickpocket")]);
    for k in 1..4 {
        g["tryal"]["trials"][1][k]["up"] = json!(true);
    }
    accuse(&mut g, "Star witness", "accuse", 1);
    let before = cards_of(&g, 0);
    choose(&mut g, 0, "Trial card 1");
    assert_eq!(g["players"][1]["dead"], true);
    assert_eq!(cards_of(&g, 0), before);
}
#[test]
fn the_improviser_draws_after_emptying_their_hand() {
    for (role, want) in [("improviser", 2), ("villager", 0)] {
        let mut g = town(&[(0, role)]);
        let safe = card_named(&g, "Whispered suspicion") + 20;
        (safe..safe + 3).for_each(|id| stack(&mut g, id));
        g["players"][0]["hand"] = json!([]);
        accuse(&mut g, "Star witness", "accuse", 1);
        choose(&mut g, 0, "Trial card 1");
        choose(&mut g, 0, "End your turn");
        assert_eq!(cards_of(&g, 0), want, "{role}");
    }
}
#[test]
fn two_decks_keep_one_night_one_conspiracy_and_one_black_cat() {
    for (n, size) in [(12, 58), (13, 58 + 56), (20, 58 + 56)] {
        for seed in 1..=10 {
            let mut g = table(n, seed);
            let mut ids: Vec<usize> = vec![];
            let mut add = |v: &Value| {
                ids.extend(
                    v.as_array()
                        .unwrap()
                        .iter()
                        .map(|k| k.as_u64().unwrap() as usize),
                )
            };
            add(&g["deck"]);
            for p in g["players"].as_array().unwrap() {
                add(&p["hand"])
            }
            let held = ids.len();
            ids.sort_unstable();
            ids.dedup();
            assert_eq!([held, ids.len()], [size; 2], "{n}");
            for effect in ["night", "conspiracy", "cat"] {
                let one = card_id(&g, effect);
                let copies = ids.iter().filter(|&&id| id % 59 == one).count();
                assert_eq!(copies, usize::from(effect != "cat"), "{effect} at {n}");
            }
            // Second copies play like the first.
            if n > 12 {
                gambit_variants::advance_timeout(&mut g).unwrap();
            }
        }
    }
}
#[test]
fn new_characters_wait_for_tables_that_need_them() {
    let new = [
        "quartermaster",
        "locksmith",
        "advocate",
        "pickpocket",
        "improviser",
    ];
    for n in 5..=20 {
        let mut met = std::collections::BTreeSet::new();
        for seed in 1..=60 {
            let g = table(n, seed);
            let mut roles: Vec<_> = g["players"]
                .as_array()
                .unwrap()
                .iter()
                .map(|p| p["role"].as_str().unwrap().to_owned())
                .collect();
            met.extend(roles.iter().filter(|r| new.contains(&&***r)).cloned());
            roles.sort();
            roles.dedup();
            assert_eq!(roles.len(), n);
        }
        assert_eq!(met.len(), if n > 15 { 5 } else { 0 }, "{n}");
    }
}
#[test]
fn everyone_sees_how_many_turns_come_before_theirs() {
    let mut g = town(&[]);
    g["players"][2]["dead"] = json!(true);
    let away = |g: &Value, i: usize| view(g, i)["table"]["turnsAway"].clone();
    assert_eq!(
        [0, 1, 3, 7].map(|i| away(&g, i)),
        [0, 1, 2, 6].map(|k| json!(k))
    );
    assert_eq!(away(&g, 2), Value::Null);
}
