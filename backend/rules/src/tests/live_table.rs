use super::*;

fn room(mode: &str) -> Game {
    sized_room(mode, 8)
}
fn sized_room(mode: &str, n: usize) -> Game {
    let mut g = lobby(n, "single", n, 33);
    g.enable_table();
    if mode != "classic" {
        let all: Value =
            serde_json::from_str(include_str!("../../../../preview/variant-defaults.json"))
                .unwrap();
        act(&mut g, 0, json!({"type":"settings","variant":all[mode]}));
    }
    act(&mut g, 0, json!({"type":"start"}));
    g
}
fn packet(g: &Game, i: usize, mut cmd: Value) -> Value {
    let v = g.view_at(i);
    cmd["id"] = json!(format!("action-{i}-{}", g.revision));
    cmd["code"] = json!(g.code);
    cmd["revision"] = json!(g.revision);
    cmd["decision"] = v["decision"]["id"].clone();
    cmd["prompt"] = v["decision"]["prompt"].clone();
    cmd["wave"] = v["variantView"]["wave"].clone();
    cmd
}
fn send(g: &mut Game, i: usize, cmd: Value, at: u64) {
    let cmd = packet(g, i, cmd);
    g.submit_at(&format!("uid-{i}"), &cmd, true, at).unwrap()
}
fn end() -> Value {
    json!({"type":"endVote","vote":true})
}
fn table(mode: &str) -> Game {
    let mut g = room(mode);
    assert_eq!(g.deadline_ms(), Some(45000));
    g.advance_at(44999).unwrap();
    assert_eq!(g.view_at(0)["decision"]["kind"], "opening");
    g.advance_at(45000).unwrap();
    g
}

#[test]
fn play_each_preset_to_completion() {
    for n in [8, 5, 10, 12, 20] {
        for mode in [
            "classic", "mission", "election", "hunt", "hearing", "marshal",
        ] {
            let format = if mode == "classic" { "agents" } else { mode };
            if n > seats::open_seats(format, 1) {
                continue;
            }
            let mut g = sized_room(mode, n);
            g.advance_at(45000).unwrap();
            for _ in 0..1500 {
                let at = g.view_at(0)["decision"]["startedAt"].as_u64().unwrap() + 2;
                let mut v = g.view_at(0);
                let id = v["decision"]["id"].clone();
                let step = v["variantView"]["step"].clone();
                let kind = v["decision"]["kind"].clone();

                if g.finished() {
                    break;
                }
                for i in 0..n {
                    v = g.view_at(i);
                    if id != v["decision"]["id"] {
                        break;
                    }
                    if v["actions"][0].is_null() {
                        continue;
                    }
                    let mut action = match v["actions"][0].as_str().unwrap() {
                        "respond" => json!({"type":"respond","choice":0}),
                        "vote" => json!({"type":"vote","vote":true}),
                        "ability" => json!({"type":"skip"}),
                        "team" => {
                            json!({"type":"team","seats":(0..g.mission_size()).collect::<Vec<_>>()})
                        }
                        _ => continue,
                    };
                    let vv = &v["variantView"];
                    if step == "crewPick" {
                        action["seats"] = json!(
                            vv["choices"]
                                .as_array()
                                .unwrap()
                                .iter()
                                .take(vv["table"]["crewSize"].as_u64().unwrap() as usize)
                                .map(|c| c["target"].clone())
                                .collect::<Vec<_>>()
                        )
                    }
                    if step == "crewVote" || step == "government" {
                        action["choice"] = json!(1)
                    }
                    if !vv["protect"][0].is_null() {
                        action["guard"] = vv["protect"][0].clone()
                    }
                    if step != "crewPick"
                        && step != "government"
                        && step != "crewVote"
                        && g.variant.is_some()
                    {
                        let k = gambit_variants::recommend(&g.variant.as_ref().unwrap().state, i);
                        if k < vv["options"].as_array().unwrap().len() {
                            action["choice"] = json!(k)
                        }
                    }
                    send(&mut g, i, action, at);
                }
                if kind == "secret" {
                    assert_eq!(g.view_at(0)["decision"]["id"], id);
                    g.advance_at(at + 60000).unwrap();
                } else if id == g.view_at(0)["decision"]["id"] {
                    for i in 0..=n / 2 {
                        send(&mut g, i, end(), at + 120000)
                    }
                }
                assert_ne!(g.view_at(0)["decision"]["id"], id);
                g = serde_json::from_str(&serde_json::to_string(&g).unwrap()).unwrap();
            }
            assert!(g.finished(), "{mode} {n}");
        }
    }
}
#[test]
fn race_draw_or_play() {
    let mut g = table("hearing");
    let i = g.view_at(0)["variantView"]["actor"].as_u64().unwrap() as usize;
    let v = g.view_at(i);
    let vv = &v["variantView"];
    let n = vv["handCards"].as_array().unwrap().len();
    let play = vv["choices"]
        .as_array()
        .unwrap()
        .iter()
        .position(|o| o["hand"].is_number())
        .unwrap();
    let early = packet(&g, 0, end());
    assert!(g.submit_at("uid-0", &early, true, 164999).is_err());
    let card = packet(&g, i, json!({"type":"respond","choice":play}));
    for j in 0..4 {
        send(&mut g, j, end(), 165000)
    }
    let fifth = packet(&g, 4, end());
    let mut played = g.clone();
    played
        .submit_at(&format!("uid-{i}"), &card, true, 165001)
        .unwrap();
    assert!(played.submit_at("uid-4", &fifth, true, 165002).is_err());
    assert_eq!(
        played.view_at(i)["variantView"]["handCards"]
            .as_array()
            .unwrap()
            .len(),
        n - 1
    );
    g.submit_at("uid-4", &fifth, true, 165001).unwrap();
    g.submit_at("uid-4", &fifth, true, 165002).unwrap();
    assert!(
        g.submit_at(&format!("uid-{i}"), &card, true, 165003)
            .is_err()
    );
    assert_eq!(
        g.view_at(i)["variantView"]["handCards"]
            .as_array()
            .unwrap()
            .len(),
        n + 2
    );
}
#[test]
fn presence_and_skip() {
    let mut g = table("classic");
    for i in 0..4 {
        send(&mut g, i, end(), 165000)
    }
    let missing = (0..7).map(|i| format!("uid-{i}")).collect::<Vec<_>>();
    g.observe_presence(&missing, 165000).unwrap();
    g.advance_at(174999).unwrap();
    g.observe_presence(&g.actors(), 174999).unwrap();
    assert_eq!(g.deadline_ms(), None);
    g.observe_presence(&missing, 175000).unwrap();
    g.advance_at(185000).unwrap();
    assert_eq!(g.rejections, 0);
    assert_eq!(g.view_at(0)["decision"]["poll"]["yes"], 0);
    assert_eq!(g.view_at(0)["decision"]["poll"]["needed"], 4);
}

