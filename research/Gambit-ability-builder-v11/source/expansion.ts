// Guide data only. The same editable steps are used by deck presets and custom characters.
// Seat numbers here are zero based, before any shuffle.
import {salemPresets,addSalem} from './salem.ts';
export const presets = [
  { id: 'hidden-court', label: 'Avalon · The hidden court',
    good: ['seer','oracle','guardian','vigilante','villager'],
    evil: ['assassin','sleeper','phantom'] },
  { id: 'last-election', label: 'Secret Hitler · The last election',
    good: ['villager','detective','inspector','guardian','vigilante'],
    evil: ['usurper','insider','wiretapper'],
    offices: { 0:'chancellor', 3:'kingmaker', 6:'censor' } },
  { id: 'crossfire', label: 'BANG! · Crossfire',
    good: ['vigilante','guardian','soldier','strategist','martyr'],
    evil: ['gunslinger','executioner','pickpocket'],
    extras:{ 0:'seer', 1:'inheritor', 7:'recluse' }, objectives:{ 6:'last-witness' } },
  { id: 'black-market', label: 'Gambit · Black market',
    good: ['quartermaster','improviser','survivor','fortune-teller','turncoat'],
    evil: ['thief','scavenger','sniper'], extras:{ 3:'gambler', 4:'vigilante' }, objectives:{ 1:'renegade' } },
  ...salemPresets
];

const editions = {
  Avalon:['The Resistance: Avalon','https://cdn.1j1ju.com/medias/a6/dc/c1-the-resistance-avalon-rulebook.pdf'],
  'Secret Hitler':['Secret Hitler','https://www.secrethitler.com/assets/Secret_Hitler_Rules.pdf'],
  'BANG!':['BANG! base game','https://bang.dvgiochi.com/content/1/docs/01_bang_rules_EN.pdf']
};
function reference(group:keyof typeof editions, name:string, rule:string, difference:string, page:number, kind='Role') {
  const [edition, pdf] = editions[group];
  return { [group]:{ name,kind,rule,difference,edition,url:pdf+'#page='+page } };
}
const bang = (name:string,rule:string,difference:string,page=10) =>
  reference('BANG!',name,rule,difference,page,'Parallel');
const election = (name:string,rule:string,difference:string,page:number,kind='Role') =>
  reference('Secret Hitler',name,rule,difference,page,kind);
const good='good', evil='evil', office='office', neutral='neutral';

type File = {
  name:string, side:'good'|'evil'|'office'|'neutral', portrait:string,
  refs:Record<string,object>, powers:any[], brief:string, when:string, effect:string,
  limit:string, prompt:string, timing:string, uses:string, evidence?:string,
  goal?:string[], knows?:boolean, hidden?:boolean
};

