//! Werewolf procedures. `ultimate` follows Ultimate Werewolf: a quiet first
//! night, seconded nominations, a live-or-die majority and parity. `millers`
//! follows The Werewolves of Miller's Hollow: a kill every night, a plurality
//! vote, and a pack that must outlive everyone else.
use super::*;
use reference::Errand;

#[derive(Default, Debug, Serialize, Deserialize)]
pub(super) struct Village {
    pub tries: usize,
    pub nominees: Vec<usize>,
    pub cupid: Option<usize>,
    pub lovers: Vec<usize>,
    pub sheriff: Option<usize>,
    pub polled: usize,
}
const TRIES: usize = 3;

impl Game {
    fn town(&mut self) -> &mut Village {
        self.data.village.as_mut().unwrap()
    }
    fn millers(&self) -> bool {
        self.cfg.edition == "millers"
    }
    pub(super) fn deal_village(&mut self) {
        let mut v = Village::default();
        if self.cfg.option("lovers") {
            let open: Vec<_> = (0..self.players.len())
                .filter(|&i| self.players[i].role == "villager")
                .collect();
            v.cupid = (!open.is_empty()).then(|| open[self.data.random.pick(open.len())]);
            if let Some(i) = v.cupid {
                self.note(i, "You also choose the Lovers on the first night.")
            }
        }
        self.data.village = Some(v);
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
            .collect()
    }
    pub(super) fn pack_wakes(&mut self) {
        let v = self.village.as_ref().unwrap();
        if self.round == 1
            && v.lovers.is_empty()
            && let Some(i) = v.cupid.filter(|&i| !self.players[i].dead)
        {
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
            return self.ask(i, "Choose the Lovers", pairs);
        }
        if self.round == 1 && !self.millers() {
            self.public("The first night passes without a hunt.");
            return self.goto("lock");
        }
        self.town().tries = 0;
        self.pack_ballot()
    }
    fn pack_ballot(&mut self) {
        let pack = self.pack();
        let prey: Vec<_> = self
            .live()
            .into_iter()
            .filter(|i| !pack.contains(i))
            .collect();
        if pack.is_empty() || prey.is_empty() {
            return self.goto("lock");
        }
        self.open("packVote", "action");
        for i in pack {
            self.ask(
                i,
                "Agree on tonight’s victim with your pack",
                self.targets(&prey, "prey"),
            )
        }
    }
    fn pack_votes(&mut self, a: &Answers) {
        let t = safe_one(a);
        let pack: Vec<_> = a.iter().map(|(i, _)| *i).collect();
        if a.iter().any(|(_, o)| o.target != t) {
            let picks = a
                .iter()
                .map(|(i, o)| format!("{} chose {}", self.name(*i), self.name(o.target)))
                .collect::<Vec<_>>()
                .join(". ");
            for &i in &pack {
                self.note(i, format!("{picks}."))
            }
            self.town().tries += 1;
            if self.village.as_ref().unwrap().tries < TRIES {
                return self.pack_ballot();
            }
            for i in pack {
                self.note(i, "The pack never agreed. Nobody is hunted tonight.")
            }
            return self.goto("lock");
        }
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
        self.goto("lock")
    }
    pub(super) fn town_meets(&mut self) {
        let round = self.round;
        let v = self.village.as_ref().unwrap();
        if self.cfg.option("sheriff") && v.sheriff.is_none() && v.polled < round {
            self.town().polled = round;
            self.open("badge", "vote");
            let mut options = vec![OptionItem::new("Abstain", "skip", 0)];
            options.extend(self.targets(&self.live(), "badge"));
            for i in self.live() {
                self.ask(i, "Elect a Sheriff", options.clone())
            }
            return;
        }
        self.public("Discuss the night before voting.");
        self.open(
            if self.millers() {
                "plurality"
            } else {
                "accusation"
            },
            "vote",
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
        self.public("The day ends without an elimination.");
        self.goto("lock")
    }
    pub(super) fn village_step(&mut self, step: &str, a: &Answers) -> bool {
        match step {
            "bond" => {
                let (i, o) = &a[0];
                let pair = [o.target, o.card];
                self.fired(*i);
                self.town().lovers = pair.to_vec();
                for (x, y) in [(pair[0], pair[1]), (pair[1], pair[0])] {
                    self.note(
                        x,
                        format!(
                            "You and {} are Lovers. If one of you dies, so does the other.",
                            self.name(y)
                        ),
                    )
                }
                self.pack_wakes()
            }
            "packVote" => self.pack_votes(a),
            "badge" => {
                let votes = self.tally(a, false);
                if let Some(t) = Self::leader_of(&votes) {
                    self.town().sheriff = Some(t);
                    self.public(format!(
                        "{} is the Sheriff. Their vote counts twice.",
                        self.name(t)
                    ))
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
                self.convict(t, yes);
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
        if self.village.as_ref().unwrap().sheriff == Some(t) {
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
