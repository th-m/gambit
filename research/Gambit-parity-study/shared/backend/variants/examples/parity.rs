//! Batch dispatch for offline experiments
use gambit_variants::study::measure as execute;
use serde_json::{Value, json};
use std::io::{self, Read};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc;
use std::thread;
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
