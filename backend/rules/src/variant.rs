//! Adapter between persisted rooms and the same versioned kernel used by the guide.
//! A wave contains one set of concurrent choices. Its revision floor and absolute
//! deadline survive retries, partial submissions, departures and reconnects.
use super::*;

#[derive(Clone, Serialize, Deserialize)]
pub(super) struct Variant {
    pub(super) config: Value,
    pub(super) state: Value,
    pub(super) since: u64,
}

/// How many people may join a room with this setup, or with none.
pub(super) fn open_seats(config: &Value) -> usize {
    match config["mode"].as_str() {
        Some(mode) => seats::open_seats(mode, config["rules"].as_u64().unwrap_or(0) as u8),
        None => seats::open_seats("agents", 1),
    }
}

impl Variant {
    pub(super) fn new(config: &Value, size: usize) -> Result<Self, String> {
        if config["version"] != 1 {
            return Err("This room requires rules version 1.".into());
        }
        gambit_variants::validate(config, size)?;
        Ok(Self {
            config: config.clone(),
            state: Value::Null,
            since: 0,
        })
    }

    pub(super) fn summary(&self) -> Value {
        let mut v = json!({"version": self.config["version"], "mode": self.config["mode"],
            "title": self.config["title"], "limit": self.config["limit"]});
        for key in ["rules", "edition"] {
            if let Some(value) = self.config.get(key) {
                v[key] = value.clone();
            }
        }
        v
    }
}

impl Game {
    /// Preview an unsaved roster against the actual rules. Only a lobby host
    /// may request this, and the result never contains a name or a dealt role.
    pub fn inspect_catalog(&self, actor: &str, cmd: &Value) -> Result<Value, String> {
        if !self.is_lobby() || self.seat(actor).ok() != Some(self.host_index()) {
            return Err("Only the lobby host can preview the character rules.".into());
        }
        let config = &cmd["variant"];
        let most = open_seats(config);
        let n = cmd["size"]
            .as_u64()
            .map(|n| n as usize)
            .filter(|n| (seats::MIN_SEATS..=most).contains(n))
            .ok_or_else(|| format!("Choose 5–{most} seats."))?;
        if config["catalog"] != 1 || config["version"] != 1 || config.to_string().len() > 32_768 {
            return Err("Select an adaptive setup of 32 KiB or less.".into());
        }
        let roles = gambit_variants::defaults(config, n)?;
        let characters = gambit_variants::catalog(config, n)?;
        let conflict = gambit_variants::validate(config, n).err();
        Ok(json!({"defaults":roles,"characters":characters,"conflict":conflict}))
    }

    pub(super) fn accepts_response(&self, actor: &str, cmd: &Value, expected: u64) -> bool {
        self.phase == Mission
            && self.variant.as_ref().is_some_and(|v| {
                (v.since..=self.revision).contains(&expected)
                    && cmd["wave"].is_u64()
                    && cmd["wave"] == v.state["wave"]
                    && self
                        .seat(actor)
                        .is_ok_and(|i| self.players[i].deadline.is_some())
            })
    }

    pub(super) fn start_variant(&mut self) -> Result<(), String> {
        let names = self.players.iter().map(|p| p.name.clone()).collect();
        let original = self.random;
        let seed = self.draw(u32::MAX as usize) as u32;
        let config = &self.variant.as_ref().unwrap().config;
        let state = match gambit_variants::start(config, names, seed) {
            Ok(value) => value,
            Err(error) => {
                self.random = original;
                return Err(error);
            }
        };
        for p in &mut self.players {
            p.suggestion = None;
        }
        // The membership store understands 'mission' as an active, reclaimable
        // room. The kernel owns the actual phase, round, choices and victory.
        self.phase = Mission;
        self.install_wave(state);
        Ok(())
    }

    pub(super) fn install_wave(&mut self, state: Value) {
        let v = self.variant.as_mut().unwrap();
        v.state = state;
        v.since = self.revision + 1;
        for p in &mut self.players {
            p.deadline = None;
        }
        if let Some(winner) = v.state["winner"].as_str() {
            let projection = gambit_variants::view(&v.state, 0);
            self.phase = Finished;
            self.outcome = Some((
                winner.to_owned(),
                projection["reason"].as_str().unwrap_or_default().to_owned(),
            ));
        }
    }

    pub(super) fn respond(&mut self, i: usize, cmd: &Value) -> Result<(), String> {
        if cmd["type"] != "respond" {
            return Err("Only a current rules decision may be submitted.".into());
        }
        let v = self.variant.as_mut().unwrap();
        let mut state = v.state.clone();
        let choice = cmd["choice"]
            .as_u64()
            .and_then(|c| usize::try_from(c).ok())
            .ok_or("Select an option.")?;
        gambit_variants::act(&mut state, i, choice)?;
        if state["wave"] != v.state["wave"] || state["winner"].is_string() {
            self.install_wave(state);
        } else {
            v.state = state;
            self.players[i].deadline = None;
        }
        Ok(())
    }

    pub(super) fn timeout_wave(&mut self, now_ms: u64) -> Result<(), String> {
        if self.deadline_ms().is_none_or(|at| now_ms < at) {
            return Ok(());
        }
        let v = self.variant.as_ref().unwrap();
        let mut state = v.state.clone();
        gambit_variants::advance_timeout(&mut state)?;
        if state["wave"] == v.state["wave"] && !state["winner"].is_string() {
            return Err("Rules did not close the expired decision.".into());
        }
        for p in &mut self.players {
            if p.deadline.is_some() {
                p.timeout_count += 1;
            }
        }
        self.install_wave(state);
        self.refresh_deadlines(now_ms);
        self.commit_revision();
        Ok(())
    }
}

#[cfg(test)]
mod tests;
