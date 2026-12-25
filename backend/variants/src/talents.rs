use super::*;

// These counters are private and survive partial submissions and reconnects.
// "Event" means the primary event defined by the selected phase list.
#[derive(Clone, Default, Debug, Serialize, Deserialize)]
pub(super) struct History {
    pub activated: bool,
    pub charges: usize,
    pub bonus: usize,
    pub recovered: usize,
    pub recorded: bool,
    pub charm: bool,
    pub claim: bool,
    pub participated: [bool; 2],
    pub protected_vote: bool,
    pub last_clue: String,
    pub copied: String,
    pub watch: Option<usize>,
    pub heir: Option<(usize, bool)>,
    pub warrant: Option<usize>,
    pub guarded: Option<usize>,
}
#[derive(Default, Debug, Clone, Serialize, Deserialize)]
pub(super) struct Cast {
    pub actor: usize,
    pub role: String,
    pub action: String,
    pub targets: Vec<usize>,
}
#[derive(Default, Debug, Serialize, Deserialize)]
pub(super) struct Ledger {
    pub decisions: Vec<Cast>,
    pub adverse: Vec<usize>,
    pub previous: Vec<usize>,
    pub former_group: Vec<usize>,
    pub altered: bool,
    pub outcome: bool,
    pub counts: [usize; 2],
    pub scanned: Vec<usize>,
    pub reports: Vec<usize>,
    pub tips: Vec<usize>,
    pub masks: Vec<usize>,
    pub locks: Vec<usize>,
    pub intercept: Vec<(usize, usize)>,
    pub hard_hits: Vec<(usize, usize)>,
    pub silenced: Vec<usize>,
    pub next_captain: Option<usize>,
    pub court: Option<usize>,
    pub postponed: Option<usize>,
    pub bell: bool,
    pub active_last: Vec<usize>,
    pub offered: usize,
    pub veto: bool,
    pub vetoed: bool,
    pub night_hit: bool,
    pub prediction: Option<(usize, bool)>,
}
fn yes(x: bool) -> &'static str {
    if x { "yes" } else { "no" }
}
fn side(x: bool) -> &'static str {
    if x { "Evil" } else { "Good" }
}
fn limit(r: &str) -> usize {
    match r {
        "gunslinger" | "examiner" => 2,
        "detective" | "ash-regent" | "gallery-clerk" | "seer" | "hunter" | "watch-captain"
        | "nightbinder" | "charmer" | "chancellor" | "stonewall" => 0,
        _ => catalog::get(r).map_or(1, |x| x.uses),
    }
}
pub(super) fn transferable(r: &str) -> bool {
    matches!(
        r,
        "lamplighter"
            | "cartographer"
            | "strategist"
            | "fortune-teller"
            | "sleuth"
            | "tail"
            | "tailor"
            | "courier"
            | "forger"
            | "counterfeiter"
            | "veilwright"
            | "glassblower"
            | "tracker"
            | "twin-scribe"
            | "deflector"
            | "wiretapper"
            | "opportunist"
            | "eavesdropper"
            | "informant"
            | "locksmith"
            | "double-agent"
            | "turncoat"
            | "inspector"
            | "salvager"
            | "recycler"
            | "improviser"
            | "survivor"
            | "scavenger"
            | "pickpocket"
            | "quartermaster"
            | "sniper"
            | "executioner"
            | "gunslinger"
            | "ferryman"
    )
}
/// Roles whose powers never need a prompt of their own.
fn idle(r: &str) -> bool {
    matches!(
        r,
        "surveyor"
            | "night-clerk"
            | "ash-regent"
            | "detective"
            | "cardsharp"
            | "gallery-clerk"
            | "dissenter"
            | "stonewall"
            | "soldier"
            | "sanctuary"
            | "martyr"
            | "doorman"
            | "recluse"
            | "unbound"
            | "inkreader"
            | "deputy"
            | "outlaw"
            | "minion"
            | "villager"
            | "last-witness"
            | "wolf"
            | "marshal"
            | "sleeper"
            | "insider"
            | "phantom"
            | "chamberlain"
            | "oracle"
            | "oathkeeper"
            | "standard-bearer"
            | "undertaker"
            | "last-word"
            | "inheritor"
            | "estate-keeper"
            | "second-chair"
            | "bellkeeper"
            | "wakekeeper"
            | "hedge-witch"
            | "changeling"
            | "cupid"
    )
}
impl Game {
    pub(super) fn fired(&mut self, i: usize) {
        if self.cfg.catalog == 1 {
            self.players[i].history.activated = true
        }
    }
    fn report(&mut self, i: usize, s: impl Into<String>) {
        let msg = s.into();
        self.players[i].history.last_clue = msg.clone();
        self.data.ledger.reports.push(i);
        self.fired(i);
        self.note(i, msg)
    }
    pub(super) fn pulse(&mut self, i: usize, s: &str) {
        self.players[i].beep += 1;
        self.note(i, s)
    }
    fn any_one(&mut self, list: &[usize]) -> Option<usize> {
        if list.is_empty() {
            None
        } else {
            Some(list[self.data.random.pick(list.len())])
        }
    }
    pub(super) fn catalog_deal(&mut self) {
        for i in self.live() {
            let r = self.players[i].role.clone();
            match r.as_str() {
                "standard-bearer" | "chamberlain" => {
                    let evil = r == "chamberlain";
                    if let Some(t) = self.players.iter().position(|p| p.evil == evil && p.leader) {
                        self.learn(i, t);
                        self.report(i, format!("{} leader · {}", side(evil), self.name(t)))
                    }
                }
                "oracle" => {
                    let seer = self.role("seer");
                    let quest = self.quest.is_some();
                    let mut ids = vec![];
                    // Without a Seer, the reference game has nobody to stand in.
                    if let Some(t) = seer.or_else(|| {
                        let leads = |p: &Player| !quest && !p.evil && p.leader;
                        self.players.iter().position(leads)
                    }) {
                        ids.push(t)
                    }
                    if let Some(t) = self.role("phantom") {
                        ids.push(t);
                        self.fired(t)
                    }
                    if ids.is_empty() {
                        self.note(i, "No Seer was dealt.");
                        continue;
                    }
                    self.data.random.shuffle(&mut ids);
                    self.report(
                        i,
                        format!(
                            "Candidates for {} · {}",
                            if seer.is_some() || quest {
                                "Seer"
                            } else {
                                "Good leader"
                            },
                            self.names(&ids)
                        ),
                    )
                }
                "oathkeeper" => {
                    let mut ids = vec![];
                    for evil in [false, true] {
                        let eligible = self
                            .live()
                            .into_iter()
                            .filter(|t| {
                                *t != i
                                    && self.players[*t].evil == evil
                                    && !self.players[*t].independent
                            })
                            .collect::<Vec<_>>();
                        if let Some(t) = self.any_one(&eligible) {
                            ids.push(t)
                        }
                    }
                    if ids.len() == 2 {
                        self.data.random.shuffle(&mut ids);
                        self.report(i, format!("One Good and one Evil · {}", self.names(&ids)))
                    }
                }
                "sleeper" | "insider" | "wolf" | "marshal" | "recluse" | "unbound" => self.fired(i),
                "seer" if self.cfg.mode == "mission" => self.fired(i),
                _ => (),
            }
        }
    }
    pub(super) fn start_event(&mut self) {
        if self.cfg.catalog != 1 {
            return;
        }
        self.data.ledger.decisions.clear();
        self.data.ledger.scanned.clear();
        self.data.ledger.reports.clear();
        self.data.ledger.silenced.clear();
        self.data.ledger.court = None;
        if self.phase() == self.cfg.anchor() {
            let mut l = std::mem::take(&mut self.data.ledger);
            l.night_hit = false;
            l.masks.clear();
            l.locks.clear();
            l.tips.clear();
            l.bell = false;
            l.outcome = false;
            l.altered = false;
            l.adverse.clear();
            l.intercept.clear();
            l.hard_hits.clear();
            l.veto = false;
            self.data.ledger = l;
            if !self.cfg.civil() {
                for p in &mut self.data.players {
                    p.history.protected_vote = false;
                }
            }
        }
        if self.phase() == self.cfg.office() {
            self.data.ledger.vetoed = false;
            if let Some(t) = self
                .data
                .ledger
                .next_captain
                .take()
                .filter(|t| !self.players[*t].dead)
            {
                if let Some(c) = &mut self.data.cabinet {
                    c.special = Some(t)
                } else {
                    self.data.captain = t
                }
            }
        }
    }
    pub(super) fn participants(&self) -> Vec<usize> {
        match self.phase() {
            "mission" => self.crew.clone(),
            "orders" => vec![self.captain, self.deputy],
            "strike" | "hunt" if !self.attempts.is_empty() => self.attempts.clone(),
            "turn" => self.active.clone(),
            _ => self.live(),
        }
    }
    fn can_act(&self, i: usize, r: &str, copy: bool) -> bool {
        let Some(def) = catalog::get(r) else {
            return false;
        };
        let h = &self.players[i].history;
        if self.cfg.binding(r) != self.phase() {
            return false;
        }
        if self.phase() == "mission"
            && ((def.scope == "on" && !self.crew.contains(&i))
                || (def.scope == "off" && self.crew.contains(&i)))
        {
            return false;
        }
        if self.cfg.mapped(r) {
            return false;
        }
        if !copy
            && ((limit(r) > 0 && h.charges >= limit(r) + h.bonus)
                || self.cfg.natural(r)
                || self.cfg.replacement(r).is_some())
        {
            return false;
        }
        let [good, bad] = self.ledger.counts;
        match r {
            "lamplighter" | "censor" | "special-prosecutor" | "usurper" => bad >= 2,
            "cartographer" | "sniper" => good >= 1,
            "gunslinger" => bad > h.charges || copy && bad > 0,
            "executioner" => bad >= 1,
            "kingmaker" if !matches!(self.phase(), "council" | "election" | "mission") => {
                good + bad >= 1
            }
            "kingmaker" => good >= 2,
            "opportunist" => {
                if self.players[i].evil {
                    good >= 2
                } else {
                    bad >= 2
                }
            }
            "writ-bearer" | "crosswind" if h.warrant.is_none() => {
                self.round < self.cfg.limit
                    || self
                        .cfg
                        .phases
                        .iter()
                        .skip(self.cursor + 1)
                        .any(|x| x.kind == self.phase())
            }
            "coroner" => false,
            _ => true,
        }
    }
    /// Whether the table could still believe someone living holds this role.
    pub(super) fn may_hold(&self, r: &str) -> bool {
        // A copied power can outlive the player who first held it.
        let copied = self.gains(&["echo", "thief"]);
        // Werewolf shows the dead, but a role set aside is never announced.
        let gone = self.role(r).is_none()
            && (self.cfg.separate_identity()
                || self.village.is_some() && self.players.iter().any(|p| p.role == r));
        self.cfg.uses(r) && (copied || !gone)
    }
    /// Whether a character here can pick up another power during play.
    fn gains(&self, roles: &[&str]) -> bool {
        roles
            .iter()
            .any(|r| self.cfg.uses(r) && !self.cfg.mapped(r))
    }
    /// Whether this role could act now, judged by public facts alone.
    fn may_call(&self, r: &str) -> bool {
        let [good, bad] = self.ledger.counts;
        self.may_hold(r)
            && self.cfg.binding(r) == self.phase()
            && !self.cfg.mapped(r)
            && !self.cfg.natural(r)
            && self.cfg.replacement(r).is_none()
            && match r {
                "lamplighter" | "censor" | "special-prosecutor" | "usurper" => bad >= 2,
                "cartographer" | "sniper" => good >= 1,
                "gunslinger" | "executioner" => bad >= 1,
                "kingmaker" => good + bad >= 1,
                "opportunist" => good >= 2 || bad >= 2,
                "coroner" => false,
                "phantom" => self.cfg.lone_phantom(),
                _ => !idle(r),
            }
    }
    fn may_act(&self) -> bool {
        // Some heirs gain a side check from a death.
        let heir = self.gains(&["inheritor", "estate-keeper"])
            && self.players.iter().any(|p| p.dead)
            && self.cfg.binding("fortune-teller") == self.phase();
        self.cfg.rules == 1 && (heir || self.cfg.roles.iter().any(|r| self.may_call(r)))
    }
    fn crew_mates(&self, i: usize, t: usize) -> bool {
        if self.phase() == "mission" {
            self.crew.contains(&i) && self.crew.contains(&t)
        } else {
            // Without a mission crew, use public seating distance, never secret allegiance.
            let d = i.abs_diff(t);
            d.min(self.players.len() - d) <= 1
        }
    }
    pub(super) fn reachable(&self, i: usize, t: usize) -> bool {
        self.cfg.catalog != 1
            || i == t
            || !matches!(self.talent(t), "unbound" | "recluse")
            || self.crew_mates(i, t)
    }
    /// Every seat named by a choice of two or three players.
    pub(super) fn group(&self, o: &OptionItem) -> Option<Vec<usize>> {
        match o.action.as_str() {
            "triple" => {
                let [b, c] = seats::unpack_pair(self.players.len(), o.card);
                Some(vec![o.target, b, c])
            }
            "pair" | "bond" | "crosswind" => Some(vec![o.target, o.card]),
            _ => None,
        }
    }
    fn skill_menu(&self, i: usize, r: &str) -> Options {
        let mut opts = vec![skip()];
        let h = &self.players[i].history;
        let targets: Vec<_> = (0..self.players.len())
            .filter(|t| {
                let p = &self.players[*t];
                if r == "coroner" {
                    return p.dead;
                }
                if *t == i || (p.dead && r != "tracker") || !self.reachable(i, *t) {
                    return false;
                }
                match r {
                    "charmer" => !p.history.charm,
                    "watch-captain" => h.guarded != Some(*t),
                    "sniper" if self.phase() == "mission" => self.crew.contains(t),
                    "writ-bearer" => h.warrant.is_none_or(|w| w == *t),
                    "tracker" => {
                        !p.independent
                            && self
                                .players
                                .iter()
                                .enumerate()
                                .any(|(j, q)| j != i && q.evil != p.evil && !q.independent)
                    }
                    _ => true,
                }
            })
            .collect();
        let pick = |t: usize, kind: &str, desc: &str| {
            OptionItem::new(format!("{desc} · {}", self.name(t)), kind, t)
        };
        match r {
            "cartographer" | "strategist" | "tailor" | "glassblower" | "twin-scribe"
            | "charmer" | "crosswind" | "sleuth" => {
                for &a in &targets {
                    if r == "charmer" {
                        opts.push(pick(a, "single", "Charm"))
                    }
                    for &b in targets.iter().filter(|b| **b > a) {
                        if r == "sleuth" {
                            for &c in targets.iter().filter(|c| **c > b) {
                                opts.push(
                                    OptionItem::new(self.names(&[a, b, c]), "triple", a)
                                        .card(seats::pack_pair(self.players.len(), b, c)),
                                )
                            }
                        } else {
                            opts.push(OptionItem::new(self.names(&[a, b]), "pair", a).card(b))
                        }
                    }
                }
            }
            "gambler" | "bookmaker" | "herald" => {
                opts.push(OptionItem::new("Predict a favorable result", "forecast", 0));
                opts.push(OptionItem::new("Predict an adverse result", "forecast", 1));
                if r == "gambler" {
                    for t in targets {
                        opts.push(pick(t, "single", "Inspect activity"))
                    }
                }
            }
            "censor" if !matches!(self.phase(), "council" | "election" | "mission") => {
                for t in targets {
                    opts.push(pick(t, "single", "Silence"))
                }
            }
            "mimic" | "smuggler" | "double-agent" | "lookout" | "fixer" | "censor" => {
                opts.push(OptionItem::new("Use power", "use", 0))
            }
            "advocate" if matches!(self.phase(), "trial" | "hearing") => {
                opts.push(OptionItem::new("Delay a case", "use", 0))
            }
            "archivist" | "renegade" => opts.push(OptionItem::new("Check privately", "use", 0)),
            "chancellor" if matches!(self.phase(), "council" | "mission" | "election") => {
                opts.push(OptionItem::new("Reject the proposal", "veto", 0))
            }
            "turncoat" | "quartermaster" => {
                for t in targets {
                    if r == "turncoat" {
                        opts.push(pick(t, "attack", "Strike"));
                        opts.push(pick(t, "shield", "Protect"))
                    } else {
                        opts.push(pick(t, "gift", "Give a charge"));
                        opts.push(pick(t, "single", "Inspect activity"))
                    }
                }
            }
            "augur" if matches!(self.phase(), "council" | "mission" | "election") => {
                for t in targets {
                    opts.push(pick(t, "augurGood", "Nominate and predict Good"));
                    opts.push(pick(t, "augurBad", "Nominate and predict Evil"))
                }
            }
            "phantom" if self.cfg.lone_phantom() => {
                for t in targets {
                    opts.push(pick(t, "single", "Send false trust note"))
                }
            }
            r if idle(r) => (),
            _ => {
                for t in targets {
                    let (kind, desc) = match r {
                        "assassin" | "sniper" | "usurper" | "gunslinger" | "executioner"
                        | "vigilante" => ("attack", "Strike"),
                        "guardian" | "hunter" | "watch-captain" | "ferryman" | "pardoner"
                        | "barrister" => ("shield", "Protect"),
                        "writ-bearer" if h.warrant.is_some() => ("attack", "Execute warrant"),
                        "writ-bearer" => ("single", "Serve warrant"),
                        "judge" | "magistrate" | "special-prosecutor" => {
                            ("suspect", "Nominate if evidence exists")
                        }
                        _ => ("single", "Choose"),
                    };
                    opts.push(pick(t, kind, desc))
                }
            }
        }
        opts
    }
    pub(super) fn offer_catalog(&mut self) {
        if self.cfg.catalog != 1
            || self.ledger.offered == self.tick
            || (self.phase() == "mission" && self.crew.is_empty())
        {
            self.goto("base");
            return;
        }
        self.data.ledger.offered = self.tick;
        let mut offers = vec![];
        for i in self.live() {
            let p = &self.players[i];
            let mut r = p.role.as_str();
            if !p.history.copied.is_empty() && self.can_act(i, &p.history.copied, true) {
                r = p.history.copied.as_str()
            }
            if !self.can_act(i, r, r != p.role) {
                continue;
            }
            let opts = self.skill_menu(i, r);
            if opts.len() > 1 {
                let name = &catalog::get(r).unwrap().name;
                offers.push((i, format!("{name} · choose a power or pass"), opts))
            }
        }
        if offers.is_empty() {
            if self.may_act() {
                self.open_empty("talents")
            } else {
                self.goto("base")
            }
            return;
        }
        self.open("talents", "action");
        for (i, s, o) in offers {
            self.ask(i, s, o)
        }
        self.veil()
    }
    pub(super) fn commit_catalog(&mut self, answers: Answers) {
        let choices: Vec<Cast> = answers
            .into_iter()
            .filter_map(|(i, o)| {
                if o.action == "skip" {
                    return None;
                }
                let p = &self.players[i];
                let h = &p.history;
                let r = if !h.copied.is_empty() && self.can_act(i, &h.copied, true) {
                    h.copied.clone()
                } else {
                    p.role.clone()
                };
                let targets = self.group(&o).unwrap_or_else(|| vec![o.target]);
                Some(Cast {
                    actor: i,
                    role: r,
                    targets,
                    action: o.action,
                })
            })
            .collect();
        let veto = matches!(self.phase(), "council" | "mission" | "election");
        if !veto {
            self.data.ledger.silenced = choices
                .iter()
                .filter(|c| matches!(c.role.as_str(), "chancellor" | "censor"))
                .map(|c| c.targets[0])
                .collect()
        }
        let mut request = None;
        for c in choices {
            let i = c.actor;
            let t = c.targets[0];
            let r = c.role.as_str();
            if self.ledger.silenced.contains(&i) {
                self.note(i, "Your action was canceled.");
                continue;
            }
            let copied = self.players[i].role != r;
            if copied {
                self.players[i].history.copied.clear()
            } else if !(r == "writ-bearer" && c.action != "attack") {
                self.players[i].history.charges += 1
            }
            self.data.active.push(i);
            self.fired(i);
            match r {
                "writ-bearer" if c.action != "attack" => {
                    self.note(t, "A warrant bears your name.");
                    self.players[i].history.warrant = Some(t)
                }
                "counterfeiter" => self.note(t, "A warrant bears your name."),
                "courier" | "forger" | "phantom" => self.note(t, "Someone here trusts you."),
                "ferryman" => self.data.ledger.intercept.push((t, i)),
                "watch-captain" => {
                    self.data.guards.push(t);
                    self.players[i].history.guarded = Some(t)
                }
                "guardian" | "hunter" => self.data.guards.push(t),
                "turncoat" if c.action == "shield" => self.data.guards.push(t),
                "veilwright" | "saboteur" => self.data.ledger.masks.push(t),
                "locksmith" => self.data.ledger.locks.push(t),
                "fixer" if !matches!(self.phase(), "mission" | "orders") => {
                    self.data.guards.push(i)
                }
                "nightbinder" => request = Some((i, t)),
                "chancellor" if veto => self.data.ledger.veto = true,
                "kingmaker" | "augur" if veto => {
                    if r == "augur" {
                        let predicts = c.action == "augurBad";
                        self.data.ledger.prediction = Some((i, predicts));
                        self.public(format!(
                            "The Augur predicts {}.",
                            if predicts {
                                "an adverse event"
                            } else {
                                "a favorable event"
                            }
                        ))
                    }
                    self.data.ledger.next_captain = Some(t);
                    self.public(format!("{} nominated {}.", self.name(i), self.name(t)))
                }
                "judge" | "magistrate" | "special-prosecutor" => self.data.ledger.court = Some(t),
                "advocate" | "pardoner" | "barrister"
                    if !matches!(self.phase(), "trial" | "hearing" | "vote") =>
                {
                    self.data.guards.push(t)
                }
                "charmer" => {
                    for j in &c.targets {
                        self.players[*j].history.charm = true;
                        self.note(*j, "You have been charmed. Your side is unchanged.")
                    }
                }
                "echo" | "thief" => self.transfer(i, t, r == "thief"),
                "quartermaster" if c.action == "gift" => self.give_charge(i, t),
                "gambler" | "herald" if c.action == "forecast" => self.public(format!(
                    "{} predicted a {} event.",
                    self.name(i),
                    if t == 1 { "bad" } else { "good" }
                )),
                _ => (),
            }
            self.data.ledger.decisions.push(c);
        }
        if let Some((i, t)) = request {
            self.open("support", "vote");
            for j in self.live() {
                if j != i && self.players[j].evil {
                    self.ask(
                        j,
                        format!("Support a strike on {}?", self.name(t)),
                        yes_no(),
                    )
                }
            }
            self.veil()
        } else if self.cfg.rules == 1 && self.may_call("nightbinder") {
            self.open_empty("support")
        } else {
            self.goto("base")
        }
    }
    pub(super) fn support(&mut self, a: Answers) {
        if a.iter().all(|(_, o)| o.action == "yes")
            && let Some(c) = self
                .ledger
                .decisions
                .iter()
                .find(|c| c.role == "nightbinder")
        {
            let (actor, target) = (c.actor, c.targets[0]);
            self.data.attacks.push(Attack {
                actor,
                target,
                power: 1,
                ..Default::default()
            })
        }
        self.goto("base")
    }
}