#[test]
fn classic_partial_election_and_private_mission_use_separate_clocks() {
    let mut g = table("classic");
    let leader = g.leader;
    for i in 0..6 {
        send(&mut g, i, json!({"type":"vote","vote":i<4}), 50000)
    }
    for i in 0..5 {
        send(&mut g, i, end(), 165000)
    }
    assert_eq!(g.phase, Team);
    assert_eq!(g.deadline_ms(), None);
    let crew: Vec<_> = (0..g.mission_size()).collect();
    send(&mut g, leader, json!({"type":"team","seats":crew}), 166000);
    let at = 226000;
    assert_eq!(g.deadline_ms(), Some(at));
    for i in 0..8 {
        if g.optional(i) {
            send(&mut g, i, json!({"type":"skip"}), 166001)
        }
        if crew.contains(&i) {
            send(&mut g, i, json!({"type":"vote","vote":true}), 166002)
        }
    }
    assert_eq!(g.phase, Mission);
    let v = g.view_at(7);
    assert!(v.get("submitted").is_none());
    assert!(v["missions"].as_array().unwrap().is_empty());
    g.advance_at(at - 1).unwrap();
    assert_eq!(g.phase, Mission);
    g.advance_at(at).unwrap();
    let result = &g.view_at(7)["missions"][0];
    assert_eq!(
        result["votes"],
        json!([true, true, true, true, false, false, null, null])
    );
    assert_eq!(result["leader"], leader);
    assert_eq!(result["crew"], json!(crew));
    assert_eq!(result["sabotaged"], 0);
    assert_eq!(result["executed"], crew.len());
    let id = g.revision;
    g.advance_at(at + 1).unwrap();
    assert_eq!(g.revision, id);
}

#[test]
fn cat_receipts_contain_no_choices_and_late_actions_cannot_reach_the_turn() {
    let mut g = room("hearing");
    let i = (0..8)
        .find(|&i| g.view_at(i)["variantView"]["identity"] == "Witch")
        .unwrap();
    let cmd = packet(&g, i, json!({"type":"respond","choice":0}));
    g.submit_at(&format!("uid-{i}"), &cmd, true, 44000).unwrap();
    let saved = &g.receipts.last().unwrap().2;
    assert_eq!(saved, &receipt(&cmd));
    assert!(saved.get("choice").is_none());
    assert!(g.view_at(i)["actions"].as_array().unwrap().is_empty());
    let j = (0..8).find(|&j| j != i && g.view_at(j)["variantView"]["identity"] == "Witch");
    if let Some(j) = j {
        let late = packet(&g, j, json!({"type":"respond","choice":1}));
        assert!(
            g.submit_at(&format!("uid-{j}"), &late, true, 45000)
                .is_err()
        );
    }
    g.advance_at(45000).unwrap();
    for seat in 0..8 {
        let v = g.view_at(seat);
        assert_eq!(v["variantView"]["table"]["turn"], 0);
        assert!(v["variantView"].get("coven").is_none());
    }
}

#[test]
fn solo_bots_use_the_shared_protocol_without_counting_toward_the_poll() {
    for seed in 1..8 {
        let mut g = lobby(8, "single", 1, seed);
        g.enable_table();
        act(&mut g, 0, json!({"type":"start"}));
        for _ in 0..100 {
            if g.finished() {
                break;
            }
            if let Some(at) = g.deadline_ms() {
                g.advance_at(at).unwrap()
            } else {
                let v = g.view_at(0);
                assert_eq!(v["decision"]["poll"]["count"], 1);
                let at = v["decision"]["startedAt"].as_u64().unwrap();
                send(&mut g, 0, bot::decide(&v), at + 1);
            }
        }
        assert!(g.finished())
    }
}
