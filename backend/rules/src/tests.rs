use super::*;

fn submit_as(game: &mut Game, seat: usize, mut cmd: Value) -> Result<(), String> {
    cmd["code"] = json!(game.code);
    cmd["revision"] = json!(game.revision);
    cmd["id"] = json!(format!("event-{}", game.revision));
    game.command(&format!("uid-{seat}"), &cmd)
}

fn act(g: &mut Game, seat: usize, cmd: Value) {
    submit_as(g, seat, cmd).unwrap();
}

fn lobby(size: usize, mode: &str, humans: usize, seed: u64) -> Game {
    let mut game = Game::create("ABCDEF", "uid-0", "One", seed).unwrap();
    act(
        &mut game,
        0,
        json!({"type":"settings","size":size,"mode":mode}),
    );
    for i in 1..humans {
        act(
            &mut game,
            i,
            json!({"type":"join","name":format!("Human {i}")}),
        );
    }
    game
}

fn assigned(roles: &[Role], mode: &str) -> Game {
    let mut game = lobby(roles.len(), mode, roles.len(), 12);
    act(&mut game, 0, json!({"type":"start"}));
    game.leader = 0;
    for (p, r) in game.players.iter_mut().zip(roles) {
        p.role = Some(*r);
    }
    game
}

fn five(mode: &str) -> Game {
    assigned(&[Seer, Assassin, Guardian, Villager, Minion], mode)
}

fn ballot(game: &mut Game, seat: usize, yes: bool) {
    act(game, seat, json!({"type":"vote","vote":yes}));
}

fn approve(game: &mut Game) {
    for i in 0..game.size {
        if game.players[i].alive {
            ballot(game, i, true);
        }
    }
    assert_eq!(game.phase, Team);
}

fn select(game: &mut Game, seats: &[usize]) {
    act(game, game.leader, json!({"type":"team","seats":seats}));
}

#[test]
fn lobby_membership_controls_and_stable_seats() {
    let mut g = lobby(5, "single", 2, 9);
    assert!(g.view("outsider").is_err());
    assert!(g.view("uid-0").unwrap()["players"][0].get("role").is_none());
    for (i, cmd) in [
        (1, json!({"type":"start"})),
        (1, json!({"type":"settings","mode":"double"})),
        (0, json!({"type":"settings","size":21})),
        (0, json!({"type":"settings","size":4})),
        (0, json!({"type":"settings","mode":"always"})),
        (1, json!({"type":"join","name":"repeat"})),
        (2, json!({"type":"join","name":"   "})),
    ] {
        let before = serde_json::to_value(&g).unwrap();
        assert!(submit_as(&mut g, i, cmd).is_err());
        assert_eq!(serde_json::to_value(&g).unwrap(), before);
    }
    act(&mut g, 1, json!({"type":"leave"}));
    assert!(g.view("uid-1").is_err());
    act(&mut g, 1, json!({"type":"join","name":"Two"}));
    act(&mut g, 0, json!({"type":"start"}));
    assert_eq!(g.actors(), vec!["uid-0", "uid-1"]);
    assert_eq!(g.view("uid-1").unwrap()["me"], 1);
    act(&mut g, 1, json!({"type":"leave"}));
    assert!(g.can_reclaim("uid-1"));
    assert!(g.view("uid-1").is_err());
    act(&mut g, 1, json!({"type":"rejoin"}));
    assert_eq!(g.view("uid-1").unwrap()["me"], 1);
    assert!(submit_as(&mut g, 0, json!({"type":"settings","mode":"double"})).is_err());
    assert!(submit_as(&mut g, 2, json!({"type":"join","name":"Late"})).is_err());
    assert!(submit_as(&mut g, 2, json!({"type":"vote","vote":true})).is_err());
}

