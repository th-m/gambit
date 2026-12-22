//! Offline only. Keep decisions separate from measurement. Never change the
//! draw stream, card effects, role assignments or win checks in the game.
use super::*;
use std::collections::BTreeMap;
type Counts = BTreeMap<String, usize>;
fn inc(c: &mut Counts, k: &str, n: usize) {
    *c.entry(k.into()).or_default() += n
}
fn toss(d: &mut Draw, pct: usize) -> bool {
    d.pick(100) < pct
}

#[derive(Default)]
struct Table {
    // Shared observations across prompts. No access to unrevealed identities.
    suspicion: [i32; 10],
    spoken: [i32; 10],
    generic: [i32; 10],
    heat: [i32; 10],
    suspect: usize,
}
fn mode(profile: &str, seed: u32, i: usize) -> &str {
    if matches!(
        profile,
        "withhold" | "selfOnly" | "patrol" | "patrolQuiet" | "reserve"
    ) {
        return "informed";
    }
    if profile != "mixed" {
        return profile;
    }
    let mut d = Draw(seed ^ (i as u32 + 1).wrapping_mul(91339));
    ["guarded", "assertive", "informed"][d.pick(3)]
}
fn known(p: &Player, t: usize) -> Option<bool> {
    p.clues.iter().find(|(i, _)| *i == t).map(|v| v.1)
}
fn pick(v: &[usize], d: &mut Draw) -> Option<usize> {
    if v.is_empty() {
        None
    } else {
        Some(v[d.pick(v.len())])
    }
}
fn conversation(g: &Game, t: &mut Table, profile: &str, seed: u32) {
    t.spoken.fill(0);
    t.generic.fill(0);
    if !matches!(g.step.as_str(), "day" | "approve" | "charge" | "nominate") {
        return;
    }
    let live = g.live();
    let mut rng = Draw(seed ^ g.wave.wrapping_mul(90103) ^ 63013);
    t.suspect = live[rng.pick(live.len())];
    if !matches!(
        profile,
        "guarded"
            | "assertive"
            | "mixed"
            | "informed"
            | "field"
            | "escort"
            | "patrol"
            | "patrolQuiet"
            | "reserve"
            | "withhold"
            | "selfOnly"
    ) {
        return;
    }
    // Each speaker can volunteer one suspicion based on their own notes.
    // Unverified accusations and counterclaims compete in the same channel.
    for &i in &live {
        let style = mode(profile, seed, i);
        let p = &g.players[i];
        let foes: Vec<_> = live
            .iter()
            .copied()
            .filter(|&j| i != j && known(p, j) == Some(!p.evil))
            .collect();
        let strangers: Vec<_> = live
            .iter()
            .copied()
            .filter(|&j| i != j && known(p, j).is_none())
            .collect();
        let share = match style {
            "guarded" => 37,
            "assertive" => 93,
            _ => 76,
        };
        let bluff = match style {
            "guarded" => 7,
            "assertive" => 36,
            _ => 17,
        };
        let claim = if !foes.is_empty() && toss(&mut rng, share) {
            pick(&foes, &mut rng)
        } else if toss(&mut rng, if p.evil { bluff } else { bluff / 5 }) {
            pick(&strangers, &mut rng)
        } else {
            None
        };
        if let Some(x) = claim {
            t.spoken[x] += 34;
            t.heat[i] += 1;
        }
        if let Some(x) = pick(&strangers, &mut rng) {
            t.generic[x] += 3
        }
    }
}
fn choose(g: &Game, t: &Table, profile: &str, seed: u32, i: usize) -> usize {
    let def = g.recommend(i);
    if profile == "stock" {
        return def;
    }
    let s = mode(profile, seed, i);
    let p = &g.players[i];
    let opts = &g.prompts[i].options;
    if opts.len() < 2 {
        return def;
    }
    let mut rng =
        Draw(seed ^ 0x32908 ^ g.wave.wrapping_mul(19189) ^ (i as u32 + 3).wrapping_mul(209983));
    let find = |action: &str| opts.iter().position(|o| o.action == action).unwrap_or(def);
    let step = g.step.as_str();
    if matches!(profile, "patrol" | "patrolQuiet" | "reserve")
        && p.role == "watch-captain"
        && step == "talents"
    {
        if profile == "reserve" && !toss(&mut rng, 50) {
            return find("skip");
        }
        let choices = opts
            .iter()
            .enumerate()
            .filter_map(|(idx, o)| (o.action == "shield").then_some(idx))
            .collect::<Vec<_>>();
        return pick(&choices, &mut rng).unwrap_or(def);
    }
    if profile == "patrolQuiet" && p.evil && step == "talents" {
        return find("skip");
    }
    if profile == "withhold" && p.role == "recycler" && p.evil && step == "talents" {
        return find("skip");
    }
    if profile == "selfOnly" && step == "respond" && !p.independent {
        return if opts[find("shield")].target == i {
            find("shield")
        } else {
            find("skip")
        };
    }
    let guard = s == "guarded";
    let field = s == "field" || s == "escort";
    let bold = s == "assertive";
    let talks = !matches!(
        s,
        "silent"
            | "private"
            | "scatter"
            | "covert"
            | "hold"
            | "noFire"
            | "noShield"
            | "target"
            | "noCover"
            | "noClaim"
            | "noMask"
    );
    let public = |j: usize| t.suspicion[j] + if talks { t.spoken[j] + t.generic[j] } else { 0 };
    // The side of other seats enters only via the player's private facts.
    let suspicion = |j: usize| match known(p, j) {
        Some(true) => 130,
        Some(false) => -130,
        _ => public(j),
    };
    let best = |score: &mut dyn FnMut(&OptionItem) -> i32| {
        opts.iter()
            .enumerate()
            .max_by_key(|(_, o)| score(o))
            .map_or(def, |(j, _)| j)
    };
    if s == "scatter" {
        return if step == "day" {
            best(&mut |o| {
                if o.action == "vote" && o.target != i {
                    rng.pick(1000) as i32
                } else {
                    -1
                }
            })
        } else {
            def
        };
    }
    if s == "noFire" {
        return if step == "ballot" && p.role == "assassin" {
            match opts[def].action.as_str() {
                "fire" => find("skip"),
                "betray" => find("fail"),
                _ => def,
            }
        } else {
            def
        };
    }
    if s == "noShield" {
        return if step == "respond" && !opts.iter().any(|o| o.action == "shield" && o.target == i) {
            find("skip")
        } else {
            def
        };
    }
    // Independent seats pursue the original two-faction shield objective.
    // Their profile must not silently convert them into another Deputy.
    if p.independent {
        return def;
    }
    if s == "noCover" {
        return if step == "facts" { find("skip") } else { def };
    }
    if s == "hold" {
        return if step == "threat" && g.round == 1 {
            find("skip")
        } else {
            def
        };
    }
    if s == "covert" && step != "ballot" {
        return def;
    }
    if s == "private" && !matches!(step, "day" | "chosen" | "examined" | "charge") {
        return def;
    }
    match step {
        "ballot" if p.evil => {
            let urgent = g.points[0] >= 2 || g.missions == 3;
            let risk = if field {
                74
            } else if bold {
                95
            } else if guard {
                38
            } else {
                65
            };
            let fail = urgent || toss(&mut rng, risk);
            let ally = g
                .crew
                .iter()
                .any(|&j| j != i && known(p, j) == Some(true) && j < i);
            let betray = fail && !(ally && !bold && !urgent);
            let mut action = if betray { "fail" } else { "skip" };
            if p.role == "assassin"
                && opts.iter().any(|o| o.action == "fire")
                && (s == "covert" || bold || urgent || g.missions >= if guard { 2 } else { 1 })
            {
                action = if betray { "betray" } else { "fire" };
                return best(&mut |o| {
                    if o.action != action {
                        -1000
                    } else {
                        let j = o.target;
                        if known(p, j) == Some(true) {
                            -500
                        } else {
                            t.heat[j] * 18 + rng.pick(24) as i32
                        }
                    }
                });
            }
            find(action)
        }
        "approve" | "elect" => {
            let who = if step == "approve" {
                g.captain
            } else {
                g.deputy
            };
            let fear = suspicion(who);
            if i == who || (step == "elect" && i == g.captain) {
                return find("yes");
            }
            if step == "approve" && g.proposals >= 2 && !p.evil {
                return find("yes");
            }
            if field
                && step == "elect"
                && p.evil
                && known(p, g.captain) != Some(true)
                && known(p, who) != Some(true)
            {
                return find(if toss(&mut rng, 34) { "yes" } else { "no" });
            }
            let vote = if p.evil && known(p, who) == Some(true) {
                true
            } else if !p.evil && !field && fear >= if guard { 15 } else { 26 } {
                false
            } else {
                toss(
                    &mut rng,
                    if guard {
                        65
                    } else if bold {
                        89
                    } else {
                        78
                    },
                )
            };
            find(if vote { "yes" } else { "no" })
        }
        "crew" | "nominate" => best(&mut |o| {
            let j = o.target;
            let v = if p.evil {
                if step == "crew" && g.missions != 3 {
                    -public(j)
                } else {
                    suspicion(j)
                }
            } else {
                -suspicion(j)
            };
            if field && step == "nominate" && known(p, j).is_none() {
                return rng.pick(60) as i32;
            }
            v + rng.pick(if guard {
                9
            } else if bold {
                45
            } else {
                24
            }) as i32
        }),
        "day" => {
            let claim_weight = if guard { 1 } else { 2 };
            best(&mut |o| {
                let j = o.target;
                if o.action != "vote" || j == i {
                    return -900;
                }
                if known(p, j) == Some(p.evil) {
                    return -600;
                }
                let crowd = if s == "private" {
                    usize::from(j >= g.round % g.players.len()) as i32 * 35 - j as i32
                } else {
                    (j == t.suspect) as i32 * 19
                        + if talks {
                            claim_weight * t.spoken[j] + t.generic[j]
                        } else {
                            0
                        }
                };
                let evidence = if known(p, j) == Some(!p.evil) { 160 } else { 0 };
                crowd + evidence + rng.pick(if bold { 26 } else { 13 }) as i32
            })
        }
        "threat" => {
            best(&mut |o| {
                if o.action == "skip" {
                    return -500;
                }
                let j = o.target;
                // Disclosure is public. A visible accuser makes a tempting target.
                let safe = g.disclosed.contains(&j);
                t.heat[j] * 14 + rng.pick(30) as i32 - if safe { 200 } else { 0 }
            })
        }
        "chosen"
            if opts
                .iter()
                .any(|o| o.action == "investigate" || o.action == "shield") =>
        {
            best(&mut |o| {
                if o.action == "skip" {
                    return -1000;
                }
                let j = o.target;
                (if o.action == "investigate" {
                    if known(p, j).is_some() { -120 } else { 0 }
                } else {
                    t.heat[j] * 12 - public(j)
                }) + rng.pick(34) as i32
            })
        }
        "examined" => best(&mut |o| {
            let j = o.target;
            (if known(p, j).is_some() {
                -120
            } else {
                public(j)
            }) + rng.pick(32) as i32
        }),
        "facts" => {
            if p.evil || g.round > 3 {
                return find("skip");
            }
            let chance = if g.round == 3 {
                100
            } else if guard {
                20
            } else if bold {
                65
            } else {
                34
            };
            if toss(&mut rng, chance) {
                find("disclose")
            } else {
                find("skip")
            }
        }
        "charge" => best(&mut |o| {
            if o.action == "skip" {
                return -99;
            }
            let j = o.target;
            (if p.evil { -suspicion(j) } else { suspicion(j) }) + rng.pick(25) as i32
        }),
        "sentence" | "extraVote" => {
            let Some(j) = g.suspect else { return def };
            let vote = if j == i {
                false
            } else if let Some(side) = known(p, j) {
                side != p.evil
            } else if !p.evil && public(j) < -35 {
                false
            } else {
                toss(
                    &mut rng,
                    if guard {
                        62
                    } else if bold {
                        98
                    } else {
                        87
                    },
                )
            };
            find(if vote { "yes" } else { "no" })
        }
        "play" if g.cfg.mode == "marshal" => {
            let marshal = g.role("marshal");
            best(&mut |o| {
                let j = o.target;
                let w = !g.players[j].injuries.is_empty();
                let sheriff = Some(j) == marshal;
                let threat = if field {
                    t.suspicion[j] / 3
                } else {
                    t.suspicion[j]
                };
                let score = match o.action.as_str() {
                    "skip" => 0,
                    "attack" if sheriff && !p.evil => -200,
                    "attack" if sheriff => 150,
                    "attack" if field && p.evil && !w && p.hand.len() < 5 => -40,
                    "attack" => {
                        (if bold { 72 } else { 37 })
                            + if w { 26 } else { 0 }
                            + if p.evil { -threat } else { threat }
                    }
                    "heal" if j == i => {
                        if bold {
                            69
                        } else {
                            103
                        }
                    }
                    "heal" if field && sheriff && !p.evil => 24,
                    "heal" if sheriff && !p.evil => {
                        if guard {
                            117
                        } else {
                            88
                        }
                    }
                    "heal" if sheriff => -120,
                    "heal" => {
                        if guard {
                            12
                        } else {
                            -20
                        }
                    }
                    "reach" if p.gear.is_empty() => {
                        if p.evil {
                            89
                        } else {
                            44
                        }
                    }
                    "reach" => 5,
                    "draw" => {
                        if guard {
                            63
                        } else {
                            33
                        }
                    }
                    _ => -60,
                };
                score + rng.pick(17) as i32
            })
        }
        "respond" if g.cfg.mode == "marshal" => {
            let j = opts[find("shield")].target;
            if field {
                return find(
                    if j == i
                        || (s == "escort"
                            && !p.evil
                            && g.role("marshal") == Some(j)
                            && !g.players[j].injuries.is_empty()
                            && toss(&mut rng, 45))
                    {
                        "shield"
                    } else {
                        "skip"
                    },
                );
            }
            let protect = j == i
                || (!p.evil
                    && g.role("marshal") == Some(j)
                    && (!bold || !g.players[j].injuries.is_empty()));
            find(if protect { "shield" } else { "skip" })
        }
        _ => def,
    }
}

