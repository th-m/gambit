//! `rules: 1`. Shared parts for the reference formats: hidden identities,
//! exclusive winners, death reactions and public table state. Each format's
//! procedures live in its own module and are composed from the same phases.
use super::*;
use config::ensure;

/// The published characters come first. The last few are Gambit's own, and join
/// the shuffle only when a table has more seats than published characters.
const PUBLISHED_FRONTIER: usize = 16;
const PUBLISHED_TOWN: usize = 15;
pub(super) const FRONTIER: &[&str] = &[
    "soldier",
    "martyr",
    "gambler",
    "turncoat",
    "pickpocket",
    "thief",
    "strategist",
    "fortune-teller",
    "recluse",
    "scavenger",
    "sniper",
    "survivor",
    "executioner",
    "improviser",
    "inheritor",
    "gunslinger",
    "quartermaster",
    "medic",
    "undertaker",
    "vigilante",
];
pub(super) const TOWN: &[&str] = &[
    "deflector",
    "inkreader",
    "barrister",
    "twin-scribe",
    "stonewall",
    "estate-keeper",
    "echo",
    "unbound",
    "gallery-clerk",
    "recycler",
    "salvager",
    "magistrate",
    "augur",
    "examiner",
    "sanctuary",
    "quartermaster",
    "locksmith",
    "advocate",
    "pickpocket",
    "improviser",
];
/// Characters whose classic power is an identity here. The table deals those
/// identities separately, so these seats hold no extra power.
const PLAIN: &[&str] = &[
    "marshal",
    "deputy",
    "outlaw",
    "renegade",
    "nightbinder",
    "wolf",
    "usurper",
];

/// Reference Werewolf roles without a counterpart among Gambit's characters.
const NIGHTFOLK: &[&str] = &["hedge-witch", "changeling", "cupid"];

/// A reaction owed by one seat, served before the table moves on.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
pub(super) struct Errand {
    pub kind: String,
    pub seat: usize,
    pub cards: Vec<usize>,
    pub left: usize,
    /// Another seat, and its share, taking turns with this one.
    #[serde(default)]
    pub partner: Option<(usize, usize)>,
}

pub(super) fn good_count(mode: &str, edition: &str, n: usize) -> usize {
    n - seats::evil_count(mode, edition, n)
}

pub(super) fn identities(n: usize) -> Vec<&'static str> {
    let seats::Frontier {
        deputies,
        outlaws,
        renegades,
        ..
    } = seats::frontier(n);
    let mut all = vec!["marshal"];
    all.extend(std::iter::repeat_n("deputy", deputies));
    all.extend(std::iter::repeat_n("outlaw", outlaws));
    all.extend(std::iter::repeat_n("renegade", renegades));
    all
}

