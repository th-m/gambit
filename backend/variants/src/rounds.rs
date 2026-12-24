use super::*;

fn approved(votes: &Answers) -> bool {
    let yes = votes.iter().filter(|(_, o)| o.action == "yes").count();
    let no = votes.iter().filter(|(_, o)| o.action == "no").count();
    yes > no
}

impl Game {
    pub(super) fn begin_round(&mut self) {
        if self.live().len() < 2 {
            self.forced_end = true;
            self.goto("lock");
            return;
        }
        match self.phase() {
            "council" => self.council(),
            "mission" => {
                if self.crew.is_empty() {
                    self.council()
                } else {
                    self.mission()
                }
            }
            "election" => self.election(),
            "orders" => self.orders(),
            "hunt" | "strike" => self.propose_hit(),
            "disclose" => self.disclose(),
            "hearing" | "trial" => self.charge(),
            "vote" => self.day_vote(),
            _ => self.goto("lock"),
        }
    }

    pub(super) fn rotate(&mut self, healthy: bool) {
        let n = self.players.len();
        for _ in 0..n {
            self.data.captain = (self.captain + 1) % n;
            let p = &self.players[self.captain];
            if !p.dead && (!healthy || p.injuries.is_empty()) {
                break;
            }
        }
    }
    fn crew_size(&self) -> usize {
        let n = self
            .players
            .iter()
            .filter(|p| !p.dead && p.injuries.is_empty())
            .count();
        let size = match n {
            0..=4 => [2, 2, 2, 2, 2],
            5 => [2, 3, 2, 3, 3],
            6 => [2, 3, 4, 3, 4],
            7 => [2, 3, 3, 4, 4],
            _ => [3, 4, 4, 5, 5],
        }[self.missions.min(4)];
        n.min(size)
    }
    fn council(&mut self) {
        if self.quest.is_some() {
            return self.propose_crew();
        }
        if self.crew_size() < 2 {
            self.forced_end = true;
            self.goto("lock");
            return;
        }
        self.data.crew.clear();
        if self.players[self.captain].dead || !self.players[self.captain].injuries.is_empty() {
            self.rotate(true)
        }
        self.vote(
            format!("Approve {} as captain?", self.name(self.captain)),
            "approve",
        )
    }
    fn point(&mut self, good: bool) {
        let side = (!good) as usize;
        self.data.points[side] += 1;
        self.data.score[side] += 1;
        self.data.last = Some(side);
    }
    fn council_votes(&mut self, a: Answers) {
        self.rejection_info(&a);
        let veto = std::mem::take(&mut self.data.ledger.veto);
        if approved(&a) && !veto {
            let c = self.captain;
            self.data.crew.push(c);
            self.public(format!("{} is captain.", self.name(c)));
            self.choose_crew();
        } else {
            self.data.proposals += 1;
            self.rotate(true);
            if self.proposals == 3 {
                self.data.proposals = 0;
                self.public("Three rejected proposals. Evil earns a point.");
                self.point(false);
                self.data.skipped = self.phase() == "council";
                if self.phase() == "mission" {
                    self.advance()
                } else {
                    self.goto("lock")
                }
            } else {
                self.council()
            }
        }
    }
    fn choose_crew(&mut self) {
        let size = self.crew_size();
        if self.crew.len() >= size {
            self.data.proposals = 0;
            self.public(format!("Mission crew · {}.", self.names(&self.crew)));
            self.rotate(true);
            if self.phase() == "mission" {
                if self.cfg.catalog == 1 && self.ledger.offered != self.tick {
                    self.offer_catalog()
                } else {
                    self.mission()
                }
            } else {
                self.goto("lock")
            }
            return;
        }
        let eligible = self
            .live()
            .into_iter()
            .filter(|i| !self.crew.contains(i) && self.players[*i].injuries.is_empty())
            .collect::<Vec<_>>();
        self.open("crew", "team");
        self.ask(
            self.captain,
            format!(
                "Choose a crewmate · {} of {size} seats filled",
                self.crew.len()
            ),
            self.targets(&eligible, "crew"),
        );
    }
    pub(super) fn mission(&mut self) {
        if self
            .crew
            .iter()
            .any(|i| self.players[*i].dead || !self.players[*i].injuries.is_empty())
        {
            self.council();
            return;
        }
        self.open("ballot", "vote");
        for i in self.crew.clone() {
            let p = &self.players[i];
            let mut choices = vec![skip()];
            if p.evil {
                choices.push(OptionItem::new("Fail", "fail", 0))
            }
            if p.role == "saboteur"
                && !p.spent("bonus")
                && (self.quest.is_none() || self.cfg.option("extraFail"))
            {
                choices.push(OptionItem::new("Fail + extra Fail", "bonus", 0))
            }
            let shoot = (p.role == "assassin" && self.quest.is_none())
                || (p.role == "vigilante" && !self.cfg.custom("vigilante", "attack"));
            if shoot && !p.spent("shot") {
                for t in self
                    .live()
                    .into_iter()
                    .filter(|x| *x != i && self.reachable(i, *x))
                {
                    let label = format!("strike {}", self.name(t));
                    choices.push(OptionItem::new(format!("Pass + {label}"), "fire", t));
                    if p.evil {
                        choices.push(OptionItem::new(format!("Fail + {label}"), "betray", t))
                    }
                }
            }
            self.ask(
                i,
                "Commit your secret ballot and optional mission action",
                choices,
            );
        }
    }
    fn ballots(&mut self, a: Answers) {
        let sabotaged = a
            .iter()
            .filter(|(_, o)| matches!(o.action.as_str(), "bonus" | "fail" | "betray"))
            .count();
        let executed = a.len() - sabotaged;
        let leader = self.quest.as_ref().and_then(|q| q.leader);
        let mut fail = 0;
        let mut shots = Vec::new();
        for (i, choice) in a {
            if matches!(choice.action.as_str(), "bonus" | "fail" | "betray") {
                self.data.ledger.adverse.push(i)
            }
            if matches!(choice.action.as_str(), "bonus" | "fire" | "betray") {
                self.fired(i)
            }
            match choice.action.as_str() {
                "fail" | "betray" => fail += 1,
                "bonus" => {
                    fail += 2;
                    self.players[i].mark("bonus");
                    self.data.active.push(i)
                }
                _ => (),
            }
            if matches!(choice.action.as_str(), "fire" | "betray") {
                self.players[i].mark("shot");
                self.data.active.push(i);
                shots.push((i, choice.target));
            }
        }
        let number = match self.quest {
            Some(_) => self.quest_played(),
            None => self.missions + 1,
        };
        self.data.missions += 1;
        let table = if self.quest.is_some() {
            self.players.len()
        } else {
            self.live().len()
        };
        let needed = if number == 4 && table >= 7 { 2 } else { 1 };
        self.data.ledger.altered = fail != self.ledger.adverse.len();
        if self.cast("fixer").is_some() {
            self.data.ledger.altered = fail > 0;
            fail = 0;
        }
        self.data.ledger.outcome = fail >= needed;
        if let Some(board) = &mut self.shared {
            board.missions.push(json!({"number":number,"leader":leader,"crew":self.data.crew,"votes":board.ballot,"executed":executed,"sabotaged":sabotaged,"passed":fail<needed}));
        }
        self.point(fail < needed);
        self.public(format!(
            "Mission {number} {} · {fail} Fail votes.",
            if fail < needed { "passed" } else { "failed" }
        ));
        self.data.evidence = fail > 0 || !self.active.is_empty();
        for (i, t) in shots {
            let assassin = self.players[i].role == "assassin";
            if assassin {
                self.public("An assassination was attempted. This qualifies as evidence.");
                if let Some(w) = self.live().into_iter().find(|x| self.players[*x].witness) {
                    let chance = if self.crew.contains(&w) { 60 } else { 20 };
                    if self.data.random.pick(100) < chance {
                        self.note(w, format!("{} is the Assassin.", self.name(i)));
                        self.learn(w, i);
                    }
                }
            }
            let chance = [100, 80, 60, 40, 20][(self.missions - 1).min(4)];
            if !assassin || self.data.random.pick(100) < chance {
                self.data.attacks.push(Attack {
                    actor: i,
                    target: t,
                    power: 1,
                    clock: String::new(),
                    night: false,
                })
            } else {
                self.note(i, "Your shot missed.")
            }
        }
        self.goto("lock")
    }
    fn election(&mut self) {
        if self.cabinet.is_some() {
            return self.nominate();
        }
        self.data.ticket = false;
        if self.players[self.captain].dead {
            self.rotate(false)
        }
        let others = self
            .live()
            .into_iter()
            .filter(|q| *q != self.captain)
            .collect::<Vec<_>>();
        self.open("nominate", "team");
        self.ask(
            self.captain,
            "Nominate a deputy",
            self.targets(&others, "nominate"),
        )
    }
    fn elect(&mut self, a: Answers) {
        self.rejection_info(&a);
        let veto = std::mem::take(&mut self.data.ledger.veto);
        self.data.ticket = approved(&a) && !veto;
        if self.ticket {
            self.public(format!(
                "{} and {} were elected.",
                self.name(self.captain),
                self.name(self.deputy)
            ));
            // Latch the claim against orders enacted BEFORE this election.
            if self.players[self.captain].role == "usurper"
                && self
                    .cfg
                    .victory
                    .iter()
                    .any(|w| w.kind == "usurper" && self.enacted[1] >= w.threshold)
            {
                self.fired(self.captain);
                self.data.mandate = true;
            }
        } else {
            self.public("The ticket was rejected. No order will be issued.");
            self.rotate(false);
        }
        self.goto("lock");
    }
    pub(super) fn order_options(&self, verb: &str) -> Options {
        self.order
            .iter()
            .enumerate()
            .map(|(i, q)| OptionItem::new(if *q { "Quiet" } else { "Open" }, verb, i))
            .collect()
    }
    fn orders(&mut self) {
        if self.cabinet.is_some() {
            return self.legislate();
        }
        if !self.ticket || self.players[self.captain].dead || self.players[self.deputy].dead {
            self.data.ticket = false;
            self.goto("lock");
            return;
        }
        self.data.order = (0..3).map(|_| self.data.random.pick(2) == 1).collect();
        self.data.original_order = self.order.iter().filter(|q| **q).count();
        self.open("discard", "action");
        self.ask(
            self.captain,
            "Discard one order privately",
            self.order_options("discard"),
        );
    }
    fn accounts(&mut self, choice: usize) {
        self.data.quiet = self.order[choice];
        self.open("accounts", "action");
        for (i, n) in [(self.captain, 3), (self.deputy, 2)] {
            let choices = (0..=n)
                .map(|k| OptionItem::new(format!("{k} Quiet, {} Open", n - k), "account", k))
                .collect();
            self.ask(
                i,
                "Commit your public account of the orders you saw",
                choices,
            )
        }
    }
    fn enact(&mut self, a: Answers) {
        for (i, o) in a {
            self.public(format!("{} reported {}.", self.name(i), o.label))
        }
        if self.quiet {
            let d = self.deputy;
            self.data.ledger.adverse.push(d)
        }
        let q = self.quiet && self.cast("fixer").is_none() && !self.civil_guard();
        self.data.ledger.altered = q != self.quiet;
        self.data.ledger.outcome = q;
        self.data.score[q as usize] += 1;
        self.data.enacted[q as usize] += 1;
        self.data.ticket = false;
        self.public(if q {
            "A Quiet order was enacted."
        } else {
            "An Open order was enacted."
        });
        self.rotate(false);
        self.goto("lock")
    }
    fn disclose(&mut self) {
        self.data.disclosed.clear();
        self.open("facts", "action");
        for i in self.live() {
            let mut opts = vec![OptionItem::new("Keep private", "skip", 0)];
            if !self.players[i].spent("disclosure") {
                opts.push(OptionItem::new(
                    format!("Disclose · {}", self.players[i].secret),
                    "disclose",
                    0,
                ));
            }
            self.ask(i, "Disclose a fact once to block tonight’s strike?", opts)
        }
    }
    fn start_disclosures(&mut self, a: Answers) {
        for (i, o) in a {
            if o.action == "disclose" {
                self.players[i].mark("disclosure");
                self.data.disclosed.push(i);
                self.public(format!(
                    "{} disclosed a fact. {}.",
                    self.name(i),
                    self.players[i].secret
                ));
            }
        }
        self.goto("lock");
    }
    fn propose_hit(&mut self) {
        self.data.threat = None;
        self.data.evidence = false;
        self.data.attempts.clear();
        if self.village.is_some() {
            return self.pack_wakes();
        }
        if self.tryal.is_some() {
            return self.tryal_night();
        }
        let hearing = self.phase() == "strike";
        let speaker = if hearing {
            self.role("nightbinder")
        } else {
            self.live().into_iter().find(|i| self.players[*i].evil)
        };
        let Some(s) = speaker else {
            self.inspect();
            return;
        };
        let victims = self
            .live()
            .into_iter()
            .filter(|i| !self.players[*i].evil)
            .collect::<Vec<_>>();
        let mut choices = vec![OptionItem::new("Stand down", "skip", 0)];
        choices.extend(self.targets(&victims, "target"));
        self.open("threat", "action");
        self.ask(s, "Propose a private strike", choices)
    }
    fn confirm_hit(&mut self, a: Answers) {
        if let Some((s, o)) = a.first().filter(|(_, o)| o.action == "target") {
            self.fired(*s);
            self.data.threat = Some(o.target);
            self.data.attempts.push(*s);
            self.data.active.push(*s);
            self.open("authorize", "vote");
            for i in self.live() {
                if self.players[i].evil && i != *s {
                    self.ask(
                        i,
                        format!("Authorize a strike on {}?", self.name(o.target)),
                        yes_no(),
                    )
                }
            }
        } else {
            self.inspect()
        }
    }
    fn authorize(&mut self, a: Answers) {
        let mut unanimous = true;
        for (i, o) in a {
            if o.action == "yes" {
                self.data.active.push(i);
                self.fired(i);
                self.data.attempts.push(i);
            } else {
                unanimous = false
            }
        }
        self.data.ledger.adverse = self.attempts.clone();
        if let Some(target) = self.threat.filter(|_| unanimous) {
            let hit = Attack {
                target,
                actor: self.attempts[0],
                night: true,
                power: 1,
                clock: String::new(),
            };
            if self.phase() == "hunt" {
                self.data.night = Some(hit)
            } else {
                self.data.evidence = true;
                self.data.attacks.push(hit);
            }
        }
        self.inspect();
    }
    fn inspect(&mut self) {
        if let Some(i) = self.role("examiner").filter(|_| self.phase() == "strike") {
            let others = self
                .live()
                .into_iter()
                .filter(|x| *x != i)
                .collect::<Vec<_>>();
            self.open("examined", "action");
            self.ask(
                i,
                "Watch one player for verified participation",
                self.targets(&others, "inspect"),
            );
        } else {
            self.goto("lock")
        }
    }
    fn examined(&mut self, a: Answers) {
        let x = safe_one(&a);
        let i = a[0].0;
        self.fired(i);
        if self.attempts.contains(&x) {
            self.data.evidence = true;
            self.note(
                i,
                format!("{} participated in the attempted strike.", self.name(x)),
            );
            self.learn(i, x);
            if let Some(j) = self.role("magistrate") {
                self.note(j, format!("Verified evidence implicates {}.", self.name(x)));
                self.learn(j, x);
            }
        } else {
            self.note(i, "No verified participation.")
        }
        self.goto("lock");
    }
    fn charge(&mut self) {
        let judge = if self.phase() == "hearing" {
            self.role("magistrate")
        } else {
            self.live()
                .into_iter()
                .find(|i| self.players[*i].judge && !self.players[*i].spent("trial"))
        };
        if self.cfg.catalog == 1 && self.open_adapted_case() {
            return;
        }
        if let Some(i) = judge.filter(|_| self.evidence) {
            let suspects = self
                .live()
                .into_iter()
                .filter(|x| *x != i)
                .collect::<Vec<_>>();
            let mut options = vec![OptionItem::new("Close the case", "skip", 0)];
            options.extend(self.targets(&suspects, "suspect"));
            self.open("charge", "action");
            self.ask(i, "Evidence available · name a suspect", options);
        } else {
            self.public("No case was opened.");
            self.goto("lock")
        }
    }
    fn begin_trial(&mut self, a: Answers) {
        self.data.evidence = false;
        if let Some((i, o)) = a.first().filter(|(_, o)| o.action == "suspect") {
            if self.phase() == "trial" {
                self.players[*i].mark("trial")
            }
            self.fired(*i);
            self.data.suspect = Some(o.target);
            self.public(format!("{} faces a vote.", self.name(o.target)));
            self.try_case(o.target)
        } else {
            self.goto("lock")
        }
    }
    fn sentence(&mut self, a: Answers) {
        self.sentence_extra(a);
        self.goto("lock")
    }
    pub(super) fn day_vote(&mut self) {
        if let Some(i) = self.gifted("gallery-clerk") {
            let n = self.ledger.active_last.iter().filter(|j| **j != i).count();
            self.note(i, format!("Other active players · {n}"));
            self.fired(i)
        }
        if self.village.is_some() && !self.ending_vote {
            return self.town_meets();
        }
        self.open("day", "vote");
        let mut options = vec![OptionItem::new("Abstain", "skip", 0)];
        options.extend(self.targets(&self.live(), "vote"));
        self.public("Discuss the evidence before voting.");
        for i in self.live() {
            self.ask(i, "Who should be eliminated?", options.clone());
        }
    }
    fn count_vote(&mut self, a: Answers) {
        let mut votes = vec![0usize; self.players.len()];
        for (_, o) in a {
            if o.action == "vote" {
                votes[o.target] += 1
            }
        }
        if let Some(i) = votes.iter().position(|n| *n > self.live().len() / 2) {
            self.convict(i, votes[i])
        } else {
            self.public("The vote had no majority.")
        }
        let alive = self.live();
        let pack = alive.iter().filter(|i| self.players[**i].evil).count();
        self.data.parity |= pack > 0 && 2 * pack >= alive.len();
        if self.ending_vote {
            if !self.check("end") {
                self.finish("draw", "Final vote produced no qualifying victory.")
            }
        } else {
            self.goto("lock")
        }
    }
    pub(super) fn resolve_round(&mut self, step: &str, a: Answers) -> Result<(), String> {
        match step {
            "approve" if self.recast("approve") => (),
            "elect" if self.recast("elect") => (),
            "approve" => self.council_votes(a),
            "crew" => {
                self.data.crew.push(safe_one(&a));
                self.choose_crew()
            }
            "ballot" => self.ballots(a),
            "nominate" => {
                self.data.deputy = safe_one(&a);
                self.vote(
                    format!(
                        "Elect {} and deputy {}?",
                        self.name(self.captain),
                        self.name(self.deputy)
                    ),
                    "elect",
                );
            }
            "elect" => self.elect(a),
            "discard" => {
                self.data.order.remove(safe_one(&a));
                self.open("selectOrder", "action");
                self.ask(
                    self.deputy,
                    "Select the order to enact",
                    self.order_options("selectOrder"),
                );
            }
            "selectOrder" => self.accounts(safe_one(&a)),
            "accounts" => self.enact(a),
            "facts" => self.start_disclosures(a),
            "threat" => self.confirm_hit(a),
            "authorize" => self.authorize(a),
            "examined" => self.examined(a),
            "charge" => self.begin_trial(a),
            "sentence" => self.sentence(a),
            "day" => self.count_vote(a),
            _ => return Err("Invalid phase transition.".into()),
        }
        Ok(())
    }
}
impl Player {
    pub(super) fn spent(&self, key: &str) -> bool {
        self.used.iter().any(|a| a == key)
    }
    pub(super) fn mark(&mut self, key: &str) {
        self.used.push(key.to_string());
    }
}
