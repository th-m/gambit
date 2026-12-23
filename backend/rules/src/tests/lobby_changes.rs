use super::*;

fn send(g: &mut Game, actor: &str, mut cmd: Value, now: u64) -> Result<(), String> {
    cmd["code"] = json!(g.code);
    cmd["id"] = json!(format!("v2-{}", g.revision));
    if cmd["type"] != "join" && cmd["type"] != "rejoin" {
        cmd["revision"] = json!(g.revision);
    }
    g.submit_at(actor, &cmd, !actor.starts_with("guest"), now)
}

fn ok(g: &mut Game, actor: &str, cmd: Value) {
    send(g, actor, cmd, 0).unwrap();
}

fn reject(g: &mut Game, actor: &str, cmd: Value) {
    let before = serde_json::to_value(&*g).unwrap();
    assert!(send(g, actor, cmd, 0).is_err());
    assert_eq!(before, serde_json::to_value(&*g).unwrap());
}

#[test]
fn room_entry_precedes_name_confirmation_and_contacts_stay_out_of_state() {
    let mut g = Game::create_lobby("ABCDEF", "uid-0", 42).unwrap();
    assert_eq!(g.view_at(0)["canStart"], false);
    ok(&mut g, "guest-1", json!({"type":"join","name":"ignored"}));
    let member = g.view("guest-1").unwrap()["meMember"].clone();
    let labels = std::collections::HashMap::from([
        (
            "uid-0".to_owned(),
            "a.long.email.username.for.testing@example.test".to_owned(),
        ),
        ("guest-1".to_owned(), "+12025550123".to_owned()),
    ]);
    let mut view = g.view_at(1);
    assert_eq!(view["players"][1]["confirmed"], false);
    assert_eq!(view["players"][1]["name"], "Player #2");
    g.decorate_lobby(&mut view, &labels);
    assert_eq!(view["players"][0]["name"], labels["uid-0"]);
    assert_eq!(view["players"][1]["name"], labels["guest-1"]);
    assert!(!view.to_string().contains("uid-0"));
    let stored = serde_json::to_string(&g).unwrap();
    for label in labels.values() {
        assert!(!stored.contains(label));
    }

    ok(&mut g, "uid-0", json!({"type":"confirm","name":" Ash "}));
    ok(
        &mut g,
        "uid-0",
        json!({"type":"suggest","member":member,"name":"Alex Smith"}),
    );
    let mut view = g.view_at(1);
    g.decorate_lobby(&mut view, &labels);
    assert_eq!(view["players"][0]["name"], "Ash");
    assert_eq!(view["players"][1]["name"], "Alex Smith");
    assert_eq!(view["players"][1]["confirmed"], false);
    assert!(!g.actions(0).contains(&"start"));
    reject(&mut g, "uid-0", json!({"type":"start"}));
    reject(&mut g, "guest-1", json!({"type":"confirm","name":"ASH"}));
    reject(
        &mut g,
        "uid-0",
        json!({"type":"reserve","name":"alex  SMITH"}),
    );
    ok(
        &mut g,
        "guest-1",
        json!({"type":"confirm","name":"Alex Smith"}),
    );
    reject(&mut g, "uid-0", json!({"type":"remove","member":member}));
    ok(
        &mut g,
        "uid-0",
        json!({"type":"suggest","member":member,"name":"Alex S."}),
    );
    let p = &g.view_at(1)["players"][1];
    assert_eq!(p["suggestion"], "Alex S.");
    assert_eq!(p["name"], "Alex Smith");
    assert!(g.actions(0).contains(&"start"));
    ok(
        &mut g,
        "guest-1",
        json!({"type":"confirm","name":"Alex S."}),
    );
    ok(&mut g, "uid-0", json!({"type":"start"}));
    assert_eq!(g.view_at(1)["players"][1]["name"], "Alex S.");
    let names: std::collections::HashSet<_> =
        g.players.iter().map(|p| p.name.to_lowercase()).collect();
    assert_eq!(names.len(), 5);
    reject(&mut g, "guest-1", json!({"type":"confirm","name":"Late"}));
    reject(
        &mut g,
        "uid-0",
        json!({"type":"suggest","member":member,"name":"Late"}),
    );
}

