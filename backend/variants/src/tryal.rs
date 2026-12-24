//! Salem procedures. Hidden trial cards carry the Witches and the Constable,
//! accusations expose them, and a Conspiracy passes them around the table.
//! The turn phase is a day. It ends when Night is drawn, and the strike phase
//! resolves that night before the interrupted turn resumes.
use super::*;
use reference::Errand;

pub(super) const EFFECTS: &[&str] = &[
    "accuse",
    "alibi",
    "arson",
    "curse",
    "robbery",
    "scapegoat",
    "stocks",
    "asylum",
    "matchmaker",
    "piety",
    "cat",
    "conspiracy",
    "night",
];

#[derive(Default, Debug, Clone, Serialize, Deserialize)]
pub(super) struct Trial {
    pub kind: String,
    pub up: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub by: Option<usize>,
}
impl Trial {
    pub(super) fn label(&self) -> &'static str {
        match self.kind.as_str() {
            "witch" => "Witch",
            "constable" => "Constable",
            _ => "Not a Witch",
        }
    }
}
#[derive(Default, Debug, Serialize, Deserialize)]
pub(super) struct Tryal {
    pub trials: Vec<Vec<Trial>>,
    pub red: Vec<Vec<usize>>,
    pub stocks: Vec<Vec<usize>>,
    pub started: bool,
    pub seat: usize,
    /// A turn is open. It survives the night that interrupts it.
    pub mid: bool,
    pub played: bool,
    pub ending: bool,
    pub owed: Vec<(usize, usize)>,
    pub fresh: Vec<usize>,
    pub bonus: bool,
    pub reform: bool,
    pub drawer: usize,
    pub accused: usize,
    pub source: usize,
    pub card: usize,
    pub picks: usize,
    /// Cards the Augur has sent to the bottom, below everything still loose.
    #[serde(default)]
    pub buried: usize,
    pub last_converted: Vec<usize>,
}

impl Game {
    fn court(&mut self) -> &mut Tryal {
        self.data.tryal.as_mut().unwrap()
    }
    fn court_ref(&self) -> &Tryal {
        self.tryal.as_ref().unwrap()
    }
    fn effect(&self, id: usize) -> &str {
        &self.card(id).effect
    }
    fn before(&self, i: usize) -> usize {
        let n = self.players.len();
        (1..n)
            .map(|d| (i + n - d) % n)
            .find(|&j| !self.players[j].dead)
            .unwrap_or(i)
    }
    /// Town abilities are public. The Echo uses its right-hand neighbor's.
    fn town_role(&self, i: usize) -> &str {
        let mut j = i;
        for _ in 0..self.players.len() {
            if self.players[j].role != "echo" {
                return &self.players[j].role;
            }
            j = self.before(j);
            if j == i {
                break;
            }
        }
        ""
    }
    fn town_has(&self, i: usize, id: &str) -> bool {
        self.town_role(i) == id
    }
    fn hidden(&self, i: usize) -> Vec<usize> {
        let t = &self.court_ref().trials[i];
        (0..t.len()).filter(|&k| !t[k].up).collect()
    }
    fn holds_hidden(&self, i: usize, kind: &str) -> bool {
        self.court_ref().trials[i]
            .iter()
            .any(|t| !t.up && t.kind == kind)
    }
    pub(super) fn deal_tryal(&mut self) {
        let n = self.players.len();
        let seats::Trials {
            each,
            witches,
            decks,
        } = seats::trials(n);
        let mut pool = vec!["safe"; each * n];
        pool[..witches].fill("witch");
        pool[witches] = "constable";
        self.data.random.shuffle(&mut pool);
        let trials: Vec<Vec<Trial>> = pool
            .chunks(each)
            .map(|c| {
                c.iter()
                    .map(|k| Trial {
                        kind: k.to_string(),
                        up: false,
                        by: None,
                    })
                    .collect()
            })
            .collect();
        for (i, t) in trials.iter().enumerate() {
            self.players[i].evil = t.iter().any(|c| c.kind == "witch");
        }
        self.data.tryal = Some(Tryal {
            trials,
            red: vec![vec![]; n],
            stocks: vec![vec![]; n],
            ..Default::default()
        });
        for i in 0..n {
            let role = self.players[i].role.clone();
            self.public(format!(
                "{} is the {}.",
                self.name(i),
                catalog::get(&role).map_or("", |r| r.name.as_str())
            ))
        }
        let one = self.printed();
        let (mut aside, mut deck) = (vec![], vec![]);
        for id in 0..one * decks {
            match self.effect(id) {
                "night" | "cat" => (),
                // However many decks, there is one Conspiracy.
                "conspiracy" if id >= one => (),
                "conspiracy" => aside.push(id),
                _ => deck.push(id),
            }
        }
        self.data.random.shuffle(&mut deck);
        self.data.deck = deck;
        for _ in 0..self.cfg.cards.hand_size {
            for i in 0..n {
                self.draw(i, 1)
            }
        }
        for i in 0..n {
            if self.town_has(i, "quartermaster") {
                self.fired(i);
                self.draw(i, 2)
            }
        }
        self.data.deck.extend(aside);
        self.stack_deck();
    }
    fn unique(&self, effect: &str) -> usize {
        (0..self.printed())
            .find(|&id| self.effect(id) == effect)
            .unwrap()
    }
    /// Shuffle, then slip Night into the bottom half.
    fn stack_deck(&mut self) {
        let night = self.unique("night");
        let mut rest = std::mem::take(&mut self.data.discard);
        self.data.deck.append(&mut rest);
        self.data.deck.retain(|id| *id != night);
        self.data.random.shuffle(&mut self.data.deck);
        let at = self.data.random.pick(self.deck.len() / 2 + 1);
        self.data.deck.insert(at, night);
    }
    fn coven(&self) -> Vec<usize> {
        self.live()
            .into_iter()
            .filter(|&i| self.players[i].evil)
            .collect()
    }
    fn wake_coven(&mut self) {
        let coven = self.coven();
        for &i in &coven {
            let others: Vec<_> = coven.iter().copied().filter(|t| *t != i).collect();
            for &t in &others {
                if !self.players[i].clues.contains(&(t, true)) {
                    self.players[i].clues.retain(|(x, _)| *x != t);
                    self.learn(i, t);
                    self.note(i, format!("{} is also a Witch.", self.name(t)))
                }
            }
        }
    }
    /// Witches always vote twice, so nobody outside learns whether they agreed.
    fn coven_ballot(&mut self, dawn: bool, first: Option<&Answers>) {
        let (steps, what) = if dawn {
            (
                ["tryalDawn", "tryalDawnSettle"],
                "who receives the Black Cat",
            )
        } else {
            (["tryalCoven", "tryalCovenSettle"], "tonight’s victim")
        };
        let (coven, all) = (self.coven(), self.live());
        self.group_vote(&coven, &all, "coven", first, steps, what)
    }
    pub(super) fn court_picks(&self) -> usize {
        self.court_ref().picks
    }
    /// If the second vote is split too, chance picks between those choices.
    fn coven_settles(&mut self, a: &Answers) -> usize {
        let t = safe_one(a);
        if a.iter().all(|(_, o)| o.target == t) {
            return t;
        }
        a[self.data.random.pick(a.len())].1.target
    }

