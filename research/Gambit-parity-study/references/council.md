# Avalon and election character review

The [41 comparisons](council.json) describe the original v10 game formats at eight seats. The gallery also describes the older mission editor, which uses separate rules. This review gives priority to what the game actually deals, reveals, permits and scores.

| Guide group | Close | Partial | Different | Total |
| --- | ---: | ---: | ---: | ---: |
| Avalon | 5 | 6 | 5 | 16 |
| Secret Hitler | 1 | 8 | 16 | 25 |

**Close** means the central character function survives with the right supporting cast. **Partial** indicates an important change in information, authority, timing or outcome. **Different** indicates a thematic or loose association. All eight Avalon base and optional identity types and all three Secret Hitler identities have at least one comparison. The 41 rows include parallels and references to offices, votes and tokens. They count neither separate printed identities nor exact matches. No row certifies full rules parity.

## Avalon

The [base rulebook](https://cdn.1j1ju.com/medias/a6/dc/c1-the-resistance-avalon-rulebook.pdf#page=2) and [eight-seat deal](https://rules.dized.com/game/rZluqS52QmGdpoVxcmVLtg/3blsBDWxT2-DsBsywtDKOg/2-deal-character-cards-and-tokens) support five Good and three Evil players. The [optional identity rules](https://cdn.1j1ju.com/medias/a6/dc/c1-the-resistance-avalon-rulebook.pdf#page=7) explain which players may see each other. This comparison excludes later expansions.

| Role or mechanism | Closest v10 mapping | Check at the table |
| --- | --- | --- |
| Merlin and ordinary loyalists | Seer and four Villagers | Seer sees the visible opposition. A Villager can also become the Witness or trial officer. |
| Ordinary Evil | Insider | Only one Insider is legal. The Minion can fail a mission but sees no partners. |
| Oberon | Sleeper | Seer sees the Sleeper. The Sleeper and other Evil players lack mutual recognition. |
| Percival and Morgana | Oracle and Phantom | [Two unmarked names](https://rules.dized.com/game/rZluqS52QmGdpoVxcmVLtg/UYfQ0oxjToy3HJGqh_qPvA/percival) match the uncertainty. Phantom lacks the ordinary Evil ally briefing. Without Oracle or scans its power changes again. |
| Mordred | Saboteur | Concealment matches. The optional double Fail changes mission four, so record its use separately or have the simulated player decline it. |
| Assassin | Assassin | The [reference finale](https://cdn.1j1ju.com/medias/a6/dc/c1-the-resistance-avalon-rulebook.pdf#page=6) differs materially. Gambit offers a declining-accuracy shot during the mission, with no end guess in this format. |
| Lady of the Lake | Tracker, loose association | A [public token](https://cdn.1j1ju.com/medias/a6/dc/c1-the-resistance-avalon-rulebook.pdf#page=8) is unlike the Tracker’s pair of private signals. Keep Tracker outside the core comparison. |

**Closest information test.** Deal Seer, four Villagers, Assassin, Insider and Sleeper. This preserves the intended exception to mutual recognition. Add Oracle in a Villager slot to test a more informed Good table. For the decoy comparison swap Sleeper for Phantom and keep Oracle. The default automated chooser consumes direct side clues. A message containing two unmarked candidates does not enter that clue list, so displaying it to a human need not move automatic results.

**Structural advantage.** The [reference proposal](https://www.rulespal.com/resistance-avalon/rulebook) is a fully specified team. In Gambit the table approves a captain first. Once elected, that player automatically joins and chooses the rest without a second vote. Automatic Evil players heavily favor sabotage. If seats were random, three of eight seats were Evil and all players remained alive, a three-person crew would contain an Evil seat 82.14% of the time, a four-person crew 92.86% and a five-person crew 98.21%. These figures are combinatorial exposure benchmarks, not observed failure rates. The two-Fail requirement on the fourth mission partly offsets exposure. Gambit uses three rejected proposals for an Evil point, lets both faction leaders affect the verdict and includes trials. Winning percentages cannot certify fidelity.

## Secret Hitler

The [official rulebook](https://www.secrethitler.com/assets/Secret_Hitler_Rules.pdf#page=2) calls for five Liberals, two ordinary Fascists and Hitler at eight. The [information rules](https://www.secrethitler.com/assets/Secret_Hitler_Rules.pdf#page=3) separate allies’ knowledge from the hidden leader’s. The closest built-in cast is five Villagers, one Usurper, one Insider and one Minion. One conspirator has no list. The other can recognize allies but cannot distinguish the Usurper. The Chamberlain learns a randomly selected Evil leader, who may be someone else.

**Protect the distinction between identities and offices.** The President and Chancellor correspond most closely to the temporary captain and deputy. Adding a character called Chancellor instead introduces an extra veto before nomination. Likewise, Detective, Judge, Lamplighter and Kingmaker are optional character experiments. A reference-shaped comparison excludes those permanent powers. Compare the [executive actions](https://www.secrethitler.com/assets/Secret_Hitler_Rules.pdf#page=5), [late veto](https://www.secrethitler.com/assets/Secret_Hitler_Rules.pdf#page=6) and [seven–eight-seat power sequence](https://www.playpartyplay.com/secret-hitler/rules).

**Remaining differences.** Gambit independently samples three equally likely Open or Quiet orders each successful election. The reference has a finite, uneven deck. V10 omits the term restrictions, policy forced by repeated rejection, mandatory office grants and victory for killing the Usurper. The default race is four Open versus four Quiet. The captain can win for Evil after two Quiet orders. A 5 Open / 6 Quiet / 3 prior Quiet sensitivity test still checks the captain instead of the deputy. Report that experiment separately from pure roster and strategy changes.

## Runtime checks

I inspected the guide’s embedded role groups and the Rust implementation in `source/shared/backend/variants/src/`, especially `lib.rs`, `catalog.rs`, `rounds.rs`, `talents.rs`, `config.rs` and `ending.rs`. The guide supplied all 41 association names. All 41 primary dealt cards matched their resolved configuration. The guide’s WebAssembly runner reproduced the winner and seat-activity marker on all 20,500 archived substitution plays for these associations. These replays are checks on the existing archive and add no independent sample size. A marker can reflect another duty. The ordinary Minion in both games, election Villager and election Dissenter had no marker in this subset. A separate directed tie test exists for the Dissenter.

Three reproducible examples from the v10 browser engine are particularly useful.

- In the starter election, seed 241022102, Gia is elected as captain after two Quiet orders and Evil immediately wins. The first two governments also swap positions consecutively.
- In the mission starter, seed 241022101, the Assassin can pair either ballot with a shot. In the Saboteur substitution at seed 241022106 one crew member can cast two failures.
- At seed 777, Seer, Oracle, three Villagers, Assassin, Insider and Phantom give the Oracle two names, Ada and Dara. The Phantom receives no ally list. Replacing the Oracle and Phantom with a Villager and Sleeper hides Ada from both informed Evil seats but not from the Seer.

### Replay the archived checks

Run from this references directory using a sibling copy of the original v10 guide. Adjust the guide path if the study has moved. Node 22 or later runs the original guide’s offline WebAssembly bridge.

~~~sh
export COUNCIL="$PWD/council.json"
cd ../../Gambit-ability-builder-v10
node - <<'JS'
const fs=require('fs'), f=fs.readFileSync('gambit-characters.html','utf8'), catalog=JSON.parse(f.split('<script id="catalog" type="application/json">')[1].split('</script>')[0]).roles, wrapper=fs.readFileSync('source/variants.js','utf8').split('function installFormats()')[0], wasm=f.match(/const kernelBytes="([^"]+)";/)[1], run=new Function(wrapper+';return createRuleEngine')()(wasm), scenarios=JSON.parse(require('zlib').gunzipSync(fs.readFileSync('formats-study/archive.json.gz'))).scenarios; 
function* rows(){for(const [mode,game] of [['mission','Avalon'],['election','Secret Hitler']])for(const {id,name,groups,references} of catalog)if(groups.includes(game)){const {config,seed,trials,roster}=scenarios.find(x=>x.mode===mode&&x.kind==='role'&&x.id===id);const rule=run({op:'catalog',n:8,config}).find(a=>a.id===id);yield {id,name,game,mode,rule,config,seed,trials,roster,reference:references[game]}}}
const assert=require('node:assert/strict')
const results=JSON.parse(fs.readFileSync(process.env.COUNCIL,'utf8'))
const audit={deals:0,runs:0,activated:0,ids:[]};
for (const {id,game,config,rule,seed,trials,reference} of rows()) {
 const row=results.find(x=>x.game===game&&x.id===id)
 assert.equal(row.analog,reference.name)
 const seat=run({op:'start',n:8,config,seed}).views.find(v=>v.role===id)
 assert.deepEqual(seat.character,rule)
 audit.deals++
 for (let k=0;k<500;++k) {
   const x=run({op:'auto',config,n:8,seed:seed+k})
   assert.equal(({good:'G',evil:'E',draw:'D'})[x.winner],trials.winners[k])
   assert.equal(Number(x.activated.includes(id)),Number(trials.activated[k]))
   audit.runs++
 }
 if(trials.activated.includes('1')) audit.activated++
 else audit.ids.push(game+'/'+id)
}
assert.equal(audit.deals,results.length)
console.log(audit)
JS
~~~

