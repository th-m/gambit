# The Inquest · Wick Hollow

[Portrait atlas](../../../preview/themes/table-art/wick-cast.webp) · [Design reference](../Gambit-QA.html)

The 4 × 4 atlas follows the fifteen public character IDs in [TOWN](../../../backend/variants/src/reference.rs) in reading order. The last square is an unassigned civilian. The character is public even when the person’s trial cards are hidden. Choose the portrait from the public character ID alone. A secret identity, another player’s clue, a trial reveal or the ability Echo currently copies must never change the portrait.

I checked the painted cells against the [meeting house rules](../../../backend/variants/src/tryal.rs), the [default deck](../../../preview/variant-defaults.json) and the [hearing test cases](../../../backend/variants/tests/parity_salem.rs). The eight characters in the QA example are a sample of the full roster. The Barrister carries scales and the Magistrate carries a gavel, keeping the mockup’s distinction between defense and accusation.

## Portraits and powers

| Slot | Character ID | Visible cue | Ability in The Inquest |
| --- | --- | --- | --- |
| 01 | `deflector` | Papers glance off a bronze buckler | When your accusation reveals a trial card, clear the accusations against you too. |
| 02 | `inkreader` | Dark pen and an ink-stained book | When you choose Draw two, take one extra card per revealed trial card of your own. |
| 03 | `barrister` | Court bands and scales | Each Sworn evidence against you counts for one point instead of three. This is automatic. A seven-point card still counts for seven. |
| 04 | `twin-scribe` | Two matching white quills | If both cards you draw are accusations, show them and draw one more. |
| 05 | `stonewall` | Mason’s trowel against a stone wall | The base threshold for revealing your trial card rises from seven to eight. |
| 06 | `estate-keeper` | Brass keys for an estate | When someone dies, take up to three cards from their hand. |
| 07 | `echo` | Listening trumpet | Borrow the nearest living right-hand neighbor’s power. The neighbor can change during play. |
| 08 | `unbound` | A chain pulled apart | Ignore the Black Cat’s reveal and survive the death of a linked player. Your own death still affects them. |
| 09 | `gallery-clerk` | A single slip in a court register | Draw one card when accusations reveal another player’s trial card. |
| 10 | `recycler` | Two stitched cards | Twice per game, recover two eligible discarded cards. Night and Conspiracy are excluded. |
| 11 | `salvager` | Scorched papers rescued from a fire | A Bonfire costs half your hand, rounding the loss down. |
| 12 | `magistrate` | Gavel and judicial ruff | Your accusation can trigger a reveal one point sooner, or two sooner against Good standing. |
| 13 | `augur` | A fan of face-down cards | Once per game, privately inspect and reorder the deck. |
| 14 | `examiner` | Lens and document | You may play an Alibi as seven accusation points. |
| 15 | `sanctuary` | A flame sheltered under an arch | Once per game, choose safety at night without revealing a trial card. |
| 16 | `townsperson` | Plain yellow head scarf | Neutral spare. No role, power or fallback for a hidden seat. |

All sixteen cells matched the requested order. The Echo’s trumpet represents borrowing a neighbor’s power. It confers no private knowledge. The mockup’s eight seats include both a Recycler and an Augur. The stitched pair and the fan of cards distinguish recovering discards from reordering the deck.

## Generation record

The built-in imagegen tool generated the atlas in a single call. WebP encoding preserved its full 1254 × 1254 dimensions. Each cell spans one quarter of both axes. The fractional pixel at a quarter boundary is intentional.

<details>
<summary>Final prompt</summary>

