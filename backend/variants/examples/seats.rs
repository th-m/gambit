//! Bot win rates for one format and seat count, using the default cast.
//! cargo run --release --example seats -- <mission|election|hunt|millers|hearing|marshal> <seats> <games> [seed]
use gambit_variants::autoplay;
use serde_json::{Value, json};
use std::collections::BTreeMap;

fn main() {
    let args: Vec<_> = std::env::args().skip(1).collect();
    let [mode, seats, games, rest @ ..] = &args[..] else {
        panic!("give a format, a seat count and a number of games")
    };
    let (seats, games): (usize, u32) = (seats.parse().unwrap(), games.parse().unwrap());
    let seed: u32 = rest.first().map_or(1, |s| s.parse().unwrap());
    let all: Value =
        serde_json::from_str(include_str!("../../../preview/variant-defaults.json")).unwrap();
    let mut cfg = all[if mode == "millers" { "hunt" } else { mode }].clone();
    if mode == "millers" {
        cfg["edition"] = json!("millers");
        cfg["victory"][1]["kind"] = json!("goodGone");
    }
    let names: Vec<_> = (0..seats).map(|i| format!("P{i}")).collect();
    let workers = std::thread::available_parallelism().map_or(4, |n| n.get()) as u32;
    let mut wins = BTreeMap::<String, u32>::new();
    let mut rounds = 0;
    std::thread::scope(|s| {
        let lanes: Vec<_> = (0..workers)
            .map(|w| {
                let (cfg, names) = (&cfg, &names);
                s.spawn(move || {
                    let play = |i| match autoplay(cfg, names.clone(), seed + i) {
                        Ok(r) => (
                            r["winner"].as_str().unwrap().to_owned(),
                            r["round"].as_u64().unwrap(),
                        ),
                        Err(e) => (e, 0),
                    };
                    (w..games)
                        .step_by(workers as usize)
                        .map(play)
                        .collect::<Vec<_>>()
                })
            })
            .collect();
        for (winner, round) in lanes.into_iter().flat_map(|l| l.join().unwrap()) {
            *wins.entry(winner).or_default() += 1;
            rounds += round;
        }
    });
    let share = |n: u32| 100.0 * f64::from(n) / f64::from(games);
    print!(
        "{mode} {seats} · {games} games · {:.1} rounds",
        rounds as f64 / f64::from(games)
    );
    for (winner, n) in wins {
        print!(" · {winner} {:.1}%", share(n))
    }
    println!();
}
