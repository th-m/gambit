const fs=require('node:fs'),assert=require('node:assert/strict');
const V=new Function(fs.readFileSync('catalog.js','utf8')+';return V2Catalog')();
const v2=V.schema(require('./original/gambit-characters.schema.json'));
const Ajv=require(process.env.AJV_ROOT||'ajv').default;
const check=new Ajv({strict:false}).compile(v2);
const catalog=structuredClone(require('./original/gambit-characters.json'));
catalog.version=2;
const seen=new Set(),ids=new Set();
function examine(s){
  seen.add(s.op);
  for(const [k,f] of Object.entries(V.ops[s.op].fields)){
    if(f.options)assert.ok(Object.hasOwn(f.options,s[k]),s.op+'/'+k);
  }
  for(const child of [...s.yes||[],...s.no||[]])examine(child);
}
const one=c=>({version:2,characters:[c]});
for(const c of catalog.characters){
  assert.ok(!ids.has(c.id));ids.add(c.id);
  c.powers=c.powers.map(V.convert);
  const {errors,warnings}=V.validate(c.powers);
  if(warnings.length)console.log(c.id,warnings);
  assert.deepEqual(errors,[]);
  assert.ok(check(one(c)),JSON.stringify(check.errors?.slice(0,1)));
  for(const p of c.powers){
     for(const s of p.steps)examine(s);
     const {choices,effects,targets,...stepsOnly}=p;
     assert.ok(check(one({...c,powers:[stepsOnly]})),JSON.stringify(check.errors?.slice(0,1)));
  }
}
assert.equal(ids.size,61);
assert.equal(catalog.characters.flatMap(c=>c.powers).length,64);
assert.equal(catalog.characters.filter(c=>!c.powers.length).length,2);
assert.equal(seen.size,18);
const expanded=require('./dist/gambit-characters.json');
const legacy=expanded.characters.slice(0,83),salem=expanded.characters.slice(83);
assert.equal(legacy.flatMap(c=>c.powers).length,90);
assert.equal(salem.length,17);
assert(salem.every(c=>c.powers.length>0));
const totalPowers=expanded.characters.flatMap(c=>c.powers).length;
assert.equal(new Set(expanded.characters.map(c=>c.id)).size,100);
assert.ok(check(expanded),JSON.stringify(check.errors?.slice(0,1)));
for(const c of expanded.characters){
  assert.deepEqual(V.validate(c.powers).errors,[]);
  for(const p of c.powers)for(const step of p.steps)examine(step);
}
// Treatment is a visual builder option. Validate a custom healer alongside
// the built-in roster so every step type is still exercised by a real power.
const healer={...catalog.characters[0],id:'field-medic',powers:[
  {...V.newPower(),id:'treat',label:'Field treatment',steps:[
    V.step('choose',{pool:'wounded',count:1}),V.step('heal',{treatment:'medicine'})
  ]}
]};
assert.deepEqual(V.validate(healer.powers).errors,[]);
assert.ok(check(one(healer)),JSON.stringify(check.errors?.slice(0,1)));
healer.powers[0].steps.forEach(examine);
assert.deepEqual([...seen].sort(),Object.keys(V.ops).sort());
assert.ok(check(catalog),JSON.stringify(check.errors?.slice(0,1)));
const sample=structuredClone(catalog.characters[22]);
const power=sample.powers[0];
const [select,observe,deliver]=power.steps;
select.count=4;
deliver.when='round';
assert.ok(check(one(sample)));
delete deliver.round;
assert.equal(check(one(sample)),false);
assert.match(V.validate([power]).errors.join(' '),/requested round/);
deliver.round=1;
assert.match(V.validate([power]).errors.join(' '),/earlier/);
deliver.round=4;
observe.set='missing';
assert.match(V.validate([power]).errors.join(' '),/players first/);
observe.set='targets';
select.min=5;
assert.match(V.validate([power]).errors.join(' '),/minimum/);
select.min=4;
assert.deepEqual(V.validate([power]).errors,[]);
fs.writeFileSync('test-schema.json',JSON.stringify(v2));
fs.writeFileSync('test-catalog.json',JSON.stringify(catalog));
console.log('Validated legacy conversion plus '+expanded.characters.length+' unique characters, '+totalPowers+' powers, all '+seen.size+' step types, individual exports, legacy-free definitions and negative timing/reference/count cases.');
