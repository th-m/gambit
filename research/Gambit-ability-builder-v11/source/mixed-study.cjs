'use strict';
// Reproduce the seventh picker profile. Assign each seat one of the five
// non-random styles for an entire deal, using the same seeds as the experiments.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const {studyKey}=require('./win-study.cjs');
const {fingerprint}=require('./v7-study.cjs');
const {asIds,policy,seedAt}=require('./v7-variants.cjs');
const baseline=require('./win-rates.json'),extra=require('./v7-picker.json');
const read=p=>fs.readFileSync(p,'utf8'),keyFor=row=>row.size+'/'+row.preset;
const {seed,count,policy:ballot,social,key}=baseline;
const meta={key,fingerprint:extra.key,seed,count,policy:ballot,social};
const sourceKey=()=>studyKey(read('dist/gambit-characters.html'),JSON.parse(read('dist/gambit-characters.json')).characters);
function verifyKeys(){
  assert.equal(key,sourceKey(),'Baseline is stale');
  assert.equal(extra.key,fingerprint(),'Experiments are stale');
  for(const k of ['seed','count','policy','social'])assert.equal(extra[k],baseline[k]);
  assert.equal(seed,20001);assert.equal(count,10000);assert.equal(ballot,'mixed');assert.equal(social,true);
}
function simulate(){
  const {gRun,makeGame,roles}=require('./engine-check.cjs');
  const specials=new Map(require('./rulebook-lineups.json').map(row=>[keyFor(row),row.config]));
  function toRole(id){
    const role=roles.findIndex(r=>r.id===id);assert(role>=0,'Invalid role '+id);return role;
  }
  for(const {size,preset} of workerData){
    const spec=specials.get(keyFor({size,preset}));
    const base=spec?{...asIds(spec,toRole),seed,preset:'custom'}:makeGame(size,preset,seed);
    assert.equal(base.seats.length,size);assert.equal(base.preset,spec?'custom':preset);
    const cfg={rules:{},...base,policy:ballot,social};
    let good=0;
    for(let i=0;i<count;i++){
      const deal=seedAt(seed,i),strategy=policy('mixed',deal,size);
      const game=gRun(cfg,deal,{seed:deal,strategy,roles});
      assert(game.winner==='good'||game.winner==='evil');
      good+=Number(game.winner==='good');
    }
    parentPort.postMessage({size,preset,wins:{mixed:good}});
  }
}
async function run(){
  verifyKeys();
  const raw=require('../study/results.json'),tables=require('../study/tables.json');
  assert.equal(raw.initial,seed);assert.equal(raw.n,count);
  assert.equal(raw.key,extra.key);assert.equal(tables.key,extra.key);
  const exp=new Map(raw.rows.filter(r=>r.profile==='mixed'&&r.start===seed).map(r=>[r.id,r]));
  const imported=extra.results.map(({size,preset,config})=>{
    assert(preset.startsWith('v7-'));
    const id=preset.slice(3),table=tables.tables.find(t=>t.id===id),r=exp.get(id);
    assert.equal(table.size,size);assert(table.picker);assert.deepEqual(table.config,config);
    assert.equal(r.n,count);assert.equal(r.stats.good+r.stats.evil,count);
    return {size,preset,wins:{mixed:r.stats.good}};
  });
  const workers=Number(process.env.WORKERS)||8;
  const completed=new Map(),list=baseline.results;
  assert.equal(list.length,94);assert.equal(imported.length,67);
  await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(__filename,{workerData:list.filter((_,j)=>j%workers===i)});
    w.on('message',r=>{
      completed.set(keyFor(r),r);
      console.log(completed.size+'/'+list.length,keyFor(r),r.wins.mixed);
    });
    w.on('error',reject);
    w.on('exit',status=>status?reject(Error('Worker status '+status)):resolve());
  })));
  assert.equal(completed.size,list.length);
  // Independent checks against previous initial-seed control results.
  for(const [name,id] of Object.entries({'8/rb-avalon-8':'av-final','8/rb-election-8':'sh-base','8/rb-ultimate-8':'ww',
    '8/hidden-court':'court','8/last-election':'last-election','8/salem-8':'salem','7/rb-badges-7':'badges-7-3'}))
    assert.equal(completed.get(name).wins.mixed,exp.get(id).stats.good,name);
  const results=list.map(x=>completed.get(keyFor(x))).concat(imported);
  assert.equal(new Set(results.map(keyFor)).size,results.length);
  verifyKeys();
  fs.writeFileSync('mixed-rates.json',JSON.stringify({...meta,results},null,2)+'\n');
  console.log(list.length*count,'new mixed-strategy games,',imported.length*count,'reused games,',results.length,'picker entries');
}
if(!isMainThread)simulate();
else run().catch(e=>{console.error(e);process.exitCode=1});