#[test]
fn full_lobby_admits_one_approved_claimant_with_limited_access_until_approval() {
    let mut g = lobby(5, "single", 4, 42);
    ok(&mut g, "uid-0", json!({"type":"reserve","name":"Mira"}));
    let id = g.view_at(0)["reservations"][0]["id"].clone();
    let request = json!({"type":"request","reservation":id});
    for actor in ["guest-a", "guest-b"] {
        ok(&mut g, actor, json!({"type":"join"}));
        ok(&mut g, actor, request.clone());
        let view = g.view(actor).unwrap();
        assert_eq!(view["me"], -1);
        assert_eq!(view["players"], json!([]));
        assert_eq!(view["waiters"].as_array().unwrap().len(), 1);
        assert_eq!(view["waiters"][0]["requested"], id);
        reject(&mut g, actor, json!({"type":"confirm","name":"Mira"}));
    }
    assert_eq!(g.actors().len(), 6);
    assert_eq!(g.view_at(1)["waiters"], json!([]));
    assert_eq!(g.view_at(0)["waiters"].as_array().unwrap().len(), 2);
    let a = g.view("guest-a").unwrap()["meMember"].clone();
    let b = g.view("guest-b").unwrap()["meMember"].clone();
    let approve = json!({"type":"approve","reservation":id,"member":b});
    reject(&mut g, "uid-0", json!({"type":"start"}));
    reject(&mut g, "guest-b", approve.clone());
    reject(&mut g, "uid-1", approve.clone());
    ok(&mut g, "guest-b", json!({"type":"withdraw"}));
    reject(&mut g, "uid-0", approve.clone());
    ok(&mut g, "guest-b", request.clone());
    ok(
        &mut g,
        "uid-0",
        json!({"type":"deny","reservation":id,"member":b}),
    );
    reject(&mut g, "uid-0", approve.clone());
    ok(&mut g, "guest-b", request);
    let mut g: Game = serde_json::from_value(serde_json::to_value(g).unwrap()).unwrap();
    ok(&mut g, "uid-0", approve);
    reject(
        &mut g,
        "uid-0",
        json!({"type":"approve","reservation":id,"member":a}),
    );
    assert!(g.view("guest-a").is_err());
    assert_eq!(g.actors().len(), 5);
    let view = g.view("guest-b").unwrap();
    assert_eq!(view["me"], 4);
    assert_eq!(view["meMember"], b);
    assert_eq!(view["players"][4]["suggestion"], "Mira");
    assert_eq!(view["players"][4]["confirmed"], false);
    assert_eq!(view["canStart"], false);
    ok(&mut g, "guest-b", json!({"type":"confirm","name":"Mira"}));
    assert!(g.ready());
}

#[test]
fn reservations_count_against_capacity_and_assignment_never_duplicates_a_seat() {
    let mut g = lobby(6, "single", 3, 12);
    ok(&mut g, "guest-a", json!({"type":"join"}));
    let member = g.view("guest-a").unwrap()["meMember"].clone();
    for label in ["Ada", "Bea"] {
        ok(&mut g, "uid-0", json!({"type":"reserve","name":label}));
    }
    let r = g.view_at(0)["reservations"].clone();
    reject(&mut g, "uid-0", json!({"type":"settings","size":5}));
    reject(&mut g, "uid-0", json!({"type":"reserve","name":"Clyde"}));
    reject(&mut g, "guest-a", json!({"type":"confirm","name":"bEA"}));
    ok(
        &mut g,
        "guest-a",
        json!({"type":"request","reservation":r[1]["id"]}),
    );
    ok(&mut g, "guest-b", json!({"type":"join"}));
    ok(
        &mut g,
        "uid-0",
        json!({"type":"assign","member":member,"reservation":r[0]["id"]}),
    );
    let view = g.view("guest-a").unwrap();
    assert_eq!(view["players"][3]["suggestion"], "Ada");
    assert!(view["players"][3].get("requested").is_none());
    assert_eq!(g.view("guest-b").unwrap()["me"], 4);
    ok(
        &mut g,
        "uid-0",
        json!({"type":"release","reservation":r[1]["id"]}),
    );
    ok(&mut g, "uid-0", json!({"type":"remove","member":member}));
    ok(&mut g, "guest-a", json!({"type":"join"}));
    assert_ne!(g.view("guest-a").unwrap()["meMember"], member);
    reject(&mut g, "uid-0", json!({"type":"remove","member":member}));
    assert_eq!(g.view("guest-b").unwrap()["players"][3]["disguise"], 5);
}