impl Config {
    pub fn parity(&self, mode: &str) -> bool {
        self.rules == 1 && self.mode == mode
    }
    /// Characters are public here. Allegiance comes from a separate deal.
    pub fn separate_identity(&self) -> bool {
        self.parity("hearing") || self.parity("marshal")
    }
    pub fn option(&self, id: &str) -> bool {
        self.options.iter().any(|o| o == id)
    }
    pub fn goal(&self, kind: &str) -> Option<usize> {
        self.victory
            .iter()
            .find(|w| w.kind == kind)
            .map(|w| w.threshold)
    }
    /// Some supporting roles exist only where their reference rules do.
    pub fn offers(&self, id: &str) -> bool {
        self.parity("hunt") || !NIGHTFOLK.contains(&id)
    }
    /// Whether the table runs this character's reference power itself.
    pub fn mapped(&self, id: &str) -> bool {
        match self.mode.as_str() {
            _ if self.rules != 1 => false,
            "marshal" => FRONTIER.contains(&id) || PLAIN.contains(&id),
            "hearing" => TOWN.contains(&id) || PLAIN.contains(&id),
            "hunt" => matches!(id, "hunter" | "wolf" | "minion") || NIGHTFOLK.contains(&id),
            "mission" => id == "assassin",
            "election" => id == "usurper",
            _ => false,
        }
    }
    /// What the table itself runs for this character, and when.
    pub fn reference_text(&self, id: &str) -> Option<(&'static str, &'static str)> {
        if !self.mapped(id) {
            return None;
        }
        let turn = |s| ("turn", s);
        Some(match (self.mode.as_str(), id) {
            ("marshal", "soldier") => {
                turn("Always counts as having a Water barrel. A Heart on the check avoids a shot.")
            }
            ("marshal", "martyr") => turn("Draw one card for each health you lose."),
            ("marshal", "gambler") => {
                turn("Show the second card you draw. If it is red, draw one more.")
            }
            ("marshal", "turncoat") => {
                turn("Play Warning shot as Sidestep, and Sidestep as Warning shot.")
            }
            ("marshal", "pickpocket") => turn(
                "Three health, or four as the Marshal. Take one card from the hand of whoever wounds you, for each health lost.",
            ),
            ("marshal", "thief") => {
                turn("You may take your first card from another player’s hand instead of the deck.")
            }
            ("marshal", "strategist") => turn(
                "Look at three cards at the start of your turn. Keep two and put one back on top.",
            ),
            ("marshal", "fortune-teller") => {
                turn("Reveal two cards for every chance check and use the better one.")
            }
            ("marshal", "recluse") => turn(
                "Three health, or four as the Marshal. Everyone sees you one step farther away.",
            ),
            ("marshal", "scavenger") => {
                turn("You may take your first card from the top of the discards.")
            }
            ("marshal", "sniper") => turn("You see everyone else one step closer."),
            ("marshal", "survivor") => turn(
                "Discard two cards to recover one health, even when a hit would be fatal or a card is about to be taken from you.",
            ),
            ("marshal", "executioner") => turn("Your Warning shots need two dodges to avoid."),
            ("marshal", "improviser") => turn("Draw a card whenever your hand is empty."),
            ("marshal", "inheritor") => {
                turn("Take every card a fallen player held or had in play.")
            }
            ("marshal", "gunslinger") => turn("Play any number of Warning shots in your turn."),
            ("marshal", "quartermaster") => {
                turn("Draw three cards instead of two at the start of your turn.")
            }
            ("marshal", "medic") => turn("Your Field kits restore two health instead of one."),
            ("marshal", "undertaker") => ("death", "Draw two cards whenever another player falls."),
            ("marshal", "vigilante") => turn("Play up to two Warning shots in your turn."),
            ("hearing", "quartermaster") => ("deal", "Start the game with two extra cards."),
            ("hearing", "locksmith") => {
                turn("Slip out of the Stocks. Discard them and take your turn as usual.")
            }
            ("hearing", "advocate") => {
                turn("Your Alibis clear up to six accusations instead of three.")
            }
            ("hearing", "pickpocket") => turn(
                "When you reveal a trial card of a player who survives it, take a card at random from their hand.",
            ),
            ("hearing", "improviser") => {
                turn("If you end your turn with an empty hand, draw two cards.")
            }
            ("hearing", "deflector") => turn(
                "When your accusation reveals a trial card, discard the accusations against you as well.",
            ),
            ("hearing", "inkreader") => {
                turn("When you draw, take one extra card for each of your revealed trial cards.")
            }
            ("hearing", "barrister") => {
                turn("Sworn evidence against you counts as one accusation.")
            }
            ("hearing", "twin-scribe") => {
                turn("If both cards you draw are accusations, show them and draw one more.")
            }
            ("hearing", "stonewall") => {
                turn("It takes eight accusations to reveal one of your trial cards.")
            }
            ("hearing", "estate-keeper") => (
                "death",
                "Take up to three cards from the hand of each player who dies.",
            ),
            ("hearing", "echo") => {
                turn("Use the ability of the nearest living player on your right.")
            }
            ("hearing", "unbound") => turn(
                "Ignore the Black Cat, and survive when a player bound to you dies. They still die with you.",
            ),
            ("hearing", "gallery-clerk") => {
                turn("Draw a card when accusations reveal another player’s trial card.")
            }
            ("hearing", "recycler") => turn("Twice per game, take two cards from the discards."),
            ("hearing", "salvager") => turn("Lose only half your hand to a Bonfire."),
            ("hearing", "magistrate") => turn(
                "Your accusations reveal a trial card one point sooner, or two against Good standing.",
            ),
            ("hearing", "augur") => {
                turn("Once per game, look through the deck and put it in any order.")
            }
            ("hearing", "examiner") => turn("Play an Alibi as seven accusations."),
            ("hearing", "sanctuary") => (
                "strike",
                "Once per game, survive the night without revealing a trial card.",
            ),
            ("hunt", "hunter") => ("death", "When you die, you may take one player with you."),
            ("hunt", "wolf") => (
                "hunt",
                if self.roles.iter().filter(|r| *r == "wolf").count() == 1 {
                    if self.edition == "millers" {
                        "Choose one victim each night."
                    } else {
                        "Choose one victim each night after the first."
                    }
                } else if self.edition == "millers" {
                    "Agree on one victim each night with the other wolves."
                } else {
                    "Agree on one victim with the other wolves every night after the first."
                },
            ),
            ("hunt", "minion") => (
                "deal",
                "Know the wolves, who also know you. You hunt only if no wolf was dealt. A check of your side shows Good.",
            ),
            ("hunt", "hedge-witch") => (
                "hunt",
                "Each night, learn who the wolves chose. Once per game heal them, and once per game poison anyone.",
            ),
            ("hunt", "changeling") => (
                "deal",
                "Two Villagers join the deck and two cards are set aside. Look at those two and you may become one. If both are Wolves, you must.",
            ),
            ("hunt", "cupid") => (
                "hunt",
                if self.edition == "millers" {
                    "On the first night, link two players as Lovers. You may choose yourself. If one dies, so does the other. They cannot vote against each other, and from opposite sides they win only as the last two."
                } else {
                    "On the first night, link two players as Lovers. You may choose yourself. If one dies, so does the other. From opposite sides they win only as the last two."
                },
            ),
            ("mission", _) => (
                "final",
                "Once Good has passed enough missions, name the Seer to win for Evil.",
            ),
            ("election", _) => (
                "election",
                "Win if you are elected deputy once enough Quiet orders are in force. You lose if executed. You know your allies only with five or six players.",
            ),
            _ => (
                "passive",
                "No extra power here. Your dealt identity decides your side and your goal.",
            ),
        })
    }
    /// Morgana only ever fools Percival, so the mission game gives her no more.
    pub(super) fn lone_phantom(&self) -> bool {
        !self.uses("oracle") && !self.has_scans() && !self.parity("mission")
    }
    /// Shared catalogue lines that promise more, or less, than these tables do.
    pub(super) fn corrected(&self, id: &str) -> Option<String> {
        if self.rules != 1 || self.separate_identity() {
            return None;
        }
        let mode = self.mode.as_str();
        Some(
            match (mode, id) {
                (_, "marshal" | "deputy" | "outlaw") => "No special power in this format.",
                ("mission", "saboteur") if !self.option("extraFail") => {
                    "Hide from the Seer at the deal."
                }
                ("mission", "phantom") => {
                    "Look like the Seer to the Oracle. Without an Oracle, no extra power."
                }
                ("mission", "oracle") if !self.uses("seer") && !self.roles.is_empty() => {
                    "No Seer was dealt, so you see only a Phantom."
                }
                ("election", "phantom") if !self.uses("oracle") && !self.has_scans() => {
                    "Without an Oracle, send one false trust message. The usual openers still see you."
                }
                ("mission" | "election", "censor") => {
                    "After two adverse results, cancel one published vote and hold it again."
                }
                ("mission" | "election", "chancellor") => {
                    "Once, make the next crew or government vote fail, whatever the count. It still counts as a rejection."
                }
                ("mission", "kingmaker") => {
                    "After two favorable results, choose who leads after the next captain."
                }
                ("mission" | "election", "dissenter") => {
                    "Once per game, on a tied vote or a one-vote rejection, privately learn whether Evil voted Yes."
                }
                ("mission", "unbound" | "recluse") => {
                    "Only fellow participants may target you with a direct power."
                }
                ("mission", "hunter") => "Shield another player during a mission.",
                ("mission" | "election", "wolf") => "Work with your Evil allies.",
                (_, "renegade") if !self.independent(id) => {
                    "Check whether a leader took part in the event."
                }
                ("election" | "hunt", "assassin") => {
                    "One strike while this event is active. Accuracy falls by 20 points per round to 20%."
                }
                ("election", "bellkeeper") => {
                    "Ring the death bell on the first Quiet order that officials enact. Nobody is eliminated."
                }
                ("hunt", "recluse" | "unbound") => {
                    "Only your neighbors can check you. Anyone may still hunt you."
                }
                ("hunt", "second-chair") => {
                    "When the first Good player falls, inherit their last private report. Without one, learn that they were Good."
                }
                ("hunt", "pardoner") => {
                    "Spare one player who would be sentenced. Your role stays secret."
                }
                ("hunt", "eavesdropper") => {
                    "Learn whether another player’s extra power gave them a report. The Seer’s nightly check does not count."
                }
                ("hunt", "stonewall" | "barrister") if self.edition == "millers" => {
                    "No effect in this edition, where the most votes eliminate."
                }
                ("hunt", "guardian") if self.replacement(id).is_none() => {
                    if self.edition == "millers" {
                        "Protect any player each night, yourself included, but not the same one twice in a row."
                    } else {
                        "Protect another player each night, but not the same one twice in a row."
                    }
                }
                _ => return None,
            }
            .into(),
        )
    }
    pub fn reference_objective(&self, id: &str) -> String {
        if self.separate_identity() {
            return if self.mode == "marshal" {
                "Your hidden identity sets your goal, whoever you play as."
            } else {
                "Your hidden trial cards set your side, whoever you play as."
            }
            .into();
        }
        let good = self.allegiance(id) == "good";
        match (self.mode.as_str(), good) {
            ("mission", good) => {
                let n = self.goal("points").unwrap_or(3);
                let n = ["", "one", "two", "three", "four", "five"]
                    .get(n)
                    .map_or(n.to_string(), |s| s.to_string());
                let some = if n == "one" { "mission" } else { "missions" };
                match (good, self.uses("seer") || self.roles.is_empty()) {
                    (true, true) => format!("Pass {n} {some} and keep the Seer hidden."),
                    (true, _) => format!("Pass {n} {some}."),
                    (_, true) => format!(
                        "Fail {n} {some}, have five crews rejected in a row, or name the Seer at the end."
                    ),
                    _ => format!("Fail {n} {some}, or have five crews rejected in a row."),
                }
            }
            ("election", true) => format!(
                "Enact {} Open orders or execute the Usurper.",
                self.goal("open").unwrap_or(5)
            ),
            ("election", false) => {
                let quiet = self.goal("quiet").unwrap_or(6);
                match self.goal("usurper") {
                    Some(n) => format!(
                        "Enact {quiet} Quiet orders, or elect the Usurper as deputy after {n}."
                    ),
                    None => format!("Enact {quiet} Quiet orders."),
                }
            }
            (_, true) => "Eliminate the whole pack.".into(),
            _ if self.goal("parity").is_some() => {
                "Help the pack equal or outnumber everyone else. You win with them even if you die."
                    .into()
            }
            _ => "Eliminate everyone outside the pack.".into(),
        }
    }
    /// BANG! and Salem shuffle every character and deal one to each player.
    /// A host who picks characters keeps exactly that cast.
    pub(super) fn shuffle_cast(&mut self, random: &mut Draw, n: usize) {
        let (cast, published) = if self.mode == "marshal" {
            (FRONTIER, PUBLISHED_FRONTIER)
        } else {
            (TOWN, PUBLISHED_TOWN)
        };
        let pool = if n > published { cast.len() } else { published };
        let mut all: Vec<String> = cast[..pool].iter().map(|s| s.to_string()).collect();
        random.shuffle(&mut all);
        all.truncate(n);
        self.roles = all
    }
    pub fn lineup(&self, n: usize) -> Vec<String> {
        if self.rules != 1 {
            return config::standards(&self.mode, n);
        }
        let list = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        if self.separate_identity() {
            return list(
                &if self.mode == "marshal" {
                    FRONTIER
                } else {
                    TOWN
                }[..n],
            );
        }
        let good = good_count(&self.mode, &self.edition, n);
        let mut cast = vec!["villager"; n];
        cast[good..].fill(if self.mode == "hunt" {
            "wolf"
        } else {
            "minion"
        });
        if self.mode == "hunt" {
            let (_, minions) = seats::pack(&self.edition, n);
            cast[n - minions..].fill("minion");
            // Larger villages need more to go on each night.
            if n > 10 {
                cast[1..4].copy_from_slice(&["hunter", "guardian", "hedge-witch"]);
            }
        }
        match self.mode.as_str() {
            "mission" => {
                cast[0] = "seer";
                cast[good] = "assassin";
            }
            "election" => cast[good] = "usurper",
            _ => cast[0] = "seer",
        }
        list(&cast)
    }
    pub fn check_reference(&self) -> Result<(), String> {
        ensure(
            self.catalog == 1,
            "Reference rules need the adaptive catalogue.",
        )?;
        let (phases, editions, options): (&[&str], &[&str], &[&str]) = match self.mode.as_str() {
            "mission" => (
                &["council", "mission"],
                &[""],
                &["lady", "extraFail", "anyOrder"],
            ),
            "election" => (&["election", "orders"], &[""], &[]),
            "hunt" => (
                &["hunt", "investigate", "dawn", "vote"],
                &["ultimate", "millers"],
                if self.edition == "millers" {
                    &["sheriff"]
                } else {
                    &["sheriff", "recruit", "together"]
                },
            ),
            "hearing" => (&["turn", "strike"], &[""], &[]),
            _ => (&["turn"], &[""], &[]),
        };
        let kinds: Vec<_> = self.phases.iter().map(|p| p.kind.as_str()).collect();
        let core: Vec<_> = kinds
            .iter()
            .copied()
            .filter(|k| phases.contains(k))
            .collect();
        ensure(
            core == phases && (!self.separate_identity() || kinds == phases),
            "Reference rules need this format’s own phases in order.",
        )?;
        ensure(
            editions.contains(&self.edition.as_str()),
            "Choose an available edition.",
        )?;
        for (i, o) in self.options.iter().enumerate() {
            ensure(
                options.contains(&o.as_str()) && !self.options[..i].contains(o),
                "Unknown or repeated module.",
            )?;
        }
        ensure(
            !self.separate_identity() || self.cards.enabled && self.cards.hands,
            "This format needs its card deck and hands.",
        )
    }
    pub fn reference_goal(&self, kind: &str) -> bool {
        match self.mode.as_str() {
            "mission" => kind == "points",
            "election" => {
                matches!(kind, "open" | "quiet") || kind == "usurper" && self.uses("usurper")
            }
            // Miller's wolves have to outlive everyone else.
            "hunt" => {
                matches!(kind, "packGone" | "goodGone")
                    || kind == "parity" && self.edition == "ultimate"
            }
            "hearing" => matches!(kind, "cleared" | "goodGone"),
            _ => matches!(kind, "marshalDown" | "outlawsGone"),
        }
    }
    pub fn check_table_deck(&self) -> Result<(), String> {
        let c = &self.cards;
        ensure(
            (1..=5).contains(&c.hand_size) && !c.deck.is_empty() && c.deck.len() <= 32,
            "Choose 1 to 32 cards and a starting hand of 1 to 5.",
        )?;
        let known = if self.mode == "marshal" {
            duel::EFFECTS
        } else {
            tryal::EFFECTS
        };
        let mut total = 0;
        for d in &c.deck {
            total += d.copies;
            ensure(
                known.contains(&d.effect.as_str())
                    && !d.name.trim().is_empty()
                    && d.name.len() <= 80
                    && (1..=40).contains(&d.copies)
                    && (1..=7).contains(&d.power)
                    && d.phase == "turn"
                    && matches!(d.visibility.as_str(), "private" | "public")
                    && (d.suits.is_empty() || d.suits.len() == d.copies)
                    && d.suits.iter().all(|s| duel::suited(s)),
                "Check card name, effect, copies, strength and suits.",
            )?;
        }
        ensure(total >= 40, "This table needs at least 40 cards.")?;
        if self.mode == "hearing" {
            for need in ["night", "conspiracy", "cat"] {
                ensure(
                    c.deck
                        .iter()
                        .filter(|d| d.effect == need)
                        .map(|d| d.copies)
                        .sum::<usize>()
                        == 1,
                    "Include exactly one Night, one Conspiracy and one Black Cat.",
                )?;
            }
            ensure(
                c.deck.iter().any(|d| d.effect == "accuse"),
                "Include accusations.",
            )?;
        }
        Ok(())
    }
}

