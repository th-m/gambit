//! Transport-independent, replayable match state. Persist Game privately.
//! Only a view for the authenticated seat may cross the player boundary.
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

/// Encode 30 random bits without easily confused 0/O and 1/I characters.
/// Callers must draw fresh entropy on every reservation attempt.
pub fn room_code(entropy: u32) -> String {
    const ALPHABET: &[u8; 32] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    (0..6)
        .map(|i| char::from(ALPHABET[((entropy >> (5 * i)) & 31) as usize]))
        .collect()
}

mod bot;
#[cfg(test)]
mod tests;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
enum Role {
    Seer,
    Oracle,
    Guardian,
    Tracker,
    Villager,
    Soldier,
    Assassin,
    Fixer,
    Phantom,
    Saboteur,
    Minion,
}
use Role::*;

impl Role {
    fn evil(self) -> bool {
        matches!(self, Assassin | Fixer | Phantom | Saboteur | Minion)
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Phase {
    Lobby,
    Leader,
    Team,
    Mission,
    Final,
    Finished,
}
use Phase::*;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Mode {
    Single,
    Double,
    Final,
}

#[derive(Clone, Copy, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Theme {
    #[default]
    Court,
    Orbit,
    Bay,
    Spy,
}

#[derive(Clone, Serialize, Deserialize)]
struct Player {
    actor: Option<String>,
    name: String,
    #[serde(default)]
    disguise: u8,
    alive: bool,
    role: Option<Role>,
    used: bool,
    declined: bool,
    vote: Option<bool>,
    // First revision at which this seat could cast its still-pending ballot.
    // Older checkpoints have no such proof and require the current revision.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    vote_since: Option<u64>,
    beep: Option<String>,
}

impl Player {
    fn seat(actor: Option<String>, name: String, disguise: u8) -> Self {
        Self {
            actor,
            name,
            disguise,
            alive: true,
            role: None,
            used: false,
            declined: false,
            vote: None,
            vote_since: None,
            beep: None,
        }
    }
    fn evil(&self) -> bool {
        self.role.is_some_and(Role::evil)
    }
}

// Public identities must survive a lobby removal, which shifts seat indexes.
// Never consume the private role shuffle's randomness to assign them.
fn free_disguise(players: &[Player]) -> Option<u8> {
    (1..=10).find(|id| players.iter().all(|p| p.disguise != *id))
}

fn restore_players<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Vec<Player>, D::Error> {
    use serde::de::Error;
    let mut players = Vec::<Player>::deserialize(d)?;
    for i in 0..players.len() {
        let id = players[i].disguise;
        if id == 0 {
            // Fill pre-theme checkpoints before the first lobby mutation.
            players[i].disguise =
                free_disguise(&players).ok_or_else(|| D::Error::custom("No available disguise"))?;
        } else if id > 10 || players[..i].iter().any(|p| p.disguise == id) {
            return Err(D::Error::custom("Invalid or duplicate disguise"));
        }
    }
    Ok(players)
}

#[derive(Default, Clone, Serialize, Deserialize)]
struct Effects {
    protected: Option<usize>,
    attempt: Option<usize>,
    rigged: bool,
    sabotage: bool,
    pair: Option<[usize; 2]>,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Game {
    pub revision: u64,
    code: String,
    phase: Phase,
    size: usize,
    mode: Mode,
    #[serde(default)]
    theme: Theme,
    #[serde(deserialize_with = "restore_players")]
    players: Vec<Player>,
    leader: usize,
    round: usize,
    rejections: usize,
    good: usize,
    evil: usize,
    team: Vec<usize>,
    effects: Effects,
    outcome: Option<(String, String)>,
    log: Vec<String>,
    // Bytes preserve all 64 bits through JSON consumers that use doubles.
    random: [u8; 8],
    receipts: Vec<(String, String, Value)>,
}

fn name(s: &str) -> Result<String, String> {
    let s = s.trim();
    if !(1..=32).contains(&s.chars().count()) || s.chars().any(char::is_control) {
        return Err("Choose a display name of 1–32 characters.".into());
    }
    Ok(s.into())
}

fn index(value: &Value) -> Result<usize, String> {
    value
        .as_u64()
        .and_then(|i| usize::try_from(i).ok())
        .ok_or("Expected a seat number.".into())
}

impl Game {
    pub fn create(code: &str, actor: &str, display_name: &str, seed: u64) -> Result<Self, String> {
        if actor.trim().is_empty()
            || code.is_empty()
            || !code
                .bytes()
                .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit())
        {
            return Err("Invalid game code or actor.".into());
        }
        Ok(Self {
            revision: 0,
            code: code.into(),
            phase: Lobby,
            size: 5,
            mode: Mode::Single,
            theme: Theme::default(),
            players: vec![Player::seat(Some(actor.into()), name(display_name)?, 1)],
            leader: 0,
            round: 0,
            rejections: 0,
            good: 0,
            evil: 0,
            team: vec![],
            effects: Effects::default(),
            outcome: None,
            log: vec![],
            random: seed.to_le_bytes(),
            receipts: vec![],
        })
    }

