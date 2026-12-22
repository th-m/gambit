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

**Done.** The new roles are supporting roles, so the 100 characters keep their powers. No preset deals them. A host adds them to a lineup.

| Printed role | In Gambit | How it plays |
| --- | --- | --- |
| Witch | Hedge Witch | Learns the victim each night. One cure and one poison per game, both allowed on one night. The Guardian stops poison too. |
| Thief | Changeling | Two Villagers join the deck and two cards are set aside. The Changeling sees those two and may become one, or must if both are Wolves. |
| Cupid | Cupid | A dealt role that links the Lovers. The earlier Lovers option is gone. |
| Little Girl | – | Left out by your decision. |

- **Missing cards stay secret.** Any role can be set aside, including the Changeling. Its night step still opens, so nobody learns that it is missing.
- **Allies meet after the swap.** Otherwise the Wolves would know that a new packmate had been the Changeling.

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

Stages 2 and 3 are done. Stage 1 can start whenever the photos arrive, and Stage 4 is next. The Salvager and Twin Scribe changes in Stage 4 wait for Stage 1. Stages 5 and 6 come last.

## Decisions for you

1. **How far should Werewolf roles go?** Decided: the Witch, Thief and Cupid, and no further Ultimate roles for now.
2. **Should the Little Girl exist online?** Decided: no.
3. **Should Ultimate nominations be open or simultaneous?** I recommend open, to match the rulebook. It makes days longer, so keep simultaneous as a faster option.
4. **Should BANG! stay available at 9–10 seats?** I recommend keeping it, labeled as a Gambit extension.
