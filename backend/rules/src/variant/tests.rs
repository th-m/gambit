use super::*;

fn presets() -> Value {
    serde_json::from_str(include_str!("../../../../preview/variant-defaults.json")).unwrap()
}

fn classic() -> Value {
    serde_json::from_str(include_str!("../../../../preview/variant-classic.json")).unwrap()
}

/// Every preset under both rulesets, since saved rooms keep the classic one.
fn both() -> Vec<(String, Value)> {
    [("reference", presets()), ("classic", classic())]
        .into_iter()
        .flat_map(|(rules, all)| {
            all.as_object()
                .unwrap()
                .iter()
                .map(|(mode, cfg)| (format!("{rules} {mode}"), cfg.clone()))
                .collect::<Vec<_>>()
        })
        .collect()
}

/// Characters are public where the dealt identity is the secret. A fallen
/// player's role is public in the reference hunt. Nothing else is.
fn assert_secret(view: &Value, config: &Value) {
    let reference = config["rules"] == 1;
    let mode = config["mode"].as_str().unwrap();
    for p in view["players"].as_array().unwrap() {
        let shown = reference
            && (matches!(mode, "marshal" | "hearing") || mode == "hunt" && p["alive"] == false);
        assert_eq!(p.get("role").is_some(), shown, "{mode}");
        assert_eq!(p.get("roleName").is_some(), shown, "{mode}");
        for key in ["side", "character", "trials", "hand", "answer"] {
            assert!(p.get(key).is_none(), "{mode} leaks {key}");
        }
        if let Some(id) = p.get("identity") {
            assert!(id == "marshal" || p["alive"] == false, "{mode} leaks {id}");
        }
    }
}

fn actor(i: usize) -> String {
    format!("auth-{i}")
}

fn command(g: &Game, mut action: Value) -> Value {
    action["code"] = json!(g.code);
    action["revision"] = json!(g.revision);
    action["id"] = json!(format!("event-{}", g.revision));
    action
}

fn submit(g: &mut Game, i: usize, action: Value, now: u64) -> Result<(), String> {
    let cmd = command(g, action);
    g.submit_at(&actor(i), &cmd, i == 0, now)
}

fn room(config: &Value) -> Game {
    room_from(config, 2954)
}

fn room_from(config: &Value, seed: u64) -> Game {
    let mut game = Game::create_hosted_lobby("ABCDEFGH", &actor(0), seed).unwrap();
    submit(
        &mut game,
        0,
        json!({"type":"settings","size":8,"variant":config,
            "timers":{"vote":6,"team":7,"action":8}}),
        0,
    )
    .unwrap();
    for i in 0..8 {
        if i != 0 {
            submit(&mut game, i, json!({"type":"join"}), 0).unwrap();
        }
        submit(
            &mut game,
            i,
            json!({"type":"confirm","name":format!("Seat {i}")}),
            0,
        )
        .unwrap();
    }
    game
}

fn pending(g: &Game) -> Vec<usize> {
    g.players
        .iter()
        .enumerate()
        .filter_map(|(i, p)| p.deadline.map(|_| i))
        .collect()
}

#[test]
fn real_games_require_humans_and_validate_the_locked_rules() {
    let mut g = Game::create_hosted_lobby("ABCDEF", &actor(0), 11).unwrap();
    submit(&mut g, 0, json!({"type":"confirm","name":"Host"}), 0).unwrap();
    for config in [Value::Null, presets()["mission"].clone()] {
        submit(&mut g, 0, json!({"type":"settings","variant":config}), 0).unwrap();
        assert!(!g.ready());
        assert!(submit(&mut g, 0, json!({"type":"start"}), 0).is_err());
    }
    let mut g = room(&presets()["mission"]);
    let guest = g.view(&actor(1)).unwrap();
    assert!(guest["variant"].get("roles").is_none());
    assert_eq!(guest["variant"]["title"], presets()["mission"]["title"]);
    assert_eq!(g.view(&actor(0)).unwrap()["variant"], presets()["mission"]);
    let before = serde_json::to_value(&g).unwrap();
    let mut bad = presets()["hunt"].clone();
    bad["version"] = json!(99);
    assert!(submit(&mut g, 0, json!({"type":"settings","variant":bad}), 0).is_err());
    bad["version"] = json!(1);
    bad["roles"] = json!(["seer"]);
    assert!(submit(&mut g, 0, json!({"type":"settings","variant":bad}), 0).is_err());
    assert!(submit(&mut g, 1, json!({"type":"settings","variant":null}), 0).is_err());
    assert_eq!(before, serde_json::to_value(&g).unwrap());
    submit(&mut g, 0, json!({"type":"start"}), 0).unwrap();
    assert!(submit(&mut g, 0, json!({"type":"settings","variant":null}), 0).is_err());
    assert!(submit(&mut g, 0, json!({"type":"vote","vote":true}), 0).is_err());
    assert!(g.view("outsider").is_err());
}

