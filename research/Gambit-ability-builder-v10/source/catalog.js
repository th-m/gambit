// Ability format v2. This palette is shared by the editor, data migration and
// schema generator. Display names and portraits never determine behavior.
const V2Catalog = (() => {
 const o=(label,options,def=Object.keys(options)[0],when)=>({label,options,default:def,when});
 const n=(label,value,min,max,when)=>({label,default:value,min,max,when});
 const t=(label,value,maxLength=48,when)=>({label,default:value,maxLength,when});
 const flag=(label,value=false,when)=>({label,default:value,when});
 const copy=v=>JSON.parse(JSON.stringify(v));
 const events={team_proposed:'Team proposed · after election',captain_elected:'You are elected captain',ballots_locked:'Mission ballots locked · before tally',mission_commit:'Mission commitment',mission_reveal:'Mission reveal',deal:'At the deal',next_mission_commit:'Following mission',failed_mission_reveal:'Failed mission reveal',second_mission_reveal:'Second played mission',final:'Final round',self_death:'When you die',first_other_death:'First death of another player',first_elimination:'First elimination',after_elimination:'After elimination',unblocked_mission_strike:'Unblocked strike',first_direct_scan:'First direct scan',first_captain_loss_by_one:'Captain loses by one',before_captain_vote:'Before captain vote',after_signals:'After signals',trial_open:'Trial opens',trial_vote:'Trial vote'};
 const pools={wounded:'Living wounded players',wounded_other:'Other wounded players',attacker:'Attacker of this strike',other_living:'Other living players',any_living:'Living players including you',other_including_dead:'Others including eliminated',other_mission_member:'Other mission members',mission_member:'Mission members',other_living_mission_member:'Other living mission members',other_uncharmed_living:'Other uncharmed players',other_suspect:'Other suspects',victim:'Just eliminated',past_mission:'Past missions',warrant_target:'Warrant target'};
 const audiences={owner:'Ability owner',targets:'Chosen players',team:'Mission team',living:'All living players',others:'All other living players',role:'A character',good:'Good team',evil:'Evil team'};
 const notices={holder:'Ability owner',targets:'Chosen players',team:'Mission team',living:'All living players',others:'All other living players',role:'A character',good:'Good team',evil:'Evil team',table:'Whole table',heir:'Saved heir',random_living_good:'A random living Good player'};
 const whenOptions={now:'Immediately',reveal:'This mission reveal',next:'Next played mission reveal',round:'Specific round reveal',commit_next:'Next mission commitment',after_tips:'After anonymous tips'};
 const delay={
   when:o('Timing',whenOptions),
   round:n('Round',4,1,10,{when:'round'}),
   missed:o('If no mission',{expire:'Expire',next:'Wait for a mission',notify:'Report no mission'},'next',{when:['round','next','commit_next']}),
   endgame:o('At game end',{expire:'Expire',resolve:'Resolve at the final' },'expire',{when:['round','next','commit_next']})
 };
 const fallback={missing:o('If unavailable',{expire:'End this branch',skip:'Skip this step',retarget:'Choose another target',refund:'Refund the use',heir:'Pass to heir'})};
 const role=t('Character ID','judge',64,{audience:'role'});
 const set=t('Players from','targets');
 const pickSets={targets:'Chosen players',team:'Mission team',opposing:'Opposing side',all:'Entire table',good:'Good players',evil:'Evil players'};
 const area=o('Observe',pickSets);
 // One row per observation: label, then facts read by the engine, validator and diagrams.
 // m needs a mission · r waits for the reveal when begun at commitment · t reads a saved group
 const observed={
   action:['Voluntary power use','mr'],shield:['Shield received','mrt'],leader:['Contains a leader','m'],side:['Apparent side','mt'],same:['Same apparent side','mt'],activity_by_side:['Activity on each side','mr'],attempt:['Inspection attempt',''],investigated:['Investigation result received','mrt'],tamper:['Blocked report distortion','mrt'],tip:['Sent a verified tip','mt'],
   mixed:['One Good and one Evil player',''],leader_name:['Own leader’s name',''],visible_evil:['Visible Evil players',''],seer_options:['Possible Seers',''],
   shared_evil:['Evil in both first teams','m'],repeat_fail:['Same recorded Fail twice','m'],tally:['Original vs public Fail totals','t'],evil_approval:['Evil voted to approve',''],fail:['Original or bonus Fail','mrt'],record:['Recorded Fail in history',''],unused:['Unused action at elimination',''],inherited:['Last fallen investigator report',''],sealed:['Original Fail on sealed mission',''],cardsharp:['Good categories targeting you after another Fail','mr'],wager:['Check wager and count active teammates','mr']
 };
 const fact=(what,f)=>!!observed[what]?.[1].includes(f);
 const observations=Object.fromEntries(Object.entries(observed).map(([k,v])=>[k,v[0]]));
 const info={
   audience:o('Who learns',notices),role,set,anonymous:flag('Hide the source',true),
   channel:o('Delivery',{private_report:'Private message',public_notice:'Public announcement',glow_and_message:'Glow and message',vibrate_or_beep_and_message:'Buzz or beep and message',bell:'Bell',pulse:'Pulse',knock:'Knock'}),
   truth:o('Accuracy',{accurate:'Accurate',apparent:'Apparent',inherited:'As received',possibly_inverted:'Sometimes inverted',altered:'Inverted',decoy:'Decoy'}),
   chance:n('Chance of inversion (%)',50,0,100,{truth:'possibly_inverted'})
 };
 const proof={evidence:o('Credible evidence',{none:'None',positive_result:'Verified activity',recipient:'Receiving the signal',public:'Public evidence',confirmed_fail:'Verified Fail',confirmed_fail_or_activity:'Verified Fail or activity',confirmed_active_investigation:'Active investigation'})};
 const ops={};
 const add=(key,label,group,description,fields={},branches)=>{ops[key]={label,group,description,fields,...(branches?{branches}:{})}};
 const control='Players and decisions', observe='Intelligence', influence='Mission and conflict', court='Court and evidence';
 add('choose','Choose players',control,'Select distinct players or one past mission and remember the selection.',{
   pool:o('Eligible players',pools,'other_living'),count:n('How many',2,1,10),min:n('Minimum · 0 means all',0,0,10),save:t('Remember as','targets'),...fallback});
 add('observe','Observe activity',observe,'Check an event and remember one result. An observation stays private until a report is sent.',{
   what:o('What to check',observations),scope:area,set:{...set,when:{scope:'targets'}},
   aggregate:o('Result',{any:'Any activity',count:'Number of players',categories:'Power categories'},'any',{what:'action'}),
   save:t('Remember as','found'),...delay,...fallback});
 add('report','Deliver a report',observe,'Share a remembered result with a specific audience.',{
   value:t('Result from','found'),...info,...proof,...delay,...fallback});
 add('notify','Send a signal',observe,'Deliver a private or public cue, including a message, a glow or a sound.',{
   value:o('Signal',{message:'Custom message',tracked:'Tracking buzz',trust_note:'Trust note',warrant_warning:'Warrant',death_bell:'Death bell',suspected_by_fallen_player:'Last suspicion',charmed:'Charm',survived:'Survived a strike'}),
   message:t('Message','You have a message.',180,{value:'message'}),...info,audience:o('Who learns',notices,'targets'),...proof,...delay,...fallback});
 add('pair','Add a random opponent',control,'Draw from the first target’s opposing side. Exclude the ability owner. Leaders and eliminated players qualify.',{set,save:t('Remember as','pair')});
 add('condition','Check a condition',control,'Branch on a saved result or the information that reached a player.',{
   value:t('Result from','found'),source:o('Information source',{actual:'What happened',public:'What the table knows',owner:'What the owner knows',target:'What a target knows'}),set:{...set,when:{source:'target'}},...delay},{yes:'If true',no:'Otherwise'});
 add('decision','Request a decision',control,'Let an individual or group choose how to proceed.',{
   prompt:t('Question','Do you agree?',160), audience:o('Who answers',audiences),role,set:{...set,when:{audience:'targets'}},
   yesLabel:t('Yes choice','Accept',42),noLabel:t('No choice','Refuse',42),decline:flag('Allow declining'),
   rule:o('Combine answers',{majority:'Majority',each:'Individually',any:'Any yes',all:'Unanimous',threshold:'Fixed number'}),
   threshold:n('Votes required',2,1,10,{rule:'threshold'}),save:t('Remember as','accepted'),
   visibility:o('Answers visible to',{private:'Respondent only',owner:'Ability owner',public:'Entire table',totals:'Public tally only'}),
   tie:o('Tied vote',{fail:'Proposal fails',pass:'Proposal passes',owner:'Owner decides'}),
   timeout:o('No reply',{skip:'Abstain',yes:'Count as yes',no:'Count as no'}),...delay,...fallback},{yes:'If accepted',no:'If refused'});
 const treatments={medicine:'Medicine',antidote:'Antidote',surgery:'Surgery'};
 add('strike','Strike',influence,'Attack the selected player. A shield or escort can intercept the hit before health rules apply.',{set,...delay,...fallback});
 add('heal','Treat a wound',influence,'Treat one compatible injury from the selected group. An earlier deadline takes priority in automatic play. Available in Wounds only.',{
   set,treatment:o('Treatment',{any:'Any treatment',...treatments}),severity:n('Maximum severity',3,1,3),...delay,...fallback
 });
 add('prevent','Protect',influence,'Prevent an attack or execution.',{
   value:o('Prevent',{direct:'Direct strikes',execution:'Execution',margin:'Execution by a bare majority',hit:'First incoming strike on you',death:'Death-triggered strike',all:'All causes'}),set:{...set,when:{value:['direct','death','all','execution','margin']}},...delay,...fallback});
 add('redirect','Intercept a strike',influence,'A direct strike checks the target’s shield, draws one living escort, then checks the escort’s shield. Only one transfer is possible.',{set,...delay,...fallback});
 add('ballot','Modify a ballot',influence,'Change a ballot or its public record.',{value:o('Change',{bonus:'Add one unattributed Fail',conceal:'Hide your own recorded Fail',clean:'Publish no Fails',force_pass:'Force Pass',force_fail:'Force Fail'})});
 add('mask','Alter appearances',influence,'Change a recorded impression without changing a player’s real alignment.',{
   value:o('Effect',{invert:'Invert apparent alignment',protect:'Block distortion',hide:'Hide from Evil scans at the deal',candidate:'Appear as a possible Seer'}),set:{...set,when:{value:['invert','protect']}}});
 add('mark','Remember a player',control,'Carry a player or a group into a later event.',{
   value:o('Mark',{warrant:'Warrant target',heir:'Heir and mission result',charm:'Charmed players'}),set,...delay,...fallback});
 add('bet','Predict Fail count',observe,'Wager on the number of original Fail cards before the reveal.',{count:n('Exactly this many',1,0,10)});
 add('trial','Open a trial',court,'Hold a trial with private ballots and a majority of living players.',{set});
 add('delay','Postpone a trial',court,'Resume at the next played mission. The case expires if there is no next mission.');
 add('nominate','Nominate a captain',court,'Nominate a player for a future captain vote.',{set});
 add('forecast','Ask for a prediction',control,'Ask the target to predict Pass or Fail or decline, then compare with the mission result.',{set});
 ops.decision.fields.showTargets={...flag('Show the selected names to voters (targets)'),optional:true};
 ops.choose.fields.draw={...n('Random shortlist · 0 for all',0,0,5),optional:true};
 ops.strike.fields.shields={...n('Shields needed to block',1,1,2),optional:true};
 add('ward','Keep your distance',influence,'At the deal, restrict direct targeting of the holder to fellow mission members.');
 add('ratify','Ratify a proposal',control,'When a team is proposed, accept it or reject the proposal before mission actions, spending one proposal.');
 add('recast','Recast ballots',influence,'At ballot lock, selected players submit fresh mission cards before tallying. Forced cards stay fixed.',{set});
 add('victory','Claim victory',control,'Register a secret claim. Leader outcomes take precedence. Opposing team claims cancel. Personal claims do not change the team winner.',{value:o('Who wins',{team:'Your side',opponent:'Opposing side',personal:'You personally'})});
 add('resource','Move abilities or charges',control,'Copy one use, steal or inherit a limited action, or adjust charges. Copies leave the original intact and wait for the next matching trigger. Shared pools are excluded.',{
  value:o('Operation',{steal:'Steal an action',copy:'Copy an action for one use',inherit:'Inherit from the fallen',take:'Take charges',give:'Give charges',recover:'Restore spent charges',spend:'Spend as a cost'}),
  set:{...set,when:{value:['steal','copy','take','give','inherit']}},
  amount:n('Charges',1,1,3,{value:['take','give','recover','spend']}),missing:o('If unavailable',{expire:'End this branch',skip:'Skip this step',refund:'Refund the use'})});
 const qualifies={evidence:['positive_result','recipient','confirmed_fail','confirmed_fail_or_activity','confirmed_active_investigation']};
 for(const id of ['report','notify'])Object.assign(ops[id].fields,{
   evidenceDelay:n('Available after rounds',0,0,4,qualifies),evidenceLife:n('Lasts how many rounds',1,1,5,qualifies),
   transfer:o('Transfer to',{none:'Keep private',any:'Any living player',allies:'Living allies'},'none',qualifies),
   evidenceUses:n('Uses per item',1,1,5,qualifies),
   purpose:o('Permitted use',{tip:'Tip the Judge',nominate:'Nominate a suspect',both:'Tip and nominate'},'both',qualifies)
 });
 // New strikes are explicitly configured. Migrated strikes receive a stored
 // profile once, never a game-wide fallback at runtime.
 function wound(type='persistent'){
   if(type==='fatal')return {type,severity:2,duration:2,treatment:'antidote'};
   if(type==='nonlethal')return {type,severity:1,duration:1,recovery:'either',treatment:'medicine'};
   return {type,severity:2,treatment:'surgery'};
 }
 function prepareInjuries(rows){
   for(const row of rows){
     const def=row.definition||row;
     function visit(steps,slot){
       for(const s of steps){
         if(s.op==='strike'&&!s.wound){
           const type=def.id==='nightbinder'?'fatal':def.id==='gunslinger'&&slot===0?'nonlethal':'persistent';
           s.wound=wound(type);
         }
         if(s.yes)visit(s.yes,slot);
         if(s.no)visit(s.no,slot);
       }
     }
     def.powers.forEach((p,k)=>visit(p.steps,k));
   }
 }
 function probabilities(curve,length){
   if(!curve)return Array(length).fill(100);
   const values=curve.values;
   return Array.from({length},(_,i)=>{
     if(curve.mode==='fixed')return values[0];
     if(curve.mode==='custom')return values[Math.min(i,values.length-1)];
     return Math.round(values[0]+(values[1]-values[0])*i/Math.max(1,length-1));
   });
 }
 function woundText(w){
   if(!w)return '';
   const parts=[w.type+' wound', 'severity '+w.severity];
   if(w.duration)parts.push((w.type==='fatal'?'death':'recovery')+' after '+w.duration+' mission'+(w.duration>1?'s':''));
   parts.push(w.recovery==='natural'?'no early treatment':(w.recovery==='either'?'or ':'')+w.treatment);
   return parts.join(' · ');
 }
 function step(op,overrides={}){
   const meta=ops[op];if(!meta)throw Error('Unknown step.');
   const s=op==='strike'?{op,wound:wound()}:{op};
   for(const [k,f] of Object.entries(meta.fields))if(!f.optional)s[k]=f.default;
   for(const k of Object.keys(meta.branches||{}))s[k]=[];
   return Object.assign(s,overrides);
 }
 function newPower(first=''){
   return {id:'power-'+(globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)),label:'New power',kind:'action',event:'mission_commit',seat:'any',unlock:null,requires:[],targets:[],choices:[],limit:{uses:1,skipRounds:0,sharedPool:null},category:'investigation',ballot:'unchanged',illegal:true,effects:[],from:1,through:5,steps:typeof first==='string'&&Object.hasOwn(ops,first)?[step(first)]:[]};
 }
 const measures={opposing_pair_unlabelled:'mixed', own_leader_name:'leader_name',evil_names_visible_to_seer:'visible_evil',seer_candidates_unlabelled:'seer_options',apparent_side:'side',evil_on_both_teams:'shared_evil',submitted_count_differs_from_public:'tally',tampering_attempted:'tamper',fallen_good_last_clue_with_round:'inherited',original_fail_on_marked_mission:'sealed',any_victim_recorded_fail:'record',same_player_recorded_fail_twice:'repeat_fail',evil_approved_captain:'evil_approval',same_apparent_side:'same',distinct_good_target_categories:'cardsharp',received_investigation_before_late_reports:'investigated',inspection_attempt:'attempt',either_target_shielded:'shield',team_power_count_capped_at_two:'wager',any_victim_had_unused_action:'unused',victim_ever_recorded_fail:'record',leader_in_locked_team:'leader',both_side_activity_excluding_self:'activity_by_side',target_sent_verified_tip:'tip',target_original_or_bonus_fail:'fail'};
 const nameMap={holder_as_seer_candidate:'Appear as a possible Seer',holder_from_seer:'Hide from the Seer',warrant_warning:'Issue warrant',direct:'Strike',first_mission_hit:'Survive a strike',tracked:'Track a pair',either_watched_player_acted:'Watch players',voluntary_user_count:'Count activity',target_action_categories:'Follow activity',any_team_power:'Watch the team',any_opposing_power_at_table:'Watch the opposition',death_bell:'Death bell',living_voters_strict_majority:'Trial',one_execution:'Pardon',same_case_one_mission:'Postpone trial',pass_fail_or_decline:'Request prediction',next_captain_subject_to_vote:'Nominate a captain',trust_note:'Trust note',heir_and_original_fail_presence:'Designate heir',direct_strikes_this_mission:'Protect',one_unattributed_fail:'Add a Fail',publish_zero_fails_preserve_originals:'Override result',own_fail_from_record_only:'Conceal Fail'};
 function convert(p,index=0){
   if(p.steps&&!p.effects?.length)return copy(p);
   const q=copy(p),steps=[],effects=q.effects,v=effects[0].value;
   const append=(op,data)=>steps.push(step(op,data));
   const fields=e=>({audience:e.audience==='target'?'targets':e.audience,channel:e.channel,truth:e.truth,evidence:e.evidence,chance:Math.round(100*(e.distortion?.chance??.5))});
   const target=q.targets[0];
   if(target&&target.method!=='random')append('choose',{pool:target.pool,count:target.max,min:target.min===target.max?0:target.min});
   q.from=p.from||1;
   q.through=q.requires.includes('round_1_or_2')?2:q.requires.includes('round_1_to_4')?4:p.through||5;
   q.requires=q.requires.filter(k=>!['round_1_to_4','round_1_or_2'].includes(k));
   q.id='power-'+(Number(index)+1);
   const when=q.event==='mission_commit'?'reveal':'now';
   for(const e of effects){
     const value=e.value;
     if(e.op==='report'){
       const what=measures[value]||'action';
       const scope=value==='any_team_power'||what==='leader'?'team':value==='any_opposing_power_at_table'?'opposing':!target?'all':'targets';
       const aggregate=value==='target_action_categories'?'categories':value==='voluntary_user_count'?'count':'any';
       if(what==='wager')append('bet');
       append('observe',{what,scope,aggregate,when:e.timing==='next_mission_reveal'?'next':e.timing==='after_tips'?'after_tips':when});
       append('report',fields(e));
     }else if(e.op==='notify'){
       const cue=fields(e);
       if(value==='death_bell')cue.evidence='none';
       if(value==='tracked'){
         append('pair');cue.set='pair';
       }
       if(value==='charmed')append('mark',{value:'charm'});
       if(value==='either_target_acted'){
         append('observe',{when});
         append('condition',{yes:[step('notify',{...cue,value:'message',message:'Someone in this group chose a power.'})]});
       }else append('notify',{...cue,when,value});
     }else if(e.op==='remember'){
       if(value==='warrant_target')append('mark',{value:'warrant'});
       if(value==='heir_and_original_fail_presence')append('mark',{value:'heir',when:'reveal'});
     }else if(e.op==='strike'){
       if(q.choices.includes('pardon'))append('decision',{prompt:'Enforce the warrant?',yesLabel:'Strike',noLabel:'Pardon',yes:[step('strike')]});
       else append('strike');
     }else if(e.op==='redirect')append('redirect');
     else if(value==='direct_strikes_this_mission')append('prevent');
     else if(value==='first_mission_hit')append('prevent',{value:'hit'});
     else if(value==='one_execution')append('prevent',{value:'execution'});
     else if(value==='scan_distortion_this_mission')append('mask',{value:'protect'});
     else if(value==='target_apparent_side_for_scans')append('mask',{value:'invert'});
     else if(value==='holder_as_seer_candidate')append('mask',{value:'candidate'});
     else if(value==='holder_from_seer')append('mask',{value:'hide'});
     else if(value==='own_fail_from_record_only')append('ballot',{value:'conceal'});
     else if(value==='publish_zero_fails_preserve_originals')append('ballot',{value:'clean'});
     else if(value==='one_unattributed_fail')append('ballot',{value:'bonus'});
     else if(e.op==='open_trial')append('trial');
     else if(e.op==='delay')append('delay');
     else if(e.op==='request')append('forecast');
     else if(e.op==='nominate')append('nominate');
     else if(e.op!=='clear'&&e.op!=='compare')throw Error('Unknown legacy effect '+value);
   }
   q.steps=steps;
   q.label=q.event==='final'&&steps.some(s=>s.op==='strike')?'Final strike':nameMap[v]||nameMap[effects.at(-1).value]||observations[measures[v]]||v.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
   return q;
 }
 function schema(v1){
   const s=copy(v1),d=s.definitions,p=d.power;
   s.title='Gambit character catalog v2';
   s.description='A character can have zero or more powers. Each power executes its ordered steps. The legacy arrays targets, effects and choices describe the source for migration only.';
   p.properties.event.enum=Object.keys(events);
   d.milestone.properties.atLeast.maximum=10;
   p.properties.limit.properties.skipRounds.maximum=10;
   const percent={type:'integer',minimum:0,maximum:100};
   const between=(min,max)=>({type:'integer',minimum:min,maximum:max});
   const curveSpec=(modes,min,max)=>({type:'object',additionalProperties:false,required:['mode','values'],
     properties:{mode:{enum:modes},values:{type:'array',items:percent,minItems:min,maxItems:max}}});
   d.curve={description:'Percent chance at each activation. Fixed uses one percentage. Increasing and decreasing interpolate two endpoints over the mission limit. Custom uses one value per played mission and holds the last value if extended.',oneOf:[
     curveSpec(['fixed'],1,1),curveSpec(['increasing','decreasing'],2,2),curveSpec(['custom'],1,10)]};
   p.properties.curve={$ref:'#/definitions/curve'};
   const treatment={enum:Object.keys(treatments)},duration=between(1,10);
   const injury=(type,fields)=>({type:'object',additionalProperties:false,required:['type','severity',...Object.keys(fields)],properties:{type:{const:type},severity:between(1,3),...fields}});
   d.wound={description:'Independent injury applied after defenses in Wounds mode. Timers count subsequent completed missions only.',oneOf:[
     injury('persistent',{treatment}),injury('fatal',{duration:between(1,2),treatment}),
     injury('nonlethal',{recovery:{const:'natural'},duration}),
     injury('nonlethal',{recovery:{const:'treatment'},treatment}),
     injury('nonlethal',{recovery:{const:'either'},duration,treatment})]};

   d.character.properties.knowledge.properties.hiddenFromAllies={type:'boolean',default:false,description:'When this is the primary character, omit its owner from teammates’ starting lists. Independent of what the owner sees.'};
   d.character.properties.goal.anyOf[1].properties.allOf.items.enum.push('sole_survivor','elected_captain','enemy_leader_dead','own_leader_alive');
   s.properties.version={const:2};
   const ref={type:'string',pattern:'^[a-z][a-z0-9-]*$'};
   d.seat={type:'object',additionalProperties:false,required:['side','r','office'],
     description:'A single player. Only the primary character grants starting ally access. Each character or office supplies its own powers and goals. Objectives never grant powers.',
     properties:{
       side:{enum:['good','evil']},r:{...ref,description:'Primary character ID'},
       office:{anyOf:[ref,{type:'null'}],description:'Public office ID, revealed on use'},
       extra:{anyOf:[ref,{type:'null'}],description:'Compatible second secret character ID'},
       objective:{anyOf:[ref,{type:'null'}],description:'Character ID supplying only an additional personal goal'}
     }};
   d.lineup={type:'object',required:['seats','leaders','assassin','trialMode','preset'],additionalProperties:false,properties:{
     seats:{type:'array',minItems:5,maxItems:10,items:{$ref:'#/definitions/seat'}},
     leaders:{type:'object',required:['good','evil'],additionalProperties:false,properties:{good:ref,evil:ref},description:'Primary character ID on each side or random'},
     assassin:{enum:['shared','split','final']},trialMode:{enum:['auto','separate','single']},
     seed:{type:'integer',minimum:0,maximum:4294967295},preset:ref
   }};
   s.properties.lineups={type:'array',items:{$ref:'#/definitions/lineup'},description:'Optional tables using stable IDs from this catalog.'};
   const id={type:'string',pattern:'^[A-Za-z][A-Za-z0-9_.-]{0,63}$'};
   const rules={type:'array',items:{$ref:'#/definitions/step'},maxItems:96};
   d.step={description:'Run the steps in order using named selections and observations. A deferred step pauses the remainder of its branch.',oneOf:[]};
   for(const [name,op] of Object.entries(ops)){
     const x={title:op.label,description:op.description,type:'object',properties:{op:{const:name}},required:['op'],additionalProperties:false};
     for(const [k,f] of Object.entries(op.fields)){
       const y=f.options?{type:'string',enum:Object.keys(f.options)}:typeof f.default==='number'?{type:'integer',minimum:f.min,maximum:f.max}:typeof f.default==='boolean'?{type:'boolean'}:{type:'string',maxLength:f.maxLength};
       x.properties[k]={...y,description:f.label,default:f.default};
       if(k==='save'||k==='set')x.properties[k].pattern='^[A-Za-z][A-Za-z0-9_]{0,47}$';
       if(f.optional)continue;
       if(!f.when)x.required.push(k);
       else{
         const conditions=Object.entries(f.when);
         const properties=Object.fromEntries(conditions.map(([name,value])=>[name,Array.isArray(value)?{enum:value}:{const:value}]));
         (x.allOf??=[]).push({if:{properties,required:Object.keys(properties)},then:{required:[k]}});
       }
     }
     for(const k of Object.keys(op.branches||{})){x.properties[k]=rules;x.required.push(k)}
     if(name==='strike'){x.properties.wound={$ref:'#/definitions/wound'};x.required.push('wound')}
     d.step.oneOf.push(x);
   }
   Object.assign(p.properties,{id,label:{type:'string',minLength:1,maxLength:80},from:{type:'integer',minimum:1,maximum:10},through:{type:'integer',minimum:1,maximum:10},steps:{...rules,minItems:1}});
   p.required.push('id','label','from','through','steps');
   p.properties.effects.minItems=0;
   for(const key of ['choices','effects','targets']){
     p.properties[key].description='Legacy hints only. Rules are fully described by steps.';
     p.properties[key].default=[];
   }
   p.required=p.required.filter(k=>!['choices','targets','effects'].includes(k));
   return s;
 }
 const special=['holder','owner','team','living'];
 const validName=k=>typeof k==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(k)&&!(k in Object.prototype);
 function validate(powers){
   const errors=[],warnings=[],seen=new Set();
   if(!Array.isArray(powers))return {errors:['Expected a list of powers.'],warnings};
   for(let i=0;i<powers.length;i++){
     const p=powers[i],label='Power '+(i+1)+' · ';
     if(!p||!Array.isArray(p.steps)||!p.steps.length){errors.push(label+'Add at least one step.');continue}
     if(!p.label?.trim())errors.push(label+'Give the power a name.');
     if(p.requires?.includes('submit_fail')&&p.ballot==='must_pass')errors.push(label+'A power cannot require both a Pass and a Fail.');
     if(p.requires?.includes('spend_only_on_success')&&!p.steps.some(s=>s.op==='prevent'&&['execution','all'].includes(s.value)))warnings.push(label+'Spending only on success applies to execution protection. Other steps will not consume this charge.');
     if(p.requires?.includes('final_shot_available')&&!p.limit?.sharedPool)warnings.push(label+'Assign a shared use to link this power to a mission shot.');
     if(p.event==='next_mission_commit')warnings.push(label+'This follow-up requires a warrant recorded earlier in the game.');

     if(seen.has(p.id))errors.push(label+'Duplicate power ID.');seen.add(p.id);
     if(!(p.from>=1&&p.through<=10&&p.from<=p.through))errors.push(label+'Choose an ordered round window from 1 to 10.');
     if(p.curve){
       const {mode,values}=p.curve;
       if(!['fixed','increasing','decreasing','custom'].includes(mode)||!Array.isArray(values)||values.length<1||values.length>10||values.some(v=>!Number.isInteger(v)||v<0||v>100)||
          (mode!=='custom'&&values.length!==(mode==='fixed'?1:2)))errors.push(label+'Use whole percentages from 0 to 100 for each chance.');
       else if(mode==='increasing'&&values[0]>values[1]||mode==='decreasing'&&values[0]<values[1])errors.push(label+'The endpoints must follow your chosen direction.');
     }
     if(!Object.hasOwn(events,p.event))errors.push(label+'Choose an event.');
     if(p.steps[0]?.op==='choose'&&p.event==='deal'&&p.steps[0].pool?.includes('mission'))errors.push(label+'The mission team is unavailable at the deal.');
     let size=0;
     function walk(list,names,depth,earliest,hidden){
       if(!Array.isArray(list)||depth>10||size+list.length>96){errors.push(label+'Simplify this branch. Use at most 96 steps and ten nested decisions.');return}
       for(const s of list){
         const loc=label+'Step '+(++size)+' · ';
         if(!s||!Object.hasOwn(ops,s.op)){errors.push(loc+'Choose a supported step.');continue}
         if(s.op==='strike'&&s.wound){
           const w=s.wound,timed=w.type==='fatal'||w.type==='nonlethal'&&w.recovery!=='treatment';
           if(!['persistent','fatal','nonlethal'].includes(w.type)||!Number.isInteger(w.severity)||w.severity<1||w.severity>3)errors.push(loc+'Choose an injury and severity from 1 to 3.');
           if(w.type==='nonlethal'&&!['either','natural','treatment'].includes(w.recovery))errors.push(loc+'Choose a recovery rule.');
           if(timed&&(!Number.isInteger(w.duration)||w.duration<1||w.duration>(w.type==='fatal'?2:10)))errors.push(loc+'Check the deadline for this injury.');
           if(w.recovery!=='natural'&&!Object.hasOwn(treatments,w.treatment))errors.push(loc+'Choose a compatible treatment.');
         }
         if(s.when==='round'){
           if(!Number.isInteger(s.round)||s.round<1||s.round>10)errors.push(loc+'Set the requested round between 1 and 10.');
           else if(s.round<earliest)errors.push(loc+'This round is earlier than the preceding step.');
           earliest=s.round;
         }
         if(s.when==='next'||s.when==='commit_next'){
           earliest++;
           if(earliest>10&&s.endgame!=='resolve')warnings.push(loc+'No later mission may remain.');
         }
         if(s.audience==='role'&&!/^[a-z][a-z0-9-]*$/.test(s.role||''))errors.push(loc+'Choose a valid character for this audience.');
         if(s.op==='decision'&&s.showTargets&&names.get('targets')!=='players')errors.push(loc+'Choose players and save them as targets before showing the names.');
         if(s.op==='decision'&&s.rule==='threshold'&&s.threshold>1&&s.audience==='owner')warnings.push(loc+'A single owner cannot meet this vote threshold.');
         if(s.op==='observe'||s.op==='choose'||s.op==='pair'||s.op==='decision'){
           if(s.save==='victims'||special.includes(s.save)||['respondent','acceptedPlayers','refusedPlayers'].includes(s.save))errors.push(loc+'This name is reserved for a built-in group.');
           if(!validName(s.save))errors.push(loc+'Use a short name beginning with a letter for the saved value.');
         }
         if(s.op==='trial'&&p.event!=='after_signals')warnings.push(loc+'Use the after-signals trigger to open a trial after evidence is collected.');
         if(s.op==='delay'&&p.event!=='trial_open')warnings.push(loc+'Postponement applies when a trial opens.');
         for(const [key,field] of Object.entries(ops[s.op].fields)){
           if(s[key]===undefined)continue;
           if(field.options&&!Object.hasOwn(field.options,s[key]))errors.push(loc+'Invalid '+field.label.toLowerCase()+'.');
           if(field.min!=null&&(!Number.isInteger(s[key])||s[key]<field.min||s[key]>field.max))errors.push(loc+field.label+' must be between '+field.min+' and '+field.max+'.');
         }
         const required={ratify:'team_proposed',recast:'ballots_locked',ward:'deal'}[s.op];
         if(required&&p.event!==required)errors.push(loc+'Use the “'+events[required]+'” trigger.');
         if(s.op==='resource'&&s.value==='spend'&&s.missing==='skip')warnings.push(loc+'Skipping a failed payment lets the remaining steps run for free.');
         if(s.op==='resource'&&s.value==='inherit'&&(!['first_elimination','first_other_death','after_elimination'].includes(p.event)||s.set!=='victims'))errors.push(loc+'Inherit from the fallen at an elimination event.');
         if(s.op==='choose'&&s.pool==='attacker'&&p.event!=='unblocked_mission_strike')errors.push(loc+'The attacker is available only on an unblocked strike.');
         if(s.op==='choose'){
           if(s.draw&&s.draw<(s.min||s.count))errors.push(loc+'Increase the shortlist to include enough players.');
           if(s.min>s.count)errors.push(loc+'The minimum exceeds the number to choose.');
           if(!Number.isInteger(s.count)||s.count<1||s.count>10)errors.push(loc+'Choose 1–10 players.');
           else if(s.count>9&&s.pool!=='any_living')errors.push(loc+'At most nine other players can be chosen.');
           else if(s.count>4)warnings.push(loc+'Smaller tables may have too few eligible players.');
         }
         if(['condition','report'].includes(s.op)&&names.get(s.value)!=='result')errors.push(loc+'Choose a result from a previous observation or decision.');
         if(s.op==='resource'&&s.value==='copy'&&['owner','holder'].includes(s.set))errors.push(loc+'Choose another living player to copy from.');
         const targets=s.op==='resource'&&['take','give','steal','copy'].includes(s.value)||['recast','pair','strike','heal','redirect','mark','trial','nominate','forecast'].includes(s.op)||
           s.op==='mask'&&['invert','protect'].includes(s.value)||s.op==='prevent'&&s.value!=='hit'||
           s.op==='observe'&&(fact(s.what,'t')||s.what==='action'&&s.scope==='targets')||
           s.audience==='targets'||s.op==='condition'&&s.source==='target';
         if(targets&&names.get(s.set)!=='players')errors.push(loc+'Choose players first or reference a saved group.');
         if(s.op==='observe'){
           hidden=true;
           if(s.when==='now'&&p.event==='mission_commit'&&fact(s.what,'r'))warnings.push(loc+'This check waits for the current reveal so it includes everyone’s committed actions.');
           if(s.when==='now'&&p.event==='deal'&&fact(s.what,'m'))warnings.push(loc+'No mission exists at the deal. Schedule this observation at a mission reveal.');

           if(s.what==='same'&&(names.get('#'+s.set)||(['team','living'].includes(s.set)?2:0))<2)errors.push(loc+'Comparing sides needs at least two players.');
         }
         if(s.op==='condition'&&s.source==='public'&&!names.get('@'+s.value))warnings.push(loc+'No public result yet. The branch stops if nothing reaches the table.');
         if(s.op==='report'&&s.audience==='table')names.set('@'+s.value,true);
         if(s.op==='decision'&&['public','totals'].includes(s.visibility))names.set('@'+s.save,true);
         if(s.op==='condition'&&s.source==='actual'&&hidden)warnings.push(loc+'An offer or visible effect could reveal the hidden result to a player.');
         if(s.op==='report'&&s.evidence!=='none'&&['possibly_inverted','altered','decoy'].includes(s.truth))warnings.push(loc+'A distorted reading cannot establish a verified fact.');
         if(s.op==='notify'&&s.value==='message'&&!s.message?.trim())errors.push(loc+'Enter a message for recipients.');
         if(s.op==='decision'){
           if(!s.prompt?.trim()||!s.yesLabel?.trim()||!s.noLabel?.trim()||s.yesLabel.trim()===s.noLabel.trim())errors.push(loc+'Provide a question and two distinct choices.');
           for(const k of ['respondent','acceptedPlayers','refusedPlayers'])names.set(k,'players');
         }
         if(s.save){
           names.set(s.save,['choose','pair'].includes(s.op)?'players':'result');
           names.set('#'+s.save,s.count||2);
         }
         if(ops[s.op].branches){
           if(!s.yes?.length&&!s.no?.length)errors.push(loc+'Add an effect to at least one branch.');
           for(const k of ['yes','no'])walk(s[k],new Map(names),depth+1,earliest,hidden);
         }
       }
     }
     walk(p.steps,new Map(special.map(k=>[k,'players'])),0,p.event==='deal'?0:p.from,false);
   }
   return {errors:[...new Set(errors)],warnings:[...new Set(warnings)]};
 }
 return {ops,events,pools,observations,fact,step,convert,newPower,schema,validate,prepareInjuries,probabilities,treatments,wound,woundText};
})();