    // ---- Day ----
    pub(super) fn tryal_turn(&mut self) {
        if self.check("now") {
            return;
        }
        if !self.court_ref().started {
            self.wake_coven();
            return self.coven_ballot(true, None);
        }
        if std::mem::take(&mut self.court().reform) {
            self.stack_deck();
            self.public("The discards were reshuffled and Night was hidden again.");
        }
        if self.court_ref().mid {
            return self.goto("tryalDraw");
        }
        loop {
            let i = self.court_ref().seat;
            if self.players[i].dead {
                self.court().seat = self.after(i);
                continue;
            }
            if self.town_has(i, "locksmith") && !self.court_ref().stocks[i].is_empty() {
                for id in std::mem::take(&mut self.court().stocks[i]) {
                    self.spend(id)
                }
                self.fired(i);
                self.public(format!("{} slips out of the stocks.", self.name(i)));
            }
            if let Some(id) = self.court().stocks[i].pop() {
                self.spend(id);
                self.public(format!(
                    "{} sits in the stocks and misses a turn.",
                    self.name(i)
                ));
                self.court().seat = self.after(i);
                continue;
            }
            let c = self.court();
            (c.mid, c.played, c.ending, c.bonus) = (true, false, false, false);
            c.fresh.clear();
            self.public(format!("{} takes a turn.", self.name(i)));
            return self.tryal_menu();
        }
    }
    fn pressure(&self, t: usize) -> usize {
        self.court_ref().red[t]
            .iter()
            .map(|&id| {
                let p = self.accusations(id);
                if (2..7).contains(&p) && self.town_has(t, "barrister") {
                    1
                } else {
                    p
                }
            })
            .sum()
    }
    /// An alibi lying among the accusations was turned into testimony.
    fn accusations(&self, id: usize) -> usize {
        let c = self.card(id);
        if c.effect == "alibi" { 7 } else { c.power }
    }
    fn threshold(&self, t: usize, accuser: Option<usize>) -> usize {
        let base = 7 + usize::from(self.town_has(t, "stonewall"))
            - usize::from(accuser.is_some_and(|i| self.town_has(i, "magistrate")));
        if self.holds(t, "piety") {
            2 * base
        } else {
            base
        }
    }
    fn tryal_plays(&self, i: usize) -> Options {
        let mut out = vec![];
        let mut seen = vec![];
        let others: Vec<_> = self.live().into_iter().filter(|&t| t != i).collect();
        for &id in &self.players[i].hand {
            let c = self.card(id);
            if seen.contains(&&c.name) {
                continue;
            }
            seen.push(&c.name);
            for &t in &others {
                let p = &self.players[t];
                let court = self.court_ref();
                let burdened =
                    !court.red[t].is_empty() || !court.stocks[t].is_empty() || !p.gear.is_empty();
                let legal = match c.effect.as_str() {
                    "alibi" => !court.red[t].is_empty(),
                    "arson" => !p.hand.is_empty(),
                    "curse" => {
                        for &g in &p.gear {
                            out.push(
                                OptionItem::new(
                                    format!(
                                        "{} · remove {}’s {}",
                                        c.name,
                                        self.name(t),
                                        self.card(g).name
                                    ),
                                    "curse",
                                    t * 1000 + g,
                                )
                                .card(id),
                            )
                        }
                        false
                    }
                    "robbery" => others.len() > 1 && !p.hand.is_empty(),
                    "scapegoat" => others.len() > 1 && burdened,
                    "asylum" | "piety" | "matchmaker" | "cat" => !self.holds(t, &c.effect),
                    "night" | "conspiracy" => false,
                    _ => true,
                };
                if legal {
                    out.push(
                        OptionItem::new(format!("{} → {}", c.name, self.name(t)), &c.effect, t)
                            .card(id),
                    )
                }
                if c.effect == "alibi" && self.town_has(i, "examiner") {
                    out.push(
                        OptionItem::new(
                            format!("{} as seven accusations → {}", c.name, self.name(t)),
                            "testify",
                            t,
                        )
                        .card(id),
                    )
                }
            }
        }
        out
    }
    fn tryal_menu(&mut self) {
        let i = self.court_ref().seat;
        // A death can take away the power that kept someone's total low. The
        // rulebook names nobody to turn the card, so the current player does.
        if let Some(t) = self
            .live()
            .into_iter()
            .find(|&t| self.pressure(t) >= self.threshold(t, None))
        {
            return self.offer_exposure(t, i);
        }
        let mut options = vec![if self.court_ref().played {
            OptionItem::new("End your turn", "end", 0)
        } else {
            OptionItem::new("Draw two cards", "drawTwo", 0)
        }];
        options.extend(self.tryal_plays(i));
        let uses = |k: &str| self.players[i].used.iter().filter(|u| *u == k).count();
        if self.town_has(i, "recycler") && uses("recover") < 2 && self.salvage().len() > 1 {
            options.push(OptionItem::new("Recover two discarded cards", "recover", 0))
        }
        if self.town_has(i, "augur") && uses("foresee") == 0 {
            options.push(OptionItem::new(
                "Look through and restack the deck",
                "foresee",
                0,
            ))
        }
        self.open("tryalMenu", "action");
        self.ask(i, "Draw two cards or play any number", options);
    }
    fn salvage(&self) -> Vec<usize> {
        let mut names = vec![];
        self.discard
            .iter()
            .copied()
            .filter(|&id| {
                let c = self.card(id);
                !matches!(c.effect.as_str(), "night" | "conspiracy") && {
                    // Two of a name are enough, since only two can be taken.
                    let seen = names.iter().filter(|n| **n == &c.name).count();
                    names.push(&c.name);
                    seen < 2
                }
            })
            .collect()
    }
    fn offer_salvage(&mut self) {
        let i = self.court_ref().seat;
        let found = self.salvage();
        if self.court_ref().picks == 0 || found.is_empty() {
            return self.tryal_menu();
        }
        self.open("tryalSalvage", "action");
        let options = found
            .iter()
            .map(|&id| OptionItem::new(self.card(id).name.clone(), "take", 0).card(id))
            .collect();
        self.ask(i, "Take a card from the discards", options)
    }
    /// Privately reads the whole deck, then rebuilds it from the top down. Any
    /// order is possible. Night and the Conspiracy can also go to the bottom.
    fn offer_foresight(&mut self) {
        let i = self.court_ref().seat;
        let done = self.court_ref().picks;
        let mut names: Vec<&str> = vec![];
        let mut options = vec![OptionItem::new("Keep the rest in order", "skip", 0)];
        let loose = &self.deck[self.court_ref().buried..self.deck.len() - done];
        if loose.len() < 2 {
            return self.tryal_menu();
        }
        let mut sink = vec![];
        for &id in loose {
            let c = self.card(id);
            if !names.contains(&c.name.as_str()) {
                names.push(&c.name);
                options.push(OptionItem::new(&c.name, "lift", 0).card(id))
            }
            if matches!(c.effect.as_str(), "night" | "conspiracy") {
                let label = format!("{} to the bottom", c.name);
                sink.push(OptionItem::new(label, "bury", 0).card(id))
            }
        }
        options.extend(sink);
        self.open("tryalForesee", "action");
        self.ask(
            i,
            format!("Choose the card to draw in position {}", done + 1),
            options,
        )
    }
    fn tryal_play(&mut self, o: &OptionItem) {
        let i = self.court_ref().seat;
        match o.action.as_str() {
            "drawTwo" => {
                if self.shared.is_some() {
                    self.public(format!("{} drew cards.", self.name(i)))
                }
                let extra = if self.town_has(i, "inkreader") {
                    self.court_ref().trials[i].iter().filter(|t| t.up).count()
                } else {
                    0
                };
                let c = self.court();
                c.ending = true;
                c.owed.push((i, 2 + extra));
                return self.goto("tryalDraw");
            }
            "end" => {
                self.court().ending = true;
                if self.town_has(i, "improviser") && self.players[i].hand.is_empty() {
                    self.fired(i);
                    self.court().owed.push((i, 2))
                }
                return self.goto("tryalDraw");
            }
            "recover" => {
                self.players[i].mark("recover");
                self.fired(i);
                self.public(format!("{} searches the discards.", self.name(i)));
                self.court().picks = 2;
                return self.offer_salvage();
            }
            "foresee" => {
                self.players[i].mark("foresee");
                self.fired(i);
                self.public(format!("{} looks through the deck.", self.name(i)));
                let order = self
                    .deck
                    .iter()
                    .rev()
                    .map(|&id| self.card(id).name.as_str())
                    .collect::<Vec<_>>()
                    .join(", ");
                self.note(i, format!("The deck from the top · {order}."));
                (self.court().picks, self.court().buried) = (0, 0);
                return self.offer_foresight();
            }
            _ => (),
        }
        let (t, id) = (o.target, o.card);
        if let Some(b) = &mut self.shared {
            b.sources.insert(id, i);
        }
        self.court().played = true;
        self.players[i].hand.retain(|k| *k != id);
        self.data.active.push(i);
        let shown = if o.action == "curse" { t / 1000 } else { t };
        self.public(format!(
            "{} played {} on {}.",
            self.name(i),
            self.card(id).name,
            self.name(shown)
        ));
        match o.action.as_str() {
            "accuse" | "testify" => {
                if o.action == "testify" {
                    self.fired(i);
                    self.public("The alibi counts as seven accusations.")
                }
                self.court().red[t].push(id);
                return self.weigh(t, Some(i));
            }
            "stocks" => self.court().stocks[t].push(id),
            "asylum" | "piety" | "matchmaker" | "cat" => self.players[t].gear.push(id),
            "alibi" => {
                self.spend(id);
                let room = if self.town_has(i, "advocate") { 6 } else { 3 };
                if room > 3 {
                    self.fired(i)
                }
                self.clear_accusations(t, room)
            }
            "arson" => {
                self.spend(id);
                let mut hand = std::mem::take(&mut self.players[t].hand);
                self.data.random.shuffle(&mut hand);
                let keep = if self.town_has(t, "salvager") {
                    self.fired(t);
                    hand.len() - hand.len() / 2
                } else {
                    0
                };
                for id in hand.split_off(keep) {
                    self.spend(id)
                }
                self.players[t].hand = hand;
            }
            "curse" => {
                self.spend(id);
                let (t, g) = (t / 1000, t % 1000);
                self.players[t].gear.retain(|k| *k != g);
                self.spend(g);
                return self.weigh(t, None);
            }
            _ => {
                self.spend(id);
                let others: Vec<_> = self
                    .live()
                    .into_iter()
                    .filter(|&x| x != i && x != t)
                    .collect();
                self.court().source = t;
                self.court().card = usize::from(o.action == "robbery");
                self.open("tryalGive", "action");
                return self.ask(
                    i,
                    format!("Who receives {}’s cards?", self.name(t)),
                    self.targets(&others, "receive"),
                );
            }
        }
        self.tryal_menu()
    }
    /// An alibi clears the heaviest accusations that fit, worth three in all
    /// or six from the Advocate.
    fn clear_accusations(&mut self, t: usize, mut room: usize) {
        let mut red = std::mem::take(&mut self.court().red[t]);
        red.sort_by_key(|&id| std::cmp::Reverse(self.accusations(id)));
        for id in red {
            let p = self.accusations(id);
            if p <= room {
                room -= p;
                self.spend(id)
            } else {
                self.court().red[t].push(id)
            }
        }
    }
    fn receive(&mut self, t: usize) {
        let (from, hand) = (self.court_ref().source, self.court_ref().card == 1);
        if hand {
            let cards = std::mem::take(&mut self.players[from].hand);
            self.players[t].hand.extend(cards);
        } else {
            let gear = std::mem::take(&mut self.players[from].gear);
            for id in gear {
                let kind = self.effect(id).to_owned();
                if self.holds(t, &kind) {
                    self.spend(id)
                } else {
                    self.players[t].gear.push(id)
                }
            }
            let c = self.court();
            let (red, stocks) = (
                std::mem::take(&mut c.red[from]),
                std::mem::take(&mut c.stocks[from]),
            );
            c.red[t].extend(red);
            c.stocks[t].extend(stocks);
        }
        self.public(format!(
            "{} received {}’s cards.",
            self.name(t),
            self.name(from)
        ));
        self.weigh(t, None)
    }
    /// Only someone playing an accusation brings their own discount.
    fn weigh(&mut self, t: usize, accuser: Option<usize>) {
        if self.pressure(t) >= self.threshold(t, accuser) {
            self.offer_exposure(t, self.court_ref().seat)
        } else {
            self.tryal_menu()
        }
    }
    // Choice indices are compact. Card slots include face-up cards, and a
    // Conspiracy choice indexes only the remaining face-down cards.
    pub(super) fn trial_position(&self, seat: usize, o: &OptionItem) -> Option<(usize, usize)> {
        match (self.step.as_str(), o.action.as_str()) {
            ("tryalConfess", "expose") => Some((seat, o.target)),
            ("tryalExpose" | "tryalCatPick", "expose") => {
                Some((self.court_ref().accused, o.target))
            }
            ("tryalSwap", "swap") => {
                let left = self.after(seat);
                Some((left, *self.hidden(left).get(o.target)?))
            }
            _ => None,
        }
    }
    fn trial_options(&self, t: usize, by: usize) -> Options {
        self.hidden(t)
            .into_iter()
            .map(|x| {
                let label = if by == t && self.shared.is_some() {
                    format!(
                        "Reveal {} · Card {}",
                        self.court_ref().trials[t][x].label(),
                        x + 1
                    )
                } else if by == t {
                    format!("Reveal {}", self.court_ref().trials[t][x].label())
                } else {
                    format!("Trial card {} of {}", x + 1, self.name(t))
                };
                OptionItem::new(label, "expose", x)
            })
            .collect()
    }
    fn offer_exposure(&mut self, t: usize, by: usize) {
        self.court().accused = t;
        self.open("tryalExpose", "action");
        self.ask(
            by,
            format!("Reveal one of {}’s trial cards", self.name(t)),
            self.trial_options(t, by),
        )
    }
    /// Turn one trial card up. A last Witch card or a last hidden card kills.
    fn expose(&mut self, t: usize, k: usize) {
        self.court().trials[t][k].up = true;
        let card = self.court_ref().trials[t][k].clone();
        self.public(format!("{} revealed {}.", self.name(t), card.label()));
        if card.kind == "constable" {
            self.public("The Constable’s office is closed.")
        }
        let another = card.kind == "witch" && self.holds_hidden(t, "witch");
        if another {
            self.public(format!("{} holds another Witch card.", self.name(t)))
        }
        if card.kind == "witch" && !another || self.hidden(t).is_empty() {
            self.kill(t)
        }
    }
    fn accused(&mut self, k: usize) {
        let (t, by) = (self.court_ref().accused, self.court_ref().seat);
        self.expose(t, k);
        if self.shared.is_some() {
            self.court().trials[t][k].by = Some(by);
        }
        let mut cleared = std::mem::take(&mut self.court().red[t]);
        if self.town_has(by, "deflector") {
            cleared.extend(std::mem::take(&mut self.court().red[by]));
            self.fired(by)
        }
        for id in cleared {
            self.spend(id)
        }
        if by != t
            && !self.players[t].dead
            && !self.players[t].hand.is_empty()
            && self.town_has(by, "pickpocket")
        {
            let k = self.data.random.pick(self.players[t].hand.len());
            let id = self.players[t].hand.remove(k);
            let card = self.card(id).name.clone();
            self.fired(by);
            self.note(by, format!("You took {card} from {}.", self.name(t)));
            self.note(t, format!("{} took your {card}.", self.name(by)));
            self.public(format!(
                "{} took a card from {}.",
                self.name(by),
                self.name(t)
            ));
            self.players[by].hand.push(id)
        }
        for i in self.live() {
            if i != t && self.town_has(i, "gallery-clerk") {
                self.fired(i);
                self.court().owed.push((i, 1))
            }
        }
        self.goto("tryalDraw")
    }
    fn tryal_draws(&mut self) {
        if self.check("now") {
            return;
        }
        while let Some(&(s, left)) = self.court_ref().owed.last() {
            if left == 0 || self.players[s].dead {
                self.court().owed.pop();
                continue;
            }
            self.court().owed.last_mut().unwrap().1 -= 1;
            let Some(id) = self.data.deck.pop() else {
                self.stack_deck();
                continue;
            };
            match self.effect(id).to_owned().as_str() {
                "night" => {
                    self.spend(id);
                    self.court().reform = true;
                    self.public(format!("{} drew Night.", self.name(s)));
                    return self.goto("lock");
                }
                "conspiracy" => {
                    self.spend(id);
                    self.court().drawer = s;
                    self.public(format!("{} drew the Conspiracy.", self.name(s)));
                    return self.goto("tryalCat");
                }
                _ => {
                    self.players[s].hand.push(id);
                    self.note(s, format!("You drew {}.", self.card(id).name));
                    if self.court_ref().ending && s == self.court_ref().seat {
                        self.court().fresh.push(id)
                    }
                }
            }
        }
        let i = self.court_ref().seat;
        if self.court_ref().ending && !self.players[i].dead {
            let c = self.court_ref();
            if !c.bonus
                && self.town_has(i, "twin-scribe")
                && c.fresh.len() == 2
                && c.fresh.iter().all(|&id| self.effect(id) == "accuse")
            {
                self.public(format!(
                    "{} showed two accusations and draws again.",
                    self.name(i)
                ));
                self.fired(i);
                let c = self.court();
                c.bonus = true;
                c.owed.push((i, 1));
                return self.goto("tryalDraw");
            }
        }
        if self.court_ref().ending || self.players[i].dead {
            let next = self.after(i);
            let c = self.court();
            c.mid = false;
            c.seat = next;
            self.goto("turn")
        } else {
            self.tryal_menu()
        }
    }