#[test]
fn eight_human_seats_match_kernel_decisions_and_private_views_through_every_preset() {
    for (mode, config) in &both() {
        let mut g = room(config);
        let names = g.players.iter().map(|p| p.name.clone()).collect();
        let seed = g.clone().draw(u32::MAX as usize) as u32;
        let mut direct = gambit_variants::start(config, names, seed).unwrap();
        submit(&mut g, 0, json!({"type":"start"}), 1000).unwrap();
        let mut now = 1000;
        loop {
            assert_eq!(
                g.variant.as_ref().unwrap().state,
                direct,
                "{mode} checkpoint"
            );
            let seats = pending(&g);
            for i in 0..8 {
                let view = g.view(&actor(i)).unwrap();
                let expected = gambit_variants::view(&direct, i);
                assert_eq!(view["variantView"], expected, "{mode} seat {i}");
                assert_eq!(
                    seats.contains(&i),
                    !expected["options"].as_array().unwrap().is_empty()
                );
                assert_eq!(seats.contains(&i), view["actions"] == json!(["respond"]));
                assert!(view["variant"].get("roles").is_none());
                for private in [
                    "state", "receipts", "random", "prompts", "deck", "seed", "cfg",
                ] {
                    assert!(view.get(private).is_none() && expected.get(private).is_none());
                }
                if g.finished() {
                    for p in expected["players"].as_array().unwrap() {
                        assert!(p.get("hand").is_none() && p.get("answer").is_none());
                        assert!(p["roleName"].is_string());
                    }
                } else {
                    assert_secret(&expected, config);
                }
            }
            if g.finished() {
                assert_eq!(g.view(&actor(0)).unwrap()["winner"], direct["winner"]);
                assert_eq!(g.deadline_ms(), None);
                break;
            }
            let due = g.deadline_ms().expect("a decision must be pending");
            let wave = direct["wave"].clone();
            let revision = g.revision;
            for i in seats.into_iter().rev() {
                assert_eq!(g.deadline_ms(), Some(due));
                let choice = gambit_variants::recommend(&direct, i);
                let cmd = json!({"id":format!("{mode}-{wave}-{i}"),"revision":revision,"code":g.code,
                    "type":"respond","wave":wave,"choice":choice});
                now += 1;
                g.submit_at(&actor(i), &cmd, i == 0, now).unwrap();
                let after = g.revision;
                g.submit_at(&actor(i), &cmd, i == 0, now).unwrap();
                g.advance_at(now).unwrap();
                assert_eq!(g.revision, after);
                gambit_variants::act(&mut direct, i, choice).unwrap();
                // An open nomination settles as soon as one player speaks up.
                if direct["wave"] != wave {
                    break;
                }
            }
            assert!(g.revision < 2500, "{mode} stalled");
        }
    }
}

