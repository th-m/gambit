//! BANG! procedures. Health, a full deck, multi-card turns with one ordinary
//! attack, reactions and chance checks. Effects resolve from one stack, so a
//! rescue or a reward always finishes before the table moves on.
use super::*;

pub(super) const EFFECTS: &[&str] = &[
    "attack", "shield", "heal", "saloon", "draw", "store", "panic", "strip", "gatling", "raid",
    "duel", "mustang", "scope", "barrel", "jail", "dynamite", "reach", "volcanic",
];
#[derive(Default, Debug, Clone, Serialize, Deserialize)]
pub(super) struct Effect {
    pub kind: String,
    pub from: Option<usize>,
    pub to: usize,
    pub n: usize,
    pub tried: usize,
    pub cards: Vec<usize>,
    /// Who played the duel. Losing your own duel is nobody else's doing.
    #[serde(default)]
    pub owner: Option<usize>,
    /// Health lost by this wound, counting any life a rescue gave back.
    #[serde(default)]
    pub lost: usize,
}
#[derive(Default, Debug, Serialize, Deserialize)]
pub(super) struct Duel {
    pub health: Vec<usize>,
    pub most: Vec<usize>,
    pub seat: usize,
    pub shots: usize,
    pub stack: Vec<Effect>,
    pub then: String,
    pub picked: Vec<usize>,
}
pub(super) fn suited(s: &str) -> bool {
    parse(s).is_some()
}
fn parse(s: &str) -> Option<(usize, char)> {
    let suit = s.chars().last().filter(|c| "SHDC".contains(*c))?;
    let rank = match &s[..s.len() - 1] {
        "J" => 11,
        "Q" => 12,
        "K" => 13,
        "A" => 14,
        n => n.parse().ok().filter(|n| (2..=10).contains(n))?,
    };
    Some((rank, suit))
}
fn heart((_, s): (usize, char)) -> bool {
    s == 'H'
}

impl Game {
    fn arena(&mut self) -> &mut Duel {
        self.data.duel.as_mut().unwrap()
    }
    fn arena_ref(&self) -> &Duel {
        self.duel.as_ref().unwrap()
    }
    fn plays_as(&self, i: usize, id: &str) -> bool {
        self.players[i].role == id
    }
    fn is(&self, i: usize, identity: &str) -> bool {
        self.players[i].identity == identity
    }
    pub(super) fn deal_duel(&mut self) {
        let n = self.players.len();
        let mut deal = reference::identities(n);
        self.data.random.shuffle(&mut deal);
        let mut most = vec![];
        for (i, id) in deal.into_iter().enumerate() {
            let p = &mut self.data.players[i];
            p.identity = id.into();
            p.evil = id == "outlaw";
            p.independent = id == "renegade";
            let frail = matches!(p.role.as_str(), "pickpocket" | "recluse");
            most.push(4 - usize::from(frail) + usize::from(id == "marshal"));
            if id == "marshal" {
                self.data.captain = i
            }
        }
        for i in 0..n {
            let name = catalog::get(&self.players[i].role).map_or("", |r| r.name.as_str());
            self.public(format!("{} plays the {name}.", self.name(i)));
        }
        let m = self.captain;
        self.public(format!("{} is the Marshal.", self.name(m)));
        self.data.deck = (0..self.printed() * seats::frontier(n).decks).collect();
        self.data.random.shuffle(&mut self.data.deck);
        self.data.duel = Some(Duel {
            health: most.clone(),
            most: most.clone(),
            ..Default::default()
        });
        for (i, &h) in most.iter().enumerate() {
            self.draw(i, h)
        }
    }

