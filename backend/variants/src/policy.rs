//! Decision strategy for bots and the offline simulator. Rules never read this
//! module. It sees one seat's private clues, public facts and legal options.
use super::*;

impl Game {
    // Offline guide only. Use legal options, own clues and public facts.
    pub(super) fn recommend(&self, i: usize) -> usize {
        let Some(p) = self.prompts.get(i).filter(|p| p.pending()) else {
            return 0;
        };
        let actor = &self.players[i];
        let mut rng = Draw(self.wave.wrapping_mul(17533).wrapping_add(7189 * i as u32));
        let is_foe = |t| {
            actor
                .clues
                .iter()
                .find(|(id, _)| *id == t)
                .map(|(_, e)| *e != actor.evil)
        };
        let marshal = self.role("marshal");
        let suspect = self
            .live()
            .into_iter()
            .find(|x| *x >= self.round % self.players.len())
            .unwrap_or(0);
        let mut best = (0, i32::MIN);
        for (idx, o) in p.options.iter().enumerate() {
            let t = o.target;
            let foe = match is_foe(t) {
                Some(true) => 110,
                Some(false) => -110,
                None if marshal == Some(t) => {
                    if actor.evil {
                        90
                    } else {
                        -90
                    }
                }
                None if t == i => -90,
                _ => 45,
            };
            if let Some(w) = self.reference_weight(i, o, foe) {
                let score = w + rng.pick(18) as i32;
                if score > best.1 {
                    best = (idx, score)
                }
                continue;
            }
            let weight = match o.action.as_str() {
                "skip" => 0,
                // Reject a known opponent, protect an ally and sometimes
                // challenge an unknown nominee. Never veto every election.
                "veto" => match is_foe(self.captain) {
                    _ if self.captain == i => -30,
                    Some(true) => 30,
                    Some(false) => -30,
                    None => -5,
                },
                "yes" => {
                    if matches!(self.step.as_str(), "sentence" | "extraVote")
                        && self.suspect.is_some_and(|x| {
                            x == i
                                || is_foe(x) == Some(false)
                                || (marshal == Some(x) && actor.side() == "good")
                        })
                    {
                        -30
                    } else {
                        24
                    }
                }
                "no" => {
                    if self.step == "authorize" {
                        -30
                    } else {
                        12
                    }
                }
                "discard" => {
                    if (o.label == "Open") == actor.evil {
                        50
                    } else {
                        0
                    }
                }
                "selectOrder" => {
                    if (o.label == "Quiet") == actor.evil {
                        50
                    } else {
                        0
                    }
                }
                "account" => {
                    let actual = if i == self.captain {
                        self.original_order
                    } else {
                        self.order.iter().filter(|q| **q).count()
                    };
                    if t == actual { 50 } else { 0 }
                }
                "crew" | "nominate" => 60 - foe,
                "fire" | "betray" | "attack" | "suspect" | "target" => foe,
                "bonus" => {
                    if self
                        .quest
                        .as_ref()
                        .map_or(self.missions, |_| self.quest_number())
                        == 3
                    {
                        80
                    } else {
                        0
                    }
                }
                "fail" => 35,
                "vote" => {
                    if t == suspect && i != t {
                        120
                    } else {
                        foe
                    }
                }
                "disclose" => {
                    if (self.round + i).is_multiple_of(3) {
                        40
                    } else {
                        -20
                    }
                }
                "shield" => {
                    if i == t
                        || actor.role == "renegade"
                        || is_foe(t) == Some(false)
                        || (!actor.evil && marshal == Some(t))
                    {
                        70
                    } else {
                        -15
                    }
                }
                "heal" => {
                    if i == t {
                        90
                    } else {
                        60 - foe
                    }
                }
                "draw" | "reach" => 36,
                _ => 30,
            };
            let score = weight + rng.pick(18) as i32;
            if score > best.1 {
                best = (idx, score)
            }
        }
        best.0
    }
}

