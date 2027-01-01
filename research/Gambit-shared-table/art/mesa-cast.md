# Last train west · Red Mesa Junction

[Public portrait atlas](../../../preview/themes/table-art/mesa-cast.webp) · 1254 × 1254 WebP · Four rows of four equal cells. Count from zero, left to right, top to bottom. For sprite placement use 400% background size and positions of 0%, 33⅓%, 66⅔% and 100% on both axes. A circular inset helps hide any subpixel seams.

The [QA mockup](../Gambit-QA.html) depicts eight example characters with symbols in brass frames. The [reference roster](../../../backend/variants/src/reference.rs) supplies sixteen public powers. This atlas covers all sixteen in the order of `FRONTIER`. The portrait should follow the public character ID, independently of the player's name, seat, health, equipment and team. [The deal](../../../backend/variants/src/duel.rs#L65) assigns Marshal, Deputy, Outlaw and Renegade separately. The public Marshal star belongs on a separate badge. None of the portraits wears that badge.

## Ability and art audit

Read the face and prop together. The ability text in the detail panel still supplies exact conditions, timing and numbers. All sixteen illustrations were visually checked against [the implemented effects](../../../backend/variants/src/duel.rs) and [the rules provided to players](../../../backend/variants/src/reference.rs#L136).

| Cell | Character ID | Rendered cue | Rule and interpretation |
| ---: | --- | --- | --- |
| 0 | `soldier` | Blue cap and hooped water barrel | Always has a cover check. A Heart covers one dodge. The barrel evokes the innate power, even without equipped gear. |
| 1 | `martyr` | Head bandage and heart card | Draw one card per health lost when surviving a hit. The heart symbolizes lost health. Any suit can be drawn. |
| 2 | `gambler` | Red diamond and two more cards | Show the second card drawn. Red earns a third draw. A diamond is an example, and a heart also qualifies. |
| 3 | `turncoat` | Rust-red coat turning to a turquoise lining | Warning shot and Sidestep can each serve as the other. The changing fabric represents that swap. Allegiance stays fixed. |
| 4 | `pickpocket` | Cheek bandage, cap and a card taken from a pocket | Each health lost can take a random hand card from the living attacker. Starts at three health, or four as Marshal. The bandage distinguishes this reaction from the Thief’s draw. |
| 5 | `thief` | Silver hair and a gloved hand concealing one card | May take the first draw at random from another player's hand. The glove and hidden card show the action, independent of damage. |
| 6 | `strategist` | Spectacles and three fanned card backs | Inspect three cards on the draw, keep two and return one to the top of the deck. |
| 7 | `fortune-teller` | Turquoise headwrap and a pair of sun and moon cards | Reveal two cards for a chance check and use the better result. The pair illustrates comparison. |
| 8 | `recluse` | Hooded traveler against distant bluffs | Others see the Recluse one step farther away. Starts at three health, or four as Marshal. |
| 9 | `scavenger` | Work goggles and one worn card lifted from a pile | May draw the top discard first when available. The loose stack distinguishes this source from a hand. |
| 10 | `sniper` | Brass spyglass reflecting the horizon | Sees everyone one step closer, down to distance one. This is innate distance reduction. |
| 11 | `survivor` | Green medicine bottle and two bandage-wrapped cards | Can spend two cards to restore one health, including during rescue. The bottle represents recovery, without requiring a Field kit. |
| 12 | `executioner` | Two matching brass cartridges | One Warning shot takes two dodges to avoid. The pair represents the defense cost. The shot itself still deals one damage. |
| 13 | `improviser` | Mechanic holding a lone card above an empty glove | When alive and empty-handed after an exchange, draw one card. The depicted diamond is illustrative. Any suit can be drawn. |
| 14 | `inheritor` | Sealed envelope and bundled papers | Take all the hand cards and equipped gear of a fallen player. |
| 15 | `gunslinger` | Wide-brimmed hat and two upright revolvers | May play any number of Warning shots during a turn. The guns convey repeat fire without imposing a limit of two. |

## Production record

Generated as one original sprite sheet with the built-in imagegen tool. Converted the full image to WebP at quality 85 with no cropping, overlays or changes to cell order. The illustrated cards and props are part of the character art. Use the game state for all counts and badges.

### Final prompt

```text
Generate a single square 1:1 professional game sprite atlas, sixteen original portrait busts in a mathematically precise 4 by 4 grid. Equal square tiles, four rows and four columns, edge to edge, no padding, no framing, no dividers, no lettering or text, no numbers, no watermarks. Each cell is a separate full bleed painting. Straight hard cuts at 25%, 50% and 75% of the square. No objects crossing the cuts. Zero blank pixels between images. Each individual face must be clearly centered in its own tile and big enough to work as a tiny circular avatar. Put the eyes in the upper middle of each tile, clothes and defining prop in its lower half. Single adult per tile. Very clear light and dark silhouettes, varied expressive faces.

A series of collectible narrative portraits from a fictional 1870s Southwestern railroad town, one illustrator's richly textured gouache and intaglio etching style, dramatic warm golden-hour highlights catching hair and cloth, dark espresso shadows, bold contour strokes, finely engraved hatching. Palette of burnt sienna, golden sandstone, saddle brown and dusty turquoise. Simple background skies and suggestions of desert bluffs or wooden storefronts, change the sky colors to complement each individual. Give each character a distinct silhouette, authentic fabrics, and a really legible prop. No sheriff or law stars, badges, insignia, masks obscuring faces, uniforms with ranks, visible injuries, real people or existing characters. No text including on playing cards, use illustrations or plain colored suits only.

Strict order, left to right:
Top row: broad-jawed veteran with a heavy mustache and plain blue forage cap peering out from behind a hooped wooden water barrel in foreground | stoic dark-haired woman with a white bandage around her forehead holding a single heart-suit card near her shoulder | smiling middle aged Black card player in a jaunty burgundy derby, showing a red diamond playing card with a pair behind it | sharp-faced auburn-haired woman in a half-turned two-tone reversible coat, flipping a brilliant turquoise lapel against rust red.
Second row: nimble adult blond pickpocket with a cheek bandage and flat cap, pulling a card from a pocket | elegant silver-haired woman with black lace gloves slipping a playing card into her sleeve, wry sideways look | bespectacled East Asian strategist with neat sideburns thoughtfully studying three fanned cards | dark curly-haired diviner wearing a turquoise silk headscarf and brass hoop earrings comparing two illustrated fortune cards, one lit by golden light.
Third row: solitary grizzled bearded rancher in thick hooded ochre shawl, distant ridges behind | weathered desert salvage woman wearing brass work goggles above her hair, lifting one worn card from a ragged pile | intent Black marksman peering through a brass spyglass toward the horizon, other eye visible | determined freckled redheaded frontier medic with hair braided, two cards tucked beneath a rolled bandage and a small green medicine vial.
Bottom row: imposing bald man with long handlebar mustache, black leather collar, holding two bright brass cartridges together | cheerful young adult woman mechanic in brown work apron and loose curls producing a playing card from an empty gloved palm | dignified elderly Black matriarch in a dark plum high collar holding a wax-sealed inheritance envelope and tied bundle of papers | confident lean cowboy in a dramatic wide-brimmed hat with two upright antique revolvers safely flanking his face, never aimed at viewer.

Check exactly sixteen individual square full-bleed paintings. Perfect square overall. No duplication.
```

## Later portraits

[Second atlas](../../../preview/themes/table-art/mesa-more.webp) · 800 × 800 WebP · Two rows of two equal cells. These four join the frontier at tables of more than sixteen.

| Cell | Character ID | Visible cue | Ability in Last train west |
| ---: | --- | --- | --- |
| 0 | `quartermaster` | Three fanned cards and stacked supplies | Draw three cards instead of two. |
| 1 | `medic` | A doctor’s bag with two green bottles | Field kits restore two health instead of one. |
| 2 | `undertaker` | A spade and a tall black hat | Draw two cards whenever another player falls. |
| 3 | `vigilante` | A double-barrelled shotgun | Play up to two Warning shots in a turn. |

Each portrait was generated on its own at 2048 × 2048 with Seedream 5.5, using [the first atlas](../../../preview/themes/table-art/mesa-cast.webp) as the style reference. They were cropped so the faces match the earlier scale, reduced to 400 × 400 cells and packed at WebP quality 85. The prompt for each was the template below with the character from the table.

```text
The reference is a sheet of sixteen portraits from one 1870s Southwestern railroad town. Paint ONE NEW person for the same series, a single full-bleed square portrait filling the whole canvas, not a grid. Match the reference exactly in style: bold dark contour ink, intaglio hatching and textured gouache, golden-hour side light, burnt sienna, saddle brown and dusty turquoise, sunset sky with sandstone bluffs behind. Same framing: close head and shoulders, face large and bright in the upper middle, one prop held beside the chest. New character: [character and prop]. No text, letters, numbers, border, star, badge or insignia. Original fictional adult, not any person in the reference.
```
