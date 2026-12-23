// Copy a verified, non-bootstrap offline guide, plus stable IDs for every measured lineup.
const fs=require('node:fs'),assert=require('node:assert/strict');
process.chdir(__dirname);
const html=fs.readFileSync('dist/gambit-characters.html','utf8');
const found=html.match(/const winStudy=(.*);/);
assert(found,'Build with bun build.ts before packaging');
const data=JSON.parse(found[1]);
const {makeGame,roles}=require('./engine-check.cjs');
const {asIds}=require('./v7-variants.cjs');
const {fingerprint}=require('./v7-study.cjs');
const {studyKey}=require('./win-study.cjs');
data.experimentKey=fingerprint();
assert.equal(require('./v7-picker.json').key,data.experimentKey);
assert.equal(data.key,studyKey(html,require('./dist/gambit-characters.json').characters));
assert.equal(data.results.length,161);
data.tactics=true;
for(const row of data.results){
  if(!row.config)row.config=asIds(makeGame(row.size,row.preset,data.seed),i=>roles[i].id);
  assert.equal(row.size,row.config.seats.length);
  assert.equal(Object.keys(row.wins).length,7);
  assert(row.config.seats.every(s=>roles.some(r=>r.id===s.r)));
}
const studyTables=require('../study/tables.json').tables;
const checked=require('../study/results.json').chosen;
assert.equal(data.results.filter(row=>row.holdout).length,checked.length);
for(const id of checked){
  const tested=data.results.find(row=>row.holdoutId===id);
  assert(tested,'Missing repeat for '+id);
  assert.deepEqual({rules:{},...tested.config},studyTables.find(t=>t.id===id).config);
  assert.equal(Object.keys(tested.holdout).length,7);
}
data.legend='V8 adaptive reasoning. Wins and holdout count Good wins per profile. Evil wins are count minus Good wins. Holdout uses the fresh starting seed. Roles use the IDs in gambit-characters.json.';
fs.writeFileSync('../simulation-results.json',JSON.stringify(data,null,2)+'\n');
for(const name of ['gambit-characters.html','gambit-characters.json','gambit-characters.schema.json']){
  fs.copyFileSync('dist/'+name,'../'+name);
  assert(fs.readFileSync('../'+name).equals(fs.readFileSync('dist/'+name)));
}
console.log('Exact HTML and catalog copies. Exported all '+data.results.length+' configurations in simulation-results.json.');
