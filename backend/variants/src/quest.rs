//! Avalon procedures. The captain proposes a complete crew, everyone votes on
//! that crew in public, and three passed missions leave Evil one final guess.
use super::*;

#[derive(Default, Debug, Serialize, Deserialize)]
pub(super) struct Quest {
    pub token: usize,
    pub holders: Vec<usize>,
    pub examined: usize,
    pub results: Vec<bool>,
    /// Which mission each result belongs to, and the one now under way.
    #[serde(default)]
    pub order: Vec<usize>,
    #[serde(default)]
    pub aim: Option<usize>,
    /// Who led the approved crew. They hold the title until it returns.
    #[serde(default)]
    pub leader: Option<usize>,
}
impl Quest {
    pub fn new(token: usize) -> Self {
        Self {
            token,
            holders: vec![token],
            examined: 1,
            results: vec![],
            order: vec![],
            aim: None,
            leader: None,
        }
    }
}
const CREWS: [[usize; 5]; 6] = [
    [2, 3, 2, 3, 3],
    [2, 3, 4, 3, 4],
    [2, 3, 3, 4, 4],
    [3, 4, 4, 5, 5],
    [3, 4, 4, 5, 5],
    [3, 4, 4, 5, 5],
];
pub(super) const REJECTIONS: usize = 5;

