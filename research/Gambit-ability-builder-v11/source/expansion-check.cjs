// Test the same table definitions and seed progression that a guide reader uses.
const assert=require('node:assert/strict');
const {roles,makeGame,gRun,gBatch,gSnapshot,gTrace,gCompact,profile}=require('./engine-check.cjs');
const {characters,lineups}=require('./dist/gambit-characters.json');
const fs=require('node:fs');
const index=k=>{if(k==null)return k;const i=characters.findIndex(c=>c.id===k);assert.ok(i>=0,k);return i};
const leader=id=>id==='random'?id:index(id);
const map=t=>({...t,seed:20001,leaders:{good:leader(t.leaders.good),evil:leader(t.leaders.evil)},seats:t.seats.map(s=>({...s,r:index(s.r),office:index(s.office),extra:index(s.extra),objective:index(s.objective)}))});
const expanded=lineups.map(map),all=[makeGame(8,'starter',20001),...expanded];
const used=new Set(expanded.flatMap(c=>c.seats.flatMap(p=>[p.r,p.office,p.extra,p.objective])));
for(let i=61;i<roles.length;i++)assert.ok(used.has(i),roles[i].name);
const expected=new Map(['hidden-court','last-election','crossfire','black-market'].map(name=>[name,8]));
for(let n=5;n<=10;n++)expected.set('salem-'+n,n);
assert.deepEqual(expanded.map(c=>c.preset).sort(),[...expected.keys()].sort());
for(const cfg of expanded)assert.equal(cfg.seats.length,expected.get(cfg.preset),cfg.preset);
const catalog=JSON.parse(fs.readFileSync('dist/gambit-characters.html','utf8').split('<script id="catalog" type="application/json">')[1].split('</script>')[0]);
assert.deepEqual(catalog.lineups,lineups);assert.deepEqual(catalog.roles.map(r=>r.definition),characters);
const refs=g=>new Set(catalog.roles.map(r=>r.references?.[g]?.name).filter(Boolean));
for(const [g,names] of Object.entries({
 Avalon:['Merlin','Percival','Assassin','Morgana','Mordred','Oberon','Minion of Mordred','Loyal Servant of Arthur'],
 'Secret Hitler':['Liberal','Fascist','Hitler','Chancellor'],
 'BANG!':['Sheriff','Deputy','Outlaw','Renegade','Bart Cassidy','Black Jack','Calamity Janet','El Gringo','Jesse Jones','Jourdonnais','Kit Carlson','Lucky Duke','Paul Regret','Pedro Ramirez','Rose Doolan','Sid Ketchum','Slab the Killer','Suzy Lafayette','Vulture Sam','Willy the Kid']
}))for(const name of names)assert.ok(refs(g).has(name),g+' '+name);
for(const [a,b] of catalog.links){
 const has=(x,y)=>characters[x].roster.synergies.some(s=>s.character===characters[y].id);
 assert.ok(has(a,b)&&has(b,a),a+' / '+b);
}
(async()=>{
 const count=1000,seed=20001,results=[];
 for(const cfg of all){
  const setup=gSnapshot({...cfg,policy:'mixed'},seed,profile);
  const batch=await gBatch(setup,count,()=>{},new AbortController().signal,false);
  let wins=0;
  for(let k=0;k<count;k++){
    const draw=(seed+Math.imul(k,0x9e3779b9))>>>0;
    const game=gRun(setup.cfg,draw,{roles:setup.book});
    wins+=Number(game.winner==='good');
    if(k<30){
      const trace=gTrace({...setup,seed:draw});
      const replay=gTrace({...setup,seed:draw},gCompact(trace.choices),'director');
      assert.deepEqual(trace.game,game,cfg.preset+' '+draw);
      assert.deepEqual(replay.game,game);
    }
  }
  assert.equal(wins,batch.good);assert.equal(wins+batch.evil,count);
  assert.equal(Object.values(batch.reasons).reduce((a,b)=>a+b,0),count);
  for(const r of Object.keys(batch.goals))assert.ok(batch.goals[r]<=batch.attempts[r]);
  const result={preset:cfg.preset,good:wins,evil:batch.evil,decidedBy:batch.reasons};
  console.log(JSON.stringify(result));results.push(result);
 }
 fs.writeFileSync('dist/simulation-results.json',JSON.stringify({seed,gamesPerTable:count,strategy:'default',evilBallots:'mixed',results},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1});
