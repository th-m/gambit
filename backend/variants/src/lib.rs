//! Deterministic rules for Gambit variants. Store the serialized state privately.
//! Only a seat projection may leave a trusted runtime. All decisions use the
//! options for the current window, and replays require no network or wall clock.
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

pub mod seats;
#[cfg(target_arch = "wasm32")]
mod wasm;

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Player {
    name: String,
    role: String,
    /// Hidden allegiance card, where it is dealt apart from the character.
    #[serde(default, skip_serializing_if = "config::is_default")]
    identity: String,
    #[serde(default)]
    independent: bool,
    #[serde(default)]
    beep: u32,
    #[serde(default)]
    history: talents::History,
    evil: bool,
    dead: bool,
    leader: bool,
    witness: bool,
    judge: bool,
    secret: String,
    used: Vec<String>,
    notes: Vec<String>,
    injuries: Vec<Injury>,
    protected: [bool; 2],
    clues: Vec<(usize, bool)>,
    /// A reading may be misleading even when it matches a player's actual side.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    impressions: Vec<usize>,
    hand: Vec<usize>,
    gear: Vec<usize>,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
struct Injury {
    ticks: usize,
    fatal: bool,
    timer: String,
    created: usize,
    created_round: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct OptionItem {
    label: String,
    action: String,
    target: usize,
    card: usize,
}

impl OptionItem {
    fn new(label: impl Into<String>, action: &str, target: usize) -> Self {
        Self {
            label: label.into(),
            action: action.to_owned(),
            target,
            card: 0,
        }
    }
    fn card(mut self, id: usize) -> Self {
        self.card = id;
        self
    }
}

type Options = Vec<OptionItem>;

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
struct Prompt {
    title: String,
    options: Options,
    answer: Option<usize>,
}
impl Prompt {
    fn pending(&self) -> bool {
        !self.options.is_empty() && self.answer.is_none()
    }
    fn picked(&self) -> Option<&OptionItem> {
        self.options.get(self.answer?)
    }
}

#[derive(Default, Clone, Debug, Serialize, Deserialize)]
struct Attack {
    actor: usize,
    target: usize,
    night: bool,
    power: usize,
    clock: String,
}

#[derive(Default, Debug, Serialize, Deserialize)]
struct Watch {
    owner: usize,
    targets: Vec<usize>,
    ability: Skill,
    started: usize,
    result: Option<bool>,
}

/// All randomness is local and serializable. Never expose the stream to a player.
#[derive(Debug, Default, Serialize, Deserialize)]
struct Draw(u32);
impl Draw {
    fn pick(&mut self, n: usize) -> usize {
        self.0 = self.0.wrapping_add(0x9e3779b9);
        let mut v = self.0;
        v = (v ^ (v >> 16)).wrapping_mul(0x21f0aaad);
        v = (v ^ (v >> 15)).wrapping_mul(0x735a2d97);
        ((u64::from(v ^ (v >> 15)) * n as u64) >> 32) as usize
    }
    fn shuffle<T>(&mut self, a: &mut [T]) {
        for i in (1..a.len()).rev() {
            let k = self.pick(i + 1);
            a.swap(i, k);
        }
    }
}

/// Opening notes that a full private log never drops.
const DEALT: usize = 20;
fn append(log: &mut Vec<String>, keep: usize, message: impl Into<String>) {
    if log.len() >= 100 {
        log.remove(keep);
    }
    log.push(message.into());
}

mod catalog;
mod config;
mod talents;
pub use catalog::{catalog, defaults};
use config::{Config, Skill, evil};
mod cabinet;
mod cards;
mod duel;
mod ending;
mod policy;
mod quest;
mod reference;
mod rounds;
mod skills;
mod table;
pub use table::{close_table, enable_table, is_public, lock, lock_time, table_action};
mod tryal;
mod village;

#[derive(Default, Debug, Serialize, Deserialize)]
struct Session {
    wave: u32,
    round: usize,
    timer: String,
    winner: Option<String>,
    reason: String,
    step: String,
    cursor: usize,
    tick: usize,
    random: Draw,
    players: Vec<Player>,
    prompts: Vec<Prompt>,
    log: Vec<String>,
    captain: usize,
    deputy: usize,
    ticket: bool,
    order: Vec<bool>,
    quiet: bool,
    mandate: bool,
    proposals: usize,
    skipped: bool,
    score: [usize; 2],
    last: Option<usize>,
    both: Option<usize>,
    points: [usize; 2],
    enacted: [usize; 2],
    original_order: usize,
    both_present: bool,
    strikes: usize,
    missions: usize,
    crew: Vec<usize>,
    evidence: bool,
    suspect: Option<usize>,
    threat: Option<usize>,
    attempts: Vec<usize>,
    disclosed: Vec<usize>,
    guards: Vec<usize>,
    night: Option<Attack>,
    actor: usize,
    turn: usize,
    active: Vec<usize>,
    scheduled: Vec<Watch>,
    ability: usize,
    deck: Vec<usize>,
    discard: Vec<usize>,
    retired: Vec<usize>,
    after: String,
    attacks: Vec<Attack>,
    reactor: usize,
    fallback: bool,
    parity: bool,
    forced_end: bool,
    ending_vote: bool,
    #[serde(default)]
    ledger: talents::Ledger,
    // Reference rules only. Omitted from classic checkpoints.
    #[serde(default, skip_serializing_if = "config::is_default")]
    winners: Vec<usize>,
    #[serde(default, skip_serializing_if = "config::is_default")]
    stalled: bool,
    #[serde(default, skip_serializing_if = "config::is_default")]
    errands: Vec<reference::Errand>,
    #[serde(default, skip_serializing_if = "config::is_default")]
    resume: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    quest: Option<quest::Quest>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    cabinet: Option<cabinet::Cabinet>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    village: Option<village::Village>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    tryal: Option<tryal::Tryal>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    duel: Option<duel::Duel>,
}

#[derive(Debug, Serialize, Deserialize)]
struct Game {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    shared: Option<table::Board>,
    cfg: Config,
    #[serde(flatten)]
    data: Session,
}
impl std::ops::Deref for Game {
    type Target = Session;
    fn deref(&self) -> &Session {
        &self.data
    }
}
impl std::ops::DerefMut for Game {
    fn deref_mut(&mut self) -> &mut Session {
        &mut self.data
    }
}

pub fn validate(config: &Value, n: usize) -> Result<(), String> {
    Config::load(config, n).map(|_| ())
}

pub fn start(config: &Value, names: Vec<String>, seed: u32) -> Result<Value, String> {
    let n = names.len();
    let mut cfg = Config::load(config, n)?;
    let mut random = Draw(seed);
    let open = config["roles"].as_array().is_none_or(|a| a.is_empty());
    if open && cfg.separate_identity() {
        cfg.shuffle_cast(&mut random, n)
    }
    let mut seats = Vec::new();
    for (i, r) in cfg.roles.iter().enumerate() {
        seats.push(Player {
            role: r.clone(),
            evil: cfg.allegiance(r) == "evil",
            independent: cfg.independent(r),
            judge: cfg.has("trial")
                && (cfg.rules == 0 || cfg.uses("judge"))
                && (if cfg.uses("judge") {
                    r == "judge"
                } else {
                    i == 1
                }),
            ..Default::default()
        })
    }
    // The Changeling's two spare cards are shuffled in with everyone's.
    let aside = cfg.uses("changeling");
    if aside {
        let villager = || Player {
            role: "villager".into(),
            ..Default::default()
        };
        seats.extend([villager(), villager()])
    }
    seats.sort_by_key(|p| p.evil);
    for side in [false, true] {
        if cfg.rules == 1 {
            if !aside {
                reference::appoint_leader(&cfg, &mut seats, &mut random, side)
            }
            continue;
        }
        let indices = seats
            .iter()
            .enumerate()
            .filter_map(|(i, p)| (p.evil == side && !p.independent).then_some(i))
            .collect::<Vec<_>>();
        if !side && cfg.uses("assassin") {
            let w = indices[random.pick(indices.len())];
            seats[w].witness = true;
        }
        let leader = if !side && cfg.uses("seer") {
            seats.iter().position(|p| p.role == "seer").unwrap()
        } else {
            indices[random.pick(indices.len())]
        };
        seats[leader].leader = true;
    }
    random.shuffle(&mut seats);
    let village = aside.then(|| village::Village {
        spares: seats.split_off(n).into_iter().map(|p| p.role).collect(),
        ..Default::default()
    });
    for (i, name) in names.iter().enumerate() {
        if name.trim().is_empty() || name.len() > 320 || names[..i].iter().any(|prev| prev == name)
        {
            return Err("Each player needs a distinct name.".into());
        }
        seats[i].name = name.clone();
    }
    let data = Session {
        captain: random.pick(n),
        players: seats,
        random,
        round: 1,
        step: "enter".into(),
        prompts: vec![Prompt::default(); n],
        village,
        ..Default::default()
    };
    let mut game = Game {
        cfg,
        data,
        shared: None,
    };
    game.deal();
    game.run()?;
    serde_json::to_value(game).map_err(|e| e.to_string())
}

fn read(state: &Value) -> Result<Game, String> {
    let mut g: Game = serde_json::from_value(state.clone())
        .map_err(|_| "Invalid variant checkpoint.".to_owned())?;
    if g.cfg.catalog == 0 {
        for p in &mut g.players {
            p.independent = p.role == "renegade"
        }
    }
    Ok(g)
}

pub fn view(state: &Value, seat: usize) -> Value {
    let Ok(g) = read(state) else {
        return Value::Null;
    };
    if seat >= g.players.len() {
        return Value::Null;
    }
    g.project(seat)
}

pub fn recommend(state: &Value, seat: usize) -> usize {
    let Ok(g) = read(state) else { return 0 };
    g.recommend(seat)
}

pub fn act(state: &mut Value, seat: usize, choice: usize) -> Result<(), String> {
    let mut game = read(state)?;
    let p = game.prompts.get_mut(seat).ok_or("Unknown seat.")?;
    if !p.pending() || choice >= p.options.len() {
        return Err("Unavailable choice.".into());
    }
    game.answer(seat, choice);
    game.run()?;
    *state = serde_json::to_value(game).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn advance_timeout(state: &mut Value) -> Result<(), String> {
    let mut g = read(state)?;
    if g.winner.is_some() {
        return Err("Game has finished.".into());
    }
    let default = g.cfg.timeout.get(g.phase()).copied();
    if g.cfg.rules == 0 && default.is_none() && matches!(g.step.as_str(), "crew" | "nominate") {
        let step = if g.step == "nominate" {
            "elect"
        } else {
            "approve"
        };
        g.public("Selection timed out. Proposal rejected.");
        g.data.prompts.fill(Prompt::default());
        g.goto(step);
    }
    let default = default.unwrap_or(0);
    for p in &mut g.data.prompts {
        if p.pending() {
            p.answer = Some(if default < p.options.len() {
                default
            } else {
                0
            });
        }
    }
    g.run()?;
    *state = serde_json::to_value(g).map_err(|e| e.to_string())?;
    Ok(())
}

type Answers = Vec<(usize, OptionItem)>;
/// Open steps where the first player to speak up settles it for everyone.
const FIRST_COME: &[&str] = &["floor", "seconding", "candidate", "backing"];
/// The only choice of a player with nothing to do in a secret step.
const COVER: &str = "cover";
fn skip() -> OptionItem {
    OptionItem::new("Pass", "skip", 0)
}
fn yes_no() -> Options {
    vec![
        OptionItem::new("No", "no", 0),
        OptionItem::new("Yes", "yes", 0),
        OptionItem::new("Abstain", "skip", 0),
    ]
}
fn safe_one(answers: &Answers) -> usize {
    answers.first().map(|(_, x)| x.target).unwrap_or_default()
}

impl Game {
    /// Record one answer. In an open step it may settle the matter at once.
    fn answer(&mut self, seat: usize, choice: usize) {
        let p = &mut self.data.prompts[seat];
        p.answer = Some(choice);
        let spoke = p.options[choice].action != "skip";
        if spoke && FIRST_COME.contains(&self.step.as_str()) {
            for (i, p) in self.data.prompts.iter_mut().enumerate() {
                if i != seat {
                    *p = Prompt::default()
                }
            }
        }
    }
    fn phase(&self) -> &str {
        if self.ending_vote {
            return "vote";
        }
        self.cfg
            .phases
            .get(self.cursor)
            .map_or("final", |p| p.kind.as_str())
    }
    fn live(&self) -> Vec<usize> {
        (0..self.players.len())
            .filter(|i| !self.players[*i].dead)
            .collect()
    }
    fn role(&self, role: &str) -> Option<usize> {
        self.players.iter().position(|p| !p.dead && p.role == role)
    }
    fn name(&self, i: usize) -> &str {
        &self.players[i].name
    }
    fn names(&self, ids: &[usize]) -> String {
        ids.iter()
            .map(|i| self.name(*i))
            .collect::<Vec<_>>()
            .join(", ")
    }
    fn learn(&mut self, i: usize, t: usize) {
        let evil = self.players[t].evil;
        let p = &mut self.players[i];
        p.impressions.retain(|&seat| seat != t);
        if !p.clues.iter().any(|(x, _)| *x == t) {
            p.clues.push((t, evil))
        }
    }
    fn public(&mut self, msg: impl Into<String>) {
        let text = msg.into();
        if let Some(board) = &mut self.shared {
            // The active actor already occupies the middle of the timeline.
            if !text.ends_with(" takes a turn.") {
                board.previous = text.clone();
            }
        }
        let keep = self.pinned();
        append(&mut self.data.log, 0, text.clone());
        for p in &mut self.data.players {
            append(&mut p.notes, keep, text.clone());
        }
    }
    /// Classic replays keep their original, shorter memory.
    fn pinned(&self) -> usize {
        DEALT * usize::from(self.cfg.rules == 1)
    }
    fn note(&mut self, i: usize, msg: impl Into<String>) {
        let keep = self.pinned();
        append(
            &mut self.data.players[i].notes,
            keep,
            format!("Private · {}", msg.into()),
        );
    }
    fn deal(&mut self) {
        self.public(format!(
            "{} · {} seats.",
            self.cfg.title,
            self.players.len()
        ));
        let rivals = self
            .live()
            .into_iter()
            .filter(|i| self.players[*i].evil)
            .collect::<Vec<_>>();
        if self.cfg.rules == 1 {
            self.reference_deal();
            return;
        }
        for i in self.live() {
            let p = &self.players[i];
            let knows = matches!(
                p.role.as_str(),
                "insider" | "assassin" | "saboteur" | "wolf" | "nightbinder"
            );
            let seer = p.role == "seer" && self.cfg.mode == "mission";
            if knows || seer {
                let seen = rivals
                    .iter()
                    .copied()
                    .filter(|t| {
                        *t != i
                            && (!seer || self.players[*t].role != "saboteur")
                            && (seer || self.players[*t].role != "sleeper")
                            && !(self.players[*t].role == "phantom"
                                && !self.cfg.uses("oracle")
                                && !self.cfg.has_scans())
                    })
                    .collect::<Vec<_>>();
                if !seen.is_empty() {
                    self.note(i, format!("Known Evil · {}.", self.names(&seen)));
                    for t in seen {
                        self.learn(i, t)
                    }
                }
            }
            if self.players[i].judge {
                self.note(i, "You may call a trial with evidence.")
            }
            if self.players[i].witness {
                self.note(i, "You are the Witness.")
            }
            if self.players[i].leader && self.cfg.victory.iter().any(|v| v.kind == "leaders") {
                self.note(i, "You are your faction’s leader.")
            }
        }
        if self.cfg.has("disclose") {
            for i in self.live() {
                let mut pair = self.live();
                pair.retain(|s| *s != i);
                self.data.random.shuffle(&mut pair);
                let count = pair[..2].iter().filter(|x| self.players[**x].evil).count();
                let fact = format!(
                    "Evil among {} and {} · {count}",
                    self.name(pair[0]),
                    self.name(pair[1])
                );
                self.note(i, format!("Your confidential fact · {fact}."));
                self.players[i].secret = fact;
            }
        }
        if let Some(i) = self.role("marshal") {
            self.public(format!("{} is the Marshal.", self.name(i)))
        }
        self.deal_cards();
        if self.cfg.catalog == 1 {
            self.catalog_deal()
        }
    }
    fn project(&self, seat: usize) -> Value {
        let p = &self.players[seat];
        let done = self.winner.is_some();
        let prompt = &self.prompts[seat];
        let waiting = done || !prompt.pending();
        let choices = if waiting {
            Vec::new()
        } else {
            prompt.options.iter().map(|o| o.label.as_str()).collect()
        };
        let players=self.players.iter().map(|q|{
            let gear=q.gear.iter().filter_map(|id|{
                let c=self.card(*id);
                (c.visibility=="public").then_some(c.name.as_str())
            }).collect::<Vec<_>>();
            let mut v=json!({"alive":!q.dead,"name":q.name,"wounded":!q.injuries.is_empty(),"equipment":gear});
            if done{
               v["role"]=json!(q.role);
               if self.cfg.catalog==1 {v["roleName"]=json!(catalog::get(&q.role).map(|role|&role.name))}
               v["side"]=json!(q.side());
               v["personalWin"]=json!(self.personal_win(q));
            }
            v
        }).collect::<Vec<_>>();
        let hand = p
            .hand
            .iter()
            .map(|id| self.card(*id).name.as_str())
            .collect::<Vec<_>>();
        let gear = p
            .gear
            .iter()
            .map(|id| self.card(*id).name.as_str())
            .collect::<Vec<_>>();
        let mut v = json!({"wave":self.wave,"winner":self.winner,"round":self.round,"phase":self.phase(),
            "timer":self.timer,"prompt":if waiting {""}else{&prompt.title},"options":choices,"log":p.notes,"publicLog":self.log,
            "players":players,"role":p.role,"side":p.side(),"hand":hand,"equipment":gear,"reason":self.reason,
            "personalWin":done&&self.personal_win(p),"score":{"good":self.score[0],"evil":self.score[1],"strikes":self.strikes}});
        if self.cfg.catalog == 1 {
            if let Some(role) = catalog::get(&p.role) {
                v["character"] = self.cfg.describe(role);
            }
            v["beep"] = json!(p.beep);
        }
        if done && p.role == "renegade" {
            v["protected"] = json!(p.protected)
        }
        if self.cfg.rules == 1 {
            self.reference_view(seat, &mut v)
        }
        if let Some(b) = &self.shared {
            self.table_projection(seat, &mut v, b)
        }
        v
    }
    fn personal_win(&self, p: &Player) -> bool {
        if self.cfg.catalog == 1 {
            return self
                .players
                .iter()
                .position(|x| std::ptr::eq(x, p))
                .is_some_and(|i| self.personal_goal(i));
        }
        p.role == "renegade"
            && (self.cfg.objective.survive || self.cfg.objective.protect_both)
            && (!self.cfg.objective.survive || !p.dead)
            && (!self.cfg.objective.protect_both || p.protected == [true, true])
    }
    fn open(&mut self, step: &str, timer: &str) {
        self.data.step = step.into();
        self.data.timer = timer.into();
        self.data.wave += 1;
        self.data.prompts.fill(Prompt::default());
    }
    fn ask(&mut self, seat: usize, title: impl Into<String>, options: Options) {
        self.data.prompts[seat] = Prompt {
            title: title.into(),
            options,
            answer: None,
        };
    }
    /// Under reference rules a secret step asks every living player for one
    /// choice, so the number of submissions says nothing about who acted.
    fn veil(&mut self) {
        if self.cfg.rules == 0 {
            return;
        }
        if self.village.is_some() {
            let round = self.round;
            if let Some(b) = &mut self.shared {
                let (last, step) = b.village_clock;
                b.village_clock = (round, if last == round { step + 1 } else { 1 });
            }
        }
        for i in self.live() {
            if self.prompts[i].options.is_empty() {
                self.ask(
                    i,
                    "Eyes closed. Others may be acting in secret",
                    vec![OptionItem::new("Keep them closed", COVER, 0)],
                )
            }
        }
    }
    /// A step that hidden facts left empty still opens, for the same reason.
    fn open_empty(&mut self, step: &str) {
        self.open(step, "action");
        self.veil()
    }
    fn vote(&mut self, title: String, step: &str) {
        self.open(step, "vote");
        for i in self.live() {
            self.ask(i, title.clone(), yes_no());
        }
    }
    fn goto(&mut self, step: &str) {
        self.data.step = step.into();
    }
    fn targets(&self, ids: &[usize], action: &str) -> Options {
        ids.iter()
            .map(|&i| OptionItem::new(self.name(i), action, i))
            .collect()
    }
    fn run(&mut self) -> Result<(), String> {
        for _ in 0..20_000 {
            if self.winner.is_some() {
                self.data.prompts.fill(Prompt::default());
                return Ok(());
            }
            if self.prompts.iter().any(Prompt::pending) {
                return Ok(());
            }
            if self.serve_errand() {
                continue;
            }
            let answers: Answers = self
                .prompts
                .iter()
                .enumerate()
                .filter_map(|(i, p)| Some((i, p.picked()?.clone())))
                .filter(|(_, o)| o.action != COVER)
                .collect();
            self.data.prompts.fill(Prompt::default());
            match self.step.clone().as_str() {
                "enter" => self.enter(),
                "base" => self.base(),
                "talents" => self.commit_catalog(answers),
                "support" => self.support(answers),
                "extraVote" => {
                    self.sentence_extra(answers);
                    self.conclude()
                }
                "advance" => self.advance(),

                "skill" => self.offer_skills(),
                "chosen" | "villageNight" => self.select_skills(answers),
                "lock" => self.resolve_skills(),
                "attacks" => self.process_attack(),
                "respond" => self.resolve_shields(answers),
                "play" => self.play_cards(answers),
                "turn" => self.turn_action(),
                "endTurn" => self.end_turn(),
                "complete" => self.complete(),
                "fallback" => self.fallback(),
                step if self.reference_step(step, &answers) => (),
                step => self.resolve_round(step, answers)?,
            }
        }
        Err("The phase sequence made no progress.".into())
    }
    fn enter(&mut self) {
        self.data.tick += 1;
        self.data.active.clear();
        self.data.both_present = self.players.iter().filter(|p| p.leader && !p.dead).count() == 2;
        self.data.ability = 0;
        self.data.turn = 0;

        let ph = self.phase().to_owned();
        self.start_event();
        if (ph == "orders" && !self.ticket) || (ph == "mission" && self.skipped) {
            self.data.skipped = false;
            self.public(format!("Skipped {ph}."));
            self.advance();
            return;
        }
        if self.cfg.cards.enabled
            && !self.cfg.cards.hands
            && ph != "turn"
            && self.cfg.cards.deck.iter().any(|c| c.phase == ph)
        {
            self.fresh_hands();
        }
        if self.cfg.cards.enabled
            && ph != "turn"
            && self
                .cfg
                .cards
                .deck
                .iter()
                .any(|c| c.phase == ph && c.effect != "shield")
        {
            self.open("play", "action");
            for i in self.live() {
                self.ask(i, "Play a card or pass", self.plays(i))
            }
        } else {
            self.goto("skill")
        }
    }
    fn base(&mut self) {
        if self.phase() == "turn" {
            self.turn_action()
        } else {
            self.begin_round()
        }
    }
    fn complete(&mut self) {
        let phase = self.phase().to_string();
        if self.cfg.catalog == 1
            && ((phase == "dawn" && self.cfg.anchor() == "hunt")
                || (phase == "strike" && self.cfg.anchor() == "strike"))
        {
            self.event_track(self.ledger.night_hit)
        }
        self.tick_injuries(&phase);
        self.clear_hands();
        if phase == "mission" {
            self.data.crew.clear();
            if self.both_present && !self.players.iter().any(|p| p.leader && !p.dead) {
                self.data.both = self.last
            }
        }
        if self.cfg.catalog == 1
            && !matches!(self.phase(), "trial" | "hearing")
            && self.evidence
            && let Some(t) = self
                .data
                .ledger
                .court
                .take()
                .filter(|t| !self.players[*t].dead)
        {
            self.data.suspect = Some(t);
            self.public(format!(
                "A verified action supports a case against {}.",
                self.name(t)
            ));
            self.vote(format!("Sentence {}?", self.name(t)), "extraVote");
            return;
        }
        self.conclude();
    }
}
impl Player {
    fn side(&self) -> &'static str {
        if self.independent {
            "independent"
        } else if self.evil {
            "evil"
        } else {
            "good"
        }
    }
}

#[cfg(test)]
mod tests;

/// Complete an offline simulation with the guide's decision windows.
pub fn autoplay(config: &Value, names: Vec<String>, seed: u32) -> Result<Value, String> {
    let mut g = read(&start(config, names, seed)?)?;
    for _ in 0..50000 {
        if g.winner.is_some() {
            let personal = g
                .players
                .iter()
                .enumerate()
                .filter_map(|(i, p)| g.personal_win(p).then_some(i))
                .collect::<Vec<_>>();
            let mut out = json!({"winner":g.winner,"reason":g.reason,"round":g.round,"personalWins":personal,
                "personalRoles":personal.iter().map(|i|&g.players[*i].role).collect::<Vec<_>>(),
                "activated":g.players.iter().enumerate().filter(|(i,p)|p.history.activated||g.personal_goal(*i)).map(|(_,p)|&p.role).collect::<Vec<_>>(),
                "standing":(["good","evil","independent"].map(|s|g.players.iter().filter(|p|!p.dead&&p.side()==s).count())),
                "nightHits":g.strikes,"played":g.missions,"nightbinderAlive":g.role("nightbinder").is_some()});
            if g.cfg.rules == 1 {
                out["winners"] = json!(g.winners);
                out["stalled"] = json!(g.stalled);
            }
            return Ok(out);
        }
        for i in 0..g.players.len() {
            if g.prompts[i].pending() {
                let choice = g.recommend(i);
                g.answer(i, choice);
            }
        }
        g.run()?;
    }
    Err("This simulation exceeded its decision limit.".into())
}