// Resolve committed choices against a single event snapshot. Scans consult
// apparent sides. Objective scoring and paired signals use actual sides.
impl Game {
    pub(super) fn cast(&self, id: &str) -> Option<&Cast> {
        self.ledger.decisions.iter().find(|c| c.role == id)
    }
    fn apparent(&self, i: usize, t: usize) -> bool {
        // The pack's helper is a villager to every inspection.
        let helper = self
            .village
            .as_ref()
            .is_some_and(|v| self.players[t].role == "minion" || v.recruit == Some(t));
        let e = self.players[t].evil && !helper;
        if self.ledger.locks.contains(&i) {
            return e;
        }
        if self.players[t].role == "phantom" && !self.cfg.uses("oracle") {
            return false;
        }
        e ^ self.ledger.masks.contains(&t)
    }
    pub(super) fn scan(&mut self, i: usize, t: usize) -> bool {
        let e = self.apparent(i, t);
        self.data.ledger.scanned.push(t);
        if !self.players[t].spent("firstScan") {
            self.players[t].mark("firstScan");
            match self.talent(t).to_owned().as_str() {
                "doorman" => {
                    self.fired(t);
                    self.pulse(t, "Knock · someone scanned you.")
                }
                "inkreader" => {
                    self.fired(t);
                    let s = self.apparent(t, i);
                    self.record(t, i, s);
                    self.report(
                        t,
                        format!("Your scanner · {} appears {}.", self.name(i), side(s)),
                    )
                }
                _ => (),
            }
        }
        e
    }
    pub(super) fn record(&mut self, i: usize, t: usize, e: bool) {
        let shared = self.shared.is_some();
        let p = &mut self.players[i];
        if !p.clues.iter().any(|(j, _)| *j == t) {
            p.clues.push((t, e));
            if shared {
                p.impressions.push(t);
            }
        }
    }
    fn inspection(&mut self, i: usize, t: usize) {
        let e = self.scan(i, t);
        self.record(i, t, e);
        self.report(i, format!("{} appears {}.", self.name(t), side(e)))
    }
    fn transfer(&mut self, i: usize, t: usize, steal: bool) {
        let r = self.players[t].role.clone();
        if transferable(&r) && self.remaining(t) > 0 {
            if steal {
                self.players[t].history.charges += 1;
                self.note(t, "One charge has been taken.")
            }
            self.report(
                i,
                format!(
                    "Acquired one use of {} at its next eligible event.",
                    catalog::get(&r).unwrap().name
                ),
            );
            self.players[i].history.copied = r;
        } else if !self.cfg.roles.iter().any(|r| transferable(r)) {
            if steal {
                self.inspection(i, t)
            } else {
                self.report(
                    i,
                    format!(
                        "Activity in previous event · {}",
                        yes(self.ledger.active_last.contains(&t))
                    ),
                )
            }
        } else {
            self.note(i, "No transferable charge.")
        }
    }
    fn remaining(&self, i: usize) -> usize {
        let p = &self.players[i];
        let l = limit(&p.role);
        if l == 0 {
            0
        } else {
            (l + p.history.bonus).saturating_sub(p.history.charges)
        }
    }
    fn give_charge(&mut self, i: usize, t: usize) {
        if transferable(&self.players[t].role) {
            self.players[t].history.bonus += 1;
            self.note(t, "An extra charge is available.");
            self.note(i, "Charge delivered.")
        } else {
            self.players[i].history.charges -= 1;
            self.note(i, "Charge returned. No eligible ability.")
        }
    }
    pub(super) fn track(&mut self, i: usize, t: usize) {
        let pool = (0..self.players.len())
            .filter(|j| {
                *j != i
                    && !self.players[*j].independent
                    && self.players[*j].evil != self.players[t].evil
            })
            .collect::<Vec<_>>();
        if let Some(partner) = self.any_one(&pool) {
            for j in [t, partner] {
                self.pulse(j, "You have been tracked.")
            }
        }
    }
    fn ring(&mut self) {
        if !self.ledger.bell {
            self.data.ledger.bell = true;
            self.public("A low bell sounds.");
            for p in &mut self.data.players {
                p.beep += 1
            }
        }
    }
    fn activity(&self, i: usize) -> String {
        let mut tags = vec![];
        for c in &self.ledger.decisions {
            if c.actor == i {
                tags.push(match c.action.as_str() {
                    "attack" => "attack",
                    "shield" => "protection",
                    _ => match c.role.as_str() {
                        "tracker" | "courier" | "forger" | "mimic" | "counterfeiter" => "signal",
                        "charmer" => "charm",
                        "judge" | "magistrate" | "special-prosecutor" => "trial",
                        _ => "investigation",
                    },
                })
            }
        }
        if self.attacks.iter().any(|a| a.actor == i) {
            tags.push("attack")
        }
        if tags.is_empty() {
            if self.active.contains(&i) {
                "activity"
            } else {
                "quiet"
            }
            .into()
        } else {
            tags.join(", ")
        }
    }
    fn credible(&mut self, i: usize) {
        self.data.ledger.tips.push(i);
        self.data.evidence = true;
        let judge = self
            .live()
            .into_iter()
            .find(|j| self.players[*j].judge || self.players[*j].role == "magistrate");
        if let Some(j) = judge {
            self.note(j, "An anonymous report confirms activity.")
        }
    }
    pub(super) fn finish_event(&mut self) {
        if self.cfg.catalog != 1 {
            return;
        }
        let primary = self.phase() == self.cfg.anchor();
        let choices = self.ledger.decisions.clone();
        let group = self.participants();
        let mut active = self.active.clone();
        active.sort_unstable();
        active.dedup();
        let adverse = self.ledger.adverse.clone();
        let bad = match self.phase() {
            "mission" | "orders" => self.ledger.outcome,
            "hunt" => self.night.is_some(),
            "strike" => self.attacks.iter().any(|a| a.night),
            "turn" => !adverse.is_empty(),
            _ => !adverse.is_empty(),
        };
        if primary {
            if !matches!(self.phase(), "hunt" | "strike") {
                self.event_track(bad);
            }
            if self.cfg.civil() && bad {
                self.civil_turnover()
            }
            if !self.cfg.has_scans() {
                for r in ["doorman", "inkreader"] {
                    if let Some(i) = self
                        .role(r)
                        .filter(|i| !self.players[*i].spent("firstScan"))
                    {
                        if r == "doorman" {
                            if group.contains(&i) || choices.iter().any(|c| c.targets.contains(&i))
                            {
                                self.pulse(i, "A private knock marks your involvement.");
                                self.players[i].mark("firstScan");
                                self.fired(i)
                            }
                        } else if let Some(t) = group.iter().find(|j| **j != i) {
                            self.inspection(i, *t);
                            self.players[i].mark("firstScan");
                        }
                    }
                }
            }
            if !matches!(self.phase(), "hunt" | "strike") {
                for t in &group {
                    self.players[*t].history.participated[usize::from(bad)] = true
                }
            }
            let total = self.ledger.counts.iter().sum::<usize>()
                + usize::from(matches!(self.phase(), "hunt" | "strike"));
            for i in self.live() {
                let r = self.talent(i).to_owned();
                if let Some(t) = self.players[i].history.watch.take() {
                    if r == "crosswind" {
                        let pair = seats::unpack_pair(self.players.len(), t);
                        let seen = pair.iter().any(|j| active.contains(j));
                        self.report(i, format!("Crosswind · at least one acted · {}", yes(seen)))
                    } else {
                        self.report(i, format!("Tail · {} · {}", self.name(t), self.activity(t)))
                    }
                }
                match r.as_str() {
                    "detective" | "ash-regent" => {
                        let found = active
                            .iter()
                            .any(|t| self.players[*t].evil == (r == "detective") && *t != i);
                        self.report(
                            i,
                            format!(
                                "{} power used · {}",
                                if r == "detective" { "Evil" } else { "Good" },
                                yes(found)
                            ),
                        );
                        if found {
                            self.credible(i)
                        }
                    }
                    "surveyor" if total == 2 => {
                        let seen = group
                            .iter()
                            .any(|t| self.players[*t].evil && self.ledger.former_group.contains(t));
                        self.report(
                            i,
                            format!(
                                "The first two groups shared an Evil participant · {}",
                                yes(seen)
                            ),
                        )
                    }
                    "night-clerk" if total == 2 => {
                        let repeat = adverse.iter().any(|t| self.ledger.previous.contains(t));
                        self.report(i, format!("Repeat adverse choice · {}", yes(repeat)))
                    }
                    "cardsharp"
                        if !self.players[i].spent("cardsharp")
                            && adverse.iter().any(|t| *t != i) =>
                    {
                        self.players[i].mark("cardsharp");
                        let tags = choices
                            .iter()
                            .filter(|c| {
                                c.targets.contains(&i)
                                    && !self.players[c.actor].evil
                                    && c.actor != i
                            })
                            .map(|c| self.activity(c.actor))
                            .collect::<Vec<_>>();
                        self.report(
                            i,
                            format!(
                                "Good powers directed at you · {}",
                                if tags.is_empty() {
                                    "none".into()
                                } else {
                                    tags.join(", ")
                                }
                            ),
                        );
                        if !tags.is_empty() {
                            self.credible(i)
                        }
                    }
                    "dissenter"
                        if !self.players[i].history.activated
                            && !matches!(self.cfg.office(), "election" | "mission" | "council") =>
                    {
                        self.report(
                            i,
                            format!(
                                "Evil activity · {}",
                                yes(active.iter().any(|t| self.players[*t].evil))
                            ),
                        )
                    }
                    "gallery-clerk"
                        if !matches!(self.cfg.court(), "trial" | "hearing" | "vote") =>
                    {
                        self.report(
                            i,
                            format!(
                                "Other active players · {}",
                                active.iter().filter(|t| **t != i).count()
                            ),
                        )
                    }
                    _ => (),
                }
            }
            self.data.ledger.active_last = active.clone();
            self.data.ledger.previous = adverse.clone();
            self.data.ledger.former_group = group.clone();
            for &t in &adverse {
                if self.cast("smuggler").is_none_or(|c| c.actor != t) {
                    self.players[t].history.recorded = true
                }
            }
            if adverse.iter().any(|&t| self.players[t].evil)
                || choices.iter().any(|c| {
                    !matches!(
                        c.role.as_str(),
                        "judge" | "special-prosecutor" | "magistrate" | "mimic"
                    )
                })
            {
                self.data.evidence = true
            }
        }
        let mut later = vec![];
        for c in &choices {
            let i = c.actor;
            let t = c.targets[0];
            let r = c.role.as_str();
            if self.players[i].dead {
                continue;
            }
            if c.action == "attack" {
                if r == "assassin" {
                    self.public("An assassination was attempted.");
                    self.data.evidence = true;
                    if let Some(w) = self.live().into_iter().find(|x| self.players[*x].witness)
                        && self.data.random.pick(100) < 20
                    {
                        self.learn(w, i);
                        self.note(w, format!("{} is the Assassin.", self.name(i)))
                    }
                    if self.data.random.pick(100) >= 100 - 20 * (self.round - 1).min(4) {
                        self.note(i, "Your shot missed.");
                        continue;
                    }
                }
                if r == "executioner" {
                    self.data.ledger.hard_hits.push((i, t))
                }
                self.data.attacks.push(Attack {
                    actor: i,
                    target: t,
                    power: 1,
                    ..Default::default()
                });
                continue;
            }
            match r {
                "lamplighter" | "fortune-teller" | "opportunist" | "seer" => self.inspection(i, t),
                "cartographer" | "strategist" | "twin-scribe" => {
                    if r != "twin-scribe" || c.targets.iter().any(|x| active.contains(x)) {
                        let same = self.scan(i, t) == self.scan(i, c.targets[1]);
                        self.report(i, format!("Matching apparent sides · {}", yes(same)))
                    } else {
                        self.report(i, "Neither target acted.")
                    }
                }
                "inspector" | "salvager" | "examiner" => {
                    let found = adverse.contains(&t);
                    self.report(
                        i,
                        format!(
                            "{} · adverse choice · {}{}",
                            self.name(t),
                            yes(found),
                            if r == "examiner" && !found {
                                format!(" · power used · {}", yes(active.contains(&t)))
                            } else {
                                String::new()
                            }
                        ),
                    );
                    if found || r == "examiner" && active.contains(&t) {
                        self.credible(i)
                    }
                }
                "tracker" => self.track(i, t),
                "mimic" => self.ring(),

                "glassblower" if c.targets.iter().any(|j| active.contains(j)) => {
                    for j in &c.targets {
                        self.pulse(*j, "Amber signal · at least one of you acted.")
                    }
                }
                "crosswind" => {
                    let pair = seats::pack_pair(self.players.len(), t, c.targets[1]);
                    self.players[i].history.watch = Some(pair)
                }
                "tail" => {
                    self.players[i].history.watch = Some(t);
                    self.report(i, format!("Tail · {} · {}", self.name(t), self.activity(t)))
                }
                "double-agent" => {
                    let mut sides = [false, false];
                    for j in &active {
                        if *j != i {
                            sides[usize::from(self.players[*j].evil)] = true
                        }
                    }
                    let flip = self.data.random.pick(4);
                    if flip < 2 {
                        sides[flip] = !sides[flip]
                    }
                    self.report(
                        i,
                        format!(
                            "Unverified activity · Good {} · Evil {}",
                            yes(sides[0]),
                            yes(sides[1])
                        ),
                    )
                }
                "archivist" => self.report(
                    i,
                    format!(
                        "The published result was altered · {}",
                        yes(self.ledger.altered)
                    ),
                ),
                "lookout" => self.report(
                    i,
                    format!(
                        "A participant acted · {}",
                        yes(group.iter().any(|j| *j != i && active.contains(j)))
                    ),
                ),
                "informant" if self.cfg.civil() => self.report(
                    t,
                    format!(
                        "Sealed record · original Quiet · {}",
                        yes(!adverse.is_empty())
                    ),
                ),
                "informant" => self.players[i].history.heir = Some((t, !adverse.is_empty())),
                "tailor" if self.cfg.civil() => self.report(
                    i,
                    format!(
                        "Serving official among the pair · {}",
                        yes(c.targets.iter().any(|j| group.contains(j)))
                    ),
                ),
                "tailor" => self.report(
                    i,
                    format!(
                        "At least one protected · {}",
                        yes(c.targets.iter().any(|j| self.guards.contains(j)))
                    ),
                ),
                "sleuth" => self.report(
                    i,
                    format!(
                        "Active targets · {}",
                        c.targets.iter().filter(|j| active.contains(j)).count()
                    ),
                ),
                "renegade" => self.report(
                    i,
                    format!(
                        "A leader participated · {}",
                        yes(group.iter().any(|j| self.players[*j].leader))
                    ),
                ),
                "eavesdropper" | "wiretapper" | "locksmith" => later.push((i, t, r)),
                "bookmaker" | "gambler" | "herald" if c.action == "forecast" => {
                    let correct = (t == 1) == bad;
                    let count = group
                        .iter()
                        .filter(|j| **j != i && active.contains(j))
                        .count()
                        .min(2);
                    if r == "herald" {
                        self.public(format!(
                            "{} predicted correctly · {}",
                            self.name(i),
                            yes(correct)
                        ))
                    } else if correct {
                        self.report(
                            i,
                            format!(
                                "Correct forecast · active participants · {count} (maximum two)"
                            ),
                        );
                        if r == "gambler" {
                            self.players[i].history.bonus += 1
                        }
                        if r == "bookmaker" && (bad || count > 0) {
                            self.credible(i)
                        }
                    } else {
                        self.note(i, "The forecast was incorrect.")
                    }
                }
                "quartermaster" if c.action == "gift" => (),
                "gambler" | "quartermaster" | "survivor" | "scavenger" | "recycler"
                | "deflector" | "improviser" | "pickpocket" => {
                    let found = active.contains(&t);
                    self.report(i, format!("{} used a power · {}", self.name(t), yes(found)));
                    if r == "deflector" && found {
                        self.players[i].history.protected_vote = true
                    }
                }
                "kingmaker" | "augur"
                    if !matches!(self.phase(), "council" | "mission" | "election") =>
                {
                    self.inspection(t, i)
                }
                _ => (),
            }
        }
        for (i, t, role) in later {
            let (question, answer) = match role {
                "eavesdropper" => ("Received a report", self.ledger.reports.contains(&t)),
                "wiretapper" => ("Submitted verified evidence", self.ledger.tips.contains(&t)),
                _ => (
                    "Tampering attempted",
                    !self.ledger.masks.is_empty() && self.ledger.reports.contains(&t),
                ),
            };
            self.report(
                i,
                format!("{} · {question} · {}", self.name(t), yes(answer)),
            )
        }
        if primary {
            let cfg = self.cfg.clone();
            let mapped = |r: &str| cfg.mapped(r);
            for i in self.live() {
                let p = &mut self.players[i];
                let h = &mut p.history;
                let n = match p.role.as_str() {
                    r if mapped(r) => 0,
                    "improviser" if h.charges >= 2 && h.recovered == 0 => 2,
                    "recycler" if h.charges > h.recovered && h.recovered < 2 => 1,
                    "salvager" if bad && h.charges > 0 && h.recovered == 0 => 1,
                    _ => 0,
                };
                if n > 0 {
                    h.recovered += n;
                    h.bonus += n;
                    self.note(i, format!("Restored {n} use(s)."))
                }
            }
        }
    }
    pub(super) fn catalog_death(&mut self, t: usize) {
        if self.cfg.catalog != 1 {
            return;
        }
        let previous = self.players[t].history.recorded;
        let unused = self.remaining(t) > 0;
        let last = self.players[t].history.last_clue.clone();
        match self.talent(t).to_owned().as_str() {
            "bellkeeper" => {
                self.fired(t);
                self.ring()
            }
            "informant" => {
                if let Some((i, truth)) = self.players[t]
                    .history
                    .heir
                    .filter(|(i, _)| !self.players[*i].dead)
                {
                    self.report(
                        i,
                        format!("Your sealed record · adverse choice · {}", yes(truth)),
                    )
                }
            }
            "last-word" => {
                let good = self
                    .live()
                    .into_iter()
                    .filter(|i| self.players[*i].side() == "good")
                    .collect::<Vec<_>>();
                if let Some(i) = self.any_one(&good) {
                    self.fired(t);
                    self.pulse(i, "A fallen player suspected you.")
                }
            }
            _ => (),
        }
        for i in self.live() {
            let r = self.talent(i).to_owned();
            let h = &self.players[i].history;
            if r == "scavenger" && h.charges > 0 && h.recovered == 0 {
                self.players[i].history.recovered = 1;
                self.players[i].history.bonus += 1;
                self.note(i, "Recovered one scan.")
            }
            if self.players[i].spent("inherit") {
                continue;
            }
            match r.as_str() {
                "second-chair" if !self.players[t].evil && last.is_empty() => {
                    self.report(i, format!("Fallen ally verified · {}", self.name(t)))
                }
                "second-chair" if !self.players[t].evil && !last.is_empty() => {
                    self.report(i, format!("Inherited clue · {last}"))
                }
                "wakekeeper" => self.report(
                    i,
                    format!(
                        "The fallen player had an adverse record · {}",
                        yes(previous)
                    ),
                ),
                "undertaker" => self.report(
                    i,
                    format!("The fallen player had a charge left · {}", yes(unused)),
                ),
                "estate-keeper" | "inheritor" => {
                    if r == "inheritor" && (!unused || !transferable(&self.players[t].role)) {
                        self.players[i].history.copied = "fortune-teller".into();
                        self.report(i, "Inherited one side check.")
                    } else {
                        self.report(i, format!("Unused power · {}", yes(unused)));
                        self.transfer(i, t, false);
                    }
                }
                "coroner" => {
                    self.fired(i);
                    self.public(format!(
                        "Coroner · {} had an adverse record · {}",
                        self.name(t),
                        yes(previous)
                    ))
                }
                _ => continue,
            }
            self.players[i].mark("inherit")
        }
    }
    pub(super) fn personal_goal(&self, i: usize) -> bool {
        let p = &self.players[i];
        let h = &p.history;
        match self.talent(i) {
            "survivor" => h.claim,
            "charmer" => {
                !p.dead
                    && self.live().len() > 1
                    && self
                        .live()
                        .iter()
                        .all(|t| *t == i || self.players[*t].history.charm)
            }
            "last-witness" if self.cfg.civil() => {
                self.enacted.iter().sum::<usize>() >= 2 && self.ledger.former_group.contains(&i)
            }
            "last-witness" if self.cfg.anchor() != "mission" => {
                !p.dead
                    && self
                        .live()
                        .iter()
                        .all(|j| *j == i || self.players[*j].side() != p.side())
            }
            "last-witness" => {
                !p.dead
                    && (self.live().len() == 1
                        || (self.players.iter().any(|q| q.dead)
                            && self.ledger.former_group.contains(&i)))
            }
            "renegade" => {
                let goal = &self.cfg.objective;
                (goal.survive || goal.protect_both)
                    && (!goal.survive || !p.dead)
                    && (!goal.protect_both
                        || if p.independent {
                            p.protected == [true, true]
                        } else {
                            h.participated == [true, true]
                        })
            }
            _ => false,
        }
    }
}

