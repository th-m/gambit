//! Reference replay for the offline guide. All names and deals are synthetic.
//! Never expose a director trace to a room client.
//! Both rulesets follow the recommended choices. Reference rules also play one
//! deal of arbitrary legal choices, which reaches prompts the bots avoid.
use gambit_variants::{act, recommend, start, view};
use serde_json::{Value, json};
const NAMES: [&str; 8] = ["Ada", "Beck", "Cy", "Dara", "Eli", "Finn", "Gia", "Hugo"];

fn replay(rules: &str, mode: &str, cfg: &Value, seed: u32, wild: bool) -> Result<(), String> {
    let mut state = start(cfg, NAMES.iter().map(|n| n.to_string()).collect(), seed)?;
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
            json!({"rules":rules,"wild":wild,"mode":mode,"seed":seed,"views":views,"seat":seat,"choice":choice})
        );
        let Some(i) = seat else { break };
        act(&mut state, i, choice.unwrap())?;
    }
    assert!(state["winner"].is_string());
    Ok(())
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
    Ok(())
}
