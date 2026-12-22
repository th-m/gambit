'use strict';
// Run from source after bun build.ts --prepare-study. No other package is needed.
// Each job owns a whole matchup and one strategy, enabling paired comparisons.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const {createHash}=require('node:crypto');
const {profileNames,deckIds,seedAt,policy,asIds,dealExtras,tablesFor}=require('./v7-variants.cjs');
const initial=20001, fresh=90000001, count=10000;
const read=name=>fs.readFileSync(path.join(__dirname,name));
const readJson=name=>JSON.parse(read(name));
function fingerprint(){
  const hash=createHash('sha256');
  for(const file of ['engine.js','specific.js','experiments.js','strategies.js','catalog.js','engine-check.cjs',
      'original/gambit-characters.html','dist/gambit-characters.json','rulebook-lineups.json','v7-variants.cjs','v7-study.cjs',
      ...fs.readdirSync(__dirname).filter(f=>/^(?:injur|wound|trauma|damage|health).*\.js$/.test(f)).sort()])
    hash.update(file+'\0').update(read(file)).update('\0');
  return hash.digest('hex');
}
function createRunner(api) {
  const {gRun,roles}=api;
  const byId=id=>{const r=roles.findIndex(x=>x.id===id);assert(r>=0,'Missing '+id);return r};
  const deck=deckIds.map(byId),ren=byId('renegade'),sole=byId('last-witness');
  function prepare(table){
    const cfg={...asIds(table.config,byId),seed:initial,preset:'custom',social:true,policy:'mixed'};
    let book=roles;
    if(table.wound){
      book=structuredClone(roles);
      const step=book[byId('assassin')].definition.powers.find(x=>x.event==='mission_commit').steps.find(x=>x.op==='strike');
      step.wound={...table.wound};
    }
    return {cfg,book};
  }
  function simulate(table,profile,start,n){
    const {cfg,book}=prepare(table);
    const outcomes=Buffer.alloc(n);
    const stats={good:0,evil:0,byScore:0,byDouble:0,byLeader:0,byClaim:0,byParity:0,byPack:0,byPointsGood:0,
      early:0,missions:0,goodPoints:0,evilPoints:0,claimFlips:0,goodOverrides:0,evilOverrides:0,
      deaths:0,goodLeaderDead:0,evilLeaderDead:0,leaderDeath:0,personalWins:0,
      renegade:0,reneAlive:0,sole:0,displacedGood:0,displacedEvil:0};
    const counters={},powers={};
    const renSeat=cfg.seats.findIndex(s=>s.r===ren);
    const rosterIds=Array.from(new Set(cfg.seats.flatMap(x=>[x.r,x.office,x.extra]).filter(r=>r!=null)));
    for(let j=0;j<n;j++){
      const seed=seedAt(start,j),strategy=policy(profile,seed,table.size,table.rate);
      const setup=table.deal?dealExtras(cfg,seed,deck,roles):cfg;
      const opts={seed,strategy,roles:book};
      const game=gRun(setup,seed,opts);
      const good=game.winner==='good';
      assert(good||game.winner==='evil',table.id+' unexpected team winner '+game.winner);
      assert(Object.hasOwn(stats,game.cause),'Unexpected victory cause '+game.cause);
      stats[game.winner]++;stats[game.cause]++;outcomes[j]=+good;
      stats.byPointsGood+=Number(game.byPoints==='good');
      stats.early+=Number(!!game.early);
      stats.goodPoints+=game.score[0];stats.evilPoints+=game.score[1];
      stats.missions+=game.missions;
      if(game.overrides){stats[game.winner+'Overrides']++;stats.claimFlips+=Number(game.cause==='byClaim')}
      for(const [k,v] of Object.entries(game.measures)){
        if(!Number.isFinite(v))throw Error('Expected numeric measure '+k);
        counters[k]=(counters[k]||0)+v;
      }
      let lost=false;
      for(const p of game.players)if(!p.alive){
        stats.deaths++;if(p.leader){stats[p.side+'LeaderDead']++;lost=true}
      }
      stats.leaderDeath+=Number(lost);
      const liveIds=table.deal?[...rosterIds,...setup.seats.map(x=>x.extra).filter(r=>r!=null&&!rosterIds.includes(r))]:rosterIds;
      for(const r of liveIds)if(book[r].definition.powers.length){
        const a=powers[book[r].id]??={dealt:0,activated:0,uses:0};
        a.dealt++;a.activated+=Number(game.uses[r]>0);a.uses+=game.uses[r];
      }
      for(const o of game.objectives)if(o.won)stats.personalWins++;
      if(renSeat>=0){
        const met=game.objectives.find(x=>x.seat===renSeat&&x.r===ren);
        const alone=game.objectives.find(x=>x.seat===renSeat&&x.r===sole);
        if(met){
          stats.reneAlive+=Number(game.players[renSeat].alive);
          stats.renegade+=Number(met.won);stats.sole+=Number(!!alone?.won);
          if(met.won)stats[good?'displacedGood':'displacedEvil']++;
          // A top-priority exclusive claim at the finale re-scores the same deal.
          // Verify against the engine on sampled deals of every experimental arm.
          if(j<8&&['dealt','static','badges-7-3'].some(id=>table.id.startsWith(id))){
            const rules={...setup.rules,objectives:{renegade:'exclusive'},priority:['objective','leader','claim','points']};
            const exclusive=gRun({...setup,rules},seed,opts);
            assert.equal(exclusive.winner,met.won?'individual':game.winner,table.id+' exclusive');
            assert.equal(exclusive.teamWinner,game.winner);
          }
        }
      }
    }
    assert.equal(stats.good+stats.evil,n);
    assert.equal(stats.renegade,stats.displacedGood+stats.displacedEvil);
    return {id:table.id,profile,start,n,stats,counters,powers,outcomes};
  }
  return {simulate,prepare};
}
function paired(row,control){
  let raised=0,lowered=0;
  assert.equal(row.n,control.n);assert.equal(row.start,control.start);assert.equal(row.profile,control.profile);
  for(let i=0;i<row.n;i++)if(row.outcomes[i]!==control.outcomes[i]){
    if(row.outcomes[i])raised++;else lowered++;
  }
  const diff=raised-lowered,n=row.n;
  assert.equal(diff,row.stats.good-control.stats.good);
  const pp=100*diff/n,half=196*Math.sqrt(Math.max(0,(raised+lowered-diff*diff/n)/(n*(n-1))));
  return {id:row.id,control:control.id,profile:row.profile,n,raised,lowered,flips:raised+lowered,
    change:+pp.toFixed(3),low:+(pp-half).toFixed(3),high:+(pp+half).toFixed(3)};
}
function assertEffects(rows){
  const records=new Map(rows.map(r=>[r.id+'/'+r.profile,r]));
  const forAll=(id,fn)=>profileNames.forEach(p=>fn(records.get(id+'/'+p)));
  const some=(id,key)=>{const r=profileNames.map(p=>records.get(id+'/'+p));
    assert(r.some(x=>x.counters[key]>0),id+' never recorded '+key)};
  forAll('av-zero',x=>assert.equal(x.counters.assassinHits||0,0));
  forAll('av-sure',x=>assert.equal(x.counters.assassinHits,x.counters.assassinAttempts));
  for(const pair of [['av-zero','assassinAttempts'],['av-both','witnessIDs'],['av-both','trials'],['sh-scan','investigations'],['sh-crew','mandates'],
      ['sh-deputy','mandates'],['last-orders','disputes'],['dealt-escape','escapes'],['badges-7-3-public','marshalNominations'],
      ['ww-scan','scans'],['hollow-hunt','hunts'],['hollow-both','dayVerdicts'],['salem-facts','nightDisclosures'],
      ['av-wounds','wounds'],['av-secrets','secretsRevealed'],['poison-1','poisonDeaths'],['bruise-natural','recovered']])some(...pair);
  for(const group of ['dealt','static'])for(const style of profileNames){
    const pick=(id)=>records.get(id+'/'+style);
    const prev=pick(group==='dealt'?'dealt':'badges-7-3'),easy=pick(group+'-easy');
    assert(easy.stats.renegade>=prev.stats.renegade);
    assert.deepEqual(easy.outcomes,prev.outcomes,'A goal-only change unexpectedly changed team outcomes');
  }
}
function selectRepeat(tables,rows){
  // Winners are selected *only* on the original seeds. The next run never
  // contributes to the picker or to the choice of what to repeat.
  const families=[/^av-(?:curve|witness|judge|both|swaps|sure)$/, /^sh-(?!base)/, /^badges-7-3-(?:public|hidden)$/, /^(?:lone|hollow|ww)-/, /^salem-/];
  // Re-test the requested pair regardless of the initial ranking.
  const ids=new Set(['av-both','av-swaps']);
  for(const pat of families){
    const candidates=tables.filter(t=>t.picker&&t.against&&pat.test(t.id));
    const gap=t=>rows.filter(x=>x.id===t.id&&x.profile!=='random'&&x.profile!=='mixed')
      .reduce((n,r)=>n+Math.abs(.5-r.stats.good/r.n),0);
    const [best]=candidates.sort((a,b)=>gap(a)-gap(b)||a.id.localeCompare(b.id));
    if(best){ids.add(best.id);ids.add(best.against)}
  }
  return [...ids];
}
async function run(){
  const api=require('./engine-check.cjs'),tables=tablesFor(api);
  const smoke=process.argv.includes('--smoke'),n=smoke?50:count;
  const key=fingerprint(),before=Date.now(),workers=Number(process.env.WORKERS)||9;
  const output=path.resolve(__dirname,smoke?'../test-study':'../study');
  fs.mkdirSync(output,{recursive:true});
  const write=(name,data)=>fs.writeFileSync(path.join(output,name),Buffer.isBuffer(data)?data:JSON.stringify(data,null,2)+'\n');
  const handle=async jobs=>{
    let total=0,idx=0;
    const out=[];
    await Promise.all(Array.from({length:workers},async()=>{
      const worker=new Worker(__filename,{workerData:{key}});
      try{
        while(idx<jobs.length){
          const job=idx++;
          out[job]=await new Promise((ok,fail)=>{
            const error=e=>fail(e);
            worker.once('error',error);
            worker.once('message',row=>{worker.off('error',error);ok(row)});
            worker.postMessage(jobs[job]);
          });
          total++;
          if(total%35===0||total===jobs.length)console.log(total+'/'+jobs.length,'cells',total*n,'games',Math.round((Date.now()-before)/1000)+'s');
        }
      }finally{await worker.terminate()}
    }));
    return out;
  };
  const jobs=(tables,start)=>tables.flatMap(t=>profileNames.map(p=>[t,p,start,n]));
  const rows=await handle(jobs(tables,initial));
  const chosen=selectRepeat(tables,rows),repeat=await handle(jobs(tables.filter(t=>chosen.includes(t.id)),fresh));
  const catalog=new Map(tables.map(t=>[t.id,t])),all=rows.concat(repeat);
  const pairs=[];
  for(const row of all){
    const against=catalog.get(row.id).against;
    const links=[against];
    if(row.id==='av-curve'||row.id==='av-both'||row.id==='av-witness')links.push('av-final');
    if(row.id==='av-both')links.push('av-witness');
    if(row.id==='sh-deputy')links.push('sh-base');
    if(row.id==='dealt-both')links.push('dealt','dealt-easy');
    if(row.id==='static-both')links.push('badges-7-3','static-easy');
    if(row.id.endsWith('-rate-75'))links.push(row.id.replace('-rate-75','-rate-25'));
    if(row.id==='badges-6-3-public'||row.id==='badges-6-3-hidden')links.push(row.id.replace('6-3','6-2'));
    for(const id of new Set(links)){
      const ref=all.find(x=>x.id===id&&x.profile===row.profile&&x.start===row.start);
      if(ref)pairs.push({start:row.start,...paired(row,ref)});
      else if(id&&row.start===initial)throw Error('Missing '+id);
    }
  }
  const data={key,initial,fresh,n,total:all.length*n,profileNames,chosen};
  write('tables.json',{...data,tables});
  write('results.json',{...data,rows:all.map(({outcomes,...x})=>x)});
  write('changes.json',pairs);
  write('winners.bin',Buffer.concat(all.map(r=>r.outcomes)));
  if(!smoke){
    assert.equal(fingerprint(),key,'Simulator inputs changed during study');
    assertEffects(rows);
    const results=tables.filter(t=>t.picker).map(t=>({
      size:t.size,preset:'v7-'+t.id,label:t.label,config:t.config,
      wins:Object.fromEntries(rows.filter(x=>x.id===t.id&&x.profile!=='mixed').map(x=>[x.profile,x.stats.good]))
    }));
    assert(results.every(x=>Object.keys(x.wins).length===6));
    fs.writeFileSync('v7-picker.json',JSON.stringify({key,seed:initial,count,social:true,policy:'mixed',results},null,2)+'\n');
  }
  console.log(smoke?'Checked':'Studied',data.total,'games',tables.length,'tables',chosen.length,'rechecks',Math.round((Date.now()-before)/1000)+'s');
}
module.exports={fingerprint,createRunner,paired,assertEffects};
if(require.main===module){
  if(!isMainThread){
    assert.equal(fingerprint(),workerData.key);
    const runner=createRunner(require('./engine-check.cjs'));
    parentPort.on('message',job=>parentPort.postMessage(runner.simulate(...job)));
  }else run().catch(e=>{console.error(e);process.exitCode=1});
}
