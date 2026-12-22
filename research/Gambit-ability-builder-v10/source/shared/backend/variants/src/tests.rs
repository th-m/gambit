use super::*;
const MODES: [&str; 5] = ["mission", "election", "hunt", "hearing", "marshal"];

fn config(mode: &str) -> Value {
    serde_json::from_str::<Value>(include_str!("../../../preview/variant-defaults.json")).unwrap()
        [mode]
        .take()
}
fn names(n: usize) -> Vec<String> {
    (1..=n).map(|i| format!("Seat {i}")).collect()
}
fn game(mode: &str) -> Game {
    read(&start(&config(mode), names(8), 7).unwrap()).unwrap()
}
fn choose(g: &mut Game, decide: impl Fn(usize, &Prompt) -> usize) {
    let previous = g.wave;
    for (i, p) in g.data.prompts.iter_mut().enumerate() {
        if p.pending() {
            let option = decide(i, p);
            assert!(option < p.options.len(), "{p:?} received {option}");
            p.answer = Some(option);
        }
    }
    g.run().unwrap();
    assert!(g.wave > previous || g.winner.is_some());
}
fn target(p: &Prompt, t: usize) -> usize {
    p.options
        .iter()
        .position(|o| o.target == t && o.action != "skip")
        .unwrap()
}
fn copies(g: &Game) {
    let mut ids = g
        .deck
        .iter()
        .chain(&g.discard)
        .chain(&g.retired)
        .chain(g.players.iter().flat_map(|p| p.hand.iter().chain(&p.gear)))
        .copied()
        .collect::<Vec<_>>();
    ids.sort_unstable();
    let n = g.cfg.cards.deck.iter().map(|d| d.copies).sum();
    assert_eq!(ids, (0..n).collect::<Vec<_>>())
}

#[test]
fn defaults_complete_at_each_size_and_replay_exactly() {
    for mode in MODES {
        let c = config(mode);
        for n in 5..=10 {
            let a = autoplay(&c, names(n), 91).unwrap();
            assert_eq!(autoplay(&c, names(n), 91).unwrap(), a);
            assert!(matches!(
                a["winner"].as_str(),
                Some("good" | "evil" | "draw")
            ));
            assert!(a["round"].as_u64().unwrap() <= c["limit"].as_u64().unwrap());
        }
    }
}

#[test]
fn all_inactive_seats_reach_bounded_end() {
    for mode in MODES {
        let mut state = start(&config(mode), names(5), 391).unwrap();
        for _ in 0..500 {
            if !state["winner"].is_null() {
                break;
            }
            let wave = state["wave"].as_u64().unwrap();
            advance_timeout(&mut state).unwrap();
            assert!(state["wave"].as_u64().unwrap() > wave || !state["winner"].is_null());
        }
        assert!(!state["winner"].is_null(), "{mode}");
        assert!(advance_timeout(&mut state).is_err())
    }
}
#[test]
fn simultaneous_approval_private_and_timeout_rejects_captain() {
    let mut state = start(&config("mission"), names(8), 9).unwrap();
    let before = view(&state, 1);
    let original = state.clone();
    assert!(act(&mut state, 1, 4).is_err());
    assert_eq!(state, original);
    act(&mut state, 0, 1).unwrap();
    assert_eq!(view(&state, 1), before);
    assert!(act(&mut state, 0, 1).is_err());
    assert!(view(&state, 8).is_null());
    assert_eq!(before["players"][0]["role"], Value::Null);
    assert_eq!(before["random"], Value::Null);
    for i in 1..8 {
        act(&mut state, i, 2).unwrap()
    }
    assert_eq!(state["timer"], "team");
    let captain = state["captain"].clone();
    advance_timeout(&mut state).unwrap();
    assert_eq!(state["proposals"], 1);
    assert_eq!(state["step"], "approve");
    assert_ne!(state["captain"], captain);
    assert_eq!(state["crew"], json!([]))
}