// A seat's private observations may inform its own next choice. Only public
// outcomes, public claims and announced actions update the common table.
fn observe(g: &Game, t: &mut Table) {
    let players = g.players.len();
    if g.step == "facts" {
        for i in 0..players {
            if g.prompts[i].picked().is_none_or(|x| x.action != "disclose") {
                continue;
            }
            let s = &g.players[i].secret;
            let sign = if s.ends_with('2') {
                70
            } else if s.ends_with('0') {
                -65
            } else {
                6
            };
            for j in 0..players {
                if s.contains(&g.players[j].name) {
                    t.suspicion[j] += sign
                }
            }
        }
    }
    if g.step == "play" && g.cfg.mode == "marshal" {
        for i in 0..players {
            if let Some(o) = g.prompts[i].picked()
                && g.card_visible(o)
            {
                if o.action == "attack" && g.role("marshal") == Some(o.target) {
                    t.suspicion[i] = 66
                }
                if o.action == "heal" && g.role("marshal") == Some(o.target) {
                    t.suspicion[i] = -45
                }
            }
        }
    }
}
impl Game {
    fn card_visible(&self, o: &OptionItem) -> bool {
        o.action != "skip" && self.card(o.card).visibility == "public"
    }
}
fn run(
    cfg: &Value,
    seed: u32,
    n: usize,
    profile: &str,
    c: &mut Counts,
    trace: bool,
) -> Result<(char, Vec<(usize, usize)>), String> {
    let mut g = read(&start(
        cfg,
        (0..n).map(|i| format!("P{i}")).collect(),
        seed,
    )?)?;
    let mut table = Table::default();
    let mut actions = Vec::new();
    let mut hits = 0;

    let mut shots = 0;
    let mut day = 0;
    let mut court = 0;
    let mut dead_end = false;
    let mut seen_m = 0;
    let mut revealed = false;
    let mut attacks = 0;
    let mut last_attack = 0;
    let mut no_cards = false;

    for _ in 0..10000 {
        if let Some(w) = &g.winner {
            inc(c, &g.reason, 1);
            inc(c, "rounds", g.round);
            let draws = w == "draw";
            if g.cfg.mode == "mission" {
                let good = g.points[0] > g.points[1];
                inc(c, "ahead", good as usize);
                inc(c, "goodOverturned", (good && w == "evil") as usize);
                inc(c, "evilOverturned", (!good && w == "good") as usize);
                inc(c, "pointsFail", g.points[1]);
                inc(c, "played", g.missions);
                inc(c, "shots", shots);
                inc(c, "firstShot", seen_m);
            }
            if g.cfg.mode == "hunt" {
                inc(c, "days", day);
                inc(c, "seerKnew", revealed as usize);
            }
            if g.cfg.mode == "hearing" {
                inc(c, "trials", court);
                inc(c, "landed", g.strikes);
                inc(
                    c,
                    "noBinderDraw",
                    (draws && g.role("nightbinder").is_none()) as usize,
                );
                inc(
                    c,
                    "noJudgeDraw",
                    (draws && g.role("magistrate").is_none()) as usize,
                );
                inc(c, "noInitiator", (draws && dead_end) as usize);
            }
            if g.cfg.mode == "marshal" {
                inc(
                    c,
                    "renegadeAliveGood",
                    (w == "good" && g.role("renegade").is_some()) as usize,
                );
                inc(
                    c,
                    "personal",
                    g.players.iter().any(|p| g.personal_win(p)) as usize,
                );
                inc(
                    c,
                    "bothLive",
                    (draws
                        && g.role("marshal").is_some()
                        && g.players.iter().any(|p| p.evil && !p.dead))
                        as usize,
                );
                inc(
                    c,
                    "noRenegade",
                    (draws && g.role("renegade").is_none()) as usize,
                );
                inc(c, "drawAttacks", if draws { attacks } else { 0 });
                inc(c, "drawHits", if draws { hits } else { 0 });
                inc(
                    c,
                    "lastFiveQuiet",
                    (draws && g.round >= last_attack + 5) as usize,
                );
                inc(c, "empty", (draws && no_cards) as usize);
                inc(
                    c,
                    "blockedStock",
                    (draws && g.deck.is_empty() && g.discard.is_empty()) as usize,
                );
            }
            for (i, p) in g.players.iter().enumerate() {
                if p.history.activated || g.personal_goal(i) {
                    inc(c, &format!("marked/{}", p.role), 1)
                }
            }
            return Ok((
                match w.as_str() {
                    "good" => 'G',
                    "evil" => 'E',
                    "draw" => 'D',
                    _ => return Err("Unknown ending".into()),
                },
                actions,
            ));
        }
        let day_vote = g.step == "day";
        let ballot = g.step == "ballot";
        let mission = g.missions;
        let cabinet = g.step == "accounts";
        let captain = g.captain;
        let deputy = g.deputy;
        let score = g.score;
        let crew = if ballot { g.crew.clone() } else { vec![] };
        // Choice streams are keyed separately from the game RNG. Form all
        // intentions before submitting any one player's answer.
        conversation(&g, &mut table, profile, seed);
        let answers: Vec<_> = (0..n)
            .filter(|&i| g.prompts[i].pending())
            .map(|i| (i, choose(&g, &table, profile, seed, i)))
            .collect();
        for &(i, choice) in &answers {
            if choice >= g.prompts[i].options.len() {
                return Err("Invalid choice".into());
            }
            if trace {
                actions.push((i, choice))
            }
            g.data.prompts[i].answer = Some(choice);
        }
        observe(&g, &mut table);
        let mut recent = None;
        if ballot {
            inc(
                c,
                "exposed",
                crew.iter().any(|&j| g.players[j].evil) as usize,
            );
            for &j in &crew {
                if !g.players[j].evil {
                    continue;
                }
                inc(c, "evilBallots", 1);
                let a = &g.prompts[j].picked().unwrap().action;
                inc(
                    c,
                    "badBallots",
                    matches!(a.as_str(), "bonus" | "fail" | "betray") as usize,
                );
                if matches!(a.as_str(), "fire" | "betray") {
                    shots += 1;
                    seen_m += usize::from(g.missions == 0)
                }
            }
        }
        if day_vote {
            day += 1;
            let mut ballots = vec![0; n];
            for p in &g.prompts {
                if let Some(o) = p.picked()
                    && o.action == "vote"
                {
                    ballots[o.target] += 1;
                }
            }
            let seer = g.role("seer");
            let exposed = seer.is_some_and(|j| {
                g.players[j]
                    .clues
                    .iter()
                    .any(|(k, b)| *b && !g.players[*k].dead)
            });
            revealed |= exposed;
            inc(c, "alert", exposed as usize);
            if let Some(t) = ballots.iter().position(|k| *k > g.live().len() / 2) {
                inc(c, "dayMajority", 1);
                inc(c, "wolfMajority", g.players[t].evil as usize);
                inc(
                    c,
                    "knownButGoodMajority",
                    (exposed && !g.players[t].evil) as usize,
                );
                if day == 1 {
                    inc(c, "firstWrong", (!g.players[t].evil) as usize);
                    inc(c, "firstMajority", 1);
                }
            }
        }
        if g.step == "facts" && g.role("nightbinder").is_none() && g.role("magistrate").is_none() {
            dead_end = true;
        }
        if g.step == "charge" {
            inc(c, "availableCases", 1);
            if let Some(s) = g
                .prompts
                .iter()
                .filter_map(Prompt::picked)
                .find(|o| o.action == "suspect")
            {
                court += 1;
                inc(c, "accusedEvil", g.players[s.target].evil as usize);
                inc(
                    c,
                    "accusedBinder",
                    (g.players[s.target].role == "nightbinder") as usize,
                );
            }
        }
        if g.step == "threat" {
            inc(c, "threats", 1)
        }
        if g.step == "threat"
            && g.prompts
                .iter()
                .any(|p| p.picked().is_some_and(|o| o.action == "target"))
        {
            inc(c, "attempts", 1)
        }
        if g.step == "play" {
            for (i, _) in &answers {
                let o = g.prompts[*i].picked().unwrap();
                if o.action == "attack" {
                    attacks += 1;
                    last_attack = g.round;
                    inc(c, "attacks", 1);
                    if g.role("marshal") == Some(o.target) {
                        inc(c, "attacksMarshal", 1)
                    }
                    recent = Some((o.target, g.players[o.target].injuries.len()));
                }
                if o.action == "heal" {
                    inc(c, "heals", 1)
                }
                if o.action == "skip" {
                    inc(c, "passes", 1)
                }
            }
            no_cards = g.deck.is_empty() && g.discard.is_empty();
        }
        if g.step == "respond" {
            for o in g.prompts.iter().filter_map(Prompt::picked) {
                if o.action == "shield" {
                    inc(c, "shieldPlays", 1);
                }
            }
            if let Some(a) = g.attacks.first()
                && g.after == "endTurn"
            {
                recent = Some((a.target, g.players[a.target].injuries.len()));
            }
        }
        g.run()?;
        if let Some((j, k)) = recent
            && (g.players[j].dead || g.players[j].injuries.len() > k)
        {
            hits += 1;
            inc(c, "hits", 1)
        }
        if ballot && g.missions > mission {
            let adverse = g.score[1] > score[1];
            for j in crew {
                table.suspicion[j] += if adverse { 20 } else { -19 }
            }
        }
        if cabinet {
            let adverse = g.score[1] > score[1];
            for j in [captain, deputy] {
                table.suspicion[j] += if adverse { 18 } else { -16 }
            }
        }
    }
    Err("Decision limit reached".into())
}
pub fn measure(job: &Value) -> Result<Value, String> {
    let cfg = &job["config"];
    let count = job["count"].as_u64().unwrap() as u32;
    let n = job["n"].as_u64().unwrap_or(8) as usize;
    let seed = job["seed"].as_u64().unwrap() as u32;
    let profile = job["style"].as_str().unwrap();
    validate(cfg, n)?;
    let mut totals = Counts::new();
    let mut outcomes = String::new();
    let mut sample = vec![];
    for j in 0..count {
        let trace = j == 0 && job["trace"] == true;
        let (result, actions) = run(cfg, seed + j, n, profile, &mut totals, trace)?;
        outcomes.push(result);
        if trace {
            sample = actions
        }
    }
    Ok(json!({"counts":totals,"outcomes":outcomes,"sample":sample}))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn deal(mode: &str) -> Game {
        let presets: Value =
            serde_json::from_str(include_str!("../../../preview/variant-defaults.json")).unwrap();
        read(&start(&presets[mode], (0..8).map(|i| format!("P{i}")).collect(), 2).unwrap()).unwrap()
    }
    #[test]
    fn silent_tables_generate_no_accusations() {
        let g = deal("mission");
        let mut table = Table::default();
        for p in ["silent", "noFire", "private", "stock", "covert"] {
            for s in 1..50 {
                conversation(&g, &mut table, p, s);
            }
            assert_eq!(table.heat, [0; 10]);
            assert_eq!(table.spoken, [0; 10]);
        }
    }
    #[test]
    fn no_shot_control_preserves_ballot() {
        let mut g = deal("mission");
        let i = g.role("assassin").unwrap();
        for seed in 0..32 {
            g.data.wave = seed;
            g.data.step = "ballot".into();
            g.ask(
                i,
                "ballot",
                ["skip", "fail", "fire", "betray"]
                    .iter()
                    .map(|a| OptionItem::new(*a, a, 1))
                    .collect(),
            );
            let stock = &g.prompts[i].options[g.recommend(i)].action;
            let idx = choose(&g, &Table::default(), "noFire", seed, i);
            assert_eq!(
                g.prompts[i].options[idx].action,
                if matches!(stock.as_str(), "fail" | "betray") {
                    "fail"
                } else {
                    "skip"
                }
            );
        }
    }
    #[test]
    fn private_roles_do_not_enter_an_uninformed_day_vote() {
        let mut g = deal("hunt");
        g.day_vote();
        let i = g.role("villager").unwrap();
        let mut t = Table::default();
        conversation(&g, &mut t, "informed", 2);
        let first = choose(&g, &t, "informed", 2, i);
        for j in 0..8 {
            if i != j {
                g.data.players[j].evil = !g.players[j].evil;
                g.data.players[j].role = "villager".into();
            }
        }
        assert_eq!(first, choose(&g, &t, "informed", 2, i));
    }
    #[test]
    fn each_strategy_leaves_rng_untouched() {
        let mut g = deal("mission");
        for style in [
            "stock",
            "mixed",
            "guarded",
            "assertive",
            "informed",
            "silent",
            "field",
        ] {
            let mut t = Table::default();
            let before = g.random.0;
            conversation(&g, &mut t, style, 101);
            for i in 0..8 {
                let choice = choose(&g, &t, style, 101, i);
                assert!(choice < g.prompts[i].options.len());
                g.data.prompts[i].answer = None;
            }
            assert_eq!(g.random.0, before)
        }
    }
}
