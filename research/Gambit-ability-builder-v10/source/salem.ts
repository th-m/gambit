// A played mission is one night. Rejected teams never enter mission_commit.
// Each side's first seat has a night function plus a different town talent.
// Remaining seats use their town talent as the primary. Side follows the seat.
function watch(good:string[],evil:string[]){
 const size=good.length+evil.length;
 return {id:'salem-'+size,label:'Salem · The night watch',
   good:['watch-captain',...good.slice(1)],evil:['nightbinder',...evil.slice(1)],
   extras:{0:good[0],[good.length]:evil[0],...(size>=7?{[good.indexOf("magistrate")]:"vigilante"}:{})}};
}
export const salemPresets=[
 watch(['sanctuary','examiner','magistrate'],['deflector','stonewall']),
 watch(['inkreader','magistrate','twin-scribe','sanctuary'],['unbound','deflector']),
 watch(['gallery-clerk','examiner','magistrate','sanctuary'],['stonewall','echo','recycler']),
 watch(['inkreader','examiner','magistrate','sanctuary','twin-scribe'],['stonewall','deflector','echo']),
 watch(['gallery-clerk','twin-scribe','magistrate','barrister','augur','estate-keeper'],['salvager','recycler','inkreader']),
 watch(['unbound','magistrate','twin-scribe','deflector','sanctuary','recycler'],['stonewall','examiner','estate-keeper','echo'])
];

