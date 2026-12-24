use super::*;

impl Game {
    // IDs belong to copies, not designs. Every physical copy lives in exactly
    // one of deck / discard / retired / hand / gear, even during a response.
    // Large tables shuffle in more decks, whose IDs carry on from the first.
    pub(super) fn card(&self, id: usize) -> &config::Card {
        let id = id % self.printed();
        let mut base = 0;
        for c in &self.cfg.cards.deck {
            base += c.copies;
            if id < base {
                return c;
            }
        }
        unreachable!("Unknown card in checkpoint")
    }
    /// Cards in one deck.
    pub(super) fn printed(&self) -> usize {
        self.cfg.cards.deck.iter().map(|c| c.copies).sum()
    }
    /// How many living players act before this seat does.
    pub(super) fn turns_away(&self, seat: usize, now: usize) -> Option<usize> {
        let ahead = !self.players[seat].dead && self.winner.is_none();
        ahead.then(|| {
            let n = self.players.len();
            (0..(seat + n - now) % n)
                .filter(|k| !self.players[(now + k) % n].dead)
                .count()
        })
    }
    pub(super) fn deal_cards(&mut self) {
        if !self.cfg.cards.enabled || self.cfg.separate_identity() {
            return;
        }
        let total = self.cfg.cards.deck.iter().map(|c| c.copies).sum::<usize>();
        self.data.deck = (0..total).collect();
        self.data.random.shuffle(&mut self.data.deck);
        if self.cfg.cards.hands {
            self.fresh_hands()
        }
    }
    pub(super) fn fresh_hands(&mut self) {
        for _ in 0..self.cfg.cards.hand_size {
            for i in self.live() {
                self.draw(i, 1);
            }
        }
    }
    pub(super) fn clear_hands(&mut self) {
        if self.cfg.cards.enabled && !self.cfg.cards.hands {
            for i in self.live() {
                for id in std::mem::take(&mut self.players[i].hand) {
                    self.spend(id)
                }
            }
        }
    }
    pub(super) fn draw(&mut self, i: usize, count: usize) {
        for _ in 0..count {
            if self.cfg.rules == 0 && self.players[i].hand.len() >= 12 {
                return;
            }
            if self.deck.is_empty() && self.cfg.cards.reshuffle {
                self.data.deck = std::mem::take(&mut self.data.discard);
                self.data.random.shuffle(&mut self.data.deck);
            }
            let Some(id) = self.data.deck.pop() else {
                self.note(i, "No cards remain to draw.");
                return;
            };
            self.recycle();
            let c = self.card(id);
            let who = if self.cfg.rules == 1 {
                "You"
            } else {
                self.name(i)
            };
            let label = format!("{who} drew {}.", c.name);
            self.note(i, label);
            self.players[i].hand.push(id);
        }
    }
    pub(super) fn spend(&mut self, id: usize) {
        if self.cfg.cards.discard {
            self.data.discard.push(id)
        } else {
            self.data.retired.push(id)
        }
    }
    pub(super) fn drop_cards(&mut self, i: usize) {
        let held = std::mem::take(&mut self.players[i].hand);
        let gear = std::mem::take(&mut self.players[i].gear);
        for id in held.into_iter().chain(gear) {
            self.spend(id)
        }
    }
    pub(super) fn hurt(&self, i: usize) -> bool {
        self.duel
            .as_ref()
            .map_or(!self.players[i].injuries.is_empty(), |d| {
                d.health[i] < d.most[i]
            })
    }
    fn range(&self, i: usize, x: usize) -> bool {
        if !self.cfg.cards.range {
            return true;
        }
        let alive = self.live();
        let Some(from) = alive.iter().position(|q| *q == i) else {
            return false;
        };
        let Some(to) = alive.iter().position(|q| *q == x) else {
            return false;
        };
        let d = from.abs_diff(to);
        let reach = self.players[i]
            .gear
            .iter()
            .map(|id| self.card(*id).power)
            .max()
            .unwrap_or(0);
        d.min(alive.len() - d) <= 1 + reach
    }
    fn allowed(card: &config::Card, i: usize, t: usize) -> bool {
        (i == t && card.target != "other") || (i != t && card.target != "self")
    }
    pub(super) fn plays(&self, i: usize) -> Options {
        let mut options = vec![skip()];
        for &id in &self.players[i].hand {
            let c = self.card(id);
            if c.phase != self.phase() || c.effect == "shield" {
                continue;
            }
            for x in self.live() {
                if !Self::allowed(c, i, x) || !self.reachable(i, x) {
                    continue;
                }
                if c.effect == "attack" && !self.range(i, x) {
                    continue;
                }
                if c.effect == "heal" && !self.hurt(x) {
                    continue;
                }
                let label = format!("{} · {} → {}", c.name, c.effect, self.name(x));
                options.push(OptionItem::new(label, &c.effect, x).card(id));
            }
        }
        options
    }
    pub(super) fn turn_action(&mut self) {
        if self.tryal.is_some() {
            return self.tryal_turn();
        }
        if self.duel.is_some() {
            return self.duel_turn();
        }
        let n = self.players.len();
        while self.turn < n {
            let seat = (self.captain + self.turn) % n;
            self.data.turn += 1;
            if self.players[seat].dead {
                continue;
            }
            self.data.actor = seat;
            if !self.cfg.cards.hands {
                self.fresh_hands()
            } else {
                self.draw(seat, 1)
            }
            self.public(format!("{} takes a turn.", self.name(seat)));
            self.open("play", "action");
            self.ask(seat, "Choose a card or pass", self.plays(seat));
            return;
        }
        self.goto("lock");
    }
    pub(super) fn end_turn(&mut self) {
        self.clear_hands();
        if !self.check("now") {
            self.goto("turn")
        }
    }
    fn reveal_card(&mut self, i: usize, id: usize) {
        let c = self.card(id);
        let label = format!("{} played {}.", self.name(i), c.name);
        if c.visibility == "public" {
            self.public(label)
        } else {
            self.note(i, label)
        }
        self.players[i].hand.retain(|k| *k != id);
    }
    pub(super) fn play_cards(&mut self, answers: Answers) {
        for (i, a) in answers {
            if a.action == "skip" {
                continue;
            }
            self.data.active.push(i);
            self.reveal_card(i, a.card);
            let power = self.card(a.card).power;
            let x = a.target;
            match a.action.as_str() {
                "reach" => {
                    for k in std::mem::take(&mut self.players[x].gear) {
                        self.spend(k)
                    }
                    self.players[x].gear.push(a.card);
                    continue;
                }
                "attack" => {
                    self.data.ledger.adverse.push(i);
                    self.data.attacks.push(Attack {
                        actor: i,
                        target: x,
                        night: false,
                        power,
                        clock: String::new(),
                    })
                }
                "heal" => self.heal(x, power),
                "draw" => self.draw(x, power),
                _ => unreachable!(),
            }
            self.spend(a.card);
        }
        self.drain(if self.phase() == "turn" {
            "endTurn"
        } else {
            "skill"
        });
    }
    pub(super) fn drain(&mut self, step: &str) {
        self.data.after = step.into();
        self.data.reactor = 0;
        self.goto("attacks");
    }
    fn shields(&self, i: usize, t: usize, power: usize) -> Options {
        let mut opts = vec![OptionItem::new("Stand down", "skip", 0)];
        for &id in &self.players[i].hand {
            let c = self.card(id);
            if c.effect == "shield"
                && c.phase == self.phase()
                && Self::allowed(c, i, t)
                && c.power >= power
            {
                opts.push(
                    OptionItem::new(
                        format!("Spend {} for {}", c.name, self.name(t)),
                        "shield",
                        t,
                    )
                    .card(id),
                );
            }
        }
        opts
    }
    pub(super) fn next_hit(&mut self) {
        self.data.reactor = 0;
        self.data.attacks.remove(0);
        self.goto("attacks");
    }
    pub(super) fn process_attack(&mut self) {
        let Some(hit) = self.attacks.first().cloned() else {
            self.data.step = std::mem::take(&mut self.data.after);
            return;
        };
        let t = hit.target;
        if self.players[t].dead {
            self.next_hit();
            return;
        }
        if self.reactor == 0 {
            if self.cfg.catalog == 1 && self.intercept_hit(&hit) {
                return;
            }
            if hit.night && (self.disclosed.contains(&t) || self.has_asylum(t))
                || self.guard_stops(&hit)
            {
                // A moderator names the dead and never explains a survivor.
                if self.village.is_none() {
                    self.public("Protection stopped a strike.")
                }
                self.next_hit();
                return;
            }
            self.public(format!("A strike targets {}.", self.name(t)));
        }
        if self.duel.is_some() {
            return self.duel_strike(&hit);
        }
        if self.cfg.cards.enabled
            && self.cfg.cards.reactions
            && self
                .cfg
                .cards
                .deck
                .iter()
                .any(|c| c.effect == "shield" && c.phase == self.phase())
        {
            // Every living seat gets the window, even when it has no matching
            // copy. Neither recipient count nor turn order discloses a hand.
            let mut responders = self.live();
            let start = responders.iter().position(|x| *x == t).unwrap();
            responders.rotate_left(start);
            if self.reactor < responders.len() {
                if self.cfg.phases[self.cursor].reaction == "sequential" {
                    responders = vec![responders[self.reactor]];
                    self.data.reactor += 1;
                } else {
                    self.data.reactor = responders.len();
                }
                self.open("respond", "action");
                let msg = format!(
                    "Protect {} from a strength {} strike?",
                    self.name(t),
                    hit.power
                );
                for i in responders {
                    self.ask(i, &msg, self.shields(i, t, hit.power))
                }
                return;
            }
        }
        if self.cfg.catalog == 1 && self.resist_hit(&hit) {
            self.next_hit();
            return;
        }
        if hit.night {
            self.data.ledger.night_hit = true;
        }
        if hit.night && self.phase() == "strike" {
            self.data.strikes += 1;
        }
        // Static damage is lethal on the next hit. Timed injuries keep
        // independent countdowns and may be treated separately.
        let second_hit = self.players[t].injuries.iter().any(|w| w.timer.is_empty())
            || (hit.clock.is_empty() && !self.players[t].injuries.is_empty());
        if !self.cfg.wounds || second_hit || hit.power >= 2 {
            self.kill(t);
        } else {
            let created = self.tick;
            let created_round = self.round;
            let timed = !hit.clock.is_empty();
            self.players[t].injuries.push(Injury {
                ticks: if timed { 2 } else { 0 },
                fatal: timed,
                created,
                created_round,
                timer: hit.clock,
            });
            self.public(format!("{} is wounded.", self.name(t)));
        }
        self.next_hit();
    }
    pub(super) fn resolve_shields(&mut self, answers: Answers) {
        let offers = answers
            .iter()
            .filter(|(_, x)| x.action == "shield")
            .collect::<Vec<_>>();
        if !offers.is_empty() {
            let (i, a) = offers[self.data.random.pick(offers.len())];
            self.reveal_card(*i, a.card);
            self.spend(a.card);
            if *i != a.target && self.players[*i].role == "renegade" {
                let side = self.players[a.target].evil as usize;
                self.players[*i].protected[side] = true;
                self.note(*i, "You protected another player.");
            }
            self.public(format!("A shield protected {}.", self.name(a.target)));
            self.next_hit();
        } else {
            self.goto("attacks")
        }
    }
    pub(super) fn tick_injuries(&mut self, phase: &str) {
        let tick = self.tick;
        let round = self.round;
        for i in self.live() {
            let mut death = false;
            for w in &mut self.players[i].injuries {
                if w.timer == phase
                    && w.created != tick
                    && w.ticks > 0
                    && (phase != "round" || w.created_round != round)
                {
                    w.ticks -= 1;
                    death |= w.ticks == 0 && w.fatal;
                }
            }
            if death {
                self.kill(i)
            }
        }
    }
    pub(super) fn kill(&mut self, t: usize) {
        if self.players[t].dead {
            return;
        }
        self.players[t].dead = true;
        let bonds = self.last_rites(t);
        self.drop_cards(t);
        self.catalog_death(t);
        self.public(format!("{} was eliminated.", self.name(t)));
        self.mourn(t, bonds);
    }
    pub(super) fn heal(&mut self, t: usize, power: usize) {
        if self.duel.is_some() {
            return self.duel_mend(t, power);
        }
        let new = self.players[t].injuries.len().saturating_sub(power);
        self.players[t].injuries.truncate(new);
        self.public(format!("{} received treatment.", self.name(t)));
    }
}