#[test]
fn retries_reclaims_and_deadline_races_count_each_response_once() {
    let mut g = room(&presets()["mission"]);
    submit(&mut g, 0, json!({"type":"start"}), 1000).unwrap();
    for now in 1001..1050 {
        if pending(&g).len() > 1 {
            break;
        }
        let i = pending(&g)[0];
        let state = &g.variant.as_ref().unwrap().state;
        let action = json!({"type":"respond","wave":state["wave"],"choice":gambit_variants::recommend(state,i)});
        submit(&mut g, i, action, now).unwrap();
    }
    let seats = pending(&g);
    assert!(seats.len() > 1);
    let (first, last) = (seats[0], seats[1]);
    let due = g.deadline_ms().unwrap();
    let wave = g.view(&actor(first)).unwrap()["variantView"]["wave"].clone();
    let response = command(&g, json!({"type":"respond","wave":wave,"choice":0}));
    let mut bad = response.clone();
    bad["choice"] = json!(100000);
    assert!(g.submit_at(&actor(first), &bad, false, due - 50).is_err());
    g.submit_at(&actor(first), &response, false, due - 40)
        .unwrap();
    assert!(g.submit_at(&actor(first), &bad, false, due - 39).is_err());
    assert!(
        submit(
            &mut g,
            first,
            json!({"type":"respond","wave":wave,"choice":0}),
            due - 39
        )
        .is_err()
    );
    let before = g.view(&actor(last)).unwrap()["variantView"].clone();
    submit(&mut g, last, json!({"type":"leave"}), due - 35).unwrap();
    assert!(g.view(&actor(last)).is_err());
    assert!(g.can_reclaim(&actor(last)));
    g.advance_at(due - 30).unwrap();
    assert_eq!(g.deadline_ms(), Some(due));
    assert_eq!(
        g.view(&actor(first)).unwrap()["players"][last]["bot"],
        false
    );
    g = serde_json::from_value(serde_json::to_value(&g).unwrap()).unwrap();
    submit(&mut g, last, json!({"type":"rejoin"}), due - 5).unwrap();
    let after = g.view(&actor(last)).unwrap();
    assert_eq!(after["variantView"], before);
    assert_eq!(after["deadline"], due);
    assert!(g.accepts_revision(&actor(last), &response));
    assert!(g.submit_at(&actor(last), &response, false, due).is_err());
    let mut direct = g.variant.as_ref().unwrap().state.clone();
    gambit_variants::advance_timeout(&mut direct).unwrap();
    let revision = g.revision;
    g.advance_at(due).unwrap();
    g.advance_at(due).unwrap();
    g.submit_at(&actor(first), &response, false, due + 1)
        .unwrap();
    assert_eq!(g.revision, revision + 1);
    assert_eq!(g.players[first].timeout_count, 0);
    assert_eq!(g.players[last].timeout_count, 1);
    assert_eq!(g.variant.as_ref().unwrap().state, direct);
    assert!(!g.accepts_revision(&actor(last), &response));
}

#[test]
fn classic_hosted_defaults_do_not_autoplay_absent_seats_or_change_old_games() {
    let mut g = room(&Value::Null);
    submit(&mut g, 0, json!({"type":"start"}), 1000).unwrap();
    let due = g.deadline_ms().unwrap();
    submit(&mut g, 1, json!({"type":"leave"}), 2000).unwrap();
    let mut old = serde_json::to_value(&g).unwrap();
    old.as_object_mut().unwrap().remove("human_only");
    let legacy: Game = serde_json::from_value(old).unwrap();
    assert_eq!(legacy.view(&actor(0)).unwrap()["players"][1]["bot"], true);
    g.advance_at(due - 1).unwrap();
    assert!(g.players[1].vote.is_none());
    assert_eq!(g.view(&actor(0)).unwrap()["players"][1]["away"], true);
    g.advance_at(due).unwrap();
    assert_eq!(g.rejections, 1);
    assert_eq!(g.players[1].timeout_count, 1);
    assert_eq!(g.phase, Leader);
    assert_eq!(g.deadline_ms(), Some(due + 6000));
}

#[test]
fn scheduled_wakes_finish_unattended_rooms_without_bots() {
    for (mode, config) in &both() {
        let mut g = room(config);
        submit(&mut g, 0, json!({"type":"start"}), 0).unwrap();
        let mut now = 0;
        while !g.finished() {
            assert!(g.revision < 20_000, "{mode} stalled");
            let deadline = g.deadline_ms().expect("every prompt has a deadline");
            assert!(deadline > now);
            assert!(g.players.iter().all(|p| p.actor.is_some()));
            let rev = g.revision;
            g.advance_at(deadline - 1).unwrap();
            assert_eq!(g.revision, rev);
            g.advance_at(deadline).unwrap();
            g.advance_at(deadline).unwrap();
            assert_eq!(g.revision, rev + 1);
            now = deadline;
        }
        assert!(g.deadline_ms().is_none());
        assert_eq!(g.actors().len(), 8);
    }
}

