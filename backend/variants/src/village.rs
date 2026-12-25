//! Werewolf procedures. `ultimate` follows Ultimate Werewolf: a quiet first
//! night, seconded nominations, a live-or-die majority and parity. `millers`
//! follows The Werewolves of Miller's Hollow: a kill every night, a plurality
//! vote, and a pack that must outlive everyone else.
use super::*;
use reference::Errand;

#[derive(Default, Debug, Serialize, Deserialize)]
pub(super) struct Village {
    pub nominees: Vec<usize>,
    pub lovers: Vec<usize>,
    /// Whether Cupid's step has passed, even if that card was set aside.
    pub bonded: bool,
    /// Two roles nobody holds, while a Changeling is in the deck.
    pub spares: Vec<String>,
    pub healed: bool,
    pub poisoned: bool,
    /// Tonight's poison, which strikes at dawn with the hunt.
    pub poison: Option<Attack>,
    pub sheriff: Option<usize>,
    pub polled: usize,
    /// Whether tonight's recruiting is over, and who joined the wolves.
    pub enlisted: bool,
    pub recruit: Option<usize>,
    /// Who has used today's nomination, and who made the open one.
    pub spoke: Vec<usize>,
    pub proposer: usize,
}

impl Game {
    fn town(&mut self) -> &mut Village {
        self.data.village.as_mut().unwrap()
    }
    fn millers(&self) -> bool {
        self.cfg.edition == "millers"
    }
    pub(super) fn deal_village(&mut self) {
        self.data.village.get_or_insert_default();
    }
    /// The step opens even when the Changeling's own card was set aside, since
    /// nobody may learn that.
    pub(super) fn changeling_wakes(&mut self) -> bool {
        let spares = self.town().spares.clone();
        if spares.is_empty() {
            return false;
        }
        self.open("swap", "action");
        if let Some(i) = self.role("changeling") {
            let title = |r: &str| catalog::get(r).map_or("", |r| r.name.as_str());
            self.note(
                i,
                format!(
                    "The spare roles are {} and {}.",
                    title(&spares[0]),
                    title(&spares[1])
                ),
            );
            let mut options = vec![];
            if spares.iter().any(|r| r != "wolf") {
                options.push(OptionItem::new("Stay the Changeling", "skip", 0))
            }
            for (k, r) in spares.iter().enumerate() {
                if !spares[..k].contains(r) {
                    options.push(OptionItem::new(
                        format!("Become the {}", title(r)),
                        "become",
                        k,
                    ))
                }
            }
            self.ask(i, "Swap your card for a spare?", options)
        }
        self.veil();
        true
    }
    fn changeling_swaps(&mut self, a: &Answers) {
        if let Some((i, o)) = a.first().filter(|(_, o)| o.action == "become") {
            let role = std::mem::replace(&mut self.town().spares[o.target], "changeling".into());
            let evil = self.cfg.allegiance(&role) == "evil";
            let judge = self.cfg.has("trial") && role == "judge";
            let p = &mut self.players[*i];
            (p.role, p.evil, p.judge) = (role, evil, judge);
        }
        let cfg = self.cfg.clone();
        for side in [false, true] {
            let data = &mut self.data;
            reference::appoint_leader(&cfg, &mut data.players, &mut data.random, side)
        }
        self.meet_allies();
        self.goto("enter")
    }
    /// Only wolves hunt. A lineup without any lets its other Evil seats hunt.
    pub(super) fn pack(&self) -> Vec<usize> {
        let role = |r: &str| match (self.cfg.uses("wolf"), r) {
            (true, r) => r == "wolf",
            (false, "minion") => !self
                .cfg
                .roles
                .iter()
                .any(|r| r != "minion" && self.cfg.allegiance(r) == "evil"),
            _ => true,
        };
        self.live()
            .into_iter()
            .filter(|&i| self.players[i].evil && role(&self.players[i].role))
            .filter(|&i| self.village.as_ref().is_none_or(|v| v.recruit != Some(i)))
            .collect()
    }
    pub(super) fn pack_wakes(&mut self) {
        let bonded = std::mem::replace(&mut self.town().bonded, true);
        if !bonded && self.may_hold("cupid") {
            let all = self.live();
            let mut pairs = vec![];
            for (k, &a) in all.iter().enumerate() {
                for &b in &all[k + 1..] {
                    pairs.push(
                        OptionItem::new(
                            format!("{} and {}", self.name(a), self.name(b)),
                            "bond",
                            a,
                        )
                        .card(b),
                    )
                }
            }
            self.open("bond", "action");
            if let Some(i) = self.role("cupid") {
                self.ask(i, "Choose the Lovers", pairs)
            }
            return self.veil();
        }
        if self.cfg.option("recruit") && !self.village.as_ref().unwrap().enlisted {
            return self.recruit_ballot(None);
        }
        if self.round == 1 && !self.millers() {
            self.public("The first night passes without a hunt.");
            return self.witch_wakes();
        }
        // On a plain table the hunt and inspection are independent. Ask both
        // in the investigation window. The attack still lands at dawn.
        if self.shared_hunt() {
            return self.goto("lock");
        }
        self.pack_ballot(None)
    }
    // Choose the schedule from the configured cast, never from who is still
    // alive. A dead Seer must not shorten the night or cancel the hunt.
    pub(super) fn shared_hunt(&self) -> bool {
        let c = &self.cfg;
        self.shared.is_some()
            && self.village.is_some()
            && self.round > 1
            && !self.millers()
            && c.options.is_empty()
            && c.sides.is_empty()
            && !c.cards.enabled
            && c.phases.len() == 4
            && c.abilities.is_empty()
            && c.uses("seer")
            && c.roles.iter().filter(|r| *r == "wolf").count() == 1
            && c.roles
                .iter()
                .all(|r| matches!(r.as_str(), "seer" | "wolf" | "villager"))
    }
    pub(super) fn ask_hunter(&mut self) {
        if let Some(wolf) = self.role("wolf") {
            let prey: Vec<_> = self.live().into_iter().filter(|&i| i != wolf).collect();
            self.ask(wolf, "Choose tonight’s victim", self.targets(&prey, "prey"));
        }
    }
    /// The standard Minion is picked by the wolves instead of being dealt.
    fn recruit_ballot(&mut self, first: Option<&Answers>) {
        let pack = self.pack();
        let mut others = self.live();
        others.retain(|i| !pack.contains(i));
        self.group_vote(
            &pack,
            &others,
            "recruit",
            first,
            ["recruitVote", "recruitSettle"],
            "your Minion",
        )
    }
    /// They must pick someone, so chance settles a second split vote.
    fn recruit(&mut self, a: &Answers) {
        self.town().enlisted = true;
        if !a.is_empty() {
            let t = a[self.data.random.pick(a.len())].1.target;
            self.town().recruit = Some(t);
            let p = &mut self.players[t];
            (p.evil, p.independent) = (true, false);
            let pack = self.pack();
            for &w in &pack {
                self.note(
                    w,
                    format!("{} is now your Minion and knows the pack.", self.name(t)),
                );
                self.players[w].clues.retain(|(x, _)| *x != t);
                self.learn(w, t);
                self.players[t].clues.retain(|(x, _)| *x != w);
                self.learn(t, w)
            }
            self.note(
                t,
                format!(
                    "The wolves made you their Minion. You keep your role but win with them · {}.",
                    self.names(&pack)
                ),
            )
        }
        self.pack_wakes()
    }
    /// Multiple wolves always vote twice, so nobody outside learns whether they agreed.
    fn pack_ballot(&mut self, first: Option<&Answers>) {
        let pack = self.pack();
        let prey: Vec<_> = self
            .live()
            .into_iter()
            .filter(|i| !pack.contains(i))
            .collect();
        if pack.is_empty() || prey.is_empty() {
            return self.witch_wakes();
        }
        if self.shared.is_some()
            && first.is_none()
            && pack.len() == 1
            && self.cfg.roles.iter().filter(|r| *r == "wolf").count() == 1
            && !self.cfg.uses("changeling")
        {
            self.open("packSettle", "action");
            self.ask(
                pack[0],
                "Choose tonight’s victim",
                self.targets(&prey, "prey"),
            );
            return self.veil();
        }
        self.group_vote(
            &pack,
            &prey,
            "prey",
            first,
            ["packVote", "packSettle"],
            "tonight’s victim",
        )
    }
    fn pack_votes(&mut self, a: &Answers) {
        let t = safe_one(a);
        let pack: Vec<_> = a.iter().map(|(i, _)| *i).collect();
        if a.iter().any(|(_, o)| o.target != t) {
            for i in pack {
                self.note(i, "The pack never agreed. Nobody is hunted tonight.")
            }
            return self.witch_wakes();
        }
        self.mark_prey(pack, t);
        self.witch_wakes()
    }
    pub(super) fn mark_prey(&mut self, pack: Vec<usize>, t: usize) {
        for &i in &pack {
            self.fired(i)
        }
        self.data.active.extend(&pack);
        self.data.attempts = pack.clone();
        self.data.ledger.adverse = pack.clone();
        self.data.night = Some(Attack {
            actor: pack[0],
            target: t,
            night: true,
            power: 1,
            clock: String::new(),
        });
    }
    /// She is asked every night, even with both potions gone, so that nobody
    /// can tell when she used them.
    fn witch_wakes(&mut self) {
        if !self.may_hold("hedge-witch") {
            return self.goto("lock");
        }
        self.open("brew", "action");
        if let Some(i) = self.role("hedge-witch") {
            let v = self.village.as_ref().unwrap();
            let victim = self.night.as_ref().map(|a| a.target);
            let cure = victim.filter(|_| !v.healed);
            let marks = if v.poisoned { vec![] } else { self.live() };
            let mut options = vec![OptionItem::new("Keep your potions", "skip", 0)];
            if let Some(t) = cure {
                options.push(OptionItem::new(format!("Heal {}", self.name(t)), "heal", t))
            }
            for &t in &marks {
                options.push(OptionItem::new(
                    format!("Poison {}", self.name(t)),
                    "poison",
                    t,
                ))
            }
            if let Some(saved) = cure {
                for &t in marks.iter().filter(|&&t| t != saved) {
                    options.push(OptionItem::new(
                        format!("Heal {} and poison {}", self.name(saved), self.name(t)),
                        "both",
                        t,
                    ))
                }
            }
            let title = match victim {
                Some(t) => format!("The wolves chose {}. Use a potion?", self.name(t)),
                None => "The wolves chose nobody. Use a potion?".into(),
            };
            self.ask(i, title, options)
        }
        self.veil()
    }
    fn brew(&mut self, a: &Answers) {
        if let Some((i, o)) = a.first().filter(|(_, o)| o.action != "skip") {
            self.fired(*i);
            if o.action != "poison" {
                self.town().healed = true;
                self.data.night = None
            }
            if o.action != "heal" {
                let v = self.town();
                v.poisoned = true;
                v.poison = Some(Attack {
                    actor: *i,
                    target: o.target,
                    night: true,
                    power: 2,
                    clock: String::new(),
                })
            }
        }
        self.goto("lock")
    }
    pub(super) fn town_meets(&mut self) {
        let round = self.round;
        let v = self.village.as_ref().unwrap();
        if self.cfg.option("sheriff") && v.sheriff.is_none() && v.polled < round {
            self.town().polled = round;
            // Ultimate elects like it lynches. Its shorter day keeps one ballot.
            if !self.millers() && !self.cfg.option("together") {
                self.town().spoke.clear();
                return self.open_floor("candidate");
            }
            self.open("badge", "day");
            let mut options = vec![OptionItem::new("Abstain", "skip", 0)];
            options.extend(self.targets(&self.live(), "badge"));
            for i in self.live() {
                self.ask(i, "Elect a Sheriff", options.clone())
            }
            return;
        }
        self.public("Discuss the night before voting.");
        if !self.millers() && !self.cfg.option("together") {
            self.town().spoke.clear();
            return self.open_floor("floor");
        }
        self.open(
            if self.millers() {
                "plurality"
            } else {
                "accusation"
            },
            "day",
        );
        for i in self.live() {
            let mut options = vec![OptionItem::new(
                if self.millers() {
                    "Abstain"
                } else {
                    "Accuse nobody"
                },
                "skip",
                0,
            )];
            let others: Vec<_> = self
                .live()
                .into_iter()
                .filter(|&t| t != i || self.millers())
                .filter(|t| {
                    // Miller's Lovers may not vote against each other.
                    let pair = &self.village.as_ref().unwrap().lovers;
                    *t == i || !self.millers() || !(pair.contains(t) && pair.contains(&i))
                })
                .collect();
            options.extend(self.targets(&others, "vote"));
            self.ask(
                i,
                if self.millers() {
                    "Who should be eliminated?"
                } else {
                    "Accuse a player. A second accuser brings them to a vote"
                },
                options,
            )
        }
    }
    /// Discussion stays open until a death, or until nobody wants to nominate.
    /// Each player may nominate once a day, which stands in for a time limit.
    /// A Sheriff election runs the same way, with its own nominations.
    fn open_floor(&mut self, step: &str) {
        let mut free = self.live();
        free.retain(|i| !self.village.as_ref().unwrap().spoke.contains(i));
        let title = if step == "candidate" {
            "Nominate a Sheriff, or go without one today"
        } else {
            "Nominate a player, or let the day end"
        };
        self.open(step, "day");
        for i in free {
            let mut others = self.live();
            others.retain(|&t| t != i);
            let mut options = vec![OptionItem::new("Nominate nobody", "skip", 0)];
            options.extend(self.targets(&others, "vote"));
            self.ask(i, title, options)
        }
    }
    fn nominate_openly(&mut self, a: &Answers, electing: bool) {
        let named: Vec<_> = a.iter().filter(|(_, o)| o.action != "skip").collect();
        if named.is_empty() && electing {
            self.public("Nobody is elected Sheriff today.");
            return self.town_meets();
        }
        if named.is_empty() {
            self.public("The day ends without an elimination.");
            return self.goto("lock");
        }
        // A custom timer default can answer for several seats. Chance picks one.
        let (i, o) = named[self.data.random.pick(named.len())].clone();
        let t = o.target;
        let v = self.town();
        v.spoke.push(i);
        v.proposer = i;
        self.data.suspect = Some(t);
        let office = if electing { " as Sheriff" } else { "" };
        self.public(format!(
            "{} nominates {}{office}.",
            self.name(i),
            self.name(t)
        ));
        self.open(if electing { "backing" } else { "seconding" }, "vote");
        for j in self.live().into_iter().filter(|&j| j != i && j != t) {
            self.ask(
                j,
                format!("Second the nomination of {}{office}?", self.name(t)),
                vec![
                    OptionItem::new("Do not second", "skip", 0),
                    OptionItem::new(
                        if electing {
                            format!("Second {}", self.name(t))
                        } else {
                            format!("Second against {}", self.name(t))
                        },
                        "second",
                        t,
                    ),
                ],
            )
        }
    }
    fn seconded(&mut self, a: &Answers, electing: bool) {
        let voices: Vec<_> = a.iter().filter(|(_, o)| o.action == "second").collect();
        let t = self.data.suspect.take().unwrap();
        if voices.is_empty() {
            self.public(format!(
                "Nobody seconds the nomination of {}.",
                self.name(t)
            ));
            return self.open_floor(if electing { "candidate" } else { "floor" });
        }
        let i = voices[self.data.random.pick(voices.len())].0;
        self.public(format!(
            "{} seconds. {} may answer.",
            self.name(i),
            self.name(t)
        ));
        if electing {
            self.data.suspect = Some(t);
            return self.ballot(
                format!("Elect {} Sheriff?", self.name(t)),
                "install",
                "Not this time",
                "Elect",
            );
        }
        self.town().nominees = vec![t];
        self.next_nominee()
    }
    /// The office needs more than half of the living players, one vote each.
    fn install(&mut self, a: &Answers) {
        self.publish_ballot(a, "Elect", "Not this time");
        let t = self.data.suspect.take().unwrap();
        let yes = a.iter().filter(|(_, o)| o.action == "yes").count();
        if 2 * yes
            <= (if self.shared.is_some() {
                a.len()
            } else {
                self.live().len()
            })
        {
            self.public("There were not enough votes to elect a Sheriff.");
            return self.open_floor("candidate");
        }
        self.pin_badge(t);
        self.town_meets()
    }
    fn pin_badge(&mut self, t: usize) {
        self.town().sheriff = Some(t);
        self.public(format!(
            "{} is the Sheriff. Their vote counts twice.",
            self.name(t)
        ))
    }
    fn weight(&self, i: usize) -> usize {
        1 + usize::from(self.village.as_ref().unwrap().sheriff == Some(i))
    }
    fn tally(&mut self, a: &Answers, weighted: bool) -> Vec<usize> {
        let mut votes = vec![0; self.players.len()];
        let mut lines = vec![];
        for (i, o) in a.iter().filter(|(_, o)| o.action != "skip") {
            votes[o.target] += if weighted { self.weight(*i) } else { 1 };
            lines.push(format!("{} → {}", self.name(*i), self.name(o.target)))
        }
        if !lines.is_empty() {
            self.public(format!("Votes · {}.", lines.join(", ")))
        }
        votes
    }
    fn leader_of(votes: &[usize]) -> Option<usize> {
        let top = *votes.iter().max()?;
        let mut best = (0..votes.len()).filter(|&i| votes[i] == top);
        best.next().filter(|_| top > 0 && best.next().is_none())
    }
    fn next_nominee(&mut self) {
        while !self.village.as_ref().unwrap().nominees.is_empty() {
            let t = self.town().nominees.remove(0);
            if self.players[t].dead {
                continue;
            }
            self.data.suspect = Some(t);
            return self.ballot(
                format!("Eliminate {}?", self.name(t)),
                "lynch",
                "Spare",
                "Eliminate",
            );
        }
        if !self.cfg.option("together") {
            return self.open_floor("floor");
        }
        self.public("The day ends without an elimination.");
        self.goto("lock")
    }
    pub(super) fn village_step(&mut self, step: &str, a: &Answers) -> bool {
        match step {
            "swap" => self.changeling_swaps(a),
            "brew" => self.brew(a),
            "bond" => {
                let Some((i, o)) = a.first() else {
                    self.pack_wakes();
                    return true;
                };
                let pair = [o.target, o.card];
                self.fired(*i);
                self.town().lovers = pair.to_vec();
                for (x, y) in [(pair[0], pair[1]), (pair[1], pair[0])] {
                    self.note(
                        x,
                        format!(
                            "You and {} are Lovers. If one of you dies, so does the other. If you are on opposing sides, you win only as the last two alive.",
                            self.name(y)
                        ),
                    )
                }
                self.pack_wakes()
            }
            "recruitVote" => self.recruit_ballot(Some(a)),
            "recruitSettle" => self.recruit(a),
            "floor" | "candidate" => self.nominate_openly(a, step == "candidate"),
            "seconding" | "backing" => self.seconded(a, step == "backing"),
            "install" => self.install(a),
            "packVote" => self.pack_ballot(Some(a)),
            "packSettle" => self.pack_votes(a),
            "badge" => {
                let votes = self.tally(a, false);
                if let Some(t) = Self::leader_of(&votes) {
                    self.pin_badge(t)
                } else {
                    self.public("The Sheriff election was tied.")
                }
                self.town_meets()
            }
            "accusation" => {
                let votes = self.tally(a, false);
                let mut named: Vec<_> = (0..votes.len()).filter(|&t| votes[t] >= 2).collect();
                named.sort_by_key(|&t| std::cmp::Reverse(votes[t]));
                self.town().nominees = named;
                self.next_nominee()
            }
            "lynch" => {
                self.publish_ballot(a, "Eliminate", "Spare");
                let t = self.data.suspect.take().unwrap();
                let yes: usize = a
                    .iter()
                    .filter(|(_, o)| o.action == "yes")
                    .map(|(i, _)| self.weight(*i))
                    .sum();
                let before = self.live().len();
                self.convict_by(
                    t,
                    yes,
                    if self.shared.is_some() {
                        a.len()
                    } else {
                        before
                    },
                );
                if self.live().len() < before {
                    self.goto("lock")
                } else {
                    self.next_nominee()
                }
            }
            "plurality" => {
                let votes = self.tally(a, true);
                match Self::leader_of(&votes) {
                    Some(t) if !self.stayed(t) => self.kill(t),
                    Some(_) => (),
                    None => self.public("The vote was tied. Nobody is eliminated."),
                }
                self.goto("lock")
            }
            "lastShot" => {
                let (i, o) = &a[0];
                self.errand_done();
                if o.action == "attack" {
                    self.fired(*i);
                    self.public(format!("{} fires a final shot.", self.name(*i)));
                    self.kill(o.target)
                }
            }
            "successor" => {
                let t = safe_one(a);
                self.errand_done();
                self.town().sheriff = Some(t);
                self.public(format!("{} inherits the Sheriff’s badge.", self.name(t)))
            }
            _ => return false,
        }
        true
    }
    pub(super) fn open_last_act(&mut self, e: &Errand) -> bool {
        let open = self.live();
        if open.is_empty() {
            return false;
        }
        if e.kind == "badge" {
            self.open("successor", "action");
            self.ask(
                e.seat,
                "Name the next Sheriff",
                self.targets(&open, "badge"),
            )
        } else {
            let mut options = vec![OptionItem::new("Hold your fire", "skip", 0)];
            options.extend(self.targets(&open, "attack"));
            self.open("lastShot", "action");
            self.ask(e.seat, "Take one player with you?", options)
        }
        true
    }
    pub(super) fn village_rites(&mut self, t: usize) -> Vec<usize> {
        let role = catalog::get(&self.players[t].role).map_or("", |r| r.name.as_str());
        self.public(format!("{} was the {role}.", self.name(t)));
        if self.players[t].role == "hunter" {
            self.data.errands.push(Errand {
                kind: "shot".into(),
                seat: t,
                ..Default::default()
            })
        }
        let badge = self.village.as_ref().unwrap().sheriff == Some(t);
        if badge && !self.millers() {
            self.town().sheriff = None;
            self.public("The village must elect a new Sheriff.")
        } else if badge {
            self.data.errands.push(Errand {
                kind: "badge".into(),
                seat: t,
                ..Default::default()
            })
        }
        let v = self.village.as_ref().unwrap();
        if v.lovers.contains(&t) {
            v.lovers.iter().copied().filter(|&x| x != t).collect()
        } else {
            vec![]
        }
    }
    /// A printed card names its role. A character who fools inspections shows
    /// the plain card of the side they pretend to be on.
    pub(super) fn shown_card(&self, t: usize, reading: bool) -> Option<String> {
        self.village.as_ref().filter(|_| self.millers())?;
        let p = &self.players[t];
        let role = match (reading == p.evil || p.role == "minion", reading) {
            (true, _) => p.role.as_str(),
            (_, true) => "wolf",
            (_, false) => "villager",
        };
        catalog::get(role).map(|r| r.name.clone())
    }
    /// Lovers from opposing sides leave their teams and win only as the last two.
    pub(super) fn star_crossed(&self, v: &Village) -> Option<Vec<usize>> {
        let [a, b] = v.lovers[..] else { return None };
        (self.players[a].evil != self.players[b].evil).then(|| vec![a, b])
    }
    pub(super) fn village_check(&mut self) -> bool {
        let alive = self.live();
        let pack = self.pack().len();
        let crossed = self.star_crossed(self.village.as_ref().unwrap());
        if alive.is_empty() {
            self.finish("draw", "Nobody survived");
        } else if let Some(pair) =
            crossed.filter(|c| alive.len() == 2 && c.iter().all(|i| alive.contains(i)))
        {
            self.finish_for("independent", pair, "The Lovers are the last two alive");
        } else if self.cfg.goal("packGone").is_some() && pack == 0 {
            self.finish("good", "Every hunter in the pack was eliminated");
        } else if self.cfg.goal("parity").is_some() && 2 * pack >= alive.len() {
            self.finish("evil", "The pack equals the rest of the village");
        } else if self.cfg.goal("goodGone").is_some() && pack == alive.len() {
            self.finish("evil", "Only the pack survived");
        }
        self.winner.is_some()
    }
    pub(super) fn village_view(&self, v: &mut Value) {
        let t = self.village.as_ref().unwrap();
        v["table"] = json!({"edition":self.cfg.edition,"sheriff":t.sheriff});
    }
}
