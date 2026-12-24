//! Room protocol 2. A deadline schedules work, never grants permission to act.
//! A prompt belongs to a seat within a decision; a room revision is only a write order.
use super::*;
use std::collections::BTreeMap;

const OPENING: u64 = 45_000;
const SECRET: u64 = 60_000;
const PROMPT: u64 = 120_000;
const GRACE: u64 = 10_000;

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum Pace {
    #[default]
    Opening,
    Public,
    Secret,
    Finished,
}

#[derive(Clone, Default, Serialize, Deserialize)]
pub(super) struct Table {
    id: u64,
    started: u64,
    pace: Pace,
    answers: BTreeMap<usize, bool>,
    away: BTreeMap<usize, u64>,
    votes: Vec<Option<bool>>,
    history: Vec<Value>,
    // Classic final guesses, like variant ballots, settle only at the bell.
    guess: Option<usize>,
}

impl Table {
    fn due(&self) -> Option<u64> {
        match self.pace {
            Pace::Opening => Some(self.started + OPENING),
            Pace::Secret => Some(self.started + SECRET),
            _ => None,
        }
    }
    fn connected(&self, i: usize) -> bool {
        self.away.get(&i) != Some(&0)
    }
    fn start(&mut self, pace: Pace, now: u64, revision: u64) {
        self.id = revision + 1;
        self.pace = pace;
        self.started = now;
        self.answers.clear()
    }
}

