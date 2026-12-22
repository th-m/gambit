// Exercise the editor operation, simulation, diagrams and the released Echo card.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {V2Catalog:C,play,cfgFor,gTrace,gCompact,profile,roles}=require('./engine-check.cjs');
const {gLineupLinks,gFlowWords,gDescribePower}=new Function('V2Catalog',
  ['specific.js','map-links.js','describe.js','flow-words.js'].map(name=>fs.readFileSync(name,'utf8')).join('\n')+
  '\nreturn {gLineupLinks,gFlowWords,gDescribePower}')(C);
const step=C.step;
const power=(label,steps,props={})=>({...C.newPower(),id:label,label,steps,...props});
const limit=(uses,sharedPool=null)=>({uses,skipRounds:0,sharedPool});
const select=()=>step('choose',{pool:'other_living',count:1});
const copy=(missing='expire')=>step('resource',{value:'copy',set:'targets',missing});
const notify=message=>step('notify',{audience:'holder',message});
const echo=(missing,options)=>power('Echo',[select(),copy(missing),notify('Done')],options);
const signal=(props={})=>power('Lantern',[notify('Lit')],props);
const matching=(game,re)=>game.events.filter(e=>re.test(e.text));
const received=(g,re)=>matching(g,re).map(e=>[e.phase,e.to]);
function fixture(first,...target){
 const cfg=cfgFor([0,1,2,3,4]);cfg.leaders={good:0,evil:3};
 const book=cfg.seats.map((s,i)=>({id:'test-'+i,name:'Test '+i,side:s.side,definition:{
   identity:{slot:'character'},knowledge:{evilAllies:'none'},powers:i===0?[first]:i===1?target:[]}}));
 for(const r of book)assert.deepEqual(C.validate(r.definition.powers).errors,[]);
 const run=(choose=()=>{})=>play(cfg,d=>choose(d)??(d.kind==='ballot'?[0]:d.kind==='target'?[1]:undefined),{roles:book});
 const links=()=>gLineupLinks(cfg,book.map(r=>({name:r.name,links:[]})),book).filter(e=>e.title==='Copy an action');
 return {book,cfg,run,links};
}
{
 const schema=C.schema(require('./original/gambit-characters.schema.json'));
 const op=schema.definitions.step.oneOf.find(s=>s.properties.op.const==='resource');
 const Ajv=require(process.env.AJV_ROOT||'ajv').default;
 const validates=new Ajv({strict:false}).compile(op);
 assert(validates(copy()));
 const noSource=copy();delete noSource.set;
 assert(!validates(noSource));
 assert(C.validate([power('Missing',[copy()])]).errors.length);
 assert(C.validate([power('Self',[{...copy(),set:'owner'}])]).errors.length);
 assert.match(gDescribePower(echo()),/Copy one use/i);
 assert.match(gFlowWords.step(copy(),echo()).lines.join(' '),/owner keeps it/i);
}
{
 // The source spends both charges, starting immediately. Echo gets exactly
 // one private use on the next matching event, even with a two-use source.
 const {book,cfg,run,links}=fixture(echo(),signal({limit:limit(2)}));
 const before=structuredClone(book),g=run();
 assert.deepEqual(received(g,/^Copied /),[['Round 1',[0]]]);
 assert.deepEqual(received(g,/Lit$/),[['Round 1',[1]],['Round 2',[1]],['Round 2',[0]]]);
 assert.deepEqual(g.choices.filter(d=>d.seat===0&&d.title==='Lantern').map(d=>[d.round,d.role]),[[2,0]]);
 assert.deepEqual(links().map(e=>[e.from,e.to]),[[0,1]]);
 assert.deepEqual(book,before);
 const setup={cfg:{...cfg,tactics:true},book,seed:cfg.seed,strategy:profile},trace=gTrace(setup);
 assert.deepEqual(gTrace(setup,gCompact(trace.choices)).game,trace.game);
}
{
 // Eligibility and the original trigger survive a copy. The trigger can be
 // later in the same round if it differs from the one that acquired it.
 const {run}=fixture(echo(),signal({event:'mission_reveal',from:2}));
 assert.deepEqual(received(run(),/Lit$/),[['Round 2',[1]],['Round 2',[0]]]);
 const reveal=fixture(echo(),signal({event:'mission_reveal'}));
 assert.deepEqual(received(reveal.run(),/Lit$/),[['Round 1',[1]],['Round 1',[0]]]);
}
const nested=power('Nested',[select(),step('decision',{yes:[copy()],no:[]})],{from:4});
for(const ineligible of [signal({limit:limit('each_event')}),signal({limit:limit(1,'linked')}),
    signal({kind:'reaction',event:'mission_reveal',illegal:false}),nested]){
 const {run,links}=fixture(echo('refund'),ineligible);
 const g=run();
 assert.equal(g.uses[0],0);
 assert.equal(matching(g,/^Copied |Done$/).length,0);
 assert.equal(matching(g,/No eligible power/).length,3);
 assert.deepEqual(links(),[]);
}
{
 const {run}=fixture(echo('refund'),signal());
 // Try seat 2 (no power) first. Seat 1 holds the unused source until round 2.
 const g=run(d=>d.kind==='target'?[d.round===1?2:1]:d.seat===1&&d.kind==='activate'&&d.round===1?[1]:undefined);
 assert.deepEqual(received(g,/^Copied /),[['Round 2',[0]]]);
 assert.deepEqual(received(g,/Lit$/),[['Round 2',[1]],['Round 3',[0]]]);
 assert.equal(g.uses[0],1);
 const spent=fixture(echo('skip',{from:2}),signal()).run();
 assert.equal(matching(spent,/^Copied /).length,0);
 assert.deepEqual(received(spent,/Done$/),[['Round 2',[0]]]);
}
{
 // The simulator decides between eligible actions by seed. No remote picker
 // or unchosen inventory reaches the recipient, source or table.
 const {run}=fixture(echo(),signal({from:4}),power('Candle',[notify('Flame')],{from:4}));
 const g=run(),picked=matching(g,/^Copied /);
 assert.deepEqual(picked.map(e=>e.to),[[0]]);
 assert(!g.choices.some(d=>d.kind==='decision'));
 const other=picked[0].text.includes('Lantern')?'Candle':'Lantern';
 assert(!JSON.stringify(g.events).includes(other));
 assert.deepEqual(matching(run(),/^Copied /),picked);
}
{
 const ids=['echo','examiner','villager','minion','minion'].map(id=>roles.findIndex(r=>r.id===id));
 assert(ids.every(i=>i>=0),'Build the v6 catalog before running this check.');
 const g=play(cfgFor(ids),d=>d.kind==='target'?[1]:d.kind==='ballot'?[0]:undefined);
 assert.deepEqual(received(g,/^Copied Test the alibi/),[['Round 1',[0]]]);
 assert.deepEqual(received(g,/^Test the alibi · Activated/),[['Round 1',[1]],['Round 2',[1]],['Round 2',[0]]]);
}
console.log('Copy passed schema, trigger timing, independent charge, privacy, nested exclusions, refunds, replay, flow, map and Echo card checks.');
