# The Velvet Court and Bramble Bay

I checked all 22 existing portraits against the themed character biographies, atlas coordinates and reference game rules. All 22 point to the intended character. Six additional roles now have their own illustrations on the [identity sheet](../../../preview/themes/table-art/identities.webp).

The [QA mockup](../Gambit-QA.html) uses a mask for a Minion, a different mask for a known Usurper, and an eye for a Seer. These cues belong in the role panel. In both games, the public roster shows the player’s name and any current public office. A side check may reveal apparent alignment alone. Showing an individual portrait for that result would disclose more than the check supplied.

## Orders under seal · The Velvet Court

The [court cast](../../../preview/themes/court/characters.tsx) uses two rows of four portraits below the ballroom, then the top row of [the shared sheet](../../../preview/themes/extras.ts). The [default lineup](../../../backend/variants/src/reference.rs) uses Villagers, Minions and the Usurper. The remaining portraits are available to customized lineups. References to officials below mean the elected Captain and Deputy.

| Tile | Role and character | What the painting communicates | Rule check |
| --- | --- | --- | --- |
| 1 | Seer · Signora Alba Verri | Radiating gold mask with one prominent eye | The player may privately inspect apparent allegiance. Seeing the whole opposition at the deal belongs to a different format. |
| 2 | Assassin · Luca Corvo | A dark blade of feathers across the eyes | A single strike gets less accurate over time. The court gives no mission finale guess. |
| 3 | Oracle · Contessa Leonora Sarti | A ruby mask and aged, contemplative face | The Oracle receives candidates for the Seer or Good leader. A Phantom can appear among them. |
| 4 | Phantom · Florio della Scena | Green and gold moth mask on an actor | A false candidate can deceive the Oracle. With no Oracle the available checks determine the deception. |
| 5 | Guardian · Marshal Bastiano Riva | Protective metal mask with ram’s horns | In a civil court, naming a serving official can turn Quiet into Open. The character’s title confers no public office. |
| 6 | Tracker · Mira del Ponte | Blue fan shaped like a shell, echoing a ferry’s wake | A chosen player and a random opponent receive signals. The Tracker does not learn the partner’s identity. |
| 7 | Saboteur · Vito Malaspina | Broken pattern of red and gold diamonds | In this format the power disguises apparent alignment during direct checks. |
| 8 | Fixer · Marchesa Celeste Neri | White plumes match the private biography’s feather | The Fixer can substitute an Open order for a Quiet one. |
| 9 | Villager · Piero Bellini | Blue and gold borrowed finery | Votes and discussion are the tools of this ordinary participant. |
| 10 | Soldier · Sergeant Viola Ferretti | Alert gaze and pointed ears on a red mask | In a civil lineup, one defensive conversion is available while serving in office. |
| 11 | Minion · Baron Aurelio Fonte | Gold sunburst mask on a wealthy conspirator | The Minion knows the Usurper and supports Quiet orders. The decorative sun is part of the costume. Only the envelope’s sun denotes an Open order. |
| Identity 6 | Usurper | A masked courtier lifting a crown | In the default game, election as Deputy after three Quiet orders wins for Evil. An office crown by a name identifies the Captain only. |

The two sealed envelopes occupy identity tiles 7 and 8. The gold sun on green is Open. The silver crescent on red is Quiet. These are the same cues used in the QA guide. The previous court portraits contain no single emblem that reliably distinguishes elected officials. The [office symbols](../../../preview/office-art.tsx) provide that information independently.

## The midnight watch · Bramble Bay

The [bay cast](../../../preview/themes/bay/index.tsx) uses two rows of four portraits below the harbor, then the bottom row of the shared sheet. All eleven animals and the named accessories in their biographies match their assigned tiles. The standard watch starts with a Seer, Villagers and Wolves. The optional roles depend on the selected edition and lineup.

| Tile | Role and character | What the painting communicates | Rule check |
| --- | --- | --- | --- |
| 1 | Seer · Captain Rowan Redcoat | Fox in a navy cap watching the harbor | Investigate apparent allegiance privately at night. The cap grants no office. |
| 2 | Oracle · Pip Longshore | Rabbit with raised ears and a post runner’s scarf | The two letters in Pip’s story parallel the potentially ambiguous opening report. |
| 3 | Guardian · Mabel Drift | Otter in yellow rescue gear | Protect a player at night. The same target cannot be protected twice in a row. Self-protection depends on the edition. |
| 4 | Tracker · Kit Kittiwake | A calling gull in a sailor collar | Two players receive the tracking signal. The gull’s call fits the signal better than a role-revealing eye. |
| 5 | Soldier · Barnaby Keel | Sturdy badger in striped work clothes | Can absorb a first unblocked strike. The orange suspenders distinguish this badger from the Hunter. |
| 6 | Assassin · Saffron Silk | Cat in a green kerchief, looking sideways | Makes one strike with declining accuracy. The cat is a character here and has no link to Wick Hollow’s Black Cat. |
| 7 | Phantom · Professor Finchglass | Owl wearing borrowed goggles | Can pass as an Oracle candidate or mislead an apparent-side check. |
| 8 | Saboteur · Rufus Ravel | Raccoon with a natural mask and blue scarf | Can reverse what a check reports about an ally’s side. |
| 9 | Minion · Nell Halfpint | Puffin in a yellow weather hat | Knows the wolves, appears Good to checks and only hunts when no wolf was dealt. |
| 10 | Fixer · Commodore Brine | Seal in a white rescue cap and heavy knit | Outside the orders and mission phases, the Fixer protects themself against a direct hit. |
| 11 | Villager · Maple Patterpaw | Squirrel in a green scarf | An ordinary voter with no extra action. |
| Identity 1 | Wolf | Howling wolf under a crescent | Agrees on a nighttime victim with the pack. The first hunt depends on the edition. |
| Identity 2 | Hunter | Badger with bow, quiver and green cloak | May take another player along upon death. The general catalog’s shield description would be incorrect here. |
| Identity 3 | Hedge Witch | Hedgehog holding two distinct potions | Has one cure and one poison. No connection to a Wick Hollow trial card. |
| Identity 4 | Cupid | Swan with a heart-tipped arrow | Links two players as Lovers on the first night. |
| Identity 5 | Changeling | Chameleon considering two different masks | Can choose a spare role in the Miller’s Hollow edition. Two spare Wolves force the switch. |

## Office and trial details

The Captain or Leader wears the lightly filled crown. The Deputy wears the rosette with a four-point center. The QA mock shows a five-point outline for the Marshal. The Sheriff has a separate six-point badge because the village’s elected double vote differs from the Marshal’s public identity. The QA reference did not include a dedicated Sheriff drawing.

Revealed trial cards use the mockup’s shapes. A checked shield marks Not guilty, a hat marks Witch and a five-point star with a circular center marks Constable. Their shapes stay distinct without relying on color. I verified all seven SVGs at 13, 20 and 44 pixels and checked that labeled marks retain their accessible names.

Rule sources include the [role adaptations](../../../backend/variants/src/catalog.rs), [private signals and checks](../../../backend/variants/src/talents.rs), [village](../../../backend/variants/src/village.rs) and [government](../../../backend/variants/src/cabinet.rs) implementations. Use the actual game’s character description for any customized power.
