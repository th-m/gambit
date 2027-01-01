use super::*;

fn send(g: &mut Game, actor: &str, mut cmd: Value, now: u64) -> Result<(), String> {
    cmd["code"] = json!(g.code);
    cmd["id"] = json!(format!("{actor}-{}-{now}", g.revision));
    cmd["revision"] = json!(g.revision);
    g.submit_at(actor, &cmd, !actor.starts_with("guest"), now)
}

/// An account hosts. Every other seat belongs to a guest, as at a real table.
fn table(play: bool) -> Game {
    let mut g = Game::create_hosted_lobby("ABCDEF", "host", 7).unwrap();
    g.enable_table();
    send(&mut g, "host", json!({"type":"confirm","name":"Alex"}), 0).unwrap();
    for i in 1..5 {
        let actor = format!("guest-{i}");
        send(&mut g, &actor, json!({"type":"join"}), 0).unwrap();
        let name = format!("Player {i}");
        send(&mut g, &actor, json!({"type":"confirm","name":name}), 0).unwrap();
    }
    if play {
        send(&mut g, "host", json!({"type":"start"}), 0).unwrap();
        g.advance_at(45_000).unwrap();
    }
    g
}

fn ask(g: &mut Game, actor: &str, name: &str, now: u64) -> String {
    send(g, actor, json!({"type":"requestReturn","name":name}), now).unwrap();
    let status = g.return_status(actor, now);
    assert_eq!(status["status"], "waiting");
    status["number"].as_str().unwrap().to_owned()
}
fn approve(g: &mut Game, actor: &str, seat: usize, number: &str, now: u64) -> Result<(), String> {
    let member = g.players[seat].member;
    send(
        g,
        actor,
        json!({"type":"approveReturn","member":member,"number":number}),
        now,
    )
}

const T: u64 = 50_000;

#[test]
fn a_new_phone_takes_over_the_same_seat_and_the_old_one_loses_it() {
    for play in [false, true] {
        let mut g = table(play);
        if play {
            let v = g.view("guest-2").unwrap();
            send(
                &mut g,
                "guest-2",
                json!({"type":"vote","vote":true,
                "decision":v["decision"]["id"],"prompt":v["decision"]["prompt"]}),
                T,
            )
            .unwrap();
        }
        let before = g.view("guest-2").unwrap();
        let deck = g.random;
        let number = ask(&mut g, "guest-new", " player  2 ", T);
        // Waiting reveals nothing and grants nothing.
        assert!(g.view("guest-new").is_err());
        assert!(!g.actors().contains(&"guest-new".to_owned()));
        assert!(send(&mut g, "guest-new", json!({"type":"join"}), T).is_err());
        approve(&mut g, "host", 2, &number, T + 15_000).unwrap();
        // The old phone keeps working until the new one arrives.
        assert!(g.view("guest-2").is_ok() && g.view("guest-new").is_err());
        let saved = serde_json::to_string(&g).unwrap();
        g = serde_json::from_str(&saved).unwrap();
        send(&mut g, "guest-new", json!({"type":"join"}), T + 16_000).unwrap();

        let after = g.view("guest-new").unwrap();
        for field in ["me", "meMember", "players", "actions", "size"] {
            assert_eq!(before[field], after[field], "{field}");
        }
        assert!(g.view("guest-2").is_err());
        assert!(!g.can_reclaim("guest-2"));
        assert_eq!(g.actors().len(), 5);
        assert_eq!(g.random, deck);
        // The whole table is told, without any identity.
        for actor in ["host", "guest-1", "guest-new"] {
            let v = g.view(actor).unwrap();
            assert_eq!(v["moved"]["member"], before["meMember"]);
            assert!(!v.to_string().contains("guest-"));
            assert!(v.get("returns").is_none());
        }
        // A second phone can't reuse the approval.
        assert!(send(&mut g, "guest-other", json!({"type":"join"}), T + 17_000).is_err());
    }
}

#[test]
fn only_the_host_or_the_seat_can_answer_and_only_with_the_number() {
    let mut g = table(true);
    let number = ask(&mut g, "guest-new", "Player 2", T);
    let late = T + 20_000;
    let wrong = if number == "0000" { "0001" } else { "0000" };
    for (actor, value) in [
        ("guest-1", number.as_str()),
        ("guest-new", &number),
        ("host", wrong),
        ("guest-2", wrong),
    ] {
        let before = serde_json::to_string(&g).unwrap();
        assert!(approve(&mut g, actor, 2, value, late).is_err(), "{actor}");
        assert_eq!(before, serde_json::to_string(&g).unwrap());
    }
    // No view carries the number. The person has to read it out.
    for actor in ["host", "guest-1", "guest-2"] {
        let v = g.view(actor).unwrap();
        assert_eq!(v.get("returns").is_some(), actor != "guest-1", "{actor}");
        if actor != "guest-1" {
            let row = v["returns"][0].as_object().unwrap();
            assert_eq!(
                row.keys().collect::<Vec<_>>(),
                ["closesAt", "member", "opensAt"]
            );
        }
    }
}

