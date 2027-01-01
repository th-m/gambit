# Gambit art and ability audit

Use the [55-screen design reference](../Gambit-QA.html) to compare the six presets. The examples show one deal at a time. For the complete cast, use the links in the table. Each row in the linked audits pairs a visual cue with the rule that gives it meaning.

## Review by preset

| Preset | Theme | What to look for | Cast and rules |
| --- | --- | --- | --- |
| Classic Gambit | Secret Agents | All 11 agent portraits stay in setup, private views and permitted reveals. A crown shows the leader. | [Agents](agents-and-crew.md) |
| The silent crew | Dead Air | All 11 crew portraits are available. The default roster uses Seer, Assassin, Villager and Minion. The Saboteur shown in the design is optional. | [Crew](agents-and-crew.md) |
| Orders under seal | The Velvet Court | 11 masks plus a crowned Usurper. The active Captain and Deputy have independent badges. Open and Quiet orders have different wax seals. | [Court](court-and-bay.md) |
| The midnight watch | Bramble Bay | 11 village portraits plus Wolf, Hunter, Hedge Witch, Cupid and Changeling. A six-point badge identifies the elected Sheriff. | [Village](court-and-bay.md) |
| The inquest | Wick Hollow | 20 public portraits stay fixed through trial changes. The private identity sits beside the public ability in the opening. | [Town](wick-cast.md) · [15 cards](cards.md#the-inquest--wick-hollow) |
| Last train west | Red Mesa Junction | 20 public portraits describe powers. The Marshal’s five-point star identifies a public office. The remaining allegiances stay private during play. | [Frontier](mesa-cast.md) · [22 cards](cards.md#last-train-west--red-mesa-junction) |

For custom lineups, see [all 109 character symbols](catalog.md). The symbol is a cue. Check the ability text for the current game when a role appears in multiple presets. The [character renderer](../../../preview/character-art.tsx) uses the preset and character ID to select an illustration.

## Checks that matter during play

- **One character, different powers.** The Soldier in Classic has no extra action. In Red Mesa the barrel represents a built-in cover check. The Gunslinger's two revolvers mean repeated fire, while the Executioner's two cartridges mean a single shot requires two dodges.
- **Automatic or chosen.** The Barrister's scales correspond to an automatic reduction of Sworn evidence from three points to one. The Examiner's lens marks the option to play an Alibi as seven accusation points. A changed effect uses the illustration for the effect in play.
- **Public versus private.** A new allegiance must leave the public town or frontier portrait unchanged. A possible role or a side-only clue must leave individual identities ambiguous. A player with no public character has a name and any public badges. A revealed identity can appear when the rules publish it. Sheets are preloaded by preset so a private deal does not determine which image files are requested.
- **Public votes and private outcomes.** [Hands](../../../preview/ballot-art.tsx) record approval and rejection by player. The shield and skull record anonymous execution and sabotage totals. The same shapes appear on the mission track and action buttons.
- **Small icons.** [Offices and trial faces](../../../preview/office-art.tsx) retain distinct outlines. A turned trial shows a hat, a star or a checked shield. A hidden trial shows its back. Counts and explanations come from the [player and mission panels](../../../preview/table-details.tsx).
- **Card variants.** The [card renderer](../../../preview/table-art.tsx) distinguishes accusation values 1, 3 and 7, draw counts 2 and 3, and weapon ranges 2 through 5. Hand cards, the action panel and attached effects share their underlying illustration.

## Artwork and prompts

Seven original WebP sheets contain 93 assigned pictures. The remaining nine cells are unused. The [sheet map](../../../preview/illustrations.tsx) contains the exact crop positions. The [checksums](../../../preview/themes/checksums.json) cover the runtime files.

| Runtime sheet | Assigned pictures | Generation record |
| --- | ---: | --- |
| [Wick Hollow cast](../../../preview/themes/table-art/wick-cast.webp) | 15 | [Portrait prompt](wick-cast.md#generation-record) |
| [Red Mesa cast](../../../preview/themes/table-art/mesa-cast.webp) | 16 | [Portrait prompt](mesa-cast.md#final-prompt) |
| [Wick Hollow, seats past fifteen](../../../preview/themes/table-art/wick-more.webp) | 5 | [Later portraits](wick-cast.md#later-portraits) |
| [Red Mesa, seats past sixteen](../../../preview/themes/table-art/mesa-more.webp) | 4 | [Later portraits](mesa-cast.md#later-portraits) |
| [Wick Hollow deck](../../../preview/themes/table-art/wick-cards.webp) | 15 | [Card prompt](cards.md#wick-hollow) |
| [Red Mesa deck](../../../preview/themes/table-art/mesa-cards.webp) | 22 | [Card prompt](cards.md#red-mesa-junction) |
| [Identities and orders](../../../preview/themes/table-art/identities.webp) | 16 | [Shared sheet prompt](#shared-sheet-prompt) |

### Identities and orders

Read each row from left to right. These are zero-based positions in the shared 4 × 4 painting. A separate trial or office icon carries public state at small sizes.

| Positions | First | Second | Third | Fourth |
| --- | --- | --- | --- | --- |
| 0–3 | Wolf · fishing coat and moon | Hunter · badger with bow | Hedge Witch · two potions | Cupid · heart arrow |
| 4–7 | Changeling · two masks | Usurper · tilted crown | Open · sun seal | Quiet · crescent seal |
| 8–11 | Witch · pointed hat | Townsperson · lantern | Constable · shield | Black Cat · anonymous opening vote |
| 12–15 | Marshal · gold star | Deputy · silver shield | Outlaw · red bandana | Renegade · lone rider |

### Shared sheet prompt

Generated with built-in imagegen. The resulting square measured 1254 × 1254 pixels. The WebP preserves the entire sheet.

```text
Create ONE 2048x2048 square game illustration sprite sheet consisting of exactly SIXTEEN distinct perfectly square artworks in an aligned FOUR COLUMN by FOUR ROW edge-to-edge grid. These will be displayed individually by cropping mathematical quarters. Absolutely no gutters, margins, text, letters, words, labels, numbers, dividers, circles, frames, borders, or title area. Every single cell is FULL BLEED and has one BIG centered original subject in its middle 68 percent which will fit a circular avatar. Clear bold silhouettes, expressive painted storybook game art, beautifully textured gouache, ink etching shadows, warm side light, dark backgrounds. Close faces with head and some shoulders visible, recognizable even at small sizes. These are original adult fictional characters. Exact content left to right and row by row:

Top row is a moonlit teal and golden seaside animal village, anthropomorphic adults. A grey wolf howling in profile in a navy fisherman's coat with a crescent moon behind him. A rugged vigilant badger hunter in a green cloak with a wood longbow. A wise hedgehog herbalist with round glasses holding a pair of bottles, one red one teal. A white swan matchmaker with an archer's bow and a heart-tipped arrow.
Second row: A sly chameleon sailor from that village holding two different tiny painted masks, shimmering in lavender and sea green. Next a mysterious Venetian noble in a sinister gold masquerade mask tilting a crooked crown on his head, burgundy velvet behind him. Third cell: a very large golden sunburst wax seal with blazing rays stamped on a folded emerald paper envelope. Fourth cell: a large silver crescent moon embossed on a midnight red wax seal on a burgundy folded envelope.
Third row is a dark colonial maritime town, deep pine green and honey amber. A mysterious witch in a black pointed hat with a star and a crescent pin, eyes in shadow. A weathered town bell-ringer in an unadorned linen hood holding a glowing lantern. A constable in a dark tricorn holding up a large silver shield. A sleek black cat looking straight at us with two bright yellow eyes.
Bottom row is western graphic illustration, warm amber and copper tones. A single large five-pointed gold Marshal star pin on dark tooled leather. A large silver scalloped deputy shield badge with a small gold star inside on blue denim. A Western outlaw in a brown cowboy hat, face hidden by a scarlet bandana. A lone wanderer riding out into a copper desert sunset, broad-brimmed hat seen from behind.
Each row must have 4 cells of equal width. One artwork per cell with separated subjects, no overlap between cells.
```

## Rechecking the UI

Run `bun run preview:check` and `bun run preview:test:table`. The [table tests](../../../ogentic/table.spec.ts) cover symbol uniqueness, the public portrait and private identity boundary, card variants, the fixed footer and representative game flows. The [world tests](../../../ogentic/worlds.spec.ts) check the 44 original illustrations. The [lineup tests](../../../ogentic/variants.spec.ts) exercise customized character selection.

The offline review gallery includes local browser captures at phone width. Some examples use staged decisions to make the action and player panels easy to inspect. Use a real multiplayer session for final device and playability checks.