/// Simple, untuned preferences for decisions that only exist under the
/// reference rules. Everything read here is public, printed on the seat's own
/// cards, or already in its private clues.
impl Game {
    fn reference_weight(&self, i: usize, o: &OptionItem, foe: i32) -> Option<i32> {
        if self.cfg.rules != 1 {
            return None;
        }
        let me = &self.players[i];
        let t = o.target;
        let clue = |t: usize| me.clues.iter().find(|(x, _)| *x == t).map(|(_, e)| *e);
        // A shared, public tiebreak lets allies settle on the same answer.
        let common =
            |t: usize| (((t + 1) * 7919 + self.round * 104_729 + self.tick * 31) % 97) as i32;
        let action = o.action.as_str();
        if let Some(q) = &self.quest {
            let failed = q.results.len();
            return Some(match (self.step.as_str(), action) {
                ("crewPick", _) => {
                    if t == i {
                        120
                    } else {
                        match (clue(t), me.evil) {
                            (Some(true), false) => -80,
                            (Some(true), true) => 10,
                            _ => 40,
                        }
                    }
                }
                ("crewVote", "yes") => {
                    let evil = self
                        .crew
                        .iter()
                        .any(|&c| clue(c) == Some(true) || c == i && me.evil);
                    if self.proposals + 1 >= quest::REJECTIONS {
                        if me.evil { -40 } else { 80 }
                    } else if evil == me.evil {
                        30
                    } else {
                        -20
                    }
                }
                ("finalGuess", _) => 0,
                ("lantern", _) => {
                    if clue(t).is_none() {
                        60
                    } else {
                        0
                    }
                }
                ("ballot", "fail") if failed == 0 => 8,
                _ => return None,
            });
        }
        if self.cabinet.is_some() {
            let suspicious = |t: usize| (clue(t) == Some(true)) != me.evil;
            return Some(match (self.step.as_str(), action) {
                ("ticket", _) => match clue(t) {
                    Some(true) if me.evil && self.enacted[1] >= 3 => 120,
                    Some(true) if me.evil => 40,
                    Some(true) => -80,
                    _ => 30,
                },
                ("government", "yes") => {
                    let pair = [self.captain, self.deputy];
                    if !me.evil && pair.iter().any(|&t| t != i && clue(t) == Some(true)) {
                        -30
                    } else if me.evil && pair.iter().any(|&t| clue(t) == Some(true)) {
                        40
                    } else {
                        14
                    }
                }
                (_, "veto2") => {
                    if me.evil || self.order.contains(&false) {
                        -40
                    } else {
                        90
                    }
                }
                (_, "agree") => {
                    if me.evil {
                        -20
                    } else {
                        40
                    }
                }
                (_, "investigate") => {
                    if clue(t).is_none() {
                        60
                    } else {
                        0
                    }
                }
                (_, "special") => {
                    if suspicious(t) {
                        0
                    } else {
                        40
                    }
                }
                (_, "execute") => match clue(t) {
                    Some(true) if me.evil => -90,
                    Some(true) => 120,
                    _ => 30,
                },
                _ => return None,
            });
        }
        if self.village.is_some() {
            return Some(match (self.step.as_str(), action) {
                ("packVote" | "recruitVote", _) => common(t),
                ("swap", "become") => {
                    let role = &self.village.as_ref()?.spares[t];
                    if role == "villager" { -20 } else { 10 }
                }
                // Save an unknown victim, and poison only on a private clue.
                ("brew", "heal") => {
                    if clue(t) == Some(true) {
                        -40
                    } else {
                        40
                    }
                }
                ("brew", "poison" | "both") => {
                    if clue(t) == Some(true) {
                        70
                    } else {
                        -60
                    }
                }
                ("floor" | "accusation" | "plurality", "vote") => {
                    foe.min(80) + if t == i { -200 } else { common(t) / 2 }
                }
                // A Sheriff should be someone this seat has no reason to fear.
                ("candidate", "vote") => common(t) / 2 - foe.max(0),
                ("backing", "second") | ("install", "yes") => {
                    let x = self.suspect?;
                    if clue(x).is_some_and(|e| e != me.evil) {
                        -40
                    } else {
                        40
                    }
                }
                // Second a name this seat would have put forward itself.
                ("seconding", "second") => {
                    if clue(t).is_some_and(|e| e == me.evil) {
                        -40
                    } else {
                        foe.min(80)
                    }
                }
                ("lynch", "yes") => match self.suspect {
                    Some(x) if x == i => -60,
                    Some(x) if clue(x).is_some_and(|e| e == me.evil) => -40,
                    _ => 24,
                },
                ("bond" | "badge" | "successor", _) => 0,
                _ => return None,
            });
        }
        if self.tryal.is_some() {
            let friend = me.evil && clue(t) == Some(true);
            let harm = if friend { -60 } else { 40 + common(t) / 3 };
            return Some(match action {
                "coven" if self.step.starts_with("tryalDawn") => common(t),
                "coven" => {
                    if clue(t) == Some(true) || t == i {
                        -50
                    } else {
                        common(t)
                    }
                }
                "drawTwo" => {
                    if me.hand.len() < 5 {
                        55
                    } else {
                        30
                    }
                }
                "end" => 20,
                "accuse" => harm + 6 * self.card(o.card).power as i32,
                "testify" => harm + 30,
                "arson" | "stocks" | "robbery" | "scapegoat" | "cat" | "matchmaker" => harm - 25,
                "curse" => -10,
                "alibi" | "asylum" | "piety" => {
                    if friend {
                        60
                    } else {
                        5
                    }
                }
                "expose" if self.step == "tryalConfess" => {
                    // Reveal an innocent card while several remain.
                    let spare = self.players[i].hand.len().is_multiple_of(3);
                    let safe =
                        !o.label.ends_with("Reveal Witch") && !o.label.ends_with("Constable");
                    if spare && safe && p_hidden(self, i) > 2 {
                        10
                    } else {
                        -40
                    }
                }
                "expose" => {
                    if o.label.ends_with("Reveal Witch") {
                        -40
                    } else {
                        0
                    }
                }
                "claim" => 12,
                "protect" => 50 - foe,
                "recover" | "foresee" => 35,
                // Setting the next few draws is enough for a simple player.
                "lift" => 10 - 20 * i32::from(self.court_picks() >= 5),
                "bury" => -10,
                "take" | "swap" | "receive" | "inherit" => 10,
                _ => return None,
            });
        }
        if let Some(d) = &self.duel {
            let marshal = self.captain;
            // Law shoots whoever is not the Marshal. Outlaws aim at the badge.
            // A Renegade keeps the Marshal alive until few players are left.
            let few = self.live().len() <= 3;
            let hostile = |t: usize| match me.identity.as_str() {
                _ if t == i => -90,
                "outlaw" if t == marshal => 90,
                "outlaw" => 20,
                "renegade" if t == marshal => {
                    if self.live().len() == 2 {
                        90
                    } else {
                        -40
                    }
                }
                "renegade" if few => 60,
                _ if t == marshal => -90,
                _ => 40,
            };
            return Some(match action {
                "end" => 0,
                "attack" | "duel" | "jail" => hostile(t),
                "panic" | "strip" => hostile(t) - 5,
                "gatling" | "raid" => {
                    if me.identity == "deputy" {
                        5
                    } else {
                        30
                    }
                }
                "saloon" => {
                    if self.hurt(i) {
                        40
                    } else {
                        -10
                    }
                }
                "heal" if self.live().len() > 2 && self.hurt(i) => 95,
                "heal" => -20,
                "flip" => 90,
                "dynamite" => 4,
                "draw" | "store" | "mustang" | "scope" | "barrel" => 100,
                "reach" | "volcanic" => {
                    let now = self.players[i]
                        .gear
                        .iter()
                        .map(|&g| self.card(g))
                        .filter(|c| matches!(c.effect.as_str(), "reach" | "volcanic"))
                        .map(|c| c.power)
                        .max()
                        .unwrap_or(0);
                    if self.card(o.card).power > now {
                        100
                    } else {
                        -20
                    }
                }
                "shield" | "return" | "rescue" => 80,
                "mend" => {
                    if d.health[i] <= 1 {
                        90
                    } else {
                        -20
                    }
                }
                "skip" | "fall" => 0,
                "lift" => hostile(t) / 2,
                "drop" => match self.card(o.card).effect.as_str() {
                    "heal" | "shield" => 0,
                    "attack" => 10,
                    _ => 30,
                },
                _ => return None,
            });
        }
        None
    }
}
fn p_hidden(g: &Game, i: usize) -> usize {
    g.tryal
        .as_ref()
        .map_or(0, |t| t.trials[i].iter().filter(|c| !c.up).count())
}
