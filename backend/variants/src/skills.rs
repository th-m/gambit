use super::*;

impl Game {
    // Preset actions and custom additions share the same scheduling path. A
    // configured row, even an explicitly disabled one, shadows its native pair.
    fn abilities(&self) -> Vec<Skill> {
        let mut list = self
            .cfg
            .abilities
            .iter()
            .filter(|a| self.cfg.working(a))
            .cloned()
            .collect::<Vec<_>>();
        let protection = if self.cfg.has("hunt") {
            "hunt"
        } else if self.cfg.has("strike") {
            "strike"
        } else {
            "mission"
        };
        let healing = if self.cfg.has("mission") {
            "mission"
        } else {
            &self.cfg.phases[0].kind
        };
        for (role, effect, phase) in [
            ("guardian", "shield", protection),
            ("hunter", "shield", protection),
            ("medic", "heal", healing),
            ("crosswind", "crosswind", "mission"),
            ("seer", "investigate", "investigate"),
        ] {
            if self.cfg.uses(role)
                && !self.cfg.mapped(role)
                && self.cfg.has(phase)
                && !self.cfg.custom(role, effect)
                && (effect != "heal" || self.cfg.wounds)
            {
                list.push(Skill {
                    role: role.into(),
                    effect: effect.into(),
                    activate: phase.into(),
                    observe: phase.into(),
                    resolve: phase.into(),
                    enabled: true,
                    clock: "round".into(),
                })
            }
        }
        list.retain(|a| {
            a.activate == self.phase() && self.cfg.can_finish(a, self.round, self.cursor)
        });
        list
    }
    fn can_use(&self, i: usize, a: &Skill) -> bool {
        !self.players[i].dead
            && self.players[i].role == a.role
            && !self.players[i].used.contains(&a.effect)
    }
    fn ability_targets(&self, i: usize, a: &Skill) -> Options {
        let mut opts = vec![skip()];
        for t in self.live() {
            if !self.reachable(i, t)
                || t == i && !matches!(a.effect.as_str(), "heal") && !self.self_guard(a)
            {
                continue;
            }
            if self.repeat_guard(i, t, a) {
                continue;
            }
            if a.effect == "heal" && !self.hurt(t) {
                continue;
            }
            if a.effect == "crosswind" {
                for b in self
                    .live()
                    .into_iter()
                    .filter(|b| *b > t && *b != i && self.reachable(i, *b))
                {
                    opts.push(
                        OptionItem::new(
                            format!("Watch {} and {}", self.name(t), self.name(b)),
                            "crosswind",
                            t,
                        )
                        .card(b),
                    );
                }
            } else {
                opts.push(OptionItem::new(
                    match self.plain_verb(a) {
                        Some(verb) => format!("{verb} {}", self.name(t)),
                        None => format!("{} · {}", a.effect, self.name(t)),
                    },
                    &a.effect,
                    t,
                ));
            }
        }
        opts
    }
    /// Classic prompts name the effect itself, and their wording is frozen.
    fn plain_verb(&self, a: &Skill) -> Option<&'static str> {
        match a.effect.as_str() {
            _ if self.cfg.rules == 0 => None,
            "investigate" => Some("Investigate"),
            "shield" => Some("Protect"),
            "heal" => Some("Treat"),
            "attack" => Some("Strike"),
            _ => None,
        }
    }
    pub(super) fn offer_skills(&mut self) {
        let list = self.abilities();
        while self.ability < list.len() {
            let a = &list[self.ability];
            self.data.ability += 1;
            let participants = self
                .live()
                .into_iter()
                .filter(|i| self.can_use(*i, a))
                .collect::<Vec<_>>();
            // A saved game can already have a hunt in flight from the old
            // two-ballot schedule. Never offer another attack in that case.
            let hunt = a.effect == "investigate" && self.night.is_none() && self.shared_hunt();
            if participants.is_empty() && !hunt {
                if self.cfg.rules == 1 && self.may_hold(&a.role) {
                    return self.open_empty("chosen");
                }
                continue;
            }
            self.open(if hunt { "villageNight" } else { "chosen" }, "action");
            if hunt {
                self.ask_hunter();
            }
            for i in participants {
                self.ask(
                    i,
                    match self.plain_verb(a) {
                        Some(verb) => format!("{verb} a player?"),
                        None => format!("Choose a target for {}", a.effect),
                    },
                    self.ability_targets(i, a),
                );
            }
            self.veil();
            return;
        }
        self.offer_catalog();
    }
    pub(super) fn select_skills(&mut self, answers: Answers) {
        let a = self.abilities()[self.ability - 1].clone();
        for (i, answer) in answers {
            if answer.action == "prey" {
                self.mark_prey(vec![i], answer.target);
                continue;
            }
            if answer.action == "skip" {
                if self.village.is_some() && a.effect == "shield" {
                    // Only the night just before this one limits the next choice.
                    self.players[i].history.guarded = None
                }
                continue;
            }
            self.fired(i);
            if matches!(a.effect.as_str(), "attack" | "crosswind") {
                self.players[i].used.push(a.effect.clone())
            }
            self.data.active.push(i);
            let mut targets = vec![answer.target];
            if a.effect == "crosswind" {
                targets.push(answer.card)
            }
            if matches!(a.effect.as_str(), "heal" | "shield")
                && a.observe == self.phase()
                && a.resolve == self.phase()
            {
                if a.effect == "heal" {
                    self.heal(answer.target, 1)
                } else {
                    self.data.guards.push(answer.target);
                    if self.cfg.rules == 1 {
                        self.players[i].history.guarded = Some(answer.target)
                    }
                }
            } else {
                let tick = self.tick;
                self.data.scheduled.push(Watch {
                    owner: i,
                    targets,
                    ability: a.clone(),
                    started: tick,
                    result: None,
                });
            }
        }
        self.goto("skill");
    }
    pub(super) fn resolve_skills(&mut self) {
        self.finish_event();
        let phase = self.phase().to_string();
        let pending = std::mem::take(&mut self.data.scheduled);
        for mut task in pending {
            let i = task.owner;
            if self.players[i].dead {
                continue;
            }
            let t = task.targets[0];
            let a = &task.ability;
            if task.result.is_none()
                && phase == a.observe
                && (a.effect != "crosswind" || task.started < self.tick)
            {
                task.result = Some(match a.effect.as_str() {
                    "crosswind" => task.targets.iter().any(|x| self.active.contains(x)),
                    "investigate" => {
                        if self.cfg.catalog == 1 {
                            self.scan(i, t)
                        } else {
                            self.players[t].evil
                        }
                    }
                    _ => true,
                });
            }
            if task.result.is_none() || a.resolve != phase {
                self.data.scheduled.push(task);
                continue;
            }
            match a.effect.as_str() {
                "crosswind" => {
                    let report = if task.result == Some(true) {
                        "At least one acted."
                    } else {
                        "Neither acted."
                    };
                    self.note(
                        i,
                        format!("Crosswind · {} · {report}", self.names(&task.targets)),
                    );
                }
                "investigate" => {
                    self.record(i, t, task.result == Some(true));
                    let evil = task.result == Some(true);
                    let clue = match self.shown_card(t, evil) {
                        Some(card) => format!("{} is the {card}.", self.name(t)),
                        None => format!(
                            "{} appears {}.",
                            self.name(t),
                            if evil { "Evil" } else { "Good" }
                        ),
                    };
                    if self.cfg.rules == 1 {
                        // Someone may inherit it later.
                        self.players[i].history.last_clue = clue.clone()
                    }
                    self.note(i, clue);
                }
                "attack" => self.data.attacks.push(Attack {
                    actor: i,
                    target: t,
                    power: 1,
                    clock: a.clock.clone(),
                    night: false,
                }),
                "heal" if !self.players[t].dead => self.heal(t, 1),
                "shield" => self.data.guards.push(t),
                _ => (),
            }
        }
        if phase == "dawn" {
            self.data.attacks.extend(self.data.night.take());
            if let Some(v) = &mut self.data.village {
                self.data.attacks.extend(v.poison.take())
            }
        }
        self.drain("complete")
    }
}
