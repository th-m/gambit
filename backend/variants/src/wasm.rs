//! Local guide bindings. A request and its reply share one bounded transfer buffer.
//! No host imports, network, clocks, or access to the live game's storage.
use super::{act, advance_timeout, recommend, start, validate, view};
use serde_json::{Value, json};
use std::cell::RefCell;

thread_local! {
    static BUFFER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}
#[unsafe(no_mangle)]
pub extern "C" fn reserve_input(size: usize) -> *mut u8 {
    if size > 8 * 1024 * 1024 {
        return std::ptr::null_mut();
    }
    BUFFER.with_borrow_mut(|input| {
        input.resize(size, 0);
        input.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn invoke() -> usize {
    BUFFER.with_borrow_mut(|buf| {
        let result = serde_json::from_slice::<Value>(buf)
            .map_err(|e| e.to_string())
            .and_then(dispatch);
        *buf = serde_json::to_vec(&match result {
            Ok(data) => json!({"ok":data}),
            Err(error) => json!({"error":error}),
        })
        .unwrap_or_default();
        buf.len()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn output() -> *const u8 {
    BUFFER.with_borrow(|buf| buf.as_ptr())
}

fn dispatch(mut req: Value) -> Result<Value, String> {
    let n = req["n"].as_u64().unwrap_or(0) as usize;
    if !(super::seats::MIN_SEATS..=super::seats::MAX_SEATS).contains(&n) {
        return Err("Choose 5–20 seats.".into());
    }
    let seed = req["seed"].as_u64().unwrap_or(1) as u32;
    let names = || {
        [
            "Ada", "Beck", "Cy", "Dara", "Eli", "Finn", "Gia", "Hugo", "Ivy", "Jules", "Kit",
            "Lena", "Max", "Nia", "Oren", "Pia", "Quin", "Rosa", "Sam", "Tess",
        ][..n]
            .iter()
            .map(|s| s.to_string())
            .collect()
    };
    let mut state = req["state"].take();
    match req["op"].as_str().unwrap_or("") {
        // Derive the editor's automatic roster and timing warnings from the
        // same definitions used for play. Drafts may still contain conflicts.
        "catalog" => return super::catalog(&req["config"], n),
        "defaults" => return Ok(json!(super::config::Config::load(&req["config"], n)?.roles)),
        "timings" => {
            let config: super::config::Config = serde_json::from_value(req["config"].take())
                .map_err(|_| "Cannot read ability timing.")?;
            return Ok(json!(
                config
                    .abilities
                    .iter()
                    .map(|a| config.working(a))
                    .collect::<Vec<_>>()
            ));
        }
        "validate" => {
            validate(&req["config"], n)?;
            return Ok(Value::Bool(true));
        }
        "start" => state = start(&req["config"], names(), seed)?,
        "act" => act(
            &mut state,
            req["seat"].as_u64().unwrap_or(u64::MAX) as usize,
            req["choice"].as_u64().unwrap_or(u64::MAX) as usize,
        )?,
        "timeout" => advance_timeout(&mut state)?,
        "view" => {}
        "auto" => return super::autoplay(&req["config"], names(), seed),
        _ => return Err("Unsupported local action.".into()),
    }
    let views: Vec<_> = (0..n).map(|i| view(&state, i)).collect();
    let choices: Vec<_> = views
        .iter()
        .enumerate()
        .map(|(i, v)| {
            if v["options"].as_array().is_some_and(|x| !x.is_empty()) {
                Some(recommend(&state, i))
            } else {
                None
            }
        })
        .collect();
    Ok(json!({"state":state,"views":views,"choices":choices}))
}
