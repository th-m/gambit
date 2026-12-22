'use strict';
// Generate human-readable views only from raw paired runs, never hand-entered win rates.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.resolve(__dirname,process.argv.includes('--smoke')?'../test-study':'../study');
const read=name=>fs.readFileSync(path.join(dir,name)),json=name=>JSON.parse(read(name));
const write=(name,data)=>fs.writeFileSync(path.join(dir,name),data);
const {key,initial,fresh,n,total,profileNames,chosen,rows}=json('results.json');
const {tables,key:tablesKey}=json('tables.json'),pairs=json('changes.json'),bytes=read('winners.bin');
const named=profileNames.slice(0,5),main=rows.filter(r=>r.start===initial);
assert.equal(key,tablesKey);assert.equal(rows.length*n,total);assert.equal(bytes.length,total);
const ids=new Map(tables.map(t=>[t.id,t]));
const get=(id,profile='mixed',start=initial)=>{
  const x=rows.find(r=>r.id===id&&r.profile===profile&&r.start===start);
  assert(x,'Missing '+id+' '+profile+' '+start);return x;
};
const pair=(id,control,profile='mixed')=>pairs.find(p=>p.id===id&&p.control===control&&p.profile===profile&&p.start===initial);
const rate=(id,profile,start)=>get(id,profile,start).stats.good*100/n;
const fmt=num=>num.toLocaleString('en-US'),pct=(num,den=n)=>den?(num*100/den).toFixed(2)+'%':'—';
const wins=(id,style,start)=>pct(get(id,style,start).stats.good), pp=v=>(v>0?'+':'')+v.toFixed(2);
const gap=(id,start)=>named.reduce((s,p)=>s+Math.abs(50-rate(id,p,start)),0)/named.length;
const sorted=ts=>ts.slice().sort((a,b)=>gap(a.id)-gap(b.id)||a.id.localeCompare(b.id));
const families=[
  ['Avalon',/^av-(?:curve|witness|judge|both|swaps|sure)$/,'av-final'],
  ['Secret Hitler',/^sh-(?!base)/,'sh-base'],
  ['BANG! · seven seats',/^badges-7-3-(?:public|hidden)$/,'badges-7-3-hidden'],
  ['Werewolf',/^(?:lone|hollow|ww)-/,'ww'],
  ['Salem',/^salem-/,'salem']
];
function wilson(z){
  const p=z/n,c=1.96**2,den=1+c/n,center=(p+c/(2*n))/den,half=1.96*Math.sqrt(p*(1-p)/n+c/(4*n*n))/den;
  return {low95:+(100*(center-half)).toFixed(2),high95:+(100*(center+half)).toFixed(2)};
}
function csv(name,data){
  const heads=[...new Set(data.flatMap(Object.keys))];
  const q=s=>/[",\r\n]/.test(s)?'"'+String(s).replace(/"/g,'""')+'"':s;
  write(name,[heads.join(','),...data.map(x=>heads.map(k=>q(x[k]??0)).join(','))].join('\n')+'\n');
}
for(const [i,row] of rows.entries()){
  const x=bytes.subarray(n*i,n*(i+1));
  assert.equal(x.reduce((a,b)=>a+b,0),row.stats.good);
  assert.equal(row.stats.good+row.stats.evil,n);
  const c=row.counters;
  assert.equal((c.goodLed||0)+(c.evilLed||0),row.stats.missions,row.id+' missions');
  assert((c.evilPresent||0)<=row.stats.missions);
  if(row.id==='dealt'||row.id==='badges-7-3')assert(row.stats.renegade<=row.stats.reneAlive);
}
const full=rows.map(r=>{
  const table=ids.get(r.id),s=r.stats,c=r.counters;
  return {id:r.id,variant:table.label,players:table.size,evilSeats:table.evil,profile:r.profile,seed:r.start,games:n,
    goodPct:+(s.good*100/n).toFixed(2),evilPct:+(s.evil*100/n).toFixed(2),...wilson(s.good),
    avgMissions:+(s.missions/n).toFixed(4),evilOnCrewPct:+(c.evilPresent*100/s.missions).toFixed(2),
    meanCrew:+(c.crewSeats/s.missions).toFixed(3),...s,...c};
});
csv('outcomes.csv',full);
csv('paired-comparisons.csv',pairs);
csv('power-usage.csv',rows.flatMap(r=>Object.entries(r.powers).map(([role,p])=>({
  id:r.id,profile:r.profile,seed:r.start,role,...p,unused:p.dealt-p.activated
}))));
const ranks=sorted(tables.filter(t=>t.picker||t.control)).map(t=>({
  id:t.id,variant:t.label,players:t.size,goodSeats:t.size-t.evil,evilSeats:t.evil,
  meanAbsGap:+gap(t.id).toFixed(2),...Object.fromEntries(profileNames.map(p=>[p,+rate(t.id,p).toFixed(2)]))
}));
csv('rankings.csv',ranks);
const lines=[];
const p=s=>lines.push(s,'');
function table(columns,entries){
  const row=c=>'| '+c.join(' | ')+' |';
  p([row(columns),row(columns.map((_,i)=>i?'---:':'---')),...entries.map(row)].join('\n'));
}
const game=t=>[t,wins(t),wins(t,'default'),wins(t,'aggressive'),wins(t,'conservative'),gap(t).toFixed(2)];
const styleTable=list=>table(['Variant','Mixed','Default','Aggressive','Conservative','Mean gap'],list.map(game));
const compare=links=>table(['Change from → to','Good before','Good after','Change (pp)','Paired 95% interval','Winners changed'],links.map(([a,b])=>{
  const v=pair(b,a);assert(v,a+' to '+b);
  return [a+' → '+b,wins(a),wins(b),pp(v.change),pp(v.low)+' to '+pp(v.high),fmt(v.flips)];
}));
const num=(id,k)=>get(id).counters[k]||0;
const stat=(id,k)=>get(id).stats[k];
const statRate=(id,k)=>pct(stat(id,k));
const mean=(id,k)=>((num(id,k)||stat(id,k)||0)/n).toFixed(2);
const evilOn=id=>pct(num(id,'evilPresent'),stat(id,'missions'));
const cTable=(list,head,map)=>table(['Variant','Good',...head],list.map(id=>[id,wins(id),...map(id)]));
p('# Gambit · Balance experiments');
if(n!==10000)p('**Development check only. These small samples are not balance estimates.**');
p('The study ran **'+fmt(total)+' games** across '+tables.length+' configurations and seven strategies, including '+chosen.length+' fresh-seed checks. Each cell has '+fmt(n)+' completed games. Percentages are **Good wins** unless labeled otherwise. Evil wins the remainder under shared personal goals. These are simulator estimates for Gambit, and human play can differ.');
if(n===10000&&fs.existsSync('mixed-rates.json')&&fs.existsSync(path.join(dir,'role-impact.csv'))){
  const mix=require('./mixed-rates.json'),base=require('./win-rates.json');
  assert.equal(mix.key,base.key);assert.equal(mix.fingerprint,key);
  const baseline=base.results.length*6*n,extra=base.results.length*n;
  const suppress=(read('role-impact.csv').toString().trim().split('\n').length-1)*n;
  p('Across the picker and rule experiments we ran **'+fmt(total+baseline+extra+suppress)+' simulations**. Alongside these experiments, the original '+base.results.length+' picker configurations used '+fmt(baseline)+' runs across six table-wide strategies and '+fmt(extra)+' more with mixed seat strategies. Another '+fmt(suppress)+' games tested suppressing a character’s powers. The [mixed picker data](../source/mixed-rates.json) reuse initial results for '+(mix.results.length-base.results.length)+' experimental configurations. The total counts simulations run, including paired replays that share the same deals.');
}
p('[Explore paired changes](index.html) · [Open the game builder](../gambit-characters.html#builder) · [Rankings](rankings.csv) · [All outcomes](outcomes.csv) · [Matched winner changes](paired-comparisons.csv) · [Power usage](power-usage.csv) · [Exact lineups](tables.json)');
p('## Eight-player Avalon · Two character swaps');
p('Both setups keep the Witness, Judge, five Good seats, three Evil seats and a single mission shot at 100%, 80%, 60%, 40% and 20% accuracy. The changes are a Vigilante in place of the Villager in seat 3 and a Saboteur in place of the Minion in seat 8. Every row compares the same deals under v8 adaptive reasoning. The last two columns repeat the comparison with an independent set of deals.');
const names={default:'Role defaults',aggressive:'Aggressive',cautious:'Cautious',opportunistic:'Opportunistic',conservative:'Conservative',random:'Random',mixed:'Mixed seats'};
table(['Strategy','Witness and Judge','With swaps','Change (pp)','95% paired interval','Fresh original','Fresh swaps'],profileNames.map(style=>{
  const v=pair('av-swaps','av-both',style);
  return [names[style],wins('av-both',style),wins('av-swaps',style),pp(v.change),pp(v.low)+' to '+pp(v.high),wins('av-both',style,fresh),wins('av-swaps',style,fresh)];
}));
const spread=id=>Math.abs(rate(id,'aggressive')-rate(id,'conservative')).toFixed(2);
p('The gap between aggressive and conservative play was '+spread('av-both')+' points with the original roster and '+spread('av-swaps')+' points with the swaps. At mixed tables, Good led on mission points in '+statRate('av-both','byPointsGood')+' of games with the original roster and '+statRate('av-swaps','byPointsGood')+' with the swaps. The final results include leader victories.');
p('With mixed play, '+fmt(num('av-both','tacticalFails'))+' of '+fmt(num('av-both','tacticalBallots'))+' optional Evil ballots were Fails on the original roster. With the swaps, '+fmt(num('av-swaps','tacticalFails'))+' of '+fmt(num('av-swaps','tacticalBallots'))+' were Fails. The Saboteur can add an extra Fail separately, and the Vigilante can strike on a mission or save a strike for the finale.');
p('## Which lineups to try');
p('The shortlist minimizes the average absolute distance from 50% across role defaults, aggressive, cautious, opportunistic and conservative play within each experiment family. A smaller gap is better. Mixed draws a strategy separately for each seat. Neither mixed nor random play influenced the shortlist. The last two columns use new seeds after selection.');
const picks=families.map(([family,re,base])=>{
  const t=sorted(tables.filter(t=>t.picker&&t.against&&re.test(t.id)))[0];
  return {family,id:t.id,base,against:t.against};
});
table(['Family','Rule and variant ID','Mean gap (pp)','Mixed','Fresh gap (pp)','Fresh mixed'],picks.map(({family,id})=>[
  family,ids.get(id).label.split(' · ').pop()+' ('+id+')',gap(id).toFixed(2),wins(id),gap(id,fresh).toFixed(2),wins(id,'mixed',fresh)
]));
p('These variants had the smallest initial gaps in the shortlist. Match the players’ likely styles and compare the fresh result against the paired control before adopting a change. The Werewolf shortlist includes different starting splits. The BANG! shortlist compares two ways of presenting the Marshal.');
table(['Fresh comparison','Control gap','Variant gap','Control mixed','Variant mixed'],picks.map(({id,against})=>[
  against+' → '+id,gap(against,fresh).toFixed(2),gap(id,fresh).toFixed(2),wins(against,'mixed',fresh),wins(id,'mixed',fresh)
]));
p('## What moved the result');
p('These comparisons reuse the same seeds. Net change is the difference in Good wins. A mechanic can reverse many individual games in both directions while barely moving the aggregate. Positive numbers favor Good.');
compare([['av-final','av-sure'],['av-sure','av-curve'],['av-curve','av-witness'],['av-judge','av-both'],['av-witness','av-both'],['av-both','av-swaps'],
  ['sh-base','sh-scan'],['sh-base','sh-crew'],['sh-joint','sh-deputy'],['badges-6-2','badges-6-3'],
  ['badges-7-3-hidden','badges-7-3-public'],['dealt','dealt-escape'],['ww','ww-scan'],['lone-scan','lone-hunt'],
  ['hollow-scan','hollow-hunt'],['hollow-hunt','hollow-day'],['salem','salem-facts'],['salem','salem-wounds'],['salem-wounds','salem-medic']]);
if(fs.existsSync(path.join(dir,'role-impact.csv'))){
 const [head,...values]=read('role-impact.csv').toString().trim().split('\n').map(line=>line.split(','));
 const impact=values.map(v=>Object.fromEntries(head.map((k,i)=>[k,i<2?v[i]:Number(v[i])])));
 p('## Which characters changed the most games?');
 p('The [role comparison](role-impact.csv) replays '+fmt(impact.length*n)+' additional mixed-strategy games across '+new Set(impact.map(x=>x.id)).size+' fixed rosters. It uses the guide’s comparison switch to suppress one role’s powers and special ally knowledge while keeping its seat, team and ballot. The change shows Good’s win rate with that role active minus its rate with the role suppressed. It includes subsequent differences in player decisions. This is separate from changing only one ability.');
 table(['Variant','Suppressed role','Good with role','Good without','Change (pp)','Winners changed'],impact.slice(0,10).map(x=>[x.id,x.role,pct(x.goodWith),pct(x.goodWithout),pp(x.change),fmt(x.flips)]));
}
p('## Avalon · Timing and risk');
p('The eight-player final-shot control deals Seer, four ordinary Good seats, Assassin, Insider and Minion. The Seer leads Good. The named Hidden Court lineup is a separate control. The new mission-shot versions remove the finale shot. A Witness is a duty on a Good seat. The Judge is an office on an ordinary Good seat.');
styleTable(['av-final','av-sure','av-curve','av-witness','av-judge','av-both','av-swaps','av-zero','av-long','av-floor','court','court-curve']);
p('In the control, Good led on points in '+statRate('av-final','byPointsGood')+' of games. Leader deaths changed '+fmt(stat('av-final','evilOverrides'))+' of those Good outcomes to Evil. The table below counts mission attempts and successful accuracy rolls before defenses. A 100% shot can still be blocked.');
cTable(['av-sure','av-curve','av-witness','av-judge','av-both','av-swaps','av-zero','av-long','av-floor'],
  ['Attempts','Accurate','Identified','Tips','Public claims','Trials','Executions'],id=>
    ['assassinAttempts','assassinHits','witnessIDs','witnessTips','witnessAccusations','trials','executions'].map(k=>num(id,k)));
p('With both Witness and Judge, identification succeeded on '+pct(num('av-both','witnessOnIDs'),num('av-both','witnessOnChecks'))+' of on-crew checks and '+pct(num('av-both','witnessOffIDs'),num('av-both','witnessOffChecks'))+' off crew. The ten-mission curves use 100/91/82/73/64/56/47/38/29/20 and 100/80/60/40/20 followed by five more 20s. Only missions actually played advance accuracy.');
table(['Seats','Final shot','Declining shot','Change (pp)'],[5,6,7,8,9,10].map(size=>{
  const a=size===8?'av-final':'av-'+size,b=size===8?'av-curve':'av-curve-'+size;
  return [size,wins(a),wins(b),pp(rate(b)-rate(a))];
}));
p('## Secret Hitler · Why the election matters');
p('The eight-seat study control uses five ordinary Good seats, the Usurper, Chamberlain and Insider. Each intervention runs independently. Compare deputy against joint to isolate the office. The crew version asks for approval after two actual failures. Compare the private orders and term limit tests against joint. The separate Last Election lineup also has a Chancellor, whose veto is disabled in joint elections.');
cTable(['sh-base','sh-scan','sh-crew','sh-joint','sh-deputy','sh-orders','sh-term','last-election','last-joint','last-orders'],['Evil on crew','Eligible votes','Claims','Claim flips','Disputes','Next approval'],
  id=>[evilOn(id),num(id,'eligibleElections'),num(id,'mandates'),stat(id,'claimFlips'),num(id,'disputes'),pct(num(id,'nextApprovals'),num(id,'nextVotes'))]);
p('Claim flips count games where a winning election claim changed the points outcome. Eligible votes count election events after the failure threshold. A game can have several. Good investigated '+fmt(num('sh-scan','investigations'))+' times. The separate crew gate approved '+fmt(num('sh-crew','crewApprovals'))+' of '+fmt(num('sh-crew','crewVotes'))+' proposals.');
p('## BANG! · Faction counts, Marshal and Renegade');
p('Each row identifies players, then Evil seats. The Renegade has a Good ballot. Badges are fixed. Hidden and public Marshal tests keep identical rosters, give the Vigilante the Marshal duty and exclude that seat from secret leadership. Six-player 3–3 replaces the ordinary Good seat with a Minion.');
cTable(['badges-5-2','badges-6-2','badges-6-3','badges-7-3','badges-5-2-public','badges-6-2-public','badges-6-3-public','badges-7-3-hidden','badges-7-3-public','crossfire'],
  ['First approval','Rejected proposals','Marshal attacks','Nominations','Good nominees'],id=>[
    pct(num(id,'firstApprovals'),num(id,'firstVotes')),num(id,'proposalLosses'),num(id,'marshalAttacks'),num(id,'marshalNominations'),num(id,'marshalGoodNominations')]);
p('At seven players, the dealt versions draw a second character for every seat from the prior 16-role deck. The static versions retain only the badges. The easier goal drops the leader death requirement. All four versions require survival and participation on one pass and one failure. The escape counters one direct hit. Displacement columns score the same finishes with exclusive Renegade victory taking priority.');
cTable(['dealt','dealt-easy','dealt-escape','dealt-both','badges-7-3','static-easy','static-escape','static-both'],
 ['Alive','Missions served','Leader fell','Escapes','Goal','Sole survivor','Displaced Good','Displaced Evil'],id=>[
   statRate(id,'reneAlive'),mean(id,'renegadeServed'),statRate(id,'leaderDeath'),num(id,'escapes'),statRate(id,'renegade'),
   stat(id,'sole'),stat(id,'displacedGood'),stat(id,'displacedEvil')]);
compare([['dealt','dealt-easy'],['dealt','dealt-escape'],['dealt-escape','dealt-both'],['dealt-easy','dealt-both']]);
p('## Werewolf · Isolating the hunt');
p('All these tables have eight seats. The adapted study starts with three Evil players. The solo wolf and two-wolf controls use the earlier booklet counts. Scan gives the investigator a repeatable private read on apparent affiliation. Hunt adds a joint pack attack. Day adds a village vote. Long raises the cycle cap to ten. Pack and parity each add one ending to Long. Both enables immediate Good victory after pack elimination and an Evil parity check after the round.');
for(const k of ['ww','lone','hollow']){
  p('### '+ids.get(k).evil+' Evil · '+ids.get(k).label);
  cTable(['','-scan','-hunt','-day','-long','-pack','-parity','-both',...(k==='hollow'?['-rest','-guard','-rescue','-strike']:[])].map(x=>k+x),
    ['Evil on crew','Scans','Repeat scans','Hunts','Day verdicts','Parity wins','Pack cleared','Mean missions'],id=>[
      evilOn(id),num(id,'scans'),num(id,'repeatScans'),num(id,'hunts'),num(id,'dayVerdicts'),stat(id,'byParity'),stat(id,'byPack'),mean(id,'missions')]);
}
p('The final four two-wolf runs add a rest after a hunt, rotating protection, a one-use rescue and a separate healer strike in sequence. The variants with the same participants and assignment but different endings can branch into different later missions.');
p('## Salem · Disclosure and health');
p('Night Watch uses the existing eight seats. Advance disclosure is a simultaneous choice before a night hit, even for a player who would never have been hit. Secrets offers a defensive reveal on a hit instead. Counts refer to events, including multiple events in a game.');
cTable(['salem','salem-facts','salem-secrets','salem-wounds','salem-medic'],
  ['Advance reveals','Night saves','Reveals on hit','Wounds','Treatments','Executions','Deaths'],id=>[
    ...['nightDisclosures','nightSaves','secretsRevealed','wounds','healed','executions'].map(k=>num(id,k)),stat(id,'deaths')]);
p('The next test keeps the eight-seat Avalon mission shot at 100%. A persistent injury, secret, one- or two-mission poison and three recovery choices replace classic damage. Poison and bruise variants override just the mission strike in a private copy of the character book. Only fully reproducible built-in settings enter the game builder’s picker.');
cTable(['av-sure','av-wounds','av-secrets','poison-1','poison-1-medic','poison-2','poison-2-medic','bruise-natural','bruise-treatment','bruise-either'],
  ['Deaths','Poison deaths','Recovered','Returned after treatment','Missed seats','Crew mean','Early wound finales'],id=>[
    stat(id,'deaths'),num(id,'poisonDeaths'),num(id,'recovered'),num(id,'returnsAfterTreatment'),num(id,'woundedMisses'),
    (num(id,'crewSeats')/stat(id,'missions')).toFixed(2),num(id,'earlyWoundFinale')]);
p('Missed seats count player-missions spent wounded, even if the captain would have left that player off the crew. A return means becoming eligible for a later crew. Timers count subsequent completed missions. A deadline that never arrives causes no death.');
p('## Sabotage as a separate control');
p('Keep the same seat strategies and alter only the ballot decision. The 25% and 75% arms override ordinary Evil ballot choices. Forced ballots and special mission rules are still binding. These arms use a custom behavior profile and are excluded from picker recommendations.');
table(['Lineup','25% Fail','Usual behavior','75% Fail','Change from 25% to 75%'],['av-curve','sh-base','badges-7-3','ww-scan','salem'].map(id=>[
  id,wins(id+'-rate-25'),wins(id),wins(id+'-rate-75'),pp(rate(id+'-rate-75')-rate(id+'-rate-25'))+' pp']));
p('## Reading the evidence');
p('- Each of the '+tables.length+' initial configurations uses '+fmt(n)+' paired deals per profile. The '+chosen.length+' selected variants and controls repeat with a fresh seed range. The v8 model uses adaptive reasoning. Within each batch, the paired lineups share shuffled seat names and decision seeds. Changing decisions can change which events are reached. A paired difference measures the effect of a rule in this model.');
p('- The five table-wide profiles set role defaults, aggressive, cautious, opportunistic and conservative choices. Random play is a stress test. Mixed assigns the five non-random styles independently to seats using the earlier study schedule. It is separate from the default Mixed Evil ballot setting.');
p('- Mean gap is the average absolute deviation from 50% in percentage points. [Rankings](rankings.csv) lists each modeled strategy, including the random stress test. The picker includes '+tables.filter(t=>t.picker).length+' additional static configurations and supports six table-wide profiles plus the independently drawn mix of styles per seat. Choose the seat mix to compare rates with the mixed results on this page.');
p('- [Outcome data](outcomes.csv) has Wilson 95% intervals for each Good share. [Paired comparisons](paired-comparisons.csv) include net changes in percentage points, approximate 95% intervals from per-deal differences and raw flips in each direction. Individual pair intervals do not account for searching many configurations. The fresh runs reduce that selection risk. At 10,000 games, a 50% share has about ±0.98 percentage points of sampling error before modeling error.');
p('- [Power usage](power-usage.csv) counts games in which each powered character was present, activated or unused and totals its activations. A passive report can count as an activation. Added duties and global rules have event counts in the outcome file. [Lineups](tables.json) contain stable character IDs and exact rules. The study does not assign a causal interpretation to raw activation counts.');
p('- [Raw totals](results.json) distinguish scoring, a single leader death, same-wave leader deaths, a sealed claim, pack elimination and parity. A claim flip compares the final winner with the mission score outcome on the same finish. An early-ending score is partial. [Winner bytes](winners.bin) are one byte per game in results-row order, then increasing game index. Good is one and Evil is zero.');
p('## Reproduce');
p('Run from the source directory in the delivered folder with Bun, Node.js and the Ajv installation described in the guide. The study itself uses only Node built-ins and the compiled guide. The seed for game i is the unsigned 32-bit sum of the starting seed and i × 0x9e3779b9. Starting seeds are '+initial+' and '+fresh+'.');
p('~~~sh\nbun build.ts --prepare-study\nnode win-study.cjs\nnode v7-study.cjs\nnode mixed-study.cjs\nnode v7-attribution.cjs\nnode v7-report.cjs\nbun build.ts\nnode v7-study-check.cjs\n~~~');
p('The extra BANG! cards are dealt without replacement from the same 16-card deck as the earlier study. The entire deal is redrawn on a side conflict. See [the variant definitions](../source/v7-variants.cjs) and [paired runner](../source/v7-study.cjs).');
p('Simulation input digest · '+key);
write('REPORT.md',lines.join('\n'));
console.log('Report written to',dir,'with',full.length,'cells,',pairs.length,'paired comparisons and',ranks.length,'fixed tables.');
for(const {id,family} of picks)console.log(family,id,'mixed',wins(id),'fresh',wins(id,'mixed',fresh),'gap',gap(id).toFixed(2));
const data={n,total,tables:tables.map(({id,label,size})=>({id,label,size})),initial,
 rows:rows.map(({id,profile,start,stats,counters,powers})=>({id,profile,start,...stats,...counters,
   // In this lineup the Saboteur hides at deal, then may add one Fail.
   ...(id==='av-swaps'?{vigilanteStrikes:powers.vigilante.uses,
     saboteurBonus:powers.saboteur.uses-powers.saboteur.dealt}:{})
 })),pairs};
write('index.html',fs.readFileSync('v7-report.html','utf8').replace('{{DATA}}',()=>JSON.stringify(data).replace(/</g,'\\u003c')));