impl Game {
    pub(super) fn guard_stops(&self, a: &Attack) -> bool {
        let needed = if self.ledger.hard_hits.contains(&(a.actor, a.target)) {
            2
        } else {
            1
        };
        self.guards.iter().filter(|x| **x == a.target).count() >= needed
    }
    pub(super) fn intercept_hit(&mut self, a: &Attack) -> bool {
        if self.guard_stops(a) || a.night && self.disclosed.contains(&a.target) {
            return false;
        }
        let pool = self
            .ledger
            .intercept
            .iter()
            .filter_map(|(target, guard)| {
                (*target == a.target && !self.players[*guard].dead).then_some(*guard)
            })
            .collect::<Vec<_>>();
        if let Some(guard) = self.any_one(&pool) {
            if self.ledger.hard_hits.contains(&(a.actor, a.target)) {
                self.data.ledger.hard_hits.push((a.actor, guard))
            }
            self.data.ledger.intercept.clear();
            self.data.attacks[0].target = guard;
            self.goto("attacks");
            true
        } else {
            false
        }
    }
    pub(super) fn resist_hit(&mut self, a: &Attack) -> bool {
        let t = a.target;
        let r = self.talent(t).to_owned();
        if self.players[t].spent("resist") {
            return false;
        }
        match r.as_str() {
            "martyr" => self.inspection(t, a.actor),
            "soldier" | "sanctuary" => self.pulse(t, "Your protection stopped a hit."),
            "stonewall" if !matches!(self.cfg.court(), "trial" | "hearing" | "vote") => {
                self.note(t, "Stonewall stopped a hit.")
            }
            "survivor" if self.remaining(t) >= 2 => {
                self.players[t].history.charges += 2;
                self.players[t].history.claim = true;
                self.note(t, "You escaped the hit and secured your personal win.")
            }
            "pickpocket" => {
                if self.remaining(a.actor) > 0 && transferable(&self.players[a.actor].role) {
                    self.players[a.actor].history.charges += 1;
                    self.players[t].history.bonus += 1;
                    self.note(t, "Survived and recovered a charge.")
                } else {
                    self.note(t, "Survived. No spare charge was available.")
                }
            }
            _ => return false,
        }
        self.players[t].mark("resist");
        self.fired(t);
        true
    }
    /// The Gambit talent a seat plays, or nothing when the table itself runs
    /// that character's reference power.
    pub(super) fn talent(&self, i: usize) -> &str {
        let r = self.players[i].role.as_str();
        if self.cfg.mapped(r) { "" } else { r }
    }
    pub(super) fn gifted(&self, id: &str) -> Option<usize> {
        self.role(id).filter(|_| !self.cfg.mapped(id))
    }
    pub(super) fn recast(&mut self, step: &str) -> bool {
        if self.ledger.vetoed || self.cast("censor").is_none() {
            return false;
        }
        self.data.ledger.vetoed = true;
        self.public("The Censor calls for a replacement ballot.");
        self.vote(
            format!("Reconsider {} as captain?", self.name(self.captain)),
            step,
        );
        true
    }
    pub(super) fn rejection_info(&mut self, a: &Answers) {
        let yeses = a.iter().filter(|(_, o)| o.action == "yes").count();
        let no = a.iter().filter(|(_, o)| o.action == "no").count();
        if (no == yeses + 1 || no > 0 && no == yeses)
            && let Some(i) = self
                .role("dissenter")
                .filter(|i| !self.players[*i].history.activated)
        {
            let rival = a
                .iter()
                .any(|(j, o)| o.action == "yes" && self.players[*j].evil);
            self.report(i, format!("An Evil player approved · {}", yes(rival)))
        }
    }
    pub(super) fn open_adapted_case(&mut self) -> bool {
        if let Some(t) = self
            .data
            .ledger
            .postponed
            .take()
            .filter(|t| !self.players[*t].dead)
        {
            self.public(format!(
                "The postponed case against {} resumes.",
                self.name(t)
            ));
            self.try_case(t);
            return true;
        }
        if self.evidence
            && let Some(t) = self
                .data
                .ledger
                .court
                .take()
                .filter(|t| !self.players[*t].dead)
        {
            self.try_case(t);
            return true;
        }
        false
    }
    pub(super) fn try_case(&mut self, t: usize) {
        self.data.suspect = Some(t);
        self.data.evidence = false;
        if self.cast("advocate").is_some() {
            self.data.ledger.postponed = Some(t);
            self.public("The Advocate postponed this case.");
            self.goto("lock");
            return;
        }
        if let Some(i) = self.gifted("gallery-clerk") {
            self.report(
                i,
                format!(
                    "Other active players · {}",
                    self.ledger.active_last.iter().filter(|t| **t != i).count()
                ),
            )
        }
        self.vote(format!("Sentence {}?", self.name(t)), "sentence")
    }
    pub(super) fn sentence_extra(&mut self, a: Answers) {
        let count = a.iter().filter(|(_, o)| o.action == "yes").count();
        if let Some(t) = self.data.suspect.take() {
            self.convict_by(
                t,
                count,
                if self.shared.is_some() {
                    a.len()
                } else {
                    self.live().len()
                },
            )
        }
    }
    pub(super) fn convict(&mut self, t: usize, count: usize) {
        self.convict_by(t, count, self.live().len())
    }
    pub(super) fn convict_by(&mut self, t: usize, count: usize, eligible: usize) {
        let mut needed = eligible / 2 + 1;
        if self.talent(t) == "stonewall" {
            needed += 1;
            self.fired(t)
        }
        if self.cast("barrister").is_some_and(|c| c.targets[0] == t) {
            needed += 1
        }
        if count < needed {
            self.public("There were not enough votes to convict.");
            return;
        }
        if self.stayed(t) {
            return;
        }
        if self.tryal.is_some() {
            self.tryal_convict(t)
        } else {
            self.kill(t)
        }
    }
    /// A pardon or a protected vote cancels a sentence that would have passed.
    pub(super) fn stayed(&mut self, t: usize) -> bool {
        if self.players[t].history.protected_vote
            || self.cast("pardoner").is_some_and(|c| c.targets[0] == t)
            || self.phase() == "vote" && self.cast("advocate").is_some_and(|c| c.targets[0] == t)
        {
            self.public(format!("The sentence against {} was stayed.", self.name(t)));
            return true;
        }
        false
    }
}

