# Gambit v10 · Eight-seat balance and role audit

Open [the interactive study](index.html) in a browser. Choose a game, then switch between the original starter, setup alone, strategy alone and the combined playtest pick. The [role audit](index.html#roles) compares each associated character to the reference material. Choose Full catalog by format to inspect every built-in character.

The [five setup files](playtest) import into the original v10 guide through Game formats → Saved games → Import. Save a copy of your current draft first. The imports carry settings and seats. The alternative automated decision strategies live in this study. The guide's own automatic run corresponds to **Setup changes only**. The guide and multiplayer code are unchanged.

## Frozen comparison

Every row uses the same 10,000 new eight-player seeds per condition. The three numbers in each column are percentages for Good, Evil and draws. A separate personal achievement can overlap those outcomes.

| Game and setup | Original | Setup alone | Strategy alone | Both | Decision strategy |
| --- | --- | --- | --- | --- | --- |
| [Avalon](playtest/mission.json) | 14.84 / 85.16 / 0 | 22.78 / 77.22 / 0 | 44.53 / 55.47 / 0 | 50.62 / 49.38 / 0 | Mix evidence-led, cautious and assertive players |
| [Secret Hitler](playtest/election.json) | 53.86 / 46.14 / 0 | 53.86 / 46.14 / 0 | 48.39 / 51.54 / 0.07 | 48.39 / 51.54 / 0.07 | Vary nominations and ticket votes on the same roster |
| [Werewolf](playtest/hunt.json) | 17.84 / 82.16 / 0 | 49.01 / 50.99 / 0 | 17.84 / 82.16 / 0 | 49.01 / 50.99 / 0 | Keep the guide's default decisions |
| [Salem](playtest/hearing.json) | 1.42 / 59.13 / 39.45 | 24.92 / 47.11 / 27.97 | 0.11 / 63.59 / 36.30 | 48.98 / 41.80 / 9.22 | Evidence-led play and 50% Watch Captain patrols |
| [BANG!](playtest/marshal.json) | 29.90 / 29.47 / 40.63 | 45.57 / 31.39 / 23.04 | 44.72 / 53.49 / 1.79 | 48.55 / 51.13 / 0.32 | Reserve shields and conserve shots |

Four picks put both team rates between 45% and 55%. None held that range across mixed, cautious, assertive and evidence-led play. The picks are candidates for human testing. They preserve the v10 abilities, with format-specific characters and shared ordinary seats. A closer win rate can coincide with a larger departure from a reference game's rules.

## What to test at the table

1. **Avalon.** Keep the Seer and four Villagers. Try Assassin, Insider and Sleeper on Evil. In the starter, 30,424 of 37,847 missions contained Evil, who voted Fail on 53,335 of 57,361 opportunities. Withholding shots only lifted Good to 22.94%. Varying strategy had a much larger effect. With the Sleeper, Good still ranged from 35.45% under assertive play to 57.98% under cautious play. Verify whether actual players let suspect crews through. Gambit's captain vote and mid-mission attacks diverge from the [reference sequence](references/council.md).
2. **Secret Hitler.** Keep five Villagers, Usurper, Insider and Minion. The existing starter is already within five points. Changing only the thresholds to five and six orders with a third-order election trigger gave Good 61.99% on default decisions. The [office and information differences](references/council.md) matter before tuning thresholds. The diagnostic office analogs are excluded from the recommended cast.
3. **Werewolf.** Good lost the first vote in 7,552 starter games. The default rotating seat preference can override private evidence. In 3,504 of 5,443 votes where a living Seer knew a living wolf, the majority still targeted Good. Evidence-led play alone only reached 28.24% Good. Compare one Wolf, Seer and six Villagers with the two-wolf, five-Villager version at 21.82% Good. These are [different edition baselines](references/night.md). One Wolf gave Good 63.19% under evidence-led play. Test each edition separately and record opening-night casualties.
4. **Salem.** All 3,945 starter draws had a dead Nightbinder and a living Magistrate. The remaining players could run out of credible evidence and attacks. Try Watch Captain, Examiner, Magistrate, Recycler, Stonewall and Salvager against Nightbinder and Echo, with elimination victories and no three-strike win. Keeping Recycler on Good reduces dependence on Evil volunteering evidence. Good won 53.95% of decided games. Even then 921 of 922 draws had lost the Nightbinder. The next rule to test is whether living Evil can inherit the night duty. The [source uses hidden, transferable cards](references/night.md).
5. **BANG!** All 4,063 starter draws hit the limit with both sides alive. Shields stopped 265,303 of 440,040 attacks. Raising the limit alone to 20 rounds reduced draws to 21.62%. Try the Marshal, two Deputies, Soldier, three Outlaws and a Renegade. When faction players keep shields for themselves and Outlaws conserve shots, draws fall sharply. An alternative escort policy raised Good to 65.17%. In the pick, 1,614 of 4,855 Good wins still had a living Renegade. The [eight-seat reference](references/west.md) needs two independent Renegades and exclusive outcomes, which v10 cannot express. The seven-seat tactical control gave 32.25 / 65.64 / 2.11.

## Evidence and limits

- [All experiments](all-results.csv) and [paired changes](paired.csv) report the three outcomes separately. The score is the larger absolute distance of either team's all-game win rate from 50%. At 10,000 runs a single rate near 50% has a 95% Wilson margin of about one point. Paired changes use same-seed differences. Strategy and setup comparisons can diverge after the first random choice. These exploratory intervals omit any adjustment for testing multiple candidates.
- [Role audit](reference-audit.csv) and [source notes](references) cover all 114 associations for 83 distinct gallery characters plus five support roles and six missing mechanisms. The 125 comparisons yielded 9 close, 51 partial, 59 different and 6 missing. A close functional match still allows differences in timing or the broader game. Fifteen Salem town comparisons rely on the earlier translated inventory and remain provisional. This scope covers Gambit's defined associations and documented gaps, without claiming every expansion.
- [Engine checks](checks) cover all 100 characters in all five formats, plus 174 alternate alignments, with 500 archived games per case. The guide's bundled WebAssembly matched all 337,000 archived results. See [audit.ts](audit.ts) for the checks on visible details, activity and objectives. All 61 experimental setups validated. We also replayed 12,781 decisions from 157 full games against that engine. This confirms reproducibility and legal choices. It cannot establish identical play to another game or exhaust every power branch.
- [Strategy code](shared/backend/variants/src/study.rs) runs in an isolated Rust copy. The study changes decision selection and records observations. The game rules remain those supplied by v10. [Browser checks](browser.log) cover offline navigation, the role lists and round trips of all five imports.
- [Final plan](review-plan.json), [final counts](review.json) and [compressed per-seed outcomes](review.json.gz) document the held-out comparison. Each string of G, E and D starts at the specified seed and advances by one per game. The matching scenario IDs resolve to [setup definitions](setups.json).

## Reproduction

The study contains 2,907,000 experimental games across overlapping seed blocks, excluding a 50,000-game replication and 30,000 repeat checks. Independent seed blocks separate selection from final evaluation.

| Stage | Starting seed | Comparisons × games |
| --- | ---: | ---: |
| Reproduce earlier starters | 241022101 | 5 × 10,000 |
| Screen | 331100000 | 345 × 1,000 |
| Validation and diagnostics | 471600000 | 109 × 10,000 plus 3 sensitivity runs and 3 rechecks of 10,000 |
| Confirmation | 529070000 | 49 × 10,000 |
| Patrol screen | 711500000 | 42 × 1,000 |
| Patrol follow-up | 752060000 | 16 × 10,000 |
| Final comparison | 894520000 | 75 × 10,000 |

Run in a separate copy of this folder. The commands regenerate evidence files. The original Gambit-ability-builder-v10 folder supplies the archived runs, original source and guide. Set GUIDE_ROOT to its absolute path if it is elsewhere. Tested with Bun 1.4.3, Rust 1.95, Cargo, Clippy, Node, Playwright and Chrome. Reading the report requires only a browser.

```sh
set -e
export PATH="$HOME/.cargo/bin:$PATH"
export GUIDE_ROOT="$(cd ../Gambit-ability-builder-v10 && pwd)"
export PLAYWRIGHT_PATH=playwright
(cd shared/backend/variants && cargo test --locked && cargo clippy --all-targets --locked -- -D warnings && cargo build --release --locked --example parity)
bun study.ts
bun confirm.ts
bun patrol.ts
bun final.ts
mkdir -p checks
for m in mission election hunt hearing marshal; do bun audit.ts "$m"; done
bun audit.ts
bun audit.ts replay
bun render.ts
node browser.cjs
```

To verify a fresh copy before regenerating results, run `shasum -a 256 -c SHA256SUMS` in this folder.
