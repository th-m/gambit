//! A guest's identity lives in one browser. This moves their seat to another one.
//!
//! A seat holds a secret role, so a name alone never opens it. The new phone shows a
//! number that someone at the table has to enter: the seat's earlier phone, or the host
//! once that phone has had time to refuse. Until then the claimant is not a member and
//! sees nothing but their own request. Everyone is told when a seat moves.
use super::*;

/// How long the seat's own phone can refuse before the host may answer for it.
const REFUSAL: u64 = 15_000;
const LIFETIME: u64 = 10 * 60_000;
/// More than a table of honest requests. Strangers holding the code push out the oldest.
const MOST: usize = 20;

#[derive(Clone, Serialize, Deserialize)]
pub(super) struct Claim {
    actor: String,
    member: u64,
    number: String,
    at: u64,
    #[serde(default)]
    approved: bool,
}

impl Claim {
    fn live(&self, now: u64) -> bool {
        now < self.at + LIFETIME
    }
}

#[derive(Clone, Serialize, Deserialize)]
pub(super) struct Moved {
    member: u64,
    at: u64,
}

/// Drawn from the claimant's private ID, never from the deck's randomness. Only the
/// new phone is told it, so nobody can choose one to match another request.
fn number(actor: &str, revision: u64) -> String {
    let hash = actor
        .bytes()
        .chain(revision.to_le_bytes())
        .fold(0xcbf29ce484222325_u64, |h, b| {
            (h ^ u64::from(b)).wrapping_mul(0x100000001b3)
        });
    format!("{:04}", (hash ^ (hash >> 32)) % 10_000)
}

impl Game {
    /// Who answers when the seat's own phone can't. The host may be the one missing.
    fn steward(&self, member: u64) -> Option<u64> {
        let present = |p: &&Player| p.actor.is_some() && p.member != member;
        self.players
            .iter()
            .filter(present)
            .find(|p| p.member == self.host_member)
            .or_else(|| self.players.iter().find(present))
            .map(|p| p.member)
    }

    fn belongs(&self, actor: &str) -> bool {
        self.players
            .iter()
            .chain(&self.waiters)
            .any(|p| p.actor.as_deref() == Some(actor) || p.covered.as_deref() == Some(actor))
    }

    pub(super) fn approved_claim(&self, actor: &str, now: u64) -> Option<u64> {
        self.claims
            .iter()
            .find(|c| c.actor == actor && c.approved && c.live(now))
            .map(|c| c.member)
    }

    /// The only thing a claimant may see. It never confirms anything about the seat.
    pub fn return_status(&self, actor: &str, now: u64) -> Value {
        let claim = self
            .claims
            .iter()
            .find(|c| c.actor == actor && c.live(now) && !self.finished());
        json!({
            "code": self.code,
            "status": claim.map_or("none", |c| if c.approved { "approved" } else { "waiting" }),
            "number": claim.map(|c| &c.number),
        })
    }

    pub(super) fn request_return(
        &mut self,
        actor: &str,
        cmd: &Value,
        now: u64,
    ) -> Result<(), String> {
        if self.belongs(actor) {
            return Err("You already have a place in this room.".into());
        }
        let label = lobby::key(&name(
            cmd["name"].as_str().ok_or("Enter your player name.")?,
        )?);
        // An account gets its seat back by signing in, so only guest seats can move.
        let member = self
            .players
            .iter()
            .find(|p| {
                !p.eligible_host
                    && (p.actor.is_some() || p.covered.is_some())
                    && !p.name.is_empty()
                    && lobby::key(&p.name) == label
            })
            .map(|p| p.member)
            .ok_or(
                "No guest seat here uses that name. Check how it’s spelled on another player’s screen. If you signed in before, sign in the same way to return.",
            )?;
        self.claims.retain(|c| c.live(now) && c.actor != actor);
        if self.claims.len() >= MOST {
            let oldest = self.claims.iter().position(|c| !c.approved).unwrap_or(0);
            self.claims.remove(oldest);
        }
        self.claims.push(Claim {
            actor: actor.into(),
            member,
            number: number(actor, self.revision),
            at: now,
            approved: false,
        });
        Ok(())
    }

    pub(super) fn answer_return(
        &mut self,
        actor: &str,
        cmd: &Value,
        now: u64,
    ) -> Result<(), String> {
        let me = self.players[self.seat(actor)?].member;
        let member = cmd["member"].as_u64().ok_or("Choose a player.")?;
        if me != member && self.steward(member) != Some(me) {
            return Err("Only the host or that player can answer this request.".into());
        }
        let open = |c: &Claim| c.member == member && !c.approved && c.live(now);
        if !self.claims.iter().any(open) {
            return Err("That request is no longer open.".into());
        }
        if cmd["type"] == "refuseReturn" {
            self.claims.retain(|c| c.member != member);
            return Ok(());
        }
        let claim = self
            .claims
            .iter_mut()
            .find(|c| open(c) && cmd["number"] == c.number)
            .ok_or("That isn’t the number on the new phone. Check it and try again.")?;
        let empty = self
            .players
            .iter()
            .any(|p| p.member == member && p.actor.is_none());
        if me != member && !empty && now < claim.at + REFUSAL {
            return Err("Wait a few seconds so their other phone can refuse.".into());
        }
        claim.approved = true;
        self.claims.retain(|c| c.member != member || c.approved);
        Ok(())
    }

    /// The new phone takes over. Name, disguise, role and submitted moves stay put.
    pub(super) fn take_back(
        &mut self,
        actor: &str,
        member: u64,
        eligible_host: bool,
        now: u64,
    ) -> Result<(), String> {
        if self.belongs(actor) {
            return Err("You already have a place in this room.".into());
        }
        let i = self
            .players
            .iter()
            .position(|p| p.member == member)
            .ok_or("That seat is no longer available.")?;
        let p = &mut self.players[i];
        p.actor = Some(actor.into());
        p.covered = None;
        p.vote_since = None;
        p.eligible_host = eligible_host;
        self.claims.retain(|c| c.member != member);
        self.moved = Some(Moved { member, at: now });
        self.connection(i, true, now);
        Ok(())
    }

    pub(super) fn project_returns(&self, i: usize, view: &mut Value) {
        let me = self.players[i].member;
        let mut rows: Vec<Value> = Vec::new();
        for p in &self.players {
            let pending = self
                .claims
                .iter()
                .filter(|c| c.member == p.member && !c.approved);
            // An earlier request opens first. The server checks each one by its number.
            let (Some(first), Some(last)) = (
                pending.clone().map(|c| c.at).min(),
                pending.map(|c| c.at).max(),
            ) else {
                continue;
            };
            if me == p.member || self.steward(p.member) == Some(me) {
                let wait = me != p.member && p.actor.is_some();
                rows.push(json!({"member":p.member,
                    "opensAt":first + if wait { REFUSAL } else { 0 }, "closesAt":last + LIFETIME}));
            }
        }
        if !rows.is_empty() {
            view["returns"] = json!(rows);
        }
        if let Some(moved) = &self.moved {
            view["moved"] = json!(moved);
        }
    }
}
