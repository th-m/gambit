// Run from the source directory after building the converted catalog.
const fs=require('node:fs'),assert=require('node:assert/strict')
const read=p=>fs.readFileSync(p,'utf8')
const guide=read('original/gambit-characters.html'),section=(a,b,src=guide)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+a.length))
const built=fs.existsSync('dist/gambit-characters.json');
const {characters:records,lineups=[]}=JSON.parse(read(built?'dist/gambit-characters.json':'test-catalog.json'))
const roles=records.map(definition=>({definition,id:definition.id,name:definition.name,side:definition.alignment}))
// Only the built roster includes expansion presets. The legacy helper silently
// substitutes Starter for unknown names, which would test the wrong lineup.
const roster=section('const rosters=','function validSetup(',built?read('dist/gambit-characters.html'):guide);
const args=[section('function trialVerdict(','const gatedCharacters'),section('function practiceSeed(','function practiceReplay('),roster,read('strategies.js'),read('catalog.js'),read('experiments.js'),read('engine.js'),fs.existsSync('specific.js')?read('specific.js'):'function runSpecific(){}']
const {makeGame,gRun,gTrace,gSnapshot,gBatch,gCompact,V2Catalog} = new Function('roles',args.join('\n')+'\nreturn {makeGame,gRun,gTrace,gSnapshot,gBatch,gCompact,V2Catalog}')(roles)
const profile={preset:'default',players:{},rules:[]}
const presetsFor=n=>['starter','mystery','random','danger','trial','tips','personal','milestones','surveillance',
 ...lineups.filter(t=>t.seats.length===n).map(t=>t.preset)]
function cfgFor(ids,evil=2){return {seats:ids.map((r,i)=>({r,side:i<ids.length-evil?'good':'evil',office:null})),leaders:{good:'random',evil:'random'},seed:46,assassin:'shared',trialMode:'auto'}}
function play(cfg,input,settings={}) {
 const events=[],choices=[],branches=[]
 const game=gRun(cfg,cfg.seed,{trace:true,...settings,log:d=>events.push(d),branch:(r,key,type)=>branches.push({r,key,type}),choose:d=>{
  choices.push(d)
  if(input){const a=input(d);if(a!=null)return a.map(String)}
  switch(d.kind){
   case 'activate':case 'captain':case 'final':return ['0']
   case 'ballot':return d.round%2===0&&d.options.length>1?['1']:['0']
   default:return d.defaults
  }
 }});
 return {...game,choices,events,branches}
}
function modes(){
 let trials=0,flips=0
 for(let n=5;n<=10;n++)for(const preset of presetsFor(n)){
   const cfg=makeGame(n,preset,12)
   assert.equal(cfg.preset,preset)
   for(let seed=1;seed<=20;seed++){
     const snapshot=gSnapshot(cfg,seed,profile)
     const trace=gTrace(snapshot),game=gRun(cfg,seed)
     assert.deepEqual(trace.game,game,'Unattended replay differs '+n+' '+preset+' '+seed)
     trials++;
     const edited=gCompact(trace.choices)
     const resumed=gTrace(snapshot,edited,'director')
     assert.deepEqual(resumed.game,game,'Rewind changed a result')
     const first=gTrace(snapshot,[],'player',0)
     assert(first.next||first.game)
     assert(first.events.every(e=>e.to==='table'||Array.isArray(e.to)&&e.to.includes(0)))
     const turn=trace.choices.findIndex(x=>x.info.kind==='captain')
     if(turn!==-1){
       const next=edited.slice(0,turn+1)
       next[turn]={...next[turn],answer:next[turn].answer[0]==='0'?['1']:['0'],manual:true}
       const fork=gTrace(snapshot,next)
       assert.deepEqual(gCompact(fork.choices).slice(0,turn+1),next)
       if(fork.game.winner!==game.winner)flips++
     }
   }
 }
 console.log('Mode parity and rewind',trials,'winner flips',flips)
}
function catalog(){
 const exercised=Array(roles.length).fill(0)
 for(let id=0;id<roles.length;id++){
  const side=roles[id].side, c=id===24?cfgFor([20,20,20,20,31,31,31],3):cfgFor([20,20,20,20,20,31,31,31],3)
  c.seats[side==='evil'?5:0].r=id
  if(id===3)c.seats[1].r=2
  if([46,47,56,58].includes(id))c.seats[3].office=45
  if([10,13,16,17,19,43,44,49].includes(id)||['martyr','inheritor','survivor','scavenger'].includes(roles[id].id)){
   c.seats[7].r=28
   c.seats[2].r=8
   c.seats[1].r=52
  }
  if(roles[id].id==='inheritor'){
    // An elimination alone isn't sufficient. Include stealable limited powers.
    [4,5,14,9,28,34,35].forEach((r,i)=>c.seats[i+1].r=r)
  }
  if(id===40){c.seats[7].r=60;c.seats[1].r=4}
  // Salem reactions depend on real partners (e.g. a scan, trial or strike).
  // Exercise each town role in its published seat across all matching sizes.
  const key=roles[id].id
  const examples=lineups.filter(t=>t.preset.startsWith('salem-')&&
    t.seats.some(s=>[s.r,s.office,s.extra].includes(key))).map(t=>makeGame(t.seats.length,t.preset,46))
  for(let seed=1;seed<=100;seed++){
    const cfg=examples.length?examples[(seed-1)%examples.length]:c
    const g=gRun(cfg,seed);
    exercised[id]+=g.uses[id];
    assert(['good','evil'].includes(g.winner))
    assert(g.missions<=5&&g.score[0]+g.score[1]<=5)
    assert.equal(g.players.filter(p=>p.leader).length,2)
  }
 }
 const missed=roles.filter((r,i)=>!exercised[i]&&r.definition.powers.length).map(r=>r.name)
 assert.deepEqual(missed,[])
 console.log('Catalog played '+roles.length*100+' games. All roles with powers triggered.')
}
async function performanceCheck(){
 const deals=makeGame(8,'tips',91);
 for(const preset of ['default','aggressive','cautious','opportunistic','conservative','random']){
   const custom={...profile,preset}
   const snap=gSnapshot(deals,432,custom)
   const games=preset==='default'?1000:100
   const repeat=()=>gBatch(snap,games,()=>{},new AbortController().signal,false)
   const r=await repeat()
   assert.deepEqual(r,await repeat())
   let wins=0
   for(let j=0;j<games;j++){
    const v=gTrace({...snap,seed:(432+Math.imul(j,0x9e3779b9))>>>0})
    wins+=+(v.game.winner==='good')
   }
   assert.equal(r.good,wins)
   assert.equal(r.good+r.evil,games)
 }
 console.log('Repeated 1000 automatic deals and 500 across five other profiles, matching every replay.')
 const n=Number(process.env.N||1000)
 const cfg=makeGame(8,'starter',32), snapshot=gSnapshot(cfg,12,profile)
 const start=performance.now()
 const x=await gBatch(snapshot,n,()=>{},new AbortController().signal,true)
 assert.equal(x.good+x.evil,n)
 console.log('Paired runs',n,'Good',x.good,'Evil',x.evil,'in',Math.round(performance.now()-start),'ms')
}
if(require.main===module){modes();catalog();performanceCheck().catch(e=>{console.error(e);process.exitCode=1})}
module.exports={roles,play,cfgFor,V2Catalog,gRun,gTrace,gSnapshot,gBatch,gCompact,makeGame,presetsFor,profile}
