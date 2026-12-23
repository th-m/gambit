# Gambit mechanical parity · Report

[Comparison matrix](matrix.csv) · [Roadmap](ROADMAP.md) · [Verification](VERIFICATION.md) · [Completion plan](PLAN.md) · [Guide v11](../Gambit-ability-builder-v11/gambit-characters.html#formats)

All five formats now play by their reference games’ rules by default. The old behavior is kept as **Gambit classic**. They run on the preview website. Production has not been deployed, and no balance tuning was done.

## Result

The matrix covers 125 character comparisons and 55 format rules.

| Outcome | Characters | Format rules |
| --- | --- | --- |
| Fixed | 54 | 48 |
| Already matched | 4 | 2 |
| Intentional adaptation | 64 | 3 |
| Provisional | 2 | 2 |
| Unsupported | 1 | 0 |

Most of the 64 adaptations are loose thematic pairings from the earlier study. Those characters keep their own Gambit powers.

## The two reported draws

- **Salem, seed 894520007.** Only a living Nightbinder could strike, evidence needed a strike, and a hearing needed evidence. Once the Nightbinder died, the game could not end. The night kill now belongs to every current Witch.
- **BANG!, seed 894520001 at seven and eight seats.** Players took one card per turn under a 15-round cap, and the Renegade did not count toward victory. The reference rules use full turns and health, and require every Outlaw and Renegade to fall.

Both seeds still reproduce the draw under Gambit classic and reach a winner under reference rules.

## Second rulebook audit

Four independent reviews compared the rulebooks, code and guide text without seeing the plan or earlier findings. I checked each rule finding against its source, then fixed the errors with regression tests.

| Format | Corrected |
| --- | --- |
| Werewolf | Night deaths settle together, so a dying Hunter or Sheriff cannot pick someone already poisoned. Miller’s Seer sees the card. The table no longer hears that a protection worked. Ultimate elects its Sheriff by nomination, second and majority. Wolf parity cannot be set in Miller’s Hollow. |
| Salem | A confession that ends the game does so before the night kill. |
| BANG! | A barrel check is optional. A Field kit can be played even when it heals nothing. The discards are reshuffled as soon as the draw pile is empty. |
| Avalon | An Oracle without a Seer no longer learns a Good player. A Phantom without an Oracle no longer gets a message to send. The captain keeps the title until the crew returns. |
| Secret Hitler | No rule errors. |
| Gambit’s own powers | The Last Witness counts the order that ends the game. The Second Chair inherits what the Seer learned. |
| All formats | Long games no longer push out what players learned at the deal. |

Many descriptions promised too much, left out a limit or described another format. They now match the engine under reference rules. Classic wording is unchanged.

## How it works

- `Config.rules` selects the ruleset. A missing value means classic, so old saves, rooms and recordings keep their behavior.
- In Salem and BANG!, the secret identity is separate from the public character.
- Automatic player choices live in `policy.rs`, apart from the rules.

## Decisions you made

Reference rules are the default. Salem uses trial cards. Werewolf defaults to Ultimate Werewolf, with Miller’s Hollow selectable. It gained the Witch, Thief and Cupid, without the Little Girl. BANG! has two Renegades at eight seats. Ultimate Werewolf uses open nominations.

## Remaining differences

### Not built

- Werewolf’s Little Girl, left out by your decision. The role relies on physical peeking.

### Not confirmed

- **Which Salem edition to follow.** Two characters and one card differ between the older standard game and Deluxe. Gambit has the Deluxe versions of all three, with the standard edition’s deck.

| In Gambit | Older standard game | Deluxe, as Gambit plays it |
| --- | --- | --- |
| Inkreader | When their accusation triggers a trial, may draw two cards first | Draws one extra card for each of their own revealed trial cards |
| Salvager | Bonfire and Forced gift do nothing to them | Loses half a hand to Bonfire |
| Good standing (Piety) | No accusations can be played on the holder | Twice the accusations are needed |

- Miller’s Hollow wolf counts below eight players. The booklet’s table starts at eight, and Gambit deals one Wolf at 5–7 seats.

### Named differently

Three supporting roles were added for Werewolf. Two printed names were already taken in Gambit, by Salem’s Witches and by Gambit’s own Thief.

| Printed role | In Gambit | Available in |
| --- | --- | --- |
| Witch | Hedge Witch | Both editions |
| Thief | Changeling | Miller’s Hollow, with at least two Wolves in the lineup |
| Cupid | Cupid | Both editions. Replaces the earlier Lovers option |

### Adapted for online play

- The Changeling needs two Wolves in the lineup. With one, that Wolf could be set aside and nobody would hunt.
- Ultimate Werewolf sets a time limit for each day. Gambit gives each player one nomination a day instead. The day ends when nobody else wants to nominate.
- Miller’s Hollow elects its Sheriff by most votes, and so does Ultimate when nominations are simultaneous. A tie waits until the next day.
- Miller’s Hollow players may abstain, and the Guardian and Seer may pass, so an absent player never stalls the table.
- Hosts may build any lineup with both sides present, even one the rulebook’s table would not deal.
- The Saboteur’s extra Fail is a Gambit house rule. It is off by default.
- The optional choice of two Town Hall cards in Salem is not offered.
- Witches and Wolves always vote in two rounds, which hides whether they agreed. Salem Witches who are still split get one of their own choices at random.
- The BANG! Survivor is asked at each moment where healing could matter, rather than at any time.
- BANG! at 9–10 seats extends the published ratio, as no such game is published.

### Rulebooks leave open

Gambit picks one reading for each of these.

- **Werewolf:** a Minion does not count as a Wolf for parity. The Sheriff’s extra vote counts toward the majority without raising it. A Hunter who dies of poison or grief still shoots. A table with nobody left is a draw.
- **BANG!:** the Improviser draws once an exchange ends. The official FAQ confirms this for a duel only. An Outlaw who dies in their own duel pays no bounty.
- **Secret Hitler:** a captain cannot execute themself.
- **Salem:** where printings differ, Gambit follows the 15th.

### Known limits

- **Night timing.** Secret steps now look the same from outside, except for how long people take to answer. The night waits for every living player or the timer.
- **Automatic players are simple.** They favor Evil heavily in some formats. Those rates say nothing about balance between people.
- An unattended BANG! room can reach the 100-round safety stop. It is reported as stalled.
- The server and web app must be released together. An older server ignores the ruleset and would play classic.

## Card sources

- **Secret Hitler powers:** all three boards match [a page that cites the publisher’s print-and-play boards](https://www.kingpandagames.com/secret-hitler-player-count/) and [an independent rules page](https://service-rat.com/secret-hitler-rules).
- **BANG! deck:** all 80 cards match the [publisher’s card list](https://bang.dvgiochi.com/cardslist.php?id=1&lang=en) by name, suit and value. The page names no edition.
- **Salem deck:** each count matches a list from a fan-run game, read only as search excerpts. It agrees with a community wiki’s totals by color, also read as excerpts. No publisher list was found.
- **Salem characters:** six powers match the publisher’s [German](https://www.facadegames.com/files/rulebooks/salem-1692-rulebook-german.docx) and [French](https://www.facadegames.com/files/rulebooks/salem-1692-rulebook-french.docx) card translations. Neither names its edition, and their wording is older than the 15th printing’s.

## Next

Choose a Salem edition, then play each format with people. The [completion plan](PLAN.md) has the details.
