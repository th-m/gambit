//! Live table adapter. The guide and existing checkpoints keep their original
//! immediate decisions. A live table stages sealed answers until the room clock fires.
use super::*;
use std::collections::BTreeMap;

#[derive(Debug, Default, Serialize, Deserialize)]
pub(super) struct Board {
    #[serde(default)]
    pub village_clock: (usize, usize),
    pub sources: BTreeMap<usize, usize>,
    pub missions: Vec<Value>,
    pub ballot: Vec<Option<bool>>,
    pub night: Option<Night>,
    pub previous: String,
}

#[derive(Debug, Default, Serialize, Deserialize)]
pub(super) struct Night {
    pub picks: BTreeMap<usize, usize>,
    pub guard: Option<usize>,
    pub lock_at: Option<u64>,
    pub locked: Option<usize>,
}

// Store only the deadline on the server. Seat views expose it to witches alone.
pub fn lock_time(state: &Value) -> Option<u64> {
    let n = &state["shared"]["night"];
    n["locked"]
        .is_null()
        .then(|| n["lock_at"].as_u64())
        .flatten()
}
pub fn lock(state: &mut Value, now: u64) {
    if lock_time(state).is_some_and(|at| now >= at) {
        let night = &mut state["shared"]["night"];
        night["locked"] = night["picks"]
            .as_object()
            .and_then(|p| p.values().next())
            .cloned()
            .unwrap_or_default();
    }
}

pub fn enable_table(state: &mut Value) -> Result<(), String> {
    let mut g = read(state)?;
    let mut board = Board::default();
    if g.village.is_some() && !is_public(state) {
        board.village_clock = (g.round, 1);
    }
    g.shared = Some(board);
    // No separate confirmation step for the Black Cat. The votes are never
    // copied into private notes, public history, or the next wave.
    if g.step == "tryalDawn" {
        for p in &mut g.data.prompts {
            if p.options.first().is_some_and(|o| o.action == COVER) {
                *p = Prompt::default()
            }
        }
    }
    write(state, g)
}