#[test]
fn the_seated_phone_can_refuse_before_the_host_may_answer() {
    let mut g = table(true);
    let member = g.players[2].member;
    let number = ask(&mut g, "guest-thief", "Player 2", T);
    assert!(approve(&mut g, "host", 2, &number, T + 14_999).is_err());
    send(
        &mut g,
        "guest-2",
        json!({"type":"refuseReturn","member":member}),
        T + 15_000,
    )
    .unwrap();
    assert_eq!(g.return_status("guest-thief", T + 15_000)["status"], "none");
    assert!(approve(&mut g, "host", 2, &number, T + 30_000).is_err());
    assert!(g.view("guest-2").is_ok());

    // Holding both phones needs no wait.
    let number = ask(&mut g, "guest-new", "Player 2", T + 31_000);
    approve(&mut g, "guest-2", 2, &number, T + 31_001).unwrap();
    send(&mut g, "guest-new", json!({"type":"join"}), T + 31_002).unwrap();
    assert!(g.view("guest-new").is_ok());
}

#[test]
fn a_rival_request_cannot_ride_on_someone_elses_number() {
    let mut g = table(true);
    ask(&mut g, "guest-thief", "Player 2", T);
    let number = ask(&mut g, "guest-new", "Player 2", T + 1);
    approve(&mut g, "host", 2, &number, T + 20_000).unwrap();
    assert!(send(&mut g, "guest-thief", json!({"type":"join"}), T + 20_001).is_err());
    send(&mut g, "guest-new", json!({"type":"join"}), T + 20_002).unwrap();
}

#[test]
fn accounts_unknown_names_members_and_finished_games_are_refused() {
    let mut g = table(true);
    for (actor, name) in [
        ("guest-new", "Alex"),
        ("guest-new", "Nobody"),
        ("guest-new", ""),
        ("guest-1", "Player 2"),
    ] {
        let cmd = json!({"type":"requestReturn","name":name});
        assert!(send(&mut g, actor, cmd, T).is_err(), "{actor} {name}");
    }
    let number = ask(&mut g, "guest-new", "Player 2", T);
    // An unused request or approval lapses.
    assert!(approve(&mut g, "host", 2, &number, T + 600_000).is_err());
    approve(&mut g, "host", 2, &number, T + 599_999).unwrap();
    assert!(send(&mut g, "guest-new", json!({"type":"join"}), T + 600_000).is_err());
    g.finish("good", "Done");
    assert!(send(&mut g, "guest-new", json!({"type":"join"}), T + 1).is_err());
    assert_eq!(g.return_status("guest-new", T)["status"], "none");
}

#[test]
fn an_empty_seat_needs_no_wait_and_its_old_phone_cannot_reclaim_it() {
    let mut g = table(true);
    send(&mut g, "guest-2", json!({"type":"leave"}), T).unwrap();
    assert!(g.can_reclaim("guest-2"));
    let number = ask(&mut g, "guest-new", "Player 2", T);
    approve(&mut g, "host", 2, &number, T).unwrap();
    send(&mut g, "guest-new", json!({"type":"join"}), T).unwrap();
    assert!(!g.can_reclaim("guest-2"));
    assert!(send(&mut g, "guest-2", json!({"type":"rejoin"}), T).is_err());
    assert_eq!(g.view("host").unwrap()["players"][2]["away"], false);
}

#[test]
fn another_player_answers_when_the_host_has_left() {
    let mut g = table(true);
    send(&mut g, "host", json!({"type":"leave"}), T).unwrap();
    let number = ask(&mut g, "guest-new", "Player 1", T);
    assert!(approve(&mut g, "guest-3", 1, &number, T + 20_000).is_err());
    approve(&mut g, "guest-2", 1, &number, T + 20_000).unwrap();
}

#[test]
fn a_flood_of_requests_stays_bounded_and_never_disturbs_play() {
    let mut g = table(true);
    let v = g.view("guest-3").unwrap();
    for i in 0..50 {
        ask(&mut g, &format!("guest-flood-{i}"), "Player 2", T);
    }
    assert_eq!(g.claims.len(), 20);
    let vote = json!({"type":"vote","vote":true,"id":"v","code":g.code,"revision":v["revision"],
        "decision":v["decision"]["id"],"prompt":v["decision"]["prompt"]});
    g.submit_at("guest-3", &vote, false, T).unwrap();
}
