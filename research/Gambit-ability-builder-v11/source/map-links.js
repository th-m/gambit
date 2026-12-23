// Potential links are projections of power steps, never a second simulated deal.
// Each endpoint is a seat. An independent objective grants no abilities.
// Read the duties assigned by this deal, including seeded assignments. Never
// draw again, or infer a duty from a player's role or team.
function gMapDuties(deal){
 const seat=label=>deal.findIndex(p=>p.clues?.some(c=>c.startsWith(label+' · ')));
 return {investigator:seat('Investigator'),guard:seat('Night guard'),healer:seat('Night healer'),
   marshal:seat('Marshal'),medic:seat('Medic'),witness:seat('Witness')};
}
function gLineupLinks(cfg,deal,book){
 const seats=cfg.seats, all=seats.map((_,i)=>i), cards=seats.map(s=>[s.r,s.office,s.extra].filter(r=>r!=null));
 const others=i=>all.filter(x=>x!==i), side=i=>seats[i].side, label=i=>book[seats[i].r].name;
 const rules=cfg.rules||{},duties=gMapDuties(deal),curve=rules.assassinCurve?.length;
 const jointElection=rules.orders||rules.termLimits||['joint','deputy'].includes(rules.usurper);
 const powers=[], inventory=[], wards=[], steps=[], edges=[], seen=new Set(), tips=[];
 const uniq=list=>[...new Set(list)];
 const add=(from,to,kind,title,why,a,b,actual=false)=>{
   if(from===to||!seats[from]||!seats[to])return;
   const e={from,to,kind,title,why,actual};
   for(const [key,item] of [['source',a],['response',b]]){
     if(item)e[key]={seat:item.i,r:item.r,slot:item.slot,branch:item.path||'',
       when:[item.when,item.draw&&'Random shortlist of up to '+item.draw].filter(Boolean).join(' · ')};
   }
   const id=JSON.stringify(e);
   if(!seen.has(id)){edges.push(e);seen.add(id)}
 };
 // Actual deal links point from the subject of a clue to the person who saw it.
 // The anonymous owner of a delivered report remains separate from its subjects.
 deal.forEach(({links},to)=>{
   for(const d of links||[]){
     const slot=book[d.role].definition.powers.findIndex(p=>p===d.power);
     const ref={i:d.owner,r:d.role,slot:slot<0?undefined:slot};
     const title=({mixed:'One Good, one Evil',visible_evil:'Visible as Evil',leader_name:'Leader identified',
       allies:'Known Evil ally',seer_options:'Possible Seer',signal:'Opening signal'})[d.what]||'Opening clue';
     const delivery=(d.step?.audience==='table'?'Public':'Private')+' · “'+d.message+'”';
     if(d.owner!==to)add(d.owner,to,'intel',d.what==='signal'?title:'Opening report',delivery+
       (d.step?.anonymous?' The source stays anonymous.':''),ref,null,true);
     if(d.received!==false||['mixed','leader_name'].includes(d.what)){
       for(const x of d.scope){
         const decoy=d.decoys?.includes(x);
         add(x,to,'intel',decoy?'Decoy candidate':title,delivery+
           (decoy?' This candidate is a decoy. The clue does not label the decoy.':
             d.what==='mixed'?' The clue does not say which is which.':''),ref,null,true);
       }
     }
     for(const x of d.hidden||[]){
       if(d.what==='allies')add(x,to,'counter','Hidden from allies',
         'This player is excluded from '+deal[to].name+'’s ally list. Their own access is determined separately.',
         {i:x,r:seats[x].r},ref,true);
       else add(x,to,'counter','Hidden from the scan',
         'The opening scan omits '+deal[x].name+'. This absence is visible only to you as designer.',ref,null,true);
     }
   }
 });
 for(const i of all)for(const r of cards[i])for(const [slot,p] of book[r].definition.powers.entries()){
   if((jointElection&&p.id==='countersign-the-crew')||(rules.hunt&&p.id==='call-the-circle'))continue;
   if(rules.scan&&duties.investigator===i&&r===seats[i].r&&slot===0&&['lamplighter','seer'].includes(book[r].id))continue;
   if(curve&&p.event==='final'&&p.limit?.sharedPool==='assassin_host_setting')continue;
   const item={i,r,slot,p};
   const pool=p.limit?.sharedPool;
   if(Number.isFinite(p.limit?.uses)&&p.steps.length&&(!pool||pool==='assassin_host_setting'&&cfg.assassin==='split'))inventory.push(item);
   if(p.event==='deal'&&p.steps.some(s=>s.op==='ward'))wards.push(item);
   if(p.event==='deal')continue;
   if(!curve&&cfg.assassin==='final'&&p.requires?.includes('mission_shot_enabled'))continue;
   if(p.requires?.includes('holder_is_not_leader')&&deal[i].leader)continue;
   if(p.requires?.includes('own_leader_random')&&cfg.leaders[side(i)]!=='random')continue;
   if((p.ballot==='must_fail'||p.requires?.includes('submit_fail'))&&side(i)!=='evil')continue;
   powers.push(item);
 }
 const audience=(i,s,targets)=>{
   switch(s.audience){
     case 'targets':return targets;
     case 'others':return others(i);
     case 'role':return all.filter(x=>cards[x].some(r=>book[r].id===s.role));
     case 'good':case 'evil':return all.filter(x=>side(x)===s.audience);
     case 'random_living_good':return all.filter(x=>side(x)==='good');
     case 'team':case 'living':case 'table':return all;
     case 'heir':return others(i);
     default:return [i];
   }
 };
 // Follow saved sets and both branches. Keep unknown mission assignments as
 // candidate pools, never as a claim that everyone gets the same message.
 function walk(actor,list,sets,observed,path='',when=''){
   const {i,p}=actor;
   for(const s of list){
     if(s.when==='next')when='Next played mission';
     if(s.when==='commit_next')when='Next mission commitment';
     if(s.when==='round')when='Round '+s.round+' reveal';
     if(s.when==='after_tips')when='After tips';
     if(s.when==='reveal'&&!when)when='At reveal';
     const targets=sets.get(s.set||'targets')||[];
     const rec=audience(i,s,targets);
     const a={...actor,s,path,when,targets,rec,query:observed.get(s.value),draw:sets.get((s.set||'targets')+'#draw')};
     steps.push(a);
     if(s.op==='choose'){
       let pool=s.pool==='past_mission'?[]:['any_living','mission_member','victim'].includes(s.pool)?all:others(i);
       if(pool.length<(s.min||s.count)&&s.missing==='retarget')pool=others(i);
       if(p.event.includes('mission')||['ballots_locked','team_proposed'].includes(p.event)){
         for(const ward of wards)if(i!==ward.i&&pool.includes(ward.i)){
           add(ward.i,i,'counter','Restricted target','This player can be selected only when both players serve on the mission.',ward,a);
           if(p.seat==='off')pool=pool.filter(x=>x!==ward.i);
         }
       }
       if(s.pool==='attacker')a.attackers=pool;
       sets.set(s.save||'targets',pool);
       sets.set((s.save||'targets')+'#draw',s.draw);
       a.missionSet=['mission_member','other_mission_member','other_living_mission_member'].includes(s.pool);
       if(a.missionSet)sets.set((s.save||'targets')+'#mission',true);
       else sets.delete((s.save||'targets')+'#mission');
     }
     if(s.op==='observe')a.missionSet=s.set==='team'||sets.has((s.set||'targets')+'#mission');
     if(s.op==='pair')sets.set(s.save,uniq([...targets,...others(i).filter(x=>targets.some(t=>side(x)!==side(t)))]));
     if(s.op==='observe')observed.set(s.save,a);
     if(s.op==='report')a.draw=a.query?.draw;
     if(s.op==='decision'||s.op==='condition'){
       if(s.op==='decision'){
         sets.set('acceptedPlayers',rec);sets.set('refusedPlayers',rec);
         observed.delete(s.save||'accepted');
       }
       for(const arm of ['yes','no']){
         const child=new Map(sets);
         if(s.op==='decision'&&s.rule==='each'){child.set('targets',rec);child.set('respondent',rec)}
         const choice=s.op==='decision'?(s[arm+'Label']||arm):s.value+' is '+(arm==='yes'?'true':'false');
         walk(actor,s[arm]||[],child,new Map(observed),[path,choice].filter(Boolean).join(' → '),when);
       }
     }
   }
 }
 for(const a of powers)walk(a,a.p.steps,new Map([['owner',[a.i]],['holder',[a.i]],['team',all],['living',all],['victims',others(a.i)]]),new Map());
 const op=k=>steps.filter(a=>a.s.op===k);
 const fired=k=>powers.filter(a=>a.p.event===k);
 const trials=op('trial'), scans=op('observe').filter(a=>['side','same'].includes(a.s.what));
 const guards=steps.filter(a=>['prevent','redirect'].includes(a.s.op));
 const deathEvents=['self_death','first_other_death','first_elimination','after_elimination'];
 const joint=(a,b)=>Math.max(a.p.from,b.p.from)<=Math.min(a.p.through,b.p.through)||!!a.when&&a.when!=='At reveal';
 const targets=(a,kind,title,why,list=a.targets)=>{for(const x of list)add(a.i,x,kind,title,why,a)};
 const link=(a,b,kind,title,why)=>add(a.i,b.i,kind,title,why,a,b);
 const clock=(s)=>s.when==='next'?' on the next played mission':s.when==='round'?' in round '+s.round:'';
 const active=powers.filter(a=>a.p.kind==='action'&&['mission_commit','next_mission_commit'].includes(a.p.event));
 // An attacker pool refers only to someone who can deliver a direct mission hit.
 // Keep the same saved array so a nested branch uses the narrowed set as well.
 const escorts=op('redirect');
 const canHit=(a,i)=>a.targets.includes(i)||escorts.some(b=>b.i===i&&joint(a,b)&&b.targets.some(x=>a.targets.includes(x)));
 for(const a of op('choose'))if(a.attackers){
   const hitters=op('strike').filter(b=>['mission_commit','next_mission_commit','mission_reveal','ballots_locked'].includes(b.p.event)&&
     joint(a,b)&&canHit(b,a.i)).map(b=>b.i);
   a.attackers.splice(0,a.attackers.length,...a.attackers.filter(x=>hitters.includes(x)));
 }
 function observable(q){
   const {scope,what}=q.s;
   const teamOnly=scope==='team'||what==='wager'||scope==='targets'&&q.missionSet&&!['next','round'].includes(q.s.when);
   return active.filter(b=>b.i!==q.i&&joint(q,b)&&!(teamOnly&&b.p.seat==='off')&&
     (scope!=='opposing'||side(b.i)!==side(q.i))&&(!['good','evil'].includes(scope)||side(b.i)===scope)&&
     (scope!=='targets'||q.targets.includes(b.i)));
 }
 const proof=(a,x,description)=>{
   const {s}=a;
   if(!s.evidence||s.evidence==='none'||s.purpose==='nominate')return;
   if(s.op==='notify'&&s.value==='death_bell')return;
   if(s.op==='notify'&&!(s.evidence==='recipient'&&(a.p.illegal||s.value==='survived')||s.evidence==='public'&&a.p.illegal&&s.audience==='table'))return;
   if(s.op==='report'){
     if(['altered','decoy','possibly_inverted'].includes(s.truth))return;
     const what=a.query?.s.what;
     if(!['action','activity_by_side','shield','attempt','investigated','tamper','repeat_fail','fail','cardsharp','wager'].includes(what))return;
     if(['action','activity_by_side'].includes(what)&&!observable(a.query).length)return;
     if(what==='attempt'&&!scans.some(x=>x.i!==a.i&&x.targets.includes(a.i)))return;
     if(what==='shield'&&!guards.some(g=>['direct','all'].includes(g.s.value)))return;
     if(s.evidence==='confirmed_active_investigation'&&what!=='investigated')return;
     if(s.evidence==='confirmed_fail'&&!['cardsharp','repeat_fail','fail'].includes(what))return;
   }
   for(const chair of trials){
     if(!chair.p.requires?.includes('credible_evidence'))continue;
     if(s.evidence==='public'||x===chair.i){
       link(a,chair,'trigger',s.evidence==='public'?'Public evidence':'Direct evidence',description+' The court may open a case without a tip.');
     }else{
       const timing=s.evidenceDelay?' Evidence becomes available after '+s.evidenceDelay+' round(s).':'';
       const why=(x===a.i?description:'If '+deal[x].name+' receives evidence from '+label(a.i)+', they can act as a witness.')+
         ' A living witness may submit an anonymous tip. It identifies neither the witness nor a culprit.'+timing;
       add(x,chair.i,'trigger','Anonymous tip',why,a,chair);tips.push({i:x,via:a});
     }
   }
 };
 // A transferred power is a possibility in the initial lineup. Ownership, charges
 // and availability at a later turn are decided by the engine and the players.
 const claims=op('victory').filter(a=>a.s.value!=='personal');
 const benefits=(a,x)=>(side(x)===side(a.i))===(a.s.value==='team');
 for(const a of claims){
   if(rules.victory?.claim?.time==='off')continue;
   targets(a,'effect','Sealed victory claim','A private claim could give '+(a.s.value==='team'?'the owner’s side':'the opposing side')+' victory. '+(rules.priority||rules.victory?'The table’s timing and priority apply.':'Leader outcomes take priority.')+' An opposing claim cancels it.',all.filter(x=>benefits(a,x)));
   for(const b of claims)if(benefits(a,b.i)!==benefits(b,b.i))
     link(a,b,'counter','Conflicting claims','If both teams claim victory, neither claim decides the result.');
 }
 for(const a of fired('captain_elected')){
   if(a.p.id==='seize-the-mandate'&&['crew','deputy'].includes(rules.usurper)){
     const crew=rules.usurper==='crew';
     for(const x of others(a.i))add(x,a.i,'trigger',crew?'Crew ratified':'Deputy elected',
       'After two failed missions, a Yes vote can help approve '+(crew?'the crew proposed by this elected captain.':'a joint ticket with this player as deputy.')+' An approved captain alone cannot claim the mandate.');
     continue;
   }
   for(const x of others(a.i))add(x,a.i,'trigger','Captain elected','A Yes vote can help elect this player. The power requires a successful election in its active window.',null,a);
   for(const b of op('nominate'))if(b.targets.includes(a.i))
     link(b,a,'trigger','Nomination leads to election','The nomination offers a vote. Only an approved captain triggers this ability.');
 }
 for(const i of all)for(const r of uniq([...cards[i],seats[i].objective])){
   const conditions=book[r]?.definition.goal?.allOf;
   if(!conditions)continue;
   const holder={i,r};
   if(conditions.includes('survive')){
     for(const a of [...op('strike'),...trials])if(a.targets.includes(i))
       link(a,holder,'goal','Survival at risk','If this power eliminates the goal holder, they miss their survival objective.');
   }
   const charm=op('mark').filter(a=>a.i===i&&a.s.value==='charm');
   const pass=conditions.includes('served_on_pass'),fail=conditions.includes('served_on_failure');
   for(const x of others(i)){
     const goal=(title,why)=>add(x,i,'goal',title,why,null,holder);
     if(conditions.includes('sole_survivor'))goal('Sole survivor','This player must be eliminated for the goal holder to be the only survivor.');
     if(conditions.includes('other_survivor_exists'))goal('Another survivor','At least one other player must survive. This player could satisfy that requirement.');
     if(conditions.includes('all_other_survivors_charmed')){
       const mark=charm.find(a=>a.targets.includes(x));
       const why='If this player survives, the goal holder must have charmed them personally. ';
       add(x,i,'goal','Charm every survivor',why+(mark?'This seat has a power that can mark them.':
         'This seat starts without a matching charm power. A goal alone grants no powers.'),mark,holder);
     }
     if(pass||fail)goal('Mission service','As captain, this player can select the goal holder for '+
       (pass&&fail?'a passing mission and a failed mission':pass?'a passing mission':'a failed mission')+'.');
     if(conditions.includes('elected_captain'))goal('Election objective','A Yes vote can help the goal holder become captain.');
     if(!deal[x].leader)continue;
     if(conditions.includes('leader_died')&&!(rules.renegadeEasy&&book[r].id==='renegade'))goal('Leader eliminated','Losing either leader satisfies this part of the objective.');
     if(side(x)!==side(i)&&conditions.includes('enemy_leader_dead'))goal('Opposing leader objective','The opposing leader must die for this personal objective.');
     if(side(x)===side(i)&&conditions.includes('own_leader_alive'))goal('Protect the leader','The goal holder needs their own leader to survive.');
   }
 }
 for(const a of steps){
   const {i,s,p,query}=a;
   switch(s.op){
    case 'resource':{
      const transfer=s.value==='give'||s.value==='take',n=s.amount||1;
      if(transfer&&!inventory.some(b=>b.i===i&&(a.r!==b.r||a.slot!==b.slot)))break;
      for(const b of inventory){
        if(i===b.i||!a.targets.includes(b.i))continue;
        if(transfer){
          const giving=s.value==='give',qty=n+' charge'+(n===1?'':'s');
          link(a,b,giving?'effect':'counter',giving?'Give charges':'Take charges',
            (giving?'Give ':'Take ')+qty+(giving?' to':' from')+' this limited power if the donor has enough left. Each side needs a separate limited power.');
        }else if(s.value==='copy'&&b.p.kind==='action'&&!steps.some(x=>x.p===b.p&&x.s.op==='resource'&&x.s.value==='copy')){
          link(a,b,'effect','Copy an action','Draw one unused, limited action for one use at its next eligible trigger. The owner keeps the original. Copy powers and shared pools are excluded.');
        }else if(['steal','inherit'].includes(s.value)&&b.p.kind==='action'){
          if(s.value==='inherit')link(b,a,'trigger','Inherit a power','If this player just died, one unused limited action can move to the survivor. It waits for its next trigger.');
          else link(a,b,'counter','Steal a power','One unused limited action changes hands. The new owner learns only the acquired action and must wait for its next trigger.');
        }
      }
      break;
    }
    case 'ratify':
      targets(a,'counter','Reject a proposal','The owner can reject the captain’s proposed team. This uses one proposal and nobody casts a mission ballot.',others(i));
      break;
    case 'recast':
      targets(a,'effect','Recast a ballot','If selected on the mission team, this player gets one new ballot before the tally. Forced ballots stay locked.',
        a.targets.filter(x=>p.seat!=='off'||!wards.some(w=>w.i===x)));
      for(const b of op('ballot'))if(['force_pass','force_fail'].includes(b.s.value)&&joint(a,b)&&a.targets.includes(b.i))
        link(b,a,'counter','Forced ballot','An already forced ballot cannot be changed by a revote.');
      break;
    case 'notify':case 'report':{
     const isSignal=s.op==='notify';
     const group=({team:'On the mission team',table:'Public to the whole table',others:'All other living players',living:'All living players',
       good:'Good players',evil:'Evil players',role:'Addressed by character',heir:'Only the named heir',random_living_good:'One random living Good player'})[s.audience]||'If selected';
     const what=({tracked:'Tracking signal',warrant_warning:'Warrant warning',trust_note:'Trust note',death_bell:'Death bell',
       charmed:'Charm',suspected_by_fallen_player:'Last suspicion',survived:'Strike survived',message:'Message'})[s.value]||'Shared result';
     const detail=(isSignal?'“'+gSignalText(s)+'” '+(s.value==='tracked'?'The chosen player and a random opponent buzz or beep. The ability owner is excluded from the draw. Only the pair gets the message.':
       group+'.'+(s.value==='death_bell'?' Only one bell sounds per mission. It cannot open a trial by itself.':'')):
       group+'. Report of '+(query?.s.what||s.value).replaceAll('_',' ')+'. '+(s.truth==='possibly_inverted'?s.chance+'% chance of inversion.':
       ['altered','decoy'].includes(s.truth)?'The report is misleading.':''))+(s.anonymous?' Source hidden.':' Sender identified.');
     targets(a,'intel',what,detail,a.rec);
     for(const x of a.rec)proof(a,x,s.value==='warrant_warning'?'A warning proves delivery, even if the warrant is forged.':
       query?.s.what==='wager'?'A correct wager gives evidence only if it confirms activity or a Fail.':
       query?.s.what==='action'?'A verified positive result proves a voluntary power was used.':'Only qualifying evidence can support a case.');
     break;
    }
    case 'condition':{
      const q=a.query;
      if(q&&['action','activity_by_side'].includes(q.s.what)){
        for(const b of observable(q)){
          const basis=s.source==='actual'?'actual activity':'the result visible to '+({public:'the table',owner:'the owner',target:'the first target'})[s.source];
          link(b,a,'trigger','Activity changes a branch',
           'If watched, this voluntary power can change the “'+s.value+'” branch. The condition checks '+basis+'. It does not identify the player.');
        }
      }
      break;
    }
    case 'decision':
      targets(a,'effect','Decision requested','“'+s.prompt+'” '+(s.showTargets?'The proposed names are visible to voters. ':'')+s.yesLabel+' or '+s.noLabel+'. '+({private:'Only the respondent sees their vote.',owner:'The owner sees individual answers.',public:'Answers are public.',totals:'Only totals are public.'})[s.visibility],a.rec);
      if(s.visibility==='owner')for(const x of a.rec)add(x,i,'intel','Private answer','The owner sees this player’s response to “'+s.prompt+'”.',a);
      break;
    case 'prevent':if(s.value!=='hit'&&(p.event!=='trial_vote'||trials.length))targets(a,'effect','Can protect','If selected, this player can be protected from '+({all:'all strikes and executions',direct:'direct strikes',execution:'execution',margin:'execution by a bare majority',death:'death effects'})[s.value]+'.');break;
    case 'redirect':targets(a,'effect','Intercept','After the target’s shield, one living escort is drawn to intercept the direct hit. The escort’s shield can block it.');break;
    case 'forecast':targets(a,'effect','Public prediction','The selected player can predict Pass or Fail, or decline. The table sees the answer.');break;
    case 'nominate':targets(a,'effect','Nominate captain','The selected player gets the next nomination.');break;
    case 'mark':if(s.value==='heir')targets(a,'effect','Choose an heir','The selected player may inherit the sealed result if the owner dies.');break;
    case 'mask':if(s.value==='invert')targets(a,'effect','Disguise','A scan of the selected player can read as the opposite side.');break;
   }
 }

 // Reactions come from the engine's fire sites, not matching phase names.
 for(const a of [...op('strike'),...trials]){
   const trial=a.s.op==='trial',final=a.p.event==='final',death=deathEvents.includes(a.p.event);
   const title=trial?'Name a suspect':death?'Death strike':final?'Final shot':'Mission strike';
   const cause=trial?'Only a majority of living players can sentence a suspect.':final?'A saved shot can eliminate the chosen player, even on a wrong guess.':
     a.p.event==='next_mission_commit'?'The prior target must still be alive. Choosing Strike attempts the hit.':'A hit can eliminate the target unless prevented.';
   const strong=a.s.shields===2;
   const shot=!trial&&!final&&a.p.limit?.sharedPool==='assassin_host_setting';
   const impact=trial?'':rules.health==='wounds'&&a.s.wound?' '+V2Catalog.woundText(a.s.wound)+'.':rules.health==='secrets'?(rules.salem&&a.p.id==='call-the-circle'?' Only advance disclosure can spend a secret on this night attack.':' An unused secret may prevent the hit.'):'';
   targets(a,'effect',title,cause+impact+(shot&&curve?' Hit chance by mission · '+rules.assassinCurve.join(' / ')+'%.':'')+(strong?' Two shields on the same person are required to stop this strike.':''));
   if(trial){
     for(const b of [...fired('trial_open'),...fired('trial_vote')]){
       if(joint(a,b)||b.p.event==='trial_vote')link(a,b,'trigger',b.p.event==='trial_vote'?'Trial reaches a vote':'Trial opens',
        b.p.event==='trial_vote'?'The vote opens a response window, possibly after a delay. The suspect must still be alive.':'Opening a new case offers this response before the vote.');
     }
   }
   for(const b of powers){
     if(!joint(a,b))continue;
     if(b.p.event==='unblocked_mission_strike'&&!final&&!trial&&!death&&canHit(a,b.i))
       link(a,b,'trigger','Unblocked mission hit','After shields and interception, a direct mission hit on this player can trigger their response. Final shots bypass it.');
     if(b.p.event==='self_death'&&a.targets.includes(b.i))
       link(a,b,'trigger','On the target’s death',title+' → if '+deal[b.i].name+' dies, their death power can resolve.');
     if(['first_elimination','first_other_death','after_elimination'].includes(b.p.event)&&
        a.targets.some(x=>x!==b.i)&&!(b.p.requires?.includes('before_final_shots')&&final)&&
        !(death&&b.p.event!=='after_elimination'))
       link(a,b,'trigger','Witness an elimination',title+' → '+(b.p.event==='after_elimination'?'if someone dies':'only on the first wave of deaths')+', this power can respond if its owner survives.');
   }
   if(!final)for(const b of guards){
     if(!joint(a,b))continue;
     const kind=trial?'execution':death?'death':'direct',value=b.s.op==='redirect'?'direct':b.s.value;
     if(trial&&value==='margin'&&a.targets.some(x=>b.targets.includes(x)))link(b,a,'counter','Require an extra vote','A bare majority cannot execute the protected suspect. This protection does not stack.');
     if(value==='hit'&&kind==='direct'&&a.targets.includes(b.i))link(b,a,'counter','Survive a hit','If hit directly during a mission, this player can absorb a strike while their protection lasts.');
     if((value==='all'||value===kind)&&a.targets.some(x=>b.targets.includes(x)))link(b,a,'counter',b.s.op==='redirect'?'Intercept a hit':'Prevent elimination',
       (b.s.op==='redirect'?'An escort can take a direct hit.':strong?'This protection needs a second shield on the same player.':'The protected player can survive '+(trial?'execution':death?'a death effect':'a direct strike')+'.')+' Both powers must apply to the same person in time.');
   }
   if(shot&&rules.witness)add(a.i,duties.witness,'intel','Identify the shooter','The Witness privately identifies the shooter with a 60% chance on the crew or 20% off it. The Witness may stay silent, accuse or tip the Judge.',a);
   if(!trial&&!death&&rules.renegadeEscape)for(const x of a.targets)
     if([...cards[x],seats[x].objective].some(r=>book[r]?.id==='renegade'))add(x,a.i,'counter','Escape a strike','The Renegade may avoid one direct hit after defenses.',null,a);
   if(!trial&&!final)for(const b of trials)if(b.p.requires?.includes('credible_evidence')&&joint(a,b)){
     if(shot)link(a,b,'trigger','Attempt opens a trial','Any assassination attempt gives the Judge evidence, even if it misses or is blocked.');
     else link(a,b,'trigger','Public evidence of death','An actual mission death is public evidence. A blocked attempt alone does not open a case.');
   }
 }
 for(const a of scans){
   for(const b of fired('first_direct_scan'))if(a.targets.includes(b.i)&&joint(a,b))
     link(a,b,'trigger','First direct scan','Only a direct side check on this player prompts this response. The scanner’s identity stays private.');
   if(!op('report').some(x=>x.query===a&&x.s.truth!=='accurate')&&!op('condition').some(x=>x.query===a&&x.s.source!=='actual'))continue;
   for(const b of op('mask'))if(joint(a,b)){
     if(b.s.value==='invert'&&b.targets.some(x=>a.targets.includes(x)))link(b,a,'counter','Invert a reading','If a masked player is scanned, the apparent side can flip. The player’s actual side stays the same.');
     if(b.s.value==='protect'&&b.targets.includes(a.i))link(b,a,'counter','Secure a reading','Protect the investigator to prevent an inverted reading during that mission.');
   }
 }
 for(const a of op('report')){
   const q=a.query;if(!q)continue;
   const {what,scope,aggregate}=q.s;
   for(const to of a.rec){
     const see=(from,title,why,b)=>add(from,to,'intel',title,why+(a.s.truth==='possibly_inverted'?' The result can be distorted.':
       ['altered','decoy'].includes(a.s.truth)?' The result is misleading.':''),b,a);
     if(['action','activity_by_side','wager'].includes(what)){
       for(const b of observable(q)){
         const title=what==='wager'?'Wager clue':what==='activity_by_side'?'Activity by side':aggregate==='count'?'Activity count':aggregate==='categories'?'Power categories':'Activity check';
         const range=scope==='team'||what==='wager'?'on the same mission':scope==='targets'?'in the watched group':'within the observed side or group';
         see(b.i,title,(what==='wager'?'On a correct prediction, a':'A')+' voluntary power '+range+clock(q.s)+' can change this result. The clue does not identify who acted.',b);
       }
     }
     if(['side','same'].includes(what))for(const x of q.targets)
       see(x,what==='same'?'Compare sides':'Read a side',what==='same'?'The report compares the selected players. It does not name either side.':
         'The report concerns a chosen player’s '+(a.s.truth==='accurate'?'actual':'apparent')+' side.');
     if(what==='shield')for(const b of guards)if(['direct','all'].includes(b.s.value)&&b.targets.some(x=>q.targets.includes(x)))
       see(b.i,'Detect a shield','The check can detect protection on a watched player. It does not identify the protector.',b);
     if(what==='tip')for(const t of tips)if(q.targets.includes(t.i))
       see(t.i,'Detect a tip','Only if this player actually submits a verified tip. The check does not reveal the allegation.',t.via);
     if(what==='investigated')for(const b of op('report'))for(const x of b.rec)if(q.targets.includes(x)&&b.p.event!=='final')
       see(x,'Report received','If watched, this recipient can register as having received a result. Its contents stay private.');
     if(what==='inherited'){
       const eligible=new Set(all.filter(x=>deal[x].links?.some(d=>d.step?.op==='report'&&!['decision','attempt','inherited'].includes(d.what))));
       for(const b of op('report'))if(b.query&&!['decision','attempt','inherited'].includes(b.query.s.what)&&
         !['first_other_death','first_elimination','after_elimination','final'].includes(b.p.event))
           for(const x of b.rec)eligible.add(x);
       for(const x of eligible)if(side(x)==='good')see(x,'Inherit a clue','A fallen Good player’s last delivered clue can pass on. It may be misleading.');
     }
     if(what==='leader')for(const x of all)if(deal[x].leader)
       see(x,'Leader present','The check only says whether a leader is on the mission. It does not say who.');
     if(['fail','record','repeat_fail','tally','shared_evil','evil_approval'].includes(what)){
       for(const x of all)if(side(x)==='evil'&&(what!=='fail'||q.targets.includes(x))){
         const desc={fail:'A watched player’s original or bonus Fail can count.',record:'A recorded Fail may surface when a player dies.',
           repeat_fail:'The same person must record Fail twice.',shared_evil:'An Evil player must serve on both teams.',evil_approval:'An Evil approval can be detected if a captain loses by one.'};
         if(desc[what])see(x,'Group clue',desc[what]+' This check alone does not reveal a role.');
       }
       for(const b of op('ballot')){
         const v=b.s.value;
         if(what==='tally'&&['clean','bonus'].includes(v))see(b.i,'Audit a tally','A changed total can be detected by comparing it with the original Fail count. The source stays hidden.',b);
         if(['record','repeat_fail'].includes(what)&&v==='conceal')add(b.i,to,'counter','Conceal a Fail','A concealed ballot can evade a check of recorded Fails.',b,a);
       }
     }
     if(what==='cardsharp')for(const b of op('choose'))if(side(b.i)==='good'&&active.some(x=>x.p===b.p)&&b.s.pool!=='past_mission')
       see(b.i,'Targeted by Good','After another player submits Fail, a Good power targeting this seat can reveal its category.',b);
   }
 }
 for(const b of trials)if(b.p.requires?.includes('credible_evidence')){
   for(const a of op('ballot'))if(a.s.value==='bonus')link(a,b,'trigger','Published Fail','A bonus Fail can provide public evidence if the tally is published.');
   for(const a of op('ballot'))if(a.s.value==='clean')link(a,b,'counter','Clear the tally','Publishing zero Fails removes the tally as evidence. Other verified evidence can still open a trial.');
   // A Fail in the published tally is evidence even without a power or a failed mission.
   for(const i of all)if(side(i)==='evil'&&book[seats[i].r].definition.ballot!=='pass_only')
     add(i,b.i,'trigger','Published Fail','A Fail in the public tally allows a trial, even on a passing mission. The ballot stays anonymous.',null,b);
 }
 // Dynamic duties are not powers copied into a character's permanent schema.
 const {marshal,investigator,guard,healer,medic}=duties;
 if(marshal>=0&&rules.marshal)for(const x of others(marshal)){
   if(rules.marshal==='public')add(marshal,x,'intel','Public Marshal','Everyone learns this player is Good and cannot be the Good leader.',null,null,true);
   add(marshal,x,'effect','Marshal nomination','Once after a mission, the Marshal may put an eligible player forward for the captain vote.');
 }
 if(rules.scan&&investigator>=0)for(const x of others(investigator))
   add(x,investigator,'intel','Investigate each mission','One apparent side check per mission. The target may be outside the crew. This private report alone is not trial evidence.');
 if(rules.hunt){
   for(const i of all)if(side(i)==='evil')for(const x of others(i)){
     if(side(x)==='evil')add(i,x,'intel','Known pack member','Members privately learn their pack at the deal.',null,null,true);
     else add(i,x,'effect','Pack strike','A rotating speaker selects one non-pack member on the crew. Every living pack member must agree.'+(rules.packRest?' A proposal costs the next hunt.':'')+(rules.salem?' Advance disclosure can protect this player.':''));
   }
   if(guard>=0)for(const x of others(guard))add(guard,x,'counter','Night guard','Give another player one direct shield. The same player cannot be chosen on consecutive nights.');
   if(healer>=0)for(const x of others(healer)){
     if(rules.nightRescue&&side(x)==='good')add(healer,x,'counter','Night rescue','The healer sees an authorized hunt target and may spend one rescue to cancel the strike.');
     if(rules.healerStrike)add(healer,x,'effect','Healer strike','The healer may make one independent direct attack against another player.');
   }
 }
 if(rules.health==='wounds'){
   if(medic>=0)for(const x of others(medic))add(medic,x,'counter','Field treatment','One compatible injury on another living player per mission. They can rejoin future crews when all wounds are clear.');
   for(const a of op('heal'))targets(a,'counter','Treat a wound','Only compatible injuries can be treated. Natural recovery follows the wound’s own timer.');
 }
 return edges;
}
