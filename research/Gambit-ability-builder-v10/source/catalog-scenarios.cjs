const fs=require('node:fs'),assert=require('node:assert/strict');
const read=file=>fs.readFileSync(file,'utf8'),base=read('original/gambit-characters.html');
const defs=JSON.parse(read('original/gambit-characters.json')).characters;
const roles=defs.map(definition=>({id:definition.id,name:definition.name,definition}));
const root=['catalog.js','specific.js','strategies.js','engine.js'].map(read).join('\n')+'\n'+base.slice(base.indexOf('function trialVerdict('),base.indexOf('const gatedCharacters='));
const {gRun,V}=new Function('roles',root+';return {gRun,V:V2Catalog}')(roles);
for(const r of roles)r.definition.powers=r.definition.powers.map(V.convert);
function setup(g,e){
 return {seats:g.concat(e).map((r,i)=>({side:i<g.length?'good':'evil',r,office:null})),leaders:{good:'random',evil:'random'},assassin:'shared',trialMode:'auto'}
}
function test(g,e,seed=9,extra={}){
 const log=[], steps=[];
 const o={log:r=>log.push(r),choose:d=>{steps.push(d);return extra.override?.(d)??d.defaults},...extra};
 let game=gRun(setup(g,e),seed,o);
 return {game,log,steps,text:log.map(v=>v.phase+' '+(Array.isArray(v.to)?v.to.join(','):v.to)+' '+v.text).join('\n')};
}
const deal=test([2,1,0,3,20],[29,33,27],9,{dealOnly:true});

assert.ok(!deal.game.players[0].knowledge.join(' ').includes(deal.game.players[5].name));
assert.ok(deal.game.players[0].knowledge.join(' ').includes(deal.game.players[6].name));
assert.ok(deal.game.players[3].knowledge.join(' ').includes(deal.game.players[0].name));
assert.ok(deal.game.players[3].knowledge.join(' ').includes(deal.game.players[6].name));
const seats={good:[],evil:[]};
for(let i=0;i<roles.length;i++){
 for(const side of ['good','evil'])if([side,'either'].includes(roles[i].definition.alignment))seats[side].push(i);
}
const seen=Array(61).fill(0);
const number=+process.argv[2]||320;
let state=378;
function rnd(n){state=(Math.imul(1664525,state)+1013904223)>>>0;return Math.floor(n*state/4294967296)}
for(let k=0;k<number;k++){
 const ids=new Set();
 const take=(side,n)=>Array.from({length:n},()=>{const pool=seats[side].filter(i=>!ids.has(i));let a=pool[rnd(pool.length)];ids.add(a);return a});
 const total=5+rnd(6), evil=total<=6?2:total<=9?3:4;
 const cfg=setup(take('good',total-evil),take('evil',evil));
 cfg.assassin=['shared','final','split'][k%3];
 let seed=rnd(999999);
 const game=gRun(cfg,seed);
 assert.ok(['good','evil'].includes(game.winner));
 for(const x of ids)seen[x]+=game.uses[x]??0;
 if(k%7===0){
   const controlled=gRun(cfg,seed,{log:()=>{},choose:d=>d.defaults});
   assert.deepEqual(game.uses,controlled.uses);
   assert.equal(game.winner,controlled.winner);
 }
}
console.log('Ran',number,'games. Powers never used:',seen.map((n,i)=>n||!roles[i].definition.powers.length?null:roles[i].name).filter(Boolean));
module.exports={test,roles,setup,gRun,V};
