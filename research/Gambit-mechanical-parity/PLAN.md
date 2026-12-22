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

**Done**, except two Salem powers that need the card text from Stage 1.

| Format | Change |
| --- | --- |
| Werewolf, Ultimate | Any player can nominate during the day and another must second. After an acquittal the day goes on. Simultaneous nominations are an option. |
| Werewolf, Ultimate | When the Sheriff dies, the village elects a new one the next day. |
| Werewolf, Ultimate | As an option, the Wolves recruit a Minion on the first night. The recruit keeps their role and still reads as Good. |
| Salem | The Augur can put the whole deck in any order, with a shortcut that sends Night or the Conspiracy to the bottom. |
| BANG! | The Survivor may heal before a card is taken from their hand. |
| Avalon | As an option, the leader picks the quest. The fifth opens after two passes, and the fourth keeps its two-Fail rule. |

**Still waiting for Stage 1:** the Salvager’s losses are random, and the Twin Scribe’s bonus is automatic.

## Stage 5 · Second rulebook audit

**Done**, except Salem and BANG! card details that need Stage 1.

- Four independent reviews compared the rulebooks and code without this plan or earlier findings. Avalon was read from page images.
- Every confirmed rule error is fixed and has a regression test. The [report](REPORT.md#second-rulebook-audit) lists them.
- Guide descriptions were compared with the engine and corrected. Powers that had no test now have one.
- The full suite passed again on the corrected rules.

## Stage 6 · Play it with people

*Needs you and other players.*

Play at least one game of each format, plus eight-seat BANG! and Miller’s Hollow. Note anything confusing, slow or different from the tabletop game. I turn each confirmed problem into a test and a fix.

**Done when** you sign off parity. Then the server and web app can be released together, with your authorization, and version 1 freezes. Balance work and the 10,000-game comparisons start after that.

## Order

Stages 2 to 5 are done. Stage 1 can start whenever the photos arrive, and the Salvager and Twin Scribe changes wait for it. Stage 6 comes last.

## Decisions for you

1. **How far should Werewolf roles go?** Decided: the Witch, Thief and Cupid, and no further Ultimate roles for now.
2. **Should the Little Girl exist online?** Decided: no.
3. **Should Ultimate nominations be open or simultaneous?** Decided: open, with simultaneous as an option.
4. **Should BANG! stay available at 9–10 seats?** I recommend keeping it, labeled as a Gambit extension.