#[test]
fn host_departure_preserves_settings_and_skips_guests_and_pending_claims() {
    let mut g = Game::create_lobby("ABCDEF", "host", 9).unwrap();
    ok(
        &mut g,
        "host",
        json!({"type":"settings","theme":"bay","timers":{"vote":5,"team":75,"action":300}}),
    );
    ok(&mut g, "host", json!({"type":"reserve","name":"Dee"}));
    let id = g.view_at(0)["reservations"][0]["id"].clone();
    for actor in ["guest-1", "claimant", "new-host"] {
        ok(&mut g, actor, json!({"type":"join","eligible_host":true}));
    }
    ok(
        &mut g,
        "claimant",
        json!({"type":"request","reservation":id}),
    );
    ok(&mut g, "host", json!({"type":"leave"}));
    let view = g.view("new-host").unwrap();
    assert_eq!(view["host"], 2);
    assert_eq!(view["theme"], "bay");
    assert_eq!(
        view["timers"],
        json!({"vote":5,"team":75,"action":300,"day":180})
    );
    assert_eq!(view["players"][1]["requested"], id);
    assert!(g.actions(2).contains(&"settings"));
    reject(&mut g, "guest-1", json!({"type":"settings","size":6}));
    reject(&mut g, "host", json!({"type":"settings","size":6}));
    ok(&mut g, "new-host", json!({"type":"leave"}));
    assert!(g.finished());
    assert!(g.actors().is_empty());
    assert!(g.view("guest-1").is_err());
}

#[test]
fn only_host_can_set_whole_second_timers_within_bounds() {
    let mut g = lobby(5, "final", 5, 4);
    for invalid in [
        json!({"vote":4,"team":60,"action":30}),
        json!({"vote":30,"team":301,"action":30}),
        json!({"vote":30,"team":60,"action":10.5}),
        json!({"vote":30,"team":60}),
        json!({"vote":30,"team":60,"action":30,"day":301}),
        json!([30, 60, 30]),
    ] {
        reject(
            &mut g,
            "uid-0",
            json!({"type":"settings","size":6,"timers":invalid}),
        );
    }
    let valid = json!({"type":"settings","timers":{"vote":5,"team":300,"action":20}});
    reject(&mut g, "uid-1", valid.clone());
    ok(&mut g, "uid-0", valid.clone());
    send(&mut g, "uid-0", json!({"type":"start"}), 40_000).unwrap();
    assert_eq!(g.deadline_ms(), Some(45_000));
    reject(&mut g, "uid-0", valid);
}

#[test]
fn timeout_covers_only_the_missed_decision_and_replay_never_refreshes_the_timer() {
    let mut g = five("final");
    let open = g.revision;
    for seat in 1..5 {
        g.submit_at(
            &format!("uid-{seat}"),
            &vote_at("yes", open, true),
            true,
            10_000,
        )
        .unwrap();
    }
    assert_eq!(g.view_at(0)["deadline"], 30_000);
    assert!(g.view_at(1).get("deadline").is_none());
    let before = g.revision;
    g.advance_at(29_999).unwrap();
    assert_eq!(before, g.revision);
    assert!(
        g.submit_at("uid-0", &vote_at("expired", open, true), true, 30_000)
            .is_err()
    );
    let checkpoint = serde_json::to_vec(&g).unwrap();
    g.advance_at(30_000).unwrap();
    assert_eq!(g.phase, Team);
    assert_eq!(g.revision, before + 1);
    assert_eq!(g.deadline_ms(), Some(90_000));
    assert_eq!(g.view_at(0)["timeoutCount"], 1);
    assert_eq!(g.view_at(1)["timeoutCount"], 0);
    assert_eq!(g.view_at(1)["players"][0]["bot"], false);
    assert!(g.view_at(1)["players"][0].get("timeoutCount").is_none());
    let mut retry: Game = serde_json::from_slice(&checkpoint).unwrap();
    retry.advance_at(30_000).unwrap();
    retry.advance_at(30_000).unwrap();
    assert_eq!(
        serde_json::to_vec(&g).unwrap(),
        serde_json::to_vec(&retry).unwrap()
    );
    g.advance_at(90_000).unwrap();
    assert_eq!(g.phase, Mission);
    assert_eq!(g.view_at(0)["timeoutCount"], 2);
    assert_eq!(g.view_at(0)["deadline"], 120_000);
    assert!(
        g.submit_at("uid-0", &vote_at("stale", open, true), true, 90_001)
            .is_err()
    );
    send(&mut g, "uid-0", json!({"type":"vote","vote":true}), 90_001).unwrap();
    assert_eq!(g.players[0].vote, Some(true));
}