impl Game {
    pub fn enable_table(&mut self) {
        if self.is_lobby() {
            self.table = Some(Table::default());
            self.theme = Theme::Spy;
        }
    }
    pub fn has_table(&self) -> bool {
        self.table.is_some()
    }
    pub fn needs_presence(&self, now: u64) -> bool {
        self.table
            .as_ref()
            .is_some_and(|t| t.pace == Pace::Public && now >= t.started + PROMPT - 25_000)
    }
    pub fn table_wake(&self) -> Option<u64> {
        let t = self.table.as_ref()?;
        if self.is_lobby() || self.finished() {
            return None;
        }
        let lock = self
            .variant
            .as_ref()
            .and_then(|v| gambit_variants::lock_time(&v.state));
        t.due()
            .into_iter()
            .chain(lock)
            .chain(t.away.values().copied().filter(|at| *at > 0))
            .min()
    }
    pub(super) fn begin_opening(&mut self, now: u64) -> Result<(), String> {
        if let Some(v) = &mut self.variant {
            gambit_variants::enable_table(&mut v.state)?;
        }
        let t = self.table.as_mut().unwrap();
        t.start(Pace::Opening, now, self.revision);
        for (i, p) in self.players.iter().enumerate() {
            if p.actor.is_none() {
                t.away.insert(i, 0);
            }
        }
        Ok(())
    }
    fn begin_step(&mut self, now: u64) {
        let pace = if self.finished() {
            Pace::Finished
        } else if self
            .variant
            .as_ref()
            .map_or(matches!(self.phase, Leader | Team), |v| {
                gambit_variants::is_public(&v.state)
            })
        {
            Pace::Public
        } else {
            Pace::Secret
        };
        self.table.as_mut().unwrap().start(pace, now, self.revision)
    }
    fn available(&self, i: usize) -> Vec<&'static str> {
        let t = self.table.as_ref().unwrap();
        if self.finished() {
            return vec![];
        }
        if let Some(v) = &self.variant {
            if t.pace == Pace::Opening && v.state["step"] != "tryalDawn" {
                return vec![];
            }
            let p = &v.state["prompts"][i];
            return if p["answer"].is_null()
                && p["options"].as_array().is_some_and(|o| !o.is_empty())
            {
                vec!["respond"]
            } else {
                vec![]
            };
        }
        if t.pace == Pace::Opening || t.guess.is_some() {
            return vec![];
        }
        self.actions(i)
    }
    fn prompt_id(&self, i: usize) -> String {
        let p = &self.players[i];
        format!(
            "{}-{}-{}",
            self.table.as_ref().unwrap().id,
            p.member,
            self.available(i).first().unwrap_or(&"wait")
        )
    }
    pub(super) fn table_accepts(&self, actor: &str, cmd: &Value, expected: u64) -> bool {
        let Some(t) = self.table.as_ref() else {
            return false;
        };
        let Ok(i) = self.seat(actor) else {
            return false;
        };
        if !(t.id..=self.revision).contains(&expected) || cmd["decision"] != t.id {
            return false;
        }
        matches!(cmd["type"].as_str(), Some("endVote" | "target"))
            || (cmd["prompt"] == self.prompt_id(i) && !self.available(i).is_empty())
    }
    fn tally(&self) -> (usize, usize) {
        let t = self.table.as_ref().unwrap();
        let count = (0..self.players.len()).filter(|&i| t.connected(i)).count();
        (count, t.answers.values().filter(|&&y| y).count())
    }
    pub(super) fn project_table(&self, i: usize, view: &mut Value) {
        let t = self.table.as_ref().unwrap();
        let actions = self.available(i);
        let mut info = json!({"id":t.id,"kind":t.pace,"startedAt":t.started,"closesAt":t.due(),"prompt":self.prompt_id(i)});
        if t.pace == Pace::Public {
            let (count, yes) = self.tally();
            info["poll"] = json!({"at":t.started+PROMPT,"count":count,"yes":yes,"needed":count/2+1,"mine":t.answers.get(&i),"grace":t.away.values().filter(|&&t|t>0).min()});
        }
        view["tableVersion"] = json!(2);
        view["decision"] = info;
        view["actions"] = json!(actions);
        if let Some(at) = t.due() {
            view["deadline"] = json!(at)
        }
        view["previous"] = json!(self.log.last());
        view["log"] = json!([]);
        if let Some(v) = &self.variant {
            let cat = v.state["step"] == "tryalDawn";
            let vv = &mut view["variantView"];
            vv["log"] = json!(
                vv["log"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter(|x| x.as_str().is_some_and(|s| s.starts_with("Private ·")))
                    .collect::<Vec<_>>()
            );
            vv["publicLog"] = json!([]);
            if t.pace == Pace::Opening && !cat {
                vv["choices"] = json!([]);
                vv["options"] = json!([]);
                vv["prompt"] = json!("");
                vv["step"] = json!("opening");
            }
            if cat {
                vv["prompt"] = if actions.is_empty() {
                    json!("")
                } else {
                    json!("Who receives the Black Cat?")
                }
            }
            if t.pace == Pace::Public && v.state["step"] == "tryalMenu" {
                view["decision"]["poll"]["consequence"] =
                    json!(if v.state["tryal"]["played"] == true {
                        "Keep the cards already played and end this turn."
                    } else {
                        "Draw two cards and end this turn."
                    });
            }
            let vv = &mut view["variantView"];
            if t.pace == Pace::Public {
                let prompts = v.state["prompts"].as_array().unwrap();
                let voters: Vec<_> = prompts
                    .iter()
                    .enumerate()
                    .filter(|(_, p)| p["options"].as_array().is_some_and(|o| !o.is_empty()))
                    .collect();
                if voters.len() == 1 {
                    vv["actor"] = json!(voters[0].0)
                }
                if voters.len() > 1 {
                    vv["submitted"] = json!(
                        voters
                            .iter()
                            .filter(|(_, p)| p["answer"].is_number())
                            .count()
                    )
                }
            }
        } else {
            view["missions"] = json!(t.history);
            view["leaderVotes"] = json!(t.votes);
            if self.phase == Leader {
                view["submitted"] = json!(self.players.iter().filter(|p| p.vote.is_some()).count())
            }
        }
    }

    // The transport supplies only authenticated presence, independently of moves.
    // A missing heartbeat starts a grace period; new sessions cannot double count.
    pub fn observe_presence(&mut self, online: &[String], now: u64) -> Result<(), String> {
        if !self.needs_presence(now) {
            return Ok(());
        }
        let t = self.table.as_mut().unwrap();
        let before = t.away.clone();
        for (i, p) in self.players.iter().enumerate() {
            if let Some(actor) = &p.actor {
                if online.contains(actor) {
                    t.away.remove(&i);
                } else {
                    t.away.entry(i).or_insert(now + GRACE);
                }
            }
        }
        let changed = t.away != before;
        if self.expire_departures(now)? || changed {
            self.commit_revision()
        }
        Ok(())
    }
    fn expire_departures(&mut self, now: u64) -> Result<bool, String> {
        let t = self.table.as_mut().unwrap();
        let mut changed = false;
        for (&i, at) in &mut t.away {
            if *at > 0 && *at <= now {
                *at = 0;
                t.answers.remove(&i);
                changed = true
            }
        }
        if changed && t.pace == Pace::Public && now >= t.started + PROMPT {
            self.check_poll(now)?
        }
        Ok(changed)
    }
    pub(super) fn connection(&mut self, i: usize, online: bool, now: u64) {
        if let Some(t) = &mut self.table {
            if online {
                t.away.remove(&i);
            } else {
                t.away.entry(i).or_insert(now + GRACE);
            }
        }
    }
    fn check_poll(&mut self, now: u64) -> Result<(), String> {
        let (n, yes) = self.tally();
        if yes <= n / 2 {
            return Ok(());
        }
        if let Some(v) = &self.variant {
            let mut state = v.state.clone();
            gambit_variants::close_table(&mut state)?;
            self.install_wave(state);
        } else {
            match self.phase {
                Leader if self.players.iter().any(|p| p.vote.is_some()) => self.resolve_leader(),
                Leader | Team => {
                    self.log.push("Proposal skipped without penalty.".into());
                    self.team.clear();
                    self.phase = Leader;
                    self.rotate();
                    self.table.as_mut().unwrap().votes.clear();
                    for p in &mut self.players {
                        p.vote = None
                    }
                }
                _ => return Err("This phase cannot be ended.".into()),
            }
        }
        self.begin_step(now);
        self.settle_classic(now)
    }
    pub(super) fn table_action(&mut self, i: usize, cmd: &Value, now: u64) -> Result<(), String> {
        let t = self.table.as_ref().unwrap();
        if t.due().is_some_and(|at| now >= at) {
            return Err("That decision expired. Refresh the game.".into());
        }
        if cmd["type"] == "endVote" {
            if t.pace != Pace::Public || now < t.started + PROMPT || !t.connected(i) {
                return Err("The table vote is unavailable.".into());
            }
            let yes = cmd["vote"]
                .as_bool()
                .ok_or("Choose whether to end the phase.")?;
            self.table.as_mut().unwrap().answers.insert(i, yes);
            return self.check_poll(now);
        }
        if cmd["type"] == "target" && self.variant.is_none() {
            return Err("No night vote.".into());
        }
        if cmd["type"] != "target" && !self.available(i).iter().any(|&a| cmd["type"] == a) {
            return Err("No matching decision.".into());
        }
        if let Some(v) = &mut self.variant {
            if cmd["wave"] != v.state["wave"]
                || !matches!(cmd["type"].as_str(), Some("respond" | "target"))
            {
                return Err("Wrong decision wave.".into());
            }
            let wave = v.state["wave"].clone();
            gambit_variants::table_action(&mut v.state, i, cmd, now)?;
            if v.state["wave"] != wave || v.state["winner"].is_string() {
                let state = v.state.take();
                self.install_wave(state);
                self.begin_step(now)
            }
        } else {
            if cmd["type"] == "guess" {
                if !self.has_final_guess(i) || self.phase != Final {
                    return Err("Unavailable guess.".into());
                }
                let target = self.target(i, cmd)?;
                self.table.as_mut().unwrap().guess = Some(target)
            } else {
                self.play(i, cmd)?;
                self.settle_classic(now)?
            }
        }
        Ok(())
    }
    fn settle_classic(&mut self, now: u64) -> Result<(), String> {
        if self.variant.is_some() || self.is_lobby() {
            return Ok(());
        }
        for _ in 0..256 {
            if self.finished() {
                self.begin_step(now);
                return Ok(());
            }
            let pace = self.table.as_ref().unwrap().pace;
            if pace == Pace::Opening {
                return Ok(());
            }
            if let Some(i) = (0..self.players.len()).find(|&i| {
                !self.humans_required()
                    && self.players[i].actor.is_none()
                    && self.players[i].covered.is_none()
                    && !self.available(i).is_empty()
            }) {
                let cmd = bot::decide(&self.view_at(i));
                if self.phase == Final {
                    self.table.as_mut().unwrap().guess = Some(index(&cmd["target"])?)
                } else {
                    self.play(i, &cmd)?
                }
                continue;
            }
            if pace == Pace::Secret {
                return Ok(());
            }
            match self.phase {
                Leader if self.players.iter().all(|p| !p.alive || p.vote.is_some()) => {
                    self.resolve_leader()
                }
                Team if !self.team.is_empty() => self.phase = Mission,
                _ => return Ok(()),
            }
            self.begin_step(now)
        }
        Err("Table did not settle.".into())
    }
    fn resolve_secret(&mut self) -> Result<(), String> {
        match self.phase {
            Final => {
                if let Some(t) = self.table.as_ref().unwrap().guess {
                    let i = (0..self.size)
                        .find(|&i| self.has_final_guess(i))
                        .ok_or("Missing Assassin.")?;
                    self.play(i, &json!({"type":"guess","target":t}))?
                } else {
                    self.finish("good", "The final guess expired")
                }
            }
            Mission => {
                for i in 0..self.size {
                    if self.optional(i) {
                        self.players[i].declined = true
                    }
                    if self.team.contains(&i) && self.players[i].vote.is_none() {
                        self.players[i].vote = Some(true)
                    }
                }
                self.resolve_strike();
                if !self.finished() {
                    self.resolve_mission()
                }
            }
            _ => return Err("Unexpected secret phase.".into()),
        }
        Ok(())
    }
    pub(super) fn table_tick(&mut self, now: u64) -> Result<(), String> {
        let mut changed = self.expire_departures(now)?;
        if let Some(v) = &mut self.variant {
            if gambit_variants::lock_time(&v.state).is_some_and(|t| now >= t) {
                gambit_variants::lock(&mut v.state, now);
                changed = true
            }
        }
        let t = self.table.as_ref().unwrap();
        if t.due().is_some_and(|at| now >= at) {
            if let Some(v) = &self.variant {
                if t.pace != Pace::Opening || v.state["step"] == "tryalDawn" {
                    let mut state = v.state.clone();
                    gambit_variants::close_table(&mut state)?;
                    self.install_wave(state)
                }
            } else if t.pace == Pace::Secret {
                self.resolve_secret()?
            }
            self.begin_step(now);
            self.settle_classic(now)?;
            changed = true
        }
        if changed {
            self.commit_revision()
        }
        Ok(())
    }
    pub(super) fn record_leader(&mut self, approved: bool) {
        if let Some(t) = &mut self.table {
            t.votes = if approved {
                self.players.iter().map(|p| p.vote).collect()
            } else {
                vec![]
            };
        }
    }
    pub(super) fn record_mission(&mut self, passed: bool) {
        if let Some(t) = &mut self.table {
            let sabotaged = self
                .team
                .iter()
                .filter(|&&i| self.players[i].vote == Some(false))
                .count();
            t.history.push(json!({"number":self.round,"leader":self.leader,"crew":self.team,"votes":t.votes,"passed":passed,"sabotaged":sabotaged,"executed":self.team.len()-sabotaged}));
            t.votes.clear()
        }
    }
}

/// Keep idempotency keys without retaining private answers in room receipts.
pub fn receipt(cmd: &Value) -> Value {
    if cmd.get("decision").is_none() {
        return cmd.clone();
    }
    let mut r = json!({});
    for k in [
        "type", "code", "id", "revision", "decision", "prompt", "wave",
    ] {
        if let Some(v) = cmd.get(k) {
            r[k] = v.clone()
        }
    }
    r
}