#[test]
fn leader_claim_hidden_until_finale_and_priority_matters() {
    let mut g = game("mission");
    let leader = g.role("seer").unwrap();
    g.kill(leader);
    assert!(!g.check("now"));
    g.data.points = [3, 1];
    assert!(!g.check("now"));
    assert!(g.forced_end);
    assert!(g.check("end"));
    assert_eq!(g.winner.as_deref(), Some("evil"));

    let mut g = game("mission");
    g.cfg.victory.reverse();
    g.kill(g.role("seer").unwrap());
    g.data.points = [3, 1];
    assert!(g.check("end"));
    assert_eq!(g.winner.as_deref(), Some("good"))
}
#[test]
fn final_tied_score_uses_last_point_never_zero_tie() {
    let mut g = game("mission");
    assert!(!g.check("end"));
    g.data.points = [2, 2];
    g.data.last = Some(1);
    assert!(g.check("end"));
    assert_eq!(g.winner.as_deref(), Some("evil"))
}
#[test]
fn bounded_fallback_including_no_vote_and_no_score() {
    for fallback in ["sudden", "vote", "draw", "survivors", "good", "evil"] {
        let mut c = config("election");
        c["limit"] = json!(1);
        c["victory"] = json!([]);
        c["fallback"] = json!(fallback);
        let mut st = start(&c, names(8), 8).unwrap();
        for _ in 0..10 {
            if !st["winner"].is_null() {
                break;
            }
            advance_timeout(&mut st).unwrap();
        }
        assert_eq!(st["round"], if fallback == "sudden" { 2 } else { 1 });
        assert_eq!(
            st["winner"],
            match fallback {
                "good" | "survivors" => "good",
                "evil" => "evil",
                _ => "draw",
            }
        )
    }
}

#[test]
fn usurper_requires_previous_orders_and_accounts_are_private() {
    for prior in [1, 2] {
        let mut g = game("election");
        g.data.captain = g.role("usurper").unwrap();
        g.data.enacted[1] = prior;
        g.data.score[1] = 5; // includes unrelated mission points
        g.data.prompts.fill(Prompt::default());
        g.begin_round();
        choose(&mut g, |_, _| 0);
        choose(&mut g, |_, _| 1);
        if prior == 2 {
            assert_eq!(g.winner.as_deref(), Some("evil"));
            continue;
        }
        assert!(!g.mandate);
        assert_eq!(g.step, "discard");
        choose(&mut g, |_, _| 0);
        choose(&mut g, |_, _| 0);
        assert_eq!(g.step, "accounts");
        g.data.quiet = true;
        let mut state = serde_json::to_value(&g).unwrap();
        let private = view(&state, g.deputy);
        act(&mut state, g.captain, 2).unwrap();
        assert_eq!(private, view(&state, g.deputy));
        act(&mut state, g.deputy, 1).unwrap();
        assert_eq!(state["enacted"][1], 2);
        assert!(state["winner"].is_null());
        assert_eq!(state["mandate"], false);
    }
}
#[test]
fn parity_only_follows_the_day_vote() {
    let mut g = game("hunt");
    let good = g
        .live()
        .into_iter()
        .filter(|i| !g.players[*i].evil)
        .collect::<Vec<_>>();
    for i in &good[2..] {
        g.kill(*i)
    }
    assert!(!g.check("now"));
    g.data.cursor = 3;
    g.day_vote();
    choose(&mut g, |_, _| 0);
    assert_eq!(g.winner.as_deref(), Some("evil"));
    let mut g = game("hunt");
    while let Some(w) = g.role("wolf") {
        g.kill(w)
    }
    assert!(g.check("now"));
    assert_eq!(g.winner.as_deref(), Some("good"))
}
#[test]
fn blocked_strike_supplies_evidence_but_no_points() {
    let mut g = game("hearing");
    let t = g.role("villager").unwrap();
    let source = g.role("nightbinder").unwrap();
    let mag = g.role("magistrate").unwrap();
    choose(&mut g, |i, _| usize::from(i == t));
    choose(&mut g, |_, p| target(p, t));
    choose(&mut g, |_, _| 1);
    assert_eq!(g.step, "examined");
    choose(&mut g, |_, p| target(p, source));
    assert_eq!(g.strikes, 0);
    assert!(!g.players[t].dead);
    assert!(g.prompts[mag].pending());
    assert!(
        g.players[mag]
            .notes
            .iter()
            .any(|l| l.contains("Verified evidence"))
    );
    assert!(!g.log.iter().any(|s| s.contains("Verified evidence")));
    choose(&mut g, |_, p| target(p, source));
    choose(&mut g, |_, _| 1);
    assert!(g.players[source].dead)
}
#[test]
fn crosswind_next_hunt_reported_privately_at_dawn() {
    let mut c = config("hunt");
    c["roles"] = json!(["seer", "hunter", "crosswind", "villager", "wolf"]);
    c["abilities"] = json!([{"role":"crosswind","effect":"crosswind","enabled":true,"activate":"hunt","observe":"hunt","resolve":"dawn","clock":"round"}]);
    let mut g = read(&start(&c, names(5), 2).unwrap()).unwrap();
    let i = g.role("crosswind").unwrap();
    assert!(g.prompts[i].pending());
    choose(&mut g, |_, _| 1);
    let report = |g: &Game, i: usize| {
        g.players[i]
            .notes
            .iter()
            .any(|line| line.contains("Crosswind"))
    };
    for _ in 0..25 {
        if g.round == 2 && g.phase() == "vote" {
            break;
        }
        assert!(!report(&g, i));
        choose(&mut g, |_, _| 0)
    }
    assert!(report(&g, i));
    assert!(!report(&g, (i + 1) % 5));
}
#[test]
fn medic_keeps_the_valid_part_of_a_custom_kit() {
    let mut c = config("mission");
    c["roles"] = json!(["seer", "medic", "villager", "assassin", "minion"]);
    assert!(validate(&c, 5).is_err());
    c["abilities"] = json!([{"role":"medic","effect":"investigate","enabled":true,"activate":"mission","observe":"mission","resolve":"trial","clock":"round"}]);
    validate(&c, 5).unwrap();
    c["abilities"][0]["resolve"] = json!("dawn");
    assert!(validate(&c, 5).is_err());
    c["wounds"] = json!(true);
    validate(&c, 5).unwrap()
}
#[test]
fn wounded_clock_ignores_a_skipped_mission() {
    let mut g = game("mission");
    g.data.tick = 7;
    g.players[0].injuries.push(Injury {
        ticks: 2,
        timer: "mission".into(),
        fatal: true,
        ..Default::default()
    });
    g.players[0].injuries.push(Injury {
        ticks: 2,
        timer: "round".into(),
        fatal: true,
        ..Default::default()
    });
    g.data.cursor = 1;
    g.data.skipped = true;
    g.enter();
    assert_eq!(g.players[0].injuries[0].ticks, 2);
    g.tick_injuries("mission");
    g.tick_injuries("round");
    assert_eq!(g.players[0].injuries[1].ticks, 1);
    g.tick_injuries("mission");
    assert!(g.players[0].dead)
}