#[test]
fn private_optional_prompt_times_out_silently_before_a_fresh_required_vote() {
    let mut g = five("final");
    approve(&mut g);
    select(&mut g, &[0, 2]);
    let open = g.revision;
    ballot(&mut g, 0, true);
    assert!(g.view_at(0).get("deadline").is_none());
    g.advance_at(30_000).unwrap();
    let guardian = g.view_at(2);
    assert_eq!(guardian["actions"], json!(["vote"]));
    assert_eq!(guardian["timeoutCount"], 0);
    assert_eq!(guardian["deadline"], 60_000);
    assert!(!g.players[2].used);
    assert!(!g.accepts_revision("uid-2", &vote_at("stale", open, true)));
    g.advance_at(60_000).unwrap();
    assert_eq!((g.phase, g.good), (Leader, 1));
    assert_eq!(g.view_at(2)["timeoutCount"], 1);
    assert!(!g.players[2].used);
    assert_eq!(g.deadline_ms(), Some(90_000));
}

#[test]
fn rejoin_preserves_identity_and_blocks_overwriting_any_ballot() {
    let mut g = five("final");
    let initial = g.view_at(1);
    let open = g.revision;
    send(&mut g, "uid-1", json!({"type":"leave"}), 12_000).unwrap();
    assert!(g.can_reclaim("uid-1"));
    assert!(!g.can_reclaim("stranger"));
    assert!(g.view("uid-1").is_err());
    assert_eq!(g.view_at(2)["players"][1]["bot"], true);
    assert_eq!(g.actors().len(), 4);
    reject(&mut g, "stranger", json!({"type":"rejoin"}));
    send(&mut g, "uid-1", json!({"type":"rejoin"}), 13_000).unwrap();
    assert_eq!(g.view_at(1)["deadline"], 30_000);
    assert!(!g.accepts_revision("uid-1", &vote_at("old", open, true)));
    send(&mut g, "uid-1", json!({"type":"leave"}), 14_000).unwrap();
    g.advance_at(14_000).unwrap();
    let ballot = g.players[1].vote;
    assert!(ballot.is_some());
    let mut g: Game = serde_json::from_value(serde_json::to_value(g).unwrap()).unwrap();
    send(&mut g, "uid-1", json!({"type":"rejoin"}), 15_000).unwrap();
    assert!(!g.can_reclaim("uid-1"));
    assert_eq!(g.view_at(1)["players"][1], initial["players"][1]);
    assert!(g.actions(1).is_empty());
    reject(&mut g, "uid-1", json!({"type":"vote","vote":true}));
    assert_eq!(g.players[1].vote, ballot);
    send(&mut g, "uid-2", json!({"type":"vote","vote":false}), 16_000).unwrap();
    send(&mut g, "uid-2", json!({"type":"leave"}), 17_000).unwrap();
    g.advance_at(17_000).unwrap();
    send(&mut g, "uid-2", json!({"type":"rejoin"}), 18_000).unwrap();
    assert_eq!(g.players[2].vote, Some(false));
}

#[test]
fn pre_timer_checkpoint_gains_once_only_deadlines_and_stable_members() {
    let mut saved = serde_json::to_value(five("single")).unwrap();
    for key in ["host_member", "waiters", "reservations", "timers"] {
        saved.as_object_mut().unwrap().remove(key);
    }
    for p in saved["players"].as_array_mut().unwrap() {
        for key in [
            "member",
            "covered",
            "eligible_host",
            "requested",
            "suggestion",
            "deadline",
            "timeout_count",
        ] {
            p.as_object_mut().unwrap().remove(key);
        }
    }
    let mut g: Game = serde_json::from_value(saved).unwrap();
    let before = g.revision;
    g.advance_at(100_000).unwrap();
    g.advance_at(110_000).unwrap();
    assert_eq!(g.revision, before + 1);
    assert_eq!(g.deadline_ms(), Some(130_000));
    assert_eq!(g.view_at(0)["host"], 0);
    assert_eq!(g.view_at(4)["meMember"], 5);
}

#[test]
fn unattended_matches_finish_using_only_server_wakeups() {
    for mode in ["single", "double", "final"] {
        for size in 5..=10 {
            let mut g = lobby(size, mode, size, 42);
            act(&mut g, 0, json!({"type":"start"}));
            for _ in 0..100 {
                if g.finished() {
                    break;
                }
                let now = g.deadline_ms().expect("unfinished game has a decision");
                g.advance_at(now).unwrap();
                assert!(g.deadline_ms().is_none_or(|d| d > now));
            }
            assert!(g.finished());
            assert!(g.deadline_ms().is_none());
            assert!(g.players.iter().all(|p| p.actor.is_some()));
        }
    }
}
