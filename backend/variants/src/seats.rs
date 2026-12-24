//! Every rule that depends on how many people sit down. Five to ten seats keep
//! the published numbers, or this project's existing extension of them. Eleven
//! to twenty were chosen in simulation to stay near the balance at seven to ten.

pub const MIN_SEATS: usize = 5;
pub const MAX_SEATS: usize = 20;
/// The frozen classic rules never grow.
const CLASSIC_SEATS: usize = 10;

/// The largest table the rules can deal.
pub(crate) fn most_seats(rules: u8) -> usize {
    if rules == 1 { MAX_SEATS } else { CLASSIC_SEATS }
}
/// The largest table players may open today. `agents` is the original Gambit
/// game, which has no setup of its own. Lower a format here to close it.
pub fn open_seats(mode: &str, rules: u8) -> usize {
    let released = match mode {
        "agents" | "mission" | "election" | "hunt" | "hearing" | "marshal" => MAX_SEATS,
        _ => CLASSIC_SEATS,
    };
    released.min(most_seats(rules))
}
/// Every format's open size under the current rules, for the seat picker.
pub fn open_formats() -> [(&'static str, usize); 6] {
    [
        "agents", "mission", "election", "hunt", "hearing", "marshal",
    ]
    .map(|mode| (mode, open_seats(mode, 1)))
}

/// Wolves and Minions.
pub(crate) fn pack(edition: &str, n: usize) -> (usize, usize) {
    match (edition, n) {
        ("millers", ..=7) => (1, 0),
        (_, ..=8) if edition != "millers" => (1, 0),
        (_, ..=11) => (2, 0),
        ("millers", ..=17) => (3, 0),
        ("millers", _) => (4, 0),
        (_, ..=15) => (3, 0),
        (_, ..=19) => (3, 1),
        _ => (4, 0),
    }
}
pub(crate) fn evil_count(mode: &str, edition: &str, n: usize) -> usize {
    match mode {
        "hunt" => {
            let (wolves, minions) = pack(edition, n);
            wolves + minions
        }
        "mission" if n <= 10 => [2, 2, 3, 3, 3, 4][n - MIN_SEATS],
        _ if n <= 10 => [2, 2, 3, 3, 4, 4][n - MIN_SEATS],
        _ => n * 2 / 5,
    }
}

/// Crew size for a mission counted from zero.
pub(crate) fn crew(n: usize, mission: usize) -> usize {
    let sizes = match n {
        ..=5 => [2, 3, 2, 3, 3],
        6 => [2, 3, 4, 3, 4],
        7 => [2, 3, 3, 4, 4],
        8..=10 => [3, 4, 4, 5, 5],
        11..=15 => [4, 5, 5, 6, 6],
        _ => [6, 7, 7, 8, 8],
    };
    sizes[mission]
}
/// Fail votes that sink a mission counted from zero. Custom classic games can
/// run past the fifth, where one is enough.
pub fn fails_needed(n: usize, mission: usize) -> usize {
    let fails = match n {
        ..=6 => [1; 5],
        7..=10 => [1, 1, 1, 2, 1],
        11..=15 => [1, 1, 2, 2, 1],
        _ => [1, 1, 2, 2, 2],
    };
    fails.get(mission).copied().unwrap_or(1)
}
/// Secret Agents has more powers in play, so its largest crews are smaller.
pub fn agents_crew(n: usize, mission: usize) -> usize {
    if n > 15 {
        [5, 6, 6, 7, 7][mission]
    } else {
        crew(n, mission)
    }
}
pub fn agents_evil(n: usize) -> usize {
    evil_count("mission", "", n)
}

#[derive(Debug, PartialEq)]
pub(crate) struct Trials {
    pub each: usize,
    pub witches: usize,
    pub decks: usize,
}
pub(crate) fn trials(n: usize) -> Trials {
    Trials {
        each: match n {
            ..=7 => 5,
            8 | 9 => 4,
            _ => 3,
        },
        witches: match n {
            ..=5 => 1,
            6..=12 => 2,
            _ => 4,
        },
        decks: if n > 12 { 2 } else { 1 },
    }
}

/// Identities dealt beside the one Marshal.
#[derive(Debug, PartialEq)]
pub(crate) struct Frontier {
    pub deputies: usize,
    pub outlaws: usize,
    pub renegades: usize,
    pub decks: usize,
}
pub(crate) fn frontier(n: usize) -> Frontier {
    // Five to seven seats follow the base game and eight follows Dodge City.
    // Nine and ten have no reference and extend the same ratio.
    let [outlaws, renegades] = match n {
        ..=5 => [2, 1],
        6 | 7 => [3, 1],
        8 => [3, 2],
        9..=12 => [4, 2],
        13 | 14 => [4, 3],
        _ => [5, 3],
    };
    Frontier {
        deputies: n - 1 - outlaws - renegades,
        outlaws,
        renegades,
        decks: match n {
            ..=10 => 1,
            11..=16 => 2,
            _ => 3,
        },
    }
}

/// Store two seats as one number. Tables of ten or fewer keep the original
/// base, so saved games still read correctly.
pub(crate) fn pack_pair(n: usize, a: usize, b: usize) -> usize {
    a * pair_base(n) + b
}
pub(crate) fn unpack_pair(n: usize, pair: usize) -> [usize; 2] {
    [pair / pair_base(n), pair % pair_base(n)]
}
fn pair_base(n: usize) -> usize {
    if n <= 10 { 10 } else { 100 }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::Config;

    fn each<T>(range: std::ops::RangeInclusive<usize>, f: impl Fn(usize) -> T) -> Vec<T> {
        range.map(f).collect()
    }
    fn people(n: usize) -> [usize; 3] {
        let f = frontier(n);
        [f.deputies, f.outlaws, f.renegades]
    }
    fn deal(n: usize) -> [usize; 2] {
        let t = trials(n);
        [t.each, t.witches]
    }

    #[test]
    fn published_counts_do_not_move() {
        let evil = |mode, edition| each(5..=10, |n| evil_count(mode, edition, n));
        assert_eq!(evil("mission", ""), [2, 2, 3, 3, 3, 4]);
        assert_eq!(evil("election", ""), [2, 2, 3, 3, 4, 4]);
        assert_eq!(evil("hunt", "ultimate"), [1, 1, 1, 1, 2, 2]);
        assert_eq!(evil("hunt", "millers"), [1, 1, 1, 2, 2, 2]);
        assert_eq!(
            each(5..=10, |n| each(0..=4, |k| crew(n, k))),
            [
                [2, 3, 2, 3, 3],
                [2, 3, 4, 3, 4],
                [2, 3, 3, 4, 4],
                [3, 4, 4, 5, 5],
                [3, 4, 4, 5, 5],
                [3, 4, 4, 5, 5],
            ]
        );
        for n in 5..=10 {
            assert_eq!([trials(n).decks, frontier(n).decks], [1, 1]);
            for k in 0..5 {
                let want = if k == 3 && n >= 7 { 2 } else { 1 };
                assert_eq!(fails_needed(n, k), want);
            }
        }
        assert_eq!(
            each(5..=10, deal),
            [[5, 1], [5, 2], [5, 2], [4, 2], [4, 2], [3, 2]]
        );
        assert_eq!(
            each(5..=10, people),
            [
                [1, 2, 1],
                [1, 3, 1],
                [2, 3, 1],
                [2, 3, 2],
                [2, 4, 2],
                [3, 4, 2]
            ]
        );
    }

    #[test]
    fn large_counts_match_the_plan() {
        for mode in ["mission", "election"] {
            assert_eq!(
                each(11..=20, |n| evil_count(mode, "", n)),
                [4, 4, 5, 5, 6, 6, 6, 7, 7, 8]
            );
        }
        assert_eq!(
            each(11..=20, |n| pack("ultimate", n)),
            [
                (2, 0),
                (3, 0),
                (3, 0),
                (3, 0),
                (3, 0),
                (3, 1),
                (3, 1),
                (3, 1),
                (3, 1),
                (4, 0)
            ]
        );
        assert_eq!(
            each(11..=20, |n| pack("millers", n).0),
            [2, 3, 3, 3, 3, 3, 3, 4, 4, 4]
        );
        for n in 11..=20 {
            let (crews, fails) = if n < 16 {
                ([4, 5, 5, 6, 6], [1, 1, 2, 2, 1])
            } else {
                ([6, 7, 7, 8, 8], [1, 1, 2, 2, 2])
            };
            assert_eq!(each(0..=4, |k| crew(n, k)), crews);
            assert_eq!(each(0..=4, |k| fails_needed(n, k)), fails);
            assert_eq!(deal(n), [3, if n < 13 { 2 } else { 4 }]);
            assert_eq!(trials(n).decks, if n < 13 { 1 } else { 2 });
            assert_eq!(frontier(n).decks, if n < 17 { 2 } else { 3 });
        }
        assert_eq!(
            each(11..=20, people),
            [
                [4, 4, 2],
                [5, 4, 2],
                [5, 4, 3],
                [6, 4, 3],
                [6, 5, 3],
                [7, 5, 3],
                [8, 5, 3],
                [9, 5, 3],
                [10, 5, 3],
                [11, 5, 3]
            ]
        );
    }

    #[test]
    fn every_cast_fills_the_table() {
        let all: serde_json::Value =
            serde_json::from_str(include_str!("../../../preview/variant-defaults.json")).unwrap();
        for mode in ["mission", "election", "hunt", "hearing", "marshal"] {
            for edition in if mode == "hunt" {
                &["ultimate", "millers"][..]
            } else {
                &[""]
            } {
                let mut setup = all[mode].clone();
                if *edition == "millers" {
                    setup["edition"] = "millers".into();
                    setup["victory"][1]["kind"] = "goodGone".into();
                }
                for n in MIN_SEATS..=most_seats(1) {
                    let cfg = Config::load(&setup, n).unwrap_or_else(|e| panic!("{mode} {n}: {e}"));
                    assert_eq!(cfg.roles.len(), n, "{mode} {edition} {n}");
                    if !cfg.separate_identity() {
                        let evil = cfg.roles.iter().filter(|r| cfg.allegiance(r) == "evil");
                        assert_eq!(evil.count(), evil_count(mode, edition, n), "{mode} {n}");
                    }
                }
                assert!(Config::load(&setup, most_seats(1) + 1).is_err());
                assert!(Config::load(&setup, MIN_SEATS - 1).is_err());
            }
        }
    }

    #[test]
    fn stored_pairs_return_the_same_seats() {
        assert_eq!(pack_pair(10, 3, 9), 39);
        for n in MIN_SEATS..=MAX_SEATS {
            for a in 0..n {
                for b in 0..n {
                    assert_eq!(unpack_pair(n, pack_pair(n, a, b)), [a, b]);
                }
            }
        }
    }

    #[test]
    fn classic_rules_stop_at_ten() {
        let all: serde_json::Value =
            serde_json::from_str(include_str!("../../../preview/variant-classic.json")).unwrap();
        for (mode, setup) in all.as_object().unwrap() {
            assert!(Config::load(setup, 10).is_ok(), "{mode}");
            assert!(Config::load(setup, 11).is_err(), "{mode}");
            assert_eq!(open_seats(mode, 0), 10);
        }
    }

    #[test]
    fn nothing_opens_before_it_can_be_dealt() {
        assert_eq!(
            open_formats().map(|(_, n)| n),
            [20; 6],
            "a format was opened or closed"
        );
        for (mode, _) in open_formats() {
            for rules in [0, 1] {
                assert!(open_seats(mode, rules) <= most_seats(rules));
                assert!(open_seats(mode, rules) >= 10);
            }
        }
    }
}
