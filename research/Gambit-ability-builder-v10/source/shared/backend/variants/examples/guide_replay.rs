//! Reference replay for the offline guide. All names and deals are synthetic.
//! Never expose a director trace to a room client.
use gambit_variants::{act, recommend, start, view};
use serde_json::{Value, json};
fn main() -> Result<(), String> {
    let configs: Value =
        serde_json::from_str(include_str!("../../../preview/variant-defaults.json")).unwrap();
    let names = ["Ada", "Beck", "Cy", "Dara", "Eli", "Finn", "Gia", "Hugo"];
    for (mode, cfg) in configs.as_object().unwrap() {
        let seed = 23;
        let mut state = start(cfg, names.iter().map(|n| n.to_string()).collect(), seed)?;
        for _ in 0..4096 {
            let views: Vec<Value> = (0..names.len()).map(|i| view(&state, i)).collect();
            let seat = views
                .iter()
                .position(|v| v["options"].as_array().is_some_and(|a| !a.is_empty()));
            let choice = seat.map(|i| recommend(&state, i));
            println!(
                "{}",
                json!({"mode":mode,"seed":seed,"views":views,"seat":seat,"choice":choice})
            );
            if let Some(i) = seat {
                act(&mut state, i, choice.unwrap())?;
            } else {
                break;
            }
        }
        assert!(state["winner"].is_string());
    }
    Ok(())
}