    // ---- Conspiracy ----
    fn conspiracy(&mut self) {
        let cat = self
            .live()
            .into_iter()
            .find(|&i| self.holds(i, "cat") && !self.town_has(i, "unbound"));
        let Some(h) = cat else {
            return self.goto("tryalSwapOpen");
        };
        let d = self.court_ref().drawer;
        self.court().accused = h;
        self.open("tryalCatPick", "action");
        self.ask(
            d,
            format!(
                "The Black Cat exposes one of {}’s trial cards",
                self.name(h)
            ),
            self.trial_options(h, d),
        )
    }
    fn open_swap(&mut self) {
        if self.check("now") {
            return;
        }
        if self.live().len() < 2 {
            return self.goto("tryalDraw");
        }
        self.open("tryalSwap", "action");
        for i in self.live() {
            let left = self.after(i);
            let options = self
                .hidden(left)
                .into_iter()
                .enumerate()
                .map(|(k, slot)| {
                    OptionItem::new(
                        format!("Trial card {} of {}", slot + 1, self.name(left)),
                        "swap",
                        k,
                    )
                })
                .collect();
            self.ask(
                i,
                format!("Take one hidden trial card from {}", self.name(left)),
                options,
            )
        }
    }
    fn swap(&mut self, a: &Answers) {
        let mut moved = vec![];
        for (i, o) in a {
            let left = self.after(*i);
            let k = self.hidden(left)[o.target];
            moved.push((*i, left, k));
        }
        let cards: Vec<_> = moved
            .iter()
            .map(|&(i, left, k)| (i, self.court_ref().trials[left][k].clone()))
            .collect();
        let mut gone: Vec<_> = moved.iter().map(|&(_, l, k)| (l, k)).collect();
        gone.sort_unstable_by(|a, b| b.cmp(a));
        for (l, k) in gone {
            self.court().trials[l].remove(k);
        }
        let mut converted = vec![];
        for (i, card) in cards {
            self.note(i, format!("You took {}.", card.label()));
            if card.kind == "witch" && !self.players[i].evil {
                self.players[i].evil = true;
                converted.push(i);
                self.note(i, "You are now a Witch, for the rest of the game.")
            }
            let mut trials = std::mem::take(&mut self.court().trials[i]);
            trials.push(card);
            self.data.random.shuffle(&mut trials);
            self.court().trials[i] = trials;
        }
        self.public("Everyone took a hidden trial card from the player on their left.");
        if self.live().iter().all(|&i| self.players[i].evil) {
            self.court().last_converted = converted
        }
        self.goto("tryalDraw")
    }

