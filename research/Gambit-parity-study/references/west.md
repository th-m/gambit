# BANG! · Card-game comparison

**Eight-player results measure a Gambit variant.** The [base booklet](https://bang.dvgiochi.com/content/1/docs/01_bang_rules_EN.pdf#page=2) covers four to seven. The [Dodge City expansion, p. 3](https://www.dvgiochi.com/giochi/dodgecity/download/bang_dodge_city-rules.pdf#page=3) adds a second independent Renegade at eight. The two compete against each other. A two-team 50/50 target misses that outcome entirely.

| Seats | Law including Sheriff | Outlaws | Independent | Status |
|---|---:|---:|---:|---|
| 7 | 3 | 3 | 1 | Source base game and Gambit v10 count agree |
| 8 | 3 | 3 | 2 | Dodge City role split |
| 8 | 4 | 3 | 1 | Gambit v10 starter |

Gambit rejects a second Renegade as a duplicate special role. The Last Witness still belongs to a team. In the [source ending](https://bang.dvgiochi.com/content/1/docs/01_bang_rules_EN.pdf#page=4), the law must also eliminate independent opponents. The source grants a lone Renegade an exclusive win. Gambit can end with the Renegade still present and award them an additional achievement for surviving and protecting both sides. No legal v10 starter setting resolves all three differences.

## Why draws are common

The [source turn](https://bang.dvgiochi.com/content/1/docs/01_bang_rules_EN.pdf#page=3) begins with the Sheriff, draws two cards and supports multiple plays before discarding to current health. Gambit uses a random opening seat, one draw per turn and one active card. The 38-card deck includes 14 attacks, 10 shields playable for anyone and five treatments. Damage normally requires two unhealed hits. With automatic choices, the Marshal benefits from allied shields. The Renegade often protects targets on both sides. Ordinary range shrinks as players fall. A card offer can still miss the desired victim. The round cap interrupts this attrition.

**Paired cap check.** I ran the original v10 embedded WebAssembly on seeds 241022101 through 241032100, first at the starter limit and then changing only the limit to 20. These diagnostic repeats are separate from the roster and strategy comparisons. All percentages include draws.

| Round cap | Good | Evil | Draw | Personal goal, overlapping |
|---|---:|---:|---:|---:|
| 15 | 30.38% | 28.84% | 40.78% | 12.18% |
| 20 | 43.13% | 35.04% | 21.83% | 11.21% |

Every one of the 5,922 decided starters retained the same winning side and round. The extra five cycles resolved 1,895 draws, with 1,275 going to Good and 620 to Evil. Another 2,183 stayed unresolved. This establishes a material cap effect. It does not isolate the effect of each deck choice.

At 15 cycles, 3,352 of 4,078 draws ended after the Renegade died. Also, 681 of 3,038 Good wins still had the independent alive. At 20 cycles that latter count reached 807 of 4,313. A source-style victory check would keep those games open. Their later winners are unknown.

## Character audit

The [base booklet, pp. 10–11](https://bang.dvgiochi.com/content/1/docs/01_bang_rules_EN.pdf#page=10) separates 16 public character powers from hidden faction roles. In the active format a power takes a seat directly and usually constrains its faction. Only the Marshal is publicly named at the deal. Fallen seats lose their cards but their role remains private until the end. Gambit resolves many special attacks after a complete card cycle. The older guide’s classic mission descriptions and earlier two-card study can therefore mislead when reading the card format.

The [structured audit](west.json) covers every BANG! link in the 100-character guide, including broad analogies, plus three format roles and the unsupported eighth-seat role. The 16 base characters all have a named counterpart. The [15 additional Dodge City characters](https://www.dvgiochi.com/giochi/dodgecity/download/bang_dodge_city-rules.pdf#page=5) are outside the guide’s defined BANG! mapping. The expansion is used here for its eight-seat faction count only.

I checked source timing and effect paths against the shipped v10 Rust rules and embedded browser module. I dealt all 27 mapped IDs, including the three supporting roles, with 33 placements covering alternate alignments. Each owner’s description matched the preview, the board kept identities hidden, the public log named the Marshal and one automated game per placement reached an ending. The duplicate Renegade setup failed validation. This checks bindings and privacy. It does not prove every conditional branch fired.

**Directed discrepancy.** In the eight-player starter replace the last Outlaw with Executioner and choose seed 7. Use automatic decisions except for directing the Executioner’s special strike at the Marshal, Dara. At decision 55 Finn can spend one Intercept and stop that attack. The double requirement applies to guards only. The guide’s wording implies two protections throughout.

| Reference | Gambit ID | Fit | Active rule and remaining difference |
|---|---|---|---|
| Sheriff | `marshal` | partial | The Marshal is named at the deal and must survive. Good wins once Evil is gone. No life bonus or guaranteed opening move. Good can win with a living independent. |
| Deputy | `deputy` | partial | Defends the public Marshal on Good. The role stays secret until the result. No role reveal at death or discard penalty if killed by the Marshal. An independent can survive a Good win. |
| Outlaw | `outlaw` | partial | The Marshal’s elimination gives Evil the game. No independent exception, elimination reveal or three-card bounty. |
| Renegade | `renegade` | different | The independent can score alongside either team by surviving and shielding both sides. A team win can coexist with this personal goal. Dodge City needs two competing independents at eight. |
| Jourdonnais | `soldier` | partial | Automatically stops one otherwise unblocked hit and receives private confirmation. This happens once after ordinary protection. There is no suit test. |
| Bart Cassidy | `martyr` | different | Resists a first unblocked hit and privately checks the attacker’s apparent faction. No life is lost on that hit. A side clue replaces recurring hand replenishment. |
| Black Jack | `gambler` | different | Forecasts publicly or checks activity. A correct prediction grants a charge and a small private count. A chosen forecast replaces the public card check. |
| Calamity Janet | `turncoat` | partial | Once, designate another player for an attack or protection. No conversion from hand or reactive self-defense. The attack resolves after the card cycle. |
| El Gringo | `pickpocket` | partial | Resists one hit and may move an unused ability charge from the attacker. The transfer depends on eligible charges and skips taking damage. |
| Jesse Jones | `thief` | different | Takes a transferable use for a later event. With no transferable role, reads an apparent faction. No card leaves a hand. An exhausted target can yield nothing. |
| Kit Carlson | `strategist` | different | Compares two eligible players’ apparent factions in private. The active format has no three-card preview, top-deck return or classic shortlist. |
| Lucky Duke | `fortune-teller` | different | Privately reads one chosen player’s apparent faction. The active format offers eligible players directly. No choice between two random draws. |
| Paul Regret | `recluse` | partial | Only original adjacent seats may directly target the Recluse in this format. Adjacency stays fixed through deaths and can impede friendly aid. Equipment cannot overcome the gate. |
| Pedro Ramirez | `scavenger` | different | A death can restore one spent activity check. No choice of discard or standard draw, and the refill happens only once. |
| Rose Doolan | `sniper` | different | After a full cycle without an attack card, can take a special shot. Normal card range is unchanged. The shot can remain unavailable for the entire game. |
| Sid Ketchum | `survivor` | partial | Two reserved checks can absorb one hit and secure a personal victory. Consumes checks at impact. No repeated optional healing or card expenditure. |
| Slab the Killer | `executioner` | partial | After an attack-card cycle, one special strike demands two innate guards. One Intercept card still cancels it. Ordinary shots keep the usual requirement. |
| Suzy Lafayette | `improviser` | different | Once, receives two checks after spending two activity checks. Exhaustion concerns a private power pool and the refill waits for the cycle to end. |
| Vulture Sam | `inheritor` | partial | The first death supplies one transferable power or a faction check. Cards are discarded before inheritance. Later deaths supply no additional inheritance. |
| Willy the Kid | `gunslinger` | partial | Earns up to two additional attacks across cycles containing attack cards. One special choice per cycle. The ordinary one-card turn remains. |
| Sheriff | `vigilante` | different | A Good character can commit one strike in the card cycle. The separate Marshal carries the office. The Vigilante’s shot confers no leadership. |
| Deputy | `guardian` | partial | Grants another player a guard for one card cycle. The special guard can aid opponents. The dedicated Deputy has no such power. |
| Deputy | `ferryman` | partial | Can intercept an otherwise unguarded shot for someone else. One voluntary redirection can protect either faction. The Deputy has no interception power. |
| Deputy reveal | `bellkeeper` | different | Death rings a public bell and sends a device cue. The alert omits the role. The penalty for a Sheriff eliminating a Deputy is absent. |
| Outlaw | `assassin` | partial | On Evil, the Assassin knows certain allies and has a special shot with declining accuracy. Adds an identity clue for a Witness and a power absent from the basic faction role. |
| Outlaw bounty | `last-word` | different | Death sends an accusation privately to a random living Good player. The recipient and resource differ. The killer receives no reward. |
| Renegade | `last-witness` | different | Earns a personal win as the last living member of their own faction. Still assigned to a team. Other factions can live and the team result stands. |
| Second Renegade (Dodge City) | — | missing | The setup validator rejects a duplicate Renegade. The starter seats a third Deputy instead. No legal second independent. Last Witness still counts toward a faction. |

## Reproduce the cap check

From the unmodified Gambit-ability-builder-v10 folder, run this script with Node. It uses only synthetic data.

~~~js
const fs = require('node:fs')
const html = fs.readFileSync('gambit-characters.html','utf8')
const code = fs.readFileSync('source/variants.js','utf8').split('function installFormats')[0]
const run = new Function(code + ';return createRuleEngine')()(html.match(/const kernelBytes="([^"]+)";/)[1])
const preset = require('./source/shared/preview/variant-defaults.json').marshal
for (const limit of [15,20]) {
  const config = {...preset,limit}
  const tally = {good:0, evil:0, draw:0, personal:0, earlyGood:0, drawNoIndependent:0}
  for (let seed = 241022101; seed < 241032101; ++seed) {
    const g = run({op:'auto', n:8, config, seed})
    tally[g.winner]++
    if(g.personalWins.length) tally.personal++
    if(g.winner==='good' && g.standing[2]) tally.earlyGood++
    if(g.winner==='draw' && !g.standing[2]) tally.drawNoIndependent++
  }
  console.log(limit, tally)
}
~~~

