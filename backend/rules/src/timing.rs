//! Deterministic clock input. The transport passes server time, never a client's
//! timestamp. An outstanding choice retains its absolute deadline across wakeups.
use super::*;

#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Timers {
    vote: u64,
    team: u64,
    action: u64,
    /// A Werewolf day, talk and vote together. Rooms saved without it get the default.
    #[serde(default = "day")]
    day: u64,
}
fn day() -> u64 {
    180
}

impl Default for Timers {
    fn default() -> Self {
        Self {
            vote: 30,
            team: 60,
            action: 30,
            day: day(),
        }
    }
}

impl Timers {
    pub(super) fn parse(value: &Value) -> Result<Self, String> {
        let invalid = "Choose whole seconds from 5 to 300 for each timer.";
        if !value.is_object() {
            return Err(invalid.into());
        }
        let timers: Self = serde_json::from_value(value.clone()).map_err(|_| invalid)?;
        if [timers.vote, timers.team, timers.action, timers.day]
            .iter()
            .any(|n| !(5..=300).contains(n))
        {
            return Err(invalid.into());
        }
        Ok(timers)
    }
}

impl Game {
    pub fn deadline_ms(&self) -> Option<u64> {
        if self.has_table() {
            return self.table_wake();
        }
        self.players.iter().filter_map(|p| p.deadline).min()
    }

    pub(super) fn refresh_deadlines(&mut self, now_ms: u64) -> bool {
        if self.has_table() {
            return false;
        }
        if let Some(v) = &self.variant {
            // Only the transaction opening a wave assigns its deadline.
            if self.phase != Mission || v.since != self.revision + 1 {
                return false;
            }
            let seconds = match v.state["timer"].as_str() {
                Some("vote") => self.timers.vote,
                Some("team") => self.timers.team,
                Some("day") => self.timers.day,
                _ => self.timers.action,
            };
            let due = now_ms.saturating_add(1000 * seconds);
            for (i, p) in self.players.iter_mut().enumerate() {
                let projection = gambit_variants::view(&v.state, i);
                p.deadline = projection["options"]
                    .as_array()
                    .is_some_and(|o| !o.is_empty())
                    .then_some(due);
            }
            return true;
        }
        let mut changed = false;
        for i in 0..self.players.len() {
            let p = &self.players[i];
            // A leave and immediate reclaim before the worker wakes must not
            // buy extra time. Retain this decision's timer until a bot acts.
            let seconds = if self.is_lobby()
                || (!self.human_only
                    && p.actor.is_none()
                    && (p.covered.is_none() || p.deadline.is_none()))
            {
                None
            } else {
                self.actions(i).first().map(|a| match *a {
                    "vote" => self.timers.vote,
                    "team" => self.timers.team,
                    _ => self.timers.action,
                })
            };
            let deadline = seconds.map(|s| {
                p.deadline
                    .unwrap_or_else(|| now_ms.saturating_add(1000 * s))
            });
            if p.deadline != deadline {
                self.players[i].deadline = deadline;
                changed = true;
            }
        }
        changed
    }

    // Hosted defaults never inspect secret information or choose a target.
    fn classic_default(&mut self, i: usize) -> Result<(), String> {
        match self.phase {
            Leader | Mission => {
                self.play(i, &json!({"type":"vote", "vote":self.phase == Mission}))?
            }
            Team => {
                self.log
                    .push("The captain missed the team deadline.".into());
                self.phase = Leader;
                self.resolve_leader();
            }
            Final => self.finish("good", "The final guess expired"),
            _ => return Err("No pending decision.".into()),
        }
        Ok(())
    }

    /// Process any due choices, permanent bots and automatic transitions. A
    /// single call commits at most one revision. Replays at the same timestamp
    /// cannot cast another ballot or refresh a running timer.
    pub fn advance_at(&mut self, now_ms: u64) -> Result<(), String> {
        if matches!(self.phase, Lobby | Finished) {
            return Ok(());
        }
        if self.has_table() {
            return self.table_tick(now_ms);
        }
        if self.variant.is_some() {
            return self.timeout_wave(now_ms);
        }
        let mut changed = self.resolve_strike();
        // Older checkpoints may not have deadlines. Give each open decision
        // its full time starting at the first server event after upgrade.
        changed |= self.refresh_deadlines(now_ms);
        // Even 20 players, 5 rounds, 3 proposals each and all abilities fit below 512 steps.
        for _ in 0..1024 {
            if self.finished() {
                break;
            }
            if let Some(i) = self.players.iter().enumerate().position(|(i, p)| {
                if !self.human_only && p.actor.is_none() {
                    !self.actions(i).is_empty()
                } else {
                    p.deadline.is_some_and(|d| d <= now_ms)
                }
            }) {
                let timeout = self.human_only || self.players[i].actor.is_some();
                // A private optional prompt expires silently. A required move
                // uses only this seat's filtered view, never the entire deck.
                let skip = timeout && self.optional(i);
                if skip {
                    self.play(i, &json!({"type":"skip"}))?;
                } else if self.human_only {
                    self.classic_default(i)?;
                } else {
                    self.play(i, &bot::decide(&self.view_at(i)))?;
                }
                let p = &mut self.players[i];
                p.deadline = None;
                p.vote_since = None;
                if timeout && !skip {
                    p.timeout_count += 1;
                }
            } else if (0..self.players.len()).any(|i| !self.actions(i).is_empty()) {
                break;
            } else {
                match self.phase {
                    Leader => self.resolve_leader(),
                    Team => self.phase = Mission,
                    Mission => self.resolve_mission(),
                    _ => return Err("No eligible player for this phase.".into()),
                }
            }
            self.refresh_deadlines(now_ms);
            changed = true;
        }
        if changed {
            self.commit_revision();
        }
        Ok(())
    }
}
