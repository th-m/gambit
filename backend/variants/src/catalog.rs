//! The catalogue is compiled into both targets. The same binding is consulted
//! by the inspector, validator, deal, decision windows and objective evaluator.
use super::*;
use std::sync::OnceLock;
#[derive(Deserialize)]
pub(super) struct Role {
    pub id: String,
    pub name: String,
    pub alignment: String,
    pub ability: String,
    pub scope: String,
    pub uses: usize,
}
pub(super) fn library() -> &'static [Role] {
    static LIB: OnceLock<Vec<Role>> = OnceLock::new();
    LIB.get_or_init(|| {
        serde_json::from_str(include_str!("../../../preview/variant-catalog.json"))
            .expect("checked role catalogue")
    })
}
pub(super) fn get(id: &str) -> Option<&'static Role> {
    library().iter().find(|r| r.id == id)
}
fn draft(v: &Value, n: usize) -> Result<Config, String> {
    if !(seats::MIN_SEATS..=seats::MAX_SEATS).contains(&n) || v.to_string().len() > 32768 {
        return Err("Choose a setup for 5–20 seats within 32 KiB.".into());
    }
    let mut c: Config = serde_json::from_value(v.clone()).map_err(|_| "Incomplete setup.")?;
    if !matches!(
        c.mode.as_str(),
        "mission" | "hunt" | "hearing" | "election" | "marshal"
    ) || c.limit > if c.rules == 1 { 100 } else { 20 }
        || c.phases.len() > 24
    {
        return Err("Check format, round limit and phase count.".into());
    }
    let most = seats::most_seats(&c.mode, c.rules);
    if n > most {
        return Err(format!("This game seats up to {most}."));
    }
    if c.roles.is_empty() {
        c.roles = c.lineup(n)
    }
    Ok(c)
}
pub fn defaults(config: &Value, n: usize) -> Result<Vec<String>, String> {
    Ok(draft(config, n)?.lineup(n))
}
pub fn catalog(config: &Value, n: usize) -> Result<Value, String> {
    let c = draft(config, n)?;
    Ok(Value::Array(
        library()
            .iter()
            .filter(|r| c.offers(&r.id))
            .map(|r| c.describe(r))
            .collect(),
    ))
}
impl Config {
    pub(super) fn independent(&self, id: &str) -> bool {
        id == "renegade" && (self.catalog == 0 || self.mode == "marshal")
    }
    pub(super) fn allegiance(&self, id: &str) -> &str {
        if self.independent(id) {
            return "neutral";
        }
        if self.catalog == 0 {
            return if evil(id) { "evil" } else { "good" };
        }
        match get(id).map(|r| r.alignment.as_str()) {
            Some("either") => self.sides.get(id).map_or("good", String::as_str),
            Some(a) => a,
            None => "good",
        }
    }
    pub(super) fn anchor(&self) -> &str {
        let preferred = match self.mode.as_str() {
            "marshal" => "turn",
            "election" => "orders",
            "hearing" => "strike",
            "hunt" => "hunt",
            _ => "mission",
        };
        if self.has(preferred) {
            return preferred;
        }
        [
            "mission",
            "hunt",
            "strike",
            "orders",
            "turn",
            "vote",
            "election",
            "hearing",
            "trial",
            "investigate",
            "disclose",
            "council",
            "dawn",
        ]
        .into_iter()
        .find(|p| self.has(p))
        .unwrap_or("passive")
    }
    pub(super) fn court(&self) -> &str {
        ["trial", "hearing", "vote"]
            .into_iter()
            .find(|p| self.has(p))
            .unwrap_or_else(|| self.anchor())
    }
    // Some tables cannot kill, scan or transfer charges. Explicit substitutes
    // use delivered orders and disclosed records, never a fabricated death.
    pub(super) fn civil(&self) -> bool {
        if self.anchor() != "orders"
            || (self.cards.enabled && self.cards.deck.iter().any(|c| c.effect == "attack"))
        {
            return false;
        }
        !["mission", "hunt", "strike", "trial", "hearing", "vote"]
            .iter()
            .any(|p| self.has(p))
            && !self.roles.iter().any(|r| {
                matches!(
                    r.as_str(),
                    "assassin"
                        | "vigilante"
                        | "sniper"
                        | "executioner"
                        | "gunslinger"
                        | "turncoat"
                        | "nightbinder"
                        | "judge"
                        | "magistrate"
                        | "special-prosecutor"
                        | "writ-bearer"
                )
            })
            && !self
                .abilities
                .iter()
                .any(|a| a.effect == "attack" && self.working(a))
    }
    pub(super) fn has_scans(&self) -> bool {
        self.roles.iter().any(|r| {
            matches!(
                r.as_str(),
                "fortune-teller"
                    | "cartographer"
                    | "strategist"
                    | "lamplighter"
                    | "opportunist"
                    | "twin-scribe"
            ) || r == "seer" && self.mode != "mission"
        }) || self
            .abilities
            .iter()
            .any(|a| a.effect == "investigate" && self.working(a))
    }
    fn civil_text(&self, id: &str) -> Option<&'static str> {
        if !self.civil() {
            return None;
        }
        Some(match id {
            "bellkeeper" => {
                "Ring the death bell on the first enacted Quiet order. Nobody is eliminated."
            }
            "last-word" => {
                "Send a private warning to a random Good player on the first Quiet order."
            }
            "second-chair" => {
                "After the first Quiet order, inherit a private check of the departing deputy’s apparent side."
            }
            "wakekeeper" | "coroner" => {
                "On the first Quiet order report whether the deputy has a previous adverse record. The Coroner reports publicly."
            }
            "estate-keeper" | "undertaker" => {
                "Check the departing deputy’s unused charges after the first Quiet order. The Estate Keeper gains one scan."
            }
            "inheritor" => {
                "Receive one private check of the outgoing deputy’s side after the first Quiet order."
            }
            "informant" => {
                "Choose an heir. After enactment they privately learn whether the original order was Quiet."
            }
            "soldier" | "sanctuary" | "stonewall" | "martyr" | "pickpocket" => {
                "Once as an official, turn a Quiet order into Open. The Martyr checks the other official. The Pickpocket gains a scan."
            }
            "survivor" => {
                "Keep two scans to convert a Quiet order while in office and secure your own victory."
            }
            "guardian" | "watch-captain" | "hunter" | "ferryman" | "barrister" | "advocate"
            | "pardoner" => {
                "Name a player before orders. If they are an official, shield this term by converting Quiet to Open."
            }
            "tailor" => "Learn whether your two targets include a serving official.",
            "deflector" => {
                "A positive activity check blocks the next Quiet order in which you hold office."
            }
            "last-witness" => "Track whether you held office on the final order.",
            "scavenger" => {
                "Inspect a target for activity. A Quiet order replenishes one spent check."
            }
            _ => return None,
        })
    }
    pub(super) fn office(&self) -> &str {
        ["council", "election", "mission"]
            .into_iter()
            .find(|p| self.has(p))
            .unwrap_or_else(|| self.anchor())
    }
    pub(super) fn natural(&self, r: &str) -> bool {
        match r {
            "seer" => self.mode == "mission" || self.has("investigate"),
            "assassin" | "vigilante" | "saboteur" | "crosswind" => self.has("mission"),
            "examiner" | "nightbinder" => self.has("strike"),
            "magistrate" => self.has("hearing"),
            "judge" => self.has("trial"),
            "usurper" => {
                self.has("election")
                    && self.has("orders")
                    && self.victory.iter().any(|w| w.kind == "usurper")
            }
            "renegade" => self.independent(r),
            "hunter" | "guardian" => ["mission", "hunt", "strike"].iter().any(|p| self.has(p)),
            "medic" => self.wounds,
            _ => false,
        }
    }
    pub(super) fn replacement(&self, id: &str) -> Option<&Skill> {
        let effect = match id {
            "seer" => "investigate",
            "vigilante" => "attack",
            "guardian" | "hunter" => "shield",
            "medic" => "heal",
            "crosswind" => "crosswind",
            _ => return None,
        };
        self.abilities
            .iter()
            .find(|a| a.role == id && a.effect == effect)
    }
    pub(super) fn binding(&self, r: &str) -> &str {
        if let Some((phase, _)) = self.reference_text(r) {
            return phase;
        }
        if self.civil_text(r).is_some() && r != "last-witness" {
            return "orders";
        }
        match r {
            "doorman" | "inkreader" if !self.has_scans() => self.anchor(),
            "phantom" if self.lone_phantom() => self.anchor(),
            "seer" if self.has("investigate") => "investigate",
            "oathkeeper" | "standard-bearer" | "oracle" | "chamberlain" | "insider" | "phantom"
            | "sleeper" | "marshal" | "wolf" => "deal",
            "bellkeeper" | "second-chair" | "undertaker" | "wakekeeper" | "inheritor"
            | "estate-keeper" | "last-word" => "death",
            "coroner" => "death",
            "survivor" | "scavenger" | "pickpocket" => self.anchor(),
            "recluse" | "unbound" | "villager" | "minion" | "soldier" | "deputy" | "outlaw"
            | "doorman" | "inkreader" | "sanctuary" | "martyr" => "passive",
            "last-witness" => "final",
            "watch-captain" => self.anchor(),
            "judge" | "magistrate" | "special-prosecutor" | "advocate" | "pardoner"
            | "barrister" | "stonewall" | "gallery-clerk" => self.court(),
            "kingmaker" | "augur" | "chancellor" | "dissenter" | "censor" => self.office(),
            "usurper" if self.natural(r) => "election",
            "seer" if self.mode == "mission" => "deal",
            "guardian" | "hunter" if self.natural(r) => {
                if self.has("hunt") {
                    "hunt"
                } else if self.has("strike") {
                    "strike"
                } else {
                    "mission"
                }
            }
            "medic" if self.has("mission") => "mission",
            "medic" => self.phases.first().map_or("passive", |p| p.kind.as_str()),
            "nightbinder" | "examiner" if self.has("strike") => "strike",
            "assassin" | "vigilante" | "saboteur" | "crosswind" if self.has("mission") => "mission",
            _ => self.anchor(),
        }
    }
    pub(super) fn objective_text(&self, id: &str) -> String {
        let side = self.allegiance(id);
        let reference = self.rules == 1;
        let claims = self
            .victory
            .iter()
            .filter_map(|w| {
                Some(match (w.kind.as_str(), side) {
                    ("leaders", _) => "bring down their leader".to_string(),
                    ("points", _) => format!("score {} mission points", w.threshold),
                    ("open", "good") => format!("enact {} Open orders", w.threshold),
                    ("quiet", "evil") => format!("enact {} Quiet orders", w.threshold),
                    ("usurper", "evil") => {
                        format!("elect the Usurper after {} Quiet orders", w.threshold)
                    }
                    ("parity", "evil") => "reach parity after the day vote".into(),
                    ("cleared" | "packGone", "good") => "eliminate all Evil players".into(),
                    ("strikes", "evil") => format!("land {} night strikes", w.threshold),
                    ("goodGone", "evil") => "eliminate all Good players".into(),
                    ("marshalDown", "evil") => "eliminate the Marshal".into(),
                    ("outlawsGone", "good") => "keep the Marshal alive and eliminate Evil".into(),
                    _ => return None,
                })
            })
            .collect::<Vec<_>>();
        let mut goal = if reference {
            self.reference_objective(id)
        } else if side == "neutral" {
            String::new()
        } else if claims.is_empty() {
            format!("Win with {side} under the table’s fallback rules.")
        } else {
            format!("Win with {side} — {}.", claims.join(" or "))
        };
        let extra = match id {
            "charmer" => "Survive with at least one other survivor and charm every other survivor.",
            "last-witness" if self.civil() => {
                "Be an official on the last order, after at least two enacted orders."
            }
            "last-witness" if self.anchor() != "mission" => {
                "Be the last living member of your own faction."
            }
            "last-witness" => {
                "Survive on the final played crew after at least one death, or be the sole survivor."
            }
            "survivor" if self.civil() => {
                "Spend two reserved scans to stop a Quiet order while in office."
            }
            "survivor" => "Escape a hit by spending two reserved scans.",
            "renegade" if reference => "",
            "renegade" => match (
                self.objective.survive,
                self.objective.protect_both,
                self.independent(id),
            ) {
                (true, true, true) => {
                    "Survive and shield another player from each faction with cards."
                }
                (false, true, true) => "Shield another player from each faction with cards.",
                (true, true, false) if matches!(self.anchor(), "hunt" | "strike") => {
                    "Survive the game and witness both a landed hit and a safe night."
                }
                (false, true, false) if matches!(self.anchor(), "hunt" | "strike") => {
                    "Witness both a landed hit and a safe night while alive."
                }
                (true, true, false) => {
                    "Survive and take part in both a favorable and an adverse event."
                }
                (false, true, false) => "Take part in both a favorable and an adverse event.",
                (true, false, _) => "Survive until the result.",
                _ => "No personal objective is enabled.",
            },
            _ => "",
        };
        if !extra.is_empty() {
            if !goal.is_empty() {
                goal.push(' ')
            }
            goal.push_str("Personal win · ");
            goal.push_str(extra)
        }
        goal
    }
    pub(super) fn blocked(&self, id: &str) -> &'static str {
        if !self.offers(id) {
            return "Only reference Werewolf uses this character.";
        }
        if id == "minion" && self.parity("hunt") && self.option("recruit") {
            return "The wolves recruit their Minion here, so none is dealt.";
        }
        if id == "changeling" {
            if self.edition != "millers" {
                return "Choose Miller’s Hollow, the edition with this role.";
            }
            // Two cards sit out, and somebody must still be hunting.
            if self.roles.iter().filter(|r| *r == "wolf").count() < 2 {
                return "Include at least two Wolves, since one may be set aside.";
            }
        }
        let extra = self
            .abilities
            .iter()
            .any(|a| a.role == id && self.working(a));
        if extra {
            return "";
        }
        if self.replacement(id).is_some() && !(id == "seer" && self.mode == "mission") {
            return "Restore the preset power or enable a compatible ability.";
        }
        if id == "medic" && !self.wounds {
            return "Enable Wounds or give the Medic another usable ability.";
        }
        if id == "crosswind"
            && self
                .phases
                .iter()
                .filter(|p| p.kind == self.binding(id))
                .count()
                .saturating_mul(self.limit)
                < 2
        {
            return "Crosswind needs a second observation event before the limit.";
        }
        if self.independent(id)
            && self.objective.protect_both
            && !(self.cards.enabled
                && self.cards.reactions
                && self
                    .cards
                    .deck
                    .iter()
                    .any(|d| d.effect == "shield" && d.target != "self"))
        {
            return "Add a shield for others or disable the two-faction objective.";
        }
        ""
    }
    pub(super) fn describe(&self, r: &Role) -> Value {
        let id = r.id.as_str();
        let mut phase = self.binding(id);
        let mut ability = r.ability.clone();
        let other = phase != "mission";
        let active = self.anchor();
        let mut adapted = self.mode != "mission" || active != "mission";
        let special=match id{
            "recluse"|"unbound" if active!="mission"=>Some("Only adjacent seats can target you directly when no mission crew is present.".into()),
            "usurper" if self.natural(id)=>Some(format!("Win by being elected after {} Quiet orders.",self.victory.iter().find(|w|w.kind=="usurper").unwrap().threshold)),
            "usurper"=>Some("After two adverse events, take a strike against the opposing leader or a suspect.".into()),
            "seer" if phase!="deal"=>Some("Privately inspect a living player's apparent side.".into()),
            "assassin" if other=>Some("One strike while this event is active. Accuracy falls by 20 points per round to 20%. A Witness may identify you.".into()),
            "vigilante" if other=>Some("Take one direct shot during the event.".into()),
            "saboteur" if other=>Some("Conceal an ally’s alignment by reversing their apparent side in direct checks.".into()),
            "fixer" if other=>Some("Block one adverse hit or, during orders, replace a Quiet order with Open.".into()),
            "examiner" if !self.natural(id)=>Some("Check a player twice for an adverse choice or other voluntary activity.".into()),
            "nightbinder" if !self.natural(id)=>Some("Request unanimous Evil support for a strike against another living player.".into()),
            "renegade" if !self.independent(id)=>Some("Check whether a leader participated and seek an outcome on each side of the event track.".into()),
            "crosswind" if other=>Some("Choose two players now and privately check their activity at the next matching event.".into()),
            "phantom" if !self.uses("oracle")=>Some("Without an Oracle, appear Good to direct side checks.".into()),
            "special-prosecutor"|"magistrate"|"judge" if !self.natural(id)=>Some("Once, call a majority vote against a suspect on evidence of a voluntary action.".into()),
            "chancellor" if !matches!(phase,"council"|"mission"|"election")=>Some("Choose one participant to lose their optional event action.".into()),
            "kingmaker" if !matches!(phase,"council"|"mission"|"election")=>Some("After one completed event, choose another player to privately verify your apparent side.".into()),
            "augur" if !matches!(phase,"council"|"mission"|"election")=>Some("Choose another player to privately verify your apparent side.".into()),
            "dissenter" if !matches!(phase,"council"|"mission"|"election")=>Some("Learn if an Evil player acted during this event.".into()),
            "censor" if !matches!(phase,"council"|"mission"|"election")=>Some("After two adverse results, silence one voluntary action.".into()),
            "advocate"|"pardoner"|"stonewall"|"barrister"|"gallery-clerk" if !matches!(phase,"trial"|"hearing"|"vote")=>Some(if id=="gallery-clerk"{"Count other players who used a power."}else if id=="stonewall"{"Block the first unprotected strike against you."}else{"Once, protect a player against a direct strike."}.into()),
            _=>None
        };
        if let Some(s) = special {
            ability = s;
            adapted = true
        }
        if let Some(s) = self.civil_text(id) {
            ability = s.into();
            adapted = true
        }
        if !self.has_scans() {
            match id {
                "doorman" => {
                    ability="Without direct scans, a private knock warns you the first time someone targets you or you join an event.".into();
                    phase = active;
                    adapted = true
                }
                "inkreader" => {
                    ability="Without direct scans, privately check a participant’s apparent side at the first event.".into();
                    phase = active;
                    adapted = true
                }
                "phantom" if !self.uses("oracle") => {
                    ability="Without an Oracle or direct scans, hide from opening lists and get one false trust message to send.".into();
                    phase = active;
                    adapted = true
                }
                _ => (),
            }
        }
        if id == "second-chair" && !self.civil() {
            ability.push_str(" If no report exists, verify the fallen Good player's side.")
        }
        if matches!(id, "echo" | "thief") && !self.roles.iter().any(|r| talents::transferable(r)) {
            ability = if id == "thief" {
                "No transferable actions. Steal a private reading of the target’s apparent side."
            } else {
                "No transferable actions. Copy a private reading of the target’s activity."
            }
            .into();
            adapted = true
        }
        if id == "writ-bearer" || id == "crosswind" {
            ability.push_str(" A skipped event does not advance the deadline.");
        }
        if id == "inheritor" && !self.civil() {
            ability.push_str(" If no charge can transfer, inherit one side check.")
        }
        if id == "augur" && matches!(phase, "council" | "mission" | "election") {
            ability =
                "Nominate the next captain and predict the next completed result in public.".into()
        }
        if id == "guardian" && self.has("turn") && !self.natural(id) {
            ability = "Protect a player from attacks this turn cycle.".into()
        }
        if id == "fixer" && !matches!(phase, "orders" | "mission") {
            ability = "Guard yourself against direct hits in this event.".into()
        }
        if id == "advocate" && phase == "vote" {
            ability = "Name one player to spare from the next day vote.".into()
        }
        if id == "renegade" && self.independent(id) {
            ability =
                "Play independently. Your objective progress stays private until the final reveal."
                    .into()
        }
        if id == "gallery-clerk" && phase == "vote" {
            ability =
                "Count how many others acted in the preceding hunt before the day vote.".into()
        }
        if id == "mimic" && self.civil() {
            ability = "Duplicate the bell heard when the first Quiet order passes.".into()
        }
        if id == "last-witness" && !self.civil() {
            ability="A personal victory can accompany the team result. Your qualifying condition depends on the format.".into()
        }
        if id == "dissenter" && matches!(phase, "mission" | "election" | "council") {
            ability =
                "On a tied vote or a one-vote rejection, privately learn whether Evil voted Yes."
                    .into()
        }
        if id == "phantom" && self.uses("oracle") {
            ability = "Appear beside the true Seer or Good leader on the Oracle’s list.".into()
        }
        if phase == "mission" && r.scope != "any" {
            ability = format!(
                "{} · {ability}",
                if r.scope == "on" {
                    "On the crew"
                } else {
                    "Off the crew"
                }
            )
        }
        if id == "writ-bearer" && active != "mission" {
            ability="Serve a private warrant, then choose whether to strike the named player during the next event.".into()
        }
        if id == "special-prosecutor" {
            ability =
                "After two adverse results, call a vote on a suspect if evidence exists.".into()
        }
        if id == "cartographer"
            || id == "kingmaker"
            || id == "lamplighter"
            || id == "sniper"
            || id == "executioner"
            || id == "gunslinger"
            || id == "opportunist"
            || id == "special-prosecutor"
            || id == "censor"
            || id == "usurper" && !self.natural(id)
        {
            let min = match id {
                "lamplighter" | "kingmaker" | "opportunist" | "special-prosecutor" | "censor"
                | "usurper" => 2,
                _ => 1,
            };
            if self.phases.iter().filter(|p| p.kind == active).count() * self.limit <= min {
                ability.push_str(" The configured schedule may finish before this unlocks.")
            }
        }
        if phase == active && !matches!(id, "villager" | "minion") {
            let noun = match active {
                "orders" => "Quiet order",
                "hunt" | "strike" => "landed night hit",
                "turn" => "attack card played",
                "mission" => "failed mission",
                _ => "adverse action",
            };
            if ability.contains("adverse")
                || ability.contains("favorable")
                || ability.contains("predict")
            {
                ability.push_str(&format!(" Adverse event · {noun}."))
            }
        }
        if let Some(a) = self.replacement(id)
            && !(id == "seer" && self.mode == "mission")
        {
            ability = "Preset effect replaced.".into();
            phase = &a.activate;
        }
        if let Some(text) = self.corrected(id) {
            ability = text;
            adapted = true
        }
        if let Some((when, text)) = self.reference_text(id) {
            (phase, ability, adapted) = (when, text.into(), false);
        }
        for a in self.abilities.iter().filter(|a| a.role == id) {
            adapted = true;
            ability.push_str(&format!(
                " {} · {} → {} → {} ({}).",
                a.effect,
                a.activate,
                a.observe,
                a.resolve,
                if self.working(a) {
                    "active"
                } else {
                    "inactive"
                }
            ))
        }
        let mut card = json!({"id":id,"name":r.name,"alignment":r.alignment,"side":self.allegiance(id),"ability":ability,
               "objective":self.objective_text(id),"phase":phase,"adapted":adapted,"blocked":self.blocked(id)});
        if self.mapped(id) {
            // The table itself runs this power, as the reference game does.
            card["table"] = json!(true);
        }
        card
    }
}