/// One leader per side feeds the leader-reading characters. It decides nothing.
pub(super) fn appoint_leader(cfg: &Config, seats: &mut [Player], random: &mut Draw, evil: bool) {
    let side: Vec<_> = (0..seats.len())
        .filter(|&i| seats[i].evil == evil && !seats[i].independent)
        .collect();
    if side.is_empty() || cfg.separate_identity() && seats[0].name.is_empty() {
        return;
    }
    let office = match (cfg.mode.as_str(), evil) {
        ("mission", false) => "seer",
        ("mission", true) => "assassin",
        ("election", true) => "usurper",
        ("marshal", false) => "marshal",
        _ => "",
    };
    let i = side
        .iter()
        .copied()
        .find(|&i| {
            !office.is_empty() && (seats[i].role == office && !cfg.separate_identity())
                || !office.is_empty() && seats[i].identity == office
        })
        .unwrap_or_else(|| side[random.pick(side.len())]);
    seats[i].leader = true;
}

impl Game {
    pub(super) fn reference_deal(&mut self) {
        let n = self.players.len();
        match self.cfg.mode.as_str() {
            "marshal" => self.deal_duel(),
            "hearing" => self.deal_tryal(),
            "mission" => {
                self.data.quest = Some(quest::Quest::new((self.captain + n - 1) % n));
                if self.cfg.option("lady") {
                    self.public(format!(
                        "{} holds the lantern.",
                        self.name((self.captain + n - 1) % n)
                    ))
                }
            }
            "election" => self.deal_cabinet(),
            _ => {
                self.deal_village();
                if self.changeling_wakes() {
                    return;
                }
            }
        }
        self.meet_allies()
    }
    /// Everything players learn from the deal, once every card has settled.
    pub(super) fn meet_allies(&mut self) {
        if self.cfg.separate_identity() {
            let cfg = self.cfg.clone();
            for side in [false, true] {
                let data = &mut self.data;
                appoint_leader(&cfg, &mut data.players, &mut data.random, side);
            }
        } else {
            self.introduce_evil();
        }
        self.deal_cards();
        self.catalog_deal();
    }
    /// Evil opens its eyes together. A Sleeper is unseen and sees nobody. The
    /// Seer recognizes every Evil player except the Saboteur.
    fn introduce_evil(&mut self) {
        let rivals: Vec<_> = self
            .live()
            .into_iter()
            .filter(|&i| self.players[i].evil)
            .collect();
        for i in self.live() {
            let p = &self.players[i];
            let seer = p.role == "seer" && self.cfg.mode == "mission";
            let conspirator = p.evil
                && p.role != "sleeper"
                && !(p.role == "usurper" && self.cabinet.is_some() && self.players.len() > 6);
            if !seer && !conspirator {
                continue;
            }
            let hidden = if seer { "saboteur" } else { "sleeper" };
            let seen: Vec<_> = rivals
                .iter()
                .copied()
                .filter(|&t| t != i && self.players[t].role != hidden)
                .collect();
            if seen.is_empty() {
                continue;
            }
            self.note(i, format!("Known Evil · {}.", self.names(&seen)));
            for t in seen {
                self.learn(i, t);
                if self.village.is_some()
                    && self.players[t].role == "minion"
                    && !self.pack().contains(&t)
                {
                    self.note(i, format!("{} is the Minion.", self.name(t)))
                }
                if self.cabinet.is_some() && self.players[t].role == "usurper" {
                    self.note(i, format!("{} is the Usurper.", self.name(t)))
                }
            }
        }
    }
    pub(super) fn after(&self, i: usize) -> usize {
        let n = self.players.len();
        (1..=n)
            .map(|d| (i + d) % n)
            .find(|&j| !self.players[j].dead)
            .unwrap_or(i)
    }
    /// Two public answers, without an abstention.
    pub(super) fn ballot(&mut self, title: String, step: &str, no: &str, yes: &str) {
        self.open(step, "vote");
        for i in self.live() {
            self.ask(
                i,
                title.clone(),
                vec![OptionItem::new(no, "no", 0), OptionItem::new(yes, "yes", 0)],
            );
        }
    }
    pub(super) fn publish_ballot(&mut self, a: &Answers, yes: &str, no: &str) {
        let of = |k: &str| {
            let ids: Vec<_> = a
                .iter()
                .filter(|(_, o)| o.action == k)
                .map(|(i, _)| *i)
                .collect();
            if ids.is_empty() {
                "nobody".into()
            } else {
                self.names(&ids)
            }
        };
        let text = format!("{yes} · {}. {no} · {}.", of("yes"), of("no"));
        self.public(text)
    }
    pub(super) fn serve_errand(&mut self) -> bool {
        if self.errands.is_empty() || self.prompts.iter().any(|p| p.answer.is_some()) {
            return false;
        }
        // One morning announces every death of the night before anyone reacts.
        if self.village.is_some() && self.step == "attacks" && !self.attacks.is_empty() {
            return false;
        }
        let e = self.errands[0].clone();
        if self.resume.is_empty() {
            self.data.resume = self.step.clone();
        }
        if !self.open_errand(&e) {
            self.errand_done();
        }
        true
    }
    pub(super) fn errand_done(&mut self) -> Errand {
        self.data.step = std::mem::take(&mut self.data.resume);
        self.data.errands.remove(0)
    }
    fn open_errand(&mut self, e: &Errand) -> bool {
        match e.kind.as_str() {
            "estate" => self.open_estate(e),
            _ => self.open_last_act(e),
        }
    }
    pub(super) fn reference_step(&mut self, step: &str, a: &Answers) -> bool {
        self.cfg.rules == 1
            && (self.quest.is_some() && self.quest_step(step, a)
                || self.cabinet.is_some() && self.cabinet_step(step, a)
                || self.village.is_some() && self.village_step(step, a)
                || self.tryal.is_some() && self.tryal_step(step, a)
                || self.duel.is_some() && self.duel_step(step, a))
    }
    /// Collect anyone bound to this death before possessions leave the table.
    pub(super) fn last_rites(&mut self, t: usize) -> Vec<usize> {
        if self.tryal.is_some() {
            self.tryal_rites(t)
        } else if self.village.is_some() {
            self.village_rites(t)
        } else {
            vec![]
        }
    }
    pub(super) fn mourn(&mut self, t: usize, bonds: Vec<usize>) {
        for p in bonds {
            if !self.players[p].dead {
                self.public(format!("{} shares {}’s fate.", self.name(p), self.name(t)));
                self.kill(p)
            }
        }
    }
    pub(super) fn has_asylum(&self, t: usize) -> bool {
        self.tryal.is_some() && self.holds(t, "asylum")
    }
    pub(super) fn holds(&self, t: usize, effect: &str) -> bool {
        self.players[t]
            .gear
            .iter()
            .any(|id| self.card(*id).effect == effect)
    }
    pub(super) fn self_guard(&self, a: &Skill) -> bool {
        self.village.is_some() && a.role == "guardian" && self.cfg.edition == "millers"
    }
    pub(super) fn repeat_guard(&self, i: usize, t: usize, a: &Skill) -> bool {
        self.village.is_some() && a.role == "guardian" && self.players[i].history.guarded == Some(t)
    }
    pub(super) fn winning_side(&self, winner: &str) -> Vec<usize> {
        (0..self.players.len())
            .filter(|&i| {
                self.players[i].side() == winner
                    && !self
                        .tryal
                        .as_ref()
                        .is_some_and(|t| winner == "evil" && t.last_converted.contains(&i))
                    && !self
                        .village
                        .as_ref()
                        .is_some_and(|v| self.star_crossed(v).is_some_and(|c| c.contains(&i)))
            })
            .collect()
    }
    pub(super) fn finish_for(&mut self, winner: &str, seats: Vec<usize>, why: &str) {
        self.data.winners = seats;
        self.finish(winner, why)
    }
    /// True when the table stops here, either for a result or a final choice.
    pub(super) fn reference_check(&mut self) -> bool {
        let good = self.live().iter().any(|&i| !self.players[i].evil);
        let evil = self.live().iter().any(|&i| self.players[i].evil);
        match self.cfg.mode.clone().as_str() {
            "mission" if self.quest_check() => return true,
            "election" if self.cabinet_check() => return true,
            "hunt" => return self.village_check(),
            "hearing" => return self.tryal_check(),
            "marshal" => return self.duel_check(),
            _ => (),
        }
        // Nobody dies in the reference mission game. Custom shooters can still
        // remove a whole side, which would otherwise leave no one to play.
        if !evil {
            self.finish("good", "All Evil players were eliminated");
        } else if !good {
            self.finish("evil", "All Good players were eliminated");
        }
        self.winner.is_some()
    }
    fn enlisted(&self, seat: usize) -> bool {
        let v = self.village.as_ref();
        v.is_some_and(|v| v.recruit == Some(seat))
    }
    fn seat_objective(&self, seat: usize) -> String {
        let p = &self.players[seat];
        if let Some(v) = &self.village {
            let role = if self.enlisted(seat) {
                "minion"
            } else {
                &p.role
            };
            let mut goal = self.cfg.objective_text(role);
            // Said to both, so neither learns which side the other is on.
            if v.lovers.contains(&seat) {
                goal.push_str(
                    " If your Lover is on the other side, you win only as the last two alive.",
                )
            }
            return goal;
        }
        match p.identity.as_str() {
            _ if self.tryal.is_some() => {
                if p.evil {
                    "Eliminate everyone who is not a Witch."
                } else {
                    "Reveal every Witch card."
                }
            }
            "marshal" | "deputy" => "Eliminate every Outlaw and Renegade while the Marshal lives.",
            "outlaw" => "Eliminate the Marshal.",
            "renegade" => "Be the last player standing, with the Marshal the last to fall.",
            _ => return self.cfg.objective_text(&p.role),
        }
        .into()
    }
    /// A secret group decision in two fixed rounds. The second shows the group
    /// its first choices, and only confirms them where they already agree.
    pub(super) fn group_vote(
        &mut self,
        group: &[usize],
        targets: &[usize],
        action: &str,
        first: Option<&Answers>,
        [open, settle]: [&str; 2],
        what: &str,
    ) {
        let mut step = open;
        let mut title = if self.shared.is_some() && group.len() == 1 {
            format!("Choose {what}")
        } else {
            format!("Agree on {what}")
        };
        let mut options = self.targets(targets, action);
        if let Some(a) = first {
            step = settle;
            let t = safe_one(a);
            if a.iter().all(|(_, o)| o.target == t) {
                title = format!("Your choice for {what} is settled");
                options = vec![OptionItem::new(
                    format!("Confirm {}", self.name(t)),
                    action,
                    t,
                )]
            } else {
                title = format!("Last chance to agree on {what}");
                let picks = a
                    .iter()
                    .map(|(i, o)| format!("{} chose {}", self.name(*i), self.name(o.target)))
                    .collect::<Vec<_>>()
                    .join(". ");
                for (i, _) in a {
                    self.note(*i, format!("{picks}."))
                }
            }
        }
        self.open(step, "action");
        for &i in group {
            self.ask(i, title.clone(), options.clone())
        }
        self.veil()
    }
    pub(super) fn reference_view(&self, seat: usize, v: &mut Value) {
        v["objective"] = json!(self.seat_objective(seat));
        v["rules"] = json!(1);
        if self.enlisted(seat) {
            v["character"]["alignment"] = json!("evil");
            v["character"]["objective"] = v["objective"].clone()
        }
        // Tells only this seat that its prompt is a formality.
        let p = &self.prompts[seat];
        if p.pending() && p.options[0].action == COVER {
            v["idle"] = json!(true)
        }
        let done = self.winner.is_some();
        if done {
            v["winners"] = json!(self.winners);
            v["stalled"] = json!(self.stalled);
        }
        let public = self.cfg.separate_identity();
        for (i, q) in self.players.iter().enumerate() {
            let out = &mut v["players"][i];
            if public || self.village.is_some() && q.dead {
                out["role"] = json!(q.role);
                out["roleName"] = json!(catalog::get(&q.role).map(|r| &r.name));
            }
            if public {
                out["handCount"] = json!(q.hand.len());
            }
        }
        if self.quest.is_some() {
            self.quest_view(v)
        }
        if self.cabinet.is_some() {
            self.cabinet_view(v)
        }
        if self.village.is_some() {
            self.village_view(v)
        }
        if self.tryal.is_some() {
            self.tryal_view(seat, v)
        }
        if self.duel.is_some() {
            self.duel_view(seat, v)
        }
    }
}
