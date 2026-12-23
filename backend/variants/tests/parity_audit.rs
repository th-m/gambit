//! Whole random games checked after every choice against rules restated here
//! from the rulebooks, without asking the engine for any derived value.
use gambit_variants::{act, start, view};
use serde_json::{Value, json};
use std::collections::BTreeMap;

mod common;
use common::*;

struct Dice(u64);
impl Dice {
    fn pick(&mut self, n: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 % n as u64) as usize
    }
}
fn ids(v: &Value) -> Vec<usize> {
    v.as_array()
        .into_iter()
        .flatten()
        .map(|x| x.as_u64().unwrap() as usize)
        .collect()
}
fn list(v: &Value) -> &Vec<Value> {
    v.as_array().unwrap()
}
fn num(v: &Value) -> usize {
    v.as_u64().unwrap() as usize
}
/// Effect and strength of every physical card, by ID.
fn printed(g: &Value) -> Vec<(String, usize)> {
    list(&g["cfg"]["cards"]["deck"])
        .iter()
        .flat_map(|c| {
            let card = (c["effect"].as_str().unwrap().to_owned(), num(&c["power"]));
            std::iter::repeat_n(card, num(&c["copies"]))
        })
        .collect()
}
fn dead(g: &Value, i: usize) -> bool {
    g["players"][i]["dead"] == true
}
fn alive(g: &Value) -> Vec<usize> {
    (0..list(&g["players"]).len())
        .filter(|&i| !dead(g, i))
        .collect()
}
fn role(g: &Value, i: usize) -> &str {
    g["players"][i]["role"].as_str().unwrap()
}
fn is(g: &Value, i: usize, identity: &str) -> bool {
    g["players"][i]["identity"] == identity
}
/// Every card is in exactly one place, wherever a half-finished effect holds it.
fn conserved(g: &Value, mut elsewhere: Vec<usize>, missing: &[usize]) {
    let total = printed(g).len();
    let mut all = [ids(&g["deck"]), ids(&g["discard"])].concat();
    for (i, p) in list(&g["players"]).iter().enumerate() {
        let own = [ids(&p["hand"]), ids(&p["gear"])].concat();
        assert!(!dead(g, i) || own.is_empty(), "seat {i} died holding cards");
        all.extend(own)
    }
    for e in g["errands"].as_array().into_iter().flatten() {
        all.extend(ids(&e["cards"]))
    }
    all.append(&mut elsewhere);
    all.extend(missing);
    all.sort_unstable();
    assert_eq!(all, (0..total).collect::<Vec<_>>(), "a card moved wrongly");
}