export function expand(catalog:any,C:any) {
  const {roles,links,order,art}=catalog;
  const ids=new Map<string,number>(roles.map((r:any,i:number)=>[r.id,i]));
  const index=(id:string)=>{
    const i=ids.get(id);
    if(i==null)throw Error('Unknown catalog reference '+id);
    return i;
  };
  function peer(id:string,rule:string,difference:string) {
    const i=index(id);
    return {Gambit:{name:roles[i].name,kind:'Peer',rule,difference,peer:i,edition:'Gambit',url:null}};
  }
  function add({name,side,portrait,refs,powers,brief,when,effect,limit,prompt,timing,uses,evidence,goal,knows,hidden}:File) {
    const id=name.toLowerCase().replaceAll(' ','-');
    if(ids.has(id))throw Error('Duplicate character '+id);
    const i=roles.length, pic=index(portrait), {h,y}=roles[pic];
    const badge=side===office, flexible=badge||side===neutral;
    const investigative=powers.some(p=>p.category==='investigation');
    const group=badge?'Public roles · Good or Evil':side===neutral
      ?goal?'Neutral · Personal mission':'Neutral · Secret role on either side'
      :side===evil?investigative?'Evil · Intelligence':'Evil · Leadership and mission pressure'
      :investigative?'Good · Intelligence':'Good · Protection and retaliation';
    const mode=powers.some(p=>p.kind==='action')?'Active':powers.some(p=>p.kind==='reaction')?'Reactive':'Passive';
    const definition={
      id,name,alignment:flexible?'either':side,
      identity:{slot:badge?'character_or_office':'character',reveal:badge?'on_public_use':'secret',leaderEligible:true,copies:'unique'},
      knowledge:{atDeal:['own_side','own_role','own_leadership'],evilAllies:(knows??(side===evil||badge))?'if_evil_primary':'none',
        ...(hidden?{hiddenFromAllies:true}:{}),extraOffice:'inherit_seat'},
      ballot:flexible?'by_assigned_side':side===evil?'pass_or_fail':'pass_only',
      powers,goal:goal?{kind:'additional',allOf:goal}:null,roster:{requires:[],synergies:[]},
      card:{summary:brief,rule:when+' '+effect,limits:limit,evidence:evidence??null}
    };
    roles.push({id,name,alias:'',side,group,h,y,brief,when,effect,limit,prompt,timing,uses,mode,
      evidence:evidence??null,goal:goal?brief:null,
      keywords:Object.values(refs).map((r:any)=>r.name).join(' '),groups:Object.keys(refs),references:refs,definition});
    ids.set(id,i);
    order.push(i);
    art.push(art[pic]);
  }

  function power(label:string,category:string,steps:any[],options:any={}) {
    const {targets,effects,choices,...defaults}=C.newPower();
    const {uses=1,...overrides}=options;
    return {...defaults,id:label.toLowerCase().replaceAll(' ','-'),label,category,steps,
      illegal:(overrides.kind??'action')==='action'&&(overrides.event??'mission_commit')==='mission_commit',
      limit:{uses,skipRounds:0,sharedPool:null},...overrides};
  }
  const step=C.step;
  const choose=(pool='other_living',count=1,draw=0)=>step('choose',{pool,count,draw});
  const resource=(value:string,amount=1,set='targets')=>step('resource',{value,amount,set});
  const report=(truth='accurate',evidence='none')=>step('report',{truth,evidence});
  const read=(what:string,when='reveal')=>step('observe',{what,when});
  const evade=()=>step('prevent',{value:'hit'});
  const hit={kind:'reaction',event:'unblocked_mission_strike'};
  const probe=(label:string,uses=1)=>power(label,'investigation',
    [choose(),read('action'),report('accurate','positive_result')],{uses});
  const passed=(atLeast:number)=>({track:'successes',atLeast});
  const failed=(atLeast:number)=>({track:'failures',atLeast});
  const trace='A positive activity report can support an anonymous tip to the Judge. Silence proves no allegiance.';

  const villager=roles[index('villager')];
  Object.assign(villager.references,election('Liberal','A Liberal begins without a list of allies and must work out whom to trust.',
    'The Villager always submits Pass on a mission and can still be the secret Good leader.',2));
  if(!villager.groups.includes('Secret Hitler'))villager.groups.push('Secret Hitler');
  add({name:'Sleeper',side:evil,portrait:'night-clerk',powers:[],knows:false,hidden:true,
    refs:reference('Avalon','Oberon','Oberon and the other Evil players do not recognize one another. Merlin can still see Oberon.',
      'Only the opening Evil list is affected. Later scans, the Seer and a secret leadership assignment still apply.',7),
    timing:'At the deal',uses:'Always',
    brief:'Stay off the Evil contact list and play without one of your own.',
    when:'At the deal, your name is missing from every Evil ally list.',
    effect:'You know your side and whether you lead it. No one identifies your partners for you. You can still Pass or Fail on a mission.',
    limit:'The Seer still sees you. You have no immunity to later investigations.',
    prompt:'Which ally might mistake your Fail for a signal to play a second one?'});
  add({name:'Insider',side:evil,portrait:'doorman',powers:[],
    refs:{...reference('Avalon','Minion of Mordred','An ordinary Evil player recognizes the other visible conspirators and can sabotage a quest.',
      'The Insider receives names only. The list does not identify specific powers or the Evil leader.',7),
      ...election('Fascist','Fascists recognize one another and know which player is Hitler.',
        'The Insider can recognize the Usurper as an ally without learning their character or leadership status.',3)},
    timing:'At the deal',uses:'Once',
    brief:'Recognize visible Evil allies and coordinate without a special action.',
    when:'At the deal, read the names of your visible partners.',
    effect:'When you join a mission you can play Pass or Fail. Use your list to avoid wasting two Fails on an easy mission.',
    limit:'You learn no titles. The Sleeper is absent and gets no list in return.',
    prompt:'Can you signal another Evil player to hold back without exposing both of you?'});

  add({name:'Usurper',side:evil,portrait:'fixer',knows:false,
    refs:election('Hitler','Electing Hitler as Chancellor after three Fascist policies wins the game for the Fascists.',
      'Gambit scores to three. The threshold is two failed missions and the elected position is captain. A leader outcome still takes precedence.',2),
    powers:[power('Seize the mandate','office',[step('victory',{value:'team'})],
      {event:'captain_elected',kind:'reaction',unlock:failed(2)})],
    timing:'Captain elected',uses:'Once',
    brief:'Win a captain vote after two failed missions to secure a secret Evil claim.',
    when:'Once two missions have failed, win a captain vote yourself.',
    effect:'Evil banks a victory claim. Keep playing through the final round. If leadership does not decide the result, the claim outranks the score.',
    limit:'A nomination alone never counts. Rejected captains do not advance this threshold. You start without an ally list.',
    prompt:'Is it worth voting down a reliable candidate once the second mission fails?'});
  add({name:'Chancellor',side:office,portrait:'advocate',
    refs:election('Chancellor','The President nominates a Chancellor. The elected pair share responsibility for the enacted policy.',
      'The office is assigned at the deal. The Chancellor can reject a captain’s proposed crew before it acts.',4,'Office'),
    powers:[power('Countersign the crew','office',[step('ratify')],{event:'team_proposed',kind:'reaction',uses:'each_event'})],
    timing:'Team proposed',uses:'Each proposal',
    brief:'Countersign the captain’s proposed crew or send it back.',
    when:'After the captain chooses the team, review the proposed names before the mission starts.',
    effect:'Approve the crew or reject it and spend a proposal. The first review reveals your office to the table.',
    limit:'You cannot rewrite a team, select a replacement captain or undo an election that already happened.',
    prompt:'Would you spend the last safe rejection to keep one suspect off the crew?'});
  add({name:'Censor',side:office,portrait:'special-prosecutor',
    refs:election('Chancellor · Veto','Late in the policy track, the Chancellor can ask the President to discard both policy choices.',
      'After two failed missions, one office can require a fresh private ballot from the mission team. No policy deck is used.',6,'Office'),
    powers:[power('Recall the ballots','office',[step('recast',{set:'team'})],{event:'ballots_locked',unlock:failed(2)})],
    timing:'Ballots locked',uses:'Once',
    brief:'After two failed missions, order a fresh ballot before the count.',
    when:'Once two missions have failed, wait until the next crew has committed its ballots.',
    effect:'Before seeing the count, you may reveal your office and make the crew vote again. Only the replacement ballots count.',
    limit:'A forced Pass or Fail stays fixed. Powers are not replayed. You cannot see who changed a vote.',
    prompt:'Whom would a second ballot give time to reconsider?'});

  add({name:'Martyr',side:good,portrait:'wakekeeper',
    refs:bang('Bart Cassidy','Losing life brings Bart another card.','The first exposed strike buys one private reading of the attacker, and the Martyr lives to use it.'),
    powers:[power('Read the muzzle flash','protection',[evade(),choose('attacker'),read('side','now'),report('apparent')],hit)],
    timing:'Unblocked strike',uses:'Once',
    brief:'Survive a mission strike and read the attacker’s apparent side.',
    when:'The first direct mission strike that gets through to you is absorbed.',
    effect:'Privately inspect the attacker. If they are reachable, you learn their name and the side they appear to serve.',
    limit:'A disguise can spoil the reading. An execution, a death effect or a final shot can still kill you.',
    prompt:'Can you accuse your attacker without exposing the only reason you survived?'});
  add({name:'Gambler',side:neutral,portrait:'cardsharp',
    refs:bang('Black Jack','Showing a favorable second draw earns an extra card.','The Gambler publicly stakes their name on a private Fail prediction. A win restores a charge.'),
    powers:[probe('Watch the tell'),power('Double or nothing','wager',[
      step('bet',{count:1}),step('notify',{message:'I staked a charge on the Fail count.',audience:'table',anonymous:false,channel:'public_notice',evidence:'public',when:'reveal'}),
      read('wager'),report(),resource('recover')])],
    timing:'Any seat',uses:'One watch, one wager',
    brief:'Watch a player, then go public for a chance to watch again.',
    when:'Once, choose another living player to check for voluntary power use. Separately, bet on exactly one original Fail or any other number.',
    effect:'At reveal, everyone learns who bet. A correct call earns a private count of active teammates, capped at two, and restores one spent charge.',
    limit:'The table never sees your prediction. A missed bet gives no report or refund. Recovery needs a charge already spent.',
    evidence:'The public wager establishes activity. A positive private watch can also supply a tip.',
    prompt:'Is another look worth giving the Judge public evidence?'});
  add({name:'Turncoat',side:neutral,portrait:'double-agent',
    refs:bang('Calamity Janet','A shot and a dodge can substitute for one another.','The Turncoat commits one versatile order to offense or defense without changing sides.'),
    powers:[power('Reverse the order','attack',[choose(),step('decision',{
      prompt:'What should happen to this player?',yesLabel:'Strike',noLabel:'Shield',
      yes:[step('strike')],no:[step('prevent',{value:'direct'})]})],{seat:'on'})],
    timing:'On team',uses:'Once',
    brief:'Choose a player, then either shield them or strike them.',
    when:'Once, while serving on a mission, name another living player.',
    effect:'Privately choose a direct strike or protect that player from direct strikes during this mission.',
    limit:'Choosing one spends both options. Your allegiance and mission ballot do not change.',
    prompt:'Would protecting a suspect reveal more than eliminating them?'});
  add({name:'Pickpocket',side:evil,portrait:'smuggler',
    refs:bang('El Gringo','An assailant loses a random card to El Gringo when they wound him.','One intercepted hit can move a charge from the attacker to the Pickpocket. The underlying action stays put.'),
    powers:[probe('Search the pockets'),power('Lift a charge','protection',[evade(),choose('attacker'),resource('take')],hit)],
    timing:'Any seat and first hit',uses:'One search, one escape',
    brief:'Dodge a strike and take a spare charge from the attacker.',
    when:'Once, check a living player for voluntary activity. Separately, escape the first unblocked direct mission strike against you.',
    effect:'If the attacker has a spare charge and is reachable, move one charge into another limited power of yours. You can use a second search even if you saved the first.',
    limit:'A spent shot alone pays nothing. Failing to find a charge does not undo the escape.',
    evidence:trace,prompt:'Who would still have a charge to lose after taking a shot?'});
  add({name:'Thief',side:evil,portrait:'forger',
    refs:bang('Jesse Jones','Jesse can draw from another player’s hand.','The Thief takes a whole unused action and must still satisfy its timing and ballot rules.'),
    powers:[power('Cut the wire','sabotage',[choose(),resource('steal')])],
    timing:'Any seat',uses:'One attempt',
    brief:'Steal an unused action and wait for its next opening.',
    when:'At mission commitment, target one other living player.',
    effect:'One eligible action moves to you at random. You learn the stolen power. Its previous owner loses it. You must wait for its next eligible trigger.',
    limit:'No passive traits, spent actions, unlimited uses or shared pools. An empty search spends the attempt.',
    prompt:'Which opponent looks as if they are saving something for the final mission?'});
  add({name:'Strategist',side:good,portrait:'cartographer',
    refs:bang('Kit Carlson','Kit inspects three cards and keeps two.','Choose two names from a random shortlist and compare their apparent sides.'),
    powers:[power('Compare dossiers','investigation',[choose('other_living',2,3),read('same'),report('apparent')])],
    timing:'Any seat',uses:'Once',
    brief:'Draw three names, then compare two apparent allegiances.',
    when:'Once, draw up to three other eligible living players at random. Choose two of them.',
    effect:'At reveal, privately learn whether their apparent sides match. Use a trusted player as an anchor, or test two suspects together.',
    limit:'You need two names. You never learn which side they share. Distorted readings can reverse the comparison.',
    prompt:'Which of these names would turn an ambiguous clue into a useful one?'});
  add({name:'Fortune Teller',side:good,portrait:'glassblower',
    refs:bang('Lucky Duke','A random check offers two draws and Lucky Duke chooses which one applies.','The Fortune Teller chooses between two random subjects before receiving a single reading.'),
    powers:[power('Turn one card','investigation',[choose('other_living',1,2),read('side'),report('apparent')])],
    timing:'Any seat',uses:'Once',
    brief:'Draw two candidates and privately read one apparent side.',
    when:'Once, draw up to two other eligible living names. Privately choose one before seeing any result.',
    effect:'At reveal you learn whether your chosen player appears Good or Evil. The other name receives no scan.',
    limit:'The candidates come from the full eligible table. A forged reading can fool you.',
    prompt:'Would you rather test a captain or the quiet player who keeps approving them?'});
  add({name:'Recluse',side:neutral,portrait:'undertaker',
    refs:bang('Paul Regret','Opponents count an extra step of distance to reach Paul.','The Recluse uses mission membership as distance. This can also put a friendly shield out of reach.'),
    powers:[power('Keep your distance','protection',[step('ward')],{event:'deal',kind:'passive_modifier'})],
    timing:'At the deal',uses:'Always',
    brief:'During missions, only a fellow crew member can target you directly.',
    when:'Your distance rule is active from the deal.',
    effect:'While a mission team is in place, other players can pick you directly only if you both serve on that team.',
    limit:'A target restriction also rules out friendly aid from afar. It does not erase you from broad reports or the opening deal.',
    prompt:'Would you volunteer for a mission if it also brought the Assassin within reach?'});
  add({name:'Scavenger',side:evil,portrait:'eavesdropper',
    refs:bang('Pedro Ramirez','Pedro can take a discarded card as his first draw.','After an elimination the Scavenger salvages a spent use of their own equipment.'),
    powers:[probe('Inspect the scene'),power('Salvage the recorder','information',
      [{...resource('recover'),missing:'refund'}],{event:'after_elimination',kind:'reaction'})],
    timing:'Any seat and elimination',uses:'One scan, one recovery',
    brief:'Scan for activity, then recover a spent charge when someone falls.',
    when:'Once, select another living player to learn at reveal whether they used a voluntary power.',
    effect:'After an elimination, if you are still alive, restore a spent charge to one of your other limited powers.',
    limit:'If nothing is spent, wait for another death. A successful recovery ends the search for parts.',
    evidence:trace,prompt:'Do you spend the scan early so the first death can recharge it?'});
  add({name:'Sniper',side:evil,portrait:'lookout',
    refs:bang('Rose Doolan','Rose counts one less step when measuring range.','The Sniper can reach a mission member from outside the crew, but a distance ward still works.'),
    powers:[power('Cover the exit','attack',[choose('mission_member'),step('strike')],{seat:'off',unlock:passed(1)})],
    timing:'Off team',uses:'Once',
    brief:'After one success, strike a mission member from outside the crew.',
    when:'After the first successful mission, sit out a later mission.',
    effect:'Target one member of the current crew. Your direct strike resolves with the other attacks.',
    limit:'You have no mission ballot from outside the team. A shield, an escort or the Recluse’s distance rule can spoil the shot.',
    prompt:'Will the table suspect a player who never boarded the mission?'});
  add({name:'Survivor',side:neutral,portrait:'dissenter',
    refs:bang('Sid Ketchum','Sid can discard two cards to recover life.','Two unused charges can stop one mission hit and earn an independent personal victory.'),
    powers:[probe('Check the exits',3),power('Buy an escape','protection',
      [resource('spend',2),evade(),step('victory',{value:'personal'})],hit)],
    timing:'Any seat and first hit',uses:'Three scans, one escape',
    brief:'Keep two charges in reserve to escape an attack and win personally.',
    when:'Up to three times, watch another living player for voluntary activity. Your first unblocked direct mission hit tests your reserve.',
    effect:'Spend two remaining charges from one other power to escape that hit and seal a personal victory. That claim survives later elimination.',
    limit:'If you lack two charges in one reserve, the strike lands. An execution, death effect or final shot cannot buy you this win.',
    evidence:trace,prompt:'Is the second investigation worth giving up your escape?'});
  add({name:'Executioner',side:evil,portrait:'last-word',
    refs:bang('Slab the Killer','Stopping one of Slab’s shots takes two dodges.','The Executioner demands two shields at a protection check. A personal escape can still work.',11),
    powers:[power('Pierce a single shield','attack',[choose(),step('strike',{shields:2})],{seat:'on',unlock:failed(1)})],
    timing:'On team',uses:'Once',
    brief:'After one failure, strike hard enough to pierce a single shield.',
    when:'On a mission after the first failed mission, choose another living player.',
    effect:'Your direct strike requires two shields to stop it. If an escort intercepts, protection is checked again on that escort.',
    limit:'This is a mission attack. It never starts a trial, overrides a personal escape or grants a final shot.',
    prompt:'Will two protectors guard the same person, or leave both leaders exposed?'});
  add({name:'Improviser',side:good,portrait:'locksmith',
    refs:bang('Suzy Lafayette','An empty hand earns Suzy a new card.','Exhausting the Improviser’s two-use recorder unlocks a refill at reveal.',11),
    powers:[probe('Listen in',2),power('Build a spare','information',
      [{...resource('recover',2),missing:'refund'}],{event:'mission_reveal',kind:'reaction'})],
    timing:'Any seat and reveal',uses:'Two scans, one refill',
    brief:'Use both scans to unlock one refill at mission reveal.',
    when:'Use each scan to watch another living player for voluntary activity on that mission.',
    effect:'At reveal, restore two spent charges to a single other power once it has spent at least two. In your starting kit that means both scans.',
    limit:'You get one successful refill. A single spent charge cannot trigger it, even if another power has also spent one.',
    evidence:trace,prompt:'Do you rush the refill or save the second reading for a crucial round?'});
  add({name:'Inheritor',side:neutral,portrait:'second-chair',
    refs:bang('Vulture Sam','Sam collects cards from eliminated players.','You inherit one untouched action from a fallen player. Prior intelligence and character identity stay behind.',11),
    powers:[power('Open the sealed file','information',
      [{...resource('inherit',1,'victims'),missing:'refund'}],{event:'after_elimination',kind:'reaction'})],
    timing:'After elimination',uses:'One inheritance',
    brief:'Inherit an unused action from a fallen player.',
    when:'Whenever another player falls, look for an eligible action among that wave of victims.',
    effect:'One randomly selected, unused limited action moves to you. Follow the original timing, conditions and ballot restrictions on the next eligible event.',
    limit:'You must survive the wave. If only spent, shared, unlimited or passive powers remain, wait for another elimination.',
    prompt:'Which power would you want to keep out of an enemy’s hands?'});
  add({name:'Gunslinger',side:evil,portrait:'tailor',
    refs:bang('Willy the Kid','Willy can fire repeatedly in a turn.','Two independent shots unlock as failures accumulate. They can both be saved for one mission.',11),
    powers:[power('First barrel','attack',[choose(),step('strike')],{seat:'on',unlock:failed(1)}),
      power('Second barrel','attack',[choose(),step('strike')],{seat:'on',unlock:failed(2)})],
    timing:'On team',uses:'Two separate shots',
    brief:'Unlock one shot per failed mission and save both for a single reveal.',
    when:'While on a mission, the first shot opens after one failed mission and the second after two.',
    effect:'Choose a living opponent or ally for each shot you take. Both resolve in the same wave if committed together.',
    limit:'Each shot is single-use. You cannot target yourself, use a shot at the final or bypass a shield by firing twice.',
    prompt:'Is holding the first shot worth the risk of never being selected again?'});
  add({name:'Quartermaster',side:good,portrait:'courier',
    refs:peer('pickpocket','The Pickpocket takes a charge when attacked.','The Quartermaster voluntarily spends a reserve to equip another player.'),
    powers:[power('Pass the battery','communication',[choose(),resource('give')]),
      probe('Monitor the frequency',2)],
    timing:'Any seat',uses:'Two scans, one transfer',
    brief:'Donate one of your own charges to another player’s limited power.',
    when:'Once, choose another living player. Transfer one unused charge from a different limited power of yours into one of theirs.',
    effect:'You start with two scans for voluntary activity. You can use both yourself or sacrifice one to give someone an extra use, even before they spend their first.',
    limit:'The recipient keeps their own ability. You learn no secret power names. A player with no suitable power cannot take a charge.',
    evidence:trace,prompt:'Do you trust the player asking for another shot?'});
  add({name:'Last Witness',side:neutral,portrait:'coroner',
    refs:{...bang('Renegade','The Renegade aims to outlive everyone, including the Sheriff.',
      'Be the only survivor at the end. The personal result runs alongside the winning team.',4),
      ...peer('renegade','The Renegade needs a mixed mission record and a fallen leader.',
        'The Last Witness cares only about being the sole survivor, regardless of which leader fell first.')},
    powers:[],goal:['sole_survivor'],timing:'At the result',uses:'Personal goal',
    brief:'Be the only player left alive when the table reveals the result.',
    when:'At the end of the game, count the living players after all death effects have settled.',
    effect:'If you are the only survivor, you earn a personal win alongside the team outcome. Assign this objective separately to combine it with any character.',
    limit:'This grants no attack or protection. Two survivors are one too many. If nobody survives, the objective fails.',
    prompt:'How will you arrange a final duel without giving away your agenda?'});

  // One sentence drives both directions of the guide, the schema and the interaction map.
  function link(first:string,second:string,relation:string,why:string) {
    const a=index(first), b=index(second);
    links.push([a,b,relation,why]);
    for(const [source,other] of [[a,b],[b,a]]) {
      roles[source].definition.roster.synergies.push({character:roles[other].id,relation,why});
    }
  }
  addSalem({add,power,step,link,roles,index});
  link('sleeper','insider','Deception','The Insider sees other visible Evil players but misses the Sleeper. Neither can safely coordinate a Fail with the other.');
  link('sleeper','seer','Clue','An absent Evil contact can still appear in the Seer’s private list.');
  link('sleeper','saboteur','Alternative','The Sleeper hides from Evil contacts. The Saboteur hides from the Seer. Neither protection implies the other.');
  link('insider','minion','Alternative','Both can submit Fail, but only the Insider starts with a list of visible allies.');
  link('insider','usurper','Clue','The Insider sees a teammate without learning which teammate needs the election. The Usurper has no list in return.');
  link('usurper','kingmaker','Timing','A late nomination can put the Usurper one successful captain vote away from a claim.');
  link('usurper','chancellor','Caution','The captain election happens first. Rejecting the Usurper’s proposed crew cannot withdraw a sealed claim.');
  link('chancellor','censor','Timing','The Chancellor reviews the team before actions. The Censor can recall its ballots before the result.');
  link('censor','cardsharp','Counter','The Cardsharp’s compulsory Pass remains fixed during the second ballot.');
  link('censor','inspector','Timing','The Inspector reads the submitted Fail record after the replacement ballots are locked.');
  link('martyr','assassin','Counter','An unblocked mission shot can expose the attacker to the Martyr. Saving the strike for the final avoids that reading.');
  link('martyr','soldier','Alternative','Both escape one direct mission strike. Only the Martyr attempts a private reading of the attacker.');
  link('gambler','judge','Evidence','A public wager proves activity even if the prediction was wrong.');
  link('gambler','bookmaker','Alternative','Both predict original Fails. The Gambler publicly identifies the bettor to earn a chance at a refill.');
  link('turncoat','executioner','Protection','The Turncoat can contribute one of the two shields needed to stop the Executioner.');
  link('pickpocket','gunslinger','Counter','A Gunslinger who saved a second shot risks paying the Pickpocket with that reserve.');
  link('thief','inheritor','Timing','A power stolen before an elimination is no longer in the fallen player’s inventory.');
  link('thief','assassin','Caution','If mission and final shots share a charge, the Thief cannot take either shot.');
  link('strategist','fortune-teller','Clue','A reading of one shared name can help interpret a comparison between two apparent allegiances.');
  link('strategist','veilwright','Deception','Distorting one member of the pair reverses the apparent comparison.');
  link('fortune-teller','veilwright','Deception','A disguised target can produce a convincing false reading even after a random draw.');
  link('recluse','sniper','Counter','The Sniper fires from outside the team. The Recluse requires the shooter to be on it.');
  link('recluse','guardian','Caution','Keeping attackers away also keeps a friendly Guardian from choosing the Recluse across mission boundaries.');
  link('scavenger','inheritor','Alternative','After a death the Scavenger restores a spent charge. The Inheritor takes an unused action from the fallen.');
  link('sniper','guardian','Protection','A direct shield still stops a shot from outside the mission.');
  link('survivor','quartermaster','Pairing','An extra charge can restore an escape option after the Survivor spends a second scan.');
  link('executioner','guardian','Counter','One shield cannot stop a double-strength strike. Another source of protection must cover the same player.');
  link('improviser','quartermaster','Pairing','A donated charge extends the recorder’s capacity. The Improviser still needs two spent charges to trigger the refill.');
  link('inheritor','second-chair','Alternative','The Second Chair receives a past clue. The Inheritor can use an untouched action later.');
  link('gunslinger','executioner','Caution','Two attackers can put several players in danger at the same reveal. Test this pairing with protection.');
  link('last-witness','renegade','Personal goals','The Last Witness needs everyone else eliminated. The Renegade can win personally with other survivors.');
  link('last-witness','gunslinger','Personal goals','Saving two shots creates a chance to end as the sole survivor even before a final strike.');
}
