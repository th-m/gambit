// One simulation, one deal and one chronological decision stream. A replay
// replaces individual legal responses. The same engine runs automatic batches.
function gRun(cfg, seed, opt={}) {
 const book = opt.roles || roles;
 const gameRules=cfg.rules||{}, maxRounds=Math.min(10,Math.max(5,gameRules.rounds||5)), targetScore=Math.floor(maxRounds/2)+1;
 const healthActive=gameRules.health==='wounds';
 let mandateHolder=null,decided=null;
 const sealed=new Map();
 const victoryKeys=['leader','claim','parity','pack','objective','points'];
 const priority=[...new Set([...(gameRules.priority||[]),...victoryKeys])].filter(k=>victoryKeys.includes(k));
 const victoryRules=gameRules.victory||{};
 const hasEarly=!!(gameRules.victory||gameRules.objectives||gameRules.priority);
 const winInfo=id=>victoryRules[id]||{time:'final',lock:id==='claim'};
 const objectiveMode=r=>gameRules.objectives?.[book[r].id]||'shared';
 const fitSeats=()=>healthActive?A.filter(i=>isHealthy(i)):A;
 const eligibleCaptain=i=>alive(i)&&(!healthActive||isHealthy(i));
 const N=cfg.seats.length, all=cfg.seats.map((_,i)=>i), sides=['good','evil'];
 const behavior=gNormalizeBehavior(cfg.social!==false&&cfg.tactics!==false?cfg.behavior:null);
 const interactive=!!(opt.strategy||opt.choose||behavior.mistakes), verbose=!!(opt.log||opt.trace||opt.dealOnly);
 const uses=Array(book.length).fill(0), score=[0,0], hist=[], charges=new Map(), waiting=[], evidence=[];
 let powers=[];
 const retired=new WeakSet();
 const measures={trials:0,tipped:0,bookCases:0,hiddenCases:0,tipOnly:0,multi:0,single:0,separate:0,executions:0,goodProposed:0,evilProposed:0,goodLed:0,evilLed:0,failed:0,rejections:0,evilPresent:0};
 let round=0, phase='Deal', stage='deal', state=seed>>>0, lastPoint=0, jointDeath=null, m=null, A=all, chair=0, nomination=null;
 let victims=[], cause='', pending=[], trial=null, suspects=[], stay=false, caseOpen=null, ignoreHit=false;
 const claims=new Set(),personal=new Map(),elected=new Set();
 let attacker=null,missionActive=false;
 let prompts=Object.create(null), forecasts=[], eventCount=0, deathCount=0;
 const die=(n)=>{
   let t=state=(state+0x6D2B79F5)>>>0;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);
   return Math.floor((((t^t>>>14)>>>0)/4294967296)*n);
 };
 function rnd(tag){
   let h=seed^Math.imul(round+1,0x85ebca6b);
   for(let i=0;i<tag.length;i++)h=Math.imul(h^tag.charCodeAt(i),0x01000193);
   h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);return ((h^(h>>>16))>>>0)/4294967296;
 }
 const pick=(arr,k)=>arr[Math.floor(rnd(k)*arr.length)];
 const names=['Jo','Rae','Kit','Mina','Theo','Ada','Leo','Bea','Finn','Sam'].slice(0,N);
 for(let j=N-1;j>0;j--){const k=die(j+1); [names[j],names[k]]=[names[k],names[j]]}
 const list=ids=>ids.map(i=>names[i]).sort().join(', ');
 const P=cfg.seats.map((s,i)=>({...s,i,index:i,name:names[i],roleId:s.r,officeId:s.office,alive:true,leader:false,flags:Object.create(null),
   known:s.side==='evil'&&opt.muted!==-2&&opt.muted!==s.r&&book[s.r]?.definition?.knowledge?.evilAllies==='if_evil_primary',
   suspicion:Array(N).fill(0), certain:Array(N).fill(false), leaderGuess:Array(N).fill(0), knowledge:[], charm:new Set(), seen:new Set(),served:0,partner:null,lastClue:null}));
 const order=all.slice();
 for(let j=N-1;j>0;j--){const k=Math.floor(rnd('captainOrder'+j)*(j+1));[order[j],order[k]]=[order[k],order[j]]}
 const among=s=>all.filter(i=>P[i].side===s);
 const marshal=cfg.rules?.marshal?gMarshalSeat(cfg,book):-1;
 const leaders=sides.map(s=>{
   const pool=among(s).filter(i=>i!==marshal&&(cfg.leaders[s]==='random'||P[i].r===cfg.leaders[s]));
   const i=pool[die(pool.length)]; if(i!=null)P[i].leader=true;
   return i;
 });
 function tell(to,text){
   if(!verbose)return;
   if(Array.isArray(to)){
     if(!to.length)return;
     if(stage==='deal')for(const i of to)if(P[i])P[i].knowledge.push(text);
   }
   if(opt.log)opt.log({phase,text,to});
 }
 const direct=msg=>tell('director',msg);
 const show=msg=>tell('table',msg);
 const note=(i,msg)=>tell([i],msg);
 const styleOf=i=>opt.strategy?.players?.[i]?.preset||opt.strategy?.preset||'default';
 const adaptive=cfg.social!==false;
 const tactics=adaptive&&cfg.tactics!==false;
 const tactical=i=>tactics&&styleOf(i)!=='random';
 const atStake=()=>Math.max(...score)>=targetScore-1||round>=maxRounds;
 const failsNeeded=()=>round===4&&A.length>=7?2:1;
 if(tactics)Object.assign(measures,{tacticalBallots:0,tacticalFails:0,tacticalCover:0,tacticalUrgent:0,tacticalBlocks:0,tacticalShotOffers:0,tacticalShotUses:0});
 if(adaptive)Object.assign(measures,{socialClaims:0,socialBluffs:0,socialUpdates:0,socialRevisions:0,socialSignals:0,socialHolds:0});
 const observers=adaptive?P.map(p=>gObserver(p,styleOf(p.i),names,rnd,verbose?(i,text)=>{if(stage!=='deal')note(i,text)}:null,measures,tactical(p.i)?behavior:null)):null;
 // The two sounds carry no source or order. Not everyone identifies both.
 function hearPair(ids){
   if(ids.length!==2)return;
   const [a,b]=ids.slice().sort((a,b)=>a-b);
   for(const x of A)if(alive(x)&&rnd('audible/'+a+'/'+b+'/'+x)<(x===a||x===b?.88:.64))observers[x].heard(a,b);
 }
 const cap=x=>x==='evil'?'Evil':'Good';
 const alive=i=>P[i]?.alive;
 // The holder of a rule-powered duty knows their own duty at the deal.
 // Pick by a separate tag so enabling a duty cannot change a leader or deal.
 const healthMode=cfg.rules?.health||'classic';
 const woundMode=healthMode==='wounds';
 const dutySeat=(enabled,id,tag)=>!enabled?null:
    Number.isInteger(id)&&P[id]?.side==='good'?id:pick(among('good'),tag);
 const witnessSeat=dutySeat(cfg.rules?.witness,cfg.rules?.witnessSeat,'witness-duty');
 const fieldMedicSeat=dutySeat(woundMode&&cfg.rules?.medic,cfg.rules?.medicSeat,'medic-duty');
 // Analysis-only callback. Copy inputs so a logger cannot change the deal.
 if(opt.onStart)opt.onStart({seed,names:names.slice(),order:order.slice(),leaders:leaders.slice(),witness:witnessSeat,
   styles:all.map(styleOf)});
 if(witnessSeat!=null)note(witnessSeat,'Witness · An assassination attempt may reveal the shooter to you.');
 if(fieldMedicSeat!=null)note(fieldMedicSeat,'Medic · Treat one compatible injury on another player each mission.');
 const isHealthy=i=>alive(i)&&!P[i].injuries?.length;
 const trackDamage=k=>{measures[k]=(measures[k]||0)+1};
 let injurySerial=0;
 function treatmentOptions(ids,treatment,severity){
   const options=[];
   for(const i of ids)if(alive(i))for(const w of P[i].injuries||[]){
     if(w.recovery!=='natural'&&w.severity<=severity&&(treatment==='any'||w.treatment===treatment))options.push({i,w});
   }
   return options;
 }
 function treat(owner,j,options){
   if(!options.length)return false;
   const priority=({i,w})=>(w.type==='fatal'?12-w.remaining:w.type==='persistent'?6:2)+w.severity-threat(P[owner],i);
   const order=options.slice().sort((a,b)=>priority(b)-priority(a));
   const entries=order.map(({i,w})=>({id:String(w.id),label:names[i]+' · '+w.treatment+' · '+w.type+' #'+w.id}));
   const [chosen]=choose(owner,j,'target','Treat one injury',entries,[entries[0].id],1,1,order.map(priority),'wound');
   const found=order.find(({w})=>String(w.id)===chosen);
   if(!found)return false;
   const {i,w}=found;
   P[i].injuries=P[i].injuries.filter(x=>x!==w);
   trackDamage('healed');
   if(verbose){
     note(i,'Treatment · '+w.treatment+' cleared injury #'+w.id+'.');
     if(isHealthy(i))show(names[i]+' is fit for the next mission.');
   }
   if(isHealthy(i))trackDamage('returnsAfterTreatment');
   return true;
 }
 function fieldMedicine(){
   const i=fieldMedicSeat;
   if(i==null||!alive(i))return;
   const options=treatmentOptions(A.filter(x=>x!==i&&targetable(i,x)),'any',3);
   if(!options.length||ask(i,null,'activate','Medic · treat a wounded player',['Treat','Skip'],0)!==0)return;
   if(treat(i,null,options)){
     m.active.add(i);
     if(!m.categories.has(i))m.categories.set(i,new Set());
     m.categories.get(i).add('protection');
   }
 }
 function advanceWounds(){
   for(const shot of m.shots||[])reportShot(shot);
   if(!woundMode)return;
   const expired=[];
   for(const i of A){
     const player=P[i];
     if(!player.injuries?.length)continue;
     let fatal=false;
     for(const w of player.injuries){
       if(w.round===round||w.remaining==null)continue;
       if(--w.remaining===0){
         if(w.type==='fatal')fatal=true;
         else trackDamage('recovered');
       }else if(verbose)note(i,'Injury #'+w.id+' · '+w.remaining+' mission(s) to '+(w.type==='fatal'?'death':'recovery')+'.');
     }
     if(fatal){expired.push(i);trackDamage('poisonDeaths');continue}
     player.injuries=player.injuries.filter(w=>w.remaining!==0);
     if(isHealthy(i)&&verbose)show(names[i]+' recovered and can serve again.');
   }
   if(expired.length){
     // Timer deaths belong to this reveal wave, not to a later trial.
     for(const to of expired)pending.push({to,cause:'deadline'});
   }
 }
 function woundPlayer(i,x){
   const player=P[i],injuries=player.injuries??=[];
   if(injuries.some(w=>w.type==='persistent'))return true;
   if(!x.wound)throw Error('A damaging ability requires its own wound type.');
   const wound={...x.wound,by:x.by,source:x.source||'night',round,id:++injurySerial,remaining:x.wound.duration??null};
   injuries.push(wound);
   trackDamage('wounds');
   if(verbose){
     note(i,'Injury #'+wound.id+' · '+V2Catalog.woundText(wound)+'.');
     show(names[i]+' is wounded and cannot serve on a mission.');
   }
   return false;
 }
 function protectWithSecret(i){
   if(P[i].flags.revealedSecret)return false;
   const odd=order.indexOf(i)%2===0;
   const fact='My place in the original captain order is '+(odd?'odd':'even')+'.';
   if(ask(i,null,'decision','Reveal a fact to avoid this hit?',['Reveal · '+fact,'Decline'],0)!==0)return false;
   P[i].flags.revealedSecret=true;
   trackDamage('secretsRevealed');
   if(verbose)show(names[i]+' reveals a secret to survive. '+fact);
   return true;
 }
 // A claim is public and fallible. A verified name goes only to the Judge.
 function reportShot({by,hit,key}){
   m.publicClue=true;
   if(verbose){
     show('An assassination was attempted. The Judge may open a trial.');
     note(by,hit?'The shot was accurate. Defenses still apply.':'Your shot missed.');
   }
   const i=witnessSeat;
   if(i==null||!alive(i))return;
   const on=m.team.includes(i),chance=on?.6:.2;
   trackDamage('witnessChecks');
   trackDamage(on?'witnessOnChecks':'witnessOffChecks');
   if(rnd('identify/'+key)>=chance)return;
   trackDamage('witnessIDs');
   trackDamage(on?'witnessOnIDs':'witnessOffIDs');
   note(i,'Witness · You identified '+names[by]+' as the Assassin.');
   adjust(i,by,6);
   const judges=[...new Set(powers.filter(x=>alive(x.owner)&&canSpend(x)&&x.power.steps.some(s=>s.op==='trial')).map(x=>x.owner))];
   const actions=['Stay silent','Accuse publicly'];
   if(judges.length)actions.push('Send a verified anonymous tip');
   const method=ask(i,null,'decision','Witness · share the identification?',actions,
      styleOf(i)==='conservative'?0:judges.length&&styleOf(i)!=='aggressive'?2:1);
   if(method===2&&judges.length){
     trackDamage('witnessTips');m.tips.add(i);
     for(const judge of judges){
       note(judge,'Verified anonymous tip · '+names[by]+' fired the shot.');
       adjust(judge,by,6);
     }
   }else if(method===1){
     const [who]=select(i,null,'target','Accuse a player',A.filter(x=>x!==i),1,1,x=>x===by?10:0,'accusation/'+key);
     if(who==null)return;
     trackDamage('witnessAccusations');
     show(names[i]+' accuses '+names[who]+' of firing. This claim is unverified.');
     for(const seat of A)if(seat!==i)adjust(seat,who,.75);
   }
 }
 function abilityRoll(j){
   const a=j.power,curve=a.curve;
   if(!curve)return true;
   const length=cfg.rules?.rounds||5;
   const idx=Math.max(0,hist.length-(m&&hist.at(-1)===m?1:0));
   const chance=V2Catalog.probabilities(curve,length)[Math.min(idx,length-1)];
   const result=rnd('ability/'+j.key+'/'+j.budget.n+'/'+stage)*100<chance;
   if(verbose)note(j.owner,a.label+' · '+chance+'% · '+(result?'Success':'Miss'));
   return result;
 }
 function commitStrike(j,s,chosen){
   const i=j.owner,assassin=j.power.limit.sharedPool==='assassin_host_setting'&&missionActive&&stage!=='death';
   if(assassin){
     const curve=cfg.rules?.assassinCurve;
     const n=hist.length-(hist.at(-1)===m?1:0);
     const key=j.key+'/'+j.budget.n+'/'+j.step;
     const hit=curve?.length?rnd('assassin/'+key)*100<curve[Math.min(n,curve.length-1)]:abilityRoll(j);
     trackDamage('assassinAttempts');
     (m.shots??=[]).push({by:i,hit,key});
     if(!hit)return;
     trackDamage('assassinHits');
   }
   for(const x of chosen){
     pending.push({to:x,by:i,cause:stage==='death'?'death':'direct',shields:s.shields||1,wound:s.wound,source:j.power.id,
        night:j.power.id==='call-the-circle',assassin});
     if(verbose)direct(names[i]+' attempts a strike against '+names[x]+'.');
   }
 }

 const canContinue=()=>round<maxRounds&&A.length>=3&&Math.max(...score)<targetScore&&!decided&&(!healthActive||fitSeats().length>=2);
 if(cfg.rules)Object.assign(measures,{crewSeats:0,earlyWoundFinale:0,renegadeServed:0});
 
 const keys=arr=>arr.map(String);
 const branch=(j,k,status)=>{if(opt.branch)opt.branch(j.role,(j.metric||j.power.label)+(k?' · '+k:''),status)};
 // Separate steps with the same answer label and identical names in copied powers.
 function pathName(j,s,label){
   if(!opt.branch)return label;
   return (j.path?j.path+' / ':'')+(j.step+1)+' · '+label;
 }
 function adjust(i,j,delta){
   if(i===j||!P[i]||!P[j]||P[i].certain[j]||!Number.isFinite(delta))return;
   P[i].suspicion[j]=Math.min(6,Math.max(-6,P[i].suspicion[j]+delta));
 }
 function threat(p,j){
   if(adaptive){
     const v=observers[p.i].belief(j);
     return p.side==='good'?v:-v;
   }
   let v=p.suspicion[j];
   if(p.partner?.includes(j))v-=.87*p.suspicion[p.partner[0]===j?p.partner[1]:p.partner[0]];
   return Math.max(-6,Math.min(6,p.side==='good'?v:-v));
 }
 function rank(arr,fn,tag){
   let best=-Infinity, match;
   for(const i of arr){const n=fn(i)+2.5*rnd(tag+':'+i);if(n>best){match=i;best=n}}
   return match;
 }
 const think=(i,j)=>threat(P[i],j)+P[i].leaderGuess[j];
 // Option IDs are stable seat IDs even though names are displayed alphabetically.
 function choose(i,j,kind,title,options,defaults,min=1,max=1,scores=null,suffix='',planned=false,reason=''){
   if(!interactive&&!verbose)return defaults;
   // A recipient can respond to a hidden ability without learning which
   // player or copy issued the prompt. Its strategy uses the same public inputs.
   const own=j?.owner===i;
   const role=own&&!j.copied?j.role:P[i].r;
   const key=round+'/'+stage+'/'+i+'/'+(own?j.key:'-')+'/'+kind+'/'+(own?suffix:'');
   const id=key+'/'+(prompts[key]=(prompts[key]||0)+1);
   const d={id,seat:i,role,kind,title,round,phase,branch:j?.owner===i?j.power.label:'',options,min,max,defaults,scores:scores||options.map(x=>defaults.includes(x.id)?1:0)};
   // An explicit seat or table rule can replace the seat's plan. Never put
   // the private evidence, other seats' choices or the deal on this prompt.
   if(planned)d.planned=true;
   if(tactical(i)&&atStake()&&(kind==='team'||kind==='target'))d.highStakes=true;
   if(opt.choose){
     d.reason=styleOf(i)==='random'?'A seeded random choice, independent of the behavior settings.':
       reason||({
         captain:'The captain vote uses this seat’s trust, public claims and previous rejections.',
         team:'The suggested crew uses this seat’s clues and trust. A risk-taking style may try a less certain option.',
         vote:'The verdict weighs each suspect using this voter’s own evidence and suspicions.',
         claim:'This seat weighs speaking up, staying quiet and giving cover to another player.',
         target:'Targets are ranked from this seat’s information, the power’s purpose and its play style.',
         ballot:options.length===1?'Only Pass is available.':'This seat weighs the public score, the Fail threshold and known allies.'
       })[kind]||'The current strategy weighed the legal choices and this ability’s timing.';
   }
   const decision=interactive?gChoose(opt,d,tactical(i)?behavior.mistakes:0,seed,measures):undefined;
   const requested=Array.isArray(decision)?decision:defaults;
   const legal=[...new Set(requested.map(String))].filter(v=>options.some(o=>o.id===v));
   const used=legal.length<=max&&(legal.length>=min||!legal.length)?legal:defaults;
   if(verbose)note(i,title+' · '+(used.map(v=>options.find(o=>o.id===v)?.label).join(', ')||'No response'));
   return used;
 }
 function ask(i,j,kind,title,labels,automatic,scores,planned=false,reason=''){
   if(!interactive&&!verbose)return automatic;
   const id=choose(i,j,kind,title,labels.map((label,k)=>({id:String(k),label})),[String(automatic)],1,1,scores,'',planned,reason)[0];
   return id===undefined?-1:Number(id);
 }
 function select(i,j,kind,title,pool,count,min,fn,key,labels=names){
   const chosen=[],rest=pool.slice();
   for(let k=0;k<count&&rest.length;k++){
     const compare=adaptive&&kind==='team'&&k&&P[i].side==='good'?x=>fn(x)-(chosen.some(y=>observers[i].paired(x,y))?1.5:0):fn;
     const x=rank(rest,compare,key+':'+k);chosen.push(x);rest.splice(rest.indexOf(x),1);
   }
   if(!interactive&&!verbose)return chosen;
   const sorted=pool.slice().sort((a,b)=>labels[a]<labels[b]?-1:1);
   return choose(i,j,kind,title,sorted.map(k=>({id:String(k),label:labels[k]})),keys(chosen),min,Math.min(count,pool.length),sorted.map(fn),key).map(Number);
 }
 const roleSlots=p=>[p.r,p.office,p.extra];
 const goals=p=>[...new Set([...roleSlots(p),p.objective])].filter(r=>r!=null&&book[r]?.definition?.goal);
 function getPlayers(){
   return P.map(p=>({name:p.name,r:p.r,side:p.side,office:p.office,extra:p.extra,objective:p.objective,leader:p.leader,alive:p.alive,...(woundMode?{injuries:p.injuries||[]}:{}),knowledge:opt.dealOnly?p.knowledge:[]}));
 }
 // Only the primary character controls ally knowledge. If the list is partial,
 // an unlisted seat could be Good or a hidden ally, even to a strategic player.
 const hiddenAlly=i=>opt.muted!==-2&&opt.muted!==P[i].r&&book[P[i].r]?.definition?.knowledge?.hiddenFromAllies;
 for(const p of P){
   if(p.known){
     const others=among('evil').filter(i=>i!==p.i);
     const hidden=others.filter(hiddenAlly),allies=others.filter(i=>!hiddenAlly(i));
     for(const q of P)if(!hidden.length||q===p||allies.includes(q.i)){
       p.certain[q.i]=true;p.suspicion[q.i]=q.side==='good'?-5:5;
     }
     if(others.length){
       const message=!allies.length?'No Evil allies are visible.':(hidden.length?'Your visible Evil allies are ':'Your Evil allies are ')+list(allies)+'.';
       note(p.i,message);
       opt.onDeal?.({owner:p.i,role:p.r,what:'allies',scope:allies,hidden,recipients:[p.i],message});
     }
   }
   if(p.leader)note(p.i,'You lead '+cap(p.side)+'.');
   if(p.extra!=null&&book[p.extra])note(p.i,'Second character · '+book[p.extra].name+'.');
   if(p.objective!=null&&book[p.objective])note(p.i,'Personal objective · '+book[p.objective].name+'.');
   for(const [slotIndex,role] of roleSlots(p).entries()){
     if(role==null||role===opt.muted)continue;
     const def=book[role]?.definition;
     if(!def)continue;
     for(const [slot,power] of def.powers.entries()){
       if(!power.steps?.length)continue;
       const share=power.limit.sharedPool;
       const slotKey=p.i+'/'+['character','office','extra'][slotIndex]+'/';
       const pool=share&&!(share==='assassin_host_setting'&&cfg.assassin==='split'&&!gameRules.assassinCurve)?share:slot;
       const key=slotKey+pool;
       if(!charges.has(key))charges.set(key,{n:0,bonus:0,until:-1,shared:pool===share&&!!share});
       const metric=opt.branch&&def.powers.some((q,k)=>k!==slot&&q.label===power.label)?power.label+' #'+(slot+1):power.label;
       powers.push({owner:p.i,role,power,metric,budget:charges.get(key),limit:power.limit.uses==='each_event'?Infinity:power.limit.uses,key:slotKey+slot});
     }
   }
 }
 const remaining=j=>j.limit+j.budget.bonus-j.budget.n;
 // "Each event" covers repeated proposals or elimination waves in a round.
 // An explicit cooldown still suppresses all triggers in its configured window.
 const canSpend=j=>remaining(j)>0&&(round>j.budget.until||j.limit===Infinity&&!j.power.limit.skipRounds&&!j.budget.shared);
 const targetable=(i,x)=>i===x||!P[x]?.flags.ward||!(missionActive||stage==='proposed')||m.team.includes(i)&&m.team.includes(x);
 function legalPool(s,j){
   const pool=poolFor(s,j);
   return s.pool==='past_mission'?pool:pool.filter(x=>targetable(j.owner,x));
 }
 function poolFor(s,j){
   const i=j.owner, p=P[i];
   switch(s.pool){
    case 'any_living':case 'living':return A.filter(alive);
    case 'mission_member':case 'team':return m?.team||[];
    case 'other_mission_member':case 'other_living_mission_member':return (m?.team||[]).filter(x=>x!==i&&alive(x));
    case 'other_including_dead':return all.filter(x=>x!==i);
    case 'wounded':case 'wounded_other':return A.filter(x=>alive(x)&&!isHealthy(x)&&(x!==i||s.pool==='wounded'));
    case 'other_uncharmed_living':return A.filter(x=>x!==i&&!p.charm.has(x)&&alive(x));
    case 'other_good':return among('good').filter(x=>x!==i);
    case 'opposite_of_target_including_dead':return all.filter(x=>P[x].side!==P[j.vars.targets?.[0]]?.side);
    case 'victim':return victims;
    case 'attacker':return attacker==null?[]:[attacker];
    case 'other_suspect':return suspects.filter(x=>x!==i);
    case 'past_mission':return hist.map((_,k)=>k);
    case 'warrant_target':return [p.flags.warrant].filter(alive);
    case 'evil':case 'good':return among(s.pool);
    case 'self':return [i];
    case 'off_team':return A.filter(x=>!m?.team.includes(x)&&x!==i&&alive(x));
    default:return A.filter(x=>x!==i&&alive(x));
   }
 }
 function targets(j,s){
   const key=s.set||'targets';
   const v=j.vars[key];
   return key==='holder'||key==='owner'?[j.owner]:key==='living'?A:key==='team'?(m?.team||[]):key==='victims'?victims:Array.isArray(v)?v:[];
 }
 function audience(j,s){
   const i=j.owner;
   switch(s.audience){
     case 'target':case 'targets':return targets(j,s);
     case 'heir':return [P[i].flags.heir].filter(alive);
     case 'team':case 'mission':return m?.team||[];
     case 'table':return all;
     case 'living':return A.filter(alive);
     case 'others':return A.filter(n=>n!==i&&alive(n));
     case 'good':case 'evil':return among(s.audience).filter(alive);
     case 'random_living_good':return [pick(among('good').filter(alive),j.key+'good')].filter(alive);
     case 'role':return A.filter(n=>roleSlots(P[n]).some(r=>r!=null&&book[r]?.id===s.role));
     case 'judge':return powers.filter(q=>q.power.steps.some(x=>x.op==='trial')&&alive(q.owner)).map(q=>q.owner);
     case 'system':return [];
     default:return [i];
   }
 }
 function witness(i,label,step={},j){
   if(!alive(i))return;
   const after=round+Number(step.evidenceDelay||0);
   const item={id:evidence.length,holder:i,label,source:j?.vars?.$observedRound||round,after,
     until:after+Number(step.evidenceLife||1)-1,left:step.evidenceUses||1,transfer:step.transfer||'none',purpose:step.purpose||'both',bet:j?.power.steps.some(x=>x.op==='bet')};
   evidence.push(item);
   if(verbose)note(i,'Evidence · '+label+' · available R'+item.after+(item.until>item.after?'–'+item.until:''));
 }
 function context(j,s){
   return {P,A,m,hist,score,round:stage==='final'&&m?m.round:round,phase,cfg,die,stage,muted:opt.muted,roles:book,key:j.key,steps:j.power.steps,power:j.power,role:j.role,owner:j.owner,vars:j.vars,
     fallback:()=>missing(j,s),pickReplacement:()=>select(j.owner,j,'target','Choose a replacement',A.filter(x=>alive(x)&&targetable(j.owner,x)),1,1,x=>think(j.owner,x),j.key+'replace'),
     ids:targets(j,s),victims,cause,adjust,rnd,pick,list,tell,rank,threat,fire,leaders,verbose,
     onDeal:stage==='deal'?opt.onDeal:null,
     observers,hearPair:adaptive?hearPair:null,
     witness:(i,text,k)=>witness(i,text,k||s,j),ask:(i,title,labels,def)=>ask(i,j,'decision',title,labels,def),recipients:(x)=>audience(j,x||s)};
 }
 // A choice is asked once, with the branch selected only after all responders
 // finish. A timeout never becomes a refusal unless explicitly configured.
 function decision(j,s){
   let who=audience(j,s).filter(alive);
   if(!who.length&&s.missing==='heir'&&alive(P[j.owner].flags.heir))who=[P[j.owner].flags.heir];
   if(!who.length&&s.missing==='retarget')who=select(j.owner,j,'target','Choose a replacement',A.filter(x=>alive(x)&&targetable(j.owner,x)),1,1,x=>think(j.owner,x),j.key+'redirect');
   if(!who.length)return missing(j,s);
   const nominees=s.showTargets?j.vars.targets:null;
   if(s.showTargets&&(!Array.isArray(nominees)||!nominees.length))return missing(j,s);
   const prompt=(s.prompt||'Accept?')+(nominees?' · '+list(nominees):''), labels=[s.yesLabel||'Yes',s.noLabel||'No'];
   if(s.decline)labels.push('Decline');
   if(opt.branch)for(let n=0;n<(s.rule==='each'?who.length:1);n++){
     branch(j,pathName(j,s,s.yesLabel),'offered');branch(j,pathName(j,s,s.noLabel),'offered');
   }
   const answers=who.map(i=>{
     const request=i===j.owner?j.key:'recipient/'+i+'/'+prompt;
     let auto=rnd(request+'answer'+i)<(s.decline?.1:0)?2:Number(rnd(request+'answerPick'+i)>(hasStrike(s.yes)?.8:.52));
     const knownTarget=j.vars.targets?.[0];
     if(adaptive&&auto!==2&&(i===j.owner||s.showTargets)&&knownTarget!=null&&hasStrike(s.yes)){
       const danger=think(i,knownTarget);
       // Preserve the strike branch’s prior and adjust it for this target.
       const strikeChance=.8-.1*observers[i].caution()+.145*danger;
       auto=Number(rnd(request+'answerPick'+i)>Math.max(.02,Math.min(.98,strikeChance)));
       if(verbose)note(i,'Considering a strike · '+names[knownTarget]+' has a threat score of '+danger.toFixed(2)+'.');
     }
     const picked=ask(i,j,'decision',prompt,labels,auto);
     const vote=picked<0?s.timeout==='yes'?0:s.timeout==='no'?1:-1:picked;
     return {i,picked,vote};
   });
   const yes=answers.filter(r=>r.vote===0).map(r=>r.i), no=answers.filter(r=>r.vote===1).map(r=>r.i);
   const key=s.save||'accepted';
   j.vars.acceptedPlayers=yes;
   j.vars.refusedPlayers=no;
   if(s.visibility==='public'||s.visibility==='owner'){
     for(const a of answers)tell(s.visibility==='public'?'table':[j.owner],names[a.i]+' · '+prompt+' · '+(labels[a.picked]||'No reply'));
   } else if(s.visibility==='totals')show(prompt+' · '+yes.length+' for, '+no.length+' against, '+(who.length-yes.length-no.length)+' abstained.');
   const visible=(v,x,seat)=>{
     v[key]=x;
     if(s.visibility==='owner'||s.visibility==='public'||s.visibility==='totals')v[key+'@'+j.owner]=x;
     if(s.visibility==='public'||s.visibility==='totals')v[key+'@table']=x;
     if(seat!=null)v[key+'@'+seat]=x;
   };
   if(s.rule==='each'){
     for(const {i,vote} of answers){
       if(vote!==0&&vote!==1)continue;
       const vars=Object.assign(Object.create(null),j.vars,{respondent:[i],targets:[i]});
       visible(vars,vote===0,i);
       fork({...j,vars},s,vote===0);
     }
     j.vars[key]=yes.length>0;
     return true;
   }
   let x;
   if(!yes.length&&!no.length)return missing(j,s);
   if(s.rule==='all')x=yes.length===who.length;
   else if(s.rule==='any')x=!!yes.length;
   else if(s.rule==='threshold')x=yes.length>=s.threshold;
   else if(yes.length===no.length&&s.tie==='owner')x=ask(j.owner,j,'decision','Break tie · '+prompt,labels.slice(0,2),1)===0;
   else x=yes.length>who.length/2||(yes.length===no.length&&s.tie==='pass');
   visible(j.vars,x,who.length===1?who[0]:null);
   fork(j,s,x);
   return true;
 }
 function hasStrike(steps){return !!steps?.some(x=>x.op==='strike'||hasStrike(x.yes)||hasStrike(x.no))}
 function hasCopy(steps){return !!steps?.some(x=>x.op==='resource'&&x.value==='copy'||hasCopy(x.yes)||hasCopy(x.no))}
 function missing(j,s){
   if(s.missing==='skip')return true;
   if(s.missing==='refund'&&!j.refunded){
     j.refunded=true;
     j.budget.n=Math.max(0,j.budget.n-1);
     j.budget.until=j.previousUntil;
     uses[j.role]=Math.max(0,uses[j.role]-1);
   }
   return false;
 }
 function fork(j,s,x){
   const label=pathName(j,s,x?(s.yesLabel||'True'):(s.noLabel||'False'));
   const path=x?s.yes:s.no;
   if(s.op==='condition')branch(j,label,'offered');
   branch(j,label,'chosen');
   if(verbose)direct(j.power.label+' · '+(s.prompt||s.value)+' → '+label+'.');
   if(path?.length)run({...j,path:label},path,0,false,label);
   else branch(j,label,'resolved');
 }
 function selectTargets(j,s){
   const pool=legalPool(s,j), i=j.owner, count=s.count||1, min=s.min||count;
   const past=s.pool==='past_mission', remembered=s.pool==='warrant_target';
   if(s.draw>0&&s.draw<pool.length){
     // Partial Fisher–Yates samples distinct candidates before a player chooses.
     for(let k=0;k<s.draw;k++){
       const n=k+Math.floor(rnd(j.key+'/draw/'+j.step+'/'+k)*(pool.length-k));
       [pool[k],pool[n]]=[pool[n],pool[k]];
     }
     pool.length=s.draw;
   }
   if(pool.length<min&&s.missing==='heir'&&alive(P[i].flags.heir)&&targetable(i,P[i].flags.heir)&&min===1)pool.push(P[i].flags.heir);
   if(pool.length<min){
     if(s.missing==='retarget'){
       const fresh=A.filter(x=>x!==i&&alive(x)&&targetable(i,x));
       if(fresh.length>=min)return selectTargets(j,{...s,missing:'expire',pool:'other_living'});
     }
     return missing(j,s);
   }
   const labels=past?hist.map(h=>'Round '+h.round):names;
   const protective=j.power.steps.some(step=>step.op==='heal'||step.op==='prevent'||step.op==='redirect'||step.op==='mark'&&step.value==='heir');
   const help=protective||adaptive&&j.power.steps.some(step=>step.op==='nominate'||step.op==='resource'&&step.value==='give'||step.op==='mask'&&step.value==='protect'||step.op==='notify'&&step.value==='trust_note'&&P[i].side==='good');
   const scan=adaptive&&j.power.steps.some(step=>step.op==='observe'&&['same','side','fail'].includes(step.what));
   const fn=past?()=>0:x=>help?
      (adaptive? (i===x?(P[i].leader?2.4:.35)+observers[i].caution():-threat(P[i],x)+(P[i].protectedLeader===x?3:0)): -think(i,x)):
      scan?1.7-.55*Math.abs(threat(P[i],x))+.18*threat(P[i],x):think(i,x);
   if(adaptive&&verbose&&!past&&pool.length>1)note(i,(help?'Support priority':scan?'Information value':'Target priority')+' · '+pool.map(x=>names[x]+' '+fn(x).toFixed(1)).sort().join(', ')+'.');
   const ids=remembered?pool:select(i,j,'target',j.power.label+' · choose '+(past?'a mission':min===count?String(count):min+'–'+count),pool,count,min,fn,j.key+s.save,labels);
   if(ids.length<min)return missing(j,s);
   j.vars[s.save||'targets']=ids;
   if(gameRules.scan)experiments.recordTarget(j,ids[0]);
   if(m&&!past)for(const x of ids)m.targets.push({by:i,to:x,category:j.power.category});
   return true;
 }
 // Charges belong to the pool, not the step. A transfer changes capacity, while
 // spending changes usage. Recovery can never create a copy of a donated charge.
 function resource(j,s,ids){
   const i=j.owner,action=s.value,n=s.amount||1;
   const other=ids[0];
   const fail=()=>{
     if(verbose)note(i,j.power.label+' · No eligible power or charge.');
     return missing(j,s);
   };
   const pool=(owner,test)=>{
     const seen=new Set();
     return powers.filter(q=>{
       if(q.owner!==owner||q.copied||q.budget===j.budget||q.budget.shared||!Number.isFinite(q.limit)||seen.has(q.budget)||!test(q))return false;
       seen.add(q.budget);
       return true;
     });
   };
   const chooseSkill=(choices,title)=>{
     if(choices.length<=1)return choices[0];
     if(choices[0].owner!==i)return pick(choices,j.key+'/remote/'+j.step);
     const opts=choices.map(q=>q.metric+' · '+remaining(q)+' left');
     return choices[ask(i,j,'decision',title,opts,Math.floor(rnd(j.key+'/skill/'+j.step)*choices.length))];
   };
   if(action==='steal'||action==='inherit'||action==='copy'){
     const inherit=action==='inherit',copy=action==='copy';
     const sources=inherit?ids.filter(x=>victims.includes(x)&&!alive(x)):[other].filter(alive);
     const choices=sources.filter(x=>x!==i&&targetable(i,x)).flatMap(x=>pool(x,q=>
       q.power.kind==='action'&&q.budget.n===0&&remaining(q)>0&&(!copy||!hasCopy(q.power.steps))));
     if(!choices.length)return fail();
     // Resolve hidden inventory by seed. The holder learns only the acquired
     // power, never the source's other skills, identity, charges or role.
     const source=pick(choices,j.key+'/move/'+j.step);
     const seq=P[i].flags.acquired=(P[i].flags.acquired||0)+1;
     const moved={...source,owner:i,acquired:true,key:i+'/acquired/'+seq};
     if(copy){
       // Replace the array so the event in progress cannot invoke this copy.
       // Its single charge cannot be moved or restored by another resource step.
       const duplicate={...moved,copied:true,scanned:false,metric:source.power.label,
         limit:1,budget:{n:0,bonus:0,until:-1,shared:false}};
       powers=[...powers,duplicate];
       if(verbose)note(i,'Copied '+duplicate.metric+' · one use at the next eligible trigger.');
       return true;
     }
     // Existing event iterators see their original snapshot. A retired entry
     // cannot fire, and the new holder waits until the next matching event.
     retired.add(source);
     powers=powers.map(q=>q===source?moved:q);
     if(verbose){
       note(i,(inherit?'Inherited ':'Stole ')+moved.metric+' · '+remaining(moved)+' left.');
       if(!inherit)note(source.owner,source.metric+' was stolen.');
     }
     return true;
   }
   const transfer=action==='take'||action==='give';
   if(transfer&&(!alive(other)||other===i||!targetable(i,other)))return fail();
   const from=action==='take'?other:i,to=action==='give'?other:i;
   const spend=action!=='recover',credit=action!=='spend';
   const sources=spend?pool(from,q=>remaining(q)>=n):[];
   const destinations=credit?pool(to,q=>transfer||q.budget.n>=n):[];
   if((spend&&!sources.length)||(credit&&!destinations.length))return fail();
   const src=spend&&chooseSkill(sources,'Choose a power to debit');
   const dst=credit&&chooseSkill(destinations,'Choose a power to recharge');
   if((spend&&!src)||(credit&&!dst))return fail();
   if(transfer){src.budget.bonus-=n;dst.budget.bonus+=n}
   else if(spend)src.budget.n+=n;
   else dst.budget.n-=n;
   if(verbose){
     if(src)note(from,src.metric+' · −'+n+' charge · '+remaining(src)+' left.');
     if(dst)note(to,dst.metric+' · +'+n+' charge · '+remaining(dst)+' left.');
   }
   return true;
 }
 function resolve(j,s){
   const i=j.owner,p=P[i],v=j.vars, ids=targets(j,s);
   switch(s.op){
    case 'choose':return selectTargets(j,s);
    case 'heal':return woundMode&&treat(i,j,treatmentOptions(ids.filter(x=>targetable(i,x)),s.treatment,s.severity))||missing(j,s);
    case 'ward':p.flags.ward=true;return true;
    case 'resource':return resource(j,s,ids);
    case 'victory':{
      if(s.value==='personal')personal.set(i+'/'+j.role,{r:j.role,seat:i,side:p.side,won:true,claim:true});
      else claims.add(s.value==='opponent'?1-sides.indexOf(p.side):sides.indexOf(p.side));
      if(j.power.id==='seize-the-mandate'){mandateHolder=i;experiments?.inc('mandates')}
      if(verbose)note(i,'A '+s.value+' victory claim is sealed until the result.');
      return true;
    }
    case 'ratify':{
      if(stage!=='proposed')return false;
      const risk=m.team.reduce((sum,x)=>sum+threat(p,x),0)/m.team.length;
      const approve=ask(i,j,'decision','Ratify the proposed team · '+list(m.team)+'?', ['Approve','Reject'],risk>1?1:0);
      if(approve!==0)m.rejected=true;
      return true;
    }
    case 'recast':{
      if(stage!=='locked')return false;
      const eligible=ids.filter(x=>m.team.includes(x)&&!m.recast.has(x)&&targetable(i,x));
      if(!eligible.length)return missing(j,s);
      for(const x of eligible)m.recast.add(x);
      return true;
    }
    case 'condition': {
      const source=s.source==='public'?'table':s.source==='owner'?i:s.source==='target'?ids[0]:null;
      const x=v[s.value+(source==null?'':'@'+source)];
      if(s.source==='target'&&ids[0]==null||x==null){if(verbose)direct(j.power.label+' · No information at the requested source.');return false}
      fork(j,s,Array.isArray(x)?x.length>0:!!x);
      return true;
    }
    case 'decision':return decision(j,s);
    case 'ballot':
      if(!m)return false;
      if(s.value==='clean')m.rig=true;
      if(s.value==='bonus'){m.bonusBy.add(i);m.bonus++}
      if(s.value==='conceal')m.concealed.add(i);
      if(s.value==='force_pass'||s.value==='force_fail')m.forced.set(i,s.value==='force_fail');
      return true;
    case 'redirect':case 'prevent':case 'strike':{
      if(s.op==='prevent'&&s.value==='hit'){ignoreHit=true;return true}
      let chosen=ids.filter(x=>alive(x)&&targetable(i,x));
      if(!chosen.length&&s.missing==='retarget'){
        chosen=select(i,j,'target','Replace unavailable target',A.filter(n=>n!==i&&alive(n)&&targetable(i,n)),1,1,n=>think(i,n),j.key+'new');
      }
      if(!chosen.length&&s.missing==='heir'&&alive(p.flags.heir)&&targetable(i,p.flags.heir))chosen=[p.flags.heir];
      if(!chosen.length)return missing(j,s);
      if(s.op==='strike'){commitStrike(j,s,chosen);return true}
      for(const x of chosen){
        if(s.op==='redirect'){
          if(!m)continue;
          if(!m.escorts.has(x))m.escorts.set(x,new Set());
          m.escorts.get(x).add(i);
        }else{
          if(s.value==='all'||s.value==='direct')protections.shields.set(x,(protections.shields.get(x)||0)+1);
          if(s.value==='margin')protections.margin.add(x);
          if(s.value==='all'||s.value==='execution'){
            if(j.power.requires?.includes('spend_only_on_success'))protections.pardons.set(x,j);
            else protections.execution.add(x);
          }
          if(s.value==='all'||s.value==='death')protections.death.set(x,(protections.death.get(x)||0)+1);
        }
      }
      return true;
    }
    case 'forecast':{
      const x=ids[0];if(!alive(x))return false;
      const options=['Pass','Fail','Decline'];
      const action=ask(x,j,'decision','Predict the next mission',options,Math.floor(3*rnd('forecast/'+x)));
      if(verbose)show(names[x]+' · '+(action<0?'No reply':action===2?'Declines to predict.':'Predicts '+options[action]+'.'));
      if(action===0||action===1)forecasts.push({seat:x,pass:action===0});
      return true;
    }
    case 'trial':
      if(!m||trial||caseOpen||A.length<3||!ids.length)return false;
      caseOpen={holder:i,role:j.role,j,suspects:ids.slice()};
      return true;
    case 'delay':
      if(!caseOpen||!canContinue())return false;
      stay=true;return true;
    case 'nominate':
      if(!alive(ids[0]))return false;
      nomination=ids[0];if(verbose)show(names[nomination]+' receives the next nomination.');
      return true;
    default:return runSpecific(s,context(j,s))!==false;
   }
 }
 function expire(j,tag,msg='Step unavailable.'){
   if(verbose)direct(j.power.label+' · '+msg);
   branch(j,tag,'expired');
 }
 // Waits store their own activation variables. Their continuation resumes
 // at the scheduled step, without charging the ability again.
 function run(j,steps,start=0,resuming=false,tag=''){
   for(let k=start;k<steps.length;k++){
     if(++eventCount>3200)throw Error('Too many linked effects. Check repeated triggers.');
     j.step=k;
     const s=steps[k];
     // A commitment can schedule a current-mission check. Activity and ballots
     // become knowable only once everybody has locked their choices.
     const waitForReveal=stage==='commit'&&s.op==='observe'&&V2Catalog.fact(s.what,'r');
     const when=waitForReveal&&s.when==='now'?'reveal':s.when||'now';
     if(!resuming&&when!=='now'){
       let event='reveal',at=round;
       if(when==='next'){at=round+1}
       if(when==='commit_next'){at=round+1;event='commit'}
       if(when==='round')at=s.round;
       if(when==='after_tips')event='tips';
       if(event==='reveal'&&s.what==='investigated')event='late';
       if(at<round){expire(j,tag,'That round has passed.');return}
       if(at>round||event!==stage&&!(event==='reveal'&&['death','tips','court','after'].includes(stage))){
         waiting.push({j,steps,k,event,at,tag});
         if(verbose)direct(j.power.label+' · Waiting for '+(event==='tips'?'the tip window':when==='next'||when==='commit_next'?'the next mission':'round '+at)+'.');
         return;
       }
     }
     resuming=false;
     if(resolve(j,s)===false){
       expire(j,tag);
       return;
     }
   }
   branch(j,tag,'resolved');
 }
 function resume(event){
   const batch=[];
   for(let i=waiting.length-1;i>=0;i--){
     const task=waiting[i],s=task.steps[task.k];
     if(event!=='final'&&(task.at>round||event!=='skipped'&&task.event!==event))continue;
     waiting.splice(i,1);
     if(event==='final'&&s.endgame!=='resolve'){expire(task.j,task.tag,'The game ended before delivery.');continue}
     if(event==='skipped'){
       if(s.missed==='expire'||s.missed==='notify'){
         if(s.missed==='notify')note(task.j.owner,'No mission took place in round '+round+'.');
         expire(task.j,task.tag,'No mission took place.');continue;
       }
       task.at=round+1;waiting.push(task);continue;
     }
     if(!alive(task.j.owner)){
       const heir=P[task.j.owner].flags.heir;
       if(s.missing==='heir'&&alive(heir))task.j={...task.j,owner:heir};
       else {missing(task.j,s);expire(task.j,task.tag,'The owner was eliminated.');continue}
     }
     batch.push(task);
   }
   const priority=task=>{
     const s=task.steps[task.k];
     return s.op==='mask'||s.op==='prevent'?0:s.what==='investigated'?3:s.what==='tamper'?2.5:s.op==='notify'?2:1;
   };
   batch.reverse().sort((a,b)=>priority(a)-priority(b));
   for(const t of batch)run(t.j,t.steps,t.k,true,t.tag);
 }
 function canTrigger(j){
   const {power:a,owner:i}=j,p=P[i];
   if(retired.has(j)||!canSpend(j)||!alive(i)&&a.event!=='self_death')return false;
   const through=maxRounds>5&&a.through===5&&(!book[j.role].id.startsWith('custom-')||a.event==='final')?maxRounds:(a.through||maxRounds);
   if(a.event!=='deal'&&(round<(a.from||1)||round>through))return false;
   if(a.seat!=='any'&&m?.team.includes(i)!==(a.seat==='on'))return false;
   if(!meetsGate(a.unlock,p.side,hist))return false;
   if(a.event==='final'&&a.limit.sharedPool==='assassin_host_setting'&&cfg.rules?.assassinCurve?.length)return false;
   if(a.steps.some(s=>s.op==='heal')&&!a.steps.some(s=>s.op!=='heal'&&s.op!=='choose')&&
      (!woundMode||!a.steps.some(s=>s.op==='heal'&&treatmentOptions(A,s.treatment,s.severity).length)))return false;
   if(a.ballot==='must_fail'&&(p.side!=='evil'||!m?.team.includes(i)))return false;
   if(a.ballot==='must_pass'&&m?.forced.get(i)===true)return false;
   if(a.ballot==='must_fail'&&m?.forced.get(i)===false)return false;
   for(const req of a.requires||[]){
     if(req==='own_leader_random'&&cfg.leaders[p.side]!=='random')return false;
     if(req==='holder_is_not_leader'&&p.leader)return false;
     if(req==='prior_mission'&&!hist.length)return false;
     if(req==='submit_fail'&&(!m?.team.includes(i)||p.side!=='evil'||m.forced.get(i)===false))return false;
     if(req==='mission_shot_enabled'&&cfg.assassin==='final'&&!cfg.rules?.assassinCurve?.length)return false;
     if(req==='evil_trails'&&score[1]>=score[0])return false;
     if(req==='another_round_remaining'&&!canContinue())return false;
     if(req==='before_final_shots'&&phase==='Final')return false;
     if(req==='trial_slot_available'&&(caseOpen||trial||A.length<3))return false;
     if(req==='credible_evidence'&&!m?.publicClue&&!m?.tips.size&&!m?.witnesses.has(i))return false;
     if((req==='warrant_active'||req==='target_alive')&&(p.flags.warrant==null||round<=p.flags.warrantAt))return false;
     if(req==='target_alive'&&!alive(p.flags.warrant)&&!['retarget','heir','skip'].includes(a.steps[0]?.missing))return false;
   }
   if(a.event==='next_mission_commit'&&(p.flags.warrant==null||round<=p.flags.warrantAt))return false;
   if(a.steps[0]?.op==='choose'){
     const step=a.steps[0];
     if(legalPool(step,j).length<(step.min||step.count||1)&&!['skip','retarget'].includes(step.missing)&&!(step.missing==='heir'&&alive(p.flags.heir)&&targetable(i,p.flags.heir)))return false;
   }
   return true;
 }
 function publicOffice(j){
   const i=j.owner,r=j.role;
   if(j.acquired||book[r]?.definition.identity.slot!=='character_or_office'||P[i].flags['office'+r])return;
   P[i].flags['office'+r]=true;
   if(verbose)show(names[i]+' reveals the office of '+book[r].name+'.');
   if(cfg.leaders[P[i].side]===r){
     for(const p of P){p.certain[i]=true;p.suspicion[i]=P[i].side==='evil'?6:-6;p.leaderGuess[i]=10}
     if(verbose)show('The public title identifies '+names[i]+' as the '+cap(P[i].side)+' leader.');
   }
 }
 function spend(j){
   uses[j.role]++;
   j.budget.n++;j.previousUntil=j.budget.until;
   j.budget.until=round+(j.power.limit.skipRounds||0);
   publicOffice(j);
 }
 // Use only this seat's own beliefs and the public mission history. In
 // particular, a known opponent is not necessarily the opposing leader.
 function planShot(i,a){
   const curve=gameRules.assassinCurve, played=hist.length;
   const chance=curve[Math.min(played,curve.length-1)];
   const next=curve[Math.min(played+1,curve.length-1)];
   const p=P[i], targets=A.filter(x=>x!==i&&!(p.certain[x]&&p.suspicion[x]>2));
   const reads=targets.map(x=>think(i,x)).sort((a,b)=>b-a);
   const margin=reads.length<2?1:Math.min(1,(reads[0]-reads[1])/1.5);
   const last=atStake()||!canContinue()||round>=(a.through===5?maxRounds:a.through);
   const use=!!targets.length&&gTakeShot(styleOf(i),chance,next,played,margin,last,observers[i].caution());
   if(verbose)note(i,'Shot estimate · '+chance+'% now'+(last?' · This may be the last opportunity.':' · '+next+'% next mission · '+(margin>.5?'One suspect stands out.':'The target is uncertain.')));
   return use;
 }
 function invoke(base){
   if(!canTrigger(base))return;
   const {power:a,owner:i}=base;
   const j={...base,vars:Object.assign(Object.create(null),{$started:round})};
   branch(j,'','offered');
   // A follow-up decision already asks Strike or Pardon. It needs no
   // redundant activation question and must not spend the original charge.
   if(a.kind==='action'&&a.event!=='next_mission_commit'&&a.steps[0]?.op!=='decision'){
     let use=true;
     if(a.event==='mission_commit'){
       if(a.steps.some(s=>s.op==='strike'))use=rnd(j.key+'strike')<(a.limit.sharedPool==='assassin_host_setting'&&cfg.assassin==='split'?.86:.22+round*.09);
       if(a.steps.some(s=>s.op==='prevent'||s.op==='redirect'))use=round>=4||rnd(j.key+'guard')<.56;
       if(a.steps.some(s=>s.op==='ballot'&&s.value==='clean'))use=rnd(j.key+'clear')<.36;
       if(adaptive&&styleOf(i)==='default'){
         const urgency=observers[i].caution();
         if(a.steps.some(s=>s.op==='prevent'||s.op==='redirect')&&urgency>.87)use=true;
         if(a.steps.some(s=>s.op==='strike')&&a.limit.sharedPool&&cfg.assassin!=='split'&&round<4){
           const certainty=Math.max(0,...A.filter(x=>x!==i).map(x=>think(i,x)));
           if(certainty<.9&&urgency<.7)use=false;
         }
       }
     }else if(a.event==='trial_open')use=canContinue()&&rnd(j.key+'stay')<.57;
     else if(a.event==='trial_vote')use=rnd(j.key+'pardon')<.56;
     else if(a.event==='before_captain_vote')use=round>=3||rnd(j.key+'herald')<.55;
     else if(a.event==='after_signals')use=round>=3||rnd(j.key+'trial')<(round===1?.42:.72);
     const missionShot=tactics&&a.event==='mission_commit'&&a.limit.sharedPool==='assassin_host_setting'&&gameRules.assassinCurve?.length&&a.steps.some(s=>s.op==='strike');
     // A second Fail buys nothing on an ordinary one-Fail crew. Reserve
     // the extra ballot for a mission that actually needs a pair.
     const extra=a.event==='mission_commit'&&a.steps.length===1&&a.steps[0].op==='ballot'&&a.steps[0].value==='bonus'&&
       P[i].side==='evil'&&m.team.includes(i)&&book[P[i].r]?.definition?.ballot!=='pass_only';
     const planned=tactical(i)&&!!(missionShot||extra);
     if(planned)use=missionShot?planShot(i,a):failsNeeded()===2;
     const accepted=ask(i,j,stage==='final'?'final':'activate',a.label,['Use','Skip'],use?0:1,null,planned,
       !planned?'':missionShot?'The Assassin weighs the current hit chance against later odds, target confidence and remaining opportunities.':
       'Save the extra Fail for a mission requiring two Fails.')===0;
     if(missionShot){measures.tacticalShotOffers++;measures.tacticalShotUses+=Number(accepted)}
     if(!accepted){
       branch(j,'','expired');return;
     }
   }
   if(!a.requires?.includes('spend_only_on_success'))spend(j);
   if(verbose&&a.kind==='action')note(i,a.label+' · Activated');
   if(m&&a.kind==='action'&&(a.illegal||stage==='commit')){
     m.active.add(i);
     if(!m.categories.has(i))m.categories.set(i,new Set());
     m.categories.get(i).add(a.category);
     if(a.ballot==='must_pass'||a.ballot==='must_fail'||a.requires?.includes('submit_fail'))m.forced.set(i,a.ballot==='must_fail'||a.requires?.includes('submit_fail'));
   }
   branch(j,'','chosen');
   if(a.curve&&!(a.limit.sharedPool==='assassin_host_setting'&&missionActive&&hasStrike(a.steps))&&!abilityRoll(j)){
     branch(j,'','expired');return;
   }
   run(j,a.steps);
   if(a.event==='next_mission_commit')delete P[i].flags.warrant;
   if(a.steps.some(s=>s.op==='mark'&&s.value==='warrant'))P[i].flags.warrantAt=round;
 }
 function fire(event,filter){
   for(const j of powers)if(j.power.event===event&&(!filter||filter.includes(j.owner))){
     if(event==='first_direct_scan'){
       if(j.scanned)continue;
       j.scanned=true;
     }
     invoke(j);
   }
 }
 function freshGuards(){return {shields:new Map(),escorts:new Map(),execution:new Set(),margin:new Set(),death:new Map(),pardons:new Map()}}
 let protections=freshGuards();
 // Elimination first freezes every casualty, then runs reactions against the
 // surviving table. Death-triggered strikes start another finite wave.
 function eliminate(killed,why){
   victims=[...new Set(killed.filter(alive))];if(!victims.length)return;
   const before=stage;stage='death';cause=why;
   for(const x of victims)P[x].alive=false;
   A=A.filter(alive);deathCount++;
   if(verbose)show(why+' · '+list(victims)+' eliminated.');
   if(m){m.death=true;m.publicClue=true}
   if(why==='Mission strikes'&&leaders.every(i=>victims.includes(i)))jointDeath=m.pass?0:1;
   for(const q of P)q.flags.ownsAction=powers.some(j=>j.owner===q.i&&j.power.kind==='action'&&canSpend(j));
   fire('self_death',victims);
   if(deathCount===1){fire('first_other_death',A);fire('first_elimination',A)}
   fire('after_elimination',A);
   stage=before;
 }
 function blockedBy(shields,target,required){
   if((shields.get(target)||0)<required)return false;
   if(verbose)direct('Protection blocked the strike against '+names[target]+'.');
   return true;
 }
 function strikes(){
   let waves=0;
   while(pending.length&&waves++<=N){
     const queue=pending;pending=[];
     const killed=[],intercepts=new Map();
     for(const x of queue){
       let target=x.to;
       if(target===marshal)experiments?.inc('marshalAttacks');
       if(x.cause==='deadline'){if(alive(target))killed.push(target);continue}
       const directHit=x.cause==='direct';
       if(x.assassin)trackDamage('assassinBlocked');
       if(x.night&&cfg.rules?.salem&&P[target].flags.paidNight===round){trackDamage('nightSaves');continue}
       if(!alive(target)||blockedBy(directHit?protections.shields:protections.death,target,x.shields))continue;
       const guards=directHit&&protections.escorts.get(target);
       if(guards){
         // One seeded draw per target and wave, in living-seat order. No chained transfers.
         if(!intercepts.has(target))intercepts.set(target,pick(A.filter(i=>guards.has(i)),'escort/'+waves+'/'+target));
         const escort=intercepts.get(target);
         if(escort!=null){
           if(verbose)direct(names[escort]+' takes the hit meant for '+names[target]+'.');
           target=escort;
           if(blockedBy(protections.shields,target,x.shields))continue;
         }
       }
       if(x.night&&cfg.rules?.salem&&P[target].flags.paidNight===round){trackDamage('nightSaves');continue}
       if(directHit&&cfg.rules?.renegadeEscape&&!P[target].flags.escaped&&[...roleSlots(P[target]),P[target].objective].some(k=>k!=null&&k!==opt.muted&&book[k]?.id==='renegade')){
         P[target].flags.escaped=true;
         trackDamage('escapes');
         note(target,'Renegade · Your one escape prevented a direct hit.');
         continue;
       }
       ignoreHit=false;
       if(directHit&&phase!=='Final'){
         attacker=x.by;
         fire('unblocked_mission_strike',[target]);
         attacker=null;
       }
       if(ignoreHit)continue;
       if(x.assassin)measures.assassinBlocked--;
       if(x.night)trackDamage('nightHits');
       if(woundMode&&!woundPlayer(target,x))continue;
       if(healthMode==='secrets'&&!(x.night&&cfg.rules?.salem)&&protectWithSecret(target))continue;
       if(!killed.includes(target)){
         if(woundMode)trackDamage('woundDeaths');
         trackDamage(directHit?'strikeDeaths':'retaliationDeaths');
         killed.push(target);
       }
     }
     eliminate(killed,queue.every(x=>x.cause==='death')?'Death effects':phase==='Final'?'Final shots':'Mission strikes');
   }
 }
 function collectEvidence(){
   stage='tips';
   const chairs=powers.filter(j=>j.power.steps.some(s=>s.op==='trial')&&alive(j.owner)&&canSpend(j));
   const casePossible=A.length>=3&&chairs.length&&!trial;
   for(const e of evidence){
      if(round>e.until||round<e.after||!e.left||!alive(e.holder))continue;
      let i=e.holder;
      if(e.transfer!=='none'){
        const action=ask(i,null,'transfer','Evidence from round '+e.source,['Keep','Transfer'],0);
        if(action===1){
          const pool=A.filter(x=>x!==i&&(e.transfer!=='allies'||P[i].certain[x]&&P[x].side===P[i].side));
          const [who]=select(i,null,'target','Transfer evidence',pool,1,1,x=>-threat(P[i],x),'transfer'+e.id);
          if(who!=null){
            e.holder=i=who;note(i,'Evidence received from round '+e.source+' · '+e.label);
          }
        }
      }
      if(!casePossible)continue;
      if(chairs.some(j=>j.owner===i)&&e.purpose!=='nominate'){m.witnesses.set(i,e);continue}
      if(m.tips.has(i)||e.purpose==='nominate'&&!m.publicClue)continue;
      const tip=ask(i,null,'tip',e.purpose==='nominate'?'Nominate a suspect?':'Submit evidence from round '+e.source+'?', ['Submit','Hold'],rnd('tip'+e.id)<.78?0:1);
      if(tip!==0)continue;
      e.left--;
      if(e.purpose!=='nominate'){
        m.tips.add(i);
        for(const j of chairs)note(j.owner,'A witness confirmed illegal activity in round '+e.source+'. No culprit identified.');
        if(e.bet)m.bookTip=true;
      }
      if(e.purpose!=='tip')m.nominators.add(i);
   }
   resume('tips');
 }
 function court(){
   if(A.length<3)return;
   stage='court';stay=false;caseOpen=null;
   let mode, j;
   if(trial){
     ({mode,j}=trial);suspects=trial.suspects.filter(alive);trial=null;
     if(!suspects.length){if(verbose)show('The case closes. No suspects survived.');return}
     caseOpen={holder:j.owner,j,suspects};
     if(verbose)show('Trial resumes · '+list(suspects)+'.');
   }else{
     const chairs=powers.filter(q=>q.power.event==='after_signals').sort((a,b)=>Number(a.power.requires?.includes('judge_has_priority'))-Number(b.power.requires?.includes('judge_has_priority')));
     for(const q of chairs)invoke(q);
     if(!caseOpen)return;
     j=caseOpen.j;
     const holder=j.owner;
     const directEvidence=m.witnesses.get(holder);
     if(directEvidence)directEvidence.left--;
     const named=new Set(caseOpen.suspects.filter(alive));
     for(const i of m.nominators){
       if(ask(i,null,'nominate','Add an anonymous suspect?', ['Nominate','Skip'],rnd('nominate'+i)<.72?0:1)!==0)continue;
       const [target]=select(i,null,'target','Nominate a suspect',A.filter(x=>x!==i),1,1,x=>think(i,x),'nominee');
       if(target!==undefined)named.add(target);
     }
     suspects=[...named];if(!suspects.length){caseOpen=null;return}
     mode=cfg.trialMode==='single'||cfg.trialMode==='separate'?cfg.trialMode:
       ask(holder,j,'trial','Choose voting format',['Separate votes','Single ballot'],suspects.length===1||rnd('mode')<.74?0:1)===1?'single':'separate';
     measures.trials++;measures[mode]++;measures.multi+=+(suspects.length>1);
     if(m.tips.size)measures.tipped++;
     if(!m.publicClue){
       if(m.tips.size||directEvidence)measures.hiddenCases++;
       if(m.tips.size&&!directEvidence){measures.tipOnly++;if(m.bookTip)measures.bookCases++}
     }
     if(verbose)show('Trial · '+list(suspects)+' · '+(mode==='single'?'Single ballot':'Separate votes')+'. The accused may defend themselves.');
     fire('trial_open');
     if(stay){trial={j,mode,suspects:suspects.slice()};caseOpen=null;if(verbose)show('Trial postponed for one mission.');return}
   }
   fire('trial_vote');
   const ballots=A.map(i=>{
     const ai=suspects.filter(x=>x!==i&&rnd('vote'+i+'/'+x)<.47+.115*threat(P[i],x));
     const votes=mode==='single'&&ai.length>1?[rank(ai,x=>threat(P[i],x),'vote'+i)]:ai;
     if(!interactive&&!verbose)return votes;
     const sorted=suspects.slice().sort((a,b)=>names[a].localeCompare(names[b]));
     return choose(i,null,'vote','Vote to sentence',sorted.map(x=>({id:String(x),label:names[x]})),keys(votes),0,mode==='single'?1:suspects.length,sorted.map(x=>think(i,x))).map(Number);
   });
   const {threshold,counts,sentenced}=trialVerdict(mode,suspects,ballots);
   if(verbose)show('Verdict · '+suspects.map((x,k)=>names[x]+' '+counts[k]+'/'+A.length).sort((a,b)=>a.localeCompare(b)).join(', ')+' · '+threshold+' required.');
   const killed=sentenced.filter(x=>{
     // An extra-vote defense applies once even if several players supplied it.
     if(protections.margin.has(x)&&counts[suspects.indexOf(x)]===threshold){
       if(verbose)show(names[x]+' survives by one vote.');
       return false;
     }
     if(protections.pardons.has(x)){
       const save=protections.pardons.get(x);spend(save);
       if(verbose)show(names[x]+' was pardoned.');return false;
     }
     return !protections.execution.has(x);
   });
   measures.executions+=killed.length;
   caseOpen=null;eliminate(killed,'Execution');strikes();
 }
 function credit(result,msg){
   lastPoint=result;score[result]++;
   if(verbose)show(msg+' · '+cap(sides[result])+' scores. Good '+score[0]+' – Evil '+score[1]+'.');
 }
 function nextCaptain(){
   if(nomination!==null){const x=nomination;nomination=null;if(eligibleCaptain(x))return x}
   let i;do{i=order[chair++%N]}while(!eligibleCaptain(i));
   return i;
 }
 function propose(){
   stage='captain';
   for(let step=0;step<3;step++){
     fire('before_captain_vote');
     const c=nextCaptain(),yes=[];
     const d=experiments?.joint?experiments.deputy(c,A,step):null;
     if(experiments?.joint&&d==null){
       show('No deputy nominated. The pair is rejected.');
       experiments.election(c,null,step,false);
       continue;
     }
     if(verbose)show('Proposed captain · '+names[c]+(d==null?'':' · Deputy '+names[d])+'.');
     const members=A.slice();
     let no=0;
     for(const i of members){
       let chance=c===i?1:.605+.065*step-.09*threat(P[i],c)+(P[i].protectedLeader===c?.18:0);
       if(adaptive&&i!==c){
         chance=Math.max(.025,Math.min(.975,chance+observers[i].captain(c)));
         if(verbose)note(i,'Captain read · '+names[c]+' looks '+(chance>=.5?'acceptable':'risky')+' ('+Math.round(chance*100)+'% approval inclination).');
       }
       if(d!=null)chance=i===c||i===d?1:Math.max(.025,Math.min(.975,chance-.07*threat(P[i],d)));
       const approve=rnd('approval'+step+'-'+i)<chance;
       const vote=ask(i,null,'captain','Approve '+names[c]+' as captain'+(d==null?'':' and '+names[d]+' as deputy')+'?', ['Approve','Reject','Abstain'],approve?0:1,[chance,1-chance,0]);
       if(vote===0)yes.push(i);
       else if(vote===1)no++;
     }
     // Only explicit Yes and No votes count. A 0–0 vote is a tie.
     const approved=yes.length>no;
     if(verbose){
       const abstained=members.length-yes.length-no;
       const tally=abstained?yes.length+' Yes, '+no+' No, '+abstained+' abstained.':yes.length+' of '+members.length+' approved.';
       show(names[c]+' · '+tally+' '+(approved?'Approved.':'Rejected.'));
     }
     measures[P[c].side+'Proposed']++;
     experiments?.election(c,d,step,approved);
     if(approved){
       elected.add(c);
       fire('captain_elected',[c]);
       if(d!=null)fire('deputy_elected',[d]);
       if(checkVictory('immediate'))return null;
       stage='team';
       const healthy=fitSeats(),size=gCrewSize(healthy.length,round);
       const others=healthy.filter(i=>i!==c);
       const team=select(c,null,'team','Join the mission with '+(size-1)+' other player'+(size===2?'':'s'),others,size-1,size-1,
         i=>(P[c].protectedLeader===i?.66:0)-threat(P[c],i)-(adaptive&&P[c].side==='good'&&observers[c].paired(c,i)?1.4:0),'team'+c);
       if(team.length===size-1){
         stage='proposed';
         m.team=[c,...team];m.rejected=false;
         fire('team_proposed',A);
         if(!m.rejected&&gameRules.usurper==='crew')m.rejected=!experiments.ratify(m,A,step);
         if(!m.rejected){
           if(gameRules.usurper==='crew'){
             fire('crew_ratified',[c]);
             if(checkVictory('immediate'))return null;
           }
           if(gameRules.orders)experiments.order(m,A,c,d);
           measures[P[c].side+'Led']++;return m.team;
         }
         experiments?.inc('proposalLosses');
         if(verbose)show('The proposed team was rejected · '+list(m.team)+'.');
         m.team=[];
       }else{
         experiments?.inc('proposalLosses');
         if(verbose)show('The captain missed the selection. The proposal is rejected.');
       }
       stage='captain';
     }else if(no-yes.length===1){
       m.evilApproves=yes.some(i=>P[i].side==='evil');
       fire('first_captain_loss_by_one');
     }
   }
   measures.rejections++;
   credit(1,'Three rejections');
   stage='skipped';resume(stage);
   return null;
 }
 function tableTalk(){
   // Lock statements before delivering any of them. Public order is independent
   // of fixed roster slots. No bluff tag, target alignment or source clue travels.
   const statements=[];
   const order=A.map(i=>[i,rnd('speaker/'+i)]).sort((a,b)=>a[1]-b[1]);
   for(const [i] of order){
     let says=observers[i].propose(A,cfg.bluff!==false);
     if(interactive||verbose){
       const options=[{id:'0',label:'Stay quiet'}];
       for(const x of A.filter(x=>x!==i).sort((a,b)=>names[a].localeCompare(names[b]))){
         options.push({id:String(x+1),label:'Question '+names[x]},{id:String(-x-1),label:'Vouch for '+names[x]});
       }
       says=Number(choose(i,null,'claim','What will you tell the table?',options,[String(says)])[0]||0);
     }
     if(!says)continue;
     const target=Math.abs(says)-1,direction=Math.sign(says);
     const delivery=observers[i].speak(target,direction);
     statements.push({speaker:i,target,direction,delivery});
   }
   if(verbose)for(const {speaker,target,direction} of statements)show(names[speaker]+(direction>0?' questions ':' vouches for ')+names[target]+'.');
   for(const i of A)observers[i].listen(statements,A);
 }
 function discussion(){
   const claims=[];
   for(const i of A){
     if(rnd('speak'+i)>.44)continue;
     const j=rank(A.filter(n=>n!==i),n=>think(i,n),'suspect'+i);
     if(j!=null&&think(i,j)>.25)claims.push([i,j]);
   }
   for(const [i,j] of claims){
     if(verbose)show(names[i]+' voices suspicion of '+names[j]+'.');
     for(const k of A){
       if(k===i||k===j)continue;
       const trust=threat(P[k],i);
       if(trust>1.1)continue;
       if(P[k].side==='good')adjust(k,j,trust<-.7?.61:.26);
       else if(trust<-.7)P[k].leaderGuess[j]+=.31;
     }
   }
 }
 function playMission(team){
   const limit=failsNeeded();
   if(cfg.rules){
     measures.crewSeats+=team.length;
     measures.renegadeServed+=team.filter(i=>goals(P[i]).some(r=>book[r].id==='renegade')).length;
   }
   missionActive=true;
   m.team=team;
   if(verbose)show('Mission team · '+list(team)+' · '+limit+(limit===1?' Fail needed.':' Fails needed.'));
   stage='commit';
   resume('commit');
   if(woundMode){
     for(const i of A)if(!isHealthy(i))trackDamage('woundedMisses');
     fieldMedicine();
   }
   fire('next_mission_commit');fire('mission_commit');
   function ballot(i,again=false){
     const p=P[i],evil=p.side==='evil'&&book[p.r]?.definition?.ballot!=='pass_only';
     let fail=false;
     if(m.forced.has(i)){
       fail=m.forced.get(i)&&p.side==='evil';
       if(verbose)note(i,'Your power commits '+(fail?'Fail':'Pass')+'.');
     }else{
       const another=team.some(k=>k!==i&&p.certain[k]&&p.suspicion[k]>2);
       let rate=limit===2?.94:.49+round*.078-(another?.12:0);
       if(cfg.policy==='quiet')rate-=.27;
       if(cfg.policy==='bold')rate+=.25;
       if(score[0]===2||score[1]===2)rate=.95;
       const personal=p.served!==3&&goals(p).some(r=>book[r].definition.goal.allOf.includes('served_on_failure'));
       if(personal)rate=p.served&2?.19:.92;
       // A known accomplice or public pressure can make it worth blending in.
       // Named presets and explicit ballot rules keep their own probabilities.
       const draw=rnd((again?'recast':'ballot')+i),before=rate;
       const planned=evil&&tactical(i);
       const cautious=adaptive&&evil&&!planned&&styleOf(i)==='default'&&limit===1&&Math.max(...score)<2;
       if(cautious)rate=Math.max(.08,rate-.12*Math.max(0,observers[i].caution())-(another?.13:0));
       let cover=false;
       const urgent=planned&&score[0]>=targetScore-1;
       if(planned){
         // Independent, simultaneous ballots. Known partners use public
         // name order. An uninformed player cannot see who else is Evil.
         const earlier=team.filter(x=>x!==i&&p.certain[x]&&p.suspicion[x]>2&&names[x]<names[i]).length;
         cover=earlier>=limit&&!atStake()&&rnd('coordination')*100<behavior.coordination;
         rate=gSabotageRate(styleOf(i),cfg.policy,score,targetScore,round===maxRounds,limit,cover,observers[i].caution(),personal?rate:null);
         if(verbose)note(i,'Ballot plan · '+(urgent?'Good can clinch on this mission.':cover?'Enough known allies have priority.':limit>1?'Two Fails are needed.':'Weigh the score against exposure.')+' · '+Math.round(100*rate)+'% inclination to Fail.');
       }
       const title=again?'Recast mission ballot':'Mission ballot';
       fail=ask(i,null,'ballot',title,evil?['Pass','Fail']:['Pass'],evil&&draw<rate?1:0,null,planned,
         opt.choose&&planned?(urgent?'Good can clinch a mission victory.':cover?'Enough known allies have priority.':
           limit>1?'Two Fails are required.':'This seat weighs the score against exposure.')+' Fail inclination '+Math.round(rate*100)+'%.':'')===1&&evil;
       if(tactics&&evil){
         measures.tacticalBallots++;measures.tacticalFails+=Number(fail);
         if(cover&&!fail)measures.tacticalCover++;
         if(urgent){measures.tacticalUrgent++;measures.tacticalBlocks+=Number(fail)}
       }
       if(cautious&&!fail&&draw<before&&draw>=rate){
         measures.socialHolds++;
         if(verbose)note(i,'Cover · Passing here can keep attention away from you.');
       }
     }
     return fail;
   }
   m.original=team.filter(i=>ballot(i));
   // Lock the original choices before collecting any revote orders. Multiple
   // orders for the same seat still replace just one ballot, never add a vote.
   stage='locked';m.recast=new Set();
   fire('ballots_locked',A);
   if(m.recast.size){
     stage='recast';
     m.original=team.filter(i=>m.recast.has(i)?ballot(i,true):m.original.includes(i));
   }
   experiments?.afterLock(m,A,pending);
   m.recorded=m.original.filter(i=>!m.concealed.has(i));
   m.fails=m.rig?0:m.original.length+m.bonus;m.pass=m.fails<limit;
   // A clean ballot tally must not erase independent public evidence from commitment.
   if(m.fails>0)m.publicClue=true;
   measures.failed+=+(!m.pass);measures.evilPresent+=+team.some(i=>P[i].side==='evil');
   for(const i of team)P[i].served|=m.pass?1:2;
   credit(m.pass?0:1,(m.pass?'Pass':'Fail')+' · '+m.fails+' public Fail'+(m.fails===1?'':'s'));
   const delta=m.fails===0?-.46:1.05*m.fails/Math.sqrt(team.length);
   for(const i of A){
     if(adaptive)observers[i].result(team,m.fails);
     else{
       adjust(i,team[0],.28*delta);
       for(const k of team)adjust(i,k,delta);
     }
     for(const f of forecasts)adjust(i,f.seat,f.pass===m.pass?-.37:.54);
   }
   for(const f of forecasts)if(verbose)show(names[f.seat]+'’s prediction was '+(f.pass===m.pass?'correct.':'wrong.'));
   forecasts=[];
   hist.push(m);
   stage='reveal';
   resume('reveal');
   fire('mission_reveal');
   if(hist.length===2)fire('second_mission_reveal');
   if(!m.pass)fire('failed_mission_reveal');
   resume('late');
   experiments?.reveal(m,A);
   if(typeof advanceWounds==='function')advanceWounds();
   strikes();
   missionActive=false;
   if(checkVictory('immediate'))return;
   if(A.length>=3)adaptive?tableTalk():discussion();
   collectEvidence();
   if(checkVictory('immediate'))return;
   court();strikes();
   if(checkVictory('immediate'))return;
   if(gameRules.dayVote){
     stage='day';suspects=A.slice();
     if(A.length>=3)fire('trial_vote');
     const verdict=experiments.daytime(A);
     if(verdict){
       const {seat:x,count,threshold}=verdict;
       if(protections.margin.has(x)&&count===threshold)show(names[x]+' survives by one vote.');
       else if(protections.pardons.has(x)&&canSpend(protections.pardons.get(x))){
         spend(protections.pardons.get(x));show(names[x]+' was pardoned.');
       }else if(!protections.execution.has(x)){
         measures.executions++;
         eliminate([x],'Execution');strikes();
       }
     }
     if(checkVictory('immediate'))return;
   }
   if(marshal>=0&&nomination===null)nomination=experiments.nomination(A);
 }
 const experiments=cfg.rules?gExperiments({cfg,book,P,all,marshal,measures,hist,powers,names,ask,select,run,rnd,think,threat,adjust,
   note,show,alive,canContinue,verbose,muted:opt.muted,canJoin:eligibleCaptain,targetable}):null;
 experiments?.setup();
 for(const j of powers)if(j.power.event==='deal'&&j.power.kind==='passive_modifier')invoke(j);
 for(const j of powers)if(j.power.event==='deal'&&j.power.kind!=='passive_modifier')invoke(j);
 if(opt.dealOnly)return {players:getPlayers()};
 for(round=1;round<=maxRounds&&A.length>=3&&Math.max(...score)<targetScore&&!decided;round++){
   if(healthActive&&fitSeats().length<2){
     measures.earlyWoundFinale=1;
     if(verbose)show('Fewer than two healthy players remain. Begin the finale.');
     break;
   }
   phase='Round '+round;
   protections=freshGuards();
   m={...protections,team:[],round,active:new Set(),categories:new Map(),targets:[],bonusBy:new Set(),bonus:0,concealed:new Set(),forced:new Map(),
      original:[],recorded:[],reports:new Set(),activeReports:new Set(),witnesses:new Map(),tips:new Set(),nominators:new Set(),death:false,bell:false,publicClue:false};
   const team=propose();
   if(team&&!decided)playMission(team);
   if(!decided)checkVictory('round');
 }
 round=Math.max(1,round-1);stage='final';phase='Final';
 protections=freshGuards();
 // A skipped round has no targets, votes or activity to observe. If the
 // designer requests final resolution use the latest actual mission instead.
 m=hist.at(-1)||null;
 if(!decided){
   resume('final');m=null;fire('final');
   if(!pending.length&&verbose)show('No final shots.');
   strikes();
 }
 for(const t of waiting)expire(t.j,t.tag,'The game ended before delivery.');
 // Always adjudicate on a completed event, after its reactions. The earliest
 // applicable checkpoint wins. Priority only breaks conflicts at that checkpoint.
 function getObjectives(){
   const result=[],dead=leaders.map(i=>!alive(i));
   for(const p of P){
     const list=goals(p);
     if(!list.length)continue;
     const owner=sides.indexOf(p.side);
     const conditions={survive:p.alive,other_survivor_exists:A.some(i=>i!==p.i),
       all_other_survivors_charmed:A.every(i=>i===p.i||p.charm.has(i)),
       sole_survivor:p.alive&&A.length===1,elected_captain:elected.has(p.i),
       own_leader_alive:!dead[owner],enemy_leader_dead:dead[1-owner],
       served_on_pass:!!(p.served&1),served_on_failure:!!(p.served&2),leader_died:dead.some(Boolean)};
     for(const r of list)result.push({r,seat:p.i,side:p.side,won:book[r].definition.goal.allOf.every(k=>
       conditions[k]===true||(k==='leader_died'&&gameRules.renegadeEasy&&book[r].id==='renegade'))});
   }
   return result.concat([...personal.values()]);
 }
 function qualification(id,atFinal,objectives){
   switch(id){
     case 'leader':{
       const good=alive(leaders[0]),evil=alive(leaders[1]);
       if(good!==evil)return {side:+evil,cause:'byLeader'};
       if(jointDeath!==null)return {side:jointDeath,cause:'byDouble'};
       break;
     }
     case 'points':
       if(atFinal||Math.max(...score)>=targetScore)
         return {side:score[0]===score[1]?lastPoint:Number(score[1]>score[0]),cause:'byScore'};
       break;
     case 'claim':
       if(claims.size===1&&(mandateHolder==null||winInfo('claim').lock!==false||alive(mandateHolder)))
         return {side:[...claims][0],cause:'byClaim'};
       break;
     case 'parity':case 'pack':{
       if(!victoryRules[id]||!A.length)return;
       const evil=A.filter(i=>P[i].side==='evil').length;
       if(id==='parity'&&evil*2>=A.length)return {side:1,cause:'byParity'};
       if(id==='pack'&&!evil)return {side:0,cause:'byPack'};
       break;
     }
     case 'objective':{
       const winners=(objectives||getObjectives()).filter(o=>o.won&&objectiveMode(o.r)==='exclusive');
       if(winners.length)return {side:2,cause:'byObjective',winners};
     }
   }
 }
 function candidate(id,atFinal,objectives){
   const setting=winInfo(id);
   if(setting.time==='off')return;
   if(sealed.has(id))return sealed.get(id);
   const entry=qualification(id,atFinal,objectives);
   if(entry&&setting.lock&&id!=='claim')sealed.set(id,entry);
   return entry;
 }
 function checkVictory(when){
   if(decided||!hasEarly)return !!decided;
   for(const id of priority){
     const setting=winInfo(id);
     const due=setting.time==='immediate'||(when==='round'&&setting.time==='round');
     if(!due&&!setting.lock)continue;
     const match=candidate(id,false);
     if(due&&match){decided=match;break}
   }
   return !!decided;
 }
 const dead=leaders.map(i=>!alive(i));
 const byPoints=score[0]===score[1]?lastPoint:Number(score[1]>score[0]);
 const objectives=getObjectives();
 const ranked=priority.map(id=>candidate(id,true,objectives)).filter(Boolean);
 const fallback={side:byPoints,cause:'byScore'};
 const actual=decided||ranked[0]||fallback;
 const result=actual.side,why=actual.cause;
 const winner=result===2?'individual':sides[result];
 const teamWinner=sides[(result===2?(ranked.find(r=>r.side!==2)||fallback):actual).side];
 for(const o of objectives){
   const mode=objectiveMode(o.r);
   if(mode==='shared')continue;
   o.completed=o.won;
   o.won=mode==='exclusive'?!!actual.winners?.some(w=>w.seat===o.seat&&w.r===o.r):
     mode==='team'&&o.completed&&winner===o.side;
   if(o.won)o.completed=true;
   o.mode=mode;
 }
 const reason=why==='byLeader'?names[leaders[result]]+' is the only surviving leader.':
   why==='byDouble'?'The leaders fell at the same mission reveal. Its result decides.':
   why==='byClaim'?'A sealed victory claim decides the result.':
   why==='byPack'?'The last Evil player was eliminated.':
   why==='byParity'?'Evil reached parity among living players.':
   why==='byObjective'?actual.winners.map(o=>names[o.seat]+' · '+book[o.r].name).join(', ')+' achieved exclusive victory.':
   (dead.every(Boolean)?'Both leader deaths cancel. ':dead.some(Boolean)?'':'Both leaders survived. ')+(claims.size===2?'Opposing claims cancel. ':'')+(score[0]===score[1]?'The latest point breaks the tie.':'The mission score decides.');
 phase='Result';
 if(verbose){
   show((result===2?'Individual':cap(winner))+' wins. '+reason);
   show('Leaders · Good '+names[leaders[0]]+', Evil '+names[leaders[1]]+'.');
   for(const o of objectives)show(book[o.r].name+(o.won?' earned a personal victory.':o.completed?' completed the objective without a personal win.':' missed the personal goal.'));
 }
 return {winner,score,cause:why,reason,measures,objectives,uses,missions:hist.length,overrides:result!==byPoints,players:getPlayers(),
   ...(cfg.rules?{teamWinner,byPoints:sides[byPoints],early:!!decided,claims:[...claims]}:{})};
}
function gCrewSize(count,round){
 if(count<2)return 0;
 return (count<5?[2,2,2,2,2]:count===5?[2,3,2,3,3]:count===6?[2,3,4,3,4]:count===7?[2,3,3,4,4]:[3,4,4,5,5])[Math.min(round,5)-1];
}

