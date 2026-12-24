use super::*;

fn setup(mode: &str) -> Value {
    let all: Value =
        serde_json::from_str(include_str!("../../../../preview/variant-defaults.json")).unwrap();
    all[mode].clone()
}
fn settings(size: usize, variant: Value) -> Value {
    json!({"type":"settings","size":size,"variant":variant})
}

#[test]
fn a_room_cannot_exceed_the_open_count() {
    let mut classic = setup("mission");
    classic["rules"] = json!(0);
    for (variant, most) in [
        (Value::Null, 20),
        (setup("mission"), 20),
        (setup("election"), 20),
        (setup("hunt"), 20),
        (setup("hearing"), 20),
        (setup("marshal"), 20),
    ] {
        let mut g = lobby(5, "single", 1, 3);
        act(&mut g, 0, settings(most, variant.clone()));
        assert_eq!(g.size, most);
        let error = submit_as(&mut g, 0, settings(most + 1, variant.clone())).unwrap_err();
        assert!(error.contains(&format!("5–{most} seats")), "{error}");
        if variant.is_object() {
            let ask = |n| json!({"size":n,"variant":variant});
            assert!(g.inspect_catalog("uid-0", &ask(most)).is_ok());
            assert!(g.inspect_catalog("uid-0", &ask(most + 1)).is_err());
        }
    }
    let mut g = lobby(5, "single", 1, 3);
    assert!(submit_as(&mut g, 0, settings(11, classic)).is_err());
}

#[test]
fn twenty_people_join_leave_and_rejoin() {
    let mut g = lobby(20, "single", 20, 4);
    assert!(submit_as(&mut g, 20, json!({"type":"join","name":"late"})).is_err());
    let distinct = |g: &Game| {
        let mut ids: Vec<_> = g.players.iter().map(|p| p.disguise).collect();
        ids.sort();
        assert_eq!(ids, (1..=20).collect::<Vec<_>>());
    };
    distinct(&g);
    let freed = g.players[13].disguise;
    act(&mut g, 13, json!({"type":"leave"}));
    act(&mut g, 20, json!({"type":"join","name":"late"}));
    assert_eq!(g.players[19].disguise, freed);
    distinct(&g);
    act(&mut g, 0, json!({"type":"start"}));
    let seat = g.seat("uid-20").unwrap();
    let (name, disguise) = (g.players[seat].name.clone(), g.players[seat].disguise);
    act(&mut g, 20, json!({"type":"leave"}));
    let mut g: Game = serde_json::from_value(serde_json::to_value(&g).unwrap()).unwrap();
    act(&mut g, 20, json!({"type":"rejoin"}));
    let seat = g.seat("uid-20").unwrap();
    assert_eq!(
        (&g.players[seat].name, g.players[seat].disguise),
        (&name, disguise)
    );
}

#[test]
fn switching_to_a_smaller_game_explains_itself() {
    let mut g = lobby(14, "single", 14, 5);
    let before = serde_json::to_value(&g).unwrap();
    let mut classic = setup("mission");
    classic["rules"] = json!(0);
    let error = submit_as(&mut g, 0, settings(10, classic)).unwrap_err();
    assert_eq!(error, "This game seats up to 10. 14 people are here.");
    assert_eq!(serde_json::to_value(&g).unwrap(), before);
}

#[test]
fn an_imported_ten_seat_lineup_is_not_stretched() {
    let mut g = lobby(5, "single", 1, 6);
    let mut fixed = setup("mission");
    fixed["roles"] = json!(gambit_variants::defaults(&fixed, 10).unwrap());
    act(&mut g, 0, settings(10, fixed.clone()));
    assert!(submit_as(&mut g, 0, settings(12, fixed)).is_err());
    assert_eq!(g.size, 10);
}

#[test]
fn a_lower_seat_count_never_drops_anyone() {
    let mut g = lobby(20, "single", 1, 6);
    for i in 1..12 {
        act(&mut g, i, json!({"type":"join","name":format!("P{i}")}));
    }
    let error = submit_as(&mut g, 0, json!({"type":"settings","size":11})).unwrap_err();
    assert!(error.contains("including every player"));
    assert_eq!(g.players.len(), 12);
}

#[test]
fn large_agent_casts() {
    for (n, good, evil, villagers, minions) in [
        (13, 8, 5, 3, 1),
        (16, 10, 6, 5, 2),
        (18, 11, 7, 6, 3),
        (20, 12, 8, 7, 4),
    ] {
        let mut g = lobby(n, "single", 1, 7);
        act(&mut g, 0, json!({"type":"start"}));
        let count = |role| g.players.iter().filter(|p| p.role == Some(role)).count();
        assert_eq!(g.players.len(), n);
        assert_eq!(g.players.iter().filter(|p| p.evil()).count(), evil);
        assert_eq!(n - evil, good);
        assert_eq!((count(Villager), count(Minion)), (villagers, minions));
        for role in [
            Seer, Oracle, Guardian, Tracker, Soldier, Assassin, Fixer, Phantom, Saboteur,
        ] {
            assert_eq!(count(role), 1, "{role:?} at {n}");
        }
    }
}

#[test]
fn large_agent_missions_follow_the_plan() {
    let mut g = lobby(20, "single", 1, 7);
    act(&mut g, 0, json!({"type":"start"}));
    for (n, crews, fails) in [
        (12, [4, 5, 5, 6, 6], [1, 1, 2, 2, 1]),
        (20, [5, 6, 6, 7, 7], [1, 1, 2, 2, 2]),
    ] {
        g.size = n;
        for round in 1..=5 {
            g.round = round;
            assert_eq!(g.mission_size(), crews[round - 1]);
            assert_eq!(g.view_at(0)["failsNeeded"], fails[round - 1]);
        }
    }
}

#[test]
fn large_agent_games_finish() {
    for n in [11, 15, 20] {
        for mode in ["single", "double", "final"] {
            for humans in [1, n] {
                let mut g = lobby(n, mode, humans, 9);
                act(&mut g, 0, json!({"type":"start"}));
                for _ in 0..1024 {
                    if g.finished() {
                        break;
                    }
                    let i = (0..humans)
                        .find(|&i| !g.actions(i).is_empty())
                        .expect("stalled");
                    let v = g.view(&format!("uid-{i}")).unwrap();
                    act(&mut g, i, bot::decide(&v));
                }
                assert!(g.finished(), "{n} {mode} {humans}");
            }
        }
    }
}