    // ---- Distances and chance ----
    fn steps(&self, i: usize, t: usize) -> usize {
        let alive = self.live();
        let at = |x| alive.iter().position(|q| *q == x);
        let (Some(a), Some(b)) = (at(i), at(t)) else {
            return usize::MAX;
        };
        let d = a.abs_diff(b);
        let near = d.min(alive.len() - d)
            + usize::from(self.holds(t, "mustang"))
            + usize::from(self.plays_as(t, "recluse"));
        let closer = usize::from(self.holds(i, "scope")) + usize::from(self.plays_as(i, "sniper"));
        near.saturating_sub(closer).max(1)
    }
    fn weapon(&self, i: usize) -> Option<usize> {
        self.players[i]
            .gear
            .iter()
            .copied()
            .find(|&id| matches!(self.card(id).effect.as_str(), "reach" | "volcanic"))
    }
    fn gun_range(&self, i: usize) -> usize {
        self.weapon(i).map_or(1, |id| {
            let c = self.card(id);
            if c.effect == "volcanic" { 1 } else { c.power }
        })
    }
    fn face(&mut self, id: usize) -> (usize, char) {
        let id = id % self.printed();
        let mut base = 0;
        let mut found = None;
        for c in &self.cfg.cards.deck {
            if id < base + c.copies {
                found = c.suits.get(id - base).and_then(|s| parse(s));
                break;
            }
            base += c.copies;
        }
        // A custom deck without printed suits still checks at the usual odds.
        found.unwrap_or_else(|| {
            let rank = 2 + self.data.random.pick(13);
            (rank, ['S', 'H', 'D', 'C'][self.data.random.pick(4)])
        })
    }
    fn next_card(&mut self) -> Option<usize> {
        if self.deck.is_empty() {
            self.data.deck = std::mem::take(&mut self.data.discard);
            self.data.random.shuffle(&mut self.data.deck);
        }
        let id = self.data.deck.pop();
        self.recycle();
        id
    }
    /// The discards go back the moment the draw pile runs out.
    pub(super) fn recycle(&mut self) {
        if self.duel.is_some() && self.deck.is_empty() {
            self.data.deck = std::mem::take(&mut self.data.discard);
            self.data.random.shuffle(&mut self.data.deck);
        }
    }
    /// Reveal the top card. The Fortune Teller reveals two and keeps the better.
    fn flip(&mut self, i: usize, why: &str, good: fn((usize, char)) -> bool) -> bool {
        let count = if self.plays_as(i, "fortune-teller") {
            2
        } else {
            1
        };
        let mut ok = false;
        for _ in 0..count {
            let Some(id) = self.next_card() else { break };
            let f = self.face(id);
            ok |= good(f);
            let rank = match f.0 {
                11 => "J".into(),
                12 => "Q".into(),
                13 => "K".into(),
                14 => "A".into(),
                n => n.to_string(),
            };
            let suit = match f.1 {
                'S' => "Spades",
                'H' => "Hearts",
                'D' => "Diamonds",
                _ => "Clubs",
            };
            self.public(format!("{why} · {rank} of {suit}."));
            self.spend(id);
        }
        if count == 2 {
            self.fired(i)
        }
        ok
    }

