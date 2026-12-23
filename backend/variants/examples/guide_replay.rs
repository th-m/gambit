//! Reference replay for the offline guide. All names and deals are synthetic.
//! Never expose a director trace to a room client.
//! Both rulesets follow the recommended choices. Reference rules also play one
//! deal of arbitrary legal choices, which reaches prompts the bots avoid.
use gambit_variants::{act, recommend, start, view};
use serde_json::{Value, json};
const NAMES: [&str; 8] = ["Ada", "Beck", "Cy", "Dara", "Eli", "Finn", "Gia", "Hugo"];

fn replay(rules: &str, mode: &str, cfg: &Value, seed: u32, wild: bool) -> Result<(), String> {
    let mut state = start(cfg, NAMES.iter().map(|n| n.to_string()).collect(), seed)?;
    let filled = |k: &str| cfg[k].as_array().is_some_and(|r| !r.is_empty());
    let custom = filled("roles") || filled("options");
    let setup = custom.then_some(cfg);
    let mut dice = u64::from(seed) * 7919 + 11;
    for _ in 0..4096 {
        let views: Vec<Value> = (0..NAMES.len()).map(|i| view(&state, i)).collect();
        let seat = views
            .iter()
            .position(|v| v["options"].as_array().is_some_and(|a| !a.is_empty()));
        let choice = seat.map(|i| {
            if !wild {
                return recommend(&state, i);
            }
            dice ^= dice << 13;
            dice ^= dice >> 7;
            dice ^= dice << 17;
            (dice % views[i]["options"].as_array().unwrap().len() as u64) as usize
        });
        println!(
            "{}",
            json!({"rules":rules,"wild":wild,"mode":mode,"seed":seed,"views":views,"seat":seat,"choice":choice,"setup":setup})
        );
        let Some(i) = seat else { break };
        act(&mut state, i, choice.unwrap())?;
    }
    assert!(state["winner"].is_string());
    Ok(())
}
/// Miller's Hollow with the roles that no preset deals.
fn nightfolk(hunt: &Value) -> Value {
    let mut cfg = hunt.clone();
    cfg["edition"] = json!("millers");
    cfg["victory"] = json!([
        {"kind":"packGone","threshold":1,"timing":"now"},
        {"kind":"goodGone","threshold":1,"timing":"now"}
    ]);
    cfg["roles"] = json!([
        "seer",
        "hedge-witch",
        "cupid",
        "changeling",
        "villager",
        "hunter",
        "wolf",
        "wolf"
    ]);
    cfg
}

fn main() -> Result<(), String> {
    let read = |s: &str| serde_json::from_str::<Value>(s).unwrap();
    let reference = read(include_str!("../../../preview/variant-defaults.json"));
    let classic = read(include_str!("../../../preview/variant-classic.json"));
    for (rules, all) in [("reference", &reference), ("classic", &classic)] {
        for (mode, cfg) in all.as_object().unwrap() {
            replay(rules, mode, cfg, 23, false)?;
            if rules == "reference" {
                replay(rules, mode, cfg, 29, true)?;
            }
        }
    }
    let cfg = nightfolk(&reference["hunt"]);
    for (seed, wild) in [(31, false), (37, true)] {
        replay("reference", "hunt", &cfg, seed, wild)?
    }
    for (mode, options) in [
        ("hunt", json!(["recruit", "sheriff"])),
        ("mission", json!(["anyOrder"])),
    ] {
        let mut cfg = reference[mode].clone();
        cfg["options"] = options;
        for (seed, wild) in [(41, false), (43, true)] {
            replay("reference", mode, &cfg, seed, wild)?
        }
    }
    Ok(())
}