    /// A vote may arrive after other players act, but only while this seat
    /// has continuously been offered the same vote. Other actions stay strict.
    pub fn accepts_revision(&self, actor: &str, cmd: &Value) -> bool {
        let Some(expected) = cmd["revision"].as_u64() else {
            return false;
        };
        expected == self.revision
            || (cmd["type"] == "vote"
                && expected < self.revision
                && self
                    .seat(actor)
                    .ok()
                    .and_then(|i| self.players[i].vote_since)
                    .is_some_and(|since| since <= expected))
    }

    fn commit_revision(&mut self) {
        self.revision += 1;
        // A player must finish voting before a proposal can resolve. Clearing
        // the marker on their vote also separates consecutive leader ballots.
        for i in 0..self.players.len() {
            if self.players[i].actor.is_some() && self.actions(i).contains(&"vote") {
                self.players[i].vote_since.get_or_insert(self.revision);
            } else {
                self.players[i].vote_since = None;
            }
        }
    }

    pub fn finished(&self) -> bool {
        self.phase == Finished
    }

    pub fn actors(&self) -> Vec<String> {
        self.players
            .iter()
            .filter_map(|p| p.actor.clone())
            .collect()
    }

    fn seat(&self, actor: &str) -> Result<usize, String> {
        self.players
            .iter()
            .position(|p| p.actor.as_deref() == Some(actor))
            .ok_or("You are not in this game.".into())
    }

    fn mission_size(&self) -> usize {
        const SIZES: [[usize; 5]; 6] = [
            [2, 3, 2, 3, 3],
            [2, 3, 4, 3, 4],
            [2, 3, 3, 4, 4],
            [3, 4, 4, 5, 5],
            [3, 4, 4, 5, 5],
            [3, 4, 4, 5, 5],
        ];
        if self.round == 0 {
            0
        } else {
            SIZES[self.size - 5][self.round - 1]
        }
    }