// One observer per seat. This layer has no deal, power inventory, actual ballots,
// true scan results, other players' beliefs, or identities of anonymous sources.
// Positive suspicion means "looks Evil", regardless of the observer's team.
function gObserver({i,side,leader,suspicion,certain,leaderGuess},style,names,rnd,privateNote,metrics,behavior=null) {
 const evil=side==='evil', N=names.length;
 // Scale only the listener's own clues. Facts marked certain stay certain.
 const novice=behavior?.deduction==='novice',expert=behavior?.deduction==='expert';
 const skill=expert?1.65:novice?.5:1;
 const sharing=behavior?.sharing==='secretive'?.4:behavior?.sharing==='open'?1.65:1;
 const acting=behavior?.bluffing==='low'?.45:behavior?.bluffing==='high'?1.55:1;
 const clamp=(x,max=6)=>Math.min(max,Math.max(-max,x));
 const trust=Array(N).fill(0), links=[], heat=Array(N).fill(0);
 let prior=[], alert=0, exposed=0;
 const tell=text=>privateNote(i,text);
 const signed=n=>(n>0?'+':'')+n.toFixed(2);
 function move(x,amount,reason){
   if(x===i||certain[x]||!Number.isFinite(amount)||Math.abs(amount)<.001)return;
   const next=clamp(suspicion[x]+amount);
   if(next===suspicion[x])return;
   suspicion[x]=next;metrics.socialUpdates++;
   if(reason&&privateNote)tell(reason+' · '+names[x]+' now '+signed(next)+' suspicion of Evil.');
 }
 // Hold relationships separately so a later clue on one seat updates its
 // partner without feeding the same observation back into itself.
 function belief(x){
   if(x===i)return evil?6:-6;
   if(certain[x])return suspicion[x];
   let v=suspicion[x];
   for(const [a,b,w] of links){
     if(a===x||b===x){
       const other=a===x?b:a;
       v+=w*(other===i?(evil?5:-5):suspicion[other]);
     }
   }
   return clamp(v*skill);
 }
 function link(a,b,w){
   if(a===b||a==null||b==null)return;
   const previous=links.find(e=>e[0]===a&&e[1]===b||e[0]===b&&e[1]===a);
   if(previous)previous[2]=w;else links.push([a,b,w]);
 }
 function paired(x,y){return links.some(([a,b,w])=>w<0&&(x===a&&y===b||x===b&&y===a))}
 function heard(a,b){
   metrics.socialSignals++;
   link(a,b,-.84);
   if(privateNote)tell('You hear two signals · '+[names[a],names[b]].sort().join(' and ')+' sound like opponents. Use one to read the other.');
 }
 function signal(what,team){
   if(what==='warrant_warning'||what==='survived'||what==='attempt'){
     exposed=Math.max(exposed,what==='attempt'?.65:1);
     if(privateNote)tell('Under scrutiny · Be careful about drawing attention. The source is unknown.');
   }
   if(what==='trust_note')for(const x of team)move(x,-.42/Math.max(1,team.length-1),'A weak endorsement of this mission team');
 }
 function activity(yes){
   alert=yes?1:-.45;
   if(privateNote)tell(yes?'Opposition active · Be more skeptical of claims and take fewer risks. No player is identified.':'Opposition quiet · Give table talk slightly more weight. No player is cleared.');
 }
 // Inputs below are the delivered observation, restricted to names the
 // recipient can identify. A negative report never clears a player for good.
 function report(what,yes,scope,weight=1){
   const n=scope.length,focus=scope[0];
   if(what==='opposition'){activity(yes);return}
   if(what==='attempt'){if(yes)signal(what,[]);return}
   if(!n)return;
   const spread=(total,label)=>{for(const x of scope)move(x,weight*total/n,label)};
   switch(what){
    case 'mixed':case 'seer_options':case 'same':
      if(n===2)link(focus,scope[1],weight*(what==='same'?(yes?.75:-.75):yes?-.87:.45));
      if(n===1&&yes&&what==='seer_options')move(focus,-3*weight,'Only one candidate');
      break;
    case 'side':move(focus,(yes?4.6:-4.6)*weight,'Your reading');break;
    case 'fail':case 'record':case 'repeat_fail':case 'sealed':
      spread(yes?4.2:-.86,yes?'Evidence of a Fail':'No Fail detected here');break;
    case 'shared_evil':spread(yes?2.5:-2.1,'Overlapping mission teams');break;
    case 'action':case 'wager':
      // Either side can use a power. Use this as a weak risk signal only.
      spread(yes?.46:-.12,'Power activity is a weak clue');break;
    case 'tally':if(yes)spread(.75,'The count was altered');break;
    case 'investigated':case 'shield':case 'tip':
      for(const x of scope)if(Math.abs(leaderGuess[x])<3)leaderGuess[x]=clamp(leaderGuess[x]+weight*(yes?.42:-.08),3);
      break;
    case 'leader':
      if(!leader)for(const x of scope)leaderGuess[x]+=weight*(yes?1.25/n:-2.5);
      break;
   }
 }
 function result(team,fails){
   // Only the published count is known. Fails are ambiguous, especially
   // when someone can clean a ballot or add a second Fail.
   alert*=.35;exposed*=.48;
   for(let x=0;x<N;x++){
     if(!certain[x])suspicion[x]*=expert?.98:novice?.72:.92;
     trust[x]*=.86;heat[x]*=.72;
   }
   const delta=fails?1.16*fails/Math.sqrt(team.length):-.43;
   for(const x of team){
     const d=x===team[0]?1.28*delta:delta;
     heat[x]=clamp(heat[x]+d,3);
     move(x,d*(fails&&team.includes(i)&&!evil?1.25:1));
   }
   // Score earlier public advice only against a subsequent observable result.
   // Nobody learns who actually submitted Fail, or how a private vote went.
   for(const {speaker,target,direction} of prior){
     if(speaker===i||!team.includes(target))continue;
     const signal=fails?Math.min(.48,.65*fails/team.length):-.16;
     const change=direction*signal;
     trust[speaker]=clamp(trust[speaker]+change,1);
     metrics.socialRevisions++;
     move(speaker,-.54*change);
     if(privateNote)tell('Reconsidering '+names[speaker]+' · The new tally '+(change>0?'supports':'weakens')+' their read on '+names[target]+'. Trust '+signed(trust[speaker])+'.');
   }
   prior=[];
 }
 function propose(living,bluff){
   const frequency=({aggressive:.86,cautious:.48,conservative:.37,opportunistic:.73})[style]??.64;
   const risk=exposed*.19+(leader?.09:0);
   if(rnd('talk/'+i)>(frequency-risk+(evil?-.09:.08)*alert)*sharing)return 0;
   let chosen=0, best=.27;
   for(const x of living){
     if(i===x)continue;
     const read=belief(x), known=certain[x];
     // Good can protect an ally without saying why. Evil tries to sell a
     // plausible story, sometimes truthfully distancing from an exposed ally.
     let direction=Math.sign(read);
     let strength=Math.abs(read)*.52;
     if(evil){
       const distance=read>1&&heat[x]>1.05&&rnd('distance/'+i+'/'+x)<.57;
       direction=distance?1:read>0?-1:1;
       strength=distance?1.4:(known?.71:.18)+.48*direction*heat[x]+(direction===-1?.12:0);
     }
     if(!direction||strength<.08)continue;
     const score=strength+rnd('story/'+i+'/'+x)*1.18;
     if(score>best){best=score;chosen=direction*(x+1)}
   }
   if(!bluff&&chosen&&Math.sign(chosen)*belief(Math.abs(chosen)-1)<-.25)return 0;
   return chosen;
 }
 function speak(target,direction){
   const read=belief(target);
   const bluff=style!=='random'&&Math.abs(read)>.25&&direction*read<0;
   metrics.socialClaims++;
   if(bluff)metrics.socialBluffs++;
   if(privateNote)tell((bluff?'Bluff · '+(direction>0?'Deflect attention. ':'Give cover. '):'Table read · ')+names[target]+' looks '+(read>.25?'Evil':read<-.25?'Good':'uncertain')+' to you ('+signed(read)+').');
   if(acting===1)return 1;
   const convincing=rnd('delivery/'+i)<(bluff?.5+(acting-1)*.65:.5);
   return convincing?1.42:.58;
 }
 function listen(batch,alive){
   const shift=Array(N).fill(0);
   for(const {speaker,target,direction,delivery=1} of batch){
     heat[target]=clamp(heat[target]+direction*.29,3);
     if(i===speaker)continue;
     const source=belief(speaker),read=belief(target);
     // A claim that conflicts with my own strong clue affects my confidence
     // in the speaker. Nobody gets a truth flag with a statement.
     if((target===i||certain[target]||Math.abs(read)>=3)&&Math.abs(read)>1){
       const agreement=Math.sign(read)*direction;
       trust[speaker]=clamp(trust[speaker]+(agreement>0?.12:-.38),1);
       shift[speaker]-=agreement*.26;
       metrics.socialRevisions++;
       if(evil&&direction*read>0&&read>1&&leaderGuess[speaker]<4)leaderGuess[speaker]=Math.min(4,leaderGuess[speaker]+.38);
     }
     if(i===target)continue;
     const confidence=Math.max(.035,Math.min(.85,.32-.094*source+.23*trust[speaker]-.11*alert));
     shift[target]+=direction*confidence*delivery;
     if(evil&&direction<0&&read<-.7&&leaderGuess[target]<4)leaderGuess[target]=Math.min(4,leaderGuess[target]+.18);
   }
   for(const x of alive)if(Math.abs(shift[x])>.01)move(x,clamp(shift[x],.94),'Weighing the table’s claims');
   prior=batch;
 }
 const caution=()=>exposed+.7*alert+Math.max(0,heat[i])*.42;
 function captain(x){
   // Only a small prior if activity is aggregate. Being on a mission is
   // neither a prerequisite nor proof of the reported activity.
   return x===i?0:clamp(-alert*.042+trust[x]*.055-.019*heat[x]*(evil?-1:1),.14);
 }
 return {belief,paired,heard,signal,report,result,propose,speak,listen,caution,captain};
}


