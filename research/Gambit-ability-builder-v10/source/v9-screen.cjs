'use strict';
const assert=require('node:assert/strict');
const {ids,scored,seeds,base,scenarios,defaults,independent,source,batch,load,save,checkArchive,seedAt}=require('./v9-study.cjs');
const tasks={Shared:ids,Original:[ids[0]],Swaps:[ids[1]]};
const starts={baseline:seeds.archive,single:1327411993,screen:seeds.pilot,refine:127202349,qualify:seeds.qualify,validate:seeds.validate};
const counts={baseline:10000,single:10000,screen:300,refine:1800,qualify:10000,validate:10000};
const all=[];
for(const coordination of [0,25,50,75,100])
 for(const deduction of ['novice','intermediate','expert'])
  for(const bluffing of ['low','medium','high'])
   for(const sharing of ['secretive','selective','open'])
    for(const mistakes of [0,5,10,15,20])
     all.push({coordination,deduction,bluffing,sharing,mistakes});
const single=all.filter(b=>Object.keys(base).filter(k=>b[k]!==base[k]).length<=1);
assert.equal(all.length,675);assert.equal(single.length,15);
function checkSeeds(){
 const seen=new Set();
 for(const [label,start] of Object.entries({...starts,old:20001,old2:90000001})){
   for(let i=0;i<(counts[label]||10000);i++){
     const s=seedAt(start,i);assert(!seen.has(s),'Repeated deal '+s);seen.add(s);
   }
 }
}
function rank(data){
 const groups=Object.groupBy(data.rows,r=>r.tag),n=data.n;
 return Object.fromEntries(Object.entries(tasks).map(([scope,list])=>{
   const records=Object.entries(groups).map(([tag,rows])=>{
     const cells=rows.filter(x=>list.includes(x.id)&&scored.includes(x.profile));
     assert.equal(cells.length,scored.length*list.length);
     const diff=r=>Math.abs(2*r.good-n);
     cells.sort((a,b)=>diff(b)-diff(a));
     const limiting=cells[0],worst=diff(limiting),sum=cells.reduce((s,r)=>s+diff(r),0);
     return {tag,worst,sum,worstPP:worst*50/n,meanPP:sum*50/(n*cells.length),limiting:limiting.id+'/'+limiting.profile,good:limiting.good};
   }).sort((a,b)=>a.worst-b.worst||a.sum-b.sum||(a.tag>b.tag?1:-1));
   return [scope,records];
 }));
}
const advance=(current,k)=>scenarios([base,{coordination:0},...Object.values(rank(current)).flatMap(list=>list.slice(0,k).map(x=>current.settings[x.tag]))]);
const choose=data=>Object.fromEntries(Object.entries(rank(data)).map(([name,list])=>[name,data.settings[list[0].tag]]));
async function screening(){
 checkSeeds();
 checkArchive(load('baseline'));
 async function run(label,settings){
   const result=process.argv.includes('--reuse-'+label)?load(label):await batch(label,settings,counts[label],starts[label]);
   assert.equal(result.n,counts[label]);assert.equal(result.start,starts[label]);assert.deepEqual(result.settings,settings);
   const ranks=rank(result);save(label+'-rank.json',ranks);
   console.log(label,Object.entries(ranks).map(([name,list])=>name+' '+list[0].tag+' '+list[0].limiting+' '+list[0].worstPP.toFixed(2)+'pp').join(' | '));
   return result;
 }
 await run('single',scenarios([base,...single]));
 const screen=await run('screen',scenarios([base,...all]));
 const refine=await run('refine',advance(screen,12));
 const qualify=await run('qualify',advance(refine,3));
 const winners=choose(qualify);
 save('profiles.json',winners);
 save('selection.json',{source,starts,counts,finalists:Object.keys(qualify.settings),winners});
 await run('validate',scenarios([base,{coordination:0},...Object.values(winners)]));
}
module.exports={starts,counts,all,single,checkSeeds,rank,advance,choose,tasks};
if(require.main===module)screening().catch(e=>{console.error(e);process.exitCode=1});
