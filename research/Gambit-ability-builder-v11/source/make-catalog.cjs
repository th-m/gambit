// Build from the character sheet in the guide. The Rust resolver selects a
// phase, objective and conditional translations from the available mechanics.
const fs=require('node:fs'),assert=require('node:assert/strict')
const source=require('./dist/gambit-characters.json').characters
const extra=[
 ['medic','Medic','good'],['hunter','Hunter','good'],['wolf','Wolf','evil'],
 ['marshal','Marshal','good'],['deputy','Deputy','good'],['outlaw','Outlaw','evil'],
 // Reference Werewolf only. Other formats never list them.
 ['hedge-witch','Hedge Witch','good'],['changeling','Changeling','good'],['cupid','Cupid','good']
].map(([id,name,alignment])=>({id,name,alignment,powers:[]}))
const text=`
oathkeeper|Learn two other names in random order, one from each side.
standard-bearer|Learn the name of the Good leader in private.
seer|See the Evil players at the deal, except the Saboteur.
oracle|See the Seer and any Phantom as unmarked candidates. If no Seer is in play, seek the Good leader.
lamplighter|Inspect one player's apparent side after two adverse results.
surveyor|Learn whether the first two groups shared an Evil participant.
archivist|Check if the original adverse choices differ from the published result.
writ-bearer|Serve a private warrant. At the next opportunity, decide whether to strike that target.
vigilante|Take one shot alongside your mission ballot.
guardian|Shield another player against direct hits.
soldier|Stop your first unblocked strike and receive a private pulse.
ferryman|Take another player's next unblocked strike in their place.
locksmith|Protect an investigator from false readings. Learn if a reading was changed.
second-chair|Inherit the last private report of the first fallen Good investigator.
tracker|Choose a player. They and a random opponent receive a private signal. You never see the partner.
courier|Send a private, anonymous note of trust.
bellkeeper|Ring a public bell when eliminated without revealing your role.
informant|Choose an heir. On your death they learn whether that event had an adverse choice.
glassblower|Watch two players. Both get a private alert if either used a power.
wakekeeper|Learn whether the first eliminated player had a recorded adverse choice.
villager|Use public events, discussion and votes. No special action.
lookout|Privately check whether any participant used a power.
crosswind|Select two players. At the next matching event, learn if either used a power.
night-clerk|Learn whether someone made an adverse choice in both of the first two events.
dissenter|On a narrow rejection learn whether any Evil player voted Yes.
cartographer|After a favorable result, compare two apparent sides.
ash-regent|Each event, learn whether Good used a power. A positive report can support a trial.
chamberlain|Learn the name of the Evil leader in private.
assassin|Once on a mission, combine a shot with either ballot. Accuracy falls from 100% to 20%.
saboteur|Hide from the Seer at the deal. Once, submit an extra Fail.
fixer|Once, clear the published Fail count. The original submissions stay on record.
minion|Work against Good with public facts and your own ballot.
cardsharp|If someone else made an adverse choice, learn which types of Good powers targeted you.
phantom|Appear as an unmarked candidate beside the Seer in the Oracle’s report.
counterfeiter|Send a private imitation of a warrant. It cannot be executed.
mimic|Sound a false death bell. The bell alone cannot authorize a trial.
veilwright|Invert one player's apparent alignment in direct scans for this event.
smuggler|Conceal your adverse choice from record checks. The actual result stands.
forger|Send the same unsigned trust note as a Courier.
eavesdropper|Check if your target received an investigation report, without reading it.
doorman|A private knock warns you the first time you are directly scanned.
tailor|Learn if either of two targets received protection.
bookmaker|Predict the result. A correct forecast reveals the number of active participants, capped at two.
undertaker|Learn whether the first eliminated player had a limited use left.
last-word|On elimination, send one random living Good player a private warning.
judge|Use evidence to open a sentencing vote against a suspect.
advocate|Postpone a case for one hearing. If no hearing follows, the case expires.
pardoner|Spare one player who would be sentenced. Reveal your office only on a save.
herald|Forecast the result publicly. The table sees whether your call was right.
coroner|Publish whether a dead player had a recorded adverse choice. Reveal no side or role.
charmer|Charm up to two new players each event. They learn only that they were charmed.
renegade|Protect both factions with cards and pursue an independent objective.
detective|Each event, learn whether Evil used a power. A positive report can support a trial.
sleuth|Pick three players. Learn how many used a power.
tail|Track one player’s actions in this event and the next.
double-agent|Read activity on both sides. One answer flips half the time.
wiretapper|Find out whether a player supplied credible evidence.
inspector|Inspect one player's original adverse choice, including a bonus Fail.
special-prosecutor|After two adverse results, open a case on verified evidence.
kingmaker|After two favorable results, nominate the next captain.
opportunist|When the opposition has two favorable results, inspect one apparent side.
sleeper|Stay off the Evil contact list. You receive no list yourself.
insider|Recognize other Evil players privately, except the Sleeper.
usurper|Win by being elected after the required number of Quiet orders.
chancellor|Ratify or reject a proposed captain before the crew is chosen.
censor|After two adverse results, require a fresh vote before the result is announced.
martyr|Survive the first unblocked strike and privately inspect the attacker.
gambler|Bet publicly. A correct call restores an activity scan and tells you how many acted.
turncoat|Choose whether to strike or guard your target.
pickpocket|Scan activity. On your first hit, survive and take one spare charge from the attacker.
thief|Steal an unspent, transferable power. Use it at a later eligible event.
strategist|Compare two players’ apparent sides.
fortune-teller|Choose one player to read their apparent side.
recluse|Only fellow participants may target you with a direct power.
scavenger|Check one target for activity. A death can replenish one spent check.
sniper|After one favorable result, shoot a participant from outside the group.
survivor|Spend up to three scans on activity. Two reserved scans let you escape one hit.
executioner|After one adverse result, strike a target. Two protections are needed to stop the hit.
improviser|Watch a target for activity twice. Recover both checks once after spending both.
inheritor|Inherit an unused, transferable power following a death.
gunslinger|Gain a shot after one adverse result and another after two.
quartermaster|Use two activity scans or give one charge to another limited ability.
last-witness|Earn a personal win as the sole survivor.
nightbinder|Propose a strike for unanimous authorization by living Evil players.
watch-captain|Shield a player each event. Choose a different target next time.
deflector|Watch for a voluntary action. A positive report protects you through the following vote.
inkreader|When first scanned, receive a knock and inspect the scanner in return.
barrister|Make a conviction require one extra vote against someone else.
twin-scribe|If either of two players acted, compare their apparent sides.
stonewall|Convicting you requires one extra vote.
estate-keeper|Inspect the first death for an unused action and inherit it if transferable.
echo|Copy a transferable action for a later event. Its owner retains it.
unbound|Only fellow participants can target you. Resist retaliatory hits.
gallery-clerk|Learn how many other players used powers when a case opens.
recycler|Scan one player for activity and replenish the charge up to twice.
salvager|Check adverse choices twice. Recover one spent check after an adverse result.
magistrate|Use evidence to nominate a suspect for a public hearing.
augur|Name a candidate for the next captaincy and forecast the outcome.
examiner|Observe attempted strikes. Report verified involvement privately to the Magistrate.
sanctuary|Survive one otherwise lethal attack and receive a private notice.
medic|Treat a wound before an attack resolves.
hunter|Shield another player during the hunt.
wolf|Coordinate with Evil players to authorize a hunt.
marshal|Your office is public. Survive until the last outlaw falls.
deputy|Protect the Marshal with your cards and votes.
outlaw|Bring down the Marshal.
hedge-witch|Brew one cure and one poison. Use each once per game.
changeling|Look at two spare roles before the first night and become one of them, if you like.
cupid|Link two players as Lovers on the first night.
`
const entries=Object.fromEntries(text.trim().split('\n').map(row=>row.split('|')))
const rows=[...source,...extra].map(({id,name,alignment,powers,goal,identity})=>{
 const p=powers[0],uses=p?.limit.uses
 assert(entries[id],id)
 return {id,name,alignment,ability:entries[id],objective:goal?.allOf.join(' · ')||'Win with your side.',uses:typeof uses==='number'?uses:uses==='each_event'?0:1,scope:p?.seat||'any',trigger:p?.event||'passive'}
})
assert.equal(rows.length,109);assert.equal(Object.keys(entries).length,109)
const dest=process.env.GAMBIT_REPO||__dirname+'/shared'
fs.writeFileSync(dest+'/preview/variant-catalog.json',JSON.stringify(rows,null,2)+'\n')