// Strategy priors describe play away from a deciding point. The public
// score, threshold and risk of exposure then matter more than style.
// All rates are behavioral assumptions, never functions of a desired win rate.
function gSabotageRate(style,policy,score,target,last,needed,cover,caution,personal=null){
 const [good,evil]=score;
 if(last||Math.max(good,evil)>=target-1)return 1;
 if(cover)return 0;
 if(needed>1)return 1;
 const base=personal??({aggressive:.90,cautious:.35,conservative:.23,opportunistic:.45})[style]??.56;
 const bias=policy==='quiet'?-.20:policy==='bold'?.20:0;
 const pressure=(good+evil)/Math.max(1,2*(target-2));
 const urgency=Math.min(.88,pressure*.65+Math.max(0,good-evil)*.18);
 const conceal=Math.min(.18,Math.max(0,caution)*.10);
 const early=Math.max(.05,Math.min(.97,base+bias-conceal));
 return early+(1-early)*urgency;
}

// Compare firing now with a possible future mission. A close read and
// little evidence favor waiting. A falling curve and exposure favor acting.
// No lookahead at future crews, rolls, sealed victories or hidden leaders.
function gTakeShot(style,now,next,played,margin,last,exposure){
 if(now<=0)return false;
 if(last||margin>=1||next<=0)return true;
 const patience=({aggressive:.50,opportunistic:.85,cautious:1.05,conservative:1.32})[style]??.93;
 const informationGain=(1-margin)*.65/(played+1);
 const nextChance=Math.max(.35,.8-.12*played-.1*Math.max(0,exposure));
 return now>=next*nextChance*(1+informationGain)*patience;
}
