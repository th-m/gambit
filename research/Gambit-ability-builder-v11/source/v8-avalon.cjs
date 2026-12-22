'use strict';
// Independent head-to-head run. Everything goes through the same game API the
// other picker studies use. We never patch rules or substitute ballot results.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
if(isMainThread)process.chdir(__dirname);
const api=require('./engine-check.cjs');
const {profileNames,tablesFor,seedAt}=require('./v7-variants.cjs');
const {createRunner,paired,fingerprint}=require('./v7-study.cjs');
const dir='../avalon/', n=10000, primary=810209923, picker=20001;
const original='av-both',swaps='av-swaps',final='av-final';
const ids=[original,swaps,final], starts=[primary,picker], models=['v7','v8'];
const catalog=tablesFor(api),tables=ids.map(id=>catalog.find(t=>t.id===id));
const styles=['Role defaults','Aggressive','Cautious','Opportunistic','Conservative','Random','Mixed seats'];
const jobs=starts.flatMap(start=>ids.flatMap(id=>models.flatMap(model=>profileNames.map(profile=>({start,id,model,profile})))));
const fmt=x=>x.toLocaleString('en-US');
const ratio=(num,den=n)=>(num*100/den).toFixed(2)+'%';
const pct=num=>+(100*num/n).toFixed(2);
const signed=x=>(x>0?'+':'')+x.toFixed(2);
const read=file=>fs.readFileSync(dir+file);
const write=(file,data)=>fs.writeFileSync(dir+file,data);
const json=x=>JSON.stringify(x,null,2)+'\n';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const key=fingerprint();
function checkInputs(){
  assert.deepEqual(profileNames,['default','aggressive','cautious','opportunistic','conservative','random','mixed']);
  assert(tables.every(t=>t.size===8&&t.evil===3&&!t.deal&&t.rate==null));
  const cfg=structuredClone(tables[0].config);
  assert.deepEqual(cfg.seats.map(s=>s.r),['seer','villager','villager','villager','villager','assassin','insider','minion']);
  assert.equal(cfg.seats[1].office,'judge');
  assert.deepEqual(cfg.leaders,{good:'seer',evil:'random'});
  assert.deepEqual(cfg.rules,{assassinCurve:[100,80,60,40,20],witness:true});
  cfg.seats[2].r='vigilante';
  cfg.seats[7].r='saboteur';
  assert.deepEqual(tables[1].config,cfg,'Only the two seats may change');
  assert.deepEqual(tables[2].config.rules,{});
  assert.equal(tables[2].config.assassin,'final');
  const seeds=new Set(starts.flatMap(start=>Array.from({length:n},(_,j)=>seedAt(start,j))));
  assert.equal(seeds.size,n*starts.length);
}
// Frozen v7 winner bytes, in the order below. Include just the overlapping
// cells in the release so that checks can also run on a standalone copy.
const archived=[[picker,original],[picker,final],[primary,original],[primary,swaps]]
  .flatMap(([start,id])=>profileNames.map(profile=>({start,id,profile})));