fn audit_bang(g: &Value) {
    let (n, d, cards) = (list(&g["players"]).len(), &g["duel"], printed(g));
    let offered = list(&d["stack"]).iter().flat_map(|e| ids(&e["cards"]));
    conserved(g, offered.collect(), &[]);
    let gear = |i: usize, what: &str| {
        ids(&g["players"][i]["gear"])
            .iter()
            .filter(|&&c| cards[c].0 == what)
            .count()
    };
    let up = alive(g);
    for i in 0..n {
        let (hp, most) = (num(&d["health"][i]), num(&d["most"][i]));
        let bullets = 4 - usize::from(["pickpocket", "recluse"].contains(&role(g, i)))
            + usize::from(is(g, i, "marshal"));
        assert_eq!(most, bullets);
        assert!(hp <= most && (hp == 0) == dead(g, i));
        for one in ["mustang", "scope", "barrel", "jail", "dynamite"] {
            assert!(gear(i, one) < 2, "two of {one}");
        }
        assert!(gear(i, "reach") + gear(i, "volcanic") < 2, "two weapons");
        assert!(!is(g, i, "marshal") || gear(i, "jail") == 0);
    }
    if g["step"] == "duelPlay" && g["winner"].is_null() {
        let i = num(&d["seat"]);
        // Count seats around the living table one at a time, both ways.
        let far = |t: usize| {
            let at = up.iter().position(|&x| x == i).unwrap();
            let walk = |step: usize| {
                (1..up.len())
                    .find(|k| up[(at + k * step) % up.len()] == t)
                    .unwrap()
            };
            let base = walk(1).min(walk(up.len() - 1)) as isize;
            base + gear(t, "mustang") as isize + isize::from(role(g, t) == "recluse")
                - gear(i, "scope") as isize
                - isize::from(role(g, i) == "sniper")
        };
        let gun = ids(&g["players"][i]["gear"])
            .iter()
            .find(|&&c| cards[c].0 == "reach")
            .map_or(1, |&c| cards[c].1) as isize;
        let endless = gear(i, "volcanic") > 0 || role(g, i) == "gunslinger";
        let hand = ids(&g["players"][i]["hand"]);
        let has = |what: &str| hand.iter().any(|&c| cards[c].0 == what);
        let shoot = has("attack") || role(g, i) == "turncoat" && has("shield");
        let options = list(&g["prompts"][i]["options"]);
        let offers = |what: &str, t: usize| {
            options
                .iter()
                .any(|o| o["action"] == what && num(&o["target"]) == t)
        };
        for &t in up.iter().filter(|&&t| t != i) {
            let fair = shoot && far(t) <= gun && (endless || num(&d["shots"]) == 0);
            assert_eq!(offers("attack", t), fair, "shot from {i} at {t}");
            let cards_there = !ids(&g["players"][t]["hand"]).is_empty()
                || !ids(&g["players"][t]["gear"]).is_empty();
            assert_eq!(
                offers("panic", t),
                has("panic") && cards_there && far(t) <= 1
            );
            assert_eq!(offers("strip", t), has("strip") && cards_there);
            assert_eq!(offers("duel", t), has("duel"));
            let free = !is(g, t, "marshal") && gear(t, "jail") == 0;
            assert_eq!(offers("jail", t), has("jail") && free);
        }
    }
    let who = |id: &str| (0..n).filter(|&i| is(g, i, id)).collect::<Vec<_>>();
    let standing = |id: &str| who(id).iter().any(|&i| !dead(g, i));
    let due = if !standing("marshal") {
        if up.len() == 1 && standing("renegade") {
            Some(up)
        } else {
            Some(who("outlaw"))
        }
    } else if !standing("outlaw") && !standing("renegade") {
        Some([who("marshal"), who("deputy")].concat())
    } else {
        None
    };
    result(g, due)
}
fn result(g: &Value, due: Option<Vec<usize>>) {
    assert_eq!(due.is_some(), g["winner"].is_string(), "{}", g["reason"]);
    if let Some(mut due) = due {
        let mut won = ids(&g["winners"]);
        won.sort_unstable();
        due.sort_unstable();
        assert_eq!(won, due, "{}", g["reason"]);
    }
}

/// What a Salem table remembers between two moments.
#[derive(Default)]
struct Court {
    witches: Vec<bool>,
}
fn audit_salem(g: &Value, past: &mut Court) {
    let (n, c, cards) = (list(&g["players"]).len(), &g["tryal"], printed(g));
    let on_table = |k: &str| list(&c[k]).iter().flat_map(ids).collect::<Vec<_>>();
    let cat = cards.iter().position(|c| c.0 == "cat").unwrap();
    let unborn = if c["started"] == true {
        vec![]
    } else {
        vec![cat]
    };
    conserved(g, [on_table("red"), on_table("stocks")].concat(), &unborn);
    let mut dealt = BTreeMap::new();
    let holds = |i: usize, kind: &str| {
        list(&c["trials"][i])
            .iter()
            .any(|t| t["up"] == false && t["kind"] == kind)
    };
    past.witches.resize(n, false);
    for i in 0..n {
        for t in list(&c["trials"][i]) {
            *dealt.entry(t["kind"].as_str().unwrap()).or_insert(0) += 1;
            // Whoever has ever held a Witch card stays a Witch.
            past.witches[i] |= t["kind"] == "witch";
        }
        assert_eq!(g["players"][i]["evil"], past.witches[i], "seat {i}'s side");
        let hidden = list(&c["trials"][i]).iter().any(|t| t["up"] == false);
        assert_eq!(hidden, !dead(g, i), "seat {i} against its trial cards");
        let gear = ids(&g["players"][i]["gear"]);
        for one in ["asylum", "piety", "matchmaker", "cat"] {
            assert!(gear.iter().filter(|&&x| cards[x].0 == one).count() < 2);
        }
    }
    assert_eq!(dealt["constable"], 1);
    assert_eq!(dealt["witch"], if n == 5 { 1 } else { 2 });
    let left = (0..n).any(|i| holds(i, "witch"));
    let town = alive(g).iter().any(|&i| !past.witches[i]);
    if left && town {
        assert!(g["winner"].is_null(), "{}", g["reason"]);
    } else if g["winner"].is_null() {
        // Only a choice that belongs to the last death may still be open.
        assert_eq!(g["step"], "tryalEstate");
    } else {
        assert_eq!(g["winner"], if left { "evil" } else { "good" });
    }
}

