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
mod comeback;
mod lobby;
mod table;
mod timing;
pub use table::receipt;
mod variant;
use gambit_variants::seats::{self, MAX_SEATS};
use lobby::Reservation;
use timing::Timers;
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
    // A departing human retains their seat during a disconnect. This is never
    // part of the public projection or the active membership list.
    #[serde(default)]
    covered: Option<String>,
    #[serde(default)]
    member: u64,
    #[serde(default)]
    eligible_host: bool,
    #[serde(default)]
    requested: Option<u64>,
    #[serde(default)]
    suggestion: Option<String>,
    // Only confirmed names are stored here. Contacts for temporary labels live
    // outside the match. A saved pre-lobby-upgrade name is already confirmed.
    name: String,
    #[serde(default)]
    deadline: Option<u64>,
    #[serde(default)]
    timeout_count: u32,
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
            covered: None,
            member: u64::from(disguise),
            eligible_host: false,
            requested: None,
            suggestion: None,
            deadline: None,
            timeout_count: 0,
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
    (1..=MAX_SEATS as u8).find(|id| players.iter().all(|p| p.disguise != *id))
}

fn restore_players<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Vec<Player>, D::Error> {
    use serde::de::Error;
    let mut players = Vec::<Player>::deserialize(d)?;
    for i in 0..players.len() {
        if players[i].member == 0 {
            players[i].member = (i + 1) as u64;
        }
        let id = players[i].disguise;
        if id == 0 {
            // Fill pre-theme checkpoints before the first lobby mutation.
            players[i].disguise =
                free_disguise(&players).ok_or_else(|| D::Error::custom("No available disguise"))?;
        } else if usize::from(id) > MAX_SEATS || players[..i].iter().any(|p| p.disguise == id) {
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
    #[serde(default = "original_host")]
    host_member: u64,
    #[serde(default)]
    waiters: Vec<Player>,
    #[serde(default)]
    reservations: Vec<Reservation>,
    #[serde(default)]
    timers: Timers,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    table: Option<table::Table>,
    // Older saves retain their original bot and timeout policy. New hosted
    // rooms require human seats. Local classic rooms still permit test bots.
    #[serde(default)]
    human_only: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    variant: Option<variant::Variant>,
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
    // Guests asking for their seat from another phone. Never projected with actors.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    claims: Vec<comeback::Claim>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    moved: Option<comeback::Moved>,
}

fn original_host() -> u64 {
    1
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
        let mut game = Self::create_lobby(code, actor, seed)?;
        game.players[0].name = name(display_name)?;
        Ok(game)
    }

    pub fn create_hosted_lobby(code: &str, actor: &str, seed: u64) -> Result<Self, String> {
        let mut game = Self::create_lobby(code, actor, seed)?;
        game.human_only = true;
        Ok(game)
    }

    fn humans_required(&self) -> bool {
        self.human_only || self.variant.is_some()
    }

    pub fn create_lobby(code: &str, actor: &str, seed: u64) -> Result<Self, String> {
        if actor.trim().is_empty()
            || code.is_empty()
            || !code
                .bytes()
                .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit())
        {
            return Err("Invalid game code or actor.".into());
        }
        let mut host = Player::seat(Some(actor.into()), String::new(), 1);
        host.eligible_host = true;
        Ok(Self {
            revision: 0,
            code: code.into(),
            phase: Lobby,
            size: 5,
            mode: Mode::Single,
            theme: Theme::default(),
            players: vec![host],
            host_member: original_host(),
            reservations: Vec::new(),
            waiters: Vec::new(),
            timers: Timers::default(),
            table: None,
            human_only: false,
            variant: None,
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
            claims: vec![],
            moved: None,
        })
    }

    /// A vote may arrive after other players act, but only while this seat
    /// has continuously been offered the same vote. Variant decisions have
    /// the same guarantee within a single response wave.
    pub fn accepts_revision(&self, actor: &str, cmd: &Value) -> bool {
        let Some(expected) = cmd["revision"].as_u64() else {
            return false;
        };
        // These name one request by its number, so other players' moves can't change
        // what is being answered.
        if matches!(cmd["type"].as_str(), Some("approveReturn" | "refuseReturn")) {
            return expected <= self.revision && self.seat(actor).is_ok();
        }
        if self.has_table() && !self.is_lobby() && cmd["type"] != "leave" {
            return self.table_accepts(actor, cmd, expected);
        }
        if cmd["type"] == "respond" {
            return self.accepts_response(actor, cmd, expected);
        }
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
        if self.variant.is_some() {
            return;
        }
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
            .chain(&self.waiters)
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
        if self.round == 0 {
            0
        } else {
            seats::agents_crew(self.size, self.round - 1)
        }
    }

    /// Fail votes that sink the current mission.
    fn fails_needed(&self) -> usize {
        if self.round == 0 {
            1
        } else {
            seats::fails_needed(self.size, self.round - 1)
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
        const NAMES: [&str; MAX_SEATS] = [
            "Ash", "Briar", "Cove", "Dusk", "Echo", "Flint", "Gale", "Haze", "Indigo", "Juniper",
            "Kestrel", "Lark", "Moss", "North", "Onyx", "Pike", "Quill", "Reed", "Sage", "Thorn",
        ];
        if self.humans_required() && self.players.len() != self.size {
            return Err("Fill every seat with a player before starting.".into());
        }
        if !self.ready() {
            return Err(
                "Resolve reservations and confirm every player's unique name first.".into(),
            );
        }
        if self.variant.is_some() {
            return self.start_variant();
        }
        // An unclaimed waiting request cannot follow a seat into active play.
        self.waiters.clear();
        while self.players.len() < self.size {
            let disguise = free_disguise(&self.players).ok_or("No available disguise.")?;
            let label = NAMES
                .iter()
                .find(|label| self.name_available(label, None))
                .ok_or("No available bot name.")?;
            let mut bot = Player::seat(None, label.to_string(), disguise);
            bot.member = self.revision + 2 + self.players.len() as u64;
            self.players.push(bot);
        }
        for p in &mut self.players {
            p.suggestion = None;
        }
        let evil = seats::agents_evil(self.size);
        let good = self.size - evil;
        let mut good_pool = [Oracle, Guardian, Tracker, Villager];
        let mut evil_pool = [Fixer, Phantom, Saboteur, Minion];
        self.shuffle(&mut good_pool);
        self.shuffle(&mut evil_pool);
        let mut roles = vec![Seer, Assassin];
        roles.extend_from_slice(&good_pool[..(good - 1).min(good_pool.len())]);
        // Every special character is dealt once before plain ones repeat.
        if good >= 6 {
            roles.push(Soldier);
            roles.extend(std::iter::repeat_n(Villager, good - 6));
        }
        roles.extend_from_slice(&evil_pool[..(evil - 1).min(evil_pool.len())]);
        roles.extend(std::iter::repeat_n(Minion, evil.saturating_sub(5)));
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
                (Team, Some(Tracker)) => !self.has_table(),
                (Mission, Some(Tracker)) => self.has_table(),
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
            Lobby if p.member == self.host_member => {
                let mut actions = vec!["settings", "leave"];
                if self.ready() {
                    actions.push("start");
                }
                actions
            }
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
        if self.is_lobby() {
            return self.lobby_view(actor);
        }
        Ok(self.view_at(self.seat(actor)?))
    }

    fn view_at(&self, i: usize) -> Value {
        let me = &self.players[i];
        if self.is_lobby() {
            return self
                .lobby_view(me.actor.as_deref().expect("human lobby seat"))
                .expect("known member");
        }
        let projection = self
            .variant
            .as_ref()
            .map(|v| gambit_variants::view(&v.state, i));
        let players: Vec<_> = self
            .players
            .iter()
            .enumerate()
            .map(|(j, p)| {
                let mut value = json!({"name":p.name,"bot":p.actor.is_none() && !self.humans_required(),"alive":p.alive,
                    "away":p.actor.is_none() && self.humans_required(),
                    "disguise":p.disguise, "member":p.member, "confirmed":!p.name.is_empty()});
                if let Some(v) = &projection {
                    value["alive"] = v["players"][j]["alive"].clone();
                    value["wounded"] = v["players"][j]["wounded"].clone();
                }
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
            "host":self.host_index(),"me":i, "meMember":me.member,
            "humanOnly":self.humans_required(), "timers":self.timers, "canStart":false, "reservations":[],"waiters":[],
            "timeoutCount":me.timeout_count,"size":self.size,"mode":self.mode,"theme":self.theme,"players":players,
            "leader":self.leader,"round":self.round,"good":self.good,"evil":self.evil,
            "rejections":self.rejections,"missionSize":self.mission_size(),"failsNeeded":self.fails_needed(),"team":self.team,
            "actions":self.actions(i),"log":self.log});
        if let (Some(v), Some(projection)) = (&self.variant, projection) {
            view["variant"] = v.summary();
            view["round"] = projection["round"].clone();
            view["actions"] = if me.deadline.is_some() {
                json!(["respond"])
            } else {
                json!([])
            };
            view["good"] = projection["score"]["good"].clone();
            view["evil"] = projection["score"]["evil"].clone();
            if let Some(cue) = projection["beep"].as_u64().filter(|id| *id > 0) {
                view["beep"] = json!(format!("{}-signal-{cue}-{i}", self.code));
            }
            view["variantView"] = projection;
        }
        if let Some(deadline) = me.deadline {
            view["deadline"] = json!(deadline);
        }
        if let Some(id) = &me.beep {
            view["beep"] = json!(id);
        }
        if let Some((winner, reason)) = &self.outcome {
            view["winner"] = json!(winner);
            view["reason"] = json!(reason);
        }
        if self.has_table() {
            self.project_table(i, &mut view);
        }
        if !self.finished() {
            self.project_returns(i, &mut view);
        }
        view
    }

    /// Compatibility entry point for the original named-seat fixtures.
    pub fn submit(&mut self, actor: &str, cmd: &Value) -> Result<(), String> {
        self.apply_event(actor, cmd, None, 0)
    }

    /// Callers derive eligibility from verified authentication, never the JSON body.
    /// Persist a successful submission before invoking advance_at.
    pub fn submit_at(
        &mut self,
        actor: &str,
        cmd: &Value,
        eligible_host: bool,
        now_ms: u64,
    ) -> Result<(), String> {
        self.apply_event(actor, cmd, Some(eligible_host), now_ms)
    }

    fn apply_event(
        &mut self,
        actor: &str,
        cmd: &Value,
        eligible_host: Option<bool>,
        now_ms: u64,
    ) -> Result<(), String> {
        if actor.trim().is_empty() || cmd["code"] != self.code {
            return Err("Wrong game or actor.".into());
        }
        let id = cmd["id"]
            .as_str()
            .filter(|s| !s.trim().is_empty() && s.len() <= 128)
            .ok_or("A stable command ID is required.")?;
        if let Some((_, _, prior)) = self.receipts.iter().find(|(a, k, _)| a == actor && k == id) {
            return if prior == &receipt(cmd) {
                Ok(())
            } else {
                Err("Command ID already used.".into())
            };
        }
        let max_bytes = if cmd["type"] == "settings" && cmd.get("variant").is_some() {
            33 * 1024
        } else {
            1024
        };
        if cmd.to_string().len() > max_bytes {
            return Err("Command too large.".into());
        }
        if self.finished() {
            return Err("Game has finished.".into());
        }
        let kind = cmd["type"].as_str().ok_or("Invalid command.")?;
        if !matches!(kind, "join" | "rejoin" | "requestReturn")
            && !self.accepts_revision(actor, cmd)
        {
            return Err("Stale revision. Refresh the game.".into());
        }
        if kind == "requestReturn" {
            self.request_return(actor, cmd, now_ms)?;
        } else if matches!(kind, "approveReturn" | "refuseReturn") {
            self.answer_return(actor, cmd, now_ms)?;
        } else if let Some(member) = self
            .approved_claim(actor, now_ms)
            .filter(|_| kind == "join")
        {
            self.take_back(actor, member, eligible_host.unwrap_or(false), now_ms)?;
        } else if self.is_lobby() {
            self.lobby_action(actor, kind, cmd, eligible_host)?;
            if kind == "start" && self.has_table() {
                self.begin_opening(now_ms)?
            }
        } else if kind == "rejoin" {
            let p = self
                .players
                .iter_mut()
                .find(|p| p.covered.as_deref() == Some(actor))
                .ok_or("No seat to reclaim.")?;
            p.actor = p.covered.take();
            p.vote_since = None;
            self.connection(self.seat(actor)?, true, now_ms);
        } else if kind == "join" && self.seat(actor).is_err() {
            return Err("This game has already started.".into());
        } else {
            let i = self.seat(actor)?;
            if kind == "leave" {
                let p = &mut self.players[i];
                p.covered = p.actor.take();
                p.vote_since = None;
                self.connection(i, false, now_ms);
            } else if self.has_table() {
                self.table_action(i, cmd, now_ms)?
            } else {
                if self.players[i]
                    .deadline
                    .is_some_and(|deadline| now_ms >= deadline)
                {
                    return Err("That decision expired. Refresh the game.".into());
                }
                if self.variant.is_some() {
                    self.respond(i, cmd)?;
                } else {
                    self.play(i, cmd)?;
                    self.players[i].deadline = None;
                }
            }
        }
        self.refresh_deadlines(now_ms);
        self.commit_revision();
        self.receipts.push((actor.into(), id.into(), receipt(cmd)));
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
        if !self.has_table() {
            self.resolve_strike();
        }
        Ok(())
    }

    pub fn advance(&mut self) -> Result<(), String> {
        self.advance_at(0)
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
        self.record_leader(yes > no);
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
        let threshold = self.fails_needed();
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
        self.record_mission(passed);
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