const controlHash='8dab2b14aa11d479e5f3655db466e99012a8264a5fc492582297d0962af0d969';
function controls(){
  const v7='../../Gambit-ability-builder-v7/study/',repeat='../../Gambit-Avalon-balance/repeat.json';
  let data;
  if(fs.existsSync(v7+'results.json')&&fs.existsSync(v7+'winners.bin')&&fs.existsSync(repeat)){
    const a=require(v7+'results.json'),b=require(repeat),bytes=fs.readFileSync(v7+'winners.bin');
    assert.equal(a.key,b.v7);
    assert.equal(a.n,n);assert.equal(b.n,n);
    assert.deepEqual(b.variants.ordinarySwaps,{V:true,S:true});
    data=Buffer.concat(archived.map(({start,id,profile})=>{
      if(start===picker){
        const i=a.rows.findIndex(r=>r.start===start&&r.id===id&&r.profile===profile);
        assert(i>=0); return bytes.subarray(i*n,(i+1)*n);
      }
      const name=id===original?'v7':'ordinarySwaps';
      const r=b.rows.find(r=>r.start===start&&r.name===name&&r.profile===profile);
      return Buffer.from(r.bits,'base64');
    }));
    console.log('Read v7 picker and prior Avalon repeat archives.');
  }else data=read('controls.bin');
  assert.equal(data.length,archived.length*n);
  assert.equal(sha(data),controlHash,'Archived control bytes differ');
  return data;
}
function run(job){
  const {model,id,profile,start}=job;
  // Observe the actual decision after policy selection, returning no override.
  // The v7 engine has no dedicated ballot counter. Compare the hook with
  // the archived v7 counts when present. Leave the v8 engine unattended.
  let eligibleBallots=0,failBallots=0,bonusUses=0;
  function choose(d){
    if(d.kind==='ballot'&&d.options.length===2){
      eligibleBallots++;
      if(d.defaults[0]===d.options[1].id)failBallots++;
    }
    if(d.kind==='activate'&&d.branch==='Add a Fail'&&d.defaults[0]===d.options[0].id)bonusUses++;
  }
  const runner=createRunner({...api,gRun:(cfg,seed,opt)=>api.gRun({...cfg,tactics:model==='v8'},seed,model==='v7'?{...opt,choose}:opt)});
  const cell=runner.simulate(tables.find(t=>t.id===id),profile,start,n);
  if(model==='v8'){
    eligibleBallots=cell.counters.tacticalBallots;
    failBallots=cell.counters.tacticalFails;
    // The Saboteur's only other use is its automatic deal-time disguise.
    bonusUses=id===swaps?cell.powers.saboteur.uses-n:0;
  }
  return {...cell,model,eligibleBallots,failBallots,bonusUses};
}
async function simulate(){
  const count=Math.min(jobs.length,Number(process.env.WORKERS)||4);
  assert(count>0&&Number.isInteger(count));
  const out=[];
  await Promise.all(Array.from({length:count},(_,k)=>new Promise((resolve,reject)=>{
    const w=new Worker(__filename,{workerData:{key,batch:jobs.map((job,i)=>({job,i})).filter(x=>x.i%count===k)}});
    w.on('message',({i,row})=>{
      out[i]=row;
      console.log(row.start,row.id,row.model,row.profile,row.stats.good,row.failBallots,row.eligibleBallots);
    });
    w.on('error',reject);
    w.on('exit',status=>status?reject(Error('Worker exit '+status)):resolve());
  })));
  assert.equal(out.filter(Boolean).length,jobs.length);
  return out;
}
function at(rows,start,id,model,profile){
  const r=rows.find(x=>x.start===start&&x.id===id&&x.model===model&&x.profile===profile);
  assert(r,[start,id,model,profile].join(' '));return r;
}
function check(rows,control){
  assert.equal(fingerprint(),key,'Simulation inputs changed during study');
  assert.equal(rows.length,jobs.length);
  for(const [i,r] of rows.entries()){
    for(const [k,v] of Object.entries(jobs[i]))assert.equal(r[k],v);
    assert.equal(r.outcomes.length,n);
    const s=r.stats,c=r.counters;
    assert(r.outcomes.every(x=>x===0||x===1));
    assert.equal(s.good,r.outcomes.reduce((sum,x)=>sum+x,0));
    assert.equal(s.good+s.evil,n);
    assert.equal(s.good,s.byPointsGood+s.goodOverrides-s.evilOverrides);
    assert.equal(s.byLeader+s.byDouble+s.byScore,n);
    assert.equal(s.missions,c.goodLed+c.evilLed);
    assert(c.failed<=c.evilPresent&&c.evilPresent<=s.missions);
    assert(r.eligibleBallots>=r.failBallots&&r.eligibleBallots>=c.evilPresent);
    assert.equal(r.bonusUses,r.id===swaps?r.powers.saboteur.uses-n:0);
    if(r.model==='v8'){
      assert.equal(c.tacticalBallots,r.eligibleBallots);
      assert.equal(c.tacticalFails,r.failBallots);
      assert.equal(c.tacticalShotUses,c.assassinAttempts||0);
      if(r.profile==='random')assert(at(rows,r.start,r.id,'v7',r.profile).outcomes.every((v,j)=>v===r.outcomes[j]));
    }
    if(r.id!==final){
      assert.equal(r.powers.assassin.uses,c.assassinAttempts);
      assert((c.assassinHits||0)<=c.assassinAttempts&&c.assassinAttempts<=n);
    }
  }
  for(const [i,{start,id,profile}] of archived.entries()){
    const r=at(rows,start,id,'v7',profile);
    assert(control.subarray(i*n,(i+1)*n).equals(r.outcomes),[start,id,profile,'v7 replay drift'].join(' '));
    const repeat='../../Gambit-Avalon-balance/repeat.json';
    if(start===primary&&fs.existsSync(repeat)){
      const name=id===original?'v7':'ordinarySwaps';
      const old=require(repeat).rows.find(x=>x.name===name&&x.profile===profile);
      assert.equal(old.evilBallots,r.eligibleBallots);
      assert.equal(old.failBallots,r.failBallots);
    }
  }
  console.log(fmt(control.length)+' archived v7 winners reproduced individually.');
}
function compare(rows){
  const out=[];
  for(const start of starts)for(const p of profileNames){
    const get=(id,model)=>at(rows,start,id,model,p);
    function add(kind,before,after){
      const {raised,lowered,flips,change,low,high}=paired(after,before);
      out.push({start,profile:p,kind,before:before.model+'/'+before.id,after:after.model+'/'+after.id,
        n,beforeGoodPct:pct(before.stats.good),afterGoodPct:pct(after.stats.good),
        toGood:raised,toEvil:lowered,flips,changePP:change,lower95PP:low,upper95PP:high});
    }
    for(const id of ids)add('reasoning',get(id,'v7'),get(id,'v8'));
    for(const model of models)add('roster',get(original,model),get(swaps,model));
  }
  return out;
}
function rates(rows){
  return rows.map(({start,id,model,profile,stats:s,counters:c,powers,eligibleBallots,failBallots,bonusUses})=>({
    start,id,model,profile,n,goodPct:pct(s.good),evilPct:pct(s.evil),distancePP:pct(Math.abs(s.good-n/2)),
    pointsGoodPct:pct(s.byPointsGood),failedPct:+(100*c.failed/s.missions).toFixed(3),
    evilPresentPct:+(100*c.evilPresent/s.missions).toFixed(3),
    eligibleBallots,failBallots,failBallotPct:+(100*failBallots/eligibleBallots).toFixed(3),bonusUses,
    assassinUses:powers.assassin.uses,vigilanteUses:powers.vigilante?.uses||0,
    ...s,...c
  }));
}
function csv(records){
  const keys=[...new Set(records.flatMap(r=>Object.keys(r)))];
  return [keys.join(','),...records.map(r=>keys.map(k=>r[k]??0).join(','))].join('\n')+'\n';
}
function balance(rows,start,id,model){
  const a=profileNames.map(p=>at(rows,start,id,model,p).stats.good);
  const deviations=a.map(x=>Math.abs(x-n/2));
  return {start,id,model,min:pct(Math.min(...a)),max:pct(Math.max(...a)),worstPP:pct(Math.max(...deviations)),
    worstNamedPP:pct(Math.max(...deviations.slice(0,5))),namedMeanPP:+(100*deviations.slice(0,5).reduce((s,x)=>s+x,0)/(n*5)).toFixed(3),
    extremeGapPP:pct(Math.abs(a[1]-a[4])),mixedGoodPct:pct(a[6])};
}
function summary(rows,pairs){
  const out=[],line=t=>out.push(t||'');
  const header=(...labels)=>{line('| '+labels.join(' | ')+' |');line('|---|'+'---:|'.repeat(labels.length-1))};
  const row=(...values)=>line('| '+values.join(' | ')+' |');
  const names={[original]:'Witness and Judge',[swaps]:'Vigilante and Saboteur',[final]:'Final shot only'};
  const get=(id,model,p,start=primary)=>at(rows,start,id,model,p);
  const pctGood=(id,model,p,start)=>ratio(get(id,model,p,start).stats.good);
  const getPair=(id,p,start=primary,roster=false)=>pairs.find(x=>x.start===start&&x.profile===p&&x.kind===(roster?'roster':'reasoning')&&x.after==='v8/'+id);
  const range=x=>[x.lower95PP,x.upper95PP].map(v=>(v>0?'+':'')+v.toFixed(3)).join(' to ');
  const gap=(id,model)=>balance(rows,primary,id,model).extremeGapPP.toFixed(2);
  line('# Eight-player Avalon · Changing how players decide');
  line();
  const mx=getPair(swaps,'mixed',primary,true);
  line('**Good won '+pctGood(original,'v8','mixed')+' with the original lineup and '+pctGood(swaps,'v8','mixed')+' with the two swaps at mixed tables.** The swaps changed the winner in '+ratio(mx.flips)+' of matched deals. The changes in opposite directions nearly canceled out, leaving a net '+signed(mx.changePP)+' percentage points for Good.');
  line();
  line('Each strategy played **10,000 matched games per lineup and model**. The main comparison uses the same deals as the previous Avalon balance study. A second batch uses the guide’s starting seed. Both groups of deals were used in earlier research. No game rules changed between models.');
  line();
  line('**Original** uses Avalon · Witness and Judge. The Seer leads Good with four Villagers, including a Judge. The Assassin, Insider and Minion have a random Evil leader. A random Good player has Witness duty. The Assassin gets one mission shot at 100%, 80%, 60%, 40% or 20% accuracy in order of played missions.');
  line();
  line('**Swaps** replaces the Villager in seat 3 with the Vigilante and the Minion in seat 8 with the Saboteur. Both tables retain the same leadership settings, Judge, Witness and shot rules. A separate final-shot control appears below.');
  for(const start of starts){
    line();line('## '+(start===primary?'Main comparison':'Picker replication')+' · seed '+start);line();
    line('Cells show Good wins. Evil wins the remainder. Each change is measured in percentage points. The rightmost column compares both lineups with v8 reasoning.');line();
    header('Strategy','Original v7','Original v8','Change','Swaps v7','Swaps v8','Change','Swaps − original');
    profileNames.forEach((p,i)=>row(styles[i],...[original,swaps].flatMap(id=>[
      pctGood(id,'v7',p,start),pctGood(id,'v8',p,start),signed(getPair(id,p,start).changePP)]),signed(getPair(swaps,p,start,true).changePP)));
    if(start===primary){
      line();line('### Sensitivity to play style');line();
      line('The absolute difference between aggressive and conservative tables moves from '+gap(original,'v7')+' to '+gap(original,'v8')+' points in the original and from '+gap(swaps,'v7')+' to '+gap(swaps,'v8')+' points with the swaps.');line();
      header('Lineup and model','Good range','Worst miss from 50','Worst across five styles','Mean across five styles');
      for(const id of [original,swaps])for(const model of models){
        const b=balance(rows,start,id,model);
        row(names[id]+' · '+model,b.min.toFixed(2)+'–'+b.max.toFixed(2)+'%',b.worstPP.toFixed(2),b.worstNamedPP.toFixed(2),b.namedMeanPP.toFixed(2));
      }
      line();line('All distances are percentage points. The five uniform styles exclude Random and Mixed seats. Random tests unstructured play. Mixed assigns one of the five styles independently to each seat for each deal.');line();
      line('### What changed inside the games');line();
      line('Each pair below runs from v7 to v8. The Fail rate counts eligible Evil ballots and excludes the Saboteur’s bonus. Mission failure counts only played missions. Hits are accurate mission shots before defenses. A reversal changes the winning side from the mission score to the final outcome.');line();
      header('Lineup and strategy','Fail rate','Failed missions','Assassin shots','Hits','Trials','Reversals to Good','Reversals to Evil');
      for(const id of [original,swaps])for(const p of ['aggressive','conservative','mixed']){
        const both=f=>models.map(m=>f(get(id,m,p))).join(' → ');
        row((id===original?'Original':'Swaps')+' · '+p,both(r=>ratio(r.failBallots,r.eligibleBallots)),both(r=>ratio(r.counters.failed,r.stats.missions)),
          ...['assassinAttempts','assassinHits','trials'].map(k=>both(r=>fmt(r.counters[k]||0))),
          ...['goodOverrides','evilOverrides'].map(k=>both(r=>fmt(r.stats[k]))));
      }
      line();line('At Good match point the tactical policy treats each available Fail as urgent. The count below measures votes on those missions. A single Fail may still be insufficient when the fourth mission takes two. Coordination counts a Pass when enough known allies had priority. The bonus is a separate Saboteur ability.');line();
      header('v8 mixed seats','Match-point Fails / opportunities','Coordinated Passes','Saboteur bonus uses, v7 → v8','Vigilante uses, v7 → v8');
      for(const id of [original,swaps]){
        const c=get(id,'v8','mixed').counters;
        const both=f=>models.map(m=>fmt(f(get(id,m,'mixed')))).join(' → ');
        row(names[id],fmt(c.tacticalBlocks)+' / '+fmt(c.tacticalUrgent),fmt(c.tacticalCover),
          id===original?'—':both(x=>x.bonusUses),id===original?'—':both(x=>x.powers.vigilante.uses));
      }
      line();line('### Why the two mixed tables finished so close');line();
      line('The lineup with the Vigilante and Saboteur put Evil on more crews. It also gave Good another way to kill the Evil leader. Here is how mission points and leader outcomes combined on those same plays.');line();
      header('v8 mixed seats','Evil captains','Evil on crew','Good on points','Net from reversals','Final Good');
      for(const id of [original,swaps]){
        const {counters:c,stats:s}=get(id,'v8','mixed');
        row(names[id],ratio(c.evilLed,s.missions),ratio(c.evilPresent,s.missions),ratio(s.byPointsGood),
          signed(pct(s.goodOverrides-s.evilOverrides))+' pp',ratio(s.good));
      }
      line();line('The point result keeps earlier deaths and crew changes. Net reversals measure only the difference between that result and the winner after leader resolution. These numbers describe where the gap appears in the simulation. They cannot establish what would happen if assassination were removed altogether.');
      line();line('### Same deals, different rosters under v8');line();
      header('Strategy','Changed to Good','Changed to Evil','Net change','Paired 95% interval');
      profileNames.forEach((p,i)=>{
        const x=getPair(swaps,p,start,true);
        row(styles[i],fmt(x.toGood),fmt(x.toEvil),signed(x.changePP),range(x));
      });
      line();line('The two swaps are one combined intervention. These results do not isolate each character’s contribution.');
    }
  }
  line();line('## Secondary control · Avalon with a final shot');line();
  line('The rulebook-inspired preset uses the original eight character seats without Witness or Judge. The Assassin can use the final shot when Evil trails. This table checks the older meaning of “original Avalon” separately on the main seed.');line();
  header('Strategy','v7 Good','v8 Good','Change','Paired 95% interval');
  profileNames.forEach((p,i)=>{const x=getPair(final,p);row(styles[i],pctGood(final,'v7',p),pctGood(final,'v8',p),signed(x.changePP),range(x))});
  line();line('## How to read and reproduce');line();
  line('The same seed, crew rules, leadership settings, role definitions and strategy assignments are used within each matched pair. Games may diverge after any choice. The two main tables account for 140,000 updated-model games in each batch. Including the separate control, both models and both batches brings the total to 840,000 executions. The seed sequences do not overlap. All 280,000 available archived v7 winners matched individually.');
  line();
  line('A win rate near 50% has a nominal 95% sampling margin near one percentage point. Paired intervals use the sample standard error of the per-deal difference in Good wins (−1, 0, +1), multiplied by 1.96. These are individual comparisons within the simulator. They do not include uncertainty about human behavior.');
  line();
  line('Run <code>node v8-avalon.cjs</code> from the source directory to reproduce this comparison after building the guide. Run <code>node v8-avalon.cjs --verify</code> to check the stored results against the rebuilt picker. Each binary row contains 10,000 winner bytes in deal order, 1 for Good and 0 for Evil. The results file lists the row order for both binary files. Mission-only Assassin counters exclude the final shot. The assassinUses column includes final activations.');
  line();
  line('[Game builder](../gambit-characters.html#builder) · [Rates and events](rates.csv) · [Paired differences](paired.csv) · [Balance by model](balance.csv) · [Definitions and raw counts](results.json) · [Winners](winners.bin) · [Archived controls](controls.bin) · [Runner](../source/v8-avalon.cjs)');
  return out.join('\n')+'\n';
}
function exportsFor(rows){
  const comparisons=compare(rows);
  const balances=starts.flatMap(start=>ids.flatMap(id=>models.map(model=>balance(rows,start,id,model))));
  return {
    'results.json':json({key,n,primary,picker,profiles:profileNames,tables,controlHash,archived,rows:rows.map(({outcomes,...r})=>r)}),
    'rates.csv':csv(rates(rows)), 'paired.csv':csv(comparisons), 'balance.csv':csv(balances),
    'README.md':summary(rows,comparisons)
  };
}
function verifyPicker(rows){
  const results=require('../study/results.json');
  const winners=fs.readFileSync('../study/winners.bin');
  const html=fs.readFileSync('dist/gambit-characters.html','utf8');
  const data=JSON.parse(html.match(/const winStudy=(.*);/)[1]);
  assert.equal(results.key,key);
  assert.equal(data.seed,picker);assert.equal(data.count,n);
  for(const r of rows.filter(x=>x.model==='v8'&&x.start===picker)){
    const preset=r.id===final?'rb-avalon-8':'v7-'+r.id;
    const select=data.results.find(x=>x.preset===preset);
    assert.equal(select.wins[r.profile],r.stats.good,[r.id,r.profile,'picker count'].join(' '));
    const i=results.rows.findIndex(x=>x.start===picker&&x.id===r.id&&x.profile===r.profile);
    assert(i>=0);
    assert(winners.subarray(i*n,(i+1)*n).equals(r.outcomes),[r.id,r.profile,'study mismatch'].join(' '));
  }
  console.log('All 21 updated picker cells and 210,000 corresponding winner bytes matched.');
}
async function main(){
  checkInputs();
  const control=controls();
  fs.mkdirSync(dir,{recursive:true});
  if(process.argv.includes('--controls')){
    write('controls.bin',control);console.log('Archived control bytes verified.');return;
  }
  if(process.argv.includes('--verify')||process.argv.includes('--report')){
    const data=JSON.parse(read('results.json')),bytes=read('winners.bin');
    assert.equal(data.key,key);assert.equal(bytes.length,jobs.length*n);
    assert(read('controls.bin').equals(control));
    const rows=data.rows.map((r,i)=>({...r,outcomes:bytes.subarray(i*n,(i+1)*n)}));
    check(rows,control);
    if(process.argv.includes('--report'))write('README.md',summary(rows,compare(rows)));
    for(const [file,s] of Object.entries(exportsFor(rows)))assert.equal(read(file).toString(),s,file+' drift');
    if(process.argv.includes('--verify'))verifyPicker(rows);
    return;
  }
  const rows=await simulate();
  check(rows,control);
  const files=exportsFor(rows);
  write('controls.bin',control);write('winners.bin',Buffer.concat(rows.map(r=>r.outcomes)));
  for(const [file,s] of Object.entries(files))write(file,s);
  console.log(fmt(rows.length*n)+' matched executions. See avalon/README.md.');
}
if(isMainThread)main().catch(e=>{console.error(e);process.exitCode=1});
else {
  assert.equal(workerData.key,key);
  for(const {job,i} of workerData.batch)parentPort.postMessage({i,row:run(job)});
}
