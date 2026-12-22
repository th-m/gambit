// Run from source after the guide build. Use the simulator's actual opening
// delivery hook, then vary one setting at a time on disposable character files.
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {roles,cfgFor,gRun,V2Catalog:C}=require('./engine-check.cjs');
const {step}=C;
const project=new Function('roles','gRun','V2Catalog',
  ['specific.js','intel.js','map-links.js','describe.js','flow-words.js'].map(p=>readFileSync(p,'utf8')).join('\n')+
  '\nreturn {buildIntel,gLineupLinks,gFlowWords,gDescribePower,gDescribeCard}');
function sample(){
  const cfg=cfgFor([0,1,2,3,4]);
  const book=Array.from({length:8},(_,i)=>{
    const role=structuredClone(roles[i===3||i===4?31:20]);
    role.name='File '+i;
    role.id='file-'+i;
    return role;
  });
  const def=i=>book[i].definition;
  const add=(i,event,steps,extra={})=>def(i).powers.push({...C.newPower(),event,steps,...extra});
  const {buildIntel,gLineupLinks}=project(book,(c,s,o)=>gRun(c,s,{...o,roles:book}),C);
  function edges(){
    const before=structuredClone(cfg);
    const all=gLineupLinks(cfg,buildIntel(cfg),book);
    assert.deepEqual(cfg,before);
    for(const e of all){
      assert.notEqual(e.from,e.to);
      assert.doesNotMatch(e.why,/undefined|\[object Object\]/);
      for(const ref of [e.source,e.response].filter(Boolean)){
        const seat=cfg.seats[ref.seat];
        assert.ok([seat.r,seat.extra,seat.office,seat.objective].includes(ref.r));
        if(ref.slot!=null)assert.ok(def(ref.r).powers[ref.slot]);
      }
    }
    return (from,to,title)=>all.find(e=>e.from===from&&e.to===to&&e.title===title);
  }
  return {cfg,def,add,edges};
}
{
  const {cfg,def,add,edges}=sample();
  def(4).knowledge.hiddenFromAllies=true;
  for(const i of [3,4])def(i).knowledge.evilAllies='if_evil_primary';
  cfg.seats[1].extra=5;
  cfg.seats[2].objective=6;
  def(6).goal={kind:'additional',allOf:['elected_captain']};
  add(0,'mission_commit',[step('notify',{audience:'role',role:'file-5'})]);
  add(5,'team_proposed',[step('ratify')]);
  add(6,'ballots_locked',[step('recast',{set:'team'})]);
  let find=edges();
  assert.equal(find(4,3,'Hidden from allies').actual,true);
  assert.ok(!find(4,3,'Known Evil ally'));
  assert.ok(find(3,4,'Known Evil ally'));
  assert.ok(find(0,1,'Message'));
  assert.equal(find(1,0,'Reject a proposal').source.r,5);
  assert.ok(!find(2,0,'Recast a ballot'));
  assert.equal(find(0,2,'Election objective').response.r,6);
  cfg.seats[1].extra=6;
  def(4).knowledge.hiddenFromAllies=false;
  find=edges();
  assert.ok(!find(0,1,'Message'));
  assert.ok(find(1,0,'Recast a ballot'));
  assert.ok(find(4,3,'Known Evil ally'));
}
{
  const {cfg,def,add,edges}=sample();
  def(6).goal={kind:'additional',allOf:['survive','other_survivor_exists','all_other_survivors_charmed','served_on_pass','served_on_failure','leader_died']};
  cfg.seats[0].objective=6;
  cfg.leaders.evil=4;
  add(6,'mission_commit',[step('choose'),step('mark',{value:'charm'})]);
  add(4,'mission_commit',[step('choose'),step('strike')]);
  const find=edges();
  for(const title of ['Survival at risk','Another survivor','Charm every survivor','Mission service','Leader eliminated']){
    const link=find(4,0,title);
    assert.equal(link.kind,'goal');
    assert.equal(link.response.r,6);
  }
  assert.match(find(1,0,'Charm every survivor').why,/without a matching charm power/);
  delete cfg.seats[0].objective;
  cfg.seats[0].extra=6;
  assert.equal(edges()(1,0,'Charm every survivor').source.r,6);
}
{
  const {add,edges}=sample();
  add(0,'captain_elected',[step('victory',{value:'team'})]);
  add(3,'captain_elected',[step('victory',{value:'team'})]);
  add(4,'final',[step('victory',{value:'personal'})]);
  add(1,'ballots_locked',[step('recast',{set:'team'})]);
  add(2,'mission_commit',[step('ballot',{value:'force_pass'})]);
  const find=edges();
  assert.ok(find(1,0,'Captain elected'));
  assert.ok(find(0,3,'Conflicting claims'));
  assert.ok(!find(0,4,'Conflicting claims'));
  assert.ok(find(3,4,'Sealed victory claim'));
  assert.ok(!find(3,0,'Sealed victory claim'));
  assert.ok(find(2,1,'Forced ballot'));
}
{
  const {cfg,add,edges}=sample();
  add(0,'mission_commit',[step('choose',{draw:2}),step('resource',{value:'steal'})]);
  add(1,'after_elimination',[step('resource',{value:'inherit',set:'victims'})],{kind:'reaction'});
  add(2,'mission_commit',[step('choose'),step('resource',{value:'give',amount:2})]);
  add(5,'mission_commit',[step('notify')],{limit:{uses:2}});
  add(3,'mission_commit',[step('notify')],{limit:{uses:'each_event'}});
  for(const event of ['mission_commit','final'])add(4,event,[step('strike')],{limit:{uses:1,sharedPool:'assassin_host_setting'}});
  let find=edges();
  assert.match(find(0,2,'Steal a power').source.when,/shortlist.*2/i);
  assert.ok(find(2,1,'Inherit a power'));
  assert.ok(!find(0,1,'Steal a power'));
  assert.ok(!find(0,3,'Steal a power'));
  assert.ok(!find(0,4,'Steal a power'));
  assert.ok(!find(2,0,'Give charges'));
  cfg.seats[2].extra=5;
  assert.ok(!edges()(2,4,'Give charges'));
  cfg.assassin='split';
  find=edges();
  assert.ok(find(0,4,'Steal a power'));
  assert.match(find(2,0,'Give charges').why,/2 charges/);
  assert.ok(find(2,4,'Give charges'));
  assert.ok(!find(2,3,'Give charges'));
}
{
  const {add,edges}=sample();
  add(0,'deal',[step('ward')],{kind:'passive_modifier'});
  add(1,'mission_commit',[step('choose'),step('strike',{shields:2})],{seat:'off'});
  add(2,'unblocked_mission_strike',[step('choose',{pool:'attacker'}),step('resource',{value:'steal'})],{kind:'reaction'});
  add(3,'mission_commit',[step('notify')]);
  const find=edges();
  assert.ok(find(0,1,'Restricted target'));
  assert.ok(!find(1,0,'Mission strike'));
  assert.match(find(1,2,'Mission strike').why,/two shields/i);
  assert.ok(find(2,1,'Steal a power'));
  assert.ok(!find(2,3,'Steal a power'));
}
{
  const {gFlowWords:w,gDescribePower,gDescribeCard}=project(roles,gRun,C);
  const power={...C.newPower(),event:'captain_elected',unlock:{track:'failures',atLeast:2},steps:[step('victory')]};
  assert.match(w.power(power).lines.join(' '),/2 failed missions/);
  assert.match(gDescribeCard([power]),/elected captain/i);
  assert.match(gDescribePower(power),/opposing claims cancel/i);
  assert.match(w.step(step('resource',{value:'take',amount:3}),power).title,/3 charges/);
  assert.match(w.step(step('choose',{draw:3}),power).lines.join(' '),/shortlist.*3/i);
  assert.match(w.step(step('strike',{shields:2}),power).lines.join(' '),/two shields/);
  assert.match(w.goal({goal:{allOf:['own_leader_alive','sole_survivor']}}),/your leader survives.*only survivor/);
  for(const {definition} of roles){
    const flow=steps=>steps.flatMap(s=>[w.step(s),...flow(s.yes||[]),...flow(s.no||[])]);
    const output=[w.identity(definition),gDescribeCard(definition.powers),
      ...definition.powers.map(p=>[gDescribePower(p),w.power(p),flow(p.steps)])];
    assert.doesNotMatch(JSON.stringify(output),/undefined|\[object Object\]/,definition.name);
  }
}
console.log('Interaction map and flow descriptions · hidden allies, extra roles, goals, elections, transfers and defenses passed.');