#[test]
fn configurable_timeout_and_rejected_team_use_their_own_clocks() {
    let mut config = classic()["mission"].clone();
    config["timeout"] = json!({"council":1});
    let mut g = room(&config);
    submit(&mut g, 0, json!({"type":"start"}), 1000).unwrap();
    assert_eq!(g.deadline_ms(), Some(7000));
    g.advance_at(7000).unwrap();
    // A council override of index 1 is Yes. Only the elected captain is asked
    // to choose a teammate and gets the host's full seven-second team clock.
    assert_eq!(pending(&g).len(), 1);
    assert_eq!(g.deadline_ms(), Some(14000));

    let mut plain = room(&classic()["mission"]);
    submit(&mut plain, 0, json!({"type":"start"}), 1000).unwrap();
    let wave = plain.view(&actor(0)).unwrap()["variantView"]["wave"].clone();
    for i in 0..8 {
        submit(
            &mut plain,
            i,
            json!({"type":"respond","wave":wave,"choice":1}),
            2000,
        )
        .unwrap();
    }
    assert_eq!(plain.deadline_ms(), Some(9000));
    plain.advance_at(9000).unwrap();
    assert_eq!(pending(&plain).len(), 8);
    assert_eq!(plain.deadline_ms(), Some(15000));
}

#[test]
fn two_private_shield_offers_spend_one_card_after_a_reconnect_retry_and_timeout() {
    let mut cfg = classic()["marshal"].clone();
    cfg["phases"][0]["reaction"] = json!("simultaneous");
    let mut g = room(&cfg);
    submit(&mut g, 0, json!({"type":"start"}), 1000).unwrap();
    // Play a legal attack from the current player's hand, then collect offers
    // from the same wave as a real room would. Never edit a private checkpoint.
    for now in 1001..1020 {
        if pending(&g).len() > 1 {
            break;
        }
        let i = pending(&g)[0];
        let v = &g.view(&actor(i)).unwrap()["variantView"];
        let choice = v["options"]
            .as_array()
            .unwrap()
            .iter()
            .position(|s| s.as_str().unwrap().contains(" · attack"))
            .unwrap_or(0);
        submit(
            &mut g,
            i,
            json!({"type":"respond","wave":v["wave"],"choice":choice}),
            now,
        )
        .unwrap();
    }
    let waiting = pending(&g);
    assert_eq!(waiting.len(), 8);
    let responders: Vec<_> = waiting
        .iter()
        .copied()
        .filter(|i| {
            g.view(&actor(*i)).unwrap()["variantView"]["options"]
                .as_array()
                .unwrap()
                .len()
                > 1
        })
        .collect();
    assert!(responders.len() >= 2);
    let (a, b) = (responders[0], responders[1]);
    let observer = *waiting.iter().find(|&&i| i != a && i != b).unwrap();
    let before = g.view(&actor(observer)).unwrap()["variantView"].clone();
    let due = g.deadline_ms().unwrap();
    let first = command(
        &g,
        json!({"type":"respond","wave":before["wave"],"choice":1}),
    );
    let mut second = first.clone();
    second["id"] = json!("second-offer");
    let mut expected = g.variant.as_ref().unwrap().state.clone();
    gambit_variants::act(&mut expected, a, 1).unwrap();
    gambit_variants::act(&mut expected, b, 1).unwrap();
    gambit_variants::advance_timeout(&mut expected).unwrap();
    g.submit_at(&actor(a), &first, false, due - 45).unwrap();
    assert_eq!(before, g.view(&actor(observer)).unwrap()["variantView"]);
    submit(&mut g, b, json!({"type":"leave"}), due - 30).unwrap();
    g = serde_json::from_value(serde_json::to_value(&g).unwrap()).unwrap();
    submit(&mut g, b, json!({"type":"rejoin"}), due - 10).unwrap();
    g.submit_at(&actor(b), &second, false, due - 1).unwrap();
    assert_eq!(g.deadline_ms(), Some(due));
    assert_eq!(before, g.view(&actor(observer)).unwrap()["variantView"]);
    g.advance_at(due).unwrap();
    let revision = g.revision;
    g.submit_at(&actor(a), &first, false, due + 1).unwrap();
    g.advance_at(due + 2).unwrap();
    assert_eq!(g.revision, revision);
    assert_eq!(g.variant.as_ref().unwrap().state, expected);
    let after = g.view(&actor(observer)).unwrap();
    let shields = after["variantView"]["publicLog"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|x| x.as_str().unwrap().contains("A shield protected"))
        .count();
    assert_eq!(shields, 1);
    assert_eq!(g.players[observer].timeout_count, 1);
    assert_eq!(g.players[a].timeout_count + g.players[b].timeout_count, 0);
}