fn write(state: &mut Value, g: Game) -> Result<(), String> {
    *state = serde_json::to_value(g).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn is_public(state: &Value) -> bool {
    match state["step"].as_str().unwrap_or("") {
        "crewPick" | "crewVote" | "questPick" | "crew" | "approve" | "nominate" | "ticket"
        | "government" | "elect" | "floor" | "candidate" | "backing" | "seconding"
        | "plurality" | "install" | "accusation" | "badge" | "lynch" | "day" | "tryalExpose"
        | "tryalMenu" | "tryalCatPick" | "tryalGive" | "tryalEstate" | "tryalSalvage"
        | "duelPlay" | "duelDiscard" | "duelDodge" | "duelReturn" | "duelStore" | "duelRescue"
        | "duelMend" | "duelGuard" | "duelCover" | "duelDraw" | "play" | "sentence"
        | "extraVote" | "successor" | "lastShot" => true,
        "executive" => state["prompts"].as_array().is_some_and(|ps| {
            ps.iter().any(|p| {
                matches!(
                    p["options"][0]["action"].as_str(),
                    Some("execute" | "special")
                )
            })
        }),
        _ => false,
    }
}

pub fn table_action(state: &mut Value, seat: usize, cmd: &Value, now: u64) -> Result<(), String> {
    let mut g = read(state)?;
    let p = g.prompts.get(seat).ok_or("Unknown seat.")?;
    if cmd["type"] == "target" {
        let t = cmd["target"].as_u64().ok_or("Choose a target.")? as usize;
        let live = g.live();
        let witches: Vec<_> = live
            .iter()
            .copied()
            .filter(|&i| g.players[i].evil)
            .collect();
        if !witches.contains(&seat) || !live.contains(&t) || witches.contains(&t) {
            return Err("Unavailable target.".into());
        }
        let night = g
            .shared
            .as_mut()
            .and_then(|b| b.night.as_mut())
            .ok_or("No night vote.")?;
        if night.locked.is_some() || night.lock_at.is_some_and(|at| now >= at) {
            return Err("Target locked.".into());
        }
        if night.picks.insert(seat, t) != Some(t) {
            night.lock_at = None
        }
        if witches.iter().all(|i| night.picks.get(i) == Some(&t)) {
            night.lock_at.get_or_insert(now.saturating_add(7000));
        } else {
            night.lock_at = None
        }
    } else if g.step == "crewPick" {
        let seats = cmd["seats"].as_array().ok_or("Send a complete crew.")?;
        if g.captain != seat || seats.len() != g.quest_size() {
            return Err("Choose a complete crew.".into());
        }
        // Work on a copy. A duplicate or ineligible player aborts the entire list.
        for id in seats {
            let ix = g.prompts[seat]
                .options
                .iter()
                .position(|o| o.action == "crew" && id == o.target)
                .ok_or("Unavailable crew member.")?;
            g.answer(seat, ix);
            g.run()?;
        }
    } else {
        if cmd["type"] != "respond" || !p.pending() {
            return Err("No pending choice.".into());
        }
        let choice = cmd["choice"]
            .as_u64()
            .and_then(|c| usize::try_from(c).ok())
            .filter(|&i| i < p.options.len())
            .ok_or("Choose an available option.")?;
        if g.step == "tryalConfess" && g.has_constable(seat) {
            let t = cmd["guard"]
                .as_u64()
                .map(|i| i as usize)
                .filter(|&t| t != seat && g.live().contains(&t))
                .ok_or("Choose another player to protect.")?;
            g.shared.as_mut().unwrap().night.as_mut().unwrap().guard = Some(t);
        }
        // Public choices resolve as soon as the last required answer arrives.
        g.answer(seat, choice);
        if is_public(state) {
            g.run()?
        }
    }
    write(state, g)
}

pub fn close_table(state: &mut Value) -> Result<(), String> {
    let mut g = read(state)?;
    let phase = g.step.clone();
    let before_night = (phase == "tryalConfess").then(|| g.live());
    let empty = !g.prompts.iter().any(|p| p.answer.is_some());
    match phase.as_str() {
        "tryalDawn" => {
            let votes: Vec<_> = g
                .prompts
                .iter()
                .filter_map(|p| p.picked().map(|o| o.target))
                .collect();
            let t = g.plurality(&votes, g.live())?;
            g.prompts.fill(Default::default());
            g.tryal_step(
                "tryalDawnSettle",
                &vec![(0, OptionItem::new("", "coven", t))],
            );
        }
        "tryalConfess" => {
            let night = g
                .shared
                .as_mut()
                .and_then(|s| s.night.take())
                .ok_or("No night vote.")?;
            let alive = g.live();
            let eligible = alive
                .iter()
                .copied()
                .filter(|&i| !g.players[i].evil)
                .collect();
            let victim = match night.locked {
                Some(t) => t,
                None => g.plurality(&night.picks.into_values().collect::<Vec<_>>(), eligible)?,
            };
            g.attempts = alive
                .iter()
                .copied()
                .filter(|&i| g.players[i].evil)
                .collect();
            g.threat = Some(victim);
            if let Some(t) = night.guard {
                g.guards.push(t);
                g.public(format!("The Constable protects {}.", g.name(t)))
            }
            g.complete_missing();
        }
        "crewPick" | "questPick" | "crewVote" | "ticket" | "government" | "crew" | "nominate"
        | "approve" | "elect"
            if empty =>
        {
            g.prompts.fill(Default::default());
            g.crew.clear();
            g.public("Proposal skipped without penalty.");
            if let Some(c) = &mut g.cabinet {
                c.turnover = true;
                g.nominate()
            } else {
                g.rotate(true);
                g.begin_round()
            }
        }
        "duelPlay" | "duelDiscard" => {
            // A hand can contain multiple identical cards. Sample copies, not labels.
            g.prompts.fill(Default::default());
            let d = g.duel.as_ref().unwrap();
            let i = d.seat;
            let excess = g.players[i].hand.len().saturating_sub(d.health[i]);
            for _ in 0..excess {
                let n = g.players[i].hand.len();
                let k = g.random.pick(n);
                let id = g.players[i].hand.remove(k);
                g.spend(id)
            }
            g.goto("duelTrim")
        }
        "finalGuess" if empty => g.finish("good", "The final guess expired"),
        "crewVote" | "government" | "approve" | "elect" | "badge" | "lynch" | "install"
        | "accusation" | "plurality" | "day" | "extraVote" | "sentence" => {
            // Missing ballots are absent, including from the denominator.
            for p in &mut g.data.prompts {
                if p.pending() {
                    *p = Prompt::default()
                }
            }
        }
        _ => g.complete_missing(),
    }
    g.run()?;
    // At dawn, keep the outcome above the next turn even when the interrupted
    // draw resumes and logs deck maintenance. Never announce a protected target.
    if let Some(alive) = before_night {
        let lost: Vec<_> = alive
            .into_iter()
            .filter(|&i| g.players[i].dead)
            .map(|i| g.name(i).to_string())
            .collect();
        g.shared.as_mut().unwrap().previous = match lost.as_slice() {
            [] => "Nobody was eliminated overnight.".into(),
            [name] => format!("{name} was eliminated overnight."),
            _ => format!("Eliminated overnight · {}", lost.join(", ")),
        };
    }
    write(state, g)
}

impl Game {
    fn plurality(&mut self, votes: &[usize], eligible: Vec<usize>) -> Result<usize, String> {
        let count = |i: &usize| votes.iter().filter(|t| *t == i).count();
        let most = eligible
            .iter()
            .map(count)
            .max()
            .ok_or("No eligible target.")?;
        let tied: Vec<_> = eligible.into_iter().filter(|i| count(i) == most).collect();
        Ok(tied[if tied.len() == 1 {
            0
        } else {
            self.random.pick(tied.len())
        }])
    }
    fn complete_missing(&mut self) {
        let random = matches!(self.step.as_str(), "tryalExpose" | "tryalCatPick");
        let default = self.cfg.timeout.get(self.phase()).copied();
        for p in &mut self.data.prompts {
            if p.pending() {
                let preferred = p.options.iter().position(|o| {
                    matches!(
                        o.action.as_str(),
                        "drawTwo" | "end" | "skip" | "deck" | "cover"
                    )
                });
                let index = if random {
                    self.data.random.pick(p.options.len())
                } else {
                    preferred
                        .or(default.filter(|&k| k < p.options.len()))
                        .unwrap_or(0)
                };
                p.answer = Some(index)
            }
        }
    }
    pub(super) fn has_constable(&self, seat: usize) -> bool {
        self.tryal.as_ref().is_some_and(|c| {
            !self.players[seat].dead
                && c.trials[seat]
                    .iter()
                    .any(|t| !t.up && t.kind == "constable")
        })
    }
    pub(super) fn table_projection(&self, i: usize, out: &mut Value, b: &Board) {
        let p = &self.players[i];
        let prompt = &self.prompts[i];
        let design = |id: usize| {
            let c = self.card(id);
            json!({"name":c.name,"effect":c.effect,"power":c.power})
        };
        out["step"] = json!(self.step);
        out["previous"] = json!(if b.previous.is_empty() {
            self.log
                .iter()
                .rev()
                .find(|s| !s.ends_with(" takes a turn."))
                .cloned()
                .unwrap_or_default()
        } else {
            b.previous.clone()
        });
        out["missions"] = json!(b.missions);
        if self.quest.as_ref().is_some_and(|q| q.leader.is_some()) {
            out["approvedVotes"] = json!(b.ballot);
        }
        if self.cfg.rules == 1 {
            let mut goals = Vec::<String>::new();
            let cfg = &self.cfg;
            let mut rule = |key: &str, text: String| {
                if cfg.goal(key).is_some() {
                    goals.push(text)
                }
            };
            match cfg.mode.as_str() {
                "hearing" => {
                    rule("cleared", "Town · Reveal every Witch card.".into());
                    rule(
                        "goodGone",
                        "Witches · Eliminate everyone outside the coven.".into(),
                    );
                }
                "marshal" => {
                    rule("outlawsGone","Marshal and deputies · Defeat all Outlaws and Renegades with the Marshal alive.".into());
                    rule(
                        "marshalDown",
                        "Outlaws · Eliminate the Marshal unless the Renegade wins.".into(),
                    );
                    if self.players.iter().any(|q| q.identity == "renegade") {
                        goals.push("Renegade · Stand alone with the Marshal last to fall.".into())
                    }
                }
                "hunt" => {
                    rule("packGone", "Village · Eliminate the entire pack.".into());
                    rule(
                        "parity",
                        "Pack · Equal or outnumber the other survivors.".into(),
                    );
                    rule("goodGone", "Pack · Eliminate everyone else.".into());
                    if cfg.uses("cupid") {
                        goals.push("Opposing Lovers · Be the last two alive.".into())
                    }
                }
                "mission" => {
                    let n = cfg.goal("points").unwrap_or(3);
                    let guess = cfg.uses("seer") && cfg.uses("assassin");
                    goals.push(format!(
                        "Good · Complete {n} missions{}.",
                        if guess { " and protect the Seer" } else { "" }
                    ));
                    goals.push(format!(
                        "Evil · Fail {n} missions or reject five crews in a row{}.",
                        if guess {
                            " or identify the Seer at the finale"
                        } else {
                            ""
                        }
                    ));
                }
                "election" => {
                    if let Some(n) = cfg.goal("open") {
                        goals.push(format!(
                            "Open · Enact {n} Open orders or execute the Usurper."
                        ))
                    }
                    if let Some(n) = cfg.goal("quiet") {
                        goals.push(format!(
                            "Quiet · Enact {n} Quiet orders{}.",
                            cfg.goal("usurper")
                                .map(|limit| format!(
                                    " or elect the Usurper as deputy after {limit} Quiet orders"
                                ))
                                .unwrap_or_default()
                        ))
                    }
                }
                _ => {}
            }
            if !goals.is_empty() {
                out["winRules"] = json!(goals)
            }
        }
        out["goals"] = json!(self.cfg.victory);
        out["clues"] = json!(p.clues);
        out["impressions"] = json!(p.impressions);
        if b.village_clock.0 == self.round && b.village_clock.1 > 1 {
            out["nightStep"] = json!(b.village_clock.1);
        }
        out["handCards"] = json!(p.hand.iter().copied().map(design).collect::<Vec<_>>());
        // Expose hand positions and labeled legal choices, never deck IDs or encoded
        // target offsets. Actions on duplicate copies share the same legal options.
        if prompt.pending() && self.winner.is_none() {
            let opts: Vec<_> = prompt
                .options
                .iter()
                .map(|o| {
                    let mut v = json!({"action":o.action,"label":o.label});
                    if let Some((target, slot)) = self.trial_position(i, o) {
                        v["target"] = json!(target);
                        v["slot"] = json!(slot);
                    }
                    let is_card = match self.step.as_str() {
                        "tryalMenu" => {
                            !matches!(o.action.as_str(), "drawTwo" | "end" | "recover" | "foresee")
                        }
                        "duelPlay" | "duelDodge" | "duelDiscard" | "duelMend" | "duelReturn"
                        | "duelRescue" => !matches!(o.action.as_str(), "skip" | "end" | "mend"),
                        _ => false,
                    };
                    if is_card {
                        let id = if matches!(o.action.as_str(), "panic" | "strip") {
                            o.card / 1000
                        } else {
                            o.card
                        };
                        if let Some(k) = p.hand.iter().position(|&n| n == id) {
                            v["hand"] = json!(k)
                        }
                    }
                    if matches!(
                        self.step.as_str(),
                        "crewPick"
                            | "crew"
                            | "ticket"
                            | "nominate"
                            | "lantern"
                            | "finalGuess"
                            | "tryalDawn"
                    ) || is_card && matches!(self.step.as_str(), "tryalMenu" | "duelPlay")
                    {
                        v["target"] = json!(if o.action == "curse" {
                            o.target / 1000
                        } else {
                            o.target
                        })
                    }
                    // Past ten seats there are too many pairs to list, so the
                    // table lets the player pick people one at a time.
                    if self.players.len() > 10
                        && prompt.options.iter().any(|o| self.group(o).is_some())
                    {
                        if let Some(group) = self.group(o) {
                            v["group"] = json!(group)
                        } else if o.action == "single" {
                            v["group"] = json!([o.target])
                        }
                    }
                    v
                })
                .collect();
            out["choices"] = json!(opts)
        }
        if let Some(n) = &b.night {
            if self.has_constable(i) {
                out["protect"] = json!(
                    self.live()
                        .into_iter()
                        .filter(|&t| t != i)
                        .collect::<Vec<_>>()
                )
            }
            if p.evil && !p.dead {
                out["coven"] = json!({"targets":self.live().into_iter().filter(|&t|!self.players[t].evil).collect::<Vec<_>>(),"picks":n.picks,"lockAt":n.lock_at,"locked":n.locked})
            }
        }
        for (j, q) in self.players.iter().enumerate() {
            let row = &mut out["players"][j];
            if self.cfg.separate_identity() {
                if let Some(role) = catalog::get(&q.role) {
                    row["ability"] = self.cfg.describe(role)["ability"].clone()
                }
                let mut effects = vec![];
                let mut add = |id: usize, kind: &str| {
                    let mut v = design(id);
                    if kind == "accusation" && v["effect"] == "alibi" {
                        v["effect"] = json!("accuse");
                        v["power"] = json!(7);
                    }
                    v["kind"] = json!(kind);
                    v["from"] = json!(b.sources.get(&id));
                    effects.push(v)
                };
                for &id in &q.gear {
                    add(id, "gear")
                }
                if let Some(c) = &self.tryal {
                    for &id in &c.red[j] {
                        add(id, "accusation")
                    }
                    for &id in &c.stocks[j] {
                        add(id, "stocks")
                    }
                    row["faces"] = json!(
                        c.trials[j]
                            .iter()
                            .map(|t| t.up.then(|| json!({"name":t.label(),"by":t.by})))
                            .collect::<Vec<_>>()
                    );
                }
                row["effects"] = json!(effects)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn start_table(mode: &str) -> Value {
        let presets: Value =
            serde_json::from_str(include_str!("../../../preview/variant-defaults.json")).unwrap();
        let mut state = start(
            &presets[mode],
            (0..8).map(|i| format!("Player {i}")).collect(),
            311,
        )
        .unwrap();
        enable_table(&mut state).unwrap();
        state
    }
    fn night(witches: usize) -> Value {
        let mut s = start_table("hearing");
        close_table(&mut s).unwrap();
        let mut g = read(&s).unwrap();
        for i in 0..8 {
            g.players[i].evil = i < witches;
            g.tryal.as_mut().unwrap().trials[i]
                .iter_mut()
                .enumerate()
                .for_each(|(k, t)| {
                    t.kind = if k == 0 && i < witches {
                        "witch"
                    } else if k == 0 && i == 7 {
                        "constable"
                    } else {
                        "safe"
                    }
                    .into()
                });
        }
        let top = g
            .deck
            .iter()
            .position(|&id| g.card(id).effect == "night")
            .unwrap();
        let id = g.deck.remove(top);
        g.deck.push(id);
        let seat = g.tryal.as_ref().unwrap().seat;
        g.answer(seat, 0);
        g.run().unwrap();
        write(&mut s, g).unwrap();
        s
    }
    fn pick(s: &mut Value, i: usize, t: usize, now: u64) {
        table_action(s, i, &json!({"type":"target","target":t}), now).unwrap()
    }
    #[test]
    fn shared_night_is_private_and_lock_requires_continuous_agreement() {
        for n in [1, 2, 3] {
            let mut s = night(n);
            for i in 0..n {
                pick(&mut s, i, 5, 100);
            }
            assert_eq!(lock_time(&s), Some(7100));
            pick(&mut s, 0, 4, 7099);
            pick(&mut s, 0, 5, 7100);
            assert_eq!(lock_time(&s), Some(14100));
            assert_eq!(view(&s, n - 1)["coven"]["picks"]["0"], 5);
            assert!(view(&s, 5).get("coven").is_none());
            assert!(table_action(&mut s, 6, &json!({"type":"target","target":5}), 7101).is_err());
            assert!(view(&s, 7)["protect"].is_array());
            for i in 0..8 {
                let vv = view(&s, i);
                assert_eq!(vv["step"], "tryalConfess");
                assert!(
                    vv["choices"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .filter(|c| c["action"] == "expose")
                        .all(|c| {
                            let k = c["slot"].as_u64().unwrap() as usize;
                            c["target"] == i
                                && vv["trials"][k]["name"] == "Not a Witch"
                                && vv["trials"][k]["revealed"] == false
                        })
                );
                table_action(
                    &mut s,
                    i,
                    &json!({"type":"respond","choice":0,"guard":4}),
                    8200,
                )
                .unwrap();
            }
            lock(&mut s, 14099);
            assert!(view(&s, 0)["coven"]["locked"].is_null());
            lock(&mut s, 14100);
            assert_eq!(view(&s, 0)["coven"]["locked"], 5);
            assert!(table_action(&mut s, 0, &json!({"type":"target","target":4}), 14100).is_err());
            assert_eq!(s["step"], "tryalConfess");
            close_table(&mut s).unwrap();
            assert_ne!(s["step"], "tryalConfess");
            assert_eq!(s["players"][5]["dead"], true);
            for i in 0..8 {
                assert_eq!(
                    view(&s, i)["previous"],
                    "Player 5 was eliminated overnight."
                );
            }
            assert!(s["shared"]["night"].is_null());
        }
    }
    #[test]
    fn dawn_does_not_name_a_protected_target() {
        let mut s = night(2);
        pick(&mut s, 0, 5, 100);
        table_action(
            &mut s,
            7,
            &json!({"type":"respond","choice":0,"guard":5}),
            110,
        )
        .unwrap();
        close_table(&mut s).unwrap();
        assert_eq!(s["players"][5]["dead"], false);
        assert_eq!(view(&s, 0)["previous"], "Nobody was eliminated overnight.");
    }

    #[test]
    fn conspiracy_keeps_the_visible_order_without_disclosing_hidden_faces() {
        let mut s = night(2);
        let mut g = read(&s).unwrap();
        let trials = &mut g.tryal.as_mut().unwrap().trials[1];
        trials.swap(0, 1);
        trials[0].up = true;
        g.tryal_step("tryalSwapOpen", &vec![]);
        write(&mut s, g).unwrap();
        let v = view(&s, 0);
        assert_eq!(v["choices"][0]["target"], 1);
        assert_eq!(v["choices"][0]["slot"], 1);
        assert_eq!(v["choices"][0]["label"], "Trial card 2 of Player 1");
        assert!(v["players"][1]["faces"][1].is_null());
        table_action(&mut s, 0, &json!({"type":"respond","choice":0}), 100).unwrap();
        assert!(view(&s, 0).get("choices").is_none());
    }

    #[test]
    fn plurality_weights_only_submitted_picks_and_breaks_ties_with_saved_rng() {
        let mut g = read(&night(3)).unwrap();
        for _ in 0..64 {
            assert_eq!(g.plurality(&[4, 5, 5], vec![4, 5, 6]).unwrap(), 5);
            assert_eq!(g.plurality(&[4], vec![4, 5, 6]).unwrap(), 4);
            assert!([4, 5].contains(&g.plurality(&[4, 5], vec![4, 5, 6]).unwrap()));
            assert!([5, 6].contains(&g.plurality(&[], vec![5, 6]).unwrap()));
        }
    }
    #[test]
    fn cat_does_not_leave_a_ballot_or_player_source() {
        let mut s = start_table("hearing");
        let witches: Vec<_> = (0..8)
            .filter(|&i| view(&s, i)["identity"] == "Witch")
            .collect();
        for &i in &witches {
            let options = view(&s, i)["choices"].clone();
            let choice = options
                .as_array()
                .unwrap()
                .iter()
                .position(|o| o["target"] == 3)
                .unwrap();
            table_action(&mut s, i, &json!({"type":"respond","choice":choice}), 500).unwrap();
            assert_eq!(s["step"], "tryalDawn");
            for j in 0..8 {
                assert!(view(&s, j).get("coven").is_none());
            }
        }
        close_table(&mut s).unwrap();
        let v = view(&s, 0);
        assert_eq!(v["table"]["turn"], 3);
        assert_eq!(v["players"][3]["effects"][0]["effect"], "cat");
        assert_eq!(v["players"][3]["effects"][0]["from"], Value::Null);
        assert!(
            s["prompts"]
                .as_array()
                .unwrap()
                .iter()
                .all(|p| p["answer"].is_null())
        );
    }
    #[test]
    fn skip_and_partial_ballots_have_no_phantom_votes() {
        for mode in ["election", "mission"] {
            let mut s = start_table(mode);
            let first = view(&s, 0)["table"]["captain"].clone();
            close_table(&mut s).unwrap();
            let captain = view(&s, 0)["table"]["captain"].as_u64().unwrap() as usize;
            assert_ne!(first, captain);
            assert_eq!(s["proposals"], 0);
            for attempt in 0..2 {
                let c = view(&s, 0)["table"]["captain"].as_u64().unwrap() as usize;
                table_action(
                    &mut s,
                    c,
                    &json!({"type":"respond","choice":0,"seats":[0,1,2]}),
                    1,
                )
                .unwrap();
                if attempt == 0 {
                    close_table(&mut s).unwrap();
                    assert_eq!(s["proposals"], 0);
                    continue;
                }
                for i in 0..6 {
                    table_action(
                        &mut s,
                        i,
                        &json!({"type":"respond","choice":usize::from(i<4)}),
                        2,
                    )
                    .unwrap()
                }
                close_table(&mut s).unwrap();
                if mode == "mission" {
                    assert_eq!(s["step"], "ballot");
                    close_table(&mut s).unwrap();
                    let result = &view(&s, 0)["missions"][0];
                    assert_eq!(result["leader"], c);
                    assert_eq!(
                        result["votes"],
                        json!([true, true, true, true, false, false, null, null])
                    );
                    assert_eq!(result["executed"], 3);
                    assert_eq!(result["sabotaged"], 0);
                    assert_eq!(result["crew"], json!([0, 1, 2]));
                } else {
                    assert_eq!(s["step"], "discardOrder");
                }
            }
        }
    }
}
