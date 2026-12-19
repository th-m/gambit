//! Deterministic clock input. The transport passes server time, never a client's
//! timestamp. An outstanding choice retains its absolute deadline across wakeups.
use super::*;

#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Timers {
    vote: u64,
    team: u64,
    action: u64,
}

impl Default for Timers {
    fn default() -> Self {
        Self {
            vote: 30,
            team: 60,
            action: 30,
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
        if [timers.vote, timers.team, timers.action]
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
        self.players.iter().filter_map(|p| p.deadline).min()
    }

    pub(super) fn refresh_deadlines(&mut self, now_ms: u64) -> bool {
        let mut changed = false;
        for i in 0..self.players.len() {
            let p = &self.players[i];
            // A leave and immediate reclaim before the worker wakes must not
            // buy extra time. Retain this decision's timer until a bot acts.
            let seconds = if self.is_lobby()
                || (p.actor.is_none() && (p.covered.is_none() || p.deadline.is_none()))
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

    /// Process any due choices, permanent bots and automatic transitions. A
    /// single call commits at most one revision. Replays at the same timestamp
    /// cannot cast another ballot or refresh a running timer.
    pub fn advance_at(&mut self, now_ms: u64) -> Result<(), String> {
        if matches!(self.phase, Lobby | Finished) {
            return Ok(());
        }
        let mut changed = self.resolve_strike();
        // Older checkpoints may not have deadlines. Give each open decision
        // its full time starting at the first server event after upgrade.
        changed |= self.refresh_deadlines(now_ms);
        // Even 10 players, 5 rounds, 3 proposals each and all abilities fit below 256 steps.
        for _ in 0..512 {
            if self.finished() {
                break;
            }
            if let Some(i) = self.players.iter().enumerate().position(|(i, p)| {
                if p.actor.is_none() {
                    !self.actions(i).is_empty()
                } else {
                    p.deadline.is_some_and(|d| d <= now_ms)
                }
            }) {
                let timeout = self.players[i].actor.is_some();
                // A private optional prompt expires silently. A required move
                // uses only this seat's filtered view, never the entire deck.
                let skip = timeout && self.optional(i);
                let decision = if skip {
                    json!({"type":"skip"})
                } else {
                    bot::decide(&self.view_at(i))
                };
                self.play(i, &decision)?;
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