#[test]
fn themes_are_host_lobby_settings_with_atomic_validation_and_replay() {
    let mut g = lobby(5, "single", 2, 9);
    assert_eq!(g.view_at(0)["theme"], "court");
    let before = serde_json::to_value(&g).unwrap();
    let lobby_players = g.view_at(0)["players"].clone();
    for invalid in [
        json!("unknown"),
        json!("Court"),
        json!(null),
        json!(42),
        json!({"spy":null}),
    ] {
        assert!(
            submit_as(
                &mut g,
                0,
                json!({"type":"settings","size":7,"mode":"double","theme":invalid})
            )
            .is_err()
        );
    }
    assert!(submit_as(&mut g, 1, json!({"type":"settings","theme":"spy"})).is_err());
    assert_eq!(serde_json::to_value(&g).unwrap(), before);
    for theme in ["orbit", "bay", "court", "spy"] {
        let command =
            json!({"type":"settings","code":g.code,"id":theme,"revision":g.revision,"theme":theme});
        let revision = g.revision;
        g.submit("uid-0", &command).unwrap();
        g = serde_json::from_value(serde_json::to_value(&g).unwrap()).unwrap();
        g.submit("uid-0", &command).unwrap();
        let mut stale = command.clone();
        stale["id"] = json!("stale");
        stale["theme"] = json!("court");
        assert!(g.submit("uid-0", &stale).is_err());
        assert_eq!(g.revision, revision + 1);
        assert_eq!(g.view("uid-1").unwrap()["theme"], theme);
        assert_eq!(g.view_at(0)["players"], lobby_players);
    }
    act(
        &mut g,
        0,
        json!({"type":"settings","size":8,"mode":"final"}),
    );
    act(&mut g, 0, json!({"type":"start"}));
    assert!(submit_as(&mut g, 0, json!({"type":"settings","theme":"bay"})).is_err());
    assert_eq!(g.view_at(1)["theme"], "spy");
    g.finish("evil", "fixture");
    assert!(submit_as(&mut g, 0, json!({"type":"settings","theme":"bay"})).is_err());
    assert_eq!(g.view_at(1)["theme"], "spy");
}

#[test]
fn stable_disguises_survive_old_saves_lobby_churn_and_bot_fill() {
    let mut saved = serde_json::to_value(lobby(10, "double", 6, 42)).unwrap();
    saved.as_object_mut().unwrap().remove("theme");
    for p in saved["players"].as_array_mut().unwrap() {
        p.as_object_mut().unwrap().remove("disguise");
    }
    let mut g: Game = serde_json::from_value(saved).unwrap();
    let initial = g.view("uid-5").unwrap();
    assert_eq!(initial["theme"], "court");
    assert_eq!(initial["players"][5]["disguise"], 6);
    act(&mut g, 1, json!({"type":"leave"}));
    act(
        &mut g,
        0,
        json!({"type":"settings","size":5,"theme":"orbit"}),
    );
    g = serde_json::from_value(serde_json::to_value(&g).unwrap()).unwrap();
    let resumed = g.view("uid-5").unwrap();
    assert_eq!(resumed["me"], 4);
    assert_eq!(resumed["players"][4], initial["players"][5]);
    act(
        &mut g,
        0,
        json!({"type":"settings","size":10,"theme":"bay"}),
    );
    assert!(submit_as(&mut g, 6, json!({"type":"join","name":"Human 5"})).is_err());
    act(
        &mut g,
        6,
        json!({"type":"join","name":"Human 6","disguise":6}),
    );
    assert_eq!(g.view_at(0)["players"][5]["disguise"], 2);
    let unchanged = g.view_at(0)["players"].clone();
    act(&mut g, 0, json!({"type":"start"}));
    g = serde_json::from_value(serde_json::to_value(&g).unwrap()).unwrap();
    for i in 0..10 {
        let v = g.view_at(i);
        assert_eq!(v["theme"], "bay");
        let mut ids = Vec::new();
        for (j, p) in v["players"].as_array().unwrap().iter().enumerate() {
            ids.push(p["disguise"].as_u64().unwrap());
            if j < 6 {
                assert_eq!(p["disguise"], unchanged[j]["disguise"]);
            } else {
                assert_eq!(p["bot"], true);
            }
            if i != j {
                assert!(p.get("role").is_none() && p.get("team").is_none());
            }
        }
        ids.sort_unstable();
        assert_eq!(ids, (1..=10).collect::<Vec<_>>());
    }
    for invalid in [2, 21] {
        let mut bad = serde_json::to_value(&g).unwrap();
        bad["players"][0]["disguise"] = json!(invalid);
        assert!(serde_json::from_value::<Game>(bad).is_err());
    }
}

