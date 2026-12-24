use super::*;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Config {
    pub version: u32,
    #[serde(default)]
    pub catalog: u8,
    /// 0 is Gambit classic and frozen. 1 follows the reference games.
    #[serde(default, skip_serializing_if = "is_default")]
    pub rules: u8,
    /// Reference edition, where a format supports more than one.
    #[serde(default, skip_serializing_if = "is_default")]
    pub edition: String,
    /// Optional reference modules, such as the Sheriff or the Lady's token.
    #[serde(default, skip_serializing_if = "is_default")]
    pub options: Vec<String>,
    #[serde(default)]
    pub sides: std::collections::BTreeMap<String, String>,
    pub mode: String,
    pub title: String,
    pub limit: usize,
    pub phases: Vec<Phase>,
    pub fallback: String,
    pub victory: Vec<Win>,
    pub wounds: bool,
    pub roles: Vec<String>,
    pub cards: Cards,
    pub abilities: Vec<Skill>,
    pub objective: Objective,
    #[serde(default)]
    pub timeout: std::collections::BTreeMap<String, usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub(super) struct Phase {
    #[serde(rename = "type")]
    pub kind: String,
    pub reaction: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub(super) struct Win {
    pub kind: String,
    pub threshold: usize,
    pub timing: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Objective {
    pub protect_both: bool,
    pub survive: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Cards {
    pub enabled: bool,
    pub hands: bool,
    pub discard: bool,
    pub equipment: bool,
    pub range: bool,
    pub reactions: bool,
    pub hand_size: usize,
    pub reshuffle: bool,
    pub deck: Vec<Card>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub(super) struct Card {
    pub name: String,
    pub effect: String,
    pub copies: usize,
    pub power: usize,
    pub phase: String,
    pub target: String,
    pub visibility: String,
    /// One rank and suit per copy, such as "10H", for cards revealed by a chance check.
    #[serde(default, skip_serializing_if = "is_default")]
    pub suits: Vec<String>,
}
#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub(super) struct Skill {
    pub role: String,
    pub effect: String,
    pub activate: String,
    pub observe: String,
    pub resolve: String,
    pub clock: String,
    pub enabled: bool,
}

pub(super) const PHASES: &[&str] = &[
    "council",
    "mission",
    "trial",
    "election",
    "orders",
    "hunt",
    "investigate",
    "dawn",
    "vote",
    "disclose",
    "strike",
    "hearing",
    "turn",
];
const ROLES: &[&str] = &[
    "seer",
    "villager",
    "assassin",
    "insider",
    "minion",
    "vigilante",
    "saboteur",
    "guardian",
    "crosswind",
    "medic",
    "usurper",
    "hunter",
    "wolf",
    "examiner",
    "nightbinder",
    "magistrate",
    "marshal",
    "deputy",
    "outlaw",
    "renegade",
];
pub(super) fn evil(role: &str) -> bool {
    matches!(
        role,
        "assassin"
            | "insider"
            | "minion"
            | "saboteur"
            | "usurper"
            | "wolf"
            | "nightbinder"
            | "outlaw"
    )
}

pub(super) fn standards(mode: &str, n: usize) -> Vec<String> {
    let evil = if mode == "hunt" {
        [1, 2, 2, 2, 3, 3]
    } else {
        [2, 2, 3, 3, 3, 4]
    }[n - 5];
    let mut seats = vec!["villager"; n - evil];
    let mut rivals = vec!["minion"; evil];
    match mode {
        "mission" => {
            seats[0] = "seer";
            rivals[0] = "assassin";
            rivals[1] = "insider"
        }
        "election" => {
            rivals[0] = "usurper";
            rivals[1] = "insider"
        }
        "hunt" => {
            seats[0] = "seer";
            seats[1] = "hunter";
            rivals.fill("wolf")
        }
        "hearing" => {
            seats[0] = "examiner";
            seats[1] = "magistrate";
            rivals[0] = "nightbinder"
        }
        "marshal" => {
            seats.fill("deputy");
            seats[0] = "marshal";
            seats[n - evil - 1] = "renegade";
            rivals.fill("outlaw")
        }
        _ => unreachable!(),
    }
    seats.extend(rivals);
    seats.into_iter().map(String::from).collect()
}
pub(crate) fn is_default<T: Default + PartialEq>(v: &T) -> bool {
    *v == T::default()
}
pub(super) fn ensure(ok: bool, why: &str) -> Result<(), String> {
    if ok { Ok(()) } else { Err(why.into()) }
}

impl Config {
    pub fn has(&self, p: &str) -> bool {
        self.phases.iter().any(|v| v.kind == p)
    }
    pub fn uses(&self, r: &str) -> bool {
        self.roles.iter().any(|v| v == r)
    }
    pub fn custom(&self, r: &str, effect: &str) -> bool {
        self.abilities
            .iter()
            .any(|a| a.role == r && a.effect == effect)
    }
    fn schedule_exists(&self, activate: &str, observe: &str, resolve: &str, later: bool) -> bool {
        let mut started = false;
        let mut observed = false;
        for _ in 0..self.limit {
            for phase in &self.phases {
                if !later && phase.kind == activate {
                    started = true
                }
                if started && phase.kind == observe {
                    observed = true
                }
                if observed && phase.kind == resolve {
                    return true;
                }
                if phase.kind == activate {
                    started = true
                }
            }
        }
        false
    }
    // A structurally valid schedule may no longer have enough time left.
    // Ignore hypothetical extra rounds until the host fallback is invoked.
    pub fn can_finish(&self, a: &Skill, round: usize, cursor: usize) -> bool {
        let mut observed = false;
        for r in round..=self.limit.max(round) {
            for (i, p) in self.phases.iter().enumerate() {
                if r == round && (i < cursor || (i == cursor && a.effect == "crosswind")) {
                    continue;
                }
                observed |= p.kind == a.observe;
                if observed && p.kind == a.resolve {
                    return true;
                }
            }
        }
        false
    }
    pub fn working(&self, a: &Skill) -> bool {
        a.enabled
            && (a.effect != "heal" || self.wounds)
            && self.has(&a.activate)
            && self.has(&a.observe)
            && self.has(&a.resolve)
            && (a.clock == "round" || self.has(&a.clock))
            && self.schedule_exists(&a.activate, &a.observe, &a.resolve, a.effect == "crosswind")
    }
    pub fn load(v: &Value, n: usize) -> Result<Self, String> {
        ensure(
            (seats::MIN_SEATS..=seats::MAX_SEATS).contains(&n),
            "Choose 5 to 20 players.",
        )?;
        ensure(
            v.to_string().len() <= 32_768,
            "This configuration is too large.",
        )?;
        let mut c: Self = serde_json::from_value(v.clone())
            .map_err(|_| "Incomplete or invalid variant configuration.")?;
        ensure(
            c.version == 1
                && matches!(
                    c.mode.as_str(),
                    "mission" | "election" | "hunt" | "hearing" | "marshal"
                ),
            "Unknown variant version or mode.",
        )?;
        ensure(
            !c.title.trim().is_empty() && c.title.len() <= 160,
            "Choose a short title.",
        )?;
        ensure(
            (1..=if c.rules == 1 { 100 } else { 20 }).contains(&c.limit)
                && (1..=24).contains(&c.phases.len()),
            "Choose 1 to 20 rounds and 1 to 24 phases.",
        )?;
        ensure(
            matches!(
                c.fallback.as_str(),
                "draw" | "survivors" | "sudden" | "vote" | "good" | "evil"
            ),
            "Choose an end-of-game fallback.",
        )?;
        ensure(c.rules <= 1, "These rules are unavailable.")?;
        let most = seats::most_seats(&c.mode, c.rules);
        ensure(n <= most, &format!("This game seats up to {most}."))?;
        if c.rules == 1 {
            c.check_reference()?;
        } else {
            ensure(
                c.edition.is_empty() && c.options.is_empty(),
                "Editions and modules need the reference rules.",
            )?;
        }
        if c.roles.is_empty() {
            c.roles = c.lineup(n)
        }
        ensure(c.catalog <= 1, "This catalogue version is unavailable.")?;
        for (id, side) in &c.sides {
            ensure(
                c.catalog == 1
                    && catalog::get(id).is_some_and(|r| r.alignment == "either")
                    && matches!(side.as_str(), "good" | "evil"),
                "Only flexible roles may be assigned a side.",
            )?;
        }
        let known = |id: &str| {
            if c.catalog == 1 {
                catalog::get(id).is_some()
            } else {
                ROLES.contains(&id)
            }
        };
        ensure(c.roles.len() == n, "Assign one role to every seat.")?;
        ensure(
            c.separate_identity()
                || c.roles.iter().any(|v| c.allegiance(v) == "evil")
                    && c.roles.iter().any(|v| c.allegiance(v) == "good"),
            "Include both Good and Evil.",
        )?;
        let mut elected = false;
        let mut hunting = false;
        let mut attacked = false;
        for p in &c.phases {
            ensure(
                PHASES.contains(&p.kind.as_str())
                    && matches!(p.reaction.as_str(), "simultaneous" | "sequential"),
                "Unknown phase or reaction setting.",
            )?;
            match p.kind.as_str() {
                "election" => elected = true,
                "mission" | "council" => elected = false,
                "orders" => {
                    ensure(
                        elected,
                        "Elect officials before each private order, without another captain selection in between.",
                    )?;
                    elected = false
                }
                "hunt" => {
                    ensure(!hunting, "Place dawn after each hunt.")?;
                    hunting = true
                }
                "dawn" => {
                    ensure(hunting, "Dawn needs a preceding hunt.")?;
                    hunting = false
                }
                "vote" => ensure(!hunting, "Resolve dawn before a day vote.")?,
                "strike" => attacked = true,
                "turn" if c.separate_identity() => (),
                "hearing" => ensure(attacked, "Place a strike before a hearing.")?,
                "turn" => ensure(c.cards.enabled, "A card turn needs a deck.")?,
                _ => (),
            }
        }
        ensure(!hunting, "Resolve each hunt at dawn.")?;
        c.check_cards()?;
        ensure(c.abilities.len() <= 48, "Use at most 48 ability rows.")?;
        for a in &c.abilities {
            ensure(
                known(&a.role)
                    && matches!(
                        a.effect.as_str(),
                        "heal" | "shield" | "crosswind" | "investigate" | "attack"
                    ),
                "Invalid ability role or effect.",
            )?;
        }
        for (i, r) in c.roles.iter().enumerate() {
            ensure(known(r), "Unrecognized role.")?;
            ensure(
                matches!(
                    r.as_str(),
                    "villager" | "minion" | "wolf" | "outlaw" | "deputy"
                ) || !c.roles[..i].contains(r),
                "This special role can only be dealt once.",
            )?;
            if c.catalog == 1 {
                let blocked = c.blocked(r);
                if !blocked.is_empty() {
                    return Err(format!("{r} · {blocked}"));
                }
                continue;
            }
            let custom = c.abilities.iter().any(|a| a.role == *r && c.working(a));
            let native = match r.as_str() {
                "seer" => {
                    c.mode == "mission" || (c.has("investigate") && !c.custom(r, "investigate"))
                }
                "medic" => c.wounds && !c.custom(r, "heal"),
                "guardian" | "hunter" => {
                    !c.custom(r, "shield") && ["mission", "hunt", "strike"].iter().any(|p| c.has(p))
                }
                "vigilante" => !c.custom(r, "attack") && c.has("mission"),
                "examiner" | "nightbinder" => c.has("strike"),
                "magistrate" => c.has("hearing"),
                "usurper" => c.has("orders") && c.has("election"),
                "assassin" | "saboteur" => c.has("mission"),
                "crosswind" => {
                    !c.custom(r, "crosswind")
                        && c.schedule_exists("mission", "mission", "mission", true)
                }
                _ => true,
            };
            if !custom && !native {
                return Err(format!(
                    "Restore the phase or rule used by {r}, or give this character a compatible ability."
                ));
            }
        }
        if c.rules == 0
            && c.uses("renegade")
            && c.independent("renegade")
            && c.objective.protect_both
        {
            ensure(
                c.cards.enabled
                    && c.cards
                        .deck
                        .iter()
                        .any(|d| d.effect == "shield" && d.target != "self"),
                "The Renegade needs a shield usable on other players.",
            )?;
        }
        for (i, w) in c.victory.iter().enumerate() {
            ensure(
                (1..=20).contains(&w.threshold)
                    && matches!(w.timing.as_str(), "now" | "round" | "end")
                    && !c.victory[..i].iter().any(|v| v.kind == w.kind),
                "Check victory thresholds, timing and duplicate conditions.",
            )?;
            let present = match w.kind.as_str() {
                _ if c.rules == 1 => c.reference_goal(&w.kind),
                "leaders" => true,
                "points" => c.has("mission"),
                "open" | "quiet" => c.has("orders"),
                "usurper" => {
                    let mut count = 0;
                    let mut possible = false;
                    for _ in 0..c.limit {
                        for p in &c.phases {
                            if p.kind == "orders" {
                                count += 1
                            }
                            if p.kind == "election" && count >= w.threshold {
                                possible = true
                            }
                        }
                    }
                    possible
                        && c.uses("usurper")
                        && !c.victory.iter().any(|other| {
                            other.kind == "quiet"
                                && other.threshold <= w.threshold
                                && other.timing == "now"
                        })
                }
                "packGone" | "cleared" | "goodGone" => true,
                "strikes" => c.has("strike") && c.uses("nightbinder"),
                "parity" => c.has("vote"),
                "marshalDown" | "outlawsGone" => c.uses("marshal"),
                _ => false,
            };
            if !present {
                return Err(format!(
                    "No eligible event for {}. Check the roles, phase order and threshold.",
                    w.kind
                ));
            }
        }
        Ok(c)
    }
    fn check_cards(&self) -> Result<(), String> {
        let c = &self.cards;
        if !c.enabled {
            return Ok(());
        }
        if self.separate_identity() {
            return self.check_table_deck();
        }

        ensure(
            (1..=5).contains(&c.hand_size) && !c.deck.is_empty() && c.deck.len() <= 32,
            "Choose 1 to 32 cards and a starting hand of 1 to 5.",
        )?;
        ensure(
            !c.reshuffle || c.discard,
            "Enable discards to recycle spent cards.",
        )?;
        for d in &c.deck {
            ensure(
                !d.name.trim().is_empty()
                    && d.name.len() <= 80
                    && (1..=40).contains(&d.copies)
                    && (1..=3).contains(&d.power),
                "Check card name, copies and strength.",
            )?;
            ensure(
                matches!(d.visibility.as_str(), "private" | "public")
                    && matches!(d.target.as_str(), "self" | "other" | "any"),
                "Check card visibility and targets.",
            )?;
            ensure(self.has(&d.phase), "Add the phase referenced by this card.")?;
            match d.effect.as_str() {
                "attack" | "draw" => (),
                "shield" => ensure(c.reactions, "Shields need reactions.")?,
                "reach" => ensure(c.equipment && c.range, "Reach needs equipment and range.")?,
                "heal" => ensure(self.wounds, "Healing cards need Wounds.")?,
                _ => return Err("Unknown card effect.".into()),
            }
        }
        Ok(())
    }
}
