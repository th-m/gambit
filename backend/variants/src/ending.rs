use super::*;

impl Game {
    fn number_alive(&self, side: &str) -> usize {
        self.players
            .iter()
            .filter(|p| !p.dead && p.side() == side)
            .count()
    }
    fn result(&self, r: &config::Win, final_check: bool) -> Option<&'static str> {
        let good = self.number_alive("good");
        let evil = self.number_alive("evil");
        let side = match r.kind.as_str() {
            "leaders" => {
                let gl = self.players.iter().any(|p| p.leader && !p.dead && !p.evil);
                let el = self.players.iter().any(|p| p.leader && !p.dead && p.evil);
                match (gl, el) {
                    (true, false) => 0,
                    (false, true) => 1,
                    (false, false) => self.both?,
                    _ => return None,
                }
            }
            "points" if final_check || self.points.iter().any(|n| *n >= r.threshold) => {
                match self.points[0].cmp(&self.points[1]) {
                    std::cmp::Ordering::Greater => 0,
                    std::cmp::Ordering::Less => 1,
                    std::cmp::Ordering::Equal => self.last?,
                }
            }
            "usurper" if self.mandate => 1,
            "open" if self.enacted[0] >= r.threshold => 0,
            "quiet" if self.enacted[1] >= r.threshold => 1,
            "cleared" | "packGone" if evil == 0 => 0,
            "parity" if self.parity => 1,
            "goodGone" if good == 0 => 1,
            "strikes" if self.strikes >= r.threshold => 1,
            "marshalDown" if self.role("marshal").is_none() => 1,
            "outlawsGone" if self.role("marshal").is_some() && evil == 0 => 0,
            _ => return None,
        };
        Some(["good", "evil"][side])
    }
    pub(super) fn finish(&mut self, winner: &str, why: &str) {
        let prefix = if self.ending_vote {
            "Final vote · "
        } else if self.fallback {
            "Extra round · "
        } else {
            ""
        };
        self.data.reason = format!("{prefix}{why}");
        self.data.winner = Some(winner.into());
        self.public(format!("Result · {winner}. {}", self.reason));
        self.data.timer.clear();
    }
    // Check immediately after a resolved event, at round close, or at the
    // finale. Final claims are evaluated in the host's priority order.
    pub(super) fn check(&mut self, timing: &str) -> bool {
        for rule in &self.cfg.victory {
            if timing != "end" && rule.timing != timing {
                continue;
            }
            if let Some(winner) = self.result(rule, timing == "end") {
                if rule.kind == "points" && timing != "end" {
                    self.data.forced_end = true;
                    return false;
                }
                let reason = match rule.kind.as_str() {
                    "points" => "Mission score",
                    "leaders" => "Leader elimination",
                    "usurper" => "The Usurper was elected after enough Quiet orders",
                    "open" => "Open orders",
                    "quiet" => "Quiet orders",
                    "cleared" | "packGone" => "All Evil players were eliminated",
                    "parity" => "Pack parity after the day vote",
                    "goodGone" => "All Good players were eliminated",
                    "strikes" => "Unblocked night strikes",
                    "marshalDown" => "The Marshal was eliminated",
                    "outlawsGone" => "The Marshal survived all outlaws",
                    _ => unreachable!(),
                };
                self.finish(winner, reason);
                return true;
            }
        }
        false
    }
    pub(super) fn advance(&mut self) {
        if self.check("now") {
            return;
        }
        self.data.cursor += 1;
        if self.forced_end {
            while self.cursor < self.cfg.phases.len()
                && !matches!(self.phase(), "trial" | "hearing" | "vote")
            {
                self.data.cursor += 1;
            }
        }
        if self.cursor < self.cfg.phases.len() {
            self.goto("enter");
            return;
        }
        self.tick_injuries("round");
        if self.check("round") {
            return;
        }
        if self.forced_end || self.round >= self.cfg.limit || self.live().len() < 2 {
            if !self.check("end") {
                self.goto("fallback")
            }
        } else {
            self.new_round()
        }
    }
    fn new_round(&mut self) {
        self.data.round += 1;
        self.data.cursor = 0;
        self.data.guards.clear();
        self.data.disclosed.clear();
        self.data.evidence = false;
        self.data.crew.clear();
        self.data.skipped = false;
        self.data.ticket = false;
        if self.cfg.cards.enabled && self.cfg.cards.hands && !self.cfg.has("turn") {
            for i in self.live() {
                self.draw(i, 1);
            }
        }

        self.goto("enter");
    }
    pub(super) fn fallback(&mut self) {
        match self.cfg.fallback.as_str() {
            "vote" if !self.live().is_empty() => {
                self.ending_vote = true;
                self.day_vote()
            }
            "sudden" if !self.fallback && !self.forced_end && self.live().len() > 1 => {
                self.data.fallback = true;
                self.public("One extra round to decide the game.");
                self.new_round()
            }
            "survivors" => {
                let winner = match self.number_alive("good").cmp(&self.number_alive("evil")) {
                    std::cmp::Ordering::Less => "evil",
                    std::cmp::Ordering::Greater => "good",
                    std::cmp::Ordering::Equal => "draw",
                };
                self.finish(winner, "Fallback by living faction members")
            }
            "good" => self.finish("good", "Host fallback"),
            "evil" => self.finish("evil", "Host fallback"),
            _ => self.finish("draw", "No qualifying victory"),
        }
    }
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
                    if self.missions == 3 {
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
