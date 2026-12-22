// Keep timing and audience in the caller. The same rule text feeds the short card,
// the editor summary and the individual flowchart node.
function gStepDetail(s,set=({team:'the mission team',living:'all living players',targets:'the selection'})[s.set]||'“'+s.set+'”'){
  const player='the first player in '+set;
  const charges=(s.amount||1)+' charge'+(s.amount>1?'s':'');
  switch(s.op){
    case 'heal':return {title:'Treat one injury in '+set,lines:['Wounds only',s.treatment==='any'?'Any treatment':s.treatment,'Maximum severity '+s.severity]};
    case 'resource': {
      if(s.value==='copy')return {title:'Copy one use from '+player,
        lines:['Choose another living player','Draw one unused, limited action without a shared pool or copy step','The owner keeps it. Your copy cannot be recharged','Wait for its next eligible trigger']};
      const move={
        steal:'Steal an unused action from '+player,
        inherit:'Inherit an unused action from '+(s.set==='victims'?'a fallen player':player),
        take:'Take '+charges+' from '+player,
        give:'Give '+charges+' to '+player,
        recover:'Recover '+charges+' on another spent power',
        spend:'Spend '+charges+' from another limited power'
      }[s.value];
      const lines=['steal','inherit'].includes(s.value)?['Draw one unused action with a finite, unshared limit','The former owner loses access','Wait for the next matching trigger']:
        ['give','take'].includes(s.value)?['Move uses between limited, unshared powers','The recipient can exceed their starting allowance']:
        s.value==='spend'?['Pay from an unshared power before continuing']:['Restore spent uses on an unshared power only'];
      return {title:move||'Move a resource',lines};
    }
    case 'victory':
      return s.value==='personal'?{title:'Claim a personal win',lines:['Private until the end','Team results are unaffected']}:
        {title:'Claim victory for '+(s.value==='opponent'?'the opposing team':'your team'),
         lines:['Private until the end','Leader results take priority','Opposing claims cancel. Otherwise this beats the mission score']};
    case 'ratify':return {title:'Accept or reject the proposed team',lines:['Accept to continue','Reject to spend a proposal']};
    case 'recast':return {title:'Call a new ballot for '+set,lines:['Each selected mission member votes again once','Forced ballots stay locked']};
    case 'ward':return {title:'Restrict who can target you',lines:['From proposal through reveal, only players serving with you can select you','Trials and final shots are unaffected']};
  }
}