const book='https://www.facadegames.com/files/rulebooks/salem-1692-rulebook-english.pdf';
const cards='https://www.facadegames.com/files/rulebooks/salem-1692-deluxe-cards-hungarian.zip';
function salem(name:string,rule:string,difference:string,page:number,kind='Town Hall'){
 return {name,kind,rule,difference,edition:'Salem 1692 · Facade Games',url:book+'#page='+page,
   ...(kind==='Town Hall'?{cardSource:cards}:{})};
}
export function addSalem({add,power,step,link,roles,index}:any){
 const target=(pool='other_living',count=1)=>step('choose',{pool,count});
 const observe=(what:string,opts:any={})=>step('observe',{what,...opts});
 const report=(evidence='none',opts:any={})=>step('report',{evidence,...opts});
 const guard=(value:string,set='holder')=>step('prevent',{value,set});
 const react=(event:string,uses:number|string=1)=>({event,kind:'reaction',uses});
 const unlimited='each_event';
 const tip='A verified positive report can support a tip or nomination this round. A negative result gives no evidence.';
 const trace=(label:string,uses=1)=>power(label,'investigation',[target(),observe('action',{when:'reveal'}),report('positive_result')],{uses});
 const recover=(label:string,event:string,uses:number)=>power(label,'information',
   [step('resource',{value:'recover',amount:1,missing:'refund'})],react(event,uses));

 // Reference names are historical comparisons. Card rules are expressed only in the editable schema.
 function town(name:string,portrait:string,person:string,rule:string,page:number,powers:any[],
      timing:string,uses:string,brief:string,when:string,effect:string,limit:string,prompt:string,evidence?:string){
   add({name,portrait,side:name==='Magistrate'?'office':'neutral',knows:false,powers,
      refs:{Salem:salem(person,rule,effect+' '+limit,page)},timing,uses,brief,when,effect,limit,prompt,evidence});
 }
 add({name:'Nightbinder',portrait:'assassin',side:'evil',knows:true,
   refs:{Salem:salem('Witch','The witches agree on a single victim during the night.',
    'Living Evil players authorize a strike by unanimous private vote on another mission member. Every vote requires a round of rest. Their death ends the shared attack. Allegiance stays fixed.',7,'Secret role')},
   powers:[power('Call the circle','attack',[target('other_living_mission_member'),step('decision',{prompt:'Authorize this strike?',showTargets:true,
      audience:'evil',yesLabel:'Strike',noLabel:'Stand down',rule:'all',visibility:'private',tie:'fail',timeout:'no',
      yes:[step('strike')],no:[]})],{limit:{uses:unlimited,skipRounds:1,sharedPool:null}})],
   timing:'Mission commitment',uses:'Rest one round after a vote',
   brief:'Get unanimous Evil approval to strike one player on the mission.',
   when:'You alone start with the Evil ally list in this lineup. At commitment, propose another living player on the mission. You may be off the team.',
   effect:'Living Evil players privately vote on that name. If all agree, the hit resolves at reveal after protection. You can still submit Fail if you serve.',
   limit:'A single refusal stops the strike. Calling a vote counts as your action and costs the next round, even on refusal. No final shot or successor.',
   prompt:'Do you call the vote now or keep the next mission open?'});
 add({name:'Watch Captain',portrait:'guardian',side:'neutral',knows:false,
   refs:{Salem:salem('Constable','The Constable may protect someone else from the night attack and may also be a witch.',
    'This preset assigns the defense to Good. Custom tables may place it on either side. It stops direct mission strikes only.',7,'Secret role')},
   powers:[power('Post a guard','protection',[target(),guard('direct','targets')],{uses:unlimited})],
   timing:'Mission commitment',uses:'Every played mission',
   brief:'Guard someone else against a direct strike each mission.',
   when:'Before the mission is revealed, choose another living player or skip. You do not have to serve.',
   effect:'The chosen player has one direct shield through this mission. A shield is checked before an escort.',
   limit:'You cannot guard yourself. Trials, death effects and final shots bypass the watch.',
   prompt:'Will you guard the quiet investigator or the captain everyone suspects?'});

 town('Deflector','fixer','Abigail Williams','Completing an accusation removes pressure from the accuser.',18,[
   power('Trade a secret','investigation',[target(),observe('action',{when:'reveal'}),report('positive_result'),
    step('condition',{source:'owner',yes:[guard('execution')]})])],
   'Mission commitment','Once','Catch someone using a power to earn a reprieve.',
   'Before a reveal, name another living player.',
   'If your private report confirms a voluntary mission action, you also escape execution in this mission’s trial.',
   'The reprieve expires this round and cannot stop a strike.','Whose action could save you at trial?',tip);
 town('Inkreader','doorman','Ann Putnam','Personal exposure increases access to new cards.',18,[
   power('Read the margins','information',[observe('attempt'),report(),target(),observe('side'),report('none',{truth:'apparent'})],react('first_direct_scan'))],
   'First inspection','Once','Turn the first allegiance check on you into a reading of your own.',
   'When a side or comparison scan first includes you, you learn that you were inspected.',
   'Choose another living player and privately learn their apparent side.',
   'You learn no inspector name. Neither report qualifies as evidence.','Will your first reading confirm what the table believes?');
 town('Barrister','advocate','Cotton Mather','Strong evidence carries less weight against the holder.',18,[
   power('Contest the count','office',[target('other_suspect'),guard('margin','targets')],{event:'trial_vote'})],
   'Before a verdict','Once','Require one extra vote to execute another suspect.',
   'When a trial reaches its vote, choose one suspect other than yourself.',
   'A bare majority no longer convicts that suspect. One additional vote is enough.',
   'Multiple extra-vote defenses do not stack. The attempt is spent even if the suspect was safe.',
   'Could a public defense make an innocent person look guilty?');
 town('Twin Scribe','strategist','Giles Corey','Showing two accusation cards earns another draw.',19,[
   power('Paired entries','investigation',[target('other_living',2),observe('action',{when:'reveal'}),report('positive_result'),
    step('condition',{source:'owner',yes:[observe('same'),report('none',{truth:'apparent'})]})])],
   'Mission commitment','Once','Watch two people. Activity unlocks a second clue.',
   'Choose two different living players other than yourself.',
   'If either used a voluntary mission power, learn whether the pair appear to be allies.',
   'Neither clue identifies the actor. Only activity supports a tip.',
   'Can you find one player you trust enough to test the other?',tip);
 town('Stonewall','soldier','George Burroughs','It takes more accusations to expose a card.',19,[
   power('Hold the line','protection',[guard('margin')],react('trial_vote',unlimited))],
   'Every trial vote','Automatic','Survive an execution decided by the smallest possible majority.',
   'Your defense applies to you automatically at each trial.',
   'A sentence against you needs one more vote than the normal majority.',
   'An additional defense of the same kind gives no further benefit. A strike can still kill you.',
   'Should the town spend its only trial testing the margin?');
 town('Estate Keeper','inheritor','John Proctor','The death of a player frees a limited share of their hand.',19,[
   power('Read the will','information',[observe('unused'),report(),step('resource',{value:'inherit',set:'victims'})],react('first_other_death'))],
   'First elimination','Once','Inspect a fallen player’s reserves and inherit an unused action.',
   'At the first wave of deaths, if you survive, check for a voluntary power left unused.',
   'Take one unused finite action from that wave if eligible. Use it at its next legal trigger.',
   'You cannot inherit shared charges or the nightly vote. The opportunity does not repeat if no action qualifies.',
   'Would you change your vote if a rival’s unfinished work might become yours?');
 town('Echo','mimic','Martha Corey','A nearby living player supplies the ability to imitate.',19,[
   power('Borrow a trick','information',[target(),step('resource',{value:'copy',set:'targets',missing:'refund'})])],
   'Mission commitment','One successful copy','Copy one unused action without taking it away.',
   'Choose another living player during a mission. A failed search refunds the use.',
   'Gain one independent use of an eligible finite action at a later matching trigger. The original owner keeps theirs.',
   'Shared pools, unlimited actions and further copies are excluded. You learn only the copied action.',
   'How long can you wait before the best action is spent?');
 town('Unbound','locksmith','Mary Warren','Resists a curse and the consequences of a linked death.',20,[
   power('Break the link','protection',[step('ward')],{event:'deal',kind:'passive_modifier'}),
   power('Cut the thread','protection',[guard('death')],
    {event:'mission_commit',kind:'passive_modifier',uses:unlimited})],
   'Each mission','Automatic','Keep outsiders from targeting you and block death-triggered strikes.',
   'During a mission, only someone serving alongside you can select you directly.',
   'Each mission also shields you against death-triggered strikes. Even a friendly guard must respect your distance.',
   'A teammate can strike you. Trials and final shots bypass the ward.',
   'Who can get close enough to protect you?');
 town('Gallery Clerk','archivist','Rebecca Nurse','Gains a card when accusations expose someone else.',20,[
   power('Take attendance','information',[observe('action',{scope:'team',aggregate:'count'}),report()],react('trial_open',unlimited))],
   'When a trial opens','Automatic','Count other mission members who acted when a case opens.',
   'As a new trial opens, read the current mission record.',
   'Privately learn how many other players on that mission chose a power.',
   'No names or sides are given. A resumed case gives no second reading.',
   'Does the number of actors fit the stories you heard?');
 town('Recycler','scavenger','Samuel Parris','Reclaims cards from the discard pile twice.',20,[
   trace('Read a discarded note'),recover('Restore the ledger','mission_reveal',2)],
   'Mission commitment and reveal','One scan and two refills','Recover spent scans twice across the game.',
   'Choose another living player before a reveal to check for a voluntary action.',
   'After each played mission, restore one spent charge to an eligible limited power, up to twice.',
   'An empty recovery waits for a later mission. Shared pools cannot be refilled.',
   'Do you check the same suspect twice or widen the search?',tip);
 town('Salvager','wakekeeper','Sarah Good','Loses a smaller share of resources in a fire.',20,[
   power('Inspect the wreckage','investigation',[target('mission_member'),observe('fail',{when:'reveal'}),report('confirmed_fail')],{uses:2}),
   recover('Save a page','failed_mission_reveal',1)],
   'Commitment and failure','Two checks and one recovery','Recover one spent use after a failed mission.',
   'Twice, inspect a mission member’s original Fail contribution at reveal.',
   'The first failure with an eligible spent charge restores one use.',
   'A clean reading only rules out a Fail from this player. It cannot establish their side.',
   'Would you spend your last check on a likely failure?',tip);
 town('Magistrate','judge','Thomas Danforth','Needs fewer accusations to expose a card.',21,[
   power('Issue a summons','office',[target(),step('trial')],{event:'after_signals',requires:['credible_evidence','trial_slot_available','judge_has_priority']})],
   'After mission evidence','Once','Bring one suspect to trial on credible evidence.',
   'After signals and tips, if credible evidence exists and there is no other case, you may reveal your office.',
   'Name another living suspect. Witnesses may add names. All living players can vote.',
   'The Judge has priority. Success still requires a majority. Your allegiance remains secret.',
   'Will the witness evidence justify putting your name behind a trial?');
 town('Augur','herald','Tituba','Rearranges upcoming draws to influence the next events.',21,[
   power('Set the agenda','information',[target(),step('forecast'),step('nominate')],{event:'mission_reveal',requires:['another_round_remaining']})],
   'Mission reveal','Once','Ask for a forecast and set the next captain nomination.',
   'At a reveal with a round remaining, choose another living player.',
   'Ask them publicly to predict the next mission and nominate them as the next captain candidate.',
   'They can decline the prediction. A nomination still requires a vote and the candidate must survive.',
   'Does a confident prediction earn your nominee the table’s trust?');
 town('Examiner','inspector','Will Griggs','Turns an alibi into a strong accusation.',21,[
   power('Test the alibi','investigation',[target('mission_member'),observe('fail',{when:'reveal'}),report('confirmed_fail'),
     step('condition',{source:'owner',no:[observe('action'),report('positive_result')]})],{uses:2})],
   'Mission commitment','Twice','If the ballot looks clean, check for a hidden action.',
   'Choose a mission member before cards lock. At reveal check for a submitted or bonus Fail.',
   'If you see no Fail, check that player for a voluntary mission power instead.',
   'You do not learn allegiance. Only a positive finding can become evidence.',
   'What would a clean ballot and a hidden action mean together?',tip);
 town('Sanctuary','martyr','William Phips','Escapes a night attack once without paying the normal cost.',21,[
   power('Close the gate','protection',[guard('hit'),step('notify',{value:'survived',audience:'holder'})],react('unblocked_mission_strike'))],
   'Unblocked mission strike','Once','Automatically survive one direct mission attack.',
   'After shields and escorts, the first direct mission hit that reaches you is canceled.',
   'You receive a private survival notice. No confession or public disclosure is required.',
   'A second attack, a death effect, a trial or a final shot can still eliminate you.',
   'Would admitting you survived help the attacker aim again?');

 for(const [id,name,rule,difference,page] of [
   ['guardian','Constable','A night guard protects someone else.','The Guardian can intervene only once.',7],
   ['assassin','Witch','Witches choose one victim together.','The Assassin chooses alone and may save a shot.',7],
   ['inheritor','John Proctor','A fallen player leaves resources.','The Inheritor can wait for a later death with a suitable action.',19],
   ['soldier','William Phips','A single night attack can be escaped.','The Soldier privately feels a pulse after surviving a direct mission hit.',21],
   ['judge','Thomas Danforth','Accusations can expose a player.','The Judge opens a case under Gambit evidence rules.',21]
 ] as const){
   const r=roles[index(id)];r.references.Salem=salem(name,rule,difference,page,'Parallel');
   r.groups.push('Salem');r.keywords=(r.keywords||'')+' '+name;
 }
 for(const [a,b,kind,reason] of [
  ['nightbinder','watch-captain','Counter','A unanimous Evil vote can authorize a strike. A shield on its target can stop it.'],
  ['nightbinder','sanctuary','Protection','A hit that gets through the watch still has to get past the target’s first escape.'],
  ['nightbinder','magistrate','Clue','A death can supply public evidence for a case. A blocked hit needs an independent clue.'],
  ['examiner','magistrate','Pairing','A verified Fail or activity report can support an anonymous tip.'],
  ['twin-scribe','inkreader','Clue','If someone acted, the comparison can trigger the first inspection response.'],
  ['gallery-clerk','magistrate','Timing','The count arrives when a case opens, too late to initiate that case.'],
  ['barrister','stonewall','Caution','Two extra-vote defenses on one suspect do not stack.'],
  ['deflector','magistrate','Protection','A positive check can save the witness from the same mission’s verdict.'],
  ['stonewall','magistrate','Protection','A bare majority cannot execute this suspect.'],
  ['estate-keeper','examiner','Timing','An untouched alibi check may pass to the Estate Keeper after the first death.'],
  ['echo','examiner','Pairing','Copy the check before it is used. The original investigator retains it.'],
  ['unbound','watch-captain','Caution','The watch can only guard this player from the same mission team.'],
  ['recycler','magistrate','Clue','A restored check can provide new evidence for a later trial.'],
  ['salvager','magistrate','Clue','A positive ballot check can support a trial even on a passing mission.'],
  ['augur','nightbinder','Timing','A nominee can be eliminated before the next captain vote.'],
  ['watch-captain','examiner','Caution','Protecting a crew member can itself leave a trail when the guard serves.']
 ])link(a,b,kind,reason);
}
