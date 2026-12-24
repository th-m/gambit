#![allow(dead_code)]
use gambit_variants::{act, recommend, start, view};
use serde_json::Value;

pub const MODES: [&str; 5] = ["mission", "election", "hunt", "hearing", "marshal"];
const NAMES: [&str; 20] = [
    "Ada", "Beck", "Cy", "Dara", "Eli", "Finn", "Gia", "Hugo", "Ivy", "Jules", "Kit", "Lena",
    "Max", "Nia", "Oren", "Pia", "Quin", "Rosa", "Sam", "Tess",
];
pub fn names(n: usize) -> Vec<String> {
    NAMES[..n].iter().map(|s| s.to_string()).collect()
}
pub fn preset(mode: &str) -> Value {
    let all: Value =
        serde_json::from_str(include_str!("../../../../preview/variant-defaults.json")).unwrap();
    all[mode].clone()
}
pub fn library() -> Vec<String> {
    let all: Value =
        serde_json::from_str(include_str!("../../../../preview/variant-catalog.json")).unwrap();
    all.as_array()
        .unwrap()
        .iter()
        .map(|r| r["id"].as_str().unwrap().to_owned())
        .collect()
}
/// Characters this setup's editor lists. Some exist only in one format.
pub fn offered(cfg: &Value) -> Vec<String> {
    let all = gambit_variants::catalog(cfg, 8).unwrap();
    let all = all.as_array().unwrap();
    all.iter()
        .map(|r| r["id"].as_str().unwrap().to_owned())
        .collect()
}
pub fn deal(cfg: &Value, n: usize, seed: u32) -> Value {
    start(cfg, names(n), seed).unwrap()
}
pub fn pending(g: &Value) -> Vec<usize> {
    let open = |p: &Value| p["answer"].is_null() && !p["options"].as_array().unwrap().is_empty();
    let all = g["prompts"].as_array().unwrap();
    (0..all.len()).filter(|&i| open(&all[i])).collect()
}
pub fn holder(g: &Value, role: &str) -> usize {
    seat_where(g, |p| p["role"] == role)
}
pub fn seat_where(g: &Value, f: impl Fn(&Value) -> bool) -> usize {
    g["players"].as_array().unwrap().iter().position(f).unwrap()
}
pub fn choose(g: &mut Value, i: usize, label: &str) {
    let options = view(g, i)["options"].clone();
    let at = options
        .as_array()
        .unwrap()
        .iter()
        .position(|o| o.as_str().unwrap().contains(label))
        .unwrap_or_else(|| panic!("seat {i} cannot choose {label:?} from {options}"));
    act(g, i, at).unwrap();
}
/// Seats with a real decision, leaving out those told to keep their eyes shut.
pub fn acting(g: &Value) -> Vec<usize> {
    let idle = |i: &usize| g["prompts"][*i]["options"][0]["action"] == "cover";
    pending(g).into_iter().filter(|i| !idle(i)).collect()
}
/// Let every idle seat pass, so only real decisions are left.
pub fn sleep(g: &mut Value) {
    let real = acting(g);
    for i in pending(g) {
        if !real.contains(&i) {
            act(g, i, 0).unwrap()
        }
    }
}
/// Both rounds of a secret group vote, with one answer each round.
pub fn agree(g: &mut Value, label: &str) {
    everyone_acting(g, label);
    everyone_acting(g, label)
}
pub fn everyone_acting(g: &mut Value, label: &str) {
    sleep(g);
    for i in acting(g) {
        choose(g, i, label)
    }
}
pub fn everyone(g: &mut Value, label: &str) {
    for i in pending(g) {
        choose(g, i, label)
    }
}
pub fn bots_until(g: &mut Value, stop: impl Fn(&Value) -> bool) {
    for _ in 0..20_000 {
        if stop(g) {
            return;
        }
        let i = *pending(g).first().expect("game ended before the condition");
        let c = recommend(g, i);
        act(g, i, c).unwrap();
    }
    panic!("condition never held")
}
pub fn public_log(g: &Value) -> String {
    g["log"].to_string()
}
pub fn parallel(jobs: Vec<impl FnOnce() -> String + Send>) -> Vec<String> {
    let workers = std::thread::available_parallelism().map_or(4, |n| n.get());
    let mut lanes: Vec<Vec<_>> = (0..workers).map(|_| vec![]).collect();
    for (i, job) in jobs.into_iter().enumerate() {
        lanes[i % workers].push(job);
    }
    std::thread::scope(|s| {
        let running: Vec<_> = lanes
            .into_iter()
            .map(|l| s.spawn(|| l.into_iter().map(|j| j()).collect::<Vec<_>>()))
            .collect();
        running
            .into_iter()
            .flat_map(|l| l.join().unwrap())
            .collect()
    })
}