#[test]
fn themes_and_disguises_do_not_change_the_deal_or_bot_decisions() {
    let mut reference = lobby(10, "final", 1, 32);
    act(&mut reference, 0, json!({"type":"start"}));
    for theme in ["court", "orbit", "bay", "spy"] {
        let mut g = lobby(10, "final", 1, 32);
        act(&mut g, 0, json!({"type":"settings","theme":theme}));
        act(&mut g, 0, json!({"type":"start"}));
        assert_eq!((g.random, g.leader), (reference.random, reference.leader));
        for (player, expected) in g.players.iter().zip(&reference.players) {
            assert_eq!(
                (player.role, player.disguise, player.vote),
                (expected.role, expected.disguise, expected.vote)
            );
        }
    }
}

#[test]
fn every_size_has_the_right_deck_and_mission_table() {
    let sizes = [
        [2, 3, 2, 3, 3],
        [2, 3, 4, 3, 4],
        [2, 3, 3, 4, 4],
        [3, 4, 4, 5, 5],
        [3, 4, 4, 5, 5],
        [3, 4, 4, 5, 5],
    ];
    for n in 5..=10 {
        let mut g = lobby(n, "single", 1, n as u64);
        act(&mut g, 0, json!({"type":"start"}));
        assert_eq!(g.players.len(), n);
        assert_eq!(
            g.players.iter().filter(|p| p.evil()).count(),
            [2, 2, 3, 3, 3, 4][n - 5]
        );
        assert!(g.players.iter().any(|p| p.role == Some(Assassin)));
        assert!(g.players.iter().any(|p| p.role == Some(Seer)));
        for (i, p) in g.players.iter().enumerate() {
            assert!(!g.players[..i].iter().any(|x| x.role == p.role));
        }
        for round in 1..=5 {
            g.round = round;
            assert_eq!(g.mission_size(), sizes[n - 5][round - 1]);
        }
    }
}

#[test]
fn votes_are_private_and_false_identities_match_for_humans_and_bots() {
    let mut g = assigned(
        &[
            Seer, Oracle, Tracker, Villager, Guardian, Assassin, Saboteur, Phantom,
        ],
        "single",
    );
    for (i, p) in g.players.iter().enumerate() {
        let view = g.view_at(i);
        assert_eq!(view["players"][i]["role"], json!(p.role));
        for (j, player) in view["players"].as_array().unwrap().iter().enumerate() {
            assert!(player.get("actor").is_none());
            if j != i {
                assert!(player.get("role").is_none() && player.get("team").is_none());
            }
        }
    }
    assert_eq!(g.view_at(0)["players"][5]["hint"], "Evil");
    assert!(g.view_at(0)["players"][6].get("hint").is_none());
    assert_eq!(g.view_at(5)["players"][6]["hint"], "Evil");
    assert_eq!(g.view_at(1)["players"][0]["hint"], "Possible Seer");
    assert_eq!(g.view_at(1)["players"][7]["hint"], "Possible Seer");
    let original = g.view_at(3);
    g.players[0].role = Some(Phantom);
    g.players[7].role = Some(Seer);
    g.players[0].vote = Some(false);
    assert_eq!(g.view_at(3), original);
    assert_eq!(bot::decide(&g.view_at(3)), bot::decide(&original));
    g.finish("good", "fixture");
    assert!(
        g.view_at(3)["players"]
            .as_array()
            .unwrap()
            .iter()
            .all(|p| p.get("role").is_some())
    );
}

