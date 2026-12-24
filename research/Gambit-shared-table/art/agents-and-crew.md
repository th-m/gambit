# Secret Agents and Dead Air

Reviewed the [six-preset mockups](../Gambit-QA.html) against all eleven [Secret Agents SVGs](../../../preview/themes/spy/ARTWORK.md) and the eleven [Dead Air portraits](../../../preview/themes/orbit/characters.tsx). The cast is illustrated in different styles. Match the role ID within the selected theme, never the seat number, office, name or vote. All 22 existing portraits have distinct, correctly assigned subjects.

## Portrait audit

Numbers in the Dead Air column are zero-based sprite indices. Cells 0–7 come from the [ship and cast sheet](../../../preview/themes/orbit/art.ts). Cells 8–10 use the middle row of the [shared sheet](../../../preview/themes/extras.ts).

| Role | Classic Gambit · Secret Agents | The silent crew · Dead Air | Rule and visual cue |
| --- | --- | --- | --- |
| Seer | Intelligencer, glasses and pens | 0 · Inez Vale, turquoise hair and cheek scar | Learns Evil players except the Saboteur. The clerk and receiver operator both collect intelligence. |
| Oracle | Confidant, blond agent with a listening expression | 3 · Kit Ueno, headphones | Receives possible Seers. The listener theme fits ambiguous information. Never expose which candidate is the Phantom. |
| Guardian | Sentinel, folded arms and reinforced lapel | 4 · Old Sol Brand, heavy pressure suit | Protects against an attack. Classic allows self-protection. The crew’s standard Guardian power protects someone else. |
| Tracker | Wiretap, hand on headset | 8 · Ocho Flint, headset and tentacles | A marked player and an opposing partner receive a signal. The listening equipment evokes connecting the pair. The Tracker does not learn the partner. |
| Villager | Courier, sealed letter | 7 · Captain Pudding, cat in helmet | No special action. The unopened letter and galley mascot suit bystanders. Captain Pudding’s nickname confers no captaincy. |
| Soldier | Rebel, plain blue jacket | 6 · Lev Pike, work goggles | Classic gives no special power. In the crew’s optional roster the first unblocked direct strike can trigger protection. The Water barrel belongs only to Red Mesa Junction. |
| Assassin | Assassin, pistol held upright | 9 · Nell Sato, green targeting visor | Hunts the Seer. Classic timing follows the selected Assassin rule. The reference crew Assassin guesses at the finale. |
| Fixer | Big Boss, medals and clasped hands | 1 · Mack Calder, wrench | Both can force a mission through. The political operator and repair mechanic convey intervention. Recorded ballots remain separate from the outcome. |
| Phantom | Deep Fake, mirrors Intelligencer’s glasses and pose | 5 · Siv Vesper, multiple eyes and gold scarf | Resembles a Seer to the Oracle. The actor’s imitation and Siv’s voice mimicry are fictional cues. A private candidate list must show identical evidence for both candidates. |
| Saboteur | Secret Agent, unassuming red suit | 2 · Patch 6, worn robot with green optics | Hidden from the Seer. Classic offers extra sabotage on the team. In the reference crew, the extra Fail requires the corresponding option. |
| Minion | Agent, plain red jacket | 10 · Red Tobin, mechanical jaw | Supports Evil through ordinary mission choices. Neither portrait implies a unique action. |

The [Classic deal and private hints](../../../backend/rules/src/lib.rs#L410) and the [reference crew deal](../../../backend/variants/src/reference.rs#L396) differ. The default crew contains Seer, Assassin, Villagers and Minions. The other seven portraits support customized rosters. The crew mockup demonstrates sabotage with a Saboteur, which requires that optional role. See [reference exceptions](../../../backend/variants/src/reference.rs#L244), [crew ballot resolution](../../../backend/variants/src/rounds.rs#L142) and [conditional role powers](../../../backend/variants/src/talents.rs#L832).

## Visibility and symbols

- In Classic, every Good portrait wears blue and every Evil portrait wears red. A portrait attached to a named player can reveal allegiance even without a caption. Keep these portraits in setup examples, authorized private information and permitted reveals. Public leader, captain and crew markers describe jobs only.
- A clue giving only a side or a possible role should use a shared symbol at that level of precision. A distinct character picture could resolve the Oracle’s uncertainty or reveal one of several Evil roles.
- [Ballot art](../../../preview/ballot-art.tsx) preserves the mock’s cuff diamond and radiating thumb for public votes. The checked shield and skull distinguish execution and sabotage from approval and rejection. Keep mission totals anonymous. A sabotage can occur on a passed mission.
- Verified both hand directions, shield and skull at 12, 17, 24 and 44 pixels. The components use the surrounding text color. Their transparent cutouts also work on filled buttons. Expose the action through its accessible button label and let decorative glyphs remain hidden.