    // ---- Turn ----
    pub(super) fn duel_turn(&mut self) {
        if self.check("now") {
            return;
        }
        let n = self.players.len();
        while self.turn < n {
            let i = (self.captain + self.turn) % n;
            self.data.turn += 1;
            if self.players[i].dead {
                continue;
            }
            let d = self.arena();
            (d.seat, d.shots) = (i, 0);
            d.picked.clear();
            self.public(format!("{} takes a turn.", self.name(i)));
            return self.goto("duelFuse");
        }
        self.goto("lock")
    }
    fn detach(&mut self, i: usize, effect: &str) -> Option<usize> {
        let at = self.players[i]
            .gear
            .iter()
            .position(|&id| self.card(id).effect == effect)?;
        Some(self.players[i].gear.remove(at))
    }
    fn fuse(&mut self) {
        let i = self.arena_ref().seat;
        if let Some(id) = self.detach(i, "dynamite") {
            let safe = self.flip(i, "Dynamite", |(r, s)| s != 'S' || r > 9);
            if safe {
                let next = self.after(i);
                self.players[next].gear.push(id);
                self.public(format!("The dynamite passes to {}.", self.name(next)));
            } else {
                self.spend(id);
                self.public(format!("The dynamite explodes on {}.", self.name(i)));
                return self.wound(None, i, 3, "duelJail");
            }
        }
        self.goto("duelJail")
    }
    fn jail(&mut self) {
        let i = self.arena_ref().seat;
        if self.players[i].dead {
            return self.goto("turn");
        }
        if let Some(id) = self.detach(i, "jail") {
            self.spend(id);
            if !self.flip(i, "Jail", heart) {
                self.public(format!("{} stays in jail.", self.name(i)));
                return self.goto("turn");
            }
        }
        self.draw_phase()
    }
    fn draw_phase(&mut self) {
        let i = self.arena_ref().seat;
        match self.players[i].role.clone().as_str() {
            "thief" => {
                let mut options = vec![OptionItem::new("Draw both from the deck", "deck", 0)];
                let rich: Vec<_> = self
                    .live()
                    .into_iter()
                    .filter(|&t| t != i && !self.players[t].hand.is_empty())
                    .collect();
                options.extend(self.targets(&rich, "lift"));
                self.open("duelDraw", "action");
                self.ask(i, "Take your first card from the deck or a hand", options)
            }
            "scavenger" if !self.discard.is_empty() => {
                let top = self.card(*self.discard.last().unwrap()).name.clone();
                self.open("duelDraw", "action");
                self.ask(
                    i,
                    "Take your first card from the deck or the discards",
                    vec![
                        OptionItem::new("Draw both from the deck", "deck", 0),
                        OptionItem::new(format!("Take {top} first"), "salvage", 0),
                    ],
                )
            }
            "strategist" => {
                let three: Vec<_> = (0..3).filter_map(|_| self.next_card()).collect();
                let options = three
                    .iter()
                    .map(|&id| {
                        OptionItem::new(format!("Return {}", self.card(id).name), "return", 0)
                            .card(id)
                    })
                    .collect();
                self.players[i].hand.extend(&three);
                self.fired(i);
                self.open("duelDraw", "action");
                self.ask(i, "Keep two cards and return one to the deck", options)
            }
            "gambler" => {
                self.draw(i, 2);
                let shown = *self.players[i].hand.last().unwrap();
                let red = matches!(self.face(shown).1, 'H' | 'D');
                self.public(format!(
                    "{} shows {}. {}",
                    self.name(i),
                    self.card(shown).name,
                    if red { "Red, one more card." } else { "Black." }
                ));
                if red {
                    self.fired(i);
                    self.draw(i, 1)
                }
                self.goto("duelMenu")
            }
            "quartermaster" => {
                self.fired(i);
                self.draw(i, 3);
                self.goto("duelMenu")
            }
            _ => {
                self.draw(i, 2);
                self.goto("duelMenu")
            }
        }
    }
    fn drawn(&mut self, i: usize, o: &OptionItem) {
        match o.action.as_str() {
            "lift" => {
                self.fired(i);
                self.push("pull", i, i);
                self.push("grab", i, o.target);
                return self.resolve_then("duelMenu");
            }
            "salvage" => {
                self.fired(i);
                let id = self.data.discard.pop().unwrap();
                self.public(format!("{} takes {}.", self.name(i), self.card(id).name));
                self.players[i].hand.push(id);
                self.draw(i, 1)
            }
            "return" => {
                self.players[i].hand.retain(|k| *k != o.card);
                self.data.deck.push(o.card)
            }
            _ => self.draw(i, 2),
        }
        self.goto("duelMenu")
    }
    fn take_random(&mut self, i: usize, t: usize) {
        let k = self.data.random.pick(self.players[t].hand.len());
        let id = self.players[t].hand.remove(k);
        let name = self.card(id).name.clone();
        self.note(i, format!("You took {name} from {}.", self.name(t)));
        self.note(t, format!("{} took your {name}.", self.name(i)));
        self.public(format!(
            "{} took a card from {}.",
            self.name(i),
            self.name(t)
        ));
        self.players[i].hand.push(id);
        self.refill(t)
    }
    /// The Improviser never sits with an empty hand once an exchange ends.
    fn refill(&mut self, i: usize) {
        if self.arena_ref().stack.is_empty()
            && !self.players[i].dead
            && self.plays_as(i, "improviser")
            && self.players[i].hand.is_empty()
        {
            self.fired(i);
            self.draw(i, 1)
        }
    }
    fn serves(&self, i: usize, id: usize, need: &str) -> bool {
        let e = self.card(id).effect.as_str();
        e == need
            || self.plays_as(i, "turncoat")
                && matches!((e, need), ("attack", "shield") | ("shield", "attack"))
    }
    fn matching(&self, i: usize, need: &str, action: &str) -> Options {
        let mut names = vec![];
        self.players[i]
            .hand
            .iter()
            .filter(|&&id| self.serves(i, id, need))
            .filter_map(|&id| {
                let name = &self.card(id).name;
                let new = !names.contains(&name);
                names.push(name);
                new.then(|| OptionItem::new(format!("Play {name}"), action, 0).card(id))
            })
            .collect()
    }
    fn duel_plays(&self, i: usize) -> Options {
        let mut out = vec![];
        let mut seen = vec![];
        let alive = self.live();
        let shots = if self.plays_as(i, "gunslinger") || self.holds(i, "volcanic") {
            usize::MAX
        } else {
            1 + usize::from(self.plays_as(i, "vigilante"))
        };
        for &id in &self.players[i].hand {
            let c = self.card(id);
            if seen.contains(&&c.name) {
                continue;
            }
            seen.push(&c.name);
            let effect = if self.serves(i, id, "attack") {
                "attack"
            } else {
                c.effect.as_str()
            };
            let mut aim = |t: usize, label: String, card: usize| {
                out.push(OptionItem::new(label, effect, t).card(card))
            };
            match effect {
                "shield" => (),
                // With nothing left to draw, the card would only fetch itself
                // back from the discards, and the turn might never end.
                "draw" | "store" if self.deck.is_empty() && self.discard.is_empty() => (),
                "heal" | "saloon" | "draw" | "store" | "gatling" | "raid" => {
                    aim(i, c.name.clone(), id)
                }
                "mustang" | "scope" | "barrel" | "dynamite" => {
                    if !self.holds(i, effect) {
                        aim(i, format!("Put {} in play", c.name), id)
                    }
                }
                "reach" | "volcanic" => {
                    if self.weapon(i).is_none_or(|w| self.card(w).name != c.name) {
                        aim(i, format!("Equip {}", c.name), id)
                    }
                }
                _ => {
                    for &t in alive.iter().filter(|&&t| t != i) {
                        let near = self.steps(i, t);
                        let p = &self.players[t];
                        let legal = match effect {
                            "attack" => self.arena_ref().shots < shots && near <= self.gun_range(i),
                            "jail" => !self.is(t, "marshal") && !self.holds(t, "jail"),
                            "panic" | "strip" => {
                                let ok = effect == "strip" || near == 1;
                                if ok {
                                    // Gear is public. A hand card is taken blind.
                                    for &g in &p.gear {
                                        aim(
                                            t,
                                            format!(
                                                "{} → {}’s {}",
                                                c.name,
                                                self.name(t),
                                                self.card(g).name
                                            ),
                                            id * 1000 + g + 1,
                                        )
                                    }
                                }
                                if ok && !p.hand.is_empty() {
                                    aim(
                                        t,
                                        format!("{} → {}’s hand", c.name, self.name(t)),
                                        id * 1000,
                                    )
                                }
                                false
                            }
                            _ => true,
                        };
                        if legal {
                            aim(t, format!("{} → {}", c.name, self.name(t)), id)
                        }
                    }
                }
            }
        }
        out
    }
    fn duel_menu(&mut self) {
        if self.check("now") {
            return;
        }
        let i = self.arena_ref().seat;
        if self.players[i].dead {
            return self.goto("turn");
        }
        self.refill(i);
        let mut options = vec![OptionItem::new("End your turn", "end", 0)];
        options.extend(self.duel_plays(i));
        if self.hurt(i) {
            options.extend(self.mend_option(i))
        }
        self.open("duelPlay", "action");
        self.ask(i, "Play a card or end your turn", options)
    }
    fn push(&mut self, kind: &str, from: usize, to: usize) {
        self.arena().stack.push(Effect {
            kind: kind.into(),
            from: Some(from),
            to,
            n: 1,
            ..Default::default()
        })
    }
    fn resolve_then(&mut self, step: &str) {
        self.arena().then = step.into();
        self.goto("duelStack")
    }
    fn wound(&mut self, from: Option<usize>, to: usize, n: usize, then: &str) {
        self.arena().stack.push(Effect {
            kind: "wound".into(),
            from,
            to,
            n,
            ..Default::default()
        });
        self.resolve_then(then)
    }
    fn duel_play(&mut self, i: usize, o: &OptionItem) {
        let t = o.target;
        match o.action.as_str() {
            "end" => return self.goto("duelTrim"),
            "mend" => {
                self.arena().then = "duelMenu".into();
                return self.offer_mend(i);
            }
            _ => (),
        }
        let take = matches!(o.action.as_str(), "panic" | "strip");
        let (id, prize) = if take {
            (o.card / 1000, (o.card % 1000).checked_sub(1))
        } else {
            (o.card, None)
        };
        self.players[i].hand.retain(|k| *k != id);
        self.data.active.push(i);
        let c = self.card(id).clone();
        if let Some(b) = &mut self.shared {
            b.sources.insert(id, i);
        }
        self.public(if t == i {
            format!("{} played {}.", self.name(i), c.name)
        } else {
            format!("{} played {} on {}.", self.name(i), c.name, self.name(t))
        });
        let ring: Vec<_> = {
            let mut v = vec![];
            let mut j = self.after(i);
            while j != i {
                v.push(j);
                j = self.after(j)
            }
            v
        };
        match o.action.as_str() {
            "mustang" | "scope" | "barrel" | "dynamite" => {
                self.players[i].gear.push(id);
                return self.goto("duelMenu");
            }
            "jail" => {
                self.players[t].gear.push(id);
                return self.goto("duelMenu");
            }
            "reach" | "volcanic" => {
                if let Some(old) = self.weapon(i) {
                    self.players[i].gear.retain(|k| *k != old);
                    self.spend(old)
                }
                self.players[i].gear.push(id);
                return self.goto("duelMenu");
            }
            _ => self.spend(id),
        }
        match o.action.as_str() {
            "attack" => {
                self.arena().shots += 1;
                self.data.ledger.adverse.push(i);
                self.push("shot", i, t);
                if self.plays_as(i, "executioner") {
                    self.fired(i);
                    self.arena().stack.last_mut().unwrap().n = 2
                }
                let quick = self.plays_as(i, "gunslinger") || self.plays_as(i, "vigilante");
                if quick && self.arena_ref().shots > 1 {
                    self.fired(i)
                }
            }
            "gatling" | "raid" => {
                self.data.ledger.adverse.push(i);
                let kind = if o.action == "raid" { "raid" } else { "shot" };
                for &x in ring.iter().rev() {
                    self.push(kind, i, x)
                }
            }
            "duel" => {
                self.data.ledger.adverse.push(i);
                self.push("duel", i, t)
            }
            // With two players left it can be played, but restores nothing.
            "heal" if self.live().len() > 2 => {
                let kit = self.kit(i);
                self.duel_mend(i, kit)
            }
            "heal" => self.public(format!("{} recovers nothing.", self.name(i))),
            "saloon" => {
                for x in self.live() {
                    self.duel_mend(x, 1)
                }
            }
            "draw" => self.draw(i, c.power),
            "store" => {
                let cards: Vec<_> = (0..=ring.len()).filter_map(|_| self.next_card()).collect();
                let names: Vec<_> = cards
                    .iter()
                    .map(|&id| self.card(id).name.as_str())
                    .collect();
                self.public(format!("On offer · {}.", names.join(", ")));
                self.push("store", i, i);
                self.arena().stack.last_mut().unwrap().cards = cards;
            }
            _ => {
                // Panic! keeps the card and Cat Balou discards it.
                let keep = o.action == "panic";
                if let Some(g) = prize {
                    self.players[t].gear.retain(|k| *k != g);
                    if keep {
                        self.players[i].hand.push(g)
                    } else {
                        self.spend(g)
                    }
                } else {
                    self.push(if keep { "grab" } else { "toss" }, i, t)
                }
            }
        }
        self.resolve_then("duelMenu")
    }
    fn trim(&mut self) {
        let i = self.arena_ref().seat;
        let extra = self.players[i]
            .hand
            .len()
            .saturating_sub(self.arena_ref().health[i]);
        if self.players[i].dead || extra == 0 {
            return self.goto("turn");
        }
        self.open("duelDiscard", "action");
        let options = self.hand_options(i, &[]);
        self.ask(
            i,
            format!("Discard down to your health · {extra} left"),
            options,
        )
    }
    fn hand_options(&self, i: usize, skip: &[usize]) -> Options {
        let mut names = vec![];
        self.players[i]
            .hand
            .iter()
            .filter(|id| !skip.contains(id))
            .filter_map(|&id| {
                let name = &self.card(id).name;
                let new = !names.contains(&name);
                names.push(name);
                new.then(|| OptionItem::new(format!("Discard {name}"), "drop", 0).card(id))
            })
            .collect()
    }
    /// Health one Field kit gives back.
    fn kit(&self, i: usize) -> usize {
        1 + usize::from(self.plays_as(i, "medic"))
    }
    fn mend_option(&self, i: usize) -> Option<OptionItem> {
        (self.plays_as(i, "survivor") && self.players[i].hand.len() > 1)
            .then(|| OptionItem::new("Discard two cards for one health", "mend", 0))
    }
    fn offer_mend(&mut self, i: usize) {
        let options = self.hand_options(i, &self.arena_ref().picked);
        self.open("duelMend", "action");
        self.ask(i, "Discard two cards for one health", options)
    }