#[test]
fn tied_leaders_rotate_three_times_without_resetting_external_state() {
    let mut g = assigned(
        &[Seer, Oracle, Tracker, Guardian, Assassin, Phantom],
        "single",
    );
    for proposal in 0..3 {
        assert_eq!(g.leader, proposal);
        for i in 0..6 {
            ballot(&mut g, i, i < 3);
        }
        assert_eq!(g.rejections, (proposal + 1) % 3);
    }
    assert_eq!((g.round, g.evil, g.leader), (2, 1, 3));
    assert_eq!(g.phase, Leader);
    assert!(g.players.iter().all(|p| p.vote.is_none()));
}

#[test]
fn team_and_ballot_validation_enforce_role_phase_and_alive_seats() {
    let mut g = five("single");
    ballot(&mut g, 1, true);
    assert!(submit_as(&mut g, 1, json!({"type":"vote","vote":true})).is_err());
    for i in [0, 2, 3, 4] {
        ballot(&mut g, i, true);
    }
    g.players[3].alive = false;
    for (i, seats) in [
        (1, vec![0, 1]),
        (0, vec![1, 1]),
        (0, vec![2, 3]),
        (0, vec![2]),
        (0, vec![0, 99]),
    ] {
        assert!(submit_as(&mut g, i, json!({"type":"team","seats":seats})).is_err());
    }
    select(&mut g, &[0, 4]);
    assert!(submit_as(&mut g, 1, json!({"type":"ability","target":0})).is_err());
    assert!(submit_as(&mut g, 0, json!({"type":"vote","vote":false})).is_err());
    assert!(submit_as(&mut g, 1, json!({"type":"vote","vote":true})).is_err());
    assert!(submit_as(&mut g, 2, json!({"type":"ability","target":3})).is_err());
    ballot(&mut g, 0, true);
    ballot(&mut g, 4, false);
    assert_eq!(g.phase, Mission);
    act(&mut g, 2, json!({"type":"skip"}));
    assert_eq!((g.phase, g.evil), (Leader, 1));
    assert!(!g.players[2].used);
}

#[test]
fn tracker_pairs_privately_once_and_cue_survives_reconnect() {
    for target in [0, 1] {
        let mut g = assigned(&[Seer, Assassin, Tracker, Villager, Minion], "final");
        approve(&mut g);
        select(&mut g, &[0, 3]);
        assert_eq!(g.phase, Team);
        assert!(submit_as(&mut g, 2, json!({"type":"ability","target":2})).is_err());
        act(&mut g, 2, json!({"type":"ability","target":target}));
        let [first, other] = g.effects.pair.unwrap();
        assert_eq!(first, target);
        assert_ne!(g.players[first].evil(), g.players[other].evil());
        ballot(&mut g, 0, true);
        assert!(g.view_at(0).get("beep").is_none());
        ballot(&mut g, 3, true);
        for i in 0..g.size {
            assert_eq!(
                g.view_at(i)["beep"].is_string(),
                [first, other].contains(&i)
            );
        }
        let id = g.view_at(first)["beep"].clone();
        assert_ne!(id, g.view_at(other)["beep"]);
        approve(&mut g);
        assert!(!g.actions(2).contains(&"ability"));
        assert_eq!(g.view_at(first)["beep"], id);
    }
}

#[test]
fn round_four_and_simultaneous_modifiers_use_effective_fail_threshold() {
    for (sabotage, rig, evil_points) in [(false, false, 1), (true, false, 2), (true, true, 1)] {
        let mut g = assigned(
            &[Seer, Assassin, Fixer, Saboteur, Oracle, Soldier, Villager],
            "final",
        );
        g.round = 4;
        g.good = 2;
        g.evil = 1;
        approve(&mut g);
        select(&mut g, &[0, 1, 3, 4]);
        act(
            &mut g,
            3,
            json!({"type":if sabotage {"ability"} else {"skip"}}),
        );
        for i in [0, 1, 3, 4] {
            ballot(&mut g, i, i != 3);
        }
        act(&mut g, 2, json!({"type":if rig {"ability"} else {"skip"}}));
        assert_eq!(g.evil, evil_points);
        assert_eq!(g.phase, if evil_points == 1 { Final } else { Leader });
    }
}

