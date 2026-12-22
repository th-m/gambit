# Plan to complete functional parity

[Report](REPORT.md) · [Matrix](matrix.csv) · [Roadmap](ROADMAP.md)

## Goal

Every rule and base-game role in the five reference games either works as printed or is a difference you chose to keep. No row in the matrix stays provisional.

## Finish rule changes before release

Reference rules are saved as version 1 and nobody has played them yet, so they can still change freely. Once released, that version must freeze like classic did, and later corrections need a version 2. Stages 1–5 should land before release.

## Stage 1 · Confirm the cards

*Small. Needs photos or scans from you.*

- **Salem:** the 15 town character cards, and a count of each town card in the 59-card deck.
- **BANG!:** all 80 cards, with their suits and values. The 16 characters are already covered.
- Correct the deck lists in `cards.rs` and the eight provisional powers in `tryal.rs`. Add a test that counts every card by name, and by suit for BANG!.

**Done when** no matrix row is provisional for lack of a source. If you have no physical copy, those rows stay provisional and I continue with Stage 2.

## Stage 2 · Hide what happens at night

**Done.**

The first idea was to let a group change its picks within one step. That would still leak, because the room’s revision number goes up with every submission. The rules now do this instead:

- **Everyone answers.** Each secret step asks every living player for one choice. Players with nothing to do tap “Keep them closed”.
- **Two rounds, always.** Witches and Wolves vote twice whether or not they agree. If the second vote is split, Wolves lose their hunt and one of the Witches’ choices is drawn.
- **No missing steps.** A step stays in place when its power is already used, unless everyone can see that the holder is gone.

Tests compare publicly identical games with different secrets, in the engine and in a real room. Outsiders see the same revisions, deadlines and prompts. Every character was checked in all five formats.

**What remains:** people can still notice that a step takes longer, as they can at a table. The night also waits for every living player, or for the timer.

## Stage 3 · Add the missing Werewolf roles

*Large. Needs decisions 1 and 2.*

| Role | Reference behavior | Work |
| --- | --- | --- |
| Witch | One healing and one poison potion per game | New night step after the Wolves choose. The Witch learns the victim privately. Ask every night, even after both are used, so timing gives nothing away. Test two deaths, no deaths and self-healing. |
| Thief | Chooses from two spare roles on the first night | Setup needs two extra roles that are saved, validated and shown in the guide. Must swap if both are Wolves. |
| Cupid | A dealt role that picks the Lovers | Today a Villager is chosen for this. Make it a real role. |
| Little Girl | Peeks at the Wolves and risks being caught | Physical, so it needs an online design. See decision 2. |

Ultimate Werewolf has many more roles. The ones with a Gambit counterpart are listed in the matrix as adaptations. Add others only if you choose to in decision 1.

**Done when** every base role in the Miller’s Hollow booklet is playable, or excluded by your decision.

## Stage 4 · Close the smaller rule gaps

*Medium. Needs decision 3.*

| Format | Now | Change |
| --- | --- | --- |
| Werewolf, Ultimate | Everyone nominates once, at the same time | Open nominations through the day, each needing a second |
| Werewolf, Ultimate | A dying Sheriff names an heir, as in Miller’s Hollow | Hold a new election, as Ultimate’s Mayor rule says |
| Werewolf, Ultimate | The Minion is dealt as a role, which is the printed alternate | Offer the standard version too, where Wolves recruit a player on the first night who keeps their role |
| Salem | The Augur lifts up to five cards | Allow any order for the whole deck |
| Salem | The Salvager’s losses are random, and the Twin Scribe’s bonus is automatic | Follow the card text from Stage 1 |
| BANG! | The Survivor heals only when prompted | Offer the heal before any card is taken from their hand |
| Avalon | Quests run in order | Add the optional variant that lets the leader choose |

Each change starts with a failing test. **Done when** the matching matrix rows read fixed.

## Stage 5 · Second rulebook audit

*Medium.*

- Give an independent reviewer the rulebooks and code, without this plan or earlier findings. The last audit found ten errors.
- Review Avalon in full this time, using page images.
- Compare every guide description with the behavior its test proves.
- Rerun the full suite: Rust, guide, browser, database and native-to-WebAssembly comparison.

**Done when** the audit has no open rule errors.

## Stage 6 · Play it with people

*Needs you and other players.*

Play at least one game of each format, plus eight-seat BANG! and Miller’s Hollow. Note anything confusing, slow or different from the tabletop game. I turn each confirmed problem into a test and a fix.

**Done when** you sign off parity. Then the server and web app can be released together, with your authorization, and version 1 freezes. Balance work and the 10,000-game comparisons start after that.

## Order

Stage 2 is done. Stage 1 can start whenever the photos arrive. Stage 3 builds on the night step from Stage 2. The Salvager and Twin Scribe changes in Stage 4 wait for Stage 1. Stages 5 and 6 come last.

## Decisions for you

1. **How far should Werewolf roles go?** I recommend every Miller’s Hollow role and no further Ultimate roles for now. The Witch and Thief would be new supporting roles, so your existing characters keep their powers.
2. **Should the Little Girl exist online?** I recommend leaving it out. Any online version would be a new design, not parity.
3. **Should Ultimate nominations be open or simultaneous?** I recommend open, to match the rulebook. It makes days longer, so keep simultaneous as a faster option.
4. **Should BANG! stay available at 9–10 seats?** I recommend keeping it, labeled as a Gambit extension.