function gUnlockText({atLeast,track}){
  const unit=({successes:'successful mission',failures:'failed mission',opponent_wins:'opposing mission win'})[track];
  return atLeast+' '+unit+(atLeast===1?'':'s');
}
// Human-readable projection of executable powers. Works for a single draft or a full list.
function gDescribePower(p) {
  const c=V2Catalog;
  const human=v=>String(v??'').replaceAll('_',' ');
  const label=(step,k)=>c.ops[step.op]?.fields[k]?.options?.[step[k]]||human(step[k]);
  const lower=v=>v?v[0].toLowerCase()+v.slice(1):'';
  const schedule=p.event==='deal'?'At the deal':c.events?.[p.event]||human(p.event);
  const range=p.from===1&&p.through===5?'':p.from===p.through?'round '+p.from:'rounds '+p.from+'–'+p.through;
  const seat=({any:'any seat',on:'on the mission',off:'off the mission'})[p.seat];
  const uses=p.limit?.uses;
  const limit=uses==='each_event'?'each time':uses===1?'once':uses===2?'twice':uses+' times';
  const g=p.unlock;
  const intro=[schedule,range,p.event?.includes('mission')||['team_proposed','ballots_locked'].includes(p.event)?seat:'',limit,
   g?'after '+gUnlockText(g):'',
   p.curve?'Chance · '+p.curve.mode+' · '+p.curve.values.join('% → ')+'%':'',
   p.limit?.skipRounds?'skip '+p.limit.skipRounds+' round'+(p.limit.skipRounds===1?'':'s')+' between uses':'',
   p.ballot==='must_fail'?'must Fail':p.ballot==='must_pass'?'must Pass':''].filter(Boolean).join(' · ');
  const audience=s=>s.audience==='role'?'the '+human(s.role):({holder:'you',owner:'you',targets:'the chosen players',table:'everyone',living:'all living players',team:'the mission team',good:'Good',evil:'Evil'})[s.audience]||lower(label(s,'audience'));
  function summarize(steps,depth=0){
    if(depth>9)return '';
    return (steps||[]).map(s=>{
      const timing=!s.when||s.when==='now'?'':s.when==='round'?'At the round '+s.round+' reveal, ':({reveal:'At this reveal, ',next:'At the next played mission reveal, ',after_tips:'After tips, ',commit_next:'On the next mission, '})[s.when]||'';
      const visibility=s.audience==='table'?'publicly':'privately';
      let summary;
      switch(s.op) {
       case 'choose': {
        let pool=lower(label(s,'pool'));const count=s.min&&s.min<s.count?s.min+'–'+s.count:s.count;
        if(count===1)pool=pool.replace('players','player').replace('members','member').replace('missions','mission').replace('suspects','suspect').replace('others','other player');
        summary=(s.pool==='attacker'?'Select your attacker':'Choose '+count+' '+pool)+(s.draw?' from a random shortlist of up to '+s.draw:'');break;
       }
       case 'observe': {
        const set=s.scope==='targets'?'the chosen players':lower(label(s,'scope'));
        summary=s.what==='action'?(s.aggregate==='count'?'Count voluntary power users among '+set:s.aggregate==='categories'?'Check power categories used by '+set:'Check whether anyone among '+set+' chose a power'):'Check '+lower(label(s,'what'));break;
       }
       case 'report':summary='Send the saved result '+visibility+' to '+audience(s);break;
       case 'notify':summary='Send '+(s.value==='message'?'“'+s.message+'”':lower(label(s,'value')))+' to '+audience(s);break;
       case 'decision':summary='Ask '+audience(s)+(s.showTargets?' about the selected names':'')+' “'+s.prompt+'” ('+lower(label(s,'rule'))+(s.rule==='threshold'?' of '+s.threshold:'')+')';break;
       case 'condition':summary='Check '+human(s.value)+' against '+lower(label(s,'source'));break;
       case 'pair':summary='Add a random opponent of the chosen player, excluding the ability owner';break;
       case 'prevent':summary='Block '+lower(label(s,'value'));break;
       case 'strike':summary='Attempt a strike on the selected target'+(s.shields===2?' requiring two shields to block':'')+(s.wound?'. In Wounds mode · '+c.woundText(s.wound):'');break;
       case 'redirect':summary='After the target’s shield, draw one living escort and check that escort’s shield';break;
       case 'trial':summary='Open a trial with private ballots';break;
       case 'ballot':case 'mask':summary=label(s,'value');break;
       case 'mark':summary='Remember '+lower(label(s,'value'));break;
       case 'bet':summary='Predict exactly '+s.count+' Fail ballot'+(s.count===1?'':'s');break;
       default:{
        const detail=gStepDetail(s);
        summary=detail?[detail.title,...detail.lines].join('. '):c.ops[s.op]?.description||human(s.op);
       }
      }
      if(s.truth&&s.truth!=='accurate')summary+=' ('+lower(label(s,'truth'))+(s.truth==='possibly_inverted'?', '+s.chance+'%':'')+')';
      let line=timing+(timing?lower(summary):summary);
      if(!/[.!?]$/.test(line))line+='.';
      if(s.op==='notify'&&s.value==='death_bell')line+=' The bell alone cannot open a trial.';
      else if(s.evidence&&s.evidence!=='none')line+=' Evidence requires '+lower(label(s,'evidence'))+'.';
      if(s.yes?.length)line+=' If '+(s.yesLabel?'“'+s.yesLabel+'”':'true')+', '+lower(summarize(s.yes,depth+1));
      if(s.no?.length)line+=' If '+(s.noLabel?'“'+s.noLabel+'”':'false')+', '+lower(summarize(s.no,depth+1));
      return line;
    }).join(' ');
  }
  return intro+'. '+(summarize(p.steps)||'Add a step to define the effect.');
}
function gDescribe(p){return Array.isArray(p)?p.map(gDescribePower).join(' '):gDescribePower(p)}
if(Object.isExtensible(V2Catalog))V2Catalog.describe=gDescribePower;

