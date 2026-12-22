'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
process.chdir(__dirname);
const {primary:initial,n,key,rows,profiles}=require('../avalon/results.json');
assert.equal(key,require('./v7-study.cjs').fingerprint());
const labels={'av-both':'Witness and Judge','av-swaps':'Vigilante and Saboteur','av-final':'Final shot only'};
const tableNames={};
const data=rows.map(r=>{
 const id=r.model+'/'+r.id;
 tableNames[id]=labels[r.id]+' ('+r.model+')';
 const {good,evil,missions,byPointsGood,byLeader,byDouble,goodOverrides,evilOverrides,deaths}=r.stats;
 const {failed,evilPresent,rejections,assassinAttempts,assassinHits,witnessIDs,trials,executions}=r.counters;
 return {id,start:r.start,profile:r.profile,good,evil,missions,byPointsGood,byLeader,byDouble,goodOverrides,evilOverrides,deaths,
   failed,evilPresent,rejections,assassinAttempts,assassinHits,witnessIDs,trials,executions,eligibleBallots:r.eligibleBallots,
   failBallots:r.failBallots,saboteurBonus:r.bonusUses,vigilanteStrikes:r.powers.vigilante?.uses};
});
const tables=Object.entries(tableNames).map(([id,label])=>({id,label,size:8}));
const [head,...lines]=fs.readFileSync('../avalon/paired.csv','utf8').trim().split('\n');
const pairs=lines.map(line=>{
 const keys=head.split(','), r=Object.fromEntries(line.split(',').map((v,i)=>[keys[i],v]));
 const {before:control,after:id,profile}=r;
 const start=+r.start,roster=r.kind==='roster',code=id.split('/')[1];
 assert.equal(n,+r.n);assert.equal(+r.flips,+r.toGood + +r.toEvil);
 const label=roster?'Swap two characters · '+id.slice(0,2):'v7 to v8 · '+labels[code];
 const detail=roster?'The Vigilante replaces a Villager and the Saboteur replaces the Minion. Both tables keep the Judge, Witness and declining Assassin accuracy.':
  (code==='av-final'?'The separate final-shot lineup has no Judge or Witness. ':'Both versions use the same five missions, Judge, Witness and Assassin curve. ')+
  'Only the simulated decisions change. Random is an unchanged control.';
 return {control,id,profile,start,label,detail,raised:+r.toGood,lowered:+r.toEvil,flips:+r.flips,low:+r.lower95PP,high:+r.upper95PP,change:+r.changePP};
});
const order=['v8/av-swaps','v7/av-swaps','v8/av-both','v8/av-swaps','v8/av-final'];
const rank=p=>p.control.endsWith('av-both')&&p.id.endsWith('av-swaps')?order.indexOf(p.id):order.lastIndexOf(p.id);
pairs.sort((a,b)=>rank(a)-rank(b));
assert.equal(pairs.length,profiles.length*10);
const payload={n,total:n*rows.length,tables,rows:data,pairs,initial,focus:true};
const html=fs.readFileSync('v7-report.html','utf8')
 .replace('Balance study · Gambit v8','Avalon · Gambit v7 and v8')
 .replace('<label>Family','<label>Seed set')
 .replace('../avalon/index.html">Avalon models','../study/index.html">All experiments')
 .replace('REPORT.md','README.md').replace('outcomes.csv','rates.csv')
 .replace('paired-comparisons.csv','paired.csv')
 .replace('power-usage.csv">Power usage','decision-effects.csv">Decision effects')
 .replace('tables.json','results.json')
 .replace('{{DATA}}',()=>JSON.stringify(payload).replace(/</g,'\\u003c'));
fs.writeFileSync('../avalon/index.html',html);
console.log('Rendered '+pairs.length+' paired comparisons for Avalon.');
