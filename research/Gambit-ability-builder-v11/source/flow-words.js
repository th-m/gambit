// Project ability definitions into plain text. The renderer owns escaping,
// layout, and traversal of the two child lists on a decision or condition.
const gFlowWords=(()=>{
 const human=s=>String(s??'').replaceAll('_',' ');
 const lower=s=>s.charAt(0).toLowerCase()+s.slice(1);
 const join=(...parts)=>parts.filter(Boolean).join(' · ');
 const count=(n,noun)=>n+' '+noun+(n===1?'':'s');
 const quoted=s=>'“'+(s||'unnamed')+'”';
 const named=(s,k)=>V2Catalog.ops[s.op]?.fields[k]?.options?.[s[k]]??human(s[k]);
 const group=s=>({owner:'the owner',holder:'the owner',team:'the mission team',living:'all living players',
   victims:'the newly eliminated players',respondent:'the respondent',acceptedPlayers:'those who accepted',refusedPlayers:'those who refused'})[s.set]||quoted(s.set);
 const goals={survive:'survive',served_on_pass:'serve on a passing mission',served_on_failure:'serve on a failed mission',
   leader_died:'a leader dies',other_survivor_exists:'another player survives',all_other_survivors_charmed:'charm all other survivors',
   sole_survivor:'be the only survivor',elected_captain:'be elected captain',enemy_leader_dead:'the opposing leader dies',own_leader_alive:'your leader survives'};
 const goal=def=>(def.goal?.allOf||[]).map(k=>goals[k]||human(k)).join(' + ');
 function audience(s){
   if(s.audience==='targets')return group(s);
   if(s.audience==='role'){
     const role=typeof roles==='undefined'?null:roles.find(r=>r.id===s.role);
     return role?.name||human(s.role).replaceAll('-',' ');
   }
   return ({owner:'you',holder:'you',table:'the table',good:'living Good players',evil:'living Evil players',team:'the mission team',heir:'the saved heir'})[s.audience]||lower(named(s,'audience'));
 }
 function identity(def){
   const side=({good:'Good',evil:'Evil',either:'Either side'})[def.alignment]||human(def.alignment);
   const vote=({pass_only:'Pass only',pass_or_fail:'Pass or Fail',by_assigned_side:'Ballot follows side'})[def.ballot];
   const id=def.identity,knowledge=def.knowledge;
   const lines=[join(side,vote,id?.copies==='repeatable'&&'Repeatable')];
   if(id?.slot==='character_or_office')lines.push(id.reveal==='on_successful_pardon'?'Office revealed on a successful pardon':'Office revealed on use');
   const own={own_role:'role',own_side:'side',own_leadership:'leadership status'};
   if(knowledge?.atDeal?.length)lines.push('At the deal · Your '+knowledge.atDeal.map(k=>own[k]||human(k)).join(', '));
   if(knowledge?.evilAllies==='if_evil_primary')lines.push('As an Evil primary, you know visible Evil allies');
   else if(def.alignment!=='good')lines.push('No opening list of Evil allies');
   if(knowledge?.hiddenFromAllies)lines.push('As an Evil primary, you are hidden from your allies’ opening lists');
   if(goal(def))lines.push('Personal goal · '+goal(def));
   if(!def.powers?.length)lines.push('No special powers');
   return {title:def.name||'Untitled character',lines};
 }
 const requirements={
   another_round_remaining:'Another round must remain',before_final_shots:'Before final shots',credible_evidence:'Credible evidence required',
   evil_trails:'Evil must be behind',final_shot_available:'Final shot still available',holder_is_not_leader:'You are not the leader',
   judge_has_priority:'Judge goes first',mission_shot_enabled:'Host allows mission shots',own_leader_random:'Your leader was drawn at random',
   prior_mission:'A mission has been played',round_1_or_2:'Rounds 1–2',round_1_to_4:'Rounds 1–4',spend_only_on_success:'Spend only on success',
   submit_fail:'Submit a Fail',target_alive:'Target still alive',trial_slot_available:'Trial slot open',warrant_active:'Active warrant'
 };
 function power(p){
   const {uses,skipRounds,sharedPool}=p.limit||{};
   const title=({next_mission_commit:'Next mission commitment',second_mission_reveal:'Second played mission reveal',
     captain_elected:'When you are elected captain',team_proposed:'After a team is proposed',ballots_locked:'After ballots lock, before the tally'})[p.event]||V2Catalog.events[p.event]||human(p.event);
   const kind=({action:'Chosen action',start_information:'Starting clue',passive_information:'Automatic report',passive_modifier:'Passive effect',reaction:'Reaction'})[p.kind];
   const mission=p.event?.includes('mission')||['team_proposed','ballots_locked'].includes(p.event);
   const seat=({on:'On the team',off:'Off the team',any:mission?'Any seat':''})[p.seat];
   const rounds=p.event==='deal'||(!mission&&p.from===1&&p.through===5)?'':p.from===p.through?'Round '+p.from:'Rounds '+p.from+'–'+p.through;
   const times=({1:'Once',2:'Twice',each_event:'Every trigger'})[uses]||(uses?count(uses,'use'):'');
   const pool=({one_shot:'One shared shot',assassin_host_setting:'Shots follow the host’s Assassin rule'})[sharedPool];
   const ballot=({must_fail:'Must Fail',must_pass:'Must Pass'})[p.ballot];
   const category=human(p.category);
   const lines=[join(kind,category.charAt(0).toUpperCase()+category.slice(1),p.illegal&&'Illegal'),
     join(seat,rounds,times),join(skipRounds&&'Skip '+count(skipRounds,'round')+' between uses',pool)];
   if(p.curve)lines.push('Success · '+p.curve.mode+' · '+p.curve.values.join('% → ')+'%');
   if(p.unlock)lines.push('Unlock after '+gUnlockText(p.unlock));
   const checks=(p.requires||[]).filter(k=>!(k==='submit_fail'&&p.ballot==='must_fail')).map(k=>requirements[k]||human(k));
   if(checks.length)lines.push(join(...checks));
   lines.push(ballot);
   return {title,lines:lines.filter(Boolean)};
 }
 function schedule(s,p){
   if(s.when==='round')return 'Round '+s.round+' reveal';
   if(s.when&&s.when!=='now')return named(s,'when');
   // An immediate observation begun at commitment must wait for locked actions.
   if(s.op==='observe'&&['mission_commit','next_mission_commit'].includes(p?.event)&&V2Catalog.fact(s.what,'r'))return 'This mission reveal';
   return '';
 }
 function evidence(s,p){
   if(s.op==='notify'&&s.value==='death_bell')return 'The bell alone cannot open a trial';
   if(!s.evidence||s.evidence==='none')return '';
   // A forged notification can prove delivery. A distorted report proves nothing.
   if(s.op==='notify'){
     if(s.evidence==='public'&&s.audience==='table'&&p?.illegal)return 'Public evidence';
     if(s.evidence!=='recipient'||(!p?.illegal&&s.value!=='survived'))return '';
   }else{
     if(['altered','possibly_inverted','decoy'].includes(s.truth))return 'Unverified report';
     if(s.evidence==='public')return 'Public evidence if verified';
   }
   const proof=({recipient:s.op==='notify'?'Receipt proves delivery':'Verified receipt',positive_result:'Verified yes gives evidence',
     confirmed_fail:'Evidence of a verified Fail',confirmed_fail_or_activity:'Evidence of a verified Fail or action',confirmed_active_investigation:'Evidence of an active investigation'})[s.evidence];
   return join(proof,s.evidenceDelay&&'Wait '+count(s.evidenceDelay,'round'),count(s.evidenceLife||1,'round'),count(s.evidenceUses||1,'use'),
     s.transfer&&s.transfer!=='none'&&'Transfer to '+lower(named(s,'transfer')),s.purpose&&s.purpose!=='both'&&named(s,'purpose'));
 }
 function step(s,p){
   const op=s.op,set=group(s),save=s.save?'Save as '+quoted(s.save):'';
   const lines=[schedule(s,p)];
   let title=V2Catalog.ops[op]?.label||human(op),yes,no;
   switch(op){
    case 'choose':{
      const n=s.min&&s.min<s.count?s.min+'–'+s.count:s.count;
      let pool=lower(named(s,'pool'));
      if(n===1)pool=pool.replace('players','player').replace('members','member').replace('suspects','suspect').replace('missions','mission').replace('others','other player');
      if(['other_including_dead','victim','any_living'].includes(s.pool)){
        pool=({other_including_dead:'other player',victim:'newly eliminated player',any_living:'living player'})[s.pool]+(n===1?'':'s');
        if(s.pool==='other_including_dead')lines.push('Eliminated players qualify');
        if(s.pool==='any_living')lines.push('You may choose yourself');
      }
      title=s.pool==='attacker'?'Select the attacker':s.pool==='warrant_target'?'Use the warrant target':'Choose '+n+' '+pool;
      if(s.draw)lines.push('Random shortlist · up to '+count(s.draw,'option'));
      lines.push(save);
      break;
    }
    case 'pair':
      title='Draw from the opposite team';
      lines.push('Match the first player in '+set,'Exclude the ability owner','Leaders and eliminated players qualify',save);
      break;
    case 'observe':{
      title=named(s,'what');
      if(s.what==='action'){
        const scope=s.scope==='targets'?set:({team:'the rest of the mission team',opposing:'the opposing team',all:'everyone else',good:'other Good players',evil:'other Evil players'})[s.scope];
        title=({count:'Count voluntary power users',categories:'List power categories used',any:'Did anyone use a voluntary power?'})[s.aggregate]||title;
        lines.push('Watch '+scope);
      }else if(V2Catalog.fact(s.what,'t')||(s.what==='record'&&s.scope==='targets')){
        lines.push('Check '+set);
      }else if(s.what==='mixed')lines.push('Draw two others and shuffle the names');
      else if(s.what==='leader')title='Is a leader on this mission?';
      else if(s.what==='record')lines.push('Check the eliminated players');
      else if(s.what==='sealed')lines.push('Use the mission stored with the heir');
      else if(s.what==='visible_evil')lines.push('Exclude hidden players');
      else if(s.what==='seer_options')lines.push('Include any decoy candidates');
      else if(s.what==='wager')lines.push('Only if correct · Report 0, 1 or 2+');
      lines.push(save);
      break;
    }
    case 'notify':case 'report':{
      title=op==='report'?'Report '+quoted(s.value):s.value==='message'?'Send a message':named(s,'value');
      if(op==='notify'&&s.value==='message')lines.push(quoted(s.message));
      if(op==='report'&&s.when==='now')lines.push('Deliver immediately');
      const truth=s.truth==='possibly_inverted'?s.chance+'% chance of inversion':s.truth!=='accurate'&&named(s,'truth');
      const source=s.audience==='holder'?'':s.anonymous===false?'Source shown':'Anonymous';
      lines.push(join(named(s,'channel')+' to '+audience(s),source),truth,evidence(s,p));
      break;
    }
    case 'condition':
      title='Is '+quoted(s.value)+' true?';
      yes='True';no='False';
      lines.push(s.source==='target'?'What the first player in '+set+' knows':named(s,'source'),'Missing result ends the branch');
      break;
    case 'decision':{
      if(s.showTargets)lines.push('Voters see the selected names');
      title=s.prompt||'Accept?';yes=s.yesLabel||'Yes';no=s.noLabel||'No';
      const rule=({threshold:count(s.threshold,'vote')+' for '+quoted(yes)+' required',each:'One branch per answer',
        any:'One vote for '+quoted(yes)+' is enough',all:'Everyone must choose '+quoted(yes),majority:'More than half must choose '+quoted(yes)})[s.rule];
      const solo=s.audience==='owner'&&s.rule==='majority';
      const tie=s.tie==='owner'?'Owner decides':quoted(s.tie==='pass'?yes:no);
      const timeout=s.timeout==='skip'?'Abstain':quoted(s.timeout==='yes'?yes:no);
      lines.push(join(s.audience==='owner'?'You decide':'Ask '+audience(s),!solo&&rule,s.decline&&'May decline'),
        s.visibility==='totals'?'Only totals are public':'Answers visible to '+lower(named(s,'visibility')),
        join(s.rule==='majority'&&!solo&&'Tie · '+tie,'Timeout · '+timeout),save);
      if(s.decline||s.timeout==='skip'){
        if(s.rule==='each')lines.push('Abstentions follow neither path');
        else if(s.missing==='expire')lines.push('If everyone abstains, the branch ends');
        else if(s.missing==='skip')lines.push('If everyone abstains, skip this decision');
        else if(s.missing==='refund')lines.push('If everyone abstains, end the branch and refund the use');
      }
      break;
    }
    case 'strike':
      title='Attempt to eliminate '+set;
      lines.push(p?.event==='mission_commit'||p?.event==='next_mission_commit'?'Resolve at reveal unless blocked':'Protection can block the strike');
      if(s.wound)lines.push('Wounds mode · '+V2Catalog.woundText(s.wound));
      if(s.shields===2)lines.push('Blocking requires two shields on the same player');
      break;
    case 'prevent':
      title='Block '+lower(named(s,'value'));
      if(s.value!=='hit')lines.push('Protect '+set);
      if(s.value==='margin')lines.push('One vote beyond a majority still convicts','Multiple defenses do not stack');
      break;
    case 'redirect':title='Guard '+set;lines.push('Check the target’s shield first','Draw one living escort and check their shield','No second transfer');break;
    case 'ballot':title=named(s,'value');break;
    case 'mask':
      title=s.value==='hide'?'Hide from the Seer at the deal':named(s,'value');
      if(['invert','protect'].includes(s.value))lines.push('Apply to '+set);
      break;
    case 'mark':title=named(s,'value')+' · '+set;break;
    case 'bet':title='Exactly '+count(s.count,'original Fail card')+' or another total?';break;
    case 'trial':title='Accuse '+set;lines.push('Private ballots · Majority of living players','Accused players may vote for themselves');break;
    case 'delay':title='Resume after one played mission';lines.push('No next mission means the case expires');break;
    case 'nominate':title='Next captain vote · First player in '+set;break;
    case 'forecast':title='Pass, Fail or Decline?';lines.push('Ask the first player in '+set,'Announce prediction and check at reveal');break;
    default:{
      const detail=gStepDetail(s,set);
      if(detail){title=detail.title;lines.push(...detail.lines)}
    }
   }
   if(['next','round','commit_next'].includes(s.when)){
     lines.push(join(s.missed==='next'?'Wait if skipped':s.missed==='notify'?'Report a skipped mission and stop':'Expire if skipped',s.endgame==='resolve'?'Resolve in final':'Expire at game end'));
   }
   if(s.missing&&s.missing!=='expire')lines.push('If unavailable · '+named(s,'missing'));
   return {title,lines:lines.filter(Boolean),...(yes?{yes,no}:{})};
 }
 return {power,step,identity,goal};
})();