fn fixture(reaction: &str) -> Game {
    let mut g = game("marshal");
    let count = g.cfg.cards.deck.iter().map(|c| c.copies).sum();
    g.cfg.phases[0].reaction = reaction.into();
    g.data.prompts.fill(Prompt::default());
    for p in &mut g.data.players {
        p.hand.clear()
    }
    g.data.deck = (0..count).collect();
    g
}
fn give(g: &mut Game, i: usize, kind: &str) {
    let idx = g
        .deck
        .iter()
        .position(|id| g.card(*id).effect == kind)
        .unwrap();
    let id = g.data.deck.remove(idx);
    g.players[i].hand.push(id)
}
fn attack(g: &mut Game, t: usize) {
    g.data.prompts.fill(Prompt::default());
    let actor = (t + 1) % g.players.len();
    g.data.attacks.push(Attack {
        target: t,
        actor,
        power: 1,
        ..Default::default()
    });
    g.drain("endTurn");
    g.run().unwrap()
}
#[test]
fn simultaneous_shield_spends_one_copy_and_replays() {
    let mut g = fixture("simultaneous");
    give(&mut g, 1, "shield");
    give(&mut g, 2, "shield");
    attack(&mut g, 0);
    assert_eq!(g.step, "respond");
    let before = serde_json::to_value(&g).unwrap();
    let offer = |i: usize, _: &Prompt| usize::from(i == 1 || i == 2);
    choose(&mut g, offer);
    assert_eq!(g.discard.len(), 1);
    assert!(g.players[0].injuries.is_empty());
    copies(&g);
    let mut restored = read(&before).unwrap();
    choose(&mut restored, offer);
    assert_eq!(
        serde_json::to_value(&g).unwrap(),
        serde_json::to_value(&restored).unwrap()
    );
    let mut rewind = read(&before).unwrap();
    choose(&mut rewind, |_, _| 0);
    assert_eq!(rewind.players[0].injuries.len(), 1);
    assert!(rewind.discard.is_empty());
    copies(&rewind)
}
#[test]
fn sequential_shield_stops_at_first_acceptance() {
    let mut g = fixture("sequential");
    give(&mut g, 1, "shield");
    give(&mut g, 2, "shield");
    attack(&mut g, 0);
    assert!(g.prompts[0].pending());
    assert!(!g.prompts[1].pending());
    choose(&mut g, |_, _| 0);
    assert!(g.prompts[1].pending());
    choose(&mut g, |_, _| 1);
    assert_ne!(g.step, "respond");
    assert_eq!(g.discard.len(), 1);
    assert!(!g.players[2].hand.is_empty());
    copies(&g)
}
#[test]
fn hands_and_recommendations_hide_private_draws() {
    let mut g = game("marshal");
    let actor = g.actor;
    let other = (actor + 1) % 8;
    let before = g.project(actor);
    let recommendation = g.recommend(actor);
    let swapped = g.players[other].hand.pop().unwrap();
    let inserted = g.data.deck.pop().unwrap();
    g.players[other].hand.push(inserted);
    g.data.deck.push(swapped);
    assert_eq!(before, g.project(actor));
    assert_eq!(recommendation, g.recommend(actor));
    assert!(!g.log.iter().any(|l| l.contains(" drew ")));
    assert!(g.players[other].notes.iter().any(|l| l.contains(" drew ")));
    copies(&g)
}
#[test]
fn renegade_earns_private_objective_and_marshal_death_changes_winner() {
    let mut g = fixture("simultaneous");
    let r = g.role("renegade").unwrap();
    let m = g.role("marshal").unwrap();
    let o = g.role("outlaw").unwrap();
    for t in [m, o] {
        give(&mut g, r, "shield");
        attack(&mut g, t);
        choose(&mut g, |i, _| usize::from(i == r));
        assert!(g.project(r).get("protected").is_none());
        assert_eq!(g.project(r)["personalWin"], false);
        assert_eq!(g.project(m)["players"][r]["personalWin"], Value::Null);
        assert_eq!(g.personal_win(&g.players[r]), t == o);
        copies(&g)
    }
    g.kill(m);
    assert!(g.check("now"));
    assert_eq!(g.winner.as_deref(), Some("evil"));
    assert_eq!(g.project(r)["personalWin"], true);
    assert_eq!(g.project(m)["players"][r]["personalWin"], true);
    let mut alt = game("marshal");
    while let Some(outlaw) = alt.role("outlaw") {
        alt.kill(outlaw)
    }
    assert!(alt.check("now"));
    assert_eq!(alt.winner.as_deref(), Some("good"))
}
#[test]
fn range_changes_and_empty_no_recycle_deck() {
    let mut g = fixture("sequential");
    give(&mut g, 0, "attack");
    let can_hit = |g: &Game, t| {
        g.plays(0)
            .iter()
            .any(|o| o.action == "attack" && o.target == t)
    };
    assert!(can_hit(&g, 1) && can_hit(&g, 7) && !can_hit(&g, 3));
    give(&mut g, 0, "reach");
    let gear = g.players[0].hand.pop().unwrap();
    g.players[0].gear.push(gear);
    assert!(can_hit(&g, 3));
    assert!(!can_hit(&g, 4));
    g.kill(1);
    assert!(can_hit(&g, 4));
    copies(&g);

    let mut c = config("marshal");
    c["cards"]["reshuffle"] = json!(false);
    c["cards"]["discard"] = json!(false);
    c["cards"]["hands"] = json!(false);
    for d in c["cards"]["deck"].as_array_mut().unwrap() {
        d["copies"] = json!(1)
    }
    let mut g = read(&start(&c, names(8), 3).unwrap()).unwrap();
    while g.winner.is_none() {
        copies(&g);
        choose(&mut g, |_, _| 0);
    }
    copies(&g);
    assert_eq!(g.retired.len(), 5)
}
#[test]
fn reject_invalid_sequences_and_unreachable_abilities() {
    let mut c = config("election");
    c["phases"]
        .as_array_mut()
        .unwrap()
        .insert(1, json!({"type":"council","reaction":"simultaneous"}));
    assert!(validate(&c, 8).unwrap_err().contains("captain"));
    let mut c = config("hunt");
    c["phases"].as_array_mut().unwrap().remove(1);
    // A catalogue Seer can investigate at the hunt if its own phase is removed.
    validate(&c, 8).unwrap();
    let summary = catalog(&c, 8).unwrap();
    assert_eq!(summary[2]["phase"], "hunt");
    c["catalog"] = json!(0);
    assert!(validate(&c, 8).unwrap_err().contains("seer"));
    let mut c = config("mission");
    c["limit"] = json!(1);
    c["roles"] = json!(["crosswind", "villager", "villager", "minion", "assassin"]);
    assert!(validate(&c, 5).unwrap_err().contains("crosswind"));
    c["phases"]
        .as_array_mut()
        .unwrap()
        .push(json!({"type":"mission","reaction":"simultaneous"}));
    validate(&c, 5).unwrap();
    c["abilities"] = json!([{"role":"crosswind","effect":"crosswind","enabled":false,"activate":"mission","observe":"mission","resolve":"mission","clock":"mission"}]);
    assert!(validate(&c, 5).unwrap_err().contains("crosswind"))
}
#[test]
fn delayed_parity_waits_for_a_day_vote_then_survives_later_phases() {
    let mut c = config("hunt");
    c["victory"][1]["timing"] = json!("round");
    c["phases"]
        .as_array_mut()
        .unwrap()
        .push(json!({"type":"disclose","reaction":"sequential"}));
    let mut g = read(&start(&c, names(8), 2).unwrap()).unwrap();
    let good = g
        .live()
        .into_iter()
        .filter(|i| !g.players[*i].evil)
        .collect::<Vec<_>>();
    for i in &good[2..] {
        g.kill(*i)
    }
    g.data.cursor = 3;
    g.day_vote();
    choose(&mut g, |_, _| 0);
    assert!(g.winner.is_none());
    assert_eq!(g.phase(), "disclose");
    choose(&mut g, |_, _| 0);
    assert_eq!(g.winner.as_deref(), Some("evil"))
}
#[test]
fn mission_vigilante_shot_private_until_reveal() {
    let mut c = config("mission");
    c["roles"] = json!([
        "seer",
        "villager",
        "vigilante",
        "villager",
        "villager",
        "assassin",
        "insider",
        "saboteur"
    ]);
    let mut g = read(&start(&c, names(8), 9).unwrap()).unwrap();
    let v = g.role("vigilante").unwrap();
    let a = g.role("assassin").unwrap();
    let x = g.role("villager").unwrap();
    let y = g.role("insider").unwrap();
    g.data.cursor = 1;
    g.data.crew = vec![v, a, x];
    g.begin_round();
    let shot = g.prompts[v]
        .options
        .iter()
        .position(|o| o.action == "fire" && o.target == y)
        .unwrap();
    assert_eq!(g.project(y)["options"], json!([]));
    assert_eq!(g.project(x)["options"], json!(["Pass"]));
    let mut s = serde_json::to_value(&g).unwrap();
    let before = view(&s, x);
    act(&mut s, v, shot).unwrap();
    assert_eq!(view(&s, x), before);
    act(&mut s, a, 0).unwrap();
    act(&mut s, x, 0).unwrap();
    assert_eq!(view(&s, x)["players"][y]["alive"], false);
    assert_eq!(s["points"], json!([1, 0]));
}
#[test]
fn late_crosswind_is_not_offered_without_a_future_report() {
    let mut c = config("hunt");
    c["limit"] = json!(2);
    c["roles"] = json!(["seer", "hunter", "crosswind", "villager", "wolf"]);
    c["abilities"] = json!([{"role":"crosswind","effect":"crosswind","enabled":true,"activate":"hunt","observe":"hunt","resolve":"dawn","clock":"round"}]);
    let mut g = read(&start(&c, names(5), 2).unwrap()).unwrap();
    let i = g.role("crosswind").unwrap();
    assert!(g.prompts[i].pending());
    while g.winner.is_none() {
        choose(&mut g, |_, _| 0);
        if g.round == 2 {
            assert!(!g.prompts[i].title.contains("crosswind"));
        }
    }
}
#[test]
fn disclosed_fact_hidden_until_chosen() {
    let mut g = game("hearing");
    let secret = g.players[0].secret.clone();
    assert!(g.players[0].notes.iter().any(|note| note.contains(&secret)));
    assert!(!g.log.iter().any(|note| note.contains(&secret)));
    choose(&mut g, |i, _| usize::from(i == 0));
    assert!(g.log.iter().any(|note| note.contains(&secret)));
    assert!(!g.evidence)
}
#[test]
fn disabling_both_personal_conditions_does_not_grant_a_free_win() {
    let mut g = game("marshal");
    let i = g.role("renegade").unwrap();
    g.cfg.objective.survive = false;
    g.cfg.objective.protect_both = false;
    assert!(!g.personal_win(&g.players[i]))
}
