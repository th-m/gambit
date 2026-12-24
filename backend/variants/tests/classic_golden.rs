//! `rules: 0` is Gambit classic. These fixtures were recorded from commit
//! d170c7a, before any reference rules existed, and must never be regenerated
//! to make a change pass. Set RECORD_CLASSIC=1 only on that commit.
use gambit_variants::{act, recommend, start, validate, view};
use serde_json::{Value, json};
use std::{fs, path::PathBuf};

const NAMES: [&str; 10] = [
    "Ada", "Beck", "Cy", "Dara", "Eli", "Finn", "Gia", "Hugo", "Ivy", "Jules",
];
fn fixture(name: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/classic")
        .join(name)
}
fn presets() -> Value {
    serde_json::from_str(include_str!("fixtures/classic/presets.json")).unwrap()
}
fn names(n: usize) -> Vec<String> {
    NAMES[..n].iter().map(|s| s.to_string()).collect()
}
/// FNV-1a over canonical (key-sorted) JSON.
fn mix(hash: &mut u64, v: &Value) {
    for b in v.to_string().bytes() {
        *hash = (*hash ^ u64::from(b)).wrapping_mul(0x100_0000_01b3);
    }
}
/// Play the guide's choices one seat at a time. Digest every checkpoint, plus
/// every seat's projection whenever a new decision window opens.
fn play(cfg: &Value, n: usize, seed: u32) -> (String, Value, Vec<[usize; 2]>) {
    let mut g = start(cfg, names(n), seed).unwrap();
    let mut hash = 0xcbf2_9ce4_8422_2325;
    let mut choices = vec![];
    let mut wave = Value::Null;
    loop {
        mix(&mut hash, &g);
        if wave != g["wave"] || g["winner"].is_string() {
            wave = g["wave"].clone();
            for i in 0..n {
                mix(&mut hash, &view(&g, i));
            }
        }
        let next = g["prompts"].as_array().unwrap().iter().position(|p| {
            p["answer"].is_null() && p["options"].as_array().is_some_and(|o| !o.is_empty())
        });
        let Some(i) = next else { break };
        let c = recommend(&g, i);
        choices.push([i, c]);
        act(&mut g, i, c).unwrap();
    }
    (format!("{hash:016x}"), g, choices)
}
fn line(tag: String, played: &(String, Value, Vec<[usize; 2]>)) -> String {
    let (hash, g, choices) = played;
    format!(
        "{tag} {hash} {} round={} choices={}\n",
        g["winner"].as_str().unwrap(),
        g["round"],
        choices.len()
    )
}
/// Independent games run on every core. Results keep their input order.
fn parallel(jobs: Vec<impl FnOnce() -> String + Send>) -> String {
    let workers = std::thread::available_parallelism().map_or(4, |n| n.get());
    let mut lanes: Vec<Vec<_>> = (0..workers).map(|_| vec![]).collect();
    for (i, job) in jobs.into_iter().enumerate() {
        lanes[i % workers].push((i, job));
    }
    let mut done = std::thread::scope(|s| {
        let lanes: Vec<_> = lanes
            .into_iter()
            .map(|l| s.spawn(|| l.into_iter().map(|(i, j)| (i, j())).collect::<Vec<_>>()))
            .collect();
        lanes
            .into_iter()
            .flat_map(|l| l.join().unwrap())
            .collect::<Vec<_>>()
    });
    done.sort_by_key(|(i, _)| *i);
    done.into_iter().map(|(_, s)| s).collect()
}
fn check(name: &str, actual: String) {
    let path = fixture(name);
    if std::env::var_os("RECORD_CLASSIC").is_some() {
        fs::write(&path, &actual).unwrap();
    }
    let expected = fs::read_to_string(path).unwrap();
    for (a, b) in actual.lines().zip(expected.lines()) {
        assert_eq!(a, b, "classic behavior changed");
    }
    assert_eq!(actual.len(), expected.len());
}

#[test]
fn presets_replay_exactly_at_every_table_size() {
    let all = presets();
    let mut jobs = vec![];
    for (mode, cfg) in all.as_object().unwrap() {
        for n in 5..=10 {
            for seed in 1..=8 {
                jobs.push(move || line(format!("{mode} {n} {seed}"), &play(cfg, n, seed)));
            }
        }
    }
    check("presets.txt", parallel(jobs));
}

#[test]
fn every_character_replays_exactly_in_every_format() {
    let mut jobs = vec![];
    for (mode, preset) in presets().as_object().unwrap() {
        let base = gambit_variants::defaults(preset, 8).unwrap();
        // Roles added for reference rules are never offered here.
        let library = gambit_variants::catalog(preset, 8).unwrap();
        for role in library.as_array().unwrap() {
            let id = role["id"].as_str().unwrap();
            let mut cfg = preset.clone();
            let mut roles = base.clone();
            if !roles.iter().any(|r| r == id) {
                // Replace a spare seat on the matching side.
                let spare = if role["alignment"] == "evil" { 7 } else { 2 };
                roles[spare] = id.into();
            }
            cfg["roles"] = json!(roles);
            let tag = format!("{mode} {id}");
            jobs.push(move || match validate(&cfg, 8) {
                Ok(()) => line(tag, &play(&cfg, 8, 41)),
                Err(e) => format!("{tag} refused {e}\n"),
            });
        }
    }
    check("characters.txt", parallel(jobs));
}

#[test]
fn reported_games_reproduce_their_original_results() {
    for (name, mode, n, seed) in [
        ("salem-dead-end", "hearing", 8, 894520007),
        ("bang-draw-8", "marshal", 8, 894520001),
        ("bang-draw-7", "marshal", 7, 894520001),
        ("usurper-as-captain", "election", 8, 241022102),
        ("captain-before-crew", "mission", 8, 241022101),
    ] {
        let cfg = &presets()[mode];
        let (hash, end, choices) = play(cfg, n, seed);
        let opening = start(cfg, names(n), seed).unwrap();
        let seats = |g: &Value| (0..n).map(|i| view(g, i)).collect::<Vec<_>>();
        let record = json!({"mode":mode,"seats":n,"seed":seed,"digest":hash,
            "choices":choices,"winner":end["winner"],"round":end["round"],
            "opening":seats(&opening),"final":seats(&end)});
        check(
            &format!("{name}.json"),
            serde_json::to_string_pretty(&record).unwrap() + "\n",
        );
    }
}

/// Custom classic games may run past five missions, where one Fail is enough.
#[test]
fn long_custom_games_play_past_the_fifth_mission() {
    let mut cfg = presets()["mission"].clone();
    cfg["limit"] = json!(12);
    for w in cfg["victory"].as_array_mut().unwrap() {
        if w["kind"] == "points" {
            w["threshold"] = json!(8);
        }
    }
    for n in 7..=10 {
        let long = (0..20).any(|seed| play(&cfg, n, seed).1["missions"].as_u64() > Some(5));
        assert!(long, "{n} players never reached mission six");
    }
}
