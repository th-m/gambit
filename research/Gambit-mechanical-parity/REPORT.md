# Gambit mechanical parity · Report

[Comparison matrix](matrix.csv) · [Roadmap](ROADMAP.md) · [Verification](VERIFICATION.md) · [Completion plan](PLAN.md) · [Guide v11](../Gambit-ability-builder-v11/gambit-characters.html#formats)

All five formats now play by their reference games’ rules by default. The old behavior is kept as **Gambit classic**. Nothing has been deployed, and no balance tuning was done.

## Result

The matrix covers 125 character comparisons and 45 format rules.

| Outcome | Characters | Format rules |
| --- | --- | --- |
| Fixed | 47 | 37 |
| Already matched | 5 | 2 |
| Intentional adaptation | 64 | 3 |
| Provisional, source not confirmed | 8 | 3 |
| Unsupported | 1 | 0 |

Most of the 64 adaptations are loose thematic pairings from the earlier study. Those characters keep their own Gambit powers.

## The two reported draws

- **Salem, seed 894520007.** Only a living Nightbinder could strike, evidence needed a strike, and a hearing needed evidence. Once the Nightbinder died, the game could not end. The night kill now belongs to every current Witch.
- **BANG!, seed 894520001 at seven and eight seats.** Players took one card per turn under a 15-round cap, and the Renegade did not count toward victory. The reference rules use full turns and health, and require every Outlaw and Renegade to fall.

Both seeds still reproduce the draw under Gambit classic and reach a winner under reference rules.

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

- How many copies of each card the Salem and BANG! decks hold, and the BANG! suits. The totals of 59 and 80 are confirmed.
- Eight Salem character powers. I could not find their official card text.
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
- Sheriffs are elected by most votes in both editions, where Ultimate nominates and votes as it does by day. A tie waits until the next day.
- Witches and Wolves always vote in two rounds, which hides whether they agreed. Salem Witches who are still split get one of their own choices at random.
- The BANG! Survivor is asked at each moment where healing could matter, rather than at any time.
- BANG! at 9–10 seats extends the published ratio, as no such game is published.

### Known limits

- **Night timing.** Secret steps now look the same from outside, except for how long people take to answer. The night waits for every living player or the timer.
- **Automatic players are simple.** They favor Evil heavily in some formats. Those rates say nothing about balance between people.
- An unattended BANG! room can reach the 100-round safety stop. It is reported as stalled.
- The server and web app must be released together. An older server ignores the ruleset and would play classic.

## Next

The [completion plan](PLAN.md) covers every remaining difference and lists four decisions for you.