impl Game {
    fn able(&self, i: usize) -> bool {
        !self.players[i].dead && self.players[i].injuries.is_empty()
    }
    pub(super) fn quest_size(&self) -> usize {
        let able = (0..self.players.len()).filter(|&i| self.able(i)).count();
        CREWS[self.players.len() - 5][self.quest_number()].min(able)
    }
    /// The mission being crewed, counted from zero.
    pub(super) fn quest_number(&self) -> usize {
        let aim = self.quest.as_ref().and_then(|q| q.aim);
        aim.unwrap_or(self.missions.min(4))
    }
    /// Missions the captain may choose. The fifth waits for two passes, unless
    /// it is the only one left.
    fn quests_open(&self) -> Vec<usize> {
        let q = self.quest.as_ref().unwrap();
        let mut open: Vec<_> = (0..5).filter(|k| !q.order.contains(k)).collect();
        if open.len() > 1 && self.points[0] < 2 {
            open.retain(|&k| k != 4)
        }
        open
    }
    /// Record the mission just played and return its printed number.
    pub(super) fn quest_played(&mut self) -> usize {
        let k = self.quest_number();
        let q = self.data.quest.as_mut().unwrap();
        q.order.push(k);
        q.aim = None;
        q.leader = None;
        k + 1
    }
    pub(super) fn propose_crew(&mut self) {
        self.data.crew.clear();
        if self.quest_size() < 2 {
            self.data.forced_end = true;
            self.goto("lock");
            return;
        }
        if !self.able(self.captain) {
            self.rotate(true)
        }
        let open = self.quests_open();
        if self.cfg.option("anyOrder") && !open.is_empty() {
            self.data.quest.as_mut().unwrap().aim = None;
            self.open("questPick", "team");
            let options = open
                .iter()
                .map(|&k| {
                    self.data.quest.as_mut().unwrap().aim = Some(k);
                    let twice = if k == 3 && self.players.len() > 6 {
                        ", needs two Fails"
                    } else {
                        ""
                    };
                    let label = format!("Mission {} · crew of {}{twice}", k + 1, self.quest_size());
                    OptionItem::new(label, "aim", k)
                })
                .collect();
            self.data.quest.as_mut().unwrap().aim = None;
            return self.ask(self.captain, "Choose a mission to attempt", options);
        }
        self.pick_crew()
    }
    fn quest_label(&self) -> String {
        if self.cfg.option("anyOrder") {
            format!("mission {}", self.quest_number() + 1)
        } else {
            "the mission".into()
        }
    }
    fn pick_crew(&mut self) {
        let size = self.quest_size();
        if self.crew.len() < size {
            let n = self.players.len();
            let c = self.captain;
            let open: Vec<_> = (0..n)
                .map(|d| (c + d) % n)
                .filter(|&i| self.able(i) && !self.crew.contains(&i))
                .collect();
            self.open("crewPick", "team");
            self.ask(
                c,
                format!(
                    "Propose the crew · {} of {size} seats filled",
                    self.crew.len()
                ),
                self.targets(&open, "crew"),
            );
            return;
        }
        self.public(format!(
            "{} proposes {} for {}.",
            self.name(self.captain),
            self.names(&self.crew),
            self.quest_label()
        ));
        self.crew_ballot();
    }
    fn crew_ballot(&mut self) {
        self.ballot(
            format!("Send {} on {}?", self.names(&self.crew), self.quest_label()),
            "crewVote",
            "Reject",
            "Approve",
        )
    }
    fn crew_votes(&mut self, a: &Answers) {
        self.publish_ballot(a, "Approved", "Rejected");
        if !self.ledger.vetoed && self.cast("censor").is_some() {
            self.data.ledger.vetoed = true;
            self.public("The Censor calls for a replacement ballot.");
            return self.crew_ballot();
        }
        self.rejection_info(a);
        let veto = std::mem::take(&mut self.data.ledger.veto);
        let yes = a.iter().filter(|(_, o)| o.action == "yes").count();
        let approved = 2 * yes > a.len() && !veto;
        self.data.quest.as_mut().unwrap().leader = approved.then_some(self.captain);
        if approved {
            let n = self.players.len();
            if let Some(board) = &mut self.shared {
                let mut votes = vec![None; n];
                for (i, o) in a {
                    votes[*i] = Some(o.action == "yes")
                }
                board.ballot = votes;
            }
        }
        self.rotate(true);
        if approved {
            self.data.proposals = 0;
            self.public(format!("Mission crew · {}.", self.names(&self.crew)));
            if self.phase() == "mission" {
                if self.ledger.offered != self.tick {
                    self.offer_catalog()
                } else {
                    self.mission()
                }
            } else {
                self.goto("lock")
            }
            return;
        }
        self.data.crew.clear();
        self.data.proposals += 1;
        self.public(format!(
            "Crew rejected · {} of {REJECTIONS} in a row.",
            self.proposals
        ));
        if self.proposals >= REJECTIONS {
            self.finish("evil", "Five crews in a row were rejected");
        } else {
            self.propose_crew()
        }
    }
    pub(super) fn quest_step(&mut self, step: &str, a: &Answers) -> bool {
        match step {
            "questPick" => {
                self.data.quest.as_mut().unwrap().aim = Some(safe_one(a));
                self.pick_crew()
            }
            "crewPick" => {
                self.data.crew.push(safe_one(a));
                self.pick_crew()
            }
            "crewVote" => self.crew_votes(a),
            "finalGuess" => {
                let (i, t) = (a[0].0, a[0].1.target);
                self.fired(i);
                self.public(format!("Evil names {} as the Seer.", self.name(t)));
                if self.players[t].role == "seer" {
                    self.finish("evil", "Evil identified the Seer at the end")
                } else {
                    self.finish("good", "The missions passed and the Seer stayed hidden")
                }
            }
            "lantern" => {
                let (i, t) = (a[0].0, a[0].1.target);
                let evil = self.players[t].evil;
                self.learn(i, t);
                self.note(
                    i,
                    format!(
                        "{} is {}.",
                        self.name(t),
                        if evil { "Evil" } else { "Good" }
                    ),
                );
                self.public(format!(
                    "{} examined {} and passed on the lantern.",
                    self.name(i),
                    self.name(t)
                ));
                let q = self.data.quest.as_mut().unwrap();
                q.token = t;
                q.holders.push(t);
                self.goto("advance")
            }
            _ => return false,
        }
        true
    }
    /// The guesser speaks for Evil. Anyone they do not know to be Evil is a
    /// legal answer, so a hidden ally never leaks through the option list.
    pub(super) fn quest_check(&mut self) -> bool {
        let Some(goal) = self.cfg.goal("points") else {
            return false;
        };
        let passed = self.missions > self.quest.as_ref().unwrap().results.len();
        if passed {
            let [good, evil] = self.points;
            let before = self
                .quest
                .as_ref()
                .unwrap()
                .results
                .iter()
                .filter(|x| **x)
                .count();
            let q = self.data.quest.as_mut().unwrap();
            q.results.push(good > before);
            debug_assert_eq!(good + evil, q.results.len());
        }
        if self.points[1] >= goal {
            self.finish("evil", "Enough missions failed");
            return true;
        }
        if self.points[0] >= goal {
            let evil: Vec<_> = self
                .live()
                .into_iter()
                .filter(|&i| self.players[i].evil)
                .collect();
            let guesser = self.role("assassin").or(evil.first().copied());
            let Some(i) = guesser.filter(|_| self.cfg.uses("seer")) else {
                self.finish("good", "Enough missions passed");
                return true;
            };
            self.public("Enough missions passed. Evil has one guess at the Seer.");
            let known: Vec<_> = self.players[i]
                .clues
                .iter()
                .filter(|(_, e)| *e)
                .map(|(t, _)| *t)
                .collect();
            let open: Vec<_> = (0..self.players.len())
                .filter(|t| *t != i && !known.contains(t))
                .collect();
            self.open("finalGuess", "action");
            self.ask(i, "Who is the Seer?", self.targets(&open, "guess"));
            return true;
        }
        self.offer_lantern()
    }
    fn offer_lantern(&mut self) -> bool {
        let q = self.quest.as_ref().unwrap();
        if !self.cfg.option("lady")
            || self.phase() != "mission"
            || self.missions < 2
            || q.examined >= self.missions
        {
            return false;
        }
        let i = q.token;
        let open: Vec<_> = self
            .live()
            .into_iter()
            .filter(|t| !q.holders.contains(t))
            .collect();
        self.data.quest.as_mut().unwrap().examined = self.missions;
        if self.players[i].dead || open.is_empty() {
            return false;
        }
        self.open("lantern", "action");
        self.ask(
            i,
            "Examine one player’s allegiance",
            self.targets(&open, "examine"),
        );
        true
    }
    pub(super) fn quest_view(&self, v: &mut Value) {
        let q = self.quest.as_ref().unwrap();
        v["table"] = json!({"captain":q.leader.unwrap_or(self.captain),"crew":self.crew,
            "crewSize":(self.step != "questPick").then(|| self.quest_size()),
            "rejections":self.proposals,"results":q.results});
        if self.cfg.option("anyOrder") {
            let mut board = [None; 5];
            for (&k, &passed) in q.order.iter().zip(&q.results) {
                board[k] = Some(passed)
            }
            v["table"]["board"] = json!(board);
            v["table"]["mission"] = json!(q.aim.map(|k| k + 1));
        }
        if self.cfg.option("lady") {
            v["table"]["lantern"] = json!(q.token);
        }
    }
}
