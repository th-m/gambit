# Illustrated card atlas and rules review

All 37 entries in the two [preset decks](../../../preview/variant-defaults.json) have a distinct illustration. I compared the hand, active effects and action panels in the [QA mockups](../Gambit-QA.html) with the [component's card descriptions](../../../preview/table-art.tsx) and the game engine. The compact hand and action dialog share a motif for each effect. Card names, descriptions and availability remain live UI text. The sheets contain no player names, teams or private identities.

## Reading the sheets

Both original sheets were generated with the built-in imagegen tool, visually checked cell by cell, and encoded as 1254 × 1254 WebP files using cwebp at quality 82. Slots are zero-based and read left to right, then top to bottom. The numeric suffix in an effect key is the card power. Map by effect and power rather than the translated title or the position of a card in a shuffled hand.

| File | Grid | Column boundaries in pixels | Row boundaries in pixels |
| --- | --- | --- | --- |
| [Wick Hollow](../../../preview/themes/table-art/wick-cards.webp) | 4 × 4 | 0, 313, 627, 940, 1254 | 0, 313, 626, 939, 1254 |
| [Red Mesa Junction](../../../preview/themes/table-art/mesa-cards.webp) | 5 × 5 | 0, 251, 501, 751, 1003, 1254 | 0, 251, 501, 751, 985, 1254 |

The last two rows of Red Mesa differ slightly in height. Use the measured boundaries above to avoid showing part of a neighboring tile. Keep the central artwork square in short, wide card headers.

## The Inquest · Wick Hollow

[Trial rules](../../../backend/variants/src/tryal.rs) govern targeting, pressure, the draw sequence and night. [The public view](../../../backend/variants/src/table.rs) controls whether the source of an effect is shown. [Character powers](../../../backend/variants/src/reference.rs) modify some effects.

| Slot | Card | Effect | Motif | Verified behavior |
| --- | --- | --- | --- | --- |
| 0 | Whispered suspicion | accuse:1 | Quill and ink | Add one accusation point against another player. |
| 1 | Sworn evidence | accuse:3 | Balance scales | Add three points. A Barrister counts this as one. |
| 2 | Star witness | accuse:7 | Star on a ledger | Add seven points. A higher threshold can still prevent a reveal. |
| 3 | Alibi | alibi | Green-sealed scroll | Remove whole accusation cards worth up to three printed points from another player. An Examiner can instead play it as seven accusations. |
| 4 | Bonfire | arson | Burning cards | Discard another hand. A Salvager loses only half, rounded down. |
| 5 | Lifted ward | curse | Shattered shield | Remove one attachment such as Black Cat or Safe house. Stocks and accusations are separate. |
| 6 | Forced gift | robbery | Tied parcel | Give another player's entire hand to a third player. |
| 7 | Shifted blame | scapegoat | Arrows around a letter | Move another player's accusations, Stocks and attachments to a third player. Discard duplicate attachments. |
| 8 | Stocks | stocks | Wooden stocks | The target skips one turn per Stocks card. |
| 9 | Safe house | asylum | Lit cottage | Protect the holder from the Witches at night. |
| 10 | Bound fates | matchmaker | Tied hearts | When a holder dies, the other usually dies too. Unbound can survive their partner. The bond cannot eliminate both sides together. |
| 11 | Good standing | piety | White steeple | Double the accusation threshold after character adjustments. |
| 12 | Black Cat | cat | Amber-eyed cat | When Conspiracy is drawn, the drawer exposes one of the holder's hidden trials. Unbound ignores this. Opening votes stay anonymous. |
| 13 | Conspiracy | conspiracy | Eye above cards | Resolve the Black Cat first. If play continues, each living player takes a hidden trial card from the player on their left. |
| 14 | Night | night | Moon above trees | Interrupt the draw. Players may reveal a safe trial for protection while the Witches choose a victim. |
| 15 | Reserve | — | Oak-leaf card back | Decorative trial back only. |

### Inquest findings

- A card in hand and a card in play can have different effects. [The public effect serializer](../../../backend/variants/src/table.rs) changes an Examiner's offensive Alibi to `accuse` with power 7. Use the star ledger when it is testimony, retaining its displayed card name.
- Stocks affects the target. Lifted ward can remove an attachment only. Shifted blame moves beneficial attachments too. Good standing doubles the threshold. These distinctions matter when choosing a target.
- The Black Cat reveal happens before trial cards change hands. Night and Conspiracy resolve on draw. Their illustrations are available for event summaries or deck inspection even though they do not normally stay in a hand.

## Last train west · Red Mesa Junction

[The duel engine](../../../backend/variants/src/duel.rs) controls distances, equipment, responses, healing and chance checks. [Character abilities](../../../backend/variants/src/reference.rs) can override the usual card limits.

| Slot | Card | Effect | Motif | Verified behavior |
| --- | --- | --- | --- | --- |
| 0 | Warning shot | attack | Single brass bullet | Fire at a player in range. An unanswered shot costs one health. Executioner's target needs two dodges. |
| 1 | Sidestep | shield | Skidding boots | Supply one dodge against a shot. A Turncoat can exchange the attack and dodge roles. |
| 2 | Field kit | heal | Medical bag | Restore one health with at least three players alive. Can also rescue a fatal hit under that condition. |
| 3 | House round | saloon | Clinking mugs | Every living player recovers one health up to their maximum, even at two players. |
| 4 | Supply cache | draw:2 | Crate | Draw two cards. |
| 5 | Payroll | draw:3 | Coin pouch | Draw three cards. |
| 6 | Trading post | store | Shop awning | Reveal a card per living player. The acting player chooses first, then each other player picks in turn. |
| 7 | Quick hands | panic | Glove taking a card | At distance one, take chosen gear or a random hand card. |
| 8 | Sabotage | strip | Split wagon wheel | At any distance, discard another player's chosen gear or random hand card. |
| 9 | Crossfire | gatling | Crossing bullet trails | Everyone else must dodge or lose one health. |
| 10 | Ambush | raid | Arrows over a cactus | Everyone else must spend an attack card or lose one health. |
| 11 | Standoff | duel | Crossed revolvers | The target answers first. Trade attack cards until someone declines and loses one health. |
| 12 | Swift horse | mustang | Running horse | Other players see you one step farther away. |
| 13 | Spyglass | scope | Brass telescope | You see others one step closer, to a minimum distance of one. |
| 14 | Water barrel | barrel | Splashing oak barrel | Draw for optional cover against a shot. A heart supplies one dodge. |
| 15 | Holding cell | jail | Locked bars | Target someone other than the Marshal. At the start of their turn, they need a heart to avoid losing that turn. |
| 16 | Lit fuse | dynamite | Burning fuse | At the start of a turn, a 2–9 of spades costs three health. Otherwise pass the fuse to the next living player. |
| 17 | Rapid pistol | volcanic | Small pistol and speed arcs | Equip range one and remove the number limit on Warning shots. Shots still require cards. |
| 18 | Long revolver | reach:2 | Silver revolver | Replace the equipped weapon with range two. |
| 19 | Saddle rifle | reach:3 | Rifle with a sling | Replace the equipped weapon with range three. |
| 20 | Cavalry carbine | reach:4 | Carbine and red pennant | Replace the equipped weapon with range four. |
| 21 | Long sight | reach:5 | Scoped rifle | Replace the equipped weapon with range five. |
| 22 | Reserve | — | Turquoise card back | Decorative deck back. |
| 23 | Reserve | — | Spur | Decorative western detail. |
| 24 | Reserve | — | Locomotive | Decorative setting detail. |

### Red Mesa findings

- The hand mockup's “Heal 1 with at least 3 alive” is accurate. At two players, Field kit can still be played but restores nothing. House round still works.
- Distinguish the dodge required by Crossfire from the attack required by Ambush. A Water barrel and a Holding cell check for hearts. The fuse checks for 2–9 of spades. The Fortune Teller may use the better of two draws for each check.
- Quick hands keeps a card at distance one. Sabotage discards at any distance. For both cards the player chooses equipment explicitly and takes a hand card blindly.

## Generation prompts

### Wick Hollow

```text
Generate one original illustrated tabletop game sprite atlas. Strictly square output, absolute orthographic view of a flat 2D grid of EXACTLY equal square cells covering 100% of the canvas right to the edges. No gutters, no frames, no border lines, no external margins, no rounded corners, no type, no letters, no numerals, no labels, no UI. It is a source texture for an artist, never a photo of physical cards. Every cell has one large bright iconic object or small coherent vignette floating in its own dark, softly illuminated field. Each object centered precisely in the middle of its cell, fitted within its central 70%, clear negative space near all edges. Dark edges between motifs, no overlap between cells. Premium vintage hand-cut woodblock engravings painted in richly colored gouache, expressive bold carved strokes, cross-hatched shadows, antique cream highlights, dramatic strong silhouettes legible as small game icons. No human faces. No brand imagery.
The Inquest, a mysterious colonial coastal township at night. EXACTLY 4 columns by 4 rows, 16 square illustrations. Each column occupies 25% of the image width. Each row occupies 25% of the image height. Deep pine-green and dark blue-green backgrounds, amber candlelight, luminous silver and muted crimson, fine radiating hatch marks in each glow.
Follow this order from left to right.
Top row: single pale feather quill tipping into dark ink | bronze balance scales with two pans on a russet glow | brilliant golden eight-point star on a closed evidence ledger | unfurling pale parchment scroll with emerald wax seal.
Second row: blazing orange bonfire of cards | cracked silver shield breaking apart in violet sparks | tied parcel wrapped in ochre cloth with a ribbon bow | two opposing copper and white hooked arrows around a folded note.
Third row: old wooden stocks with a central round hole on posts | timber cottage with warm window lights sheltered by tall trees | two red hearts bound together with silver cord | glowing white church steeple with arched amber windows.
Bottom row: very distinct black cat bust with bright amber eyes and teal rim light | wide open silver eye hovering over a fan of dark face-down cards | crescent moon and tiny stars above bare treetops | the back of one upright dark trial card embossed with subtle gold oak sprig.
Keep all 16 images separate with equal spacing, strictly 4 across and 4 down.
```

### Red Mesa Junction

```text
Generate one original illustrated tabletop game sprite atlas. Strictly square output, absolute orthographic view of a flat 2D grid of EXACTLY equal square cells covering 100% of the canvas right to the edges. No gutters, no frames, no border lines, no external margins, no rounded corners, no type, no letters, no numerals, no labels, no UI. It is a source texture for an artist, never a photo of physical cards. Every cell has one large bright iconic object or small coherent vignette floating in its own dark, softly illuminated field. Each object centered precisely in the middle of its cell, fitted within its central 70%, clear negative space near all edges. Dark edges between motifs, no overlap between cells. Premium vintage hand-cut woodblock engravings painted in richly colored gouache, expressive bold carved strokes, cross-hatched shadows, antique cream highlights, dramatic strong silhouettes legible as small game icons. No human faces. No brand imagery.
Last Train West, a sunset railroad outpost in the high desert. EXACTLY 5 columns by 5 rows, 25 square illustrations. Each column occupies 20% of the image width. Each row occupies 20% of the image height. Deep espresso-brown, inky sunset red and dark turquoise backgrounds. Copper, ochre, turquoise-blue shadows, strong glowing highlights and little etched sunburst rays.
Each line describes ONE row of exactly FIVE motifs, left to right. Keep each cell independent.
Top row: flying brass bullet trailing a fiery streak | pair of cowboy boots skidding sideways in a dust cloud | turquoise medical satchel with cream plus symbol | two frothing mugs toasting together | lidded wooden supply crate with rope handles.
Second row: overflowing tied money pouch with gold coins | small western trading post storefront with striped awning | leather gloved hand snatching a blue-backed card | hatchet splitting a wooden wagon wheel | crossed fiery bullet trails sparking in an X.
Third row: cactus against ambush sunset with arrows flying over the horizon | two crossed silver revolvers for a duel | galloping chestnut horse | brass collapsible spyglass with a turquoise lens | upright oak water barrel with steel hoops and splash.
Fourth row: iron jail bars with a big brass lock | red dynamite sticks bound together with sparking fuse | compact bronze pistol in profile with arcing speed marks | long-barreled silver revolver with ivory handle | long wooden saddle rifle slanting up to the right with leather sling.
Bottom row: short brass cavalry carbine slanting up to the left with red cavalry pennant | dark long-range rifle with prominent telescopic sight slanting up to the right | ornate turquoise-backed playing card | a spurred boot heel in close-up | old steam locomotive engine approaching from front.
Make all 25 illustrations in a perfectly even 5 across and 5 down matrix.
```
