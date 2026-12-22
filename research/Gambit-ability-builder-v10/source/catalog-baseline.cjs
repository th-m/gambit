/* Run in the source folder with Node. Old code runs in an isolated function.
   Every power is recreated with palette defaults plus explicit step settings.
   The game never sees the old targets, choices or effects on these copies. */
const fs=require('node:fs'), assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const guide=read('original/gambit-characters.html');
function section(start,end){
  const i=guide.indexOf(start), j=guide.indexOf(end,i+start.length);
  if(i<0||j<i)throw Error(start+' not found');
  return guide.slice(i,j)
}
const oldBook=JSON.parse(section('<script id="catalog" type="application/json">','</script>').split('>').slice(1).join('>')).roles;
const roster=section('const rosters=','function validSetup(');
const old=new Function('roles',roster+section('function buildIntel(cfg)','function addedEffects(')+section('// All powers lock','async function runPracticeSeries(')+';return {makeGame,buildIntel,practiceGame,presets}')(oldBook);
const fresh=structuredClone(oldBook);
const v2=new Function('roles',[read('catalog.js'),read('specific.js'),read('engine.js'),read('strategies.js'),section('function trialVerdict(','const gatedCharacters'),'return {V:V2Catalog,gRun};'].join('\n'))(fresh);
const {V,gRun}=v2;
for(const r of fresh)r.definition.powers=r.definition.powers.map(V.convert);
const copied=structuredClone(fresh);
function recreate(s){
 const {op,yes,no,...data}=s;
 const v=V.step(op,data);
 if(yes)v.yes=yes.map(recreate);
 if(no)v.no=no.map(recreate);
 return v;
}
for(const [i,r] of copied.entries()){
 r.id=r.definition.id='copy-'+i;
 r.name=r.definition.name='Variant '+(i+1);
 r.definition.powers=r.definition.powers.map((p,k)=>{
   const {effects,choices,targets,steps,...fields}=p;
   return {...V.newPower(),...fields,id:'recreated-'+i+'-'+k,steps:steps.map(recreate)};
 });
 assert.deepEqual(V.validate(r.definition.powers).errors,[]);
}
let mismatches=0,playerCount=0,knowledgeCount=0,games=0,disagree=0;
const doubled=[...fresh,...copied], offset=fresh.length;
const shifted=n=>Number.isInteger(n)?n+offset:n, unshift=n=>Number.isInteger(n)?n-offset:n;
const labels=new Set();
const winners=[0,0], uses=Array.from({length:fresh.length},()=>[0,0]);
function compare(cfg){
 const previous=old.practiceGame(cfg,cfg.seed,-1,true);
 const current=gRun(cfg,cfg.seed,{branch:(r,key,status)=>{if(status==='chosen')labels.add(r+'/'+key)}});
 const translated={...cfg,seats:cfg.seats.map(s=>({...s,r:shifted(s.r),office:shifted(s.office)})),
   leaders:{good:shifted(cfg.leaders.good),evil:shifted(cfg.leaders.evil)}};
 const version=gRun(translated,cfg.seed,{roles:doubled});
 version.uses=version.uses.slice(offset);
 version.players=version.players.map(p=>({...p,r:unshift(p.r),office:unshift(p.office)}));
 version.objectives=version.objectives.map(p=>({...p,r:unshift(p.r)}));
 assert.deepEqual(version,current,'changed behavior after recreation');
 const intel=old.buildIntel(cfg), seats=gRun(cfg,cfg.seed,{dealOnly:true}).players;
 const signature=lines=>lines.map(line=>seats.filter(p=>new RegExp('\\b'+p.name+'\\b').test(line)).map(p=>p.name).sort().join('|')).sort();
 for(const [i,p] of seats.entries()){
  playerCount++;
  assert.equal(intel[i].name,p.name);
  assert.equal(intel[i].leader,p.leader);
  assert.equal(previous.players[i].leader,p.leader);
  const oldSig=signature(intel[i].clues),newSig=signature(p.knowledge);
  knowledgeCount+=oldSig.length;
  if(JSON.stringify(oldSig)!==JSON.stringify(newSig)){
    if(mismatches<3)console.log('Opening mismatch',cfg.seed,p.r,intel[i].clues,p.knowledge);
    mismatches++;
  }
 }
 winners[0]+=+(previous.winner==='good');
 winners[1]+=+(current.winner==='good');
 disagree+=+(previous.winner!==current.winner);
 for(let i=0;i<uses.length;i++){uses[i][0]+=previous.uses[i];uses[i][1]+=current.uses[i]}
 games++;
}
for(let n=5;n<=10;n++)for(const preset of Object.keys(old.presets))for(let j=1;j<=20;j++)compare(old.makeGame(n,preset,j));
console.log('Preset baseline', {games,winners,disagree,playerCount,knowledgeCount,mismatches});
for(const [i,r] of fresh.entries()){
 const good=[20,20,20,20,20], evil=[31,31,31];
 if(r.side==='evil')evil[0]=i;
 else good[0]=i;
 if(i===3||i===29||i===33){good[1]=2;good[2]=3;evil[1]=33;if(i===3)good[2]=20;if(i===33)evil[1]=31}
 if([10,11,13,16,17,19,43,44,49].includes(i)){evil[1]=28;good[1]=8;good[2]=52}
 if([40,12].includes(i)){evil[1]=60;good[1]=4;evil[2]=36}
 if(i===40){good[0]=25;good[2]=60;evil[1]=31}
 if(i===39)good[1]=52;
 if(i===56)good[1]=52;
 if(i===51)good[1]=50;
 if(i===24)good.pop();
 const cfg={seats:[...good,...evil].map((r,j)=>({r,side:j<good.length?'good':'evil',office:null})),leaders:{good:'random',evil:'random'},assassin:'shared',trialMode:'auto'};
 if([46,47,56,58].includes(i))cfg.seats[2].office=45;
 for(let seed=1;seed<=24;seed++)compare({...cfg,seed});
}
console.log('All catalog fixtures', {games,winners,disagree,playerCount,knowledgeCount,mismatches});
const report=uses.map(([a,b],i)=>[fresh[i].name,fresh[i].definition.powers.length,a,b]);
console.table(report);
const missing=fresh.flatMap((r,i)=>r.definition.powers.filter(p=>!labels.has(i+'/'+p.label)).map(p=>r.name+' '+p.label));
console.log('Unexercised powers',missing);
assert.deepEqual(missing,[]);
assert.equal(mismatches,0);
assert.equal(report.filter(([,k,,b])=>k>0&&!b).length,0);
