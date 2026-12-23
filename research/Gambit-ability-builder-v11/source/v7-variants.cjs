'use strict';
// The controls use the exact v5 role IDs and seat order. Changing the number
// of opponents only replaces ordinary filler roles. Static seats can be loaded
// in the browser. Redeals and per-test ability edits stay in the research set.
const assert=require('node:assert/strict');
const rulebook=require('./rulebook-lineups.json');
const profileNames=['default','aggressive','cautious','opportunistic','conservative','random','mixed'];
const deckIds='soldier martyr gambler turncoat pickpocket thief strategist fortune-teller recluse scavenger sniper survivor executioner improviser inheritor gunslinger'.split(' ');
const seedAt=(start,i)=>(start+Math.imul(i,0x9e3779b9))>>>0;
function policy(profile,seed,n,rate){
  if(profile==='default'&&rate==null)return;
  const players={},rules=[];
  if(profile==='mixed')for(let i=0;i<n;i++){
    let h=seed^Math.imul(i+171,0x9e3779b9);
    h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
    players[i]={preset:profileNames[((h^(h>>>16))>>>0)%5],rules:[]};
  }
  if(rate!=null)for(const [label,chance] of [['Fail',rate],['Pass',100]])
    rules.push({start:1,end:10,kind:'ballot',action:'label',chance,label});
  return {players,rules,preset:profile==='mixed'?'default':profile};
}
function asIds(cfg,convert){
  const role=r=>r==null||r==='random'?r:convert(r);
  const seats=cfg.seats.map(s=>Object.fromEntries(Object.entries(s).map(([k,v])=>[k,k==='side'?v:role(v)])));
  const leaders={good:role(cfg.leaders.good),evil:role(cfg.leaders.evil)};
  return {seats,leaders,assassin:cfg.assassin,trialMode:cfg.trialMode||'auto',rules:cfg.rules||{}};
}
function dealExtras(cfg,seed,deck,roles){
  // Independent of the strategy and engine streams. As in the v5 study,
  // reject the whole ordered draw on a side mismatch.
  let state=seed^0x5b0e0231;
  function die(n){
    let t=state=(state+0x6D2B79F5)>>>0;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);
    return Math.floor((((t^t>>>14)>>>0)/4294967296)*n);
  }
  redraw:for(;;){
    const pool=deck.slice();
    for(let i=0;i<cfg.seats.length;i++){
      const j=i+die(pool.length-i);[pool[i],pool[j]]=[pool[j],pool[i]];
      const side=roles[pool[i]].side;
      if(side!=='either'&&side!=='neutral'&&side!==cfg.seats[i].side)continue redraw;
    }
    return {...cfg,seats:cfg.seats.map((s,i)=>({...s,extra:pool[i]}))};
  }
}
function tablesFor({makeGame,roles}){
  const out=[];
  const base=id=>structuredClone(rulebook.find(x=>x.preset==='rb-'+id).config);
  const preset=(name,n=8)=>asIds(makeGame(n,name,20001),r=>roles[r].id);
  function add(id,label,roster,rules={},against=null,spec={}){
    const config={...structuredClone(roster),rules:{...rules}};
    const size=config.seats.length,evil=config.seats.filter(s=>s.side==='evil').length;
    assert(!out.find(x=>x.id===id),id);
    if(against)assert(out.find(x=>x.id===against&&x.size===size),id+' missing control '+against);
    const picker=!spec.control&&!spec.deal&&!spec.wound&&!spec.rate&&!spec.mute&&!spec.exclude;
    out.push({id,label,size,evil,config,against,picker,...spec});
  }
  const declining=[100,80,60,40,20],curve={assassinCurve:declining},certain={assassinCurve:declining.map(()=>100)};
  const decl10=[100,91,82,73,64,56,47,38,29,20],floor10=[...declining,20,20,20,20,20];
  const mission=cfg=>({...cfg,assassin:'shared'});
  const judge=cfg=>{
    const c=structuredClone(cfg);
    c.seats.find(s=>s.r==='villager').office='judge';return c;
  };
  const quota=(cfg,target)=>{
    const c=structuredClone(cfg);
    for(let n=c.seats.filter(s=>s.side==='evil').length;n!==target;n+=Math.sign(target-n)){
      const more=n<target,seat=c.seats.find(s=>s.r===(more?'villager':'minion'));
      assert(seat);seat.side=more?'evil':'good';seat.r=more?'minion':'villager';
    }
    c.seats.sort((a,b)=>Number(a.side==='evil')-Number(b.side==='evil'));
    return c;
  };
  const a=base('avalon-8'),m=mission(a),j=judge(m),e=base('election-8');
  add('av-final','Avalon · Final shot',a,{},null,{control:true});
  add('av-sure','Avalon · Certain mission shot',m,certain,'av-final');
  add('av-curve','Avalon · Declining accuracy',m,curve,'av-sure');
  add('av-witness','Avalon · Add Witness',m,{...curve,witness:true},'av-curve');
  add('av-judge','Avalon · Add Judge only',j,curve,'av-curve');
  add('av-both','Avalon · Witness and Judge',j,{...curve,witness:true},'av-judge');
  const swaps=structuredClone(j);
  assert.deepEqual([swaps.seats[2].r,swaps.seats[7].r],['villager','minion']);
  swaps.seats[2].r='vigilante';
  swaps.seats[7].r='saboteur';
  add('av-swaps','Avalon · Vigilante and Saboteur',swaps,{...curve,witness:true},'av-both');
  add('av-long','Avalon · Ten missions, steady decline',m,{assassinCurve:decl10,rounds:10});
  add('av-floor','Avalon · Ten missions, early drop',m,{assassinCurve:floor10,rounds:10},'av-long');
  add('av-zero','Avalon · Always miss',m,{assassinCurve:[0,0,0,0,0]},'av-sure',{exclude:true});
  add('court','Hidden Court · Standard',preset('hidden-court'),{},null,{control:true});
  add('court-curve','Hidden Court · Declining accuracy',preset('hidden-court'),curve,'court');
  add('sh-base','Election · Captain',e,{},null,{control:true});
  add('sh-scan','Election · Early investigation',e,{usurper:'investigate'},'sh-base');
  add('sh-crew','Election · Approved crew',e,{usurper:'crew'},'sh-base');
  add('sh-joint','Election · Joint, captain claim',e,{usurper:'joint'},'sh-base');
  add('sh-deputy','Election · Joint, deputy claim',e,{usurper:'deputy'},'sh-joint');
  add('sh-orders','Election · Private orders',e,{usurper:'joint',orders:true},'sh-joint');
  add('sh-term','Election · Deputy term limits',e,{usurper:'joint',termLimits:true},'sh-joint');
  add('last-election','Last Election · Standard',preset('last-election'),{},null,{control:true});
  add('last-joint','Last Election · Joint',preset('last-election'),{usurper:'joint'},'last-election');
  add('last-orders','Last Election · Private orders',preset('last-election'),{usurper:'joint',orders:true},'last-joint');
  for(const [n,count] of [[5,2],[6,2],[6,3],[7,3]]){
    const c=quota(base('badges-'+n),count),id='badges-'+n+'-'+count,split=(n-count)+'–'+count;
    add(id,'BANG! · Badges '+split,c,{},count===3&&n===6?'badges-6-2':null,{control:n!==6||count===2});
    const r={...c,leaders:{good:'random',evil:'random'}};
    add(id+'-hidden','BANG! · Hidden Marshal '+split,r,{marshal:'hidden'});
    add(id+'-public','BANG! · Public Marshal '+split,r,{marshal:'public'},id+'-hidden');
  }
  const b=base('badges-7');
  for(const deal of [true,false]){
    const k=deal?'dealt':'static',title=deal?'BANG! · Dealt':'BANG! · Badges';
    const ref=deal?'dealt':'badges-7-3';
    if(deal)add(k,title+' standard',b,{},null,{deal});
    add(k+'-easy',title+' easier goal',b,{renegadeEasy:true},ref,{deal});
    add(k+'-escape',title+' escape',b,{renegadeEscape:true},ref,{deal});
    add(k+'-both',title+' both changes',b,{renegadeEasy:true,renegadeEscape:true},k+'-escape',{deal});
  }
  add('crossfire','Crossfire · Standard',preset('crossfire'),{},null,{control:true});
  const village=base('ultimate-8'),scan={scan:true},hunt={scan:true,hunt:true},day={...hunt,dayVote:true};
  const pack={time:'immediate',lock:true},parity={time:'round',lock:false};
  const long={...day,rounds:10},both={...long,victory:{parity,pack}};
  for(const [id,roster,wolves,table] of [['ww',village,3,'Adapted'],['lone',quota(village,1),1,'One wolf'],['hollow',quota(base('hollow-8'),2),2,'Two wolves']]){
    const put=(name,label,rules,against)=>add(id+name,table+' · '+label,roster,rules,against?id+against:null);
    add(id,table+' · Original investigator',roster,{},null,{control:wolves===3});
    add(id+'-scan',table+' · Investigator',roster,scan,id);
    put('-hunt','Hunt',hunt,'-scan');
    put('-day','Hunt and day vote',day,'-hunt');
    put('-long','Ten cycles',long,'-day');
    put('-pack','Defeat the pack',{...long,victory:{pack}},'-long');
    put('-parity','Parity',{...long,victory:{parity}},'-long');
    put('-both','Both endings',both,'-pack');
  }
  const rest={...both,packRest:true},guards={...rest,nightGuard:true},rescue={...guards,nightRescue:true};
  for(const [name,setting,ref] of [['rest',rest,'both'],['guard',guards,'rest'],['rescue',rescue,'guard'],['strike',{...rescue,healerStrike:true},'rescue']]){
    add('hollow-'+name,'Two wolves · Add '+name,quota(base('hollow-8'),2),setting,'hollow-'+ref);
  }
  const town=preset('salem-8');
  add('salem','Night Watch · Original',town,{},null,{control:true});
  add('salem-facts','Night Watch · Advance disclosure',town,{salem:true},'salem');
  add('salem-secrets','Night Watch · Reveal on a hit',town,{health:'secrets'},'salem');
  add('salem-wounds','Night Watch · Wounds',town,{health:'wounds'},'salem');
  add('salem-medic','Night Watch · Wounds and Medic',town,{health:'wounds',medic:true},'salem-wounds');
  add('av-wounds','Avalon · Persistent wound',m,{...certain,health:'wounds'},'av-sure');
  add('av-secrets','Avalon · Secret on hit',m,{...certain,health:'secrets'},'av-sure');
  for(const duration of [1,2]){
    const wound={type:'fatal',severity:2,treatment:'antidote',duration};
    add('poison-'+duration,'Poison · '+duration+' turn deadline',m,{...certain,health:'wounds'},duration===1?'av-wounds':'poison-1',{wound});
    add('poison-'+duration+'-medic','Poison · '+duration+' with Medic',m,{...certain,health:'wounds',medic:true},'poison-'+duration,{wound});
  }
  for(const recovery of ['natural','treatment','either']){
    const wound={type:'nonlethal',severity:1,recovery,...(recovery==='treatment'?{}:{duration:1}),...(recovery==='natural'?{}:{treatment:'medicine'})};
    add('bruise-'+recovery,'Bruise · '+recovery,m,{...certain,health:'wounds',medic:true},recovery==='natural'?'poison-1-medic':'bruise-natural',{wound});
  }
  for(const n of [5,6,7,9,10]){
    const c=base('avalon-'+n);
    add('av-'+n,'Avalon · Final shot',c,{},null,{control:true});
    add('av-curve-'+n,'Avalon · Declining accuracy',mission(c),curve,'av-'+n);
  }
  for(const [k,r,settings] of [['av-curve',m,curve],['sh-base',e,{}],['ww-scan',village,scan],['salem',town,{}],['badges-7-3',b,{}]])
    for(const rate of [25,75])add(k+'-rate-'+rate,'Ballot test · '+k+' '+rate+'%',r,settings,k,{rate});
  return out;
}
module.exports={profileNames,deckIds,seedAt,policy,asIds,dealExtras,tablesFor};