    // ---- Night ----
    pub(super) fn tryal_night(&mut self) {
        self.wake_coven();
        if let Some(board) = &mut self.shared {
            board.night = Some(Default::default());
            self.call_confessions()
        } else {
            self.coven_ballot(false, None)
        }
    }
    fn call_constable(&mut self) {
        let holder = self
            .live()
            .into_iter()
            .find(|&i| self.holds_hidden(i, "constable"));
        let Some(i) = holder else {
            return self.call_confessions();
        };
        let others: Vec<_> = self.live().into_iter().filter(|&t| t != i).collect();
        self.open("tryalGuard", "action");
        self.ask(
            i,
            "Protect another player tonight",
            self.targets(&others, "protect"),
        );
        self.veil()
    }
    fn call_confessions(&mut self) {
        self.open("tryalConfess", "action");
        for i in self.live() {
            let mut options = vec![OptionItem::new("Stay silent", "skip", 0)];
            options.extend(self.trial_options(i, i).into_iter().filter(|o| {
                self.shared.is_none() || self.court_ref().trials[i][o.target].kind == "safe"
            }));
            if self.town_has(i, "sanctuary") && !self.players[i].spent("sanctuary") {
                options.push(OptionItem::new(
                    "Claim sanctuary without revealing",
                    "claim",
                    0,
                ))
            }
            self.ask(i, "Confess for safety tonight?", options)
        }
    }
    fn confessions(&mut self, a: &Answers) {
        for (i, o) in a.iter().filter(|(_, o)| o.action != "skip") {
            self.data.disclosed.push(*i);
            if o.action == "claim" {
                self.players[*i].mark("sanctuary");
                self.fired(*i);
                self.public(format!("{} claims sanctuary.", self.name(*i)))
            } else {
                self.public(format!("{} confesses.", self.name(*i)));
                if self.shared.is_some() {
                    self.court().trials[*i][o.target].by = Some(*i)
                }
                self.expose(*i, o.target)
            }
        }
        // Confessions come before the kill, so they can settle the game first.
        if self.tryal_check() {
            return;
        }
        if let Some(t) = self.threat {
            self.public(format!("The Witches came for {}.", self.name(t)));
            let coven = self.data.attempts.clone();
            self.data.ledger.adverse = coven.clone();
            self.data.active.extend(&coven);
            self.data.attacks.push(Attack {
                actor: coven[0],
                target: t,
                night: true,
                power: 1,
                clock: String::new(),
            })
        }
        self.goto("lock")
    }