fn audit_wolves(g: &Value) {
    let up = alive(g);
    let wolves = up.iter().filter(|&&i| role(g, i) == "wolf").count();
    let over = if g["cfg"]["edition"] == "millers" {
        wolves == 0 || wolves == up.len()
    } else {
        2 * wolves >= up.len() || wolves == 0
    };
    if g["winner"].is_null() {
        assert!(!over || g["step"] == "lastShot" || g["step"] == "successor");
    } else {
        assert!(over);
        let side = if up.is_empty() {
            "draw"
        } else if wolves == 0 {
            "good"
        } else {
            "evil"
        };
        assert_eq!(g["winner"], side);
    }
    if g["round"] == 1 && g["cfg"]["edition"] == "ultimate" {
        // Hunt, investigate and dawn come before the first day's vote.
        let night = num(&g["cursor"]) < 3;
        assert!(!night || up.len() == list(&g["players"]).len());
    }
}

fn play(cfg: &Value, n: usize, seed: u32) {
    let mut g = start(cfg, names(n), seed).unwrap();
    let mut dice = Dice(u64::from(seed) * 104_729 + 5);
    let mut past = Court::default();
    loop {
        match cfg["mode"].as_str().unwrap() {
            "marshal" => audit_bang(&g),
            "hearing" => audit_salem(&g, &mut past),
            _ => audit_wolves(&g),
        }
        if g["winner"].is_string() {
            return;
        }
        let seats = pending(&g);
        let i = seats[dice.pick(seats.len())];
        let options = list(&view(&g, i)["options"]).len();
        act(&mut g, i, dice.pick(options)).unwrap();
    }
}
/// Set AUDIT_GAMES for a longer run. It counts games at each table size.
fn sweep(cfg: Value) {
    let games: u32 = std::env::var("AUDIT_GAMES").map_or(10, |n| n.parse().unwrap());
    let mut jobs = vec![];
    for n in 5..=10 {
        for seed in 1..=games {
            let cfg = &cfg;
            jobs.push(move || {
                let run = std::panic::catch_unwind(|| play(cfg, n, seed));
                run.err()
                    .map_or(String::new(), |_| format!("{n} seats, seed {seed}"))
            });
        }
    }
    let bad: Vec<_> = parallel(jobs)
        .into_iter()
        .filter(|r| !r.is_empty())
        .collect();
    assert!(bad.is_empty(), "{} games broke a rule: {bad:?}", bad.len());
}

#[test]
fn bang_follows_the_rulebook_at_every_choice() {
    sweep(preset("marshal"))
}
#[test]
fn salem_follows_the_rulebook_at_every_choice() {
    sweep(preset("hearing"))
}
#[test]
fn ultimate_werewolf_follows_the_rulebook_at_every_choice() {
    sweep(preset("hunt"))
}
#[test]
fn millers_hollow_follows_the_rulebook_at_every_choice() {
    let mut cfg = preset("hunt");
    cfg["edition"] = json!("millers");
    cfg["victory"] = json!([
        {"kind":"packGone","threshold":1,"timing":"now"},
        {"kind":"goodGone","threshold":1,"timing":"now"}
    ]);
    sweep(cfg)
}