impl Game {
    pub(super) fn event_track(&mut self, bad: bool) {
        self.data.ledger.counts[usize::from(bad)] += 1;
        if matches!(self.cfg.anchor(), "hunt" | "strike") {
            for p in self.data.players.iter_mut().filter(|p| !p.dead) {
                p.history.participated[usize::from(bad)] = true;
            }
        }
        if let Some((_, prediction)) = self.data.ledger.prediction.take() {
            self.public(if prediction == bad {
                "The Augur's prediction was correct."
            } else {
                "The Augur's prediction was wrong."
            })
        }
    }
    pub(super) fn civil_guard(&mut self) -> bool {
        if self.cfg.catalog != 1 || !self.cfg.civil() {
            return false;
        }
        for (i, t) in [(self.captain, self.deputy), (self.deputy, self.captain)] {
            if self.guards.contains(&i) || self.ledger.intercept.iter().any(|(q, _)| *q == i) {
                self.public("A protected official changed the order.");
                return true;
            }
            if self.players[i].spent("resist") {
                continue;
            }
            match self.players[i].role.as_str() {
                "soldier" | "sanctuary" | "stonewall" => {
                    self.pulse(i, "You stopped a Quiet order.")
                }
                "martyr" => self.inspection(i, t),
                "pickpocket" => self.players[i].history.bonus += 1,
                "survivor" if self.remaining(i) >= 2 => {
                    self.players[i].history.charges += 2;
                    self.players[i].history.claim = true
                }
                "deflector" if self.players[i].history.protected_vote => {
                    self.players[i].history.protected_vote = false
                }
                _ => continue,
            }
            self.players[i].mark("resist");
            self.fired(i);
            self.public("A protected official changed the order.");
            return true;
        }
        false
    }
    fn civil_turnover(&mut self) {
        let t = self.deputy;
        for i in self.live() {
            if self.players[i].spent("inherit") {
                continue;
            }
            let r = self.players[i].role.clone();
            match r.as_str() {
                "bellkeeper" => {
                    self.ring();
                    self.fired(i)
                }
                "last-word" => {
                    let good = self
                        .live()
                        .into_iter()
                        .filter(|j| self.players[*j].side() == "good")
                        .collect::<Vec<_>>();
                    if let Some(j) = self.any_one(&good) {
                        self.pulse(j, "An outgoing official suspects you.");
                        self.fired(i)
                    }
                }
                "second-chair" | "inheritor" => self.inspection(i, t),
                "coroner" | "wakekeeper" => {
                    let text = format!(
                        "The outgoing deputy had a prior adverse record · {}",
                        yes(self.players[t].history.recorded)
                    );
                    if r == "coroner" {
                        self.public(text);
                        self.fired(i)
                    } else {
                        self.report(i, text)
                    }
                }
                "estate-keeper" | "undertaker" => {
                    self.report(
                        i,
                        format!(
                            "Unused charge held by the deputy · {}",
                            yes(self.remaining(t) > 0)
                        ),
                    );
                    if r == "estate-keeper" {
                        self.players[i].history.copied = "fortune-teller".into()
                    }
                }
                "scavenger" if self.players[i].history.charges > 0 => {
                    self.players[i].history.bonus += 1;
                    self.note(i, "Recovered one scan.")
                }
                _ => continue,
            }
            self.players[i].mark("inherit")
        }
    }
}