#[test]
fn unsaved_catalog_inspection_uses_the_current_rules_and_never_deals() {
    let cfg = &presets()["mission"];
    let mut g = room(cfg);
    let action = |variant: &Value| json!({"type":"inspectCatalog","variant":variant,"size":8});
    let initial = serde_json::to_value(&g).unwrap();
    let inspect = |draft: &Value| g.inspect_catalog(&actor(0), &action(draft)).unwrap();
    let get = |data: &Value, id: &str| {
        data["characters"]
            .as_array()
            .unwrap()
            .iter()
            .find(|v| v["id"] == id)
            .unwrap()
            .clone()
    };
    for starter in presets().as_object().unwrap().values() {
        let data = inspect(starter);
        assert!(data["conflict"].is_null());
        assert_eq!(data["defaults"].as_array().unwrap().len(), 8);
        assert!(data["characters"].as_array().unwrap().len() >= 100);
        assert!(data.get("players").is_none());
    }
    let mut draft = cfg.clone();
    draft["roles"] = json!([
        "seer",
        "charmer",
        "oathkeeper",
        "oracle",
        "villager",
        "assassin",
        "insider",
        "minion"
    ]);
    draft["sides"] = json!({"charmer":"evil"});
    let preview = inspect(&draft);
    assert!(preview["conflict"].is_null());
    assert_eq!(get(&preview, "charmer")["side"], "evil");
    assert_ne!(
        get(&preview, "charmer")["objective"],
        get(&inspect(cfg), "charmer")["objective"]
    );
    let election = inspect(&presets()["election"]);
    assert_ne!(
        get(&preview, "usurper")["ability"],
        get(&election, "usurper")["ability"]
    );
    assert_ne!(
        get(&preview, "seer")["phase"],
        get(&inspect(&presets()["hunt"]), "seer")["phase"]
    );
    draft["roles"][3] = json!("oathkeeper");
    assert!(inspect(&draft)["conflict"].is_string());
    draft["roles"][3] = json!("oracle");
    draft["sides"] = json!({"seer":"evil"});
    assert!(inspect(&draft)["conflict"].is_string());
    assert!(g.inspect_catalog(&actor(1), &action(cfg)).is_err());
    assert!(g.inspect_catalog("outsider", &action(cfg)).is_err());
    let mut bad = action(cfg);
    bad["size"] = json!(100);
    assert!(g.inspect_catalog(&actor(0), &bad).is_err());
    assert_eq!(serde_json::to_value(&g).unwrap(), initial);
    submit(&mut g, 0, json!({"type":"start"}), 10).unwrap();
    assert!(g.inspect_catalog(&actor(0), &action(cfg)).is_err());
}

#[test]
fn older_deals_keep_their_original_eligibility_and_private_views() {
    let mut original = classic()["mission"].clone();
    original.as_object_mut().unwrap().remove("catalog");
    let mut g = room(&original);
    submit(&mut g, 0, json!({"type":"start"}), 10).unwrap();
    let mut saved = serde_json::to_value(&g).unwrap();
    let state = &mut saved["variant"]["state"];
    for key in ["sides", "catalog"] {
        state["cfg"].as_object_mut().unwrap().remove(key);
    }
    for p in state["players"].as_array_mut().unwrap() {
        for key in ["beep", "independent"] {
            p.as_object_mut().unwrap().remove(key);
        }
    }
    let mut restored: Game = serde_json::from_value(saved).unwrap();
    for i in 0..8 {
        let view = restored.view(&actor(i)).unwrap();
        assert!(view["variantView"].get("character").is_none());
        assert_eq!(view, g.view(&actor(i)).unwrap());
    }
    restored
        .advance_at(restored.deadline_ms().unwrap())
        .unwrap();
    assert!(
        restored.variant.as_ref().unwrap().state["wave"]
            .as_u64()
            .unwrap()
            > 1
    );
}

