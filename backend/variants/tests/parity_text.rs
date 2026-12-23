//! What players read has to match what the table does.
use gambit_variants::{act, catalog, defaults, view};
use serde_json::{Value, json};
mod common;
use common::*;

fn card(cfg: &Value, id: &str) -> Value {
    let all = catalog(cfg, 8).unwrap();
    let all = all.as_array().unwrap();
    all.iter().find(|r| r["id"] == id).unwrap().clone()
}
fn text(cfg: &Value, id: &str) -> String {
    card(cfg, id)["ability"].as_str().unwrap().into()
}
fn millers() -> Value {
    let mut c = preset("hunt");
    c["edition"] = json!("millers");
    c["victory"] = json!([
        {"kind":"packGone","threshold":1,"timing":"now"},
        {"kind":"goodGone","threshold":1,"timing":"now"}
    ]);
    c
}
fn with(mut cfg: Value, seat: usize, id: &str) -> Value {
    let mut roles = defaults(&cfg, 8).unwrap();
    roles[seat] = id.to_owned();
    cfg["roles"] = json!(roles);
    cfg
}
fn name(i: usize) -> String {
    names(8)[i].clone()
}

#[test]
fn mission_goals_follow_the_lineup_and_the_target() {
    let mut c = preset("mission");
    let goal = |c: &Value, id: &str| card(c, id)["objective"].as_str().unwrap().to_owned();
    assert!(goal(&c, "villager").contains("three missions and keep the Seer hidden"));
    c["victory"][0]["threshold"] = json!(2);
    assert!(goal(&c, "villager").contains("two missions"));
    c["roles"] = json!([
        "villager", "villager", "villager", "villager", "villager", "minion", "minion", "minion"
    ]);
    assert!(!goal(&c, "villager").contains("Seer"));
    assert!(!goal(&c, "minion").contains("Seer"));
    let mut g = deal(&c, 8, 3);
    bots_until(&mut g, |g| g["winner"].is_string());
    assert!(
        !public_log(&g).contains("hree missions"),
        "{}",
        public_log(&g)
    );
}

#[test]
fn powers_that_depend_on_a_module_or_edition_say_so() {
    let mut mission = preset("mission");
    assert!(!text(&mission, "saboteur").contains("extra Fail"));
    mission["options"] = json!(["extraFail"]);
    assert!(text(&mission, "saboteur").contains("extra Fail"));
    let (ultimate, millers) = (preset("hunt"), millers());
    for id in ["stonewall", "barrister"] {
        assert!(text(&ultimate, id).contains("extra vote"));
        assert!(text(&millers, id).starts_with("No effect"));
    }
    assert!(text(&ultimate, "guardian").contains("another player"));
    assert!(text(&millers, "guardian").contains("yourself included"));
    assert!(text(&ultimate, "wolf").contains("after the first"));
    for mode in ["mission", "election", "hunt"] {
        assert!(text(&preset(mode), "marshal").starts_with("No special power"));
    }
}

#[test]
fn classic_wording_is_untouched() {
    let all: Value =
        serde_json::from_str(include_str!("../../../preview/variant-classic.json")).unwrap();
    assert!(text(&all["mission"], "saboteur").contains("extra Fail"));
    assert!(text(&all["hunt"], "pardoner").contains("Reveal your office"));
}

/// The witness's bonus depends on the order that ended the game.
#[test]
fn the_last_witness_counts_the_closing_order() {
    let cfg = with(preset("election"), 0, "last-witness");
    for serving in [true, false] {
        let mut found = false;
        for seed in 0..60 {
            let mut g = deal(&cfg, 8, seed);
            let w = holder(&g, "last-witness");
            // One Open order short of the end, with a different pair before.
            bots_until(&mut g, |g| {
                g["winner"].is_string()
                    || g["step"] == "enactOrder"
                        && g["enacted"][0].as_u64().unwrap() + g["enacted"][1].as_u64().unwrap() > 1
            });
            if g["winner"].is_string() {
                continue;
            }
            let on = g["captain"] == json!(w) || g["deputy"] == json!(w);
            if on != serving {
                continue;
            }
            g["enacted"][0] = json!(4);
            g["ledger"]["former_group"] = if serving { json!([]) } else { json!([w]) };
            let d = g["deputy"].as_u64().unwrap() as usize;
            let options = view(&g, d)["options"].clone();
            let open = options.as_array().unwrap().iter().position(|o| o == "Open");
            let Some(at) = open else { continue };
            act(&mut g, d, at).unwrap();
            assert_eq!(g["winner"], "good");
            assert_eq!(view(&g, w)["personalWin"], serving);
            found = true;
            break;
        }
        assert!(found);
    }
}

#[test]
fn the_second_chair_inherits_what_the_seer_learned() {
    let cfg = with(millers(), 1, "second-chair");
    let mut g = deal(&cfg, 8, 7);
    let (seer, chair, wolf) = (
        holder(&g, "seer"),
        holder(&g, "second-chair"),
        holder(&g, "wolf"),
    );
    for _ in 0..200 {
        if g["players"][seer]["dead"] == true {
            break;
        }
        let i = pending(&g)[0];
        let options = view(&g, i)["options"].clone();
        let want = match g["step"].as_str().unwrap() {
            "packVote" | "packSettle" => name(seer),
            "chosen" if i == seer => name(wolf),
            "plurality" => "Abstain".into(),
            _ => String::new(),
        };
        let at = options
            .as_array()
            .unwrap()
            .iter()
            .position(|o| !want.is_empty() && o.as_str().unwrap().contains(&want));
        act(&mut g, i, at.unwrap_or(0)).unwrap();
    }
    let log = view(&g, chair)["log"].to_string();
    assert!(
        log.contains(&format!("Inherited clue · {} is the Wolf", name(wolf))),
        "{log}"
    );
}

#[test]
fn prompts_and_draws_speak_to_the_player() {
    let mut g = deal(&preset("hunt"), 7, 3);
    bots_until(&mut g, |g| view(g, 0)["phase"] == "investigate");
    let seer = view(&g, holder(&g, "seer"));
    assert_eq!(seer["prompt"], "Investigate a player?");
    let options = seer["options"].as_array().unwrap();
    assert!(options[1].as_str().unwrap().starts_with("Investigate "));
    let g = deal(&preset("marshal"), 7, 3);
    assert!(view(&g, 0)["log"].to_string().contains("You drew "));
}
