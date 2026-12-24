//! Hidden identities, health, multi-card turns, reactions and exclusive wins.
use gambit_variants::{act, autoplay, recommend, view};
use serde_json::{Value, json};
mod common;
use common::*;

fn table(n: usize, seed: u32) -> Value {
    deal(&preset("marshal"), n, seed)
}
fn card(g: &Value, name: &str, copy: usize) -> usize {
    let mut base = 0;
    for c in g["cfg"]["cards"]["deck"].as_array().unwrap() {
        if c["name"] == name {
            return base + copy;
        }
        base += c["copies"].as_u64().unwrap() as usize;
    }
    panic!("no {name}")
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
/// Replace a hand, returning its old cards to the bottom of the deck.
fn hand(g: &mut Value, i: usize, ids: &[usize]) {
    for &id in ids {
        take(g, id)
    }
    let old = std::mem::replace(&mut g["players"][i]["hand"], json!(ids));
    let deck = g["deck"].as_array_mut().unwrap();
    for id in old.as_array().unwrap() {
        deck.insert(0, id.clone())
    }
}
fn stack(g: &mut Value, id: usize) {
    take(g, id);
    g["deck"].as_array_mut().unwrap().push(json!(id));
}
/// Set identities in seat order and strip every character power.
fn cast(g: &mut Value, ids: &[&str]) {
    for (i, id) in ids.iter().enumerate() {
        let p = &mut g["players"][i];
        p["identity"] = json!(id);
        p["role"] = json!("villager");
        p["evil"] = json!(*id == "outlaw");
        p["independent"] = json!(*id == "renegade");
        g["duel"]["health"][i] = json!(if *id == "marshal" { 5 } else { 4 });
        g["duel"]["most"][i] = g["duel"]["health"][i].clone();
    }
    g["captain"] = json!(0);
    g["duel"]["seat"] = json!(0);
}
/// A table with plain characters, seat 0 as Marshal, waiting on its first play.
fn plain(ids: &[&str]) -> Value {
    let mut g = table(ids.len(), 5);
    cast(&mut g, ids);
    for i in 0..ids.len() {
        hand(&mut g, i, &[]);
    }
    menu(&mut g, 0);
    g
}
/// Ask the engine to rebuild the menu by answering a harmless draw choice.
fn menu(g: &mut Value, i: usize) {
    g["duel"]["seat"] = json!(i);
    g["duel"]["shots"] = json!(0);
    g["step"] = json!("duelDraw");
    for p in g["prompts"].as_array_mut().unwrap() {
        *p = json!({"title":"","options":[],"answer":null});
    }
    let top = *g["deck"]
        .as_array()
        .unwrap()
        .last()
        .unwrap()
        .as_u64()
        .as_ref()
        .unwrap();
    // `return` puts the named card back, so the hand does not change.
    g["deck"].as_array_mut().unwrap().pop();
    g["prompts"][i] = json!({"title":"t","answer":null,
        "options":[{"label":"x","action":"return","target":0,"card":top}]});
    act(g, i, 0).unwrap();
    assert_eq!(g["step"], "duelPlay");
}
const FIVE: [&str; 5] = ["marshal", "outlaw", "deputy", "outlaw", "renegade"];

#[test]
fn identities_health_and_hands_follow_the_published_table() {
    for (n, want) in [
        (5, [1, 2, 1]),
        (6, [1, 3, 1]),
        (7, [2, 3, 1]),
        (8, [2, 3, 2]),
    ] {
        for seed in 1..=20 {
            let g = table(n, seed);
            let count = |id: &str| {
                g["players"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .filter(|p| p["identity"] == id)
                    .count()
            };
            assert_eq!(count("marshal"), 1);
            assert_eq!([count("deputy"), count("outlaw"), count("renegade")], want);
            let m = seat_where(&g, |p| p["identity"] == "marshal");
            assert_eq!(g["captain"], m);
            assert_eq!(g["duel"]["seat"], m, "the Marshal starts");
            for i in 0..n {
                let base = if ["pickpocket", "recluse"]
                    .contains(&g["players"][i]["role"].as_str().unwrap())
                {
                    3
                } else {
                    4
                };
                assert_eq!(g["duel"]["health"][i], base + usize::from(i == m));
            }
        }
    }
}

#[test]
fn reported_round_cap_draws_now_reach_a_result() {
    // The control case and the eight-seat game are separate on purpose.
    for n in [7, 8] {
        let r = autoplay(&preset("marshal"), names(n), 894_520_001).unwrap();
        assert_eq!(r["stalled"], false);
        assert_ne!(r["winner"], "draw");
    }
}

#[test]
fn the_law_cannot_win_while_a_renegade_lives() {
    let mut g = plain(&FIVE);
    for i in [1, 3] {
        g["players"][i]["dead"] = json!(true);
    }
    menu(&mut g, 0);
    assert!(g["winner"].is_null());
    g["players"][4]["dead"] = json!(true);
    g["duel"]["stack"] = json!([]);
    choose(&mut g, 0, "End your turn");
    assert_eq!(g["winner"], "good");
    assert_eq!(
        g["winners"],
        json!([0, 2]),
        "a fallen Deputy would share this win"
    );
}

#[test]
fn a_renegade_wins_only_as_the_last_player_standing() {
    for (others_dead, winner, seats) in [
        (vec![1, 2, 3], "independent", json!([4])),
        (vec![1, 3], "evil", json!([1, 3])),
    ] {
        let mut g = plain(&FIVE);
        for i in others_dead {
            g["players"][i]["dead"] = json!(true);
        }
        g["duel"]["health"][0] = json!(1);
        let shot = card(&g, "Warning shot", 0);
        hand(&mut g, 4, &[shot]);
        menu(&mut g, 4);
        choose(&mut g, 4, "Warning shot → Ada");
        choose(&mut g, 0, "Take the hit");
        choose(&mut g, 0, "Fall");
        assert_eq!(g["winner"], winner);
        assert_eq!(g["winners"], seats);
    }
}

#[test]
fn two_renegades_compete_and_only_the_survivor_wins() {
    let mut g = plain(&[
        "marshal", "renegade", "outlaw", "outlaw", "outlaw", "deputy", "deputy", "renegade",
    ]);
    for i in [2, 3, 4, 5, 6] {
        g["players"][i]["dead"] = json!(true);
    }
    menu(&mut g, 0);
    assert!(g["winner"].is_null());
    // The Marshal dies with both alive, so neither of them wins.
    let mut early = g.clone();
    early["duel"]["health"][0] = json!(1);
    let shot = card(&g, "Warning shot", 0);
    hand(&mut early, 1, &[shot]);
    menu(&mut early, 1);
    choose(&mut early, 1, "Warning shot → Ada");
    choose(&mut early, 0, "Take the hit");
    choose(&mut early, 0, "Fall");
    assert_eq!(early["winner"], "evil");
    g["players"][7]["dead"] = json!(true);
    g["duel"]["health"][0] = json!(1);
    hand(&mut g, 1, &[shot]);
    menu(&mut g, 1);
    choose(&mut g, 1, "Warning shot → Ada");
    choose(&mut g, 0, "Take the hit");
    choose(&mut g, 0, "Fall");
    assert_eq!(g["winner"], "independent");
    assert_eq!(g["winners"], json!([1]));
}

#[test]
fn one_ordinary_attack_per_turn_and_any_number_of_other_cards() {
    let mut g = plain(&FIVE);
    let (a, b, d) = (
        card(&g, "Warning shot", 0),
        card(&g, "Warning shot", 1),
        card(&g, "Payroll", 0),
    );
    hand(&mut g, 0, &[a, b, d]);
    menu(&mut g, 0);
    choose(&mut g, 0, "Payroll");
    assert_eq!(g["players"][0]["hand"].as_array().unwrap().len(), 5);
    choose(&mut g, 0, "Warning shot → Beck");
    choose(&mut g, 1, "Take the hit");
    assert_eq!(g["duel"]["health"][1], 3);
    assert_eq!(pending(&g), [0], "the turn continues");
    assert!(
        !view(&g, 0)["options"]
            .to_string()
            .contains("Warning shot →")
    );
}

#[test]
fn distance_and_weapons_limit_attacks() {
    let mut g = plain(&FIVE);
    let (shot, rifle) = (card(&g, "Warning shot", 0), card(&g, "Long revolver", 0));
    hand(&mut g, 0, &[shot, rifle]);
    menu(&mut g, 0);
    let labels = |g: &Value| view(g, 0)["options"].to_string();
    assert!(
        labels(&g).contains("Warning shot → Beck") && labels(&g).contains("Warning shot → Eli")
    );
    assert!(!labels(&g).contains("Warning shot → Cy"));
    choose(&mut g, 0, "Equip Long revolver");
    assert!(labels(&g).contains("Warning shot → Cy"));
    // A horse moves its rider one step away.
    let horse = card(&g, "Swift horse", 0);
    take(&mut g, horse);
    g["players"][2]["gear"] = json!([horse]);
    menu(&mut g, 0);
    assert!(!labels(&g).contains("Warning shot → Cy"));
}

#[test]
fn hands_are_trimmed_to_current_health() {
    let mut g = plain(&FIVE);
    let six: Vec<_> = (0..6).map(|k| card(&g, "Sidestep", k)).collect();
    g["duel"]["health"][0] = json!(2);
    hand(&mut g, 0, &six);
    menu(&mut g, 0);
    choose(&mut g, 0, "End your turn");
    for _ in 0..4 {
        assert_eq!(g["step"], "duelDiscard");
        choose(&mut g, 0, "Discard Sidestep");
    }
    assert_eq!(g["players"][0]["hand"].as_array().unwrap().len(), 2);
    assert_ne!(g["duel"]["seat"], 0);
}

#[test]
fn a_last_life_beer_saves_except_with_two_players_left() {
    for (alive, saved) in [(5, true), (2, false)] {
        let mut g = plain(&FIVE);
        for i in [1, 2, 3].into_iter().take(if alive == 2 { 3 } else { 0 }) {
            g["players"][i]["dead"] = json!(true);
        }
        g["duel"]["health"][4] = json!(1);
        let (shot, beer) = (card(&g, "Warning shot", 0), card(&g, "Field kit", 0));
        hand(&mut g, 0, &[shot]);
        hand(&mut g, 4, &[beer]);
        menu(&mut g, 0);
        choose(&mut g, 0, "Warning shot → Eli");
        choose(&mut g, 4, "Take the hit");
        assert_eq!(
            view(&g, 4)["options"].to_string().contains("Field kit"),
            saved
        );
        if saved {
            choose(&mut g, 4, "Field kit");
            assert_eq!(g["duel"]["health"][4], 1);
            assert_eq!(g["players"][4]["dead"], false);
        }
    }
}

#[test]
fn killing_pays_a_bounty_and_the_marshal_is_punished_for_a_deputy() {
    let fell = |target: usize, name: &str| {
        let mut g = plain(&["marshal", "outlaw", "outlaw", "renegade", "deputy"]);
        g["duel"]["health"][target] = json!(1);
        let (shot, gun) = (card(&g, "Warning shot", 0), card(&g, "Saddle rifle", 0));
        hand(&mut g, 0, &[shot]);
        take(&mut g, gun);
        g["players"][0]["gear"] = json!([gun]);
        menu(&mut g, 0);
        choose(&mut g, 0, &format!("Warning shot → {name}"));
        choose(&mut g, target, "Take the hit");
        choose(&mut g, target, "Fall");
        g
    };
    let g = fell(1, "Beck");
    assert_eq!(g["players"][0]["hand"].as_array().unwrap().len(), 3);
    assert_eq!(view(&g, 3)["players"][1]["identity"], "outlaw");
    let g = fell(4, "Eli");
    assert!(g["players"][0]["hand"].as_array().unwrap().is_empty());
    assert!(g["players"][0]["gear"].as_array().unwrap().is_empty());
}

#[test]
fn chance_checks_read_printed_suits() {
    // Barrel: a Heart covers the shot, a Spade does not.
    for (top, covered) in [("Trading post", false), ("Payroll", true)] {
        let mut g = plain(&FIVE);
        let (shot, barrel) = (card(&g, "Warning shot", 0), card(&g, "Water barrel", 0));
        hand(&mut g, 0, &[shot]);
        take(&mut g, barrel);
        g["players"][1]["gear"] = json!([barrel]);
        menu(&mut g, 0);
        let id = card(&g, top, usize::from(!covered));
        stack(&mut g, id);
        choose(&mut g, 0, "Warning shot → Beck");
        choose(&mut g, 1, "Draw for cover");
        assert_eq!(pending(&g) == [0], covered);
    }
    // Dynamite: 2 to 9 of Spades explodes for three.
    let mut g = plain(&FIVE);
    let (fuse, spade) = (card(&g, "Lit fuse", 0), card(&g, "Sidestep", 5));
    take(&mut g, fuse);
    g["players"][1]["gear"] = json!([fuse]);
    stack(&mut g, spade);
    choose(&mut g, 0, "End your turn");
    assert_eq!(g["duel"]["health"][1], 1);
}

#[test]
fn characters_keep_their_reference_powers() {
    let duel = |role: &str, seat: usize| {
        let mut g = plain(&FIVE);
        g["players"][seat]["role"] = json!(role);
        g
    };
    // Two dodges are needed against the Executioner.
    let mut g = duel("executioner", 0);
    let (shot, miss) = (card(&g, "Warning shot", 0), card(&g, "Sidestep", 0));
    hand(&mut g, 0, &[shot]);
    hand(&mut g, 1, &[miss]);
    menu(&mut g, 0);
    choose(&mut g, 0, "Warning shot → Beck");
    choose(&mut g, 1, "Sidestep");
    choose(&mut g, 1, "Take the hit");
    assert_eq!(g["duel"]["health"][1], 3);
    // The Gunslinger may keep shooting.
    let mut g = duel("gunslinger", 0);
    let ids = [0, 1].map(|k| card(&g, "Warning shot", k));
    hand(&mut g, 0, &ids);
    menu(&mut g, 0);
    for want in [3, 2] {
        choose(&mut g, 0, "Warning shot → Beck");
        choose(&mut g, 1, "Take the hit");
        assert_eq!(g["duel"]["health"][1], want);
    }
    // The Turncoat dodges with an attack card.
    let mut g = duel("turncoat", 1);
    let ids = [0, 1].map(|k| card(&g, "Warning shot", k));
    hand(&mut g, 0, &ids[..1]);
    hand(&mut g, 1, &ids[1..]);
    menu(&mut g, 0);
    choose(&mut g, 0, "Warning shot → Beck");
    choose(&mut g, 1, "Play Warning shot");
    assert_eq!(g["duel"]["health"][1], 4);
    // The Martyr draws for each wound. The Pickpocket takes from the attacker.
    let mut g = duel("martyr", 1);
    hand(&mut g, 0, &ids[..1]);
    menu(&mut g, 0);
    choose(&mut g, 0, "Warning shot → Beck");
    choose(&mut g, 1, "Take the hit");
    assert_eq!(g["players"][1]["hand"].as_array().unwrap().len(), 1);
    let mut g = duel("pickpocket", 1);
    hand(&mut g, 0, &ids);
    menu(&mut g, 0);
    choose(&mut g, 0, "Warning shot → Beck");
    choose(&mut g, 1, "Take the hit");
    assert_eq!(g["players"][1]["hand"], json!([ids[1]]));
}

#[test]
fn identities_stay_hidden_until_a_player_falls() {
    for seed in 1..=10 {
        let mut g = table(8, seed);
        for _ in 0..150 {
            let Some(&i) = pending(&g).first() else { break };
            for seat in 0..8 {
                let v = view(&g, seat);
                assert_eq!(v["identity"], g["players"][seat]["identity"]);
                for (t, p) in v["players"].as_array().unwrap().iter().enumerate() {
                    let q = &g["players"][t];
                    let known = q["dead"] == true || q["identity"] == "marshal";
                    assert_eq!(p.get("identity").is_some(), known);
                    assert!(p.get("side").is_none() && p.get("hand").is_none());
                    assert_eq!(p["handCount"], q["hand"].as_array().unwrap().len());
                }
            }
            let c = recommend(&g, i);
            act(&mut g, i, c).unwrap();
        }
    }
}

// ---- Corrections from the independent rulebook audit ----
fn cards_in(g: &Value, i: usize) -> usize {
    g["players"][i]["hand"].as_array().unwrap().len()
}
fn powered(role: &str, seat: usize) -> Value {
    let mut g = plain(&FIVE);
    g["players"][seat]["role"] = json!(role);
    g
}
/// Seat `i` starts a duel with seat `t`, who answers once. Seat `i` then loses.
fn lose_own_duel(g: &mut Value, i: usize, t: usize) {
    let (duel, shot, spare) = (
        card(g, "Standoff", 0),
        card(g, "Warning shot", 0),
        card(g, "Sidestep", 0),
    );
    hand(g, i, &[duel]);
    hand(g, t, &[shot, spare]);
    menu(g, i);
    choose(g, i, &format!("Standoff → {}", names(5)[t]));
    choose(g, t, "Play Warning shot");
    choose(g, i, "Take the hit");
}
#[test]
fn losing_your_own_duel_credits_nobody() {
    let mut g = powered("pickpocket", 0);
    lose_own_duel(&mut g, 0, 1);
    assert_eq!((cards_in(&g, 0), cards_in(&g, 1)), (0, 1));

    // A Deputy who dies this way costs the Marshal nothing.
    let mut g = plain(&FIVE);
    g["duel"]["health"][2] = json!(1);
    lose_own_duel(&mut g, 2, 0);
    choose(&mut g, 2, "Fall");
    assert!(!public_log(&g).contains("discards everything"));

    // An Outlaw who dies this way pays no bounty.
    let mut g = plain(&FIVE);
    g["duel"]["health"][1] = json!(1);
    lose_own_duel(&mut g, 1, 0);
    choose(&mut g, 1, "Fall");
    assert!(!public_log(&g).contains("bounty"));
}
#[test]
fn losing_a_duel_someone_else_started_still_credits_them() {
    let mut g = powered("pickpocket", 1);
    let (duel, spare) = (card(&g, "Standoff", 0), card(&g, "Sidestep", 0));
    hand(&mut g, 0, &[duel, spare]);
    menu(&mut g, 0);
    choose(&mut g, 0, "Standoff → Beck");
    choose(&mut g, 1, "Take the hit");
    assert_eq!((cards_in(&g, 0), cards_in(&g, 1)), (0, 1));
}
#[test]
fn a_rescued_life_still_counts_as_lost() {
    for (role, want) in [("martyr", 1), ("pickpocket", 1)] {
        let mut g = powered(role, 1);
        g["duel"]["health"][1] = json!(1);
        let kit = card(&g, "Field kit", 0);
        let shots = [0, 1, 2].map(|k| card(&g, "Warning shot", k));
        hand(&mut g, 0, &shots);
        hand(&mut g, 1, &[kit]);
        menu(&mut g, 0);
        choose(&mut g, 0, "Warning shot → Beck");
        choose(&mut g, 1, "Take the hit");
        choose(&mut g, 1, "Field kit");
        assert_eq!(g["duel"]["health"][1], 1, "{role}");
        assert_eq!(cards_in(&g, 1), want, "{role}");
    }
}
#[test]
fn a_survivor_can_recover_during_another_players_turn() {
    let mut g = powered("survivor", 1);
    g["duel"]["health"][1] = json!(2);
    let shot = card(&g, "Warning shot", 0);
    let spare = [0, 1].map(|k| card(&g, "Swift horse", k));
    hand(&mut g, 0, &[shot]);
    hand(&mut g, 1, &spare);
    menu(&mut g, 0);
    choose(&mut g, 0, "Warning shot → Beck");
    choose(&mut g, 1, "Discard two cards");
    choose(&mut g, 1, "Swift horse");
    choose(&mut g, 1, "Swift horse");
    assert_eq!(g["duel"]["health"][1], 3);
    // The shot is still on its way.
    choose(&mut g, 1, "Take the hit");
    assert_eq!(g["duel"]["health"][1], 2);
}
#[test]
fn characters_are_dealt_at_random_from_the_whole_set() {
    for (mode, all) in [("marshal", 16), ("hearing", 15)] {
        let mut seen = std::collections::BTreeSet::new();
        for seed in 0..200 {
            let g = deal(&preset(mode), 5, seed);
            let cast: std::collections::BTreeSet<_> = g["players"]
                .as_array()
                .unwrap()
                .iter()
                .map(|p| p["role"].as_str().unwrap().to_owned())
                .collect();
            assert_eq!(cast.len(), 5, "{mode} dealt a character twice");
            seen.extend(cast);
        }
        assert_eq!(seen.len(), all, "{mode} {seen:?}");
    }
    // A chosen cast is dealt exactly as chosen.
    let mut c = preset("marshal");
    c["roles"] = json!(["sniper", "gunslinger", "martyr", "villager", "villager"]);
    let g = deal(&c, 5, 9);
    for id in ["sniper", "gunslinger", "martyr"] {
        holder(&g, id);
    }
}
/// Seat 0 aims a hand-taking card at a wounded Survivor in seat 1.
fn grabbed(name_: &str) -> (Value, usize) {
    let mut g = powered("survivor", 1);
    g["duel"]["health"][1] = json!(2);
    let grab = card(&g, name_, 0);
    let spare = [0, 1].map(|k| card(&g, "Swift horse", k));
    hand(&mut g, 0, &[grab]);
    hand(&mut g, 1, &spare);
    menu(&mut g, 0);
    let options = view(&g, 0)["options"].clone();
    let at = options.as_array().unwrap().iter().position(|o| {
        let o = o.as_str().unwrap();
        o.contains(name_) && o.contains("Beck")
    });
    act(&mut g, 0, at.unwrap_or_else(|| panic!("{options}"))).unwrap();
    (g, grab)
}
fn deck_name(g: &Value, effect: &str) -> String {
    let deck = g["cfg"]["cards"]["deck"].as_array().unwrap();
    deck.iter().find(|c| c["effect"] == effect).unwrap()["name"]
        .as_str()
        .unwrap()
        .to_owned()
}
#[test]
fn a_survivor_may_recover_before_a_card_leaves_their_hand() {
    let base = plain(&FIVE);
    for effect in ["panic", "strip"] {
        let (g, _) = grabbed(&deck_name(&base, effect));
        assert_eq!(pending(&g), [1], "{effect}");
        assert_eq!(cards_in(&g, 1), 2, "nothing is taken yet");
        // Both cards go to the recovery, so there is nothing left to take.
        let mut saved = g.clone();
        choose(&mut saved, 1, "Discard two cards");
        choose(&mut saved, 1, "Swift horse");
        choose(&mut saved, 1, "Swift horse");
        assert_eq!(saved["duel"]["health"][1], 3);
        assert_eq!((cards_in(&saved, 0), cards_in(&saved, 1)), (0, 0));
        assert_eq!(saved["step"], "duelPlay");
        // Declining hands one over and does not ask again.
        let mut lost = g.clone();
        choose(&mut lost, 1, "Let them");
        assert_eq!(lost["duel"]["health"][1], 2);
        assert_eq!(cards_in(&lost, 1), 1);
        assert_eq!(cards_in(&lost, 0), usize::from(effect == "panic"));
        assert_eq!(lost["step"], "duelPlay");
    }
}
#[test]
fn a_survivor_may_recover_before_a_thief_or_pickpocket_takes_a_card() {
    let ready = |thief: &str| {
        let mut g = powered("survivor", 1);
        g["players"][0]["role"] = json!(thief);
        g["duel"]["health"][1] = json!(2);
        let spare = [0, 1].map(|k| card(&g, "Swift horse", k));
        hand(&mut g, 1, &spare);
        g
    };
    let mut g = ready("thief");
    g["duel"]["seat"] = json!(4);
    menu(&mut g, 4);
    choose(&mut g, 4, "End your turn");
    while !(g["step"] == "duelDraw" && pending(&g) == [0]) {
        let i = pending(&g)[0];
        act(&mut g, i, 0).unwrap();
    }
    let had = cards_in(&g, 0);
    choose(&mut g, 0, "Beck");
    assert_eq!(pending(&g), [1]);
    choose(&mut g, 1, "Let them");
    assert_eq!((cards_in(&g, 0), cards_in(&g, 1)), (had + 2, 1));
    // The Survivor shoots a Pickpocket, who then takes from their hand.
    let mut g = ready("pickpocket");
    let shot = card(&g, "Warning shot", 0);
    let spare = [0, 1].map(|k| card(&g, "Swift horse", k));
    hand(&mut g, 1, &[shot, spare[0], spare[1]]);
    menu(&mut g, 1);
    choose(&mut g, 1, "Warning shot → Ada");
    choose(&mut g, 0, "Take the hit");
    assert_eq!(pending(&g), [1]);
    choose(&mut g, 1, "Discard two cards");
    choose(&mut g, 1, "Swift horse");
    choose(&mut g, 1, "Swift horse");
    assert_eq!(g["duel"]["health"][1], 3);
    assert_eq!((cards_in(&g, 0), cards_in(&g, 1)), (0, 0));
}

#[test]
fn a_beer_may_be_played_even_when_it_heals_nothing() {
    let mut g = plain(&FIVE);
    let beer = card(&g, "Field kit", 0);
    hand(&mut g, 0, &[beer]);
    menu(&mut g, 0);
    choose(&mut g, 0, "Field kit");
    assert_eq!(g["duel"]["health"][0], 5, "already at full health");
    assert_eq!(cards_in(&g, 0), 0);
    // With two players left it never heals, but it can still be played.
    let mut g = plain(&FIVE);
    hand(&mut g, 0, &[beer]);
    for i in 2..5 {
        g["players"][i]["dead"] = json!(true)
    }
    g["duel"]["health"][0] = json!(2);
    menu(&mut g, 0);
    choose(&mut g, 0, "Field kit");
    assert_eq!(g["duel"]["health"][0], 2);
}

#[test]
fn the_discards_return_as_soon_as_the_draw_pile_is_empty() {
    let mut g = plain(&FIVE);
    let all = g["deck"].as_array().unwrap().clone();
    let (rest, last) = all.split_at(all.len() - 2);
    g["discard"] = json!(rest);
    g["deck"] = json!(last);
    let crate_ = card(&g, "Supply cache", 0);
    hand(&mut g, 0, &[crate_]);
    // Setting up the hand may have moved a card, so leave exactly two.
    let mut deck = g["deck"].as_array().unwrap().clone();
    while deck.len() < 2 {
        let id = g["discard"].as_array_mut().unwrap().pop().unwrap();
        deck.push(id)
    }
    g["deck"] = json!(deck);
    menu(&mut g, 0);
    choose(&mut g, 0, "Supply cache");
    assert_eq!(cards_in(&g, 0), 2);
    assert!(g["discard"].as_array().unwrap().is_empty());
    assert!(g["deck"].as_array().unwrap().len() > 60);
}

fn labels(g: &Value, i: usize) -> Vec<String> {
    let all = g["prompts"][i]["options"].as_array().unwrap();
    all.iter()
        .map(|o| o["label"].as_str().unwrap().to_owned())
        .collect()
}
#[test]
fn a_draw_card_needs_something_to_draw() {
    let mut g = plain(&FIVE);
    let draws = [deck_name(&g, "draw"), deck_name(&g, "store")];
    let ids = [
        card(&g, &draws[0], 0),
        card(&g, &draws[1], 0),
        card(&g, &deck_name(&g, "scope"), 0),
        card(&g, &deck_name(&g, "mustang"), 0),
    ];
    hand(&mut g, 0, &ids);
    menu(&mut g, 0);
    let gear = |g: &Value, effect: &str| format!("Put {} in play", deck_name(g, effect));
    // Everyone else holds every other card.
    let rest = g["deck"].take();
    g["players"][1]["hand"] = rest;
    g["deck"] = json!([]);
    g["discard"] = json!([]);
    let play = gear(&g, "scope");
    choose(&mut g, 0, &play);
    for name in &draws {
        assert!(!labels(&g, 0).contains(name), "{name}");
    }
    // One discard is enough to make them worth playing again.
    let back = g["players"][1]["hand"]
        .as_array_mut()
        .unwrap()
        .pop()
        .unwrap();
    g["discard"] = json!([back]);
    let play = gear(&g, "mustang");
    choose(&mut g, 0, &play);
    for name in &draws {
        assert!(labels(&g, 0).contains(name), "{name}");
    }
}
#[test]
fn ten_seats_always_finish() {
    // This deal used to play one draw card into an empty deck for ever.
    let g = autoplay(&preset("marshal"), names(10), 940_000_319).unwrap();
    assert!(!g["winner"].is_null());
}

#[test]
fn a_barrel_check_can_be_declined() {
    for draw in [true, false] {
        let mut g = plain(&FIVE);
        let (shot, barrel) = (card(&g, "Warning shot", 0), card(&g, "Water barrel", 0));
        hand(&mut g, 0, &[shot]);
        take(&mut g, barrel);
        g["players"][1]["gear"] = json!([barrel]);
        menu(&mut g, 0);
        let heart = card(&g, "Payroll", 0);
        stack(&mut g, heart);
        choose(&mut g, 0, "Warning shot → Beck");
        assert_eq!(g["step"], "duelCover");
        choose(&mut g, 1, if draw { "Draw for cover" } else { "Skip" });
        assert_eq!(pending(&g) == [0], draw, "a Heart avoids the shot");
        if !draw {
            assert_eq!(g["step"], "duelDodge");
            assert_eq!(*g["deck"].as_array().unwrap().last().unwrap(), json!(heart));
        }
    }
}

// ---- Powers the second audit found described but never exercised ----
/// Seat 0 ends its turn, so seat 1 starts one with `top` drawn first to last.
fn next_turn(role: &str, top: &[usize]) -> Value {
    let mut g = powered(role, 1);
    for &id in top.iter().rev() {
        stack(&mut g, id)
    }
    choose(&mut g, 0, "End your turn");
    g
}
#[test]
fn characters_change_how_their_turn_begins() {
    let g = plain(&FIVE);
    let (heart, spade, plain_card) = (
        card(&g, "Payroll", 0),
        card(&g, "Sidestep", 5),
        card(&g, "Sidestep", 6),
    );
    // The Gambler shows the second card. Red earns one more.
    assert_eq!(cards_in(&next_turn("gambler", &[spade, heart]), 1), 3);
    assert_eq!(cards_in(&next_turn("gambler", &[heart, spade]), 1), 2);
    // The Strategist puts one of three back on top.
    let mut g = next_turn("strategist", &[spade, plain_card, heart]);
    assert_eq!(cards_in(&g, 1), 3);
    choose(&mut g, 1, "Return Payroll");
    assert_eq!(cards_in(&g, 1), 2);
    assert_eq!(*g["deck"].as_array().unwrap().last().unwrap(), json!(heart));
    // The Scavenger may start from the discards.
    let mut g = powered("scavenger", 1);
    take(&mut g, heart);
    g["discard"].as_array_mut().unwrap().push(json!(heart));
    choose(&mut g, 0, "End your turn");
    choose(&mut g, 1, "Take Payroll first");
    assert_eq!(cards_in(&g, 1), 2);
    assert!(
        g["players"][1]["hand"]
            .to_string()
            .contains(&heart.to_string())
    );
    // The Fortune Teller leaves the cell when either of two cards is a Heart.
    for (role, free) in [("fortune-teller", true), ("villager", false)] {
        let mut g = powered(role, 1);
        let cell = card(&g, "Holding cell", 0);
        take(&mut g, cell);
        g["players"][1]["gear"] = json!([cell]);
        stack(&mut g, heart);
        stack(&mut g, spade);
        choose(&mut g, 0, "End your turn");
        assert_eq!(pending(&g) == [1], free);
    }
}
#[test]
fn characters_change_distance_cover_and_attacks() {
    let aims = |role: &str, seat: usize, name: &str| {
        let mut g = powered(role, seat);
        let id = card(&g, name, 0);
        hand(&mut g, 0, &[id]);
        menu(&mut g, 0);
        view(&g, 0)["options"].to_string()
    };
    assert!(aims("villager", 1, "Warning shot").contains("Warning shot → Beck"));
    assert!(!aims("recluse", 1, "Warning shot").contains("Warning shot → Beck"));
    assert!(aims("sniper", 0, "Warning shot").contains("Warning shot → Cy"));
    assert!(aims("turncoat", 0, "Sidestep").contains("Sidestep → Beck"));
    // The Soldier draws for cover without a barrel.
    let mut g = powered("soldier", 1);
    let (shot, heart) = (card(&g, "Warning shot", 0), card(&g, "Payroll", 0));
    hand(&mut g, 0, &[shot]);
    menu(&mut g, 0);
    stack(&mut g, heart);
    choose(&mut g, 0, "Warning shot → Beck");
    choose(&mut g, 1, "Draw for cover");
    assert_eq!(g["duel"]["health"][1], 4);
    assert_eq!(pending(&g), [0]);
}
#[test]
fn characters_gain_cards_when_a_hand_empties_or_a_player_falls() {
    let mut g = powered("improviser", 0);
    let shot = card(&g, "Warning shot", 0);
    hand(&mut g, 0, &[shot]);
    menu(&mut g, 0);
    choose(&mut g, 0, "Warning shot → Beck");
    choose(&mut g, 1, "Take the hit");
    assert_eq!(cards_in(&g, 0), 1);
    // The Inheritor takes the hand and everything in play.
    let mut g = powered("inheritor", 3);
    let (held, glass) = (card(&g, "Payroll", 0), card(&g, "Spyglass", 0));
    hand(&mut g, 0, &[shot]);
    hand(&mut g, 1, &[held]);
    take(&mut g, glass);
    g["players"][1]["gear"] = json!([glass]);
    g["duel"]["health"][1] = json!(1);
    menu(&mut g, 0);
    choose(&mut g, 0, "Warning shot → Beck");
    choose(&mut g, 1, "Take the hit");
    if g["players"][1]["dead"] == false {
        choose(&mut g, 1, "Fall");
    }
    assert_eq!(g["players"][1]["dead"], true);
    assert_eq!(g["players"][3]["hand"], json!([held, glass]));
}

/// The publisher's card list, at bang.dvgiochi.com/cardslist.php?id=1.
#[test]
fn all_eighty_cards_match_the_published_list() {
    let want = [
        (
            "attack",
            1,
            "AS QH KH AH 2D 3D 4D 5D 6D 7D 8D 9D 10D JD QD KD AD 2C 3C 4C 5C 6C 7C 8C 9C",
        ),
        ("shield", 1, "10C JC QC KC AC 2S 3S 4S 5S 6S 7S 8S"),
        ("heal", 1, "6H 7H 8H 9H 10H JH"),
        ("saloon", 1, "5H"),
        ("draw", 2, "9S 9S"),
        ("draw", 3, "3H"),
        ("store", 1, "9C QS"),
        ("panic", 1, "JH QH AH 8D"),
        ("strip", 1, "KH 9D 10D JD"),
        ("gatling", 1, "10H"),
        ("raid", 1, "KD AD"),
        ("duel", 1, "QD JS 8C"),
        ("mustang", 1, "8H 9H"),
        ("scope", 1, "AS"),
        ("barrel", 1, "QS KS"),
        ("jail", 1, "JS 4H 10S"),
        ("dynamite", 1, "2H"),
        ("volcanic", 1, "10S 10C"),
        ("reach", 2, "JC QC KS"),
        ("reach", 3, "KC"),
        ("reach", 4, "AC"),
        ("reach", 5, "8S"),
    ];
    let cfg = preset("marshal");
    let deck = cfg["cards"]["deck"].as_array().unwrap();
    assert_eq!(deck.len(), want.len());
    let mut total = 0;
    for (effect, power, cards) in want {
        let c = deck
            .iter()
            .find(|c| c["effect"] == effect && c["power"] == power)
            .unwrap();
        let mut have: Vec<&str> = c["suits"]
            .as_array()
            .unwrap()
            .iter()
            .map(|s| s.as_str().unwrap())
            .collect();
        let mut cards: Vec<&str> = cards.split(' ').collect();
        assert_eq!(c["copies"], cards.len(), "{effect} {power}");
        total += cards.len();
        have.sort();
        cards.sort();
        assert_eq!(have, cards, "{effect} {power}");
    }
    assert_eq!(total, 80);
}

// ---- The characters that only large tables deal ----
#[test]
fn the_quartermaster_draws_three_cards() {
    let g = next_turn("quartermaster", &[]);
    assert_eq!(cards_in(&g, 1), 3);
}
#[test]
fn the_medic_recovers_two_health_with_a_field_kit() {
    let mut g = powered("medic", 0);
    g["duel"]["health"][0] = json!(1);
    let kit = card(&g, "Field kit", 0);
    hand(&mut g, 0, &[kit]);
    menu(&mut g, 0);
    choose(&mut g, 0, "Field kit");
    assert_eq!(g["duel"]["health"][0], 3);

    // On the last life, one health cancels the hit and one is kept.
    for (role, left) in [("medic", 2), ("villager", 1)] {
        let mut g = plain(&FIVE);
        g["players"][1]["role"] = json!(role);
        g["duel"]["health"][1] = json!(1);
        let (shot, kit) = (card(&g, "Warning shot", 0), card(&g, "Field kit", 0));
        hand(&mut g, 0, &[shot]);
        hand(&mut g, 1, &[kit]);
        menu(&mut g, 0);
        choose(&mut g, 0, "Beck");
        choose(&mut g, 1, "Take the hit");
        choose(&mut g, 1, "Play Field kit");
        assert_eq!(g["duel"]["health"][1], left, "{role}");
        assert_eq!(g["players"][1]["dead"], false);
    }
}
#[test]
fn the_undertaker_draws_two_when_another_player_falls() {
    let mut g = plain(&FIVE);
    g["players"][2]["role"] = json!("undertaker");
    g["duel"]["health"][1] = json!(1);
    let shot = card(&g, "Warning shot", 0);
    hand(&mut g, 0, &[shot]);
    menu(&mut g, 0);
    choose(&mut g, 0, "Beck");
    choose(&mut g, 1, "Take the hit");
    choose(&mut g, 1, "Fall");
    assert_eq!([cards_in(&g, 2), cards_in(&g, 3)], [2, 0]);
}
#[test]
fn the_vigilante_plays_two_warning_shots() {
    let mut g = powered("vigilante", 0);
    let shots = [0, 1, 2].map(|k| card(&g, "Warning shot", k));
    hand(&mut g, 0, &shots);
    menu(&mut g, 0);
    for left in [2, 1] {
        choose(&mut g, 0, "Beck");
        choose(&mut g, 1, "Take the hit");
        assert_eq!(cards_in(&g, 0), left);
    }
    assert!(!labels(&g, 0).iter().any(|l| l.contains("Beck")));
}
#[test]
fn large_tables_shuffle_in_more_decks() {
    for (n, decks) in [(10, 1), (11, 2), (16, 2), (17, 3), (20, 3)] {
        let g = table(n, 3);
        let mut ids: Vec<u64> = vec![];
        let mut add =
            |v: &Value| ids.extend(v.as_array().unwrap().iter().map(|k| k.as_u64().unwrap()));
        add(&g["deck"]);
        for p in g["players"].as_array().unwrap() {
            add(&p["hand"])
        }
        ids.sort_unstable();
        assert_eq!(ids, (0..80 * decks).collect::<Vec<_>>(), "{n}");
    }
}
#[test]
fn new_characters_wait_for_tables_that_need_them() {
    for n in 5..=20 {
        let mut met = std::collections::BTreeSet::new();
        for seed in 1..=60 {
            for p in table(n, seed)["players"].as_array().unwrap() {
                let role = p["role"].as_str().unwrap();
                if ["quartermaster", "medic", "undertaker", "vigilante"].contains(&role) {
                    met.insert(role.to_owned());
                }
            }
        }
        assert_eq!(met.len(), if n > 16 { 4 } else { 0 }, "{n}");
    }
}
#[test]
fn everyone_sees_how_many_turns_come_before_theirs() {
    let mut g = plain(&FIVE);
    g["players"][2]["dead"] = json!(true);
    let away = |i: usize| view(&g, i)["table"]["turnsAway"].clone();
    assert_eq!([0, 1, 3, 4].map(away), [0, 1, 2, 3].map(|k| json!(k)));
}
