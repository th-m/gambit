'use strict';
// Derive all rates, paired estimates, examples and checks from recorded outcomes.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {ids,profiles,scored,base,defaults,independent,ref,source,settingsID,scenarios,get,load,save,lookup,compare,seedAt,policy,gSnapshot,gTrace,gCompact,tables,checkArchive,dir}=require('./v9-study.cjs');
const {rank,advance,choose,single,all,starts,counts,checkSeeds}=require('./v9-screen.cjs');
checkSeeds();
const archive=load('baseline'),one=load('single'),grid=load('screen'),refine=load('refine'),q=load('qualify'),v=load('validate');
const observed=get('observed.json'),winners=get('profiles.json');
const [A,B]=ids,own=id=>id===A?'Original':'Swaps',names={default:'Role defaults',aggressive:'Aggressive',cautious:'Cautious',opportunistic:'Opportunistic',conservative:'Conservative',random:'Random',mixed:'Mixed seats'};
const tags=Object.fromEntries(Object.entries(winners).map(([k,s])=>[k,settingsID(s)])),shared=tags.Shared;
checkArchive(archive);
assert.equal(observed.source,source);
assert.deepEqual(one.settings,scenarios([base,...single]));
assert.deepEqual(grid.settings,scenarios([base,...all]));
assert.deepEqual(refine.settings,advance(grid,12));
assert.deepEqual(q.settings,advance(refine,3));
assert.deepEqual(choose(q),winners);
assert.deepEqual(v.settings,scenarios([base,{coordination:0},...Object.values(winners)]));
assert.deepEqual(get('selection.json'),{source,starts,counts,finalists:Object.keys(q.settings),winners});
const stages={baseline:archive,single:one,screen:grid,refine,qualify:q,validate:v};
let total=0;
for(const [label,data] of Object.entries(stages)){
 assert.equal(data.n,counts[label]);assert.equal(data.start,starts[label]);
 const expected=new Set(Object.keys(data.settings).flatMap(tag=>ids.flatMap(id=>profiles.map(p=>[tag,id,p].join('/')))));
 const controls=Object.fromEntries(ids.map(id=>[id,lookup(data.rows,defaults,id,'random')]));
 for(const r of data.rows){
  assert(expected.delete([r.tag,r.id,r.profile].join('/')));
  assert.equal(r.n,data.n);assert.equal(r.start,data.start);assert.equal(r.good,r.points+r.overrideGood-r.overrideEvil);
  if(r.profile==='random')assert(controls[r.id].outcomes.equals(r.outcomes));
 }
 assert.equal(expected.size,0);
 if(data!==archive)assert.deepEqual(rank(data),get(label+'-rank.json'));
 total+=data.n*data.rows.length;
}
for(const r of v.rows){
 const o=lookup(observed.rows,r.tag,r.id,r.profile);
 assert.equal(o.fails,r.fails);assert.equal(o.shot1+o.shot2+o.shot3+o.shot4+o.shot5,r.shots);
 Object.assign(r,o);
}
const N=x=>x.toLocaleString('en-US'),rate=(x,n=10000)=>100*x/n,pc=(x,n,d=2)=>rate(x,n).toFixed(d)+'%',pp=x=>(x>0?'+':'')+x.toFixed(2);
const cell=(id,p,tag=shared,d=v)=>lookup(d.rows,tag,id,p);
const csv=(file,rows)=>{const keys=Object.keys(rows[0]);save(file,[keys.join(','),...rows.map(r=>keys.map(k=>r[k]).join(','))].join('\n')+'\n')};
const peers=(after,before,experiment)=>{
 assert.equal(after.dealHash,before.dealHash);
 const {raised,lowered,change,low,high}=compare(after,before);
 return {experiment,strategy:after.profile,seed:after.start,games:after.n,afterLineup:after.id,beforeLineup:before.id,after:after.tag,before:before.tag,afterGood:after.good,beforeGood:before.good,toGood:raised,toEvil:lowered,changePP:change,low95PP:low,high95PP:high};
};
const swap=p=>peers(cell(B,p),cell(A,p),'swap_roles');
const effect=(r,tag=defaults,d=v,key='behavior')=>peers(r,cell(r.id,r.profile,tag,d),key);
const deltas=profiles.map(swap);
for(const r of v.rows){
 if(r.tag!==defaults)deltas.push(effect(r));
 if(r.tag===shared)deltas.push(effect(r,independent,v,'shared_vs_independent'));
 if(r.tag===tags[own(r.id)])deltas.push(effect(r,shared,v,'individual_vs_shared'));
}
csv('paired.csv',deltas);
csv('single.csv',one.rows.map(r=>effect(r,defaults,one,'single')));
csv('qualify.csv',q.rows.map(r=>effect(r,defaults,q,'qualification')));
function wilson(x,n){
 const p=x/n,z=1.96,den=1+z*z/n,c=(p+z*z/(2*n))/den,w=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;
 return {goodLow95:+(100*(c-w)).toFixed(3),goodHigh95:+(100*(c+w)).toFixed(3)};
}
csv('rates.csv',v.rows.map(({outcomes,...r})=>({
 ...r,goodPct:r.good/100,evilPct:(r.n-r.good)/100,gapToEvenPP:Math.abs(r.good-5000)/100,outsideBandPP:Math.max(0,Math.abs(r.good-5000)-500)/100,evil:r.n-r.good,...wilson(r.good,r.n),
 inBand:r.profile==='random'?'unscored':Math.abs(r.good-5000)<=500,
 ...v.settings[r.tag],mistakes:r.mistakes,mistakesPct:v.settings[r.tag].mistakes
})));
const intervals=a=>pp(a.changePP)+' ('+pp(a.low95PP)+' to '+pp(a.high95PP)+')';
const summary=(tag,group)=>{
 const cells=v.rows.filter(r=>r.tag===tag&&group.includes(r.id)&&scored.includes(r.profile));
 const gap=r=>Math.abs(r.good-5000)/100;
 const worst=cells.sort((a,b)=>gap(b)-gap(a))[0];
 return {inside:cells.filter(r=>gap(r)<=5).length,total:cells.length,limiting:worst.profile,lineup:worst.id,good:worst.good/100,gap:gap(worst),outside:+Math.max(0,gap(worst)-5).toFixed(2)};
};
save('summary.json',{total,source,validation:starts.validate,shared:summary(shared,ids),original:summary(tags.Original,[A]),swaps:summary(tags.Swaps,[B]),swapEffects:profiles.map(swap)});
const clean=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fraction=r=>pc(r.good,r.n);
const pretty=(s)=>s.coordination+'% coordination · '+s.deduction+' deduction · '+s.bluffing+' bluffing · '+s.sharing+' sharing · '+s.mistakes+'% mistakes';
const toHTML=s=>clean(s).replace(/\[([^\]]+)\]\(([\w/.\-#]+)\)/g,'<a href="$2">$1</a>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>');
const template=(title,body)=>'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+clean(title)+' · Gambit</title><style>'+
  'html{background:#0c1927;color:#ecf2f7;font:16px/1.6 system-ui,sans-serif;scroll-padding:20px}*{box-sizing:border-box}body{margin:auto;width:min(1050px,92%);padding:2em 0 6em}header{font-size:.78rem;letter-spacing:.17em;font-weight:800;color:#ffcc59}nav{display:flex;gap:1em;flex-wrap:wrap;font-size:.9em;margin:1em 0}a{color:#ffcf68;text-underline-offset:3px}a:focus,div:focus{outline:2px solid white}h1,h2,h3{color:#fff2d3;line-height:1.12}h1{font-size:clamp(2rem,6vw,3.6rem);margin:.5em 0}h2{font-size:1.7rem;border-top:1px solid #365065;margin:1.7em 0 .5em;padding-top:1.2em}p,li{max-width:85ch;color:#d2dfe9}strong{color:#fff3d3}code,pre{background:#13273a;color:#ffdf92;overflow-wrap:anywhere}pre{padding:1em;white-space:pre-wrap}summary{font-weight:700;color:#ffcf68;cursor:pointer;padding:.7em 0}div{overflow-x:auto;border-radius:.6em;margin:1em 0;border:1px solid #365065}table{font-size:.92em;width:100%;border-collapse:collapse;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}th,td{padding:.64em .75em;background:#12293b}th{color:#ffe9b4;background:#1e3b51}tr:nth-child(2n) td{background:#102134}td:first-child,th:first-child{text-align:left;position:sticky;left:0;font-weight:650}td.inside{color:#7ce2bd;font-weight:800}td.outside{color:#ffbc99}small{color:#b2c8d8}.story{border-left:4px solid #ffc54b;padding:.8em 1em;background:#142939;max-width:none;font-size:1.1em}@media(max-width:550px){table{font-size:.84em}td,th{padding:.6em}body{width:94%}}@media print{div{overflow:visible}table{font-size:9pt}body{width:98%}}'+
  '</style><header>GAMBIT &nbsp; / &nbsp; AVALON &nbsp; / &nbsp; 08 SEATS</header><main><h1>'+clean(title)+'</h1>'+body+'</main></html>';
let html='<nav><a href="#compare">Win rates</a><a href="#settings">Settings</a><a href="#decisions">Decisions</a><a href="#replays">Replays</a><a href="#methods">Methods</a><a href="../gambit-characters.html">Character guide</a></nav>';
const title='Can both lineups reach 50/50?',md=['# '+title];
function h(id,text){html+='<h2 id="'+id+'">'+clean(text)+'</h2>';md.push('## '+text)}
function p(text,accent=false){md.push(text);html+='<p'+(accent?' class="story"':'')+'>'+toHTML(text)+'</p>'}
function table(headers,rows,highlight=[]){
 md.push([headers,headers.map(()=>'---'),...rows].map(row=>'| '+row.join(' | ')+' |').join('\n'));
 html+='<div tabindex="0" role="region" aria-label="'+clean(headers.join(', '))+'"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+clean(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((s,i)=>{
  const x=parseFloat(s),clazz=highlight.includes(i)&&row[0]!=='Random'?(x>=45&&x<=55?'inside':'outside'):'';
  return '<td class="'+clazz+'">'+toHTML(s)+'</td>';
 }).join('')+'</tr>').join('')+'</tbody></table></div>';
}
p('**The two extra roles get closest.** With their own settings, five of six strategies put Good between 45% and 55%. Conservative still favors Evil at 56.59%. No selected profile passed every strategy on fresh deals.',true);
p('[Open the Avalon lab](../gambit-characters.html#avalon) and set the seed to **1691172581** for the fresh results. Select the same profile and play style for both lineups. Seed 810209923 reproduces the earlier v8 comparison.');
p('The original lineup uses a Seer, four Villagers including the Judge, an Assassin, an Insider and a Minion. The second gives seat 3 the Vigilante and replaces the Minion in seat 8 with the Saboteur. Both include the Witness, a Seer leader for Good, a random Evil leader and mission-only Assassin chances of 100%, 80%, 60%, 40% and 20%.');
p('Each cell uses 10,000 held-out games. The target applies to each of six styles separately. Random is an unscored stress test. The fixed rules and player inputs make it possible to compare the same deal across settings.');
h('compare','Good wins by strategy');
p('Use the **Shared** columns to compare the roles directly. A positive difference means the two replacements helped Good. Parentheses give paired 95% intervals in percentage points.');
table(['Style','Original · shared','Swaps · shared','Swaps − original, pp','Original · own','Swaps · own'],profiles.map(s=>[names[s],fraction(cell(A,s)),fraction(cell(B,s)),intervals(swap(s)),fraction(cell(A,s,tags.Original)),fraction(cell(B,s,tags.Swaps))]),[1,2,4,5]);
p('For Mixed seats the swaps gained **9.94 points** under identical behavior. Of 10,000 matched games, 2,229 switched to Good and 1,235 to Evil. Three styles then favored Good above 55% and Conservative stayed below 45%.');
table(['Settings','In band','Limiting lineup','Limiting style','Good','Gap to 50','Outside band'],[['Shared',shared,ids],['Original only',tags.Original,[A]],['Swaps only',tags.Swaps,[B]]].map(([label,tag,group])=>{
 const s=summary(tag,group);return [label,s.inside+' of '+s.total,own(s.lineup),names[s.limiting],s.good.toFixed(2)+'%',s.gap.toFixed(2)+' pp',s.outside.toFixed(2)+' pp'];
}));
p('**Both teams.** Each cell below gives Good / Evil, then the absolute distance from 50% in points. Random is shown for reference only.');
const split=r=>fraction(r)+' / '+pc(r.n-r.good,r.n)+' · '+(Math.abs(r.good-5000)/100).toFixed(2);
table(['Style','Original · shared','Swaps · shared','Original · own','Swaps · own'],profiles.map(s=>[names[s],split(cell(A,s)),split(cell(B,s)),split(cell(A,s,tags.Original)),split(cell(B,s,tags.Swaps))]));
p('Switching from shared to lineup-specific settings changes the behavior assumptions. For Swaps, 5% mistakes trim the high rates. Conservative moves by −0.35 points, with an interval from −1.43 to +0.73, so the direction is uncertain. Treat this as sensitivity to how humans play. The setting should never force a live player to make an error.');
h('settings','Five controls, fixed rules');
table(['Profile','Coordination','Deduction','Bluffing','Sharing','Mistakes'],Object.entries({'v8':base,Independent:{...base,coordination:0},...winners}).map(([name,b])=>[name,b.coordination+'%',b.deduction,b.bluffing,b.sharing,b.mistakes+'%']));
for(const id of ids){
 const label=own(id);
 p('**'+label+'** · The v8 default and independent control below use the same fresh deals as both selected settings. Independent switches off priority among known Evil allies. All other defaults remain active.');
 table(['Style','v8','Independent','Shared','Own','Shared − v8, pp','Own − shared, pp'],profiles.map(s=>{
   const a=cell(id,s),b=cell(id,s,tags[label]);
   return [names[s],fraction(cell(id,s,defaults)),fraction(cell(id,s,independent)),fraction(a),fraction(b),intervals(effect(a)),intervals(peers(b,a))];
 }),[1,2,3,4]);
}
p('The 14 single changes and their control used a separate set of 10,000 deals per cell. Expert deduction alone helped the original lineup most. In Aggressive it raised Good from 24.91% to 31.69%. For Swaps, independent votes alone moved Aggressive from 30.33% to 40.21%. Neither change by itself reached the target. [All single-control effects](single.csv)');
h('decisions','How the decisions changed');
p('Look at Conservative and Aggressive under the same shared settings. Conservative waits before the Assassin fires. Its Judge holds fewer trials, and more crews include Evil. Aggressive allies often both submit Fail early, giving the table a stronger clue when those votes appear in the public count.');
const pct=(x,n=10000)=>pc(x,n,1);
table(['Lineup · style','Evil on crew','Fail votes','Both Fail, M1–2','M1 shot','Trial','Good by score','Good overall'],ids.flatMap(id=>['aggressive','conservative','mixed'].map(s=>{
 const r=cell(id,s);return [own(id)+' · '+names[s],pct(r.crewsWithEvil,r.missions),pct(r.fails,r.eligible),pct(r.dualEarly,r.pairsEarly),pct(r.shot1,r.n),pct(r.trials,r.n),pc(r.points),fraction(r)];
})));
p('Crew rates use missions. Fail rates use unforced Evil ballots. Both Fail counts pairs of mutually informed Evil voters on missions 1 and 2, before a deciding score. A crew with three such voters supplies three pairs. Shot and trial rates use games. These are observed behaviors and can move together.');
p('**Conservative, original lineup.** Better reads help Good reach 47.75% on mission points. Leader outcomes then cost a net 9.88 points. The Seer dies in 31.68% of games and the Evil leader in only 5.58%. Swaps reverses the pressure. Good wins just 35.78% on points but finishes at 43.76%.');
table(['Lineup · Mixed seats','Early double Fail','Evil on crew','Trials','Good leader dies','Evil leader dies','Good by score','Good overall'],ids.flatMap(id=>[[defaults,'v8'],[independent,'independent'],[shared,'shared'],[tags[own(id)],'own']].map(([tag,set])=>{
 const r=cell(id,'mixed',tag);return [own(id)+' · '+set,pct(r.dualEarly,r.pairsEarly),pct(r.crewsWithEvil,r.missions),pct(r.trials),pct(r.leaderGood),pct(r.leaderEvil),pc(r.points),fraction(r)];
})));
p('**Why the swaps matter.** The Minion lacks an ally list. The Saboteur recognizes allies and can add a Fail. The Vigilante contributes a second source of lethal attacks. Under Shared with Mixed seats, the two leader death rates shift from 30.20% Good and 13.91% Evil to 31.29% and 39.30%. Swapping both at once measures their combined effect. In a real playtest, log the early double Fail rate and first Assassin shot before trusting these assumptions.');
h('replays','Replay the hardest matchups');
p('Each example shows the first held-out deal for the limiting style. The timeline includes private roles, strategic suggestions and the public sequence. Examples illustrate decisions and do not estimate rates.');
const examples=[];
for(const id of ids)for(const [label,tag] of [['Shared',shared],[own(id),tags[own(id)]]]){
 const r=summary(tag,[id]),s=r.limiting,seed=v.start,strategy=policy(s,seed,8)||{preset:'default',players:{},rules:[]};
 const name='replay-'+own(id).toLowerCase()+'-'+(tag===shared?'shared':'own'),title=own(id)+' · '+(tag===shared?'Shared':'Own')+' · '+names[s];
 const setup=gSnapshot({...tables[ids.indexOf(id)],behavior:v.settings[tag],seed},seed,strategy);
 const t=gTrace(setup),record={title,setup,mode:'review',answers:gCompact(t.choices),seat:0,muted:-1};
 assert.equal(+(t.game.winner==='good'),cell(id,s,tag).outcomes[0]);
 assert.deepEqual(gCompact(gTrace(setup,record.answers).choices),record.answers);
 save(name+'.json',record);
 const who=i=>t.game.players[i].name;
 const grouped=Object.groupBy(t.choices,c=>c.info.phase);
 let body='<nav><a href="index.html#replays">Return to the study</a><a href="'+name+'.json">Replay JSON</a></nav>';
 body+='<p>First validation deal · Seed '+seed+' · '+pretty(v.settings[tag])+'</p><p class="story">Director view includes private identities, suggestions and responses. The result appears at the end.</p>';
 body+='<h2>Seats</h2><ol>'+t.game.players.map(a=>'<li>'+clean(a.name+' · '+setup.book[a.r].name+(a.office!=null?' + '+setup.book[a.office].name:'')+' · '+a.side+(a.leader?' leader':''))+'</li>').join('')+'</ol>';
 for(const phase of [...new Set(t.events.map(e=>e.phase))]){
   const events=t.events.filter(e=>e.phase===phase);
   body+='<h2>'+clean(phase)+'</h2><ol>'+events.filter(e=>e.to==='table').map(e=>'<li>'+clean(e.text)+'</li>').join('')+'</ol>';
   const choices=grouped[phase]||[];
   if(choices.length)body+='<details><summary>'+choices.length+' decisions · Director only</summary><ol>'+choices.map(({answer,info:d})=>'<li><strong>'+clean(who(d.seat)+' · '+d.title+' → '+(answer.map(x=>d.options.find(o=>String(o.id)===x).label).join(', ')||'Abstain'))+'</strong><br><small>'+clean(d.reason)+'</small></li>').join('')+'</ol></details>';
   body+='<details><summary>Private notes and resolution</summary><ol>'+events.filter(e=>e.to!=='table').map(e=>'<li><strong>'+clean(Array.isArray(e.to)?e.to.map(who).join(', '):'Director')+'</strong> · '+clean(e.text)+'</li>').join('')+'</ol></details>';
 }
 body+='<p class="story">'+clean((t.game.winner==='good'?'Good':'Evil')+' wins · '+t.game.reason)+'</p>';
 save(name+'.html',template(title,body));
 examples.push(['['+title+']('+name+'.html)',r.good.toFixed(2)+'%',N(t.choices.length),'[Replay JSON]('+name+'.json)']);
}
table(['Replay','Good overall','Decisions','Snapshot'],examples);
h('methods','Reproduction and limits');
p('The six stages used **'+N(total)+' simulated games**. Ten thousand distinct deals were shared across all strategies and settings in validation. Each deal kept the lineup seats, names, initial captain order, leaders, Witness and mixed styles fixed across matching runs. The selected characters differ in seats 3 and 8. Decisions can change later captains, crews, actions, deaths and outcomes.');
const labels=['Archive replay','Single control','Grid screen','Shortlist','Finalists','Fresh validation'];
table(['Stage','Seed','Settings','Games per cell','Games','Data'],Object.entries(stages).map(([label,d],i)=>[labels[i],String(d.start),Object.keys(d.settings).length,N(d.n),N(d.rows.length*d.n),'[JSON]('+label+'.json)']));
p('The archive replay matched all 140,000 v8 winner bytes for these two lineups. The 14 independent Good counts and both directions of the winner changes matched the earlier cover experiments. Mixed seats reproduced 32.65% and 33.36% Good with priority, then 36.53% and 47.08% without it. Fresh draws naturally give different percentages. [Archive check](baseline.csv)');
p('The screen crossed coordination at 0, 25, 50, 75 and 100%, three levels each for deduction, bluffing and sharing, and mistakes at 0, 5, 10, 15 and 20%. In each scope we ranked the largest absolute gap to 50% first, then mean absolute gap and settings ID. The top 12 from each scope advanced to refinement, then the top 3 per scope advanced to qualification. Each round kept v8 and independent as controls. Short trials can eliminate a strong candidate by chance.');
p('We froze the three winners of qualification before running validation. A shared pass needs all 12 scored cells between 45% and 55% inclusive. An individual pass needs its six. Random stayed identical within each lineup and stage across settings. Its policy can force a verdict with one suspect, so it stays outside the score. Mixed deals draw the five nonrandom styles per seat.');
p('The 95% intervals for differences use the paired sample standard error of Good indicators on matched seeds. Each pair contributes +1, 0 or −1. Intervals describe simulation noise under fixed settings, without a multiple-comparison adjustment. They do not account for real-world behavior, model error or search uncertainty. Individual win-rate intervals use the Wilson method.');
p('**Decision model.** Coordination gates the agreed name order only when enough known allies have priority and the mission is away from match point. Lower coordination keeps the score and style logic. Novice, intermediate and expert deduction multiply uncertain reads by 0.5, 1 or 1.65 and retain 72%, 92% or 98% of prior suspicion each mission. Known facts stay fixed.');
p('Secretive, selective and open sharing scale a seat’s chance to speak by 0.4, 1 or 1.65. Medium bluffing keeps v8 statement weights. Low and high use a noisy delivery strength of 0.58 or 1.42. A bluff sounds convincing 14.25% or 85.75% of the time. Other claims get a 50% chance. Listeners receive the delivery and statement. Mistakes switch to another legal choice when possible. Explicit seat and table rules, manual decisions and Random take priority.');
p('**Verification files.** [All validation rates](rates.csv) · [Paired changes](paired.csv) · [Finalist effects](qualify.csv) · [Frozen selection](selection.json) · [Roster and abilities](reference.json) · [Validation decisions](observed.json) · [Winner bytes](validate-winners.bin.gz) · [Starting deals](validate-deals.bin.gz)');
p('Each stage stores compressed winners in JSON row order with one byte per game, Good 1 or Evil 0. Each 27-byte starting record stores eight name indices, eight captain-order seat indices, Good and Evil leader indices, the Witness and eight style indices. Refer to the name and profile arrays in the runner for the index order. The records are grouped by style, then deal. A replay of all 700,000 validation games extracted the pair and shot counts and matched every archived result in that stage.');
p('Run from the source folder with Node.js 22 or newer. The first three commands repeat the experiments. The last two check the decision model and regenerate this report from recorded games.');
const commands='node v9-study.cjs\nnode v9-screen.cjs\nnode v9-observe.cjs\nnode v9-behavior-check.cjs\nnode v9-report.cjs';
html+='<pre>'+commands+'</pre>';md.push('~~~sh\n'+commands+'\n~~~');
p('Deal j uses the unsigned low 32 bits of seed + j × 2654435769, beginning at j = 0. The model fingerprint includes the frozen reference fixture, simulator and policy source. [Runner](../source/v9-study.cjs) · [Search](../source/v9-screen.cjs) · [Decision audit](../source/v9-observe.cjs) · [Guide](../gambit-characters.html)');
save('README.md',md.join('\n\n')+'\n');save('index.html',template(title,html));
console.log('Verified',N(total),'games, archived controls, stage selection, matched deals and four replays.');