```text
Generate one original square illustrated character sprite atlas for the game Wick Hollow. Make the entire canvas a strict edge-to-edge grid of exactly sixteen equal square portraits, 4 columns by 4 rows. Hard cuts EXACTLY at 25%, 50%, 75% across both axes. No gutters, borders, outlines between cells, frames, medallions, labels, type, numbers, letters, sigils or watermarks. No shared scene. Full bleed right to each edge. Never let props overlap neighboring cells.

Art direction: lavish 17th-century North Atlantic village courthouse ensemble, illustrated in arresting bold intaglio woodcut linework over painterly gouache blocks. Antique book plate quality. Large readable forms and a beautifully distinct, human face at the center of every tile. Cohesive palette of midnight forest teal shadows, muted green-blue, ivory collars, weathered umber and luminous warm amber edge light with sparing russet. Faces must read brightly against a quiet dark background in a tiny circular crop. Each square shows a unique adult head and shoulders with eyes at 42% height, one clear signature prop raised beside their cheek or tucked close to their chest, varied expressions and head turns. The props identify civilian occupations. No signaling of guilt, faction or secret allegiance, no magic, no stars or badges, no pointed hats, no animals, no villains, no skulls, no words even on papers. Original fictional characters only.

Preserve this exact order left to right.
TOP ROW:
A. Strong Black woman protecting herself with a polished, round bronze buckler deflecting loose blank papers.
B. Thoughtful slim redheaded young adult male ink reader with a dark feather pen and an opened, ink-spattered parchment.
C. Stern middle-aged South Asian woman barrister with white folded court bands, holding a miniature brass balance scale.
D. Young freckled woman with long brown plaits, displaying a matched pair of tall white quill pens together.
SECOND ROW:
A. Stocky grey-bearded stonemason in canvas cap with a masonry trowel beside a chunky block wall.
B. Elderly Black lady estate custodian in a rich burgundy shawl with a ring of three antique brass keys.
C. Curly-haired young adult man with a brass listening trumpet held to his ear, leaning right, listening intently.
D. Determined East Asian woman in a deep green coat, two parts of a snapped iron chain hanging loose across her chest.
THIRD ROW:
A. Elderly, bespectacled bald clerk with a heavy dark red court register, one cream slip peeking out of its pages.
B. Middle-aged brunette woman in folded linen work bonnet with two visibly mended, creased parchment cards in one hand.
C. Rugged, soot-smudged Black man in a heavy leather apron protecting a bundle of half-scorched papers, glowing embers at the edges.
D. Silver-haired woman magistrate in dark velvet judicial robes and a white ruff, holding a pronounced wood gavel near her face.
BOTTOM ROW:
A. Long-haired elderly man with round amber spectacles, gazing down on an elegant fan of many teal cards with embossed gold backs.
B. Sharp middle-aged woman investigator, auburn curls, inspecting an ivory document with an unmistakable round brass magnifying lens.
C. Clean-shaven dark-skinned young adult man with a thick wool mantle, hand sheltering a single glowing candle beneath a stone arch.
D. Unassuming cheerful middle-aged village woman with a mustard-yellow head scarf and a simple linen blouse, no special tools.
Exactly sixteen individual portraits on one square canvas. High craft, dignified faces, bold silhouette and warm readable prop for each adult.
```

</details>

## Later portraits

[Second atlas](../../../preview/themes/table-art/wick-more.webp) · 1200 × 1200 WebP · Three rows of three equal cells, the last four empty. These five join the town at tables of more than fifteen. The Quartermaster, Pickpocket and Improviser also live in Red Mesa as different people with different powers.

| Cell | Character ID | Visible cue | Ability in The Inquest |
| ---: | --- | --- | --- |
| 0 | `quartermaster` | Two cards lifted from a supply crate | Start the game with two extra cards. |
| 1 | `locksmith` | A pick in an open padlock | Slip out of the Stocks. |
| 2 | `advocate` | A raised palm and a ribboned statement | Alibis clear up to six accusations instead of three. |
| 3 | `pickpocket` | One card slid from a purse | Take a random card when revealing a trial card of a player who survives. |
| 4 | `improviser` | An emptied satchel and two cards | End a turn with an empty hand to draw two. |

Each portrait was generated on its own at 2048 × 2048 with Seedream 5.5, using [the first atlas](../../../preview/themes/table-art/wick-cast.webp) as the style reference. They were cropped so the faces match the earlier scale, reduced to 400 × 400 cells and packed at WebP quality 85. The prompt for each was the template below with the character from the table.

```text
The reference is a sheet of sixteen portraits from one 17th-century North Atlantic town. Paint ONE NEW person for the same series, a single full-bleed square portrait filling the whole canvas, not a grid. Match the reference exactly in style: bold intaglio woodcut ink linework and fine engraved hatching over painterly gouache blocks, plain dark forest-teal brushed background, ivory and umber cloth, warm amber light from one side. Same framing: close head and shoulders, face large and bright in the upper middle, one prop held beside the chest. New character: [character and prop]. No text, letters, numbers, border, star, badge or insignia. Original fictional adult, not any person in the reference.
```
