
// Choice policies can inspect only the decision supplied to the current seat.
// Behavior changes the suggestion, never the rules, deck, outcome or legal menu.
const gBehaviorDefaults=Object.freeze({coordination:100,deduction:'intermediate',bluffing:'medium',sharing:'selective',mistakes:0});
const gBehaviorOptions=Object.freeze({
 coordination:Object.freeze([0,25,50,75,100]),
 deduction:Object.freeze(['novice','intermediate','expert']),
 bluffing:Object.freeze(['low','medium','high']),
 sharing:Object.freeze(['secretive','selective','open']),
 mistakes:Object.freeze(Array.from({length:21},(_,i)=>i))
});
function gNormalizeBehavior(raw){
 if(raw==null||raw===gBehaviorDefaults)return gBehaviorDefaults;
 const result={};
 for(const key in gBehaviorOptions){
   const value=raw[key];
   result[key]=gBehaviorOptions[key].includes(value)?value:gBehaviorDefaults[key];
 }
 return result;
}
const gPresets={default:'Role defaults',aggressive:'Aggressive',cautious:'Cautious',opportunistic:'Opportunistic',conservative:'Conservative',random:'Random'};
const gDecisionKinds={claim:'Speak at the table',activate:'Use a power',target:'Select targets',decision:'Respond to a choice',captain:'Approve a captain',team:'Propose a team',ballot:'Submit a mission ballot',tip:'Submit a tip',transfer:'Transfer evidence',nominate:'Nominate',trial:'Choose a trial format',vote:'Vote at trial',final:'Final ability'};
const gRandom=(seed,id)=>{
 let m=seed|0;
 for(let i=0;i<id.length;i++)m=Math.imul(m^id.charCodeAt(i),16777619);
 m=Math.imul(m^(m>>>16),0x7feb352d);m=Math.imul(m^(m>>>15),0x846ca68b);
 return ((m^(m>>>16))>>>0)/4294967296;
};
function gPolicy(opt,d){
 const style=opt.strategy,defaults=d.defaults.slice();
 if(!style)return defaults;
 const local=style.players?.[d.seat],preset=local?.preset||style.preset||'default';
 const available=d.options.map(o=>String(o.id)),rand=s=>gRandom(opt.seed,d.id+'/'+s);
 const sorted=(fn,count)=>available.map((id,i)=>({id,s:fn(i)})).sort((a,b)=>b.s-a.s).slice(0,count).map(x=>x.id);
 const count=Math.min(d.max,Math.max(d.min,defaults.length,1));
 const score=i=>Number(d.scores?.[i]||0);
 const best=()=>sorted(score,count), random=()=>sorted(i=>rand(i),count);
 const pick=re=>{const o=d.options.find(o=>re.test(o.label));return o?[String(o.id)]:defaults};
 const respond=rule=>{
   switch(rule.action){
    case 'best':return best();
    case 'lowest':return sorted(i=>-score(i),count);
    case 'first':return available.slice(0,count);
    case 'last':return available.slice(-count);
    case 'random':return random();
    case 'timeout':return [];
    case 'label':{
      const choice=d.options.find(o=>o.label.toLowerCase()===String(rule.label).trim().toLowerCase());
      return choice&&d.min<=1?[String(choice.id)]:defaults;
    }
    default:return defaults;
   }
 };
 for(const profile of [local,style]){
  if(!profile?.rules?.length)continue;
  for(const rule of profile.rules){
   if(rule.kind!==d.kind||d.round<rule.start||d.round>rule.end)continue;
   if(rule.power&&!d.branch?.toLowerCase().includes(rule.power.toLowerCase().trim()))continue;
   if(rule.threshold!=null&&Math.max(...d.scores)<rule.threshold)continue;
   if(rand('probability'+profile.rules.indexOf(rule))*100<rule.chance){
     d.customRule=profile===local?'Seat':'Table';
     return respond(rule);
   }
  }
 }
 if(preset==='default'||d.planned)return defaults;
 if(preset==='random')return random();
 if(['target','team'].includes(d.kind))return preset==='aggressive'&&!d.highStakes&&rand('risk')<.24?random():best();
 if(d.kind==='activate'||d.kind==='final'){
   const use=d.kind==='final'||preset==='aggressive'||(preset==='cautious'&&d.round>=3)||(preset==='conservative'&&d.round>=5)||(preset==='opportunistic'&&d.round>=2&&rand('chance')<.7);
   return use?available.slice(0,1):pick(/skip|hold|wait|save|pass|decline/i);
 }
 if(d.kind==='ballot'){
   const chance={aggressive:.9,cautious:.35,opportunistic:d.round>2?.85:.45,conservative:.23}[preset];
   return rand('fail')<chance?pick(/^fail/i):pick(/^pass/i);
 }
 if(d.kind==='decision'){
   if(preset==='aggressive')return pick(/strike|execute|attack|enforce/i);
   if(preset==='conservative')return pick(/pardon|spare|decline/i);
 }
 return defaults;
}
// Swap one option, preserving crew size and legal bounds. A trial
// ballot may also change from empty to one vote, or back.
function gOtherChoice(d,chosen,seed){
 const rest=d.options.filter(o=>!chosen.includes(String(o.id)));
 const draw=(tag,n)=>Math.floor(gRandom(seed,d.id+'/mistake/'+tag)*n);
 if(rest.length&&(chosen.length||d.max>0)){
   const out=chosen.slice();
   out[draw('from',out.length)]=String(rest[draw('to',rest.length)].id);
   return out;
 }
 if(chosen.length>d.min)return chosen.filter((_,k)=>k!==draw('remove',chosen.length));
 return chosen;
}
function gChoose(opt,d,slip=0,seed=opt.seed,metrics){
 let chosen=gPolicy(opt,d);
 if(!d.customRule&&slip&&gRandom(seed,d.id+'/mistake')*100<slip){
   const changed=gOtherChoice(d,chosen,seed);
   if(changed!==chosen){
     if(metrics)metrics.behaviorMistakes=(metrics.behaviorMistakes||0)+1;
     d.reason='A simulated mistake changed the intended choice to another legal answer.';
     chosen=changed;
   }
 }
 if(d.customRule)d.reason=d.customRule+' rule matched and took priority over the automatic suggestion.';
 return opt.choose?.({...d,defaults:chosen})??chosen;
}
function gSnapshot(cfg,seed,strategy) {
 const ids=[...new Set(cfg.seats.flatMap(s=>[s.r,s.office,s.extra]).filter(Number.isInteger))];
 const included=new Set([...ids,...cfg.seats.map(s=>s.objective)]);
 return {version:2,cfg:structuredClone({social:true,...cfg,behavior:gNormalizeBehavior(cfg.behavior),tactics:cfg.social!==false&&cfg.tactics!==false}),seed:seed>>>0,strategy:structuredClone(strategy),
  book:roles.map((r,i)=>included.has(i)?{name:r.name,id:r.id,side:r.side,goal:r.goal,art:r.custom?.art??i,definition:structuredClone(r.definition)}:{id:r.id,name:r.name,side:r.side}), ids};
}
// Before v8, saved snapshots included social reasoning but no tactical
// policy. Rewinding a historical decision should preserve that model.
function gReplayConfig(cfg){return cfg.tactics==null?{...cfg,tactics:false}:cfg}
function gTrace(setup,answers=[],mode='review',seat=0,muted=-1){
 const events=[],choices=[],stop={},director=mode!=='player';
 const opts={seed:setup.seed,strategy:setup.strategy,roles:setup.book,muted,trace:true,
   log:e=>{if(director||e.to==='table')events.push(e);else if(Array.isArray(e.to)&&e.to.includes(seat))events.push({...e,to:[seat]})},
   choose:d=>{
     const index=choices.length;
     const prev=answers[index];
     const known=prev&&prev.id===d.id&&prev.answer.every(id=>d.options.some(o=>String(o.id)===id));
     const pause=!known&&(mode==='director'||!director&&d.seat===seat);
     if(pause){stop.next=d;throw stop}
     const answer=known?prev.answer:d.defaults;
     choices.push({id:d.id,answer,info:d,manual:known&&!!prev.manual});
     return answer;
   }};
 try{return {events,choices,game:gRun(gReplayConfig(setup.cfg),setup.seed,opts)}}
 catch(e){if(e!==stop)throw e;return {events,choices,next:stop.next}}
}
const gCompact=choices=>choices.map(({id,answer,manual})=>({id,answer,manual:!!manual}));
async function gBatch(setup,count,progress,signal,compare=true){
 if(!Number.isInteger(count)||count<1||count>10000)throw Error('Choose between 1 and 10,000 games.');
 const replayConfig=gReplayConfig(setup.cfg);
 const affectsDeal=r=>setup.cfg.seats.some(s=>s.r===r&&s.side==='evil')&&
    (setup.book[r].definition.knowledge?.hiddenFromAllies||setup.book[r].definition.knowledge?.evilAllies==='if_evil_primary');
 const stats=setup.ids.filter(r=>setup.book[r].definition.powers.length||affectsDeal(r)).map(r=>({r,dealOnly:!setup.book[r].definition.powers.length,used:0,total:0,off:0,flips:0,sample:-1}));
 const out={good:0,evil:0,individual:0,completed:{},count,missions:0,stats,branches:new Map(),reasons:{},measures:{},goals:{},attempts:{},personal:{},compare};
 let j=0,last=performance.now();
 const record=(r,k,status)=>{
   const key=r+'|'+k;
   let b=out.branches.get(key);
   if(!b)out.branches.set(key,b={r,k,offered:0,chosen:0,resolved:0,expired:0,example:j});
   b[status]=(b[status]||0)+1;
   if(status==='resolved'&&b.resolved===1)b.example=j;
 };
 const strategy=(setup.strategy.preset!=='default'||setup.strategy.rules.length||Object.keys(setup.strategy.players).length)?setup.strategy:undefined;
 for(;j<count;j++){
   if(signal.aborted)throw new DOMException('Stopped','AbortError');
   const seed=practiceSeed(setup.seed,j),opt={seed,roles:setup.book,strategy,branch:record};
   const game=gRun(replayConfig,seed,opt);
   out[game.winner]++;out.missions+=game.missions;
   out.reasons[game.cause]=(out.reasons[game.cause]||0)+1;
   for(const [k,v] of Object.entries(game.measures||{}))out.measures[k]=(out.measures[k]||0)+v;
   const claims=new Set();
   for(const g of game.objectives||[]){
     if(g.claim){if(g.won)claims.add(g.r);continue}
     out.completed[g.r]=(out.completed[g.r]||0)+Number(g.completed??g.won);
     out.attempts[g.r]=(out.attempts[g.r]||0)+1;
     out.goals[g.r]=(out.goals[g.r]||0)+Number(g.won);
   }
   for(const r of claims)out.personal[r]=(out.personal[r]||0)+1;
   opt.branch=null;
   for(const row of stats){
     const n=game.uses[row.r]||0;
     row.used+=Number(n>0);row.total+=n;
     if(!compare)continue;
     opt.muted=row.r;
     const alt=gRun(replayConfig,seed,opt);
     if(alt.winner==='good')row.off++;
     if(alt.winner!==game.winner){row.flips++;if(row.sample===-1)row.sample=j}
   }
   if(performance.now()-last>24){progress(j+1,count);await new Promise(resolve=>setTimeout(resolve,0));last=performance.now()}
 }
 if(signal.aborted)throw new DOMException('Stopped','AbortError');
 return out;
}