    // SplitMix64, with private server-provided entropy. Never consult the clock on replay.
    fn draw(&mut self, count: usize) -> usize {
        let mut x = u64::from_le_bytes(self.random).wrapping_add(0x9e3779b97f4a7c15);
        self.random = x.to_le_bytes();
        x = (x ^ (x >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
        x = (x ^ (x >> 27)).wrapping_mul(0x94d049bb133111eb);
        ((x ^ (x >> 31)) % count as u64) as usize
    }

    fn shuffle(&mut self, roles: &mut [Role]) {
        for i in (1..roles.len()).rev() {
            roles.swap(i, self.draw(i + 1));
        }
    }

    fn start(&mut self) -> Result<(), String> {
        const NAMES: [&str; 10] = [
            "Ash", "Briar", "Cove", "Dusk", "Echo", "Flint", "Gale", "Haze", "Indigo", "Juniper",
        ];
        while self.players.len() < self.size {
            let disguise = free_disguise(&self.players).ok_or("No available disguise.")?;
            self.players.push(Player::seat(
                None,
                NAMES[self.players.len()].to_string(),
                disguise,
            ));
        }
        let evil = [2, 2, 3, 3, 3, 4][self.size - 5];
        let good = self.size - evil;
        let mut good_pool = [Oracle, Guardian, Tracker, Villager];
        let mut evil_pool = [Fixer, Phantom, Saboteur, Minion];
        self.shuffle(&mut good_pool);
        self.shuffle(&mut evil_pool);
        let mut roles = vec![Seer, Assassin];
        roles.extend_from_slice(&good_pool[..(good - 1).min(good_pool.len())]);
        if good == 6 {
            roles.push(Soldier);
        }
        roles.extend_from_slice(&evil_pool[..evil - 1]);
        self.shuffle(&mut roles);
        for (seat, role) in self.players.iter_mut().zip(roles) {
            seat.role = Some(role);
        }
        self.leader = self.draw(self.size);
        self.phase = Leader;
        self.round = 1;
        self.log.push(format!(
            "Round 1 starts with {} holding the crown.",
            self.players[self.leader].name
        ));
        Ok(())
    }

    fn has_final_guess(&self, i: usize) -> bool {
        let p = &self.players[i];
        p.alive && p.role == Some(Assassin) && (!p.used || self.mode == Mode::Double)
    }

    fn optional(&self, i: usize) -> bool {
        let p = &self.players[i];
        p.alive
            && !p.used
            && !p.declined
            && match (self.phase, p.role) {
                (Team, Some(Tracker)) => true,
                (Mission, Some(Guardian | Fixer)) => true,
                (Mission, Some(Saboteur)) => self.team.contains(&i),
                (Mission, Some(Assassin)) => self.mode != Mode::Final && self.team.contains(&i),
                _ => false,
            }
    }

    fn actions(&self, i: usize) -> Vec<&'static str> {
        let p = &self.players[i];
        if !p.alive {
            return vec![];
        }
        if self.optional(i) {
            return vec!["ability", "skip"];
        }
        match self.phase {
            Lobby if i == 0 => vec!["settings", "start"],
            Lobby => vec!["leave"],
            Leader if p.vote.is_none() => vec!["vote"],
            Team if self.leader == i && self.team.is_empty() => vec!["team"],
            Mission if self.team.contains(&i) && p.vote.is_none() => {
                if p.evil() {
                    vec!["vote", "fail"]
                } else {
                    vec!["vote"]
                }
            }
            Final if self.has_final_guess(i) => vec!["guess"],
            _ => vec![],
        }
    }

    pub fn view(&self, actor: &str) -> Result<Value, String> {
        Ok(self.view_at(self.seat(actor)?))
    }

    fn view_at(&self, i: usize) -> Value {
        let me = &self.players[i];
        let players: Vec<_> = self
            .players
            .iter()
            .enumerate()
            .map(|(j, p)| {
                let mut value = json!({"name":p.name,"bot":p.actor.is_none(),"alive":p.alive,
                    "disguise":p.disguise});
                if let Some(role) = p.role {
                    if i == j || self.finished() {
                        value["role"] = json!(role);
                        value["team"] = json!(if role.evil() { "evil" } else { "good" });
                    } else if (me.evil() || (me.role == Some(Seer) && role != Saboteur))
                        && role.evil()
                    {
                        value["hint"] = json!("Evil");
                    } else if me.role == Some(Oracle) && matches!(role, Seer | Phantom) {
                        value["hint"] = json!("Possible Seer");
                    }
                }
                value
            })
            .collect();
        let mut view = json!({"code": self.code, "revision":self.revision,"phase":self.phase,
            "host":0,"me":i,"size":self.size,"mode":self.mode,"theme":self.theme,"players":players,
            "leader":self.leader,"round":self.round,"good":self.good,"evil":self.evil,
            "rejections":self.rejections,"missionSize":self.mission_size(),"team":self.team,
            "actions":self.actions(i),"log":self.log});
        if let Some(id) = &me.beep {
            view["beep"] = json!(id);
        }
        if let Some((winner, reason)) = &self.outcome {
            view["winner"] = json!(winner);
            view["reason"] = json!(reason);
        }
        view
    }

    /// Commit one authenticated event. A durable caller persists before advance().
    pub fn submit(&mut self, actor: &str, cmd: &Value) -> Result<(), String> {
        if actor.trim().is_empty() || cmd["code"] != self.code {
            return Err("Wrong game or actor.".into());
        }
        let id = cmd["id"]
            .as_str()
            .filter(|s| !s.trim().is_empty() && s.len() <= 128)
            .ok_or("A stable command ID is required.")?;
        if let Some((_, _, prior)) = self.receipts.iter().find(|(a, k, _)| a == actor && k == id) {
            return if prior == cmd {
                Ok(())
            } else {
                Err("Command ID already used.".into())
            };
        }
        if cmd.to_string().len() > 1024 {
            return Err("Command too large.".into());
        }
        if cmd["type"] == "join" {
            if self.phase != Lobby || self.players.len() >= self.size {
                return Err("No open lobby seat.".into());
            }
            if self.seat(actor).is_ok() {
                return Err("Already seated.".into());
            }
            let display_name = name(cmd["name"].as_str().ok_or("A name is required.")?)?;
            let disguise = free_disguise(&self.players).ok_or("No available disguise.")?;
            self.players
                .push(Player::seat(Some(actor.into()), display_name, disguise));
        } else {
            let i = self.seat(actor)?;
            if !self.accepts_revision(actor, cmd) {
                return Err("Stale revision. Refresh the game.".into());
            }
            self.play(i, cmd)?;
        }
        self.commit_revision();
        self.receipts.push((actor.into(), id.into(), cmd.clone()));
        Ok(())
    }

    pub fn command(&mut self, actor: &str, cmd: &Value) -> Result<(), String> {
        self.submit(actor, cmd)?;
        self.advance()
    }

    fn target(&self, i: usize, cmd: &Value) -> Result<usize, String> {
        let target = index(&cmd["target"])?;
        if !self.players.get(target).is_some_and(|p| p.alive)
            || (target == i && self.players[i].role != Some(Guardian))
        {
            return Err("Choose a valid living target.".into());
        }
        Ok(target)
    }

    fn play(&mut self, i: usize, cmd: &Value) -> Result<(), String> {
        let action = cmd["type"].as_str().ok_or("Invalid command.")?;
        let legal = self.actions(i);
        if !legal.contains(&action) {
            return Err("Action unavailable for this seat or phase.".into());
        }
        match action {
            "settings" => {
                let size = if cmd.get("size").is_some() {
                    index(&cmd["size"])?
                } else {
                    self.size
                };
                if !(5..=10).contains(&size) || size < self.players.len() {
                    return Err("Choose 5–10 seats, including all players in the lobby.".into());
                }
                let mode = match cmd.get("mode") {
                    None => self.mode,
                    Some(value) => serde_json::from_value(value.clone())
                        .map_err(|_| "Invalid Assassin mode.")?,
                };
                let theme = match cmd.get("theme") {
                    None => self.theme,
                    Some(value) if value.is_string() => {
                        serde_json::from_value(value.clone()).map_err(|_| "Invalid theme.")?
                    }
                    Some(_) => return Err("Invalid theme.".into()),
                };
                self.size = size;
                self.mode = mode;
                self.theme = theme;
            }
            "leave" => {
                self.players.remove(i);
            }
            "start" => self.start()?,
            "vote" => {
                let vote = cmd["vote"].as_bool().ok_or("Vote must be true or false.")?;
                if self.phase == Mission && !vote && !legal.contains(&"fail") {
                    return Err("Good players must pass.".into());
                }
                self.players[i].vote = Some(vote);
            }
            "team" => {
                let seats = cmd["seats"].as_array().ok_or("Select a team.")?;
                if seats.len() != self.mission_size() {
                    return Err("Wrong mission size.".into());
                }
                let mut team = Vec::new();
                for seat in seats {
                    let j = index(seat)?;
                    if team.contains(&j) || !self.players.get(j).is_some_and(|p| p.alive) {
                        return Err("Select distinct living players.".into());
                    }
                    team.push(j);
                }
                self.team = team;
            }
            "skip" => self.players[i].declined = true,
            "ability" => {
                match self.players[i].role {
                    Some(Tracker) => {
                        let target = self.target(i, cmd)?;
                        let candidates: Vec<_> = self
                            .players
                            .iter()
                            .enumerate()
                            .filter_map(|(j, p)| {
                                (p.alive && j != i && p.evil() != self.players[target].evil())
                                    .then_some(j)
                            })
                            .collect();
                        if candidates.is_empty() {
                            return Err("No valid pair.".into());
                        }
                        let partner = candidates[self.draw(candidates.len())];
                        self.effects.pair = Some([target, partner]);
                    }
                    Some(Guardian) => self.effects.protected = Some(self.target(i, cmd)?),
                    Some(Assassin) => self.effects.attempt = Some(self.target(i, cmd)?),
                    Some(Fixer | Saboteur) => {
                        if cmd.get("target").is_some() {
                            return Err("This ability has no target.".into());
                        }
                        if self.players[i].role == Some(Fixer) {
                            self.effects.rigged = true;
                        } else {
                            self.effects.sabotage = true;
                        }
                    }
                    _ => return Err("No special ability.".into()),
                }
                self.players[i].used = true;
            }
            "guess" => {
                let target = self.target(i, cmd)?;
                self.players[target].alive = false;
                if self.players[target].role == Some(Seer) {
                    self.finish("evil", "Seer assassinated");
                } else {
                    self.finish("good", "The Assassin missed the Seer");
                }
            }
            _ => return Err("Invalid command.".into()),
        }
        // Resolve in the accepted command itself, before a concurrent ballot can arrive.
        self.resolve_strike();
        Ok(())
    }

    /// Resolve eligible bots and automatic transitions until the next human input.
    /// The bot policy receives only its own projected view, never the deck or ballots.
    pub fn advance(&mut self) -> Result<(), String> {
        // Also handle a checkpoint saved while the previous rules deferred a strike.
        let mut changed = self.resolve_strike();
        // Even 10 players, 5 rounds, 3 proposals each and all abilities fit below 256 steps.
        for _ in 0..512 {
            if matches!(self.phase, Lobby | Finished) {
                break;
            }
            if let Some(i) = (0..self.players.len())
                .find(|&i| self.players[i].actor.is_none() && !self.actions(i).is_empty())
            {
                let decision = bot::decide(&self.view_at(i));
                self.play(i, &decision)?;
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
            changed = true;
        }
        if changed {
            self.commit_revision();
        }
        Ok(())
    }

    fn rotate(&mut self) {
        for _ in 0..self.size {
            self.leader = (self.leader + 1) % self.size;
            if self.players[self.leader].alive {
                break;
            }
        }
    }

    fn resolve_leader(&mut self) {
        let yes = self.players.iter().filter(|p| p.vote == Some(true)).count();
        let no = self
            .players
            .iter()
            .filter(|p| p.vote == Some(false))
            .count();
        for p in &mut self.players {
            p.vote = None;
        }
        let approved = yes > no;
        self.log.push(format!(
            "{} {} as leader ({yes} yes, {no} no).",
            self.players[self.leader].name,
            if approved { "approved" } else { "rejected" }
        ));
        if approved {
            self.phase = Team;
            self.rejections = 0;
        } else {
            self.rejections += 1;
            if self.rejections == 3 {
                self.log
                    .push("Three rejections. Evil earns a point.".into());
                self.score(false);
            } else {
                self.rotate();
            }
        }
    }

    fn check_survivors(&mut self) {
        let alive = self.players.iter().filter(|p| p.alive).count();
        let evil = self.players.iter().filter(|p| p.alive && p.evil()).count();
        if evil == 0 {
            self.finish("good", "All evil players eliminated");
        } else if evil * 2 > alive {
            self.finish("evil", "Evil has majority control");
        }
    }

    // A pending strike is private. The only publicly observable outcome is
    // an actual elimination. Never expose a Guardian prompt, decision or target.
    fn resolve_strike(&mut self) -> bool {
        if self.phase != Mission
            || self.effects.attempt.is_none()
            || self
                .players
                .iter()
                .enumerate()
                .any(|(i, p)| p.role == Some(Guardian) && self.optional(i))
        {
            return false;
        }
        let target = self.effects.attempt.take().expect("pending strike");
        if self.effects.protected != Some(target) && self.players[target].alive {
            let player = &mut self.players[target];
            player.alive = false;
            self.log.push(format!("{} was eliminated.", player.name));
            if player.role == Some(Seer) {
                self.finish("evil", "Seer assassinated");
            } else {
                self.check_survivors();
            }
        }
        true
    }

    fn resolve_mission(&mut self) {
        let fx = std::mem::take(&mut self.effects);
        if let Some(pair) = fx.pair {
            for j in pair {
                self.players[j].beep = Some(format!("{}-{}-tracker-{j}", self.code, self.round));
            }
        }
        let failures = if fx.rigged {
            0
        } else {
            self.team
                .iter()
                .filter(|&&i| self.players[i].vote == Some(false))
                .count()
                + usize::from(fx.sabotage)
        };
        let threshold = if self.round == 4 && self.size >= 7 {
            2
        } else {
            1
        };
        let passed = failures < threshold;
        let ballots = self
            .team
            .iter()
            .filter(|&&i| self.players[i].vote.is_some())
            .count();
        let passes = ballots + usize::from(fx.sabotage && !fx.rigged) - failures;
        self.log.push(format!(
            "Mission {} {} ({passes} pass, {failures} fail, {threshold} needed).",
            self.round,
            if passed { "passed" } else { "failed" }
        ));
        self.score(passed);
    }

    fn score(&mut self, passed: bool) {
        if passed {
            self.good += 1;
        } else {
            self.evil += 1;
        }
        self.team.clear();
        self.effects = Effects::default();
        self.rejections = 0;
        for p in &mut self.players {
            p.vote = None;
            p.declined = false;
        }
        if self.evil == 3 {
            self.finish("evil", "Evil sabotaged 3 missions");
        } else if self.good == 3 {
            if (0..self.players.len()).any(|i| self.has_final_guess(i)) {
                self.phase = Final;
                self.log
                    .push("Three missions succeeded. The Assassin gets one final guess.".into());
            } else {
                self.finish("good", "Good completed 3 successful missions");
            }
        } else {
            self.round += 1;
            self.rotate();
            self.phase = Leader;
        }
    }

    fn finish(&mut self, winner: &str, reason: &str) {
        self.outcome = Some((winner.into(), reason.into()));
        self.phase = Finished;
        self.log.push(reason.into());
    }
}