    // ---- Shared ----
    pub(super) fn tryal_step(&mut self, step: &str, a: &Answers) -> bool {
        match step {
            "tryalDawn" => self.coven_ballot(true, Some(a)),
            "tryalDawnSettle" => {
                let t = self.coven_settles(a);
                let cat = self.unique("cat");
                self.players[t].gear.push(cat);
                self.public(format!(
                    "{} receives the Black Cat and goes first.",
                    self.name(t)
                ));
                let c = self.court();
                (c.started, c.seat) = (true, t);
                self.goto("turn")
            }
            "tryalMenu" => {
                let o = a[0].1.clone();
                self.tryal_play(&o)
            }
            "tryalGive" => self.receive(safe_one(a)),
            "tryalSalvage" => {
                let id = a[0].1.card;
                let i = a[0].0;
                self.data.discard.retain(|k| *k != id);
                self.players[i].hand.push(id);
                self.court().picks -= 1;
                self.offer_salvage()
            }
            "tryalForesee" if a[0].1.action == "skip" => self.tryal_menu(),
            "tryalForesee" => {
                let id = a[0].1.card;
                self.data.deck.retain(|k| *k != id);
                if a[0].1.action == "bury" {
                    let at = self.court_ref().buried;
                    self.data.deck.insert(at, id);
                    self.court().buried += 1
                } else {
                    let at = self.deck.len() - self.court_ref().picks;
                    self.data.deck.insert(at, id);
                    self.court().picks += 1
                }
                self.offer_foresight()
            }
            "tryalExpose" => self.accused(safe_one(a)),
            "tryalDraw" => self.tryal_draws(),
            "tryalCat" => self.conspiracy(),
            "tryalCatPick" => {
                let t = self.court_ref().accused;
                self.expose(t, safe_one(a));
                if self.shared.is_some() {
                    self.court().trials[t][safe_one(a)].by = Some(a[0].0);
                }
                self.goto("tryalSwapOpen")
            }
            "tryalSwapOpen" => self.open_swap(),
            "tryalSwap" => self.swap(a),
            "tryalCoven" => self.coven_ballot(false, Some(a)),
            "tryalCovenSettle" => {
                self.data.threat = Some(self.coven_settles(a));
                self.data.attempts = a.iter().map(|(i, _)| *i).collect();
                self.call_constable()
            }
            "tryalGuard" => {
                let t = safe_one(a);
                self.data.guards.push(t);
                self.public(format!("The Constable protects {}.", self.name(t)));
                self.call_confessions()
            }
            "tryalConfess" => self.confessions(a),
            "tryalEstate" => {
                let (i, o) = a[0].clone();
                self.claim_estate(i, &o)
            }
            _ => return false,
        }
        true
    }
    /// A Gambit trial character exposes evidence here instead of executing.
    pub(super) fn tryal_convict(&mut self, t: usize) {
        let hidden = self.hidden(t);
        if !hidden.is_empty() {
            let k = hidden[self.data.random.pick(hidden.len())];
            self.expose(t, k)
        }
    }
    pub(super) fn tryal_rites(&mut self, t: usize) -> Vec<usize> {
        for c in &mut self.court().trials[t] {
            c.up = true
        }
        let cards = self.court_ref().trials[t]
            .iter()
            .map(Trial::label)
            .collect::<Vec<_>>()
            .join(", ");
        self.public(format!("{}’s trial cards · {cards}.", self.name(t)));
        let c = self.court();
        let loose = [
            std::mem::take(&mut c.red[t]),
            std::mem::take(&mut c.stocks[t]),
        ]
        .concat();
        for id in loose {
            self.spend(id)
        }
        // The original executor chooses first. An Echo beside them takes turns.
        let mut heirs: Vec<_> = self
            .live()
            .into_iter()
            .filter(|&i| self.town_has(i, "estate-keeper"))
            .collect();
        heirs.sort_by_key(|&i| self.players[i].role != "estate-keeper");
        if let Some(&seat) = heirs.first().filter(|_| !self.players[t].hand.is_empty()) {
            for &i in &heirs {
                self.fired(i)
            }
            let cards = std::mem::take(&mut self.players[t].hand);
            self.data.errands.push(Errand {
                kind: "estate".into(),
                seat,
                cards,
                left: 3,
                partner: heirs.get(1).map(|&i| (i, 3)),
            })
        }
        if !self.holds(t, "matchmaker") {
            return vec![];
        }
        let bond: Vec<_> = self
            .live()
            .into_iter()
            .filter(|&i| self.holds(i, "matchmaker") && !self.town_has(i, "unbound"))
            .collect();
        bond.into_iter()
            .filter(|&p| {
                // The bond never makes both teams lose at once.
                let witches_left = self
                    .live()
                    .iter()
                    .any(|&i| i != p && self.holds_hidden(i, "witch"));
                let town_left = self.live().iter().any(|&i| i != p && !self.players[i].evil);
                witches_left || town_left
            })
            .collect()
    }
    pub(super) fn open_estate(&mut self, e: &Errand) -> bool {
        if self.players[e.seat].dead {
            if let Some((seat, left)) = e.partner {
                let next = Errand {
                    seat,
                    left,
                    partner: None,
                    ..e.clone()
                };
                self.data.errands.insert(1, next);
                return false;
            }
            for &id in &e.cards {
                self.spend(id)
            }
            return false;
        }
        self.open("tryalEstate", "action");
        let mut options = vec![OptionItem::new("Leave the rest", "skip", 0)];
        options.extend(
            e.cards
                .iter()
                .map(|&id| OptionItem::new(self.card(id).name.clone(), "inherit", 0).card(id)),
        );
        self.ask(e.seat, "Take up to three cards from the estate", options);
        true
    }
    fn claim_estate(&mut self, i: usize, o: &OptionItem) {
        let mut e = self.errand_done();
        if o.action != "skip" {
            e.cards.retain(|id| *id != o.card);
            self.players[i].hand.push(o.card);
            e.left -= 1;
        } else {
            e.left = 0
        }
        let mine = (e.left > 0).then_some((e.seat, e.left));
        if let Some((seat, left)) = e.partner.take() {
            (e.seat, e.left, e.partner) = (seat, left, mine)
        }
        if e.left == 0 || e.cards.is_empty() {
            for id in e.cards {
                self.spend(id)
            }
        } else {
            self.data.errands.insert(0, e)
        }
    }
    pub(super) fn tryal_check(&mut self) -> bool {
        let hidden = (0..self.players.len()).any(|i| self.holds_hidden(i, "witch"));
        let town = self.live().iter().any(|&i| !self.players[i].evil);
        if self.cfg.goal("cleared").is_some() && !hidden {
            self.finish("good", "Every Witch card was revealed");
        } else if self.cfg.goal("goodGone").is_some() && !town {
            self.finish("evil", "Nobody but Witches remains");
        } else if self.live().is_empty() {
            self.finish("draw", "Nobody survived");
        }
        self.winner.is_some()
    }
    pub(super) fn tryal_view(&self, seat: usize, v: &mut Value) {
        let c = self.court_ref();
        let done = self.winner.is_some();
        for i in 0..self.players.len() {
            let out = &mut v["players"][i];
            out["trialsHidden"] = json!(self.hidden(i).len());
            out["trialsShown"] = json!(
                c.trials[i]
                    .iter()
                    .filter(|t| t.up)
                    .map(Trial::label)
                    .collect::<Vec<_>>()
            );
            out["accusations"] = json!(self.pressure(i));
            out["stocks"] = json!(c.stocks[i].len());
            if done {
                out["trials"] = json!(c.trials[i].iter().map(Trial::label).collect::<Vec<_>>());
            }
        }
        v["trials"] = json!(
            c.trials[seat]
                .iter()
                .map(|t| json!({"name":t.label(),"revealed":t.up}))
                .collect::<Vec<_>>()
        );
        v["identity"] = json!(if self.players[seat].evil {
            "Witch"
        } else {
            "Townsperson"
        });
        v["table"] = json!({"turn":c.seat,"deck":self.deck.len(),"discard":self.discard.len()});
        if c.started {
            v["turnsAway"] = json!(self.turns_away(seat, c.seat));
        }
    }
}