    // ---- Resolution ----
    fn done(&mut self) -> Effect {
        self.arena().stack.pop().unwrap()
    }
    fn resolve_stack(&mut self) {
        let Some(e) = self.arena_ref().stack.last().cloned() else {
            for i in self.live() {
                self.refill(i)
            }
            self.data.step = std::mem::take(&mut self.arena().then);
            return;
        };
        let t = e.to;
        if self.players[t].dead && e.kind != "store" {
            self.done();
            return;
        }
        match e.kind.as_str() {
            "shot" => {
                let covers =
                    usize::from(self.holds(t, "barrel")) + usize::from(self.plays_as(t, "soldier"));
                if e.n > 0 && e.tried < covers {
                    // Cover is allowed, never required.
                    self.open("duelCover", "action");
                    return self.ask(
                        t,
                        "A shot is aimed at you. Draw for cover?",
                        vec![
                            OptionItem::new("Draw for cover", "flip", 0),
                            OptionItem::new("Skip the draw", "skip", 0),
                        ],
                    );
                }
                if e.n == 0 {
                    self.public(format!("{} avoids the shot.", self.name(t)));
                    self.done();
                    return;
                }
                let mut options = vec![OptionItem::new("Take the hit", "skip", 0)];
                options.extend(self.matching(t, "shield", "shield"));
                if self.hurt(t) {
                    options.extend(self.mend_option(t))
                }
                self.open("duelDodge", "action");
                self.ask(
                    t,
                    if e.n > 1 {
                        "Two dodges are needed to avoid this shot"
                    } else {
                        "A shot is aimed at you"
                    },
                    options,
                )
            }
            "raid" | "duel" => {
                let mut options = vec![OptionItem::new("Take the hit", "skip", 0)];
                options.extend(self.matching(t, "attack", "return"));
                if self.hurt(t) {
                    options.extend(self.mend_option(t))
                }
                self.open("duelReturn", "action");
                self.ask(t, "Answer with an attack card or lose one health", options)
            }
            "store" => {
                if e.cards.is_empty() {
                    self.done();
                    return;
                }
                let mut names = vec![];
                let mut options = vec![];
                for &id in &e.cards {
                    let name = &self.card(id).name;
                    if !names.contains(&name) {
                        names.push(name);
                        options.push(OptionItem::new(format!("Take {name}"), "take", 0).card(id))
                    }
                }
                self.open("duelStore", "action");
                self.ask(t, "Choose one card on offer", options)
            }
            "grab" | "toss" => self.reach_into(e),
            "pull" => {
                self.done();
                self.draw(t, 1)
            }
            _ => self.apply_wound(e),
        }
    }
    /// Someone reaches for a random card. A Survivor may spend cards first.
    fn reach_into(&mut self, e: Effect) {
        let (i, t) = (e.from.unwrap(), e.to);
        if self.players[t].hand.is_empty() {
            self.done();
            return;
        }
        if e.tried == 0
            && self.hurt(t)
            && let Some(mend) = self.mend_option(t)
        {
            self.open("duelGuard", "action");
            return self.ask(
                t,
                format!("{} is about to take a card from your hand", self.name(i)),
                vec![OptionItem::new("Let them take a card", "skip", 0), mend],
            );
        }
        self.done();
        if e.kind == "grab" {
            return self.take_random(i, t);
        }
        let k = self.data.random.pick(self.players[t].hand.len());
        let id = self.players[t].hand.remove(k);
        self.public(format!("{} lost {}.", self.name(t), self.card(id).name));
        self.spend(id);
        self.refill(t)
    }
    /// Give back one life while a fatal wound waits. It still counts as lost.
    fn soften(&mut self) {
        let e = self.arena().stack.last_mut().unwrap();
        e.lost = e.lost.max(e.n);
        e.n -= 1
    }
    fn apply_wound(&mut self, e: Effect) {
        let t = e.to;
        let hp = self.arena_ref().health[t];
        let lost = e.lost.max(e.n);
        if e.n < hp {
            self.done();
            self.arena().health[t] = hp - e.n;
            self.public(format!("{} has {} health left.", self.name(t), hp - e.n));
            if self.plays_as(t, "martyr") {
                self.fired(t);
                self.draw(t, lost)
            }
            if self.plays_as(t, "pickpocket")
                && let Some(f) = e.from.filter(|f| *f != t && !self.players[*f].dead)
            {
                self.fired(t);
                for _ in 0..lost {
                    self.push("grab", t, f)
                }
            }
            return;
        }
        // The rescue window opens for every lethal hit, whatever the hand holds.
        let mut options = vec![OptionItem::new("Fall", "fall", 0)];
        if self.live().len() > 2 {
            let mut beers = self.matching(t, "heal", "rescue");
            beers.truncate(1);
            options.extend(beers)
        }
        options.extend(self.mend_option(t));
        self.open("duelRescue", "action");
        self.ask(t, "This hit is fatal. Can you recover?", options)
    }
    fn fall(&mut self, t: usize, from: Option<usize>) {
        let identity = self.players[t].identity.clone();
        self.arena().health[t] = 0;
        let label = match identity.as_str() {
            "marshal" => "Marshal",
            "deputy" => "Deputy",
            "outlaw" => "Outlaw",
            _ => "Renegade",
        };
        self.public(format!("{} was the {label}.", self.name(t)));
        if let Some(heir) = self
            .live()
            .into_iter()
            .find(|&i| i != t && self.plays_as(i, "inheritor"))
        {
            let mut cards = std::mem::take(&mut self.players[t].hand);
            cards.extend(std::mem::take(&mut self.players[t].gear));
            if !cards.is_empty() {
                self.fired(heir);
                self.public(format!(
                    "{} inherits {} cards.",
                    self.name(heir),
                    cards.len()
                ));
                self.players[heir].hand.extend(cards)
            }
        }
        self.kill(t);
        if self.check("now") {
            return;
        }
        let mut left = self.live().into_iter();
        if let Some(i) = left.find(|&i| self.plays_as(i, "undertaker")) {
            self.fired(i);
            self.public(format!("{} draws two cards.", self.name(i)));
            self.draw(i, 2)
        }
        if let Some(f) = from.filter(|f| !self.players[*f].dead && *f != t) {
            if identity == "outlaw" {
                self.public(format!("{} collects a three-card bounty.", self.name(f)));
                self.draw(f, 3)
            } else if identity == "deputy" && self.is(f, "marshal") {
                self.public("The Marshal discards everything for shooting a Deputy.");
                self.drop_cards(f)
            }
        }
    }
    pub(super) fn duel_mend(&mut self, t: usize, power: usize) {
        let d = self.arena();
        let next = (d.health[t] + power).min(d.most[t]);
        if next > d.health[t] {
            d.health[t] = next;
            self.public(format!("{} recovers to {next} health.", self.name(t)))
        }
    }
    /// A Gambit character's special strike is dodged like any other shot.
    pub(super) fn duel_strike(&mut self, hit: &Attack) {
        self.public(format!("A strike targets {}.", self.name(hit.target)));
        if self.resist_hit(hit) {
            return self.next_hit();
        }
        self.next_hit();
        self.push("shot", hit.actor, hit.target);
        self.resolve_then("attacks")
    }
    pub(super) fn duel_step(&mut self, step: &str, a: &Answers) -> bool {
        match step {
            "duelFuse" => self.fuse(),
            "duelJail" => self.jail(),
            "duelMenu" => self.duel_menu(),
            "duelTrim" => self.trim(),
            "duelStack" => self.resolve_stack(),
            _ => {
                let Some((i, o)) = a.first().cloned() else {
                    return false;
                };
                return self.duel_answer(step, i, &o);
            }
        }
        true
    }
    fn duel_answer(&mut self, step: &str, i: usize, o: &OptionItem) -> bool {
        let discard = |g: &mut Self| {
            g.players[i].hand.retain(|k| *k != o.card);
            g.spend(o.card);
        };
        self.goto("duelStack");
        match step {
            "duelDraw" => self.drawn(i, o),
            "duelPlay" => self.duel_play(i, o),
            "duelDiscard" => {
                discard(self);
                self.goto("duelTrim")
            }
            "duelMend" => {
                self.arena().picked.push(o.card);
                if self.arena_ref().picked.len() < 2 {
                    self.offer_mend(i)
                } else {
                    for id in std::mem::take(&mut self.arena().picked) {
                        self.players[i].hand.retain(|k| *k != id);
                        self.spend(id)
                    }
                    self.fired(i);
                    self.public(format!("{} discards two cards to recover.", self.name(i)));
                    // Only a fatal wound is still waiting to land. Any other effect
                    // on the stack goes on after the recovery.
                    if self
                        .arena_ref()
                        .stack
                        .last()
                        .is_some_and(|e| e.kind == "wound")
                    {
                        self.soften()
                    } else {
                        self.duel_mend(i, 1)
                    }
                }
            }
            "duelDodge" | "duelReturn" | "duelGuard" if o.action == "mend" => self.offer_mend(i),
            "duelCover" => {
                self.arena().stack.last_mut().unwrap().tried += 1;
                if o.action != "skip" && self.flip(i, "Cover", heart) {
                    if self.plays_as(i, "soldier") {
                        self.fired(i)
                    }
                    self.arena().stack.last_mut().unwrap().n -= 1;
                }
            }
            "duelGuard" => self.arena().stack.last_mut().unwrap().tried = 1,
            "duelDodge" => {
                if o.action == "skip" {
                    let e = self.done();
                    self.push("wound", e.from.unwrap(), i)
                } else {
                    discard(self);
                    self.public(format!(
                        "{} plays {}.",
                        self.name(i),
                        self.card(o.card).name
                    ));
                    self.arena().stack.last_mut().unwrap().n -= 1
                }
            }
            "duelReturn" => {
                let e = self.done();
                let from = e.from.unwrap();
                if o.action == "skip" {
                    self.push("wound", e.owner.unwrap_or(from), i)
                } else {
                    discard(self);
                    self.public(format!(
                        "{} answers with {}.",
                        self.name(i),
                        self.card(o.card).name
                    ));
                    if e.kind == "duel" {
                        self.push("duel", i, from);
                        self.arena().stack.last_mut().unwrap().owner = e.owner.or(Some(from))
                    }
                }
            }
            "duelStore" => {
                self.players[i].hand.push(o.card);
                self.public(format!(
                    "{} takes {}.",
                    self.name(i),
                    self.card(o.card).name
                ));
                let next = self.after(i);
                let e = self.arena().stack.last_mut().unwrap();
                e.cards.retain(|k| *k != o.card);
                e.to = next
            }
            "duelRescue" => match o.action.as_str() {
                "rescue" => {
                    discard(self);
                    self.public(format!("{} recovers just in time.", self.name(i)));
                    for _ in 0..self.kit(i) {
                        if self.arena_ref().stack.last().unwrap().n > 0 {
                            self.soften()
                        } else {
                            self.duel_mend(i, 1)
                        }
                    }
                }
                "mend" => self.offer_mend(i),
                _ => {
                    let e = self.done();
                    self.fall(i, e.from)
                }
            },
            _ => return false,
        }
        true
    }
    pub(super) fn duel_check(&mut self) -> bool {
        let find = |id: &str| -> Vec<usize> {
            (0..self.players.len())
                .filter(|&i| self.is(i, id))
                .collect()
        };
        let alive = self.live();
        let standing = |ids: &[usize]| ids.iter().any(|i| alive.contains(i));
        let (law, deputies) = (find("marshal"), find("deputy"));
        let (outlaws, renegades) = (find("outlaw"), find("renegade"));
        if !standing(&law) {
            if self.cfg.goal("marshalDown").is_none() {
                return false;
            }
            if alive.len() == 1 && standing(&renegades) {
                self.finish_for(
                    "independent",
                    alive,
                    "A Renegade is the last player standing",
                );
            } else {
                self.finish_for("evil", outlaws, "The Marshal was eliminated");
            }
            return true;
        }
        if self.cfg.goal("outlawsGone").is_some() && !standing(&outlaws) && !standing(&renegades) {
            self.finish_for(
                "good",
                [law, deputies].concat(),
                "Every Outlaw and Renegade was eliminated",
            );
            return true;
        }
        false
    }
    pub(super) fn duel_view(&self, seat: usize, v: &mut Value) {
        let d = self.arena_ref();
        let done = self.winner.is_some();
        for (i, p) in self.players.iter().enumerate() {
            if self.shared.is_some() {
                if i == seat {
                    v["range"] = json!(self.gun_range(seat));
                }
            }
            let out = &mut v["players"][i];
            if self.shared.is_some() && i != seat && !p.dead && !self.players[seat].dead {
                out["distance"] = json!(self.steps(seat, i));
            }
            out["health"] = json!(d.health[i]);
            out["maxHealth"] = json!(d.most[i]);
            out["wounded"] = json!(d.health[i] < d.most[i]);
            // Every card in play is public in this game.
            out["equipment"] = json!(
                p.gear
                    .iter()
                    .map(|id| self.card(*id).name.as_str())
                    .collect::<Vec<_>>()
            );
            if done || p.dead || p.identity == "marshal" {
                out["identity"] = json!(p.identity);
            }
        }
        v["identity"] = json!(self.players[seat].identity);
        v["table"] = json!({"turn":d.seat,"deck":self.deck.len(),"discard":self.discard.len(),
            "marshal":self.captain});
        v["turnsAway"] = json!(self.turns_away(seat, d.seat));
    }
}
