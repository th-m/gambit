'use strict';
// Independently replay selected seed indices against the HTML and source.
// Also compare the browser batch routine on a full run from five families.
const fs=require('node:fs'),assert=require('node:assert/strict');
const study=require('./v7-study.cjs'),api=require('./engine-check.cjs');
const {profileNames,deckIds,seedAt,policy,dealExtras,tablesFor}=require('./v7-variants.cjs');
const smoke=process.argv.includes('--smoke'),folder=smoke?'../test-study/':'../study/';
const {rows,n,key,initial,total}=require(folder+'results.json'),{tables}=require(folder+'tables.json');
const bytes=fs.readFileSync(folder+'winners.bin'),html=fs.readFileSync(process.env.GUIDE||'dist/gambit-characters.html','utf8');
const section=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return html.slice(i,j)};
const tag='<script id="catalog" type="application/json">';
const {roles}=JSON.parse(section(tag,'</script>').slice(tag.length));
const code=[
 section('const V2Catalog =','// Keep timing and audience'),
 section('function trialVerdict(','// Project ability definitions into plain text'),
 'return {gRun,gBatch,gSnapshot,practiceSeed}'
].join('\n');
const browser=new Function('roles',code)(roles);
const runner=study.createRunner(api),deck=deckIds.map(id=>roles.findIndex(x=>x.id===id));
const lookup=Object.fromEntries(tables.map(t=>[t.id,t]));
const pick=(id,p='mixed')=>rows.find(r=>r.id===id&&r.profile===p&&r.start===initial);
const trials=[0,1,Math.floor(n/4),Math.floor(n/2),Math.floor(n*.75),n-1];
async function check(){
  assert.equal(bytes.length,total);
  study.assertEffects(rows.filter(x=>x.start===initial));
  const expected=structuredClone(lookup['av-both'].config);
  expected.seats[2].r='vigilante';
  expected.seats[7].r='saboteur';
  assert.deepEqual(lookup['av-swaps'].config,expected);
  assert.equal(lookup['av-swaps'].against,'av-both');
  const contrasts=require(folder+'changes.json');
  for(const p of profileNames){
    const matches=contrasts.filter(c=>c.id==='av-swaps'&&c.control==='av-both'&&c.profile===p);
    assert.equal(matches.length,2);
    for(const contrast of matches){
      const pair=id=>{const i=rows.findIndex(row=>row.id===id&&row.profile===p&&row.start===contrast.start);
        assert(i>=0);return {...rows[i],outcomes:bytes.subarray(i*n,(i+1)*n)}};
      assert.deepEqual(contrast,{start:contrast.start,...study.paired(pair('av-swaps'),pair('av-both'))});
    }
  }
  if(!smoke){
    assert.equal(key,study.fingerprint());
    assert.deepEqual(tables,tablesFor(api));
    const picker=require('./v7-picker.json');
    assert.equal(picker.key,key);assert.equal(picker.count,n);
    assert.equal(picker.results.length,tables.filter(t=>t.picker).length);
    for(const row of picker.results){
      const id=row.preset.slice(3);
      assert(lookup[id].picker);
      assert.deepEqual(row.config,lookup[id].config);
      assert.equal(row.size,row.config.seats.length);
      for(const p of profileNames.slice(0,6))assert.equal(row.wins[p],pick(id,p).stats.good);
    }
    console.log(picker.results.length+' fixed browser configurations checked for all six strategies.');
  }
  let hits=0;
  for(const [k,r] of rows.entries()){
    const t=lookup[r.id],{cfg,book}=runner.prepare(t);
    for(const j of trials){
      const seed=seedAt(r.start,j),strategy=policy(r.profile,seed,t.size,t.rate);
      assert.equal(browser.practiceSeed(r.start,j),seed);
      const game=t.deal?dealExtras(cfg,seed,deck,api.roles):cfg;
      const fromHTML=browser.gRun(game,seed,{seed,strategy,roles:t.wound?book:roles});
      const fromSource=api.gRun(game,seed,{seed,strategy,roles:book});
      const label=r.id+' '+r.profile+' '+seed;
      assert.deepEqual(fromHTML,fromSource,label);
      assert.equal(bytes[k*n+j],Number(fromHTML.winner==='good'),label);
      hits++;
    }
  }
  console.log(hits+' complete game objects matched across guide, source and outcome bytes for '+rows.length+' cells.');
  for(const [id,p] of [['av-both','mixed'],['av-both','default'],['av-swaps','mixed'],['av-swaps','conservative'],['sh-crew','aggressive'],['badges-6-3-hidden','cautious'],['hollow-both','opportunistic'],['salem-medic','conservative']]){
    const {cfg}=runner.prepare(lookup[id]);
    const setup=browser.gSnapshot(cfg,initial,{preset:p,players:{},rules:[]});
    const result=await browser.gBatch(setup,n,()=>{},new AbortController().signal,false);
    const r=pick(id,p);
    assert.equal(result.good,r.stats.good,id);assert.equal(result.evil,r.stats.evil,id);
    assert.equal(result.missions,r.stats.missions,id);
    console.log(id,p,result.good+' / '+n+' Good. Winner counts and missions matched.');
  }
}
check().catch(e=>{console.error(e);process.exitCode=1});