#[test]
fn tracker_reaches_two_opposing_seats_only_and_cues_survive_reconnect() {
    let mut cfg = presets()["hunt"].clone();
    let mut roles = gambit_variants::defaults(&cfg, 8).unwrap();
    roles[2] = "tracker".into();
    cfg["roles"] = json!(roles);
    let mut g = room(&cfg);
    submit(&mut g, 0, json!({"type":"start"}), 100).unwrap();
    for now in 101..160 {
        let views = (0..8)
            .map(|i| g.view(&actor(i)).unwrap())
            .collect::<Vec<_>>();
        let targets: Vec<_> = views.iter().filter(|v| v["beep"].is_string()).collect();
        if !targets.is_empty() {
            assert_eq!(targets.len(), 2);
            assert_ne!(targets[0]["beep"], targets[1]["beep"]);
            assert_ne!(
                targets[0]["variantView"]["side"],
                targets[1]["variantView"]["side"]
            );
            let saved: Game = serde_json::from_value(serde_json::to_value(&g).unwrap()).unwrap();
            for (i, v) in views.iter().enumerate() {
                let cued = v["beep"].is_string();
                assert_eq!(
                    v["variantView"]["log"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .any(|s| s == "Private · You have been tracked."),
                    cued
                );
                assert_eq!(v["variantView"]["beep"], u8::from(cued));
                assert_eq!(saved.view(&actor(i)).unwrap()["beep"], v["beep"]);
                if cued {
                    assert_ne!(v["variantView"]["role"], "tracker");
                }
            }
            return;
        }
        for i in pending(&g) {
            let v = &views[i]["variantView"];
            let choice =
                if v["role"] == "tracker" && v["prompt"].as_str().unwrap().starts_with("Tracker") {
                    1
                } else {
                    0
                };
            submit(
                &mut g,
                i,
                json!({"type":"respond","wave":v["wave"],"choice":choice}),
                now,
            )
            .unwrap();
        }
        assert!(!g.finished(), "no tracking cue before game over");
    }
    panic!("Tracker power did not resolve");
}

#[test]
fn every_catalog_role_reaches_its_own_seat_in_every_format() {
    let library: Value =
        serde_json::from_str(include_str!("../../../../preview/variant-catalog.json")).unwrap();
    let entries = library.as_array().unwrap();
    let ids = entries
        .iter()
        .map(|r| r["id"].as_str().unwrap())
        .collect::<std::collections::HashSet<_>>();
    assert!(ids.len() >= 100);
    assert_eq!(ids.len(), entries.len());
    for (label, starter) in &both() {
        let mode = starter["mode"].as_str().unwrap();
        let public = starter["rules"] == 1 && matches!(mode, "marshal" | "hearing");
        let base = room(starter);
        let defaults = gambit_variants::defaults(starter, 8).unwrap();
        let offered = gambit_variants::catalog(starter, 8).unwrap();
        let offered = offered.as_array().unwrap();
        for entry in entries {
            let id = entry["id"].as_str().unwrap();
            // A few roles exist only where their reference rules do.
            if !offered.iter().any(|r| r["id"] == id) {
                assert!(label != "reference hunt", "{id}");
                continue;
            }
            let flexible =
                entry["alignment"] == "either" && !(mode == "marshal" && id == "renegade");
            for flipped in [false, true].into_iter().take(if flexible { 2 } else { 1 }) {
                let mut g = if id == "changeling" {
                    // A deal that leaves this card at the table, not set aside.
                    room_from(starter, 2)
                } else {
                    base.clone()
                };
                let mut cfg = starter.clone();
                let mut roles = defaults.clone();
                // Preserve the Usurper, Nightbinder and Marshal win conditions.
                // The fourth and final slots are interchangeable filler seats.
                if !roles.iter().any(|r| r == id) {
                    let slot = if entry["alignment"] == "evil" || flipped {
                        7
                    } else {
                        3
                    };
                    roles[slot] = id.to_owned();
                }
                if id == "changeling" {
                    cfg["edition"] = json!("millers");
                    cfg["victory"] = json!([{"kind":"packGone","threshold":1,"timing":"now"},{"kind":"goodGone","threshold":1,"timing":"now"}]);
                    roles[6] = "wolf".into();
                }
                cfg["roles"] = json!(roles);
                if id == "medic" {
                    cfg["wounds"] = json!(true);
                }
                if flipped {
                    cfg["sides"] = json!({(id): "evil"});
                }
                let inspect = json!({"type":"inspectCatalog","size":8,"variant":cfg});
                let details = g.inspect_catalog(&actor(0), &inspect).unwrap();
                assert_eq!(details["conflict"], Value::Null, "{label}/{id}");
                let card = details["characters"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .find(|c| c["id"] == id)
                    .unwrap();
                assert_eq!(card["blocked"], "", "{label}/{id}");
                for field in ["name", "objective", "ability", "phase"] {
                    assert!(
                        card[field].as_str().is_some_and(|s| !s.is_empty()),
                        "{label}/{id} {field}"
                    );
                }
                submit(&mut g, 0, json!({"type":"settings","variant":cfg}), 1).unwrap();
                submit(&mut g, 0, json!({"type":"start"}), 2).unwrap();
                let mut found = false;
                for i in 0..8 {
                    let view = g.view(&actor(i)).unwrap();
                    let v = &view["variantView"];
                    assert!(view["variant"].get("roles").is_none());
                    assert_secret(v, starter);
                    if v["role"] == id {
                        assert_eq!(&v["character"], card, "{label}/{id}");
                        if public {
                            assert!(v["identity"].is_string());
                        } else if card["side"] == "neutral" {
                            assert_eq!(v["side"], "independent");
                        } else {
                            assert_eq!(v["side"], card["side"]);
                        }
                        if flipped && !public {
                            assert_eq!(v["side"], "evil");
                        }
                        found = true;
                    }
                }
                assert!(found, "{label}/{id}");
            }
        }
    }
}

/// The room adds a revision, a deadline and a live update to every submission.
/// None of them may show an outsider whether a secret group agreed.
#[test]
fn a_room_never_shows_whether_a_secret_vote_was_split() {
    let (g, coven) = (1..50)
        .map(|seed| {
            let mut g = room_from(&presets()["hearing"], seed);
            submit(&mut g, 0, json!({"type":"start"}), 1000).unwrap();
            let state = &g.variant.as_ref().unwrap().state;
            let coven: Vec<_> = (0..g.players.len())
                .filter(|&i| state["players"][i]["evil"] == true)
                .collect();
            (g, coven)
        })
        .find(|(_, coven)| coven.len() == 2)
        .unwrap();
    let others: Vec<_> = (0..g.players.len())
        .filter(|i| !coven.contains(i))
        .collect();
    let run = |split: bool, late: bool| {
        let mut g = serde_json::from_value::<Game>(serde_json::to_value(&g).unwrap()).unwrap();
        let log = g.view(&actor(others[0])).unwrap()["variantView"]["publicLog"].clone();
        let mut seen = vec![];
        let mut now = 2000;
        for _ in 0..2 {
            for i in pending(&g) {
                now += 700;
                if late && i == others[1] {
                    continue;
                }
                let wave = g.view(&actor(i)).unwrap()["variantView"]["wave"].clone();
                let options = g.view(&actor(i)).unwrap()["variantView"]["options"].clone();
                let second = split && i == coven[1] && options.as_array().unwrap().len() > 1;
                let choice = usize::from(second);
                submit(
                    &mut g,
                    i,
                    json!({"type":"respond","wave":wave,"choice":choice}),
                    now,
                )
                .unwrap();
                for &o in &others {
                    let v = g.view(&actor(o)).unwrap();
                    if v["variantView"]["publicLog"] != log {
                        return seen;
                    }
                    seen.push(v)
                }
            }
            if late {
                now = g.deadline_ms().unwrap();
                g.advance_at(now).unwrap();
                let v = g.view(&actor(others[0])).unwrap();
                if v["variantView"]["publicLog"] == log {
                    seen.push(v)
                }
            }
        }
        seen
    };
    for late in [false, true] {
        let agreed = run(false, late);
        assert!(agreed.len() > 2 * others.len());
        assert_eq!(agreed, run(true, late));
    }
}

/// Two players name someone at the same moment. The first one counts, and the
/// other is told to look again instead of having the click land somewhere else.
#[test]
fn only_the_first_open_nomination_counts() {
    let mut g = room(&presets()["hunt"]);
    submit(&mut g, 0, json!({"type":"start"}), 1000).unwrap();
    let mut now = 1000;
    while g.variant.as_ref().unwrap().state["step"] != "floor" {
        let i = pending(&g)[0];
        let wave = g.variant.as_ref().unwrap().state["wave"].clone();
        now += 1;
        submit(
            &mut g,
            i,
            json!({"type":"respond","wave":wave,"choice":0}),
            now,
        )
        .unwrap();
    }
    let wave = g.variant.as_ref().unwrap().state["wave"].clone();
    let seen = command(&g, json!({"type":"respond","wave":wave,"choice":1}));
    let (first, late) = (pending(&g)[2], pending(&g)[5]);
    g.submit_at(&actor(first), &seen, false, now + 1).unwrap();
    let state = g.variant.as_ref().unwrap().state.clone();
    assert_eq!(state["step"], "seconding");
    assert!(g.submit_at(&actor(late), &seen, false, now + 2).is_err());
    assert_eq!(g.variant.as_ref().unwrap().state, state);
    assert!(!pending(&g).contains(&first));
    // Silence from everyone else reopens the floor when the timer runs out.
    let due = g.deadline_ms().unwrap();
    g.advance_at(due).unwrap();
    let state = &g.variant.as_ref().unwrap().state;
    assert_eq!(state["step"], "floor");
    assert!(!pending(&g).contains(&first));
}

/// The clock each Werewolf step opens with, played on until the first ballot.
fn hunt_clocks(rules: u8, edition: Option<&str>, timers: Value) -> Vec<(String, u64)> {
    let all = if rules == 1 { presets() } else { classic() };
    let mut config = all["hunt"].clone();
    if let Some(edition) = edition {
        config["edition"] = json!(edition);
        if edition == "millers" {
            config["victory"][1]["kind"] = json!("goodGone");
        }
    }
    let mut g = room(&config);
    submit(&mut g, 0, json!({"type":"settings","timers":timers}), 0).unwrap();
    // A room saved before the day clock existed has no such field.
    let mut saved = serde_json::to_value(&g).unwrap();
    if timers.get("day").is_none() {
        saved["timers"].as_object_mut().unwrap().remove("day");
    }
    let mut g: Game = serde_json::from_value(saved).unwrap();
    submit(&mut g, 0, json!({"type":"start"}), 0).unwrap();
    let mut now = 0;
    let mut seen = Vec::new();
    while let Some(due) = g.deadline_ms().filter(|_| seen.len() < 40) {
        let step = g.variant.as_ref().unwrap().state["step"].as_str().unwrap();
        seen.push((step.to_owned(), (due - now) / 1000));
        now = due;
        g.advance_at(due).unwrap();
    }
    seen
}

#[test]
fn werewolf_days_run_on_their_own_clock() {
    let short = json!({"vote":6,"team":7,"action":8});
    let set = json!({"vote":6,"team":7,"action":8,"day":90});
    for (timers, day) in [(short.clone(), 180), (set, 90)] {
        for (edition, talk) in [("ultimate", "floor"), ("millers", "plurality")] {
            let seen = hunt_clocks(1, Some(edition), timers.clone());
            assert!(seen.iter().any(|(step, _)| step == talk), "{seen:?}");
            for (step, seconds) in seen {
                let talking = ["floor", "candidate", "badge", "plurality", "accusation"];
                if talking.contains(&step.as_str()) {
                    assert_eq!(seconds, day, "{edition} {step}");
                } else {
                    assert!(seconds <= 8, "{edition} {step} ran {seconds}");
                }
            }
        }
    }
    // The classic day keeps the voting clock.
    let classic = hunt_clocks(0, None, short);
    assert!(
        classic.iter().all(|(_, seconds)| *seconds <= 8),
        "{classic:?}"
    );
}
