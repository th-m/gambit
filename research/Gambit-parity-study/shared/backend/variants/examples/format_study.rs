//! Offline measurement only. The requests, names and table seeds are synthetic.
//! Accepts a list of cases from source/formats-study.ts and writes JSON in input order.
use gambit_variants::{autoplay, catalog, defaults, validate};
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::io::{self, Read};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc;
use std::thread;

const SEATS: [&str; 8] = ["Ada", "Beck", "Cy", "Dara", "Eli", "Finn", "Gia", "Hugo"];
fn players() -> Vec<String> {
    SEATS.iter().map(|name| name.to_string()).collect()
}

fn count(table: &mut BTreeMap<String, usize>, key: &str) {
    *table.entry(key.to_string()).or_default() += 1;
}

fn measure(spec: &Value) -> Result<Value, String> {
    let cfg = &spec["config"];
    let total = spec["count"].as_u64().ok_or("Missing count")?;
    let seed = spec["seed"].as_u64().ok_or("Missing seed")? as u32;
    if !(1..=100_000).contains(&total) {
        return Err("Invalid games per case".into());
    }
    validate(cfg, SEATS.len())?;
    let focus = spec["id"].as_str().unwrap_or_default();
    let mut activated = String::new();
    let mut winners = String::new();
    let mut personal = String::new();
    let mut goals = String::new();
    let mut reached = BTreeMap::new();
    let mut achieved = BTreeMap::new();
    let mut reasons = BTreeMap::new();
    let mut rounds = BTreeMap::new();
    // Aggregating these tuples preserves outcome-filtered end conditions
    // without exposing any player's private hands or prompts.
    let mut endpoints = BTreeMap::new();
    for j in 0..total as u32 {
        let key = seed.wrapping_add(j);
        let stats = autoplay(cfg, players(), key).map_err(|err| format!("seed {key} · {err}"))?;
        winners.push(match stats["winner"].as_str() {
            Some("good") => 'G',
            Some("evil") => 'E',
            Some("draw") => 'D',
            _ => return Err(format!("No winner at seed {key}")),
        });
        let n = stats["round"].as_u64().ok_or("No round")?;
        if !(1..=cfg["limit"].as_u64().ok_or("No round limit")? + 1).contains(&n) {
            return Err("Out of bounds".into());
        }
        *rounds.entry(n).or_insert(0_u32) += 1;
        if spec["base"] == true {
            let final_seats = stats["standing"]
                .as_array()
                .ok_or("Missing final standing")?;
            if final_seats.len() != 3
                || final_seats.iter().filter_map(|v| v.as_u64()).sum::<u64>() > 8
            {
                return Err("Invalid final standing".to_string());
            }
            let key = format!(
                "{}/{}/{}/{}/{}/{}/{}/{}",
                stats["winner"].as_str().unwrap(),
                n,
                final_seats[0],
                final_seats[1],
                final_seats[2],
                stats["nightHits"],
                stats["played"],
                stats["nightbinderAlive"]
            );
            count(&mut endpoints, &key);
        }
        count(
            &mut reasons,
            stats["reason"].as_str().ok_or("Missing reason")?,
        );
        let personal_wins = stats["personalWins"]
            .as_array()
            .ok_or("Missing personal wins")?;
        personal.push(if personal_wins.is_empty() { '0' } else { '1' });
        let mut proc = false;
        let mut own = false;
        {
            let roles = stats["activated"]
                .as_array()
                .ok_or("Missing activation list")?;
            let mut marked = std::collections::BTreeSet::new();
            for role in roles {
                let id = role.as_str().ok_or("Expected activated role")?;
                proc |= id == focus;
                if marked.insert(id) {
                    count(&mut reached, id);
                }
            }
        }
        {
            let roles = stats["personalRoles"]
                .as_array()
                .ok_or("Missing personal winners")?;
            if roles.len() != personal_wins.len() {
                return Err("Personal outcome mismatch".into());
            }
            for role in roles {
                let id = role.as_str().ok_or("Expected personal role")?;
                own |= id == focus;
                count(&mut achieved, id);
            }
        }
        activated.push(if proc { '1' } else { '0' });
        goals.push(if own { '1' } else { '0' });
    }
    Ok(
        json!({"winners":winners,"personal":personal,"goals":goals,"activated":activated,
      "activationCounts":reached,"objectiveCounts":achieved,"reasons":reasons,"rounds":rounds,"endpoints":endpoints}),
    )
}

fn execute(job: &Value) -> Result<Value, String> {
    match job["op"].as_str() {
        Some("run") => measure(job),
        Some("deal") => defaults(&job["config"], SEATS.len()).map(|v| json!(v)),
        Some("catalog") => catalog(&job["config"], SEATS.len()),
        Some("check") => validate(&job["config"], SEATS.len()).map(|_| json!(true)),
        _ => Err("Unknown study task".into()),
    }
}

fn main() -> Result<(), String> {
    let mut requests = String::new();
    io::stdin()
        .read_to_string(&mut requests)
        .map_err(|e| e.to_string())?;
    let jobs: Vec<Value> = serde_json::from_str(&requests).map_err(|e| e.to_string())?;
    let workers = thread::available_parallelism()
        .map_or(2, usize::from)
        .min(8)
        .min(jobs.len());
    let mut results = vec![Value::Null; jobs.len()];
    let next = AtomicUsize::new(0);
    let (tx, rx) = mpsc::channel();
    thread::scope(|scope| {
        for _ in 0..workers {
            let tx = tx.clone();
            let jobs = &jobs;
            let next = &next;
            scope.spawn(move || {
                loop {
                    let index = next.fetch_add(1, Ordering::Relaxed);
                    if index >= jobs.len() {
                        break;
                    }
                    let result = execute(&jobs[index]).unwrap_or_else(|msg| json!({"error":msg}));
                    tx.send((index, result)).unwrap();
                }
            });
        }
        drop(tx);
        for (i, row) in rx {
            results[i] = row;
        }
    });
    println!("{}", Value::Array(results));
    Ok(())
}