#[test]
fn simultaneous_protection_spends_attempt_and_modes_control_finale() {
    for mode in ["single", "double", "final"] {
        let mut g = five(mode);
        g.good = 2;
        g.round = 3;
        approve(&mut g);
        select(&mut g, &[0, 1]);
        if mode == "final" {
            assert!(submit_as(&mut g, 1, json!({"type":"ability","target":0})).is_err());
        } else {
            assert!(submit_as(&mut g, 1, json!({"type":"ability","target":1})).is_err());
            act(&mut g, 1, json!({"type":"ability","target":0}));
        }
        ballot(&mut g, 0, true);
        ballot(&mut g, 1, true);
        act(&mut g, 2, json!({"type":"ability","target":0}));
        assert!(g.players[0].alive);
        if mode == "single" {
            assert_eq!(g.view_at(0)["winner"], "good");
        } else {
            assert_eq!(g.phase, Final);
            assert!(submit_as(&mut g, 0, json!({"type":"guess","target":1})).is_err());
            act(
                &mut g,
                1,
                json!({"type":"guess","target":if mode == "double" {0} else {3}}),
            );
            assert_eq!(
                g.view_at(0)["winner"],
                if mode == "double" { "evil" } else { "good" }
            );
        }
        assert!(g.finished());
        assert!(
            g.players
                .iter()
                .enumerate()
                .all(|(i, _)| g.actions(i).is_empty())
        );
    }
}

#[test]
fn strike_on_seer_resolves_in_the_committed_event_before_any_ballot() {
    for guardian in [
        "absent",
        "spent",
        "skip-first",
        "skip-after",
        "other-target",
    ] {
        let mut g = five("single");
        if guardian == "absent" {
            g.players[2].role = Some(Oracle);
        }
        if guardian == "spent" {
            g.players[2].used = true;
        }
        approve(&mut g);
        select(&mut g, &[0, 1]);
        if guardian == "skip-first" {
            act(&mut g, 2, json!({"type":"skip"}));
        }
        let before = g.view_at(0);
        let cmd =
            json!({"type":"ability","target":0,"id":"strike","code":g.code,"revision":g.revision});
        g.submit("uid-1", &cmd).unwrap();
        if matches!(guardian, "skip-after" | "other-target") {
            let mut projected = g.view_at(0);
            projected["revision"] = before["revision"].clone();
            assert_eq!(projected, before);
            assert!(g.players[0].alive);
            let mut decision = if guardian == "skip-after" {
                json!({"type":"skip"})
            } else {
                json!({"type":"ability","target":2})
            };
            decision["id"] = json!("respond");
            decision["code"] = json!(g.code);
            decision["revision"] = json!(g.revision);
            g.submit("uid-2", &decision).unwrap();
        }
        assert!(g.finished());
        assert_eq!(g.view_at(0)["winner"], "evil");
        assert_eq!((g.good, g.evil), (0, 0));
        assert!(g.players.iter().all(|p| p.vote.is_none()));
        let revision = g.revision;
        g.command("uid-1", &cmd).unwrap();
        assert_eq!(g.revision, revision);
        assert!(submit_as(&mut g, 0, json!({"type":"vote","vote":true})).is_err());
    }
}

#[test]
fn protected_strike_is_private_and_order_independent() {
    for defender_first in [true, false] {
        let mut g = five("single");
        approve(&mut g);
        select(&mut g, &[0, 1]);
        let log = g.log.clone();
        for i in if defender_first { [2, 1] } else { [1, 2] } {
            act(&mut g, i, json!({"type":"ability","target":0}));
        }
        assert_eq!(g.log, log);
        assert_eq!(g.effects.attempt, None);
        assert!(g.players[0].alive && g.players[1].used);
        ballot(&mut g, 0, true);
        ballot(&mut g, 1, true);
        assert_eq!(g.good, 1);
    }
}

