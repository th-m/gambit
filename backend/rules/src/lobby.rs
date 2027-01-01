//! Seat ownership and public names are independent. Member IDs grow with the
//! room revision and never depend on a mutable seat index or public disguise.
use super::*;
use std::collections::HashMap;

#[derive(Clone, Serialize, Deserialize)]
pub(super) struct Reservation {
    id: u64,
    name: String,
}

pub(super) fn key(label: &str) -> String {
    label
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

fn display_name(cmd: &Value) -> Result<String, String> {
    name(cmd["name"].as_str().ok_or("Choose a name.")?)
}

impl Player {
    fn lobby_row(&self, viewer: u64, host: bool) -> Value {
        let confirmed = !self.name.is_empty();
        let label = if confirmed {
            self.name.clone()
        } else if let Some(suggestion) = &self.suggestion {
            suggestion.clone()
        } else if self.disguise == 0 {
            format!("Waiting #{}", self.member)
        } else {
            format!("Player #{}", self.disguise)
        };
        let mut row = json!({"name":label, "member":self.member});
        if self.disguise != 0 {
            row["disguise"] = json!(self.disguise);
            row["confirmed"] = json!(confirmed);
            row["bot"] = json!(false);
            row["alive"] = json!(true);
        }
        if host || self.member == viewer {
            if let Some(request) = self.requested {
                row["requested"] = json!(request);
            }
            if let Some(suggestion) = &self.suggestion {
                row["suggestion"] = json!(suggestion);
            }
        }
        row
    }
}

impl Game {
    pub fn is_lobby(&self) -> bool {
        self.phase == Lobby
    }

    pub fn can_reclaim(&self, actor: &str) -> bool {
        !self.is_lobby()
            && !self.finished()
            && self
                .players
                .iter()
                .any(|p| p.covered.as_deref() == Some(actor))
    }

    pub(super) fn host_index(&self) -> usize {
        self.players
            .iter()
            .position(|p| p.member == self.host_member)
            .expect("an open lobby or match has a host seat")
    }

    fn members(&self) -> impl Iterator<Item = &Player> {
        self.players.iter().chain(&self.waiters)
    }

    fn member_mut(&mut self, id: u64) -> Result<&mut Player, String> {
        self.players
            .iter_mut()
            .chain(&mut self.waiters)
            .find(|p| p.member == id)
            .ok_or("That player left the lobby.".into())
    }

    pub(super) fn lobby_view(&self, actor: &str) -> Result<Value, String> {
        let me = self
            .members()
            .find(|p| p.actor.as_deref() == Some(actor))
            .ok_or("You are not in this lobby.")?;
        let seat = self.seat(actor).ok();
        let host = me.member == self.host_member;
        // Never give a waiter another player's view, even in a full lobby.
        let players: Vec<_> = self
            .players
            .iter()
            .filter(|_| seat.is_some())
            .map(|p| p.lobby_row(me.member, host))
            .collect();
        let waiters: Vec<_> = self
            .waiters
            .iter()
            .filter(|p| host || me.member == p.member)
            .map(|p| p.lobby_row(me.member, host))
            .collect();
        let actions = seat
            .map(|i| self.actions(i))
            .unwrap_or_else(|| vec!["leave"]);
        let mut view = json!({
            "code":self.code, "revision":self.revision, "phase":self.phase,
            "host":self.host_index(), "me":seat.map_or(-1, |i| i as i32), "meMember":me.member,
            "humanOnly":self.humans_required(), "classicBots":!self.human_only,
            "variant":self.variant.as_ref().map(|v| if host { v.config.clone() } else { v.summary() }),
            "tableVersion":if self.has_table(){2}else{1},"size":self.size, "maxSeats":seats::open_formats().into_iter().collect::<HashMap<_, _>>(),
            "mode":self.mode, "theme":self.theme, "timers":self.timers,
            "players":players, "waiters":waiters, "reservations":self.reservations,
            "actions":actions, "canStart":self.ready(),
            "leader":0, "round":0, "good":0, "evil":0, "rejections":0,
            "missionSize":0, "team":[], "log":[]
        });
        if let Some(i) = seat {
            self.project_returns(i, &mut view);
        }
        Ok(view)
    }

    /// Overlay only on already-authorized lobby rows, never in saved game state.
    pub fn decorate_lobby(&self, view: &mut Value, labels: &HashMap<String, String>) {
        if !self.is_lobby() || view["phase"] != "lobby" || view["code"] != self.code {
            return;
        }
        for field in ["players", "waiters"] {
            if let Some(rows) = view[field].as_array_mut() {
                for row in rows {
                    let label = self
                        .members()
                        .find(|p| {
                            row["member"] == p.member && p.name.is_empty() && p.suggestion.is_none()
                        })
                        .and_then(|p| p.actor.as_ref())
                        .and_then(|actor| labels.get(actor));
                    if let Some(label) = label {
                        row["name"] = json!(label);
                    }
                }
            }
        }
    }

    fn occupied(&self) -> usize {
        self.players.len() + self.reservations.len()
    }

    pub(super) fn name_available(&self, label: &str, except: Option<u64>) -> bool {
        let candidate = key(label);
        !self.reservations.iter().any(|r| key(&r.name) == candidate)
            && !self.players.iter().any(|p| {
                Some(p.member) != except
                    && (key(&p.name) == candidate
                        || (p.name.is_empty()
                            && p.suggestion.as_ref().is_some_and(|n| key(n) == candidate)))
            })
    }

    pub(super) fn ready(&self) -> bool {
        self.is_lobby()
            && (!self.humans_required() || self.players.len() == self.size)
            && self.waiters.is_empty()
            && self.reservations.is_empty()
            && self.players.iter().all(|p| {
                p.requested.is_none()
                    && !p.name.is_empty()
                    && self.name_available(&p.name, Some(p.member))
            })
    }

    fn join(&mut self, actor: &str, cmd: &Value, eligibility: Option<bool>) -> Result<(), String> {
        if self.members().any(|p| p.actor.as_deref() == Some(actor)) {
            return Err("Already in this lobby.".into());
        }
        let waiting = self.occupied() >= self.size;
        if waiting && (self.reservations.is_empty() || self.waiters.len() >= seats::MAX_SEATS) {
            return Err("No open lobby seat.".into());
        }
        let mut p = Player::seat(Some(actor.to_owned()), String::new(), 0);
        p.member = self.revision + 2;
        p.eligible_host = eligibility.unwrap_or(false);
        if eligibility.is_none() {
            // Original Rust fixtures supplied a confirmed name at join time.
            p.name = display_name(cmd)?;
            if !self.name_available(&p.name, None) {
                return Err("Name taken. Try adding a last initial.".into());
            }
        }
        if waiting {
            self.waiters.push(p);
        } else {
            p.disguise = free_disguise(&self.players).ok_or("No available disguise.")?;
            self.players.push(p);
        }
        Ok(())
    }

    // A waiter has no role or seat. If the host opens ordinary capacity, admit
    // waiting members in order. No pending request can claim a reserved seat this way.
    fn reconcile_waiters(&mut self) {
        while !self.waiters.is_empty() && self.occupied() < self.size {
            let mut waiter = self.waiters.remove(0);
            waiter.disguise = free_disguise(&self.players).expect("vacant seat");
            self.players.push(waiter);
        }
        if self.reservations.is_empty() {
            // No further claims possible. Release the remaining waiting memberships.
            self.waiters.clear();
        }
    }

    fn depart(&mut self, member: u64) {
        self.players.retain(|p| p.member != member);
        self.waiters.retain(|p| p.member != member);
        if member == self.host_member {
            let successor = self
                .players
                .iter()
                .filter(|p| p.eligible_host && p.requested.is_none() && p.actor.is_some())
                .map(|p| p.member)
                .min();
            if let Some(next) = successor {
                self.host_member = next;
            } else {
                self.players.clear();
                self.waiters.clear();
                self.reservations.clear();
                self.phase = Finished;
                return;
            }
        }
        self.reconcile_waiters();
    }

    fn consume(&mut self, at: usize) -> String {
        let r = self.reservations.remove(at);
        for p in self.players.iter_mut().chain(&mut self.waiters) {
            if p.requested == Some(r.id) {
                p.requested = None;
            }
        }
        r.name
    }

    fn configure(&mut self, cmd: &Value) -> Result<(), String> {
        let size = cmd.get("size").map(index).transpose()?.unwrap_or(self.size);
        let config = cmd
            .get("variant")
            .or_else(|| self.variant.as_ref().map(|v| &v.config))
            .filter(|c| !c.is_null())
            .cloned();
        let most = super::variant::open_seats(config.as_ref().unwrap_or(&Value::Null));
        if self.occupied() > most {
            return Err(format!(
                "This game seats up to {most}. {} people are here.",
                self.occupied()
            ));
        }
        if !(seats::MIN_SEATS..=most).contains(&size) || size < self.occupied() {
            return Err(format!(
                "Choose 5–{most} seats, including every player and reservation."
            ));
        }
        let mode = match cmd.get("mode") {
            None => self.mode,
            Some(v) if v.is_string() => {
                serde_json::from_value(v.clone()).map_err(|_| "Invalid Assassin mode.")?
            }
            _ => return Err("Invalid Assassin mode.".into()),
        };
        let theme = match cmd.get("theme") {
            None => self.theme,
            Some(v) if v.is_string() => {
                serde_json::from_value(v.clone()).map_err(|_| "Invalid theme.")?
            }
            _ => return Err("Invalid theme.".into()),
        };
        let timers = match cmd.get("timers") {
            None => self.timers,
            Some(v) => super::timing::Timers::parse(v)?,
        };
        self.variant = config
            .map(|c| super::variant::Variant::new(&c, size))
            .transpose()?;
        self.size = size;
        self.mode = mode;
        self.theme = if self.has_table() {
            match self
                .variant
                .as_ref()
                .and_then(|v| v.config["mode"].as_str())
            {
                Some("mission") => Theme::Orbit,
                Some("hunt") => Theme::Bay,
                None => Theme::Spy,
                _ => Theme::Court,
            }
        } else {
            theme
        };
        self.timers = timers;
        self.reconcile_waiters();
        Ok(())
    }

    pub(super) fn lobby_action(
        &mut self,
        actor: &str,
        kind: &str,
        cmd: &Value,
        eligibility: Option<bool>,
    ) -> Result<(), String> {
        if kind == "join" {
            return self.join(actor, cmd, eligibility);
        }
        let me = self
            .members()
            .find(|p| p.actor.as_deref() == Some(actor))
            .ok_or("You are not in this lobby.")?;
        let my_id = me.member;
        let host = my_id == self.host_member;
        let member_id = || cmd["member"].as_u64().ok_or("Choose a player.");
        let reservation = || {
            self.reservations
                .iter()
                .position(|r| cmd["reservation"] == r.id)
                .ok_or("Choose an available reservation.")
        };
        match kind {
            "leave" => self.depart(my_id),
            "confirm" => {
                if me.disguise == 0 || me.requested.is_some() {
                    return Err("Resolve your seat request before confirming.".into());
                }
                let label = display_name(cmd)?;
                if !self.name_available(&label, Some(my_id)) {
                    return Err(format!("{label} is taken. Try adding a last initial."));
                }
                let p = self.member_mut(my_id)?;
                p.name = label;
                p.suggestion = None;
            }
            "request" if !host && me.name.is_empty() => {
                let id = self.reservations[reservation()?].id;
                self.member_mut(my_id)?.requested = Some(id);
            }
            "withdraw" if me.requested.is_some() => self.member_mut(my_id)?.requested = None,
            "settings" if host => self.configure(cmd)?,
            "start" if host => self.start()?,
            "remove" if host => {
                let id = member_id()?;
                if id == my_id || !self.member_mut(id)?.name.is_empty() {
                    return Err("Only another unconfirmed player can be removed.".into());
                }
                self.depart(id);
            }
            "suggest" if host => {
                let id = member_id()?;
                let label = display_name(cmd)?;
                if !self.name_available(&label, Some(id)) {
                    return Err(
                        "Name taken or reserved. Assign the reservation or choose another name."
                            .into(),
                    );
                }
                let p = self.member_mut(id)?;
                if p.disguise == 0 {
                    return Err("Assign this player to a reserved seat.".into());
                }
                p.suggestion = Some(label);
            }
            "reserve" if host => {
                if self.occupied() >= self.size {
                    return Err("No open seat to reserve.".into());
                }
                let label = display_name(cmd)?;
                if !self.name_available(&label, None) {
                    return Err("Name taken. Try adding a last initial.".into());
                }
                self.reservations.push(Reservation {
                    id: self.revision + 2,
                    name: label,
                });
            }
            "release" if host => {
                self.consume(reservation()?);
                self.reconcile_waiters();
            }
            "approve" | "deny" | "assign" if host => {
                let at = reservation()?;
                let id = member_id()?;
                let reservation_id = self.reservations[at].id;
                let p = self.member_mut(id)?;
                if !p.name.is_empty() || (kind != "assign" && p.requested != Some(reservation_id)) {
                    return Err("That request is no longer pending.".into());
                }
                if kind == "deny" {
                    p.requested = None;
                } else {
                    let label = self.consume(at);
                    if let Some(i) = self.waiters.iter().position(|p| p.member == id) {
                        let mut p = self.waiters.remove(i);
                        p.disguise = free_disguise(&self.players).expect("reserved seat");
                        self.players.push(p);
                    }
                    let p = self.member_mut(id)?;
                    p.requested = None;
                    p.suggestion = Some(label);
                    self.reconcile_waiters();
                }
            }
            _ => return Err("Action unavailable for this seat or phase.".into()),
        }
        Ok(())
    }
}
