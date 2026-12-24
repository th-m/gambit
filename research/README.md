# Gambit format research

**Shared table QA** · [Interactive mockups](Gambit-shared-table/Gambit-QA.html) · [Phone reference](Gambit-shared-table/Gambit-QA.pdf)

Download the HTML and open it locally to explore 55 examples across six presets. The mockups simulate players and timers. The PDF has a linked index and shows longer screens in full. For multiplayer checks, follow the [preview guide](../PREVIEW.md).

**Mechanical parity is implemented.** Start with the [report](Gambit-mechanical-parity/REPORT.md), the [comparison matrix](Gambit-mechanical-parity/matrix.csv) and [guide v11](Gambit-ability-builder-v11/gambit-characters.html#formats). The notes below describe the earlier research, which stays frozen.

[Open the offline v10 guide](Gambit-ability-builder-v10/gambit-characters.html#formats) · [Compare balance](Gambit-parity-study/index.html) · [Review character mappings](Gambit-parity-study/index.html#roles) · [Raw audit](Gambit-parity-study/reference-audit.csv)

These are reproducible research snapshots from the implementation in 394aa6b. Download or clone the checkout and open the HTML files locally. Keep both folders together. The guide, study, classic simulator and multiplayer app are distinct entry points. Browser drafts belong to their original location. Export them before moving between copies.

## Next work

**Verify mechanical parity before tuning balance.** Begin with [the comparison table](Gambit-parity-study/reference-audit.csv) and the [reference notes](Gambit-parity-study/references/). Identify an edition and the intended Gambit behavior for each comparison. Record differences in setup, information, legal actions, timing, resolution and winners. Start with the unmodified guide and add deterministic regression cases for discrepancies. Document intentional adaptations separately. A win rate near half and a recorded activity marker cannot establish correct role behavior.

- Check who approves a mission team and when the finishing attack is available. Separate elected offices from identities and check which office can trigger victory. [Mission and election evidence](Gambit-parity-study/references/council.md)
- Separate the two hunt editions. Trace opening-night actions, private knowledge, votes and terminal checks. In hearings, reproduce the stalled game after the Nightbinder dies. Flag the 15 provisional town comparisons. [Hunt and hearing evidence](Gambit-parity-study/references/night.md)
- In the card format, test the seven-seat control before addressing independent seats, exclusive outcomes and the eight-seat limit. [Card evidence](Gambit-parity-study/references/west.md)

Use the [current source tree](../backend/variants/src/) for ongoing rule changes and [the adapter](../backend/rules/src/variant.rs) for authenticated seats. Preserve the two research copies as reference points. Work in a fresh copy of the guide source, setting GAMBIT_REPO to the absolute path of the checkout to test pending shared rules. Qualify the guide and simulator first, then multiplayer. Check native and WebAssembly outcomes, private and public views, replays and existing saves. Keep model policies separate from rule changes.

## Evidence

- [v10 study](Gambit-ability-builder-v10/formats-study/index.html) · [Character effects](Gambit-ability-builder-v10/formats-study/character-effects.csv) · [Verification](Gambit-ability-builder-v10/VERIFICATION.md)
- [Parity study method](Gambit-parity-study/README.md) · [All results](Gambit-parity-study/all-results.csv) · [Paired changes](Gambit-parity-study/paired.csv) · [Frozen plan](Gambit-parity-study/review-plan.json) · [Selected setups](Gambit-parity-study/playtest/)
- [Earlier mechanics inventory](mechanics-v6.csv) compares 267 items against v6. Treat those ratings as historical. The current audit covers 114 gallery associations, five support roles and six gaps. The companion [500 character and format checks](Gambit-parity-study/checks/) cover every built-in character, including those outside its reference group.

All reported simulations use automated play. The playtest JSON files contain game settings and characters. Alternate decision strategies run in the research harness. None of the five selected lineups kept both team rates in the 45–55% interval across all four common strategies.

## Reproduction

Verify each snapshot by running `shasum -a 256 -c SHA256SUMS` inside it. Run regenerators in a scratch copy. [Guide build instructions](Gambit-ability-builder-v10/source/README.md) and [study instructions](Gambit-parity-study/README.md) describe the toolchain. Use Bun 1.4.3, Rust 1.95 with the wasm32-unknown-unknown target, Chrome and Playwright. Provide Ajv 8.20.0 through AJV_ROOT or install it in the scratch workspace. The repository snapshots replace creator-specific paths with portable paths and update their manifests. Published HTML, rule inputs and simulation outcomes are byte-identical to the local originals. Historical status notes describe conditions at the time of the experiments.