#[test]
fn eliminated_voter_is_not_required_or_invented_and_crown_skips_dead_seats() {
    for already_voted in [true, false] {
        let mut g = five("single");
        g.leader = 1;
        approve(&mut g);
        select(&mut g, &[1, 2]);
        act(&mut g, 2, json!({"type":"skip"}));
        if already_voted {
            ballot(&mut g, 2, true);
        }
        act(&mut g, 1, json!({"type":"ability","target":2}));
        assert!(!g.players[2].alive);
        assert!(g.actions(2).is_empty());
        assert!(submit_as(&mut g, 2, json!({"type":"vote","vote":true})).is_err());
        ballot(&mut g, 1, true);
        assert_eq!(g.leader, 3);
        assert_eq!(g.mission_size(), 3);
        assert!(
            g.log
                .last()
                .unwrap()
                .contains(if already_voted { "2 pass" } else { "1 pass" })
        );
    }
}

#[test]
fn mission_strike_cannot_target_a_dead_seat() {
    let mut g = five("single");
    g.players[3].alive = false;
    approve(&mut g);
    select(&mut g, &[1, 2]);
    let before = serde_json::to_vec(&g).unwrap();
    assert!(submit_as(&mut g, 1, json!({"type":"ability","target":3})).is_err());
    assert_eq!(serde_json::to_vec(&g).unwrap(), before);
}

// One elimination per normal game cannot create either survivor ending.
#[test]
fn survivor_endings_hold_for_prepared_states() {
    for (dead, winner) in [(vec![1, 4], "good"), (vec![2, 3], "evil")] {
        let mut g = five("single");
        for i in dead {
            g.players[i].alive = false;
        }
        g.check_survivors();
        assert_eq!(g.view_at(0)["winner"], winner);
    }
}

fn vote_at(id: &str, revision: u64, yes: bool) -> Value {
    json!({"type":"vote","code":"ABCDEF","revision":revision,"id":id,"vote":yes})
}

#[test]
fn concurrent_votes_share_one_ballot_but_never_cross_proposals() {
    let mut g = lobby(10, "final", 10, 9);
    act(&mut g, 0, json!({"type":"start"}));
    let open = g.revision;
    let leader = g.leader;
    for i in 0..10 {
        let actor = format!("uid-{i}");
        let cmd = vote_at("reject", open, false);
        g.submit(&actor, &cmd).unwrap();
        g = serde_json::from_value(serde_json::to_value(g).unwrap()).unwrap();
        g.submit(&actor, &cmd).unwrap();
        assert_eq!(g.revision, open + i + 1);
        assert!(g.submit(&actor, &vote_at("reject", open, true)).is_err());
        assert!(g.submit(&actor, &vote_at("again", open, true)).is_err());
    }
    g.advance().unwrap();
    assert_eq!(g.phase, Leader);
    assert_ne!(g.leader, leader);
    assert_eq!(g.rejections, 1);
    let next = g.revision;
    assert!(g.submit("uid-0", &vote_at("late", open, true)).is_err());
    assert!(
        g.submit("uid-0", &vote_at("early", next + 1, true))
            .is_err()
    );
    for i in (0..10).rev() {
        g.submit(&format!("uid-{i}"), &vote_at("accept", next, true))
            .unwrap();
    }
    g.advance().unwrap();
    assert_eq!(g.phase, Team);
    assert_eq!(g.revision, next + 11);
}

#[test]
fn concurrent_mission_votes_require_continuous_eligibility() {
    let mut g = five("final");
    approve(&mut g);
    select(&mut g, &[0, 2]);
    let open = g.revision;
    act(&mut g, 2, json!({"type":"skip"}));
    let eligible = g.revision;
    // The Guardian could only skip or use an ability at the original revision.
    assert!(g.submit("uid-2", &vote_at("early", open, true)).is_err());
    assert!(g.submit("uid-1", &vote_at("off-team", open, true)).is_err());
    assert!(g.submit("uid-0", &vote_at("illegal", open, false)).is_err());
    g.command("uid-0", &vote_at("pass", open, true)).unwrap();
    g.command("uid-2", &vote_at("pass", eligible, true))
        .unwrap();
    assert_eq!((g.good, g.evil, g.round), (1, 0, 2));
    assert!(g.submit("uid-0", &vote_at("late", eligible, true)).is_err());
    assert!(!g.view_at(0).to_string().contains("vote_since"));
}

