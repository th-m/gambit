//! Secret Hitler procedures. A finite order deck, offices with term limits, an
//! election tracker, single-use executive powers and a late veto.
use super::*;

#[derive(Default, Debug, Serialize, Deserialize)]
pub(super) struct Cabinet {
    /// Face-down orders, drawn from the end. True is Quiet. Never projected.
    pub deck: Vec<bool>,
    pub discard: Vec<bool>,
    /// Regular rotation, which a special election leaves untouched.
    pub rotation: usize,
    pub turnover: bool,
    pub special: Option<usize>,
    pub last: Option<(usize, usize)>,
    pub failures: usize,
    pub refused: bool,
    pub inspected: Vec<usize>,
}
const OPEN: usize = 6;
const QUIET: usize = 11;

fn power(seats: usize, quiet: usize) -> &'static str {
    match (seats, quiet) {
        (_, 4 | 5) => "execute",
        (..=6, 3) => "peek",
        (7.., 3) => "special",
        (7.., 2) | (9.., 1) => "investigate",
        _ => "",
    }
}

impl Game {
    fn office(&mut self) -> &mut Cabinet {
        self.data.cabinet.as_mut().unwrap()
    }
    fn office_ref(&self) -> &Cabinet {
        self.cabinet.as_ref().unwrap()
    }
    pub(super) fn deal_cabinet(&mut self) {
        let mut deck = vec![false; OPEN];
        deck.resize(OPEN + QUIET, true);
        self.data.random.shuffle(&mut deck);
        self.data.cabinet = Some(Cabinet {
            deck,
            rotation: self.captain,
            ..Default::default()
        });
    }
    fn renew_deck(&mut self) {
        let mut all = {
            let c = self.office();
            if c.deck.len() >= 3 {
                return;
            }
            let mut all = std::mem::take(&mut c.deck);
            all.append(&mut c.discard);
            all
        };
        self.data.random.shuffle(&mut all);
        self.office().deck = all;
        self.public("The remaining orders and discards were shuffled together.");
    }
    pub(super) fn nominate(&mut self) {
        self.data.ticket = false;
        let next = self.office().special.take();
        if let Some(t) = next.filter(|t| !self.players[*t].dead) {
            self.data.captain = t;
        } else {
            let mut seat = self.office_ref().rotation;
            if self.office_ref().turnover || self.players[seat].dead {
                seat = self.after(seat);
            }
            self.office().rotation = seat;
            self.data.captain = seat;
        }
        self.office().turnover = false;
        let (alive, c, last) = (self.live(), self.captain, self.office_ref().last);
        let open: Vec<_> = alive
            .iter()
            .copied()
            .filter(|&i| i != c)
            .filter(|&i| last.is_none_or(|(p, d)| i != d && (i != p || alive.len() <= 5)))
            .collect();
        self.public(format!("{} is the candidate for captain.", self.name(c)));
        self.open("ticket", "team");
        self.ask(c, "Nominate a deputy", self.targets(&open, "nominate"));
    }
    fn ticket_ballot(&mut self) {
        self.ballot(
            format!(
                "Elect {} and deputy {}?",
                self.name(self.captain),
                self.name(self.deputy)
            ),
            "government",
            "No",
            "Yes",
        )
    }
    fn elect_government(&mut self, a: &Answers) {
        self.publish_ballot(a, "Yes", "No");
        if !self.ledger.vetoed && self.cast("censor").is_some() {
            self.data.ledger.vetoed = true;
            self.public("The Censor calls for a replacement ballot.");
            return self.ticket_ballot();
        }
        self.rejection_info(a);
        let veto = std::mem::take(&mut self.data.ledger.veto);
        let yes = a.iter().filter(|(_, o)| o.action == "yes").count();
        self.office().turnover = true;
        if 2 * yes <= a.len() || veto {
            self.public("The ticket was rejected.");
            self.government_fails();
            return;
        }
        let (c, d) = (self.captain, self.deputy);
        self.data.ticket = true;
        self.office().last = Some((c, d));
        self.public(format!(
            "{} and {} were elected.",
            self.name(c),
            self.name(d)
        ));
        if let Some(goal) = self.cfg.goal("usurper")
            && self.enacted[1] >= goal
        {
            if self.players[d].role == "usurper" {
                self.fired(d);
                self.finish(
                    "evil",
                    "The Usurper was elected deputy after enough Quiet orders",
                );
                return;
            }
            self.public(format!("{} is not the Usurper.", self.name(d)));
        }
        self.goto("lock")
    }
    /// A rejected ticket or an agreed veto. The third in a row enacts the top
    /// order without a power, and forgets the term limits.
    fn government_fails(&mut self) {
        self.data.ticket = false;
        self.office().failures += 1;
        if self.office_ref().failures == 3 {
            self.public("Three governments failed in a row. The top order takes effect.");
            let quiet = self.office().deck.pop().unwrap();
            self.enact_order(quiet);
            self.office().last = None;
            self.renew_deck();
        }
        self.goto("lock")
    }
    fn enact_order(&mut self, quiet: bool) {
        self.data.enacted[usize::from(quiet)] += 1;
        self.data.score[usize::from(quiet)] += 1;
        self.office().failures = 0;
        self.public(if quiet {
            "A Quiet order was enacted."
        } else {
            "An Open order was enacted."
        });
    }
    pub(super) fn legislate(&mut self) {
        let (c, d) = (self.captain, self.deputy);
        if !self.ticket || self.players[c].dead || self.players[d].dead {
            self.data.ticket = false;
            self.goto("lock");
            return;
        }
        self.office().refused = false;
        let deck = &mut self.office().deck;
        let mut drawn = deck.split_off(deck.len() - 3);
        drawn.reverse();
        self.data.order = drawn;
        self.data.original_order = self.order.iter().filter(|q| **q).count();
        self.note(c, format!("You drew {}.", self.order_names()));
        self.open("discardOrder", "action");
        self.ask(
            c,
            "Discard one order privately",
            self.order_options("discard"),
        );
    }
    fn order_names(&self) -> String {
        self.order
            .iter()
            .map(|q| if *q { "Quiet" } else { "Open" })
            .collect::<Vec<_>>()
            .join(", ")
    }
    fn offer_orders(&mut self) {
        let mut options = self.order_options("selectOrder");
        if self.enacted[1] >= 5 && !self.office_ref().refused {
            options.push(OptionItem::new("Propose a veto", "veto2", 0))
        }
        self.open("enactOrder", "action");
        self.ask(self.deputy, "Select the order to enact", options);
    }
    fn choose_order(&mut self, choice: usize) {
        let d = self.deputy;
        let chosen = self.data.order.remove(choice);
        let rest = std::mem::take(&mut self.data.order);
        self.office().discard.extend(rest);
        self.data.quiet = chosen;
        if chosen {
            self.data.ledger.adverse.push(d)
        }
        let quiet = chosen && self.cast("fixer").is_none() && !self.civil_guard();
        self.data.ledger.altered = quiet != chosen;
        self.data.ledger.outcome = quiet;
        self.enact_order(quiet);
        self.data.ticket = false;
        self.renew_deck();
        // A closing order is the last one its officials served on.
        let officials = vec![self.captain, d];
        let earlier = std::mem::replace(&mut self.data.ledger.former_group, officials);
        if self.check("now") {
            return;
        }
        self.data.ledger.former_group = earlier;
        self.goto("lock");
        if quiet {
            self.grant_power()
        }
    }
    fn grant_power(&mut self) {
        let c = self.captain;
        let kind = power(self.players.len(), self.enacted[1]);
        let others: Vec<_> = self
            .live()
            .into_iter()
            .filter(|&i| {
                i != c && (kind != "investigate" || !self.office_ref().inspected.contains(&i))
            })
            .collect();
        let prompt = match kind {
            "peek" => {
                let top: Vec<_> = self
                    .office_ref()
                    .deck
                    .iter()
                    .rev()
                    .take(3)
                    .map(|q| if *q { "Quiet" } else { "Open" })
                    .collect();
                self.note(c, format!("The next three orders are {}.", top.join(", ")));
                self.public(format!("{} examined the next three orders.", self.name(c)));
                return;
            }
            "investigate" => "Investigate one player’s loyalty",
            "special" => "Choose the next candidate for captain",
            "execute" => "Execute one player",
            _ => return,
        };
        if others.is_empty() {
            return;
        }
        self.open("executive", "action");
        self.ask(c, prompt, self.targets(&others, kind));
    }
    fn use_power(&mut self, i: usize, o: &OptionItem) {
        let t = o.target;
        self.goto("lock");
        match o.action.as_str() {
            "investigate" => {
                let evil = self.players[t].evil;
                self.office().inspected.push(t);
                self.learn(i, t);
                self.note(
                    i,
                    format!(
                        "{} is {}.",
                        self.name(t),
                        if evil { "Evil" } else { "Good" }
                    ),
                );
                self.public(format!("{} investigated {}.", self.name(i), self.name(t)));
            }
            "special" => {
                self.office().special = Some(t);
                self.public(format!(
                    "{} calls a special election for {}.",
                    self.name(i),
                    self.name(t)
                ));
            }
            _ => {
                self.public(format!("{} executed {}.", self.name(i), self.name(t)));
                self.kill(t);
                if !self.check("now") && self.cfg.uses("usurper") {
                    self.public(format!("{} was not the Usurper.", self.name(t)))
                }
            }
        }
    }
    pub(super) fn cabinet_step(&mut self, step: &str, a: &Answers) -> bool {
        match step {
            "ticket" => {
                self.data.deputy = safe_one(a);
                self.ticket_ballot()
            }
            "government" => self.elect_government(a),
            "discardOrder" => {
                let gone = self.data.order.remove(safe_one(a));
                self.office().discard.push(gone);
                self.note(self.deputy, format!("You received {}.", self.order_names()));
                self.offer_orders()
            }
            "enactOrder" if a[0].1.action == "veto2" => {
                self.public(format!("{} proposes a veto.", self.name(self.deputy)));
                self.open("vetoReply", "action");
                self.ask(
                    self.captain,
                    "Discard both remaining orders?",
                    vec![
                        OptionItem::new("Refuse the veto", "refuse", 0),
                        OptionItem::new("Agree to the veto", "agree", 0),
                    ],
                );
            }
            "enactOrder" => self.choose_order(safe_one(a)),
            "vetoReply" if a[0].1.action == "agree" => {
                self.public("Both officials agreed to a veto.");
                let rest = std::mem::take(&mut self.data.order);
                self.office().discard.extend(rest);
                self.renew_deck();
                self.government_fails();
            }
            "vetoReply" => {
                self.public("The captain refused the veto.");
                self.office().refused = true;
                self.offer_orders()
            }
            "executive" => {
                let (i, o) = a[0].clone();
                self.use_power(i, &o)
            }
            _ => return false,
        }
        true
    }
    pub(super) fn cabinet_check(&mut self) -> bool {
        let goal = |k| self.cfg.goal(k);
        let result = if goal("open").is_some_and(|n| self.enacted[0] >= n) {
            ("good", "Open orders")
        } else if goal("quiet").is_some_and(|n| self.enacted[1] >= n) {
            ("evil", "Quiet orders")
        } else if self.players.iter().any(|p| p.dead && p.role == "usurper") {
            ("good", "The Usurper was eliminated")
        } else {
            return false;
        };
        self.finish(result.0, result.1);
        true
    }
    pub(super) fn cabinet_view(&self, v: &mut Value) {
        let c = self.office_ref();
        v["table"] = json!({"captain":self.captain,
            "deputy":(self.ticket||matches!(self.step.as_str(),"government")).then_some(self.deputy),
            "open":self.enacted[0],"quiet":self.enacted[1],"failures":c.failures,
            "deck":c.deck.len(),"discard":c.discard.len(),"officials":c.last,
            "inspected":c.inspected,"veto":self.enacted[1]>=5});
    }
}