// A short card caption built from the current steps. Include what is observed
// separately from when the result actually reaches the audience.
function gDescribeCard(powers){
 const p=powers.find(r=>r.event!=='deal')||powers[0];
 if(!p?.steps?.length)return '';
 const c=V2Catalog;
 const clean=s=>String(s??'').replaceAll('_',' ');
 const lower=s=>s?s[0].toLowerCase()+s.slice(1):'';
 const label=(s,k)=>c.ops[s.op]?.fields[k]?.options?.[s[k]]||clean(s[k]);
 const timing=s=>({now:'',reveal:' at this reveal',next:' at the next reveal',round:' in round '+s.round,commit_next:' on the next mission',after_tips:' after tips'})[s.when]||'';
 const audience=s=>({holder:'you',owner:'you',targets:'the targets',table:'everyone',living:'living players',team:'the mission team',good:'Good',evil:'Evil',role:clean(s.role)})[s.audience]||lower(label(s,'audience'));
 const start=({captain_elected:'When elected captain, ',team_proposed:'When a team is proposed, ',ballots_locked:'Before the tally, '})[p.event]||
   (p.event==='deal'?'At the deal, ':p.event==='final'?'In the final, ':p.from===p.through?'In round '+p.from+', ':p.from!==1||p.through!==5?'In rounds '+p.from+'–'+p.through+', ':'');
 const steps=p.steps,parts=[];
 for(const s of steps){
   if(s.op==='choose'){
     const n=s.min&&s.min<s.count?s.min+'–'+s.count:s.count;
     let pool=lower(label(s,'pool'));
     if(n===1)pool=pool.replace('players','player').replace('members','member').replace('missions','mission').replace('suspects','suspect').replace('others','other player');
     parts.push((s.pool==='attacker'?'Select your attacker':'Choose '+n+' '+pool)+(s.draw?' from up to '+s.draw+' random options':''));
   }else if(s.op==='observe'){
     const check=s.what==='action'?({any:'Check for power use',count:'Count power users',categories:'Check power categories'})[s.aggregate]+({targets:'',team:' on the team',opposing:' by opponents',good:' by Good',evil:' by Evil',all:' at the table'})[s.scope]:'Check '+lower(label(s,'what'));
     parts.push(check+timing(s));
   }else if(s.op==='report'){
     parts.push((s.audience==='holder'?'Receive the answer privately':'Report to '+audience(s))+timing(s));
   }else if(s.op==='notify'){
     parts.push('Send '+lower(label(s,'value'))+' to '+audience(s)+timing(s));
   }else if(s.op==='decision'){
     parts.push('Ask '+audience(s)+(s.showTargets?' about the selected names':'')+' “'+s.prompt+'”'+timing(s));
   }else if(s.op==='condition'){
     parts.push('Branch on '+lower(label(s,'source'))+timing(s));
   }else{
     const detail=gStepDetail(s);
     parts.push((detail?.title||(s.op==='strike'&&s.shields===2?'Strike through a single shield':c.ops[s.op]?.label)||clean(s.op))+timing(s));
   }
   if(parts.length===3)break;
 }
 if(start)parts[0]=start+lower(parts[0]);
 if(p.unlock)parts[0]='After '+gUnlockText(p.unlock)+', '+lower(parts[0]);
 let caption=parts.map(s=>s+(/[.!?]$/.test(s)?'':'.')).join(' ');
 if(caption.length>150)caption=caption.slice(0,147).replace(/\s+\S*$/,'')+'…';
 return caption;
}