#[test]
fn older_checkpoints_require_a_fresh_vote_and_other_actions_stay_strict() {
    let mut saved = serde_json::to_value(five("final")).unwrap();
    for player in saved["players"].as_array_mut().unwrap() {
        player.as_object_mut().unwrap().remove("vote_since");
    }
    let mut g: Game = serde_json::from_value(saved).unwrap();
    let current = g.revision;
    assert!(
        g.submit("uid-0", &vote_at("late", current - 1, true))
            .is_err()
    );
    g.submit("uid-0", &vote_at("ok", current, true)).unwrap();
    let open = g.revision;
    g.submit("uid-1", &vote_at("a", open, true)).unwrap();
    assert!(g.accepts_revision("uid-2", &vote_at("b", open, true)));
    assert!(!g.accepts_revision("uid-2", &json!({"type":"skip","revision":open})));
    assert!(!g.accepts_revision("uid-2", &json!({"type":"vote"})));
}

#[test]
fn durable_retry_after_vote_commit_resolves_once_and_rejects_stale_commands() {
    let mut g = five("final");
    g.evil = 2;
    g.round = 3;
    approve(&mut g);
    select(&mut g, &[0, 1]);
    act(&mut g, 2, json!({"type":"skip"}));
    ballot(&mut g, 0, true);
    let before = g.revision;
    let mut cmd = json!({"type":"vote","vote":false,"code":g.code,"id":"ballot","revision":before});
    g.submit("uid-1", &cmd).unwrap();
    assert_eq!(g.revision, before + 1);
    assert_eq!(g.phase, Mission);
    let data = serde_json::to_vec(&g).unwrap();
    let mut retry: Game = serde_json::from_slice(&data).unwrap();
    retry.submit("uid-1", &cmd).unwrap();
    assert_eq!(retry.revision, before + 1);
    retry.advance().unwrap();
    g.advance().unwrap();
    assert_eq!(retry.revision, before + 2);
    assert_eq!(retry.view_at(0)["winner"], "evil");
    retry.command("uid-1", &cmd).unwrap();
    cmd["vote"] = json!(true);
    assert!(retry.submit("uid-1", &cmd).is_err());
    cmd["id"] = json!("other");
    assert!(retry.submit("uid-1", &cmd).is_err());
    assert_eq!(
        serde_json::to_vec(&retry).unwrap(),
        serde_json::to_vec(&g).unwrap()
    );
}

#[test]
fn solo_mixed_and_full_human_matches_finish_across_all_sizes_and_modes() {
    let mut winners = std::collections::HashSet::new();
    let mut eliminated_solo = false;
    for n in 5..=10 {
        for mode in ["single", "double", "final"] {
            for humans in [1, 2, n] {
                for seed in 0..6 {
                    let mut g = lobby(n, mode, humans, seed);
                    act(&mut g, 0, json!({"type":"start"}));
                    for _ in 0..256 {
                        if g.finished() {
                            break;
                        }
                        let i = (0..humans)
                            .find(|&i| !g.actions(i).is_empty())
                            .expect("stalled");
                        let v = g.view(&format!("uid-{i}")).unwrap();
                        act(&mut g, i, bot::decide(&v));
                    }
                    assert!(g.finished());
                    eliminated_solo |= humans == 1 && !g.players[0].alive && g.round > 1;
                    winners.insert(g.outcome.unwrap().0);
                }
            }
        }
    }
    assert_eq!(winners.len(), 2);
    assert!(eliminated_solo);
}

mod comebacks;
mod large_rooms;
mod live_table;
mod lobby_changes;
