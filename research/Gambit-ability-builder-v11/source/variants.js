// The same Rust crate validates, deals and adjudicates the guide and live games.
// The local Director may inspect all projections. Hosted clients only get their own.
function createRuleEngine(bytes){
 let api;
 const encoder=new TextEncoder(),decoder=new TextDecoder()
 return request=>{
   if(!api){
     if(!bytes)throw Error('Build the local rules module before simulating.')
     const mod=new WebAssembly.Module(Uint8Array.from(atob(bytes),c=>c.charCodeAt(0)))
     api=new WebAssembly.Instance(mod,{}).exports
   }
   const body=encoder.encode(JSON.stringify(request))
   const address=api.reserve_input(body.length)
   if(!address)throw Error('This game is too large to resume.')
   new Uint8Array(api.memory.buffer,address,body.length).set(body)
   const length=api.invoke()
   const answer=JSON.parse(decoder.decode(new Uint8Array(api.memory.buffer,api.output(),length)))
   if(answer.error)throw Error(answer.error)
   return answer.ok
 }
}

function installFormats(){
 const engine=createRuleEngine(kernelBytes)
 const modal=el('v9'),bar=el('v9-bar'),body=el('v9-content'),foot=el('v9-foot'),title=el('v9-title')
 // A gallery file can open the dialog while the builder is hidden.
 document.body.append(modal)
 const formats={mission:'Avalon',election:'Secret Hitler',hunt:'Werewolf',hearing:'Salem',marshal:'BANG!'}
 // Rules 1 follows the reference game. Rules 0 is Gambit classic, which is frozen.
 const rulesetKey='gambit.formats.ruleset'
 let ruleset=defaultRuleset
 try{const saved=localStorage.getItem(rulesetKey);if(saved!==null)ruleset=Number(saved)===1?1:0}catch{}
 const starters=()=>ruleset?variantDefaults:variantClassic
 const isReference=(config=game)=>config.rules===1
 const secretDeal=(config=game)=>isReference(config)&&['hearing','marshal'].includes(config.mode)
 const rulesets={1:'Reference rules',0:'Gambit classic'}
 const newDesc={mission:'The captain proposes a full crew and everyone votes on it. Once Good passes enough missions, Evil gets one guess at a Seer in play.',election:'Elect a captain and deputy. Enact orders from one shared deck and use the powers they unlock.',hunt:'The wolves agree on a victim by night. By day the village decides who to eliminate.',hearing:'Accuse players to reveal their hidden trial cards. A Conspiracy passes those cards on, and allegiance with them.',marshal:'Characters are public and identities are secret. Play cards, take hits and outlast your enemies.'}
 const modules={mission:{lady:'Lantern · examine a player after missions 2 to 4',extraFail:'Saboteur’s extra Fail · a Gambit house rule',anyOrder:'Free order · the captain also picks the mission'},hunt:{sheriff:'Sheriff · counts twice when eliminating',recruit:'Recruited Minion · wolves pick one who keeps their role',together:'Simultaneous nominations · shorter days'}}
 const ultimateOnly=['recruit','together']
 const fits=(c,o)=>!!modules[c.mode]?.[o]&&(c.edition==='ultimate'||!ultimateOnly.includes(o))
 const editions={ultimate:'Ultimate · quiet first night, majority vote, wolves win at parity',millers:'Miller’s Hollow · nightly hunts, most votes, wolves must outlast everyone'}
 const newGoals={mission:['points'],election:['usurper','open','quiet'],hunt:['packGone','parity','goodGone'],hearing:['cleared','goodGone'],marshal:['marshalDown','outlawsGone']}
 const newGoalText={points:'Missions passed or failed',usurper:'Usurper elected deputy after Quiet orders',packGone:'Last wolf eliminated',parity:'Wolves equal everyone else',goodGone:'Nobody else is left',cleared:'Every Witch card revealed',marshalDown:'Marshal eliminated',outlawsGone:'Every Outlaw and Renegade eliminated'}
 const goalText=(k,config=game)=>isReference(config)&&newGoalText[k]||goals[k]
 const desc={mission:'Choose a crew, submit secret ballots and weigh the evidence at trial.',election:'Choose two officials. Compare their accounts against the order they enact.',hunt:'Survive a hidden hunt and use private clues to guide the vote at dawn.',hearing:'Decide what to disclose. Investigate a night strike and judge the evidence.',marshal:'Protect the Marshal or bring down the law. Manage your hand, range and reactions.'}
 const phaseLabels={council:'Council',mission:'Mission',trial:'Trial',election:'Election',orders:'Private orders',hunt:'Hunt',investigate:'Investigation',dawn:'Dawn',vote:'Day vote',disclose:'Disclosure',strike:'Night strike',hearing:'Hearing',turn:'Card turns'}
 const goals={leaders:'Leader deaths',points:'Mission points',usurper:'Usurper elected after Quiet orders',open:'Open orders',quiet:'Quiet orders',packGone:'Last wolf eliminated',parity:'Pack parity after vote',cleared:'Last Evil player out',strikes:'Unblocked night strikes',goodGone:'Last Good player out',marshalDown:'Marshal dies',outlawsGone:'Marshal survives last outlaw'}
 const fallback={draw:'Declare a draw',survivors:'Most survivors',vote:'One final vote',sudden:'Sudden death',good:'Good wins',evil:'Evil wins'}
 const effects={heal:'Heal a wound',shield:'Protect a player',investigate:'Investigate',attack:'Strike',crosswind:'Observe two players'}
 const classicActions={attack:'Attack',shield:'Shield',heal:'Treat',reach:'Extend range',draw:'Draw'}
 const tableActions={
   marshal:{attack:'Attack one player in range',shield:'Avoid an attack',heal:'Recover one health, except with two players left',saloon:'Everyone recovers one health',draw:'Draw cards',store:'Everyone picks a revealed card',panic:'Take a card from a neighbor',strip:'Discard anyone’s card',gatling:'Attack everyone else',raid:'Everyone else shows an attack or is hit',duel:'Trade attack cards until one player stops',mustang:'Others see you one step farther',scope:'See others one step closer',barrel:'May draw against a shot. A Heart avoids it',jail:'Skip a turn unless a Heart appears. Never on the Marshal',dynamite:'Passes on until a Spade from 2 to 9 deals three damage',reach:'Weapon with range',volcanic:'Unlimited attacks on players one step away'},
   hearing:{accuse:'Add accusations',alibi:'Remove up to three accusations',arson:'Discard a hand',curse:'Discard a lasting card',robbery:'Move one hand to another player',scapegoat:'Move cards in play to another player',stocks:'Skip a turn',asylum:'Safe from the night kill',matchmaker:'Linked players die together',piety:'Double the accusations needed',cat:'Exposed when a Conspiracy appears',conspiracy:'Pass trial cards around the table',night:'The Witches choose a victim'}
 }
 const actionsFor=()=>secretDeal()?tableActions[mode]:classicActions
 const native={
   seer:'Receives private information about the opposition.',villager:'Use public information, discussion and votes.',assassin:'One shot while on the crew. Accuracy falls from 100% to 20%.', insider:'Recognizes allies in the opposition.',minion:'Work against Good without a special power.',
   vigilante:'Attempt a strike against a suspect.',saboteur:'Threaten an extra Fail on a mission.',guardian:'Protect another player from an attack.',crosswind:'Select two players. Learn privately if either acts on the next mission.',medic:'Treat another player’s wound.',usurper:'Win an election after the required number of Quiet orders.',
   hunter:'Protect a player during the hunt.',wolf:'Join the pack in choosing a target.',examiner:'Observe a suspect. A verified attempt counts even when blocked.',nightbinder:'Select a living target for the night strike.',magistrate:'Use credible evidence to bring a suspect to a hearing.',
   marshal:'Stay alive until the last outlaw falls.',deputy:'Keep the Marshal alive.',outlaw:'Bring down the Marshal.',renegade:'Pursue a personal win alongside the table result.'
 }
 const evil=new Set(['assassin','insider','minion','saboteur','usurper','wolf','nightbinder','outlaw'])
 const cap=v=>String(v).replace(/^[a-z]/,s=>s.toUpperCase())
 const toMap=a=>Object.fromEntries(a.map(v=>[v,cap(v)]))
 const alts={medic:'sanctuary',hunter:'watch-captain',wolf:'phantom',marshal:'gunslinger',deputy:'quartermaster',outlaw:'sniper','hedge-witch':'fortune-teller',changeling:'mimic',cupid:'charmer'}
 const art=r=>photo(Math.max(0,byId(alts[r]||r)))
 const clone=o=>structuredClone(o)
 const load=(key,empty)=>{try{return JSON.parse(localStorage.getItem(key))??empty}catch{return empty}}
 const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
 const key='gambit.formats.v1'
 const db=load(key,{drafts:{},copies:[],scores:[],sessions:[]})
 // Lovers was briefly an optional rule. Cupid is a character now.
 for(const c of [...Object.values(db.drafts),...db.copies.map(v=>v.config)])
   if(c?.options)c.options=c.options.filter(o=>fits(c,o))
 const persist=()=>{if(!save(key,db))notice='Browser storage full. Export this setup before leaving.'}
 // Earlier guides wrote classic drafts without a suffix. Keep them where they are.
 const slot=(m,n,rules)=>m+'-'+n+(rules===1?'-reference':'')
 const id=()=>slot(mode,size,ruleset)
 const preset=()=>clone(starters()[mode])
 let size=8,mode='mission',game=clone(starters()[mode]),activeTab='setup',custom=false,notice='',focus=0
 let lab=false,play=null,beforeReplay=null,runToken=0,runSeed=studyMeasurements.seed,runCount=100,mySeat=0,liveTimings=[]
 const configs=()=>[...new Set(game.phases.map(p=>p.type))]
 const has=p=>configs().includes(p)
 const field=(t,element)=>`<label>${text(t)}${element}</label>`
 const btn=(cmd,label,cls='',disabled=false,aria='')=>`<button type="button" data-vcmd="${text(cmd)}" class="${cls}" ${disabled?'disabled':''} ${aria?'aria-label="'+text(aria)+'" title="'+text(aria)+'"':''}>${text(label)}</button>`
 function menu(label,path,options,value,attrs=''){
   const items=Array.isArray(options)?toMap(options):options
   const missing=value!=null&&!Object.hasOwn(items,value)
   return field(label,`<select data-vfield="${text(path)}" ${attrs}>${missing?`<option selected value="${text(value)}">${text(value)} · missing</option>`:''}${Object.entries(items).map(([k,v])=>`<option value="${text(k)}" ${String(value)===k?'selected':''}>${text(v)}</option>`).join('')}</select>`)
 }
 const number=(label,path,value,min=1,max=20)=>field(label,`<input type="number" required min="${min}" max="${max}" data-vfield="${text(path)}" value="${text(value)}">`)
 const edit=(label,path,value,max=48)=>field(label,`<input maxlength="${max}" data-vfield="${text(path)}" value="${text(value)}">`)
 const check=(label,path,value)=>`<label class="v9-check"><input type="checkbox" data-vfield="${text(path)}" ${value?'checked':''}>${text(label)}</label>`
 const row=(...fields)=>`<div class="v9-controls">${fields.join('')}</div>`
 const line=(...fields)=>`<div class="v9-line">${fields.join('')}</div>`
 const section=(...parts)=>`<div class="v9-box">${parts.join('')}</div>`
 const note=s=>`<p class="v9-note">${text(s)}</p>`
 const alert=s=>`<div class="v9-alert">${text(s)}</div>`
 const stamp=(str,cls='')=>`<span class="v9-badge ${cls}">${text(str)}</span>`
 const heading=s=>`<h3>${text(s)}</h3>`
 const fold=(s,html)=>`<details class="v9-fold"><summary>${text(s)}</summary><div class="v9-block">${html}</div></details>`
 const editorTabs={setup:'Setup',roles:'Characters',phases:'Phases',cards:'Cards',wins:'Victory',simulate:'Simulate',files:'Saved games'}
 const standard=new Map()
 function defaultRoles(){
   if(!standard.has(id()))standard.set(id(),engine({op:'defaults',config:starters()[mode],n:size}))
   return standard.get(id())
 }
 const lineupRoles=()=>game.roles.length?game.roles:defaultRoles()
 const over=()=>[...new Set(lineupRoles())]
 const deck=()=>game.cards.deck
 const checkGame=()=>runnable(game)
 const shape=()=>JSON.stringify([kernelVersion,size,{...game,title:''}],(_,v)=>
   v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
 const stats=()=>db.scores.find(r=>r.shape===shape())
 // The shared rules provide effects and eligibility. The local guide contributes
 // artwork, reference names and links to its original mission descriptions.
 const rolesFromGuide=roles
 const guide=new Map(roles.slice(0,studio.builtin).map(r=>[r.id,r]))
 const phaseName=p=>phaseLabels[p]||({deal:'At the deal',death:'On elimination',passive:'Passive',final:'Final reveal',round:'Each round'})[p]||cap(p||'')
 const legacySide=r=>evil.has(r)?'evil':r==='renegade'?'neutral':'good'
 const alignment=r=>game.catalog===1&&book.has(r)?book.get(r).side:legacySide(r)
 const roleName=r=>guide.get(r)?.name||book.get(r)?.name||cap(r)
 const homePath=location.pathname.includes('/source/dist/')?'../../':''
 const newStudy=homePath+'formats-study/index.html'
 const reference=(r,m=mode)=>guide.get(r)?.references?.[formats[m]]
 function bookFor(config,count=size){
   const cards=engine({op:'catalog',config:{...config,catalog:1},n:count})
   return new Map(cards.map(row=>[row.id,row]))
 }
 const flexible=p=>p.alignment==='either'&&p.side!=='neutral'
 const sideLabel=p=>flexible(p)?'Either':cap(p.side)
 const teamTag=p=>secretDeal()?stamp('Side dealt in secret'):stamp(cap(p.side),'v9-'+p.side)
 let book=new Map(),browse=null
 function runnable(setup){
   try{engine({op:'validate',config:setup,n:size});return ''}
   catch(e){
     const seats=setup.roles.length?setup.roles:defaultRoles()
     if(isReference(setup)){
       const twin=seats.find((id,i)=>!['villager','minion','deputy','wolf','outlaw'].includes(id)&&seats.indexOf(id)<i)
       return twin?'Only one '+roleName(twin)+' can play. Change one of the duplicate slots.':e.message
     }
     const needs={usurper:'usurper',marshalDown:'marshal',outlawsGone:'marshal',strikes:'nightbinder'}
     for(const rule of setup.victory){
       const id=needs[rule.kind]
       if(id&&!seats.includes(id))return 'Add '+roleName(id)+' or remove “'+goals[rule.kind]+'” under Victory.'
     }
     const repeated=seats.find((id,i)=>!['villager','minion','deputy','wolf','outlaw'].includes(id)&&seats.indexOf(id)<i)
     if(repeated)return 'Only one '+roleName(repeated)+' can play. Change one of the duplicate slots.'
     return e.message
   }
 }
 function upgraded(source){
   return {...source,catalog:1}
 }
 function withCharacter(id,index=focus,side){
   const roles=lineupRoles().slice()
   roles[index]=id
   const next={...upgraded(game),roles}
   const sides={...game.sides}
   if(side)sides[id]=side
   for(const key of Object.keys(sides))if(!roles.includes(key))delete sides[key]
   if(Object.keys(sides).length)next.sides=sides
   else delete next.sides
   return next
 }
 function ranked(){
   const base=new Set(defaultRoles())
   const rank=r=>{
     if(base.has(r))return 0
     const analogue=reference(r)
     if(analogue)return ['Role','Secret role','Town Hall'].includes(analogue.kind)?1:2
     return guide.has(r)?3:4
   }
   const groups=['In the preset','Closest matches','Similar roles','Other characters','Format roles']
   return Array.from(book.values(),r=>({...r,rank:rank(r.id),section:groups[rank(r.id)]}))
     .sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name))
 }
 function quickChoice(r){
   const groups=new Map()
   for(const p of ranked()){
     if(!groups.has(p.section))groups.set(p.section,[])
     groups.get(p.section).push(`<option value="${text(p.id)}" ${r===p.id?'selected':''}>${text(p.name)} · ${text(sideLabel(p))}${p.blocked?' · conflict':''}</option>`)
   }
   return field('Quick assign · slot '+(focus+1),'<select data-vfield="role">'+[...groups].map(([label,opts])=>`<optgroup label="${label}">${opts.join('')}</optgroup>`).join('')+'</select>')
 }
 function phaseStamp(p){
   return stamp(phaseName(p.phase),'v10-when')+(p.adapted?stamp('Adapted','v10-adapted'):'')
 }
 function activeDescription(p){
   return `<div class="v10-text"><p>${text(p.ability)}</p>${p.objective?'<p class="v10-objective"><b>Goal</b> '+text(p.objective)+'</p>':''}</div>`
 }
 function originalPower(id){
   const base=guide.get(id)
   return base?fold('Original mission rules',note(base.when+' '+base.effect)+(base.goal?note('Personal goal · '+base.goal):'')):''
 }
 function compareRole(id){
   const panels=Object.entries(starters()).map(([key,config])=>{
     const p=bookFor(config).get(id)
     if(!p)return ''
     return `<div class="v10-compare" data-vmode="${key}">${line('<h4>'+text(formats[key])+'</h4>',teamTag(p))}
       ${row(phaseStamp(p))}${activeDescription(p)}${p.blocked?alert(p.blocked):''}</div>`
   })
   const open=browse?.fromGallery&&matchMedia('(min-width:801px)').matches
   return '<details class="v9-fold" data-compare-roles '+(open?'open':'')+'><summary>Compare all five starter presets</summary><div class="v9-block">'+
     note('Starter rules for '+size+' players. Current settings appear above.')+panels.join('')+'</div></details>'
 }
 function roleCard(p,controls=''){
   const analogue=reference(p.id)
   return `<div class="v10-case" data-vrole="${text(p.id)}"><div class="v10-profile">
    ${art(p.id)}<div><div class="v9-kicker">${text(formats[mode])}${analogue?' · '+text(analogue.name):''}</div>
    ${heading(p.name)}${row(teamTag(p),phaseStamp(p))}</div></div>
    ${activeDescription(p)}${p.blocked?alert(p.blocked):''}${controls}
    ${p.adapted?originalPower(p.id):''}${compareRole(p.id)}</div>`
 }
 function sideChoice(p,path){
   return !secretDeal()&&flexible(p)?menu('Assigned side',path,{good:'Good',evil:'Evil'},p.side):''
 }
 // Prefer a generic character on the correct side. Never replace someone
 // until the host chooses a destination and confirms the preview.
 function suggestedSlot(id){
   const seats=lineupRoles(),row=book.get(id)
   if(seats.includes(id))return seats.indexOf(id)
   const score=i=>(alignment(seats[i])===row.side?4:0)+(['villager','minion','deputy','wolf','outlaw'].includes(seats[i])?2:0)+(i===focus?1:0)
   const ordered=seats.map((_,i)=>i).sort((a,b)=>score(b)-score(a))
   return ordered.find(i=>!runnable(withCharacter(id,i)))??ordered[0]
 }
 function openCatalog(id,fromGallery=false){
   browse={id,fromGallery,query:'',team:'all',filter:'all',side:null,destination:fromGallery?suggestedSlot(id):focus}
   activeTab='roles'
   renderLab()
 }
 function previewRole(id){
   browse.id=id;browse.side=null;browse.fromGallery=false
   const area=el('v10-preview')
   area.innerHTML=previewHtml()
   area.scrollTop=0
   updateSelected()
   if(matchMedia('(max-width:800px)').matches){
     body.scrollTop=0
     area.focus({preventScroll:true})
   }
 }
 function previewHtml(){
   const {id,destination,side}=browse
   const seats=lineupRoles()
   const next=withCharacter(id,destination,side)
   const p=bookFor(next).get(id)
   const conflict=runnable(next)
   const options=Object.fromEntries(seats.map((r,i)=>[i,`${i+1} · ${roleName(r)}`]))
   const placement=row(menu('Format','previewFormat',formats,mode),menu('Destination slot','destination',options,destination),sideChoice(p,'previewSide'))
   const target=seats[destination]
   const same=target===id&&alignment(id)===p.side&&game.catalog===1
   const action=same?'View current slot':conflict?'Keep in draft':target===id?'Update assignment':'Replace '+roleName(target)
   return roleCard(p,placement+(conflict&&conflict!==p.blocked?alert(conflict):'')+
     row(btn('placeRole',action,'v9-primary'),btn('leaveBrowse','Cancel')))
 }
 function updateSelected(){
   for(const b of body.querySelectorAll('[data-preview-id]'))b.setAttribute('aria-pressed',String(b.dataset.previewId===browse.id))
 }
 function resultRows(){
   const tokens=browse.query.trim().toLowerCase().split(/\s+/)
   const include=p=>{
     if(browse.team!=='all'&&p.alignment!==browse.team)return false
     if(browse.filter==='adapted'&&!p.adapted||browse.filter==='matches'&&p.rank>2||browse.filter==='blocked'&&!p.blocked)return false
     const r=guide.get(p.id)
     return tokens.every(t=>[p.name,p.ability,p.objective,phaseName(p.phase),r?.alias,r?.former,r?.keywords,reference(p.id)?.name].join(' ').toLowerCase().includes(t))
   }
   const list=ranked().filter(include)
   const seats=lineupRoles()
   const rows=list.map((p,i)=>{
     const tag=reference(p.id)?.name
     const slots=seats.map((r,i)=>p.id===r?i+1:null).filter(Boolean)
     const location=slots.length?' · Slot '+slots.join(', '):''
     const section=i===0||p.rank!==list[i-1].rank?`<h4 class="v10-group">${text(p.section)}</h4>`:''
     return section+`<button type="button" class="v10-option" data-vcmd="previewRole:${text(p.id)}" data-preview-id="${text(p.id)}" aria-pressed="${browse.id===p.id}">
       ${art(p.id)}<span><span class="v10-role-name">${text(p.name)}</span>
       <span class="v10-minor">${text([sideLabel(p),phaseName(p.phase),tag].filter(Boolean).join(' · ')+location)}</span>
       <span class="v10-summary">${text(p.ability)}</span></span><span class="v10-arrow" aria-hidden="true">›</span></button>`
   }).join('')
   return `<div class="v10-count" role="status">${list.length} of ${book.size} roles</div>`+(rows||section(note('No roles match. Try a different name, trigger or side.'),btn('clearBrowse','Clear filters')))
 }
 function searchPanel(){
   return heading('Find a character')+
     note(guide.size+' character files and '+(book.size-guide.size)+' format roles. Preview a character before assigning a slot.')+
     `<div class="v10-search">${field('Search names and powers',`<input type="search" id="v10-search" value="${text(browse.query)}" placeholder="Name, clue or effect" autocomplete="off">`)}
       ${menu('Alignment','browseTeam',{all:'All sides',good:'Good',evil:'Evil',either:'Either'},browse.team)}
       ${menu('Show','browseFilter',{all:'All roles',matches:formats[mode]+' matches',adapted:'Adapted',blocked:'Conflicts'},browse.filter)}</div>`+
     '<div id="v10-results">'+resultRows()+'</div>'
 }
 function refreshRows(){
   const list=el('v10-results')
   list.innerHTML=resultRows()
   list.scrollTop=0
 }
 function tryCast(){
   const key=readNew('targetFormat')
   if(!key||key===mode)return
   const setup=upgraded(clone(starters()[key]))
   const toBook=bookFor(setup)
   setup.roles=lineupRoles().map(r=>toBook.has(r)?r:'villager')
   for(const role of setup.roles)if(flexible(toBook.get(role))){
     const side=alignment(role)
     if(['evil','good'].includes(side))(setup.sides??={})[role]=side
   }
   mode=key;game=setup;custom=false;focus=mySeat=0
   notice='Cast copied to '+formats[mode]+'. Check the new powers and goals.'
   saveDraft()
   return renderLab()
 }
 function saveDraft(preserve=true){
   const old=db.drafts[id()]
   if(preserve&&!custom&&old&&JSON.stringify(old)!==JSON.stringify(game)){
     const copy=clone(old)
     copy.title='Prior draft · '+copy.title.slice(0,32)
     db.copies.unshift({config:copy,n:size})
     notice='Your previous draft is in Saved games.'
   }
   custom=true;db.drafts[id()]=clone(game);persist()
 }
 function choose(format,num,origin='draft'){
   size=num;mode=format
   custom=origin!=='original'&&!!db.drafts[id()]
   game=custom?clone(db.drafts[id()]):preset();focus=0;mySeat=0
 }
 function setRules(value){
   ruleset=Number(value)
   try{localStorage.setItem(rulesetKey,String(ruleset))}catch{}
   standard.clear()
   choose(mode,size)
 }
 function rulesPicker(){
   const picks=isReference()?[
     mode==='hunt'?menu('Edition','edition',editions,game.edition):'',
     ...Object.entries(modules[mode]||{}).filter(([k])=>fits(game,k)).map(([k,label])=>check(label,'option.'+k,(game.options||[]).includes(k)))].join(''):''
   return picks?section('<h4>Optional rules</h4>',row(picks)):''
 }
 function intro(){
   return row(menu('Rules','ruleset',rulesets,ruleset),menu('Inspiration','format',formats,mode),menu('Seats','size',[5,6,7,8,9,10],size),menu('Version','versionChoice',{original:'Original preset',...(db.drafts[id()]?{draft:'Local draft'}:{})},custom?'draft':'original'))+
   `<div class="v9-brand">${art(({mission:'seer',hunt:'hunter',hearing:'examiner',marshal:'marshal',election:'usurper'})[mode])}<div><div class="v9-kicker">${text(formats[mode])} · ${size} seats</div>${heading(game.title)}</div></div><p>${text((isReference()?newDesc:desc)[mode])}</p>`+rulesPicker()+
     line(btn('tab:roles','Explore '+guide.size+' characters','v9-primary'),'<a href="'+newStudy+'" target="_blank" rel="noopener">'+(isReference()?'Archived classic results ↗':'Five-format results ↗')+'</a>')+
     row(number('Round limit','limit',game.limit,1,isReference()?100:20),menu('At the limit','fallback',fallback,game.fallback),check('Wounds','wounds',game.wounds))+
   section(line('<h4>Order of play</h4>',btn('tab:phases','Edit phases')),`<p>${game.phases.map(p=>text(phaseLabels[p.type])).join(' → ')}</p>`,note(isReference()?'Goals are checked as soon as they happen.':'Victory rules apply in the order below.'),...game.victory.map((v,i)=>`<div><b>${i+1}.</b> ${text(ruleName(v))}</div>`),row(btn('tab:wins','Edit victory rules'),btn('tab:cards','Build cards')))+
   (isReference()?note('These rules follow the reference game. The archived win rates measured Gambit classic and do not apply here.'):'')+
   note('Each format has its own Gambit rules. A change creates a draft for this format and seat count. The preset stays available.')+
   (mode==='mission'?section('<h4>Looking for the two measured lineups?</h4>',note('Use the original mission simulator to compare the archived Witness and Judge lineup with the two swaps.'),btn('lab','Open Avalon lab')):'')
 }
 const timing={now:'At the event',round:'End of round',end:'Final reveal'}
 const needValue=k=>['points','open','quiet','usurper','strikes'].includes(k)
 const ruleName=v=>goalText(v.kind)+(needValue(v.kind)?' · '+v.threshold:'')+(isReference()?'':' · '+timing[v.timing])
 const disabled=a=>!a.enabled?'Turned off':a.effect==='heal'&&!game.wounds?'Needs Wounds':[a.activate,a.observe,a.resolve,a.clock].find(x=>x!=='round'&&!has(x))?'Needs a missing phase':liveTimings[game.abilities.indexOf(a)]===false?'No complete timing window before the limit':''
 const nativeEffect={crosswind:'crosswind',vigilante:'attack',medic:'heal',hunter:'shield',guardian:'shield',seer:'investigate'}
 function skill(role,effect){
   const derived=game.catalog===1&&nativeEffect[role]===effect&&book.get(role)?.phase
   const phase=(derived&&has(derived)?derived:null)||({shield:['hunt','mission','strike'],attack:['mission'],investigate:['investigate'],crosswind:['mission']})[effect]?.find(has)||configs()[0]||'mission'
   return {role,effect,activate:phase,observe:phase,resolve:phase,clock:has('mission')?'mission':'round',enabled:true}
 }
 function roleDetail(r){
   if(r==='seer'&&mode==='mission')return 'At the deal, see Evil players except the Saboteur. You lead Good when leader victories apply.'
   if(r==='seer'&&mode==='hunt'&&!game.abilities.some(a=>a.role===r&&a.effect==='investigate'))return 'Investigate a living player each night and learn their apparent side privately.'
   if(r==='usurper'){
     const rule=game.victory.find(v=>v.kind==='usurper')
     return rule?'Win a qualifying election after '+rule.threshold+' Quiet orders.':'The election victory condition is off.'
   }
   if(r==='renegade')return [game.objective.survive?'Survive the game':'',game.objective.protectBoth?'Protect one player of each faction':''].filter(Boolean).join(' · ')||'No objective selected.'
   if(r==='medic'&&!game.wounds)return 'Healing unavailable. Enable Wounds or give the Medic another power.'
   if(game.abilities.some(a=>a.role===r&&a.effect===nativeEffect[r]))return 'The preset ability is overridden here. Its default rule was “'+native[r]+'”'
   return native[r]
 }
 function route(parts,current=''){
   return '<div class="v9-route">'+parts.map(p=>`<span class="${p===current?'v9-now':''}">${text(phaseLabels[p]||p)}</span>`).join('<b aria-hidden="true">→</b>')+'</div>'
 }
 // Each row reads left to right. The middle step is where something changes.
 function referenceMap(){
   const edges=[],add=(from,action,to)=>edges.push(route([from,action,to]))
   const option=k=>(game.options||[]).includes(k),roles=over(),uses=r=>roles.includes(r)
   if(mode==='mission'){
     add('Captain',option('anyOrder')?'Picks a mission and its crew':'Proposes the whole crew','Everyone votes')
     if(option('anyOrder'))add('Two passed missions','Unlock the fifth','Next captain')
     add('Rejected crew','Captaincy moves on','Five in a row give Evil the game')
     add('Approved crew','Secret Pass or Fail','Mission result')
     add('Mission 4 with 7 or more seats','Two Fails needed','Failed mission')
     if(uses('seer'))add('Evil names'+(uses('saboteur')?' except the Saboteur':''),'At the deal','Seer')
     if(uses('oracle'))add('Seer'+(uses('phantom')?' and Phantom':''),'Unmarked names','Oracle')
     if(uses('seer'))add('Enough passed missions','Evil names the Seer','Evil or Good wins');else add('Enough passed missions','No Seer to guess','Good wins')
     if(option('lady'))add('Lantern holder','Learns one side in private','Lantern moves on')
   }else if(mode==='election'){
     add('Captain','Nominates a deputy','Everyone votes')
     add('Last officials','Term limits','Next nomination')
     add('Three failed governments','Top order takes effect','No power, limits cleared')
     add('Three orders','Captain discards, deputy enacts','Public order')
     add('Quiet orders','Unlock a power','Peek, investigate, special election or execution')
     const crown=game.victory.find(v=>v.kind==='usurper');if(crown)add(crown.threshold+' Quiet orders','Usurper elected deputy','Evil wins')
     add('Execution','Usurper falls','Good wins')
     add('Five Quiet orders','Both officials agree','Veto')
   }else if(mode==='hunt'){
     add('Wolves','Agree on one victim','Dawn')
     if(game.edition==='ultimate')add('First night','No hunt','First day')
     if(uses('seer'))add('Seer','Checks one player',game.edition==='ultimate'?'Learns their side':'Sees their role')
     if(uses('guardian'))add('Guardian',game.edition==='ultimate'?'Protects someone else':'Protects anyone','Not the same player twice in a row')
     if(uses('minion'))add('Minion and wolves','Know each other','Seer sees the Minion as Good')
     if(game.edition==='ultimate'){add(option('together')?'Everyone nominates at once':'Any player nominates',option('together')?'Two or more names':'Another player seconds','More than half eliminates');if(!option('together'))add('Spared player','Discussion goes on','Next nomination or nightfall')}
     else add('Everyone','Most votes','A tie spares everyone')
     add('Death','Role revealed',uses('hunter')?'Hunter may take a last shot':'Check for a winner')
     if(option('sheriff')&&game.edition==='ultimate'&&!option('together'))add('Sheriff nominee','Another player seconds','More than half elects')
     if(uses('hunter')||option('sheriff'))add('Night deaths','All settled together','Then '+[uses('hunter')&&'the Hunter',option('sheriff')&&'the Sheriff’s badge'].filter(Boolean).join(' and '))
     if(option('sheriff'))add('Sheriff','Vote counts twice',game.edition==='ultimate'?'Village elects the next one':'Names an heir')
     if(option('recruit'))add('Wolves','Recruit a player on the first night','Minion who keeps their role')
     if(uses('changeling'))add('Changeling','Sees two spare roles','May become one of them')
     if(uses('cupid'))add('Cupid','Links two Lovers on the first night','If one dies, both die')
     if(uses('cupid'))add('Lovers from opposite sides','Leave their teams','Win as the last two')
     if(uses('hedge-witch'))add('Hedge Witch','Learns the victim','One cure and one poison per game')
   }else if(mode==='hearing'){
     add('Accusations','Seven points','One trial card revealed')
     add('Last hidden trial card or last Witch card','Revealed','That player dies')
     add('Last townsperson turned by a Conspiracy','Joins too late','Loses with the town')
     add('Night card','Witches agree on a victim','Constable protects, anyone may confess')
     add('Conspiracy card','Black Cat exposed, then everyone takes a card','Witches and Constable can move')
     add('A Witch card','Changes hands','New holder is a Witch for good')
     add('Night resolved','Discards reshuffled','Night hidden again')
   }else{
     add('Your turn','Draw two, play any number with one Warning shot','Discard to your health')
     add('Attack in range','Dodge, or draw for a barrel','Hit or miss')
     add('Last health','Field kit, unless two remain','Saved or eliminated')
     add('Fallen Outlaw','Identity revealed','Three-card bounty')
     add('Marshal shoots a Deputy','Identity revealed','Marshal discards everything')
     add('Marshal falls','One Renegade left alone','Renegade wins')
     add('Marshal falls','Anyone else alive','Outlaws win')
     add('Outlaws and Renegades fall','Marshal alive','Law wins')
   }
   for(const a of game.abilities.filter(a=>uses(a.role))){
     const reason=disabled(a)
     edges.push(note(roleName(a.role)+' · '+effects[a.effect]+(reason?' off · '+reason:''))+(reason?'':route([a.activate,a.observe,a.resolve])))
   }
   const cast=roles.map(id=>book.get(id)).filter(Boolean).map(p=>'<div class="v10-edge">'+route([p.name,phaseName(p.phase)])+
     (p.blocked?alert(p.blocked):note(p.ability))+(p.table||!p.adapted?'':note('Gambit addition · the reference game has no such power.'))+'</div>')
   edges.push(fold('Character triggers',cast.join('')))
   return '<div class="v9-block v9-edges"><div class="v9-kicker">Interactions</div>'+edges.join('')+'</div>'
 }
 function dealt(){
   const {state}=engine({op:'start',n:size,config:game,seed:1})
   const names=mode==='marshal'?state.players.map(p=>p.identity):state.tryal.trials.flat().map(t=>({witch:'Witch card',constable:'Constable card'})[t.kind]||'innocent card')
   const counts=new Map()
   for(const k of names)counts.set(k,(counts.get(k)||0)+1)
   return [...counts].sort((a,b)=>a[1]-b[1]).map(([k,c])=>stamp(c+' '+cap(c>1?k.replace(/y$/,'ie')+'s':k))).join('')
 }
 function interactionMap(){
   if(isReference())return referenceMap()
   const roles=over(),uses=r=>roles.includes(r),winning=k=>game.victory.some(rule=>rule.kind===k)
   const on=(r,e)=>uses(r)&&!game.abilities.some(a=>a.role===r&&a.effect===e)
   const edges=[]
   const add=(from,action,to)=>edges.push(route([from,action,to]))
   const informed=roles.filter(r=>['insider','assassin','saboteur','wolf','nightbinder'].includes(r))
   if(informed.length&&lineupRoles().filter(r=>alignment(r)==='evil').length>1)add('Evil names','Privately',informed.map(roleName).join(', '))
   if(mode==='mission'&&uses('seer'))add(uses('saboteur')?'Evil except Saboteur':'Evil names','At deal','Seer')
   if(has('mission')){
     add('Crew','Secret ballots','Mission score')
     if(uses('assassin'))add('Assassin’s attempt','Private identification · 60% on crew, 20% off','Good Witness')
     if(on('crosswind','crosswind'))add('Two players','Next mission activity','Crosswind')
   }
   if(has('trial'))add('Evidence',uses('judge')?'Judge':'Judge · slot 2','Trial vote')
   if(has('election')&&has('orders'))add('Officials','Private accounts','Public order')
   if(uses('usurper')&&winning('usurper'))add(game.victory.find(v=>v.kind==='usurper').threshold+' Quiet orders','Later Usurper election','Evil claim')
   if(has('hunt'))add('Pack','Hidden hunt','Dawn reveal')
   if(has('investigate')&&on('seer','investigate'))add('Apparent side','Private clue','Seer')
   if(has('vote'))add('Survivors','Day vote',winning('parity')?'Check pack parity':'Resolve vote')
   if(has('disclose'))add('Private facts','Optional disclosure','Table')
   if(has('strike'))add('Threat',uses('examiner')?'Examiner observes':'Resolve strike','Evidence')
   if(has('hearing'))add('Evidence','Magistrate','Hearing')
   if(['mission','hunt','strike'].some(has)){
     for(const r of ['guardian','hunter'])if(on(r,'shield'))add(cap(r),'Protection','Target')
   }
   if(game.wounds&&on('medic','heal'))add('Medic','Treatment','Wounded player')
   if(game.cards.enabled){
     const c=game.cards
     add('Deck',c.hands?'Private hand':'Phase draw',c.discard?'Discard spent cards':'Retire spent cards')
     if(c.reactions)for(const phase of game.phases)if(c.deck.some(d=>d.effect==='shield'&&d.phase===phase.type))
       add(phaseLabels[phase.type],phase.reaction==='sequential'?'First shield':'Private shield offers','Block attack')
     if(uses('renegade')&&(mode==='marshal'||game.catalog!==1)&&game.objective.protectBoth)add('Renegade','Shield both sides','Private objective')
   }
   for(const a of game.abilities.filter(a=>uses(a.role))){
     const reason=disabled(a)
     if(reason)edges.push(note(roleName(a.role)+' · '+effects[a.effect]+' off · '+reason))
     else edges.push(note(roleName(a.role)+' · '+effects[a.effect])+route([a.activate,a.observe,a.resolve]))
   }
   if(game.catalog===1){
     const catalogEdges=[]
     for(const id of roles){
       const p=book.get(id)
       if(!p||!p.phase)continue
       const related=guide.has(id)?linksFor(byId(id)).filter(link=>uses(rolesFromGuide[link.j]?.id)).map(link=>rolesFromGuide[link.j].name):[]
       const conflict=!!p.blocked
       catalogEdges.push('<div class="v10-edge">'+route([p.name,phaseName(p.phase)])+
         (conflict?alert(p.blocked):note(p.ability))+
         (p.objective?note('Goal · '+p.objective):'')+
         (related.length?'<small>Related files · '+text([...new Set(related)].join(', '))+'</small>':'')+'</div>')
     }
     edges.push(fold('Character triggers and goals',catalogEdges.join('')))
   }
   return '<div class="v9-block v9-edges"><div class="v9-kicker">Interactions</div>'+edges.join('')+'</div>'
 }
 function sidebar(problem){
   const result=stats()
   const seats=lineupRoles()
   const affinity=['good','evil','neutral'].map(side=>[side,seats.filter(r=>alignment(r)===side).length]).filter(x=>x[1])
   return `<div class="v9-kicker">${custom?'Custom draft':'Original preset'} · ${size} players</div>`+heading(game.title)+
     (problem?alert(problem):'<p class="v9-pass">✓ Valid game setup</p>')+
     (secretDeal()?(problem?'':row(dealt())+note('Dealt in secret, apart from the characters.')):row(...affinity.map(([side,count])=>stamp(count+' '+cap(side),'v9-'+side))))+
     route(game.phases.map(p=>p.type))+
     (activeTab==='cards'&&game.cards.enabled?`<div class="v9-card"><div class="v9-kicker">Deck · ${deck().reduce((t,d)=>t+d.copies,0)} cards</div>${deck().map(d=>`<p>${d.copies} × ${text(d.name)} · ${text(actionsFor()[d.effect])}</p>`).join('')}</div>`:'')+
     interactionMap()+
     (game.wounds&&!seats.includes('medic')&&!game.abilities.some(a=>a.effect==='heal'&&!disabled(a))&&!(game.cards.enabled&&deck().some(c=>c.effect==='heal'))?alert('No healing is available. Injured players may stay off missions.'):'')+
     (result?`<p>Good ${pct(result.good,result.total)} · Evil ${pct(result.evil,result.total)} · ${result.total} games</p>`:db.scores.some(r=>r.key===id())?'<p>Previous result is historical. Run this version to update it.</p>':'')+
     fold('Configuration JSON',`<pre>${text(JSON.stringify(game,null,2))}</pre>`)
 }

 function characterEditor(){
   const roster=lineupRoles()
   const r=roster[focus],p=book.get(r)
   const pick=roster.map((name,i)=>`<button type="button" class="v10-slot ${secretDeal()?'':'v10-'+alignment(name)}" data-vcmd="focus:${i}" aria-pressed="${i===focus}">
      ${art(name)}<span><span class="v10-slot-tag">${i+1} · ${text(secretDeal()?'Character':cap(alignment(name)))}</span><span>${text(roleName(name))}</span></span></button>`).join('')
   const hint=book.get(r)?.table?undefined:r==='seer'&&(game.catalog===1?mode==='mission':!has('investigate'))?undefined:nativeEffect[r]
   const skills=game.abilities.map((a,i)=>[a,i]).filter(([a])=>a.role===r)
   const steps=skills.map(([a,i])=>{
      const p='abilities.'+i+'.'
      const replaces=hint===a.effect
      const info=replaces?'Replaces the preset action. Remove this row to restore it.':r==='assassin'&&a.effect==='attack'?'Extra strike. The Assassin keeps the original mission shot.':'Additional ability. The character keeps its other powers.'
      return section(line(stamp(effects[a.effect]),btn('remove:abilities:'+i,'Remove')),note(info),row(check('Enabled',p+'enabled',a.enabled),menu('Effect',p+'effect',effects,a.effect)),
        row(menu('Activate',p+'activate',phaseLabels,a.activate),menu('Observe',p+'observe',phaseLabels,a.observe),menu('Resolve',p+'resolve',phaseLabels,a.resolve),menu('Count by',p+'clock',{round:'Completed round',...phaseLabels},a.clock)),
        disabled(a)?alert(disabled(a)+'. This power is inactive.'):note(a.effect==='crosswind'?'Observe the next occurrence after choosing two players. Only the observer gets the report.':'Effects run on the configured events. The clock controls injury timers.'))
   })
   const targetFormats=Object.fromEntries(Object.entries(formats).filter(([k])=>k!==mode))
   const legacy=game.catalog!==1
   const current=legacy?section(heading(roleName(r)),note(roleDetail(r))):
     roleCard(p,sideChoice(p,'assignedSide'))
   return line(heading('Characters'),btn('browse','Browse '+guide.size+' characters','v9-primary'))+
     line(`<div class="v9-kicker">${text(formats[mode])} · ${size} slots</div>`,btn('auto','Restore roster'))+
     (secretDeal()&&!game.roles.length?note('Every game deals these seats at random from the whole reference set. Change a slot to choose the cast yourself.'):'')+
     '<div class="v10-slots">'+pick+'</div>'+
     (legacy?section(note('This is a legacy setup. Choosing a new character or upgrading enables the full catalog. Save a copy first to keep the previous rules.'),btn('upgrade','Enable the full catalog','v9-primary')):'')+
     quickChoice(r)+current+
     (r==='renegade'&&!isReference()?section('<h4>Personal win</h4>',row(check('Survive','objective.survive',game.objective.survive),check(mode==='marshal'||legacy?'Shield both sides':'Take part in both outcomes','objective.protectBoth',game.objective.protectBoth))):'')+
     line('<h4>Ability timing</h4>',btn('skill','+ Add ability'))+
     (hint&&!skills.some(([a])=>a.effect===hint)?btn('native','Edit '+effects[hint]):'')+
     steps.join('')+(hint?note('Disabling a replacement also turns off the action it replaced.'):'')+
     fold('How this cast plays',over().map(id=>`<div class="v9-seat">${art(id)}<div><h4>${text(roleName(id))} × ${roster.filter(x=>x===id).length}</h4>${legacy?note(roleDetail(id)):activeDescription(book.get(id))}</div></div>`).join(''))+
     section('<h4>Try this cast in another format</h4>',note('Use the new format’s starter rules, timing and goals with these characters. Keep the current draft and save any previous draft for the new format as a named copy.'),
       row(menu('Try in','targetFormat',targetFormats,Object.keys(targetFormats)[0]),btn('tryCast','Copy cast')))
 }
 function toolsFor(group,i,label){
   const buttons=[['up','↑','Move up',!i],['down','↓','Move down',i+1===game[group].length],['remove','×','Remove',false]]
   if(group==='phases')buttons.splice(2,0,['repeat','+','Repeat',game.phases.length>=24])
   // Reference goals are all checked at once, so their order means nothing.
   if(group==='victory'&&isReference())buttons.splice(0,2)
   return `<div class="v9-tools">${buttons.map(([op,s,ex,dis])=>btn(op+':'+group+':'+i,s,'',dis,ex+' '+label+' '+(i+1))).join('')}</div>`
 }
 function phaseEditor(){
   const list=game.phases.map((p,i)=>section(line(stamp('Step '+(i+1)),toolsFor('phases',i,'phase')),row(menu('Phase',`phases.${i}.type`,phaseLabels,p.type),menu('Reactions',`phases.${i}.reaction`,{simultaneous:'Commit privately',sequential:'Respond in order'},p.reaction))))
   return heading('Sequence of play')+note('Read from top to bottom. Use + to repeat a phase. A complete sequence counts as one round. Reaction timing applies when cards can interrupt an action.')+
     row(number('Round limit','limit',game.limit,1,isReference()?100:20),check('Wounds','wounds',game.wounds))+
     list.join('')+row(menu('Add a phase','phaseNew',phaseLabels,Object.keys(phaseLabels)[0]),btn('add:phases','+ Add phase','',game.phases.length>=24))+
     (isReference()?note('Reference rules need this format’s own phases in this order.'):'')+
     note('Configure each power and its countdown under Characters. A removed phase can leave an ability without a trigger.')
 }
 function winEditor(){
   const extra=Object.fromEntries(Object.keys(goals).filter(k=>!game.victory.some(v=>v.kind===k)&&(!isReference()||newGoals[mode].includes(k))).map(k=>[k,goalText(k)]))
   return heading('Who wins?')+note(isReference()?'Goals are checked as soon as they happen. Their order here does not matter.':'Check eligible conditions in priority order. Move a higher priority condition up. At the round limit, the fallback applies only when no condition decides the result.')+
     game.victory.map((v,i)=>section(line(stamp((isReference()?'Goal ':'Priority ')+(i+1)),toolsFor('victory',i,'rule')),`<h4>${text(goalText(v.kind))}</h4>`,
       row(needValue(v.kind)?number('Threshold',`victory.${i}.threshold`,v.threshold):'',isReference()?'':menu('Check',`victory.${i}.timing`,timing,v.timing)))).join('')+
     (Object.keys(extra).length?row(menu('New condition','goalNew',extra,Object.keys(extra)[0]),btn('add:victory','+ Add condition')):'')+
     section(row(number('Round limit','limit',game.limit,1,isReference()?100:20),menu('Fallback','fallback',fallback,game.fallback)),note(isReference()?'The round limit is a safety stop. A game that reaches it with “Declare a draw” is reported as stalled, never as a normal result.':'If a final vote, tied survivor count or sudden death still leaves a tie, record a draw.'))
 }
 function cardsEditor(){
   const c=game.cards
   const feature={hands:'Private hands',discard:'Discard pile',equipment:'Equipment',range:'Range',reactions:'Reactions',reshuffle:'Recycle discards'}
   return line(heading('Card builder'),check('Enable deck','cards.enabled',c.enabled))+
     (!c.enabled?note('Add a deck to any format. You can schedule card turns between other phases. Cards stay saved when the deck is off.'):
     section(secretDeal()?'':row(...Object.entries(feature).map(([k,l])=>check(l,'cards.'+k,c[k]))),row(number('Starting hand','cards.handSize',c.handSize,1,5),check('Wounds','wounds',game.wounds)),note('Choose the reaction order under Phases. A spent card leaves the hand. With recycling on, the discard pile can return to play.'))+
     line(btn('card','+ Create card','v9-primary',c.deck.length>=32),btn('deck','Use starter deck'),has('turn')?'':btn('turn','Add card turns'))+
     c.deck.map((d,i)=>{
       const pre='cards.deck.'+i+'.'
       return section(line(stamp('Card '+(i+1)),btn('dropCard:'+i,'Remove')),row(edit('Card name',pre+'name',d.name,32),number('Copies',pre+'copies',d.copies,1,40)),
         row(menu('Effect',pre+'effect',actionsFor(),d.effect),number('Strength',pre+'power',d.power,1,secretDeal()?7:3),menu('Available in',pre+'phase',phaseLabels,d.phase)),
         row(menu('Target',pre+'target',{self:'Self',other:'Someone else',any:'Any player'},d.target),menu('Reveal on play',pre+'visibility',{private:'Private',public:'Public'},d.visibility)),
         secretDeal()?note(tableActions[mode][d.effect]+(d.suits?.length?' · '+d.suits.join(' '):'')):note(({attack:'Deal damage to a player in range.',shield:'Respond to an attack to protect its target.',heal:'Treat an injured player. Requires Wounds.',reach:'Equip to increase range. Requires equipment and range.',draw:'Draw cards from the deck.'})[d.effect]))
     }).join(''))
 }
 function saved(){
   const item=(v,i)=>section(line('<h4>'+text(v.config.title)+'</h4>',stamp(v.n+' seats')),note(formats[v.config.mode]+' · '+v.config.phases.map(p=>phaseLabels[p.type]).join(' → ')),row(btn('open:'+i,'Open as draft'),btn('download:'+i,'Export'),btn('delete:'+i,'Delete')))
   return heading('Saved games')+note('Drafts autosave by format and seat count. A named copy stays fixed when you edit the draft.')+
     section(row(edit('Name for this copy','newName',game.title),btn('save','Save a copy','v9-primary')),row(btn('export','Export setup'),btn('import','Import setup')))+
     db.copies.map(item).join('')+
     (db.sessions.length?heading('Saved playtests')+db.sessions.map((s,i)=>line(text(s.config.title)+' · '+s.seed+' · '+s.history.length+' decisions',btn('resume:'+i,'Resume'))).join(''):'')+
     fold('Local data and backups',note('Backup includes notes, personal characters, lineups, strategies and replays in this browser. Save a backup before changing file locations. Restore fills empty storage keys only. Only use your own files.')+row(btn('backup','Back up local data'),btn('restore','Restore backup')))
 }
 function study(){
   const overviews=[['av-both','Witness and Judge','Keep the original Villager and Minion.','seer'],['av-swaps','Vigilante and Saboteur','Swap one Villager for the Vigilante and the Minion for the Saboteur.','vigilante']]
   const profiles=[...Object.keys(studyProfiles),'v8 baseline','Independent votes']
   return heading('Compare eight-player lineups')+note('Choose the same behavior, seed and play style for both lineups. Each deal holds the starting conditions constant. The original mission engine runs both tests.')+
     row(menu('Player behavior','policyNew',profiles,profiles[0]),menu('Play style','styleNew',gPresets,'mixed'),number('Seed','seed',runSeed,0,4294967295))+
     row(btn('seedValidation','Fresh deals'),btn('seedOld','Archive deals'))+
     '<div id="v9-projection" class="v9-block" aria-live="polite"></div>'+
     overviews.map(([id,name,desc,face])=>section(`<div class="v9-brand">${art(face)}<div><h4>${name}</h4>${note(desc)}</div></div>`,btn('study:'+id,'Set up 10,000 games','v9-primary'))).join('')+
     note('This loads the lineup into the mission builder. The undo button restores the last setup. Expand Intelligence & coordination in Simulate to change one setting at a time.')
 }
 function projectStudy(){
   const choice=readNew('policyNew')
   const behavior=gNormalizeBehavior(choice==='Independent votes'?{coordination:0}:studyProfiles[choice])
   const tag=Object.keys(gBehaviorDefaults).map(k=>behavior[k]).join('-')
   const rates=studyMeasurements.rates.filter(([key])=>key===tag)
   const selected=readNew('styleNew')
   const summary=[behavior.coordination+'% coordination',behavior.deduction+' deduction',behavior.bluffing+' bluffing',behavior.sharing+' sharing',behavior.mistakes+'% mistakes'].join(' · ')
   const rate=(id,style)=>{
     const entry=rates.find(([,lineup,profile])=>id===lineup&&style===profile)
     if(!entry)return '—'
     const score=100*entry[3]/studyMeasurements.n
     return '<span class="v9-rate '+(style==='random'?'':score>=45&&score<=55?'v9-inside':'v9-outside')+'">'+score.toFixed(2)+'%</span>'
   }
   el('v9-projection').innerHTML=note(summary)+(runSeed!==studyMeasurements.seed?note('Use Fresh deals to see estimates for the validation seed. Run each lineup below to measure the selected seed.'):
     '<div class="v9-scroll"><table><thead><tr><th>Good wins</th><th>Original</th><th>Swaps</th></tr></thead><tbody>'+
      Object.entries(gPresets).map(([k,v])=>'<tr class="'+(k===selected?'v9-selected':'')+'"><td>'+text(v)+'</td><td>'+rate('av-both',k)+'</td><td>'+rate('av-swaps',k)+'</td></tr>').join('')+
     '</tbody></table></div>'+note('Green highlights 45–55% Good across 10,000 games per cell. Random is a separate control.'))
 }
 function downloads(data,filename){
   const a=document.createElement('a'),source=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
   a.href=source;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(source),3000)
 }
 const storageKeys=['gambit.actors.notes.1','gambit.character.library.v1','gambit.character.library.v2','gambit.character.library.v3','gambit.practice.v1','gambit.practice.v2','gambit.practice.v3','gambit.replays.v2','gambit.strategies.v2','gambit.winTarget.v1',key]
 const wrapper=()=>({config:clone(game),n:size})
 function copyToDraft(v){
   mode=v.config.mode;size=v.n;game=clone(v.config);ruleset=isReference(v.config)?1:0;standard.clear();focus=mySeat=0;activeTab='setup';saveDraft(false)
 }
 function validWrapper(v){
   const c=v?.config
   if(!c||!Number.isInteger(v.n)||v.n<5||v.n>10||!Object.hasOwn(formats,c.mode)||c.version!==1)throw Error('Choose a Gambit format file for 5–10 players.')
   engine({op:'validate',config:c,n:v.n})
 }
 const file=el('v9-import')
 file.onchange=async()=>{
   try{
     const upload=file.files[0];if(!upload)return
     if(upload.size>8*1024*1024)throw Error('Choose a file smaller than 8 MB.')
     const obj=JSON.parse(await upload.text())
     if(file.dataset.kind==='restore'){
       if(obj.type!=='gambit-local-1'||!obj.items)throw Error('Choose a Gambit backup.')
       const items=storageKeys.filter(k=>typeof obj.items[k]==='string'&&localStorage.getItem(k)==null)
       for(const k of items)JSON.parse(obj.items[k])
       if(!items.length)throw Error('No empty collections to restore. Existing saves were preserved.')
       if(!confirm('Restore '+items.length+' local collections from your own backup and reload?'))return
       for(const k of items)localStorage.setItem(k,obj.items[k])
       location.reload();return
     }
     validWrapper(obj)
     if(db.drafts[slot(obj.config.mode,obj.n,obj.config.rules)]&&!confirm('Replace this format’s draft? Named copies stay intact.'))return
     copyToDraft(obj);notice='Imported as a local draft.'
   }catch(e){notice=e.message}
   renderLab()
 }


 const pct=(x,y)=>(100*x/y).toFixed(2)+'%'
 function simulator(){
   const result=stats()
   return heading('Playtest this format')+note((isReference()?'Automatic players are simple and untuned here, so win rates do not measure balance. ':'')+'These runs use the shared room rules and automatic choices for local testing. The Avalon lab uses the original mission simulator with adjustable player strategies.')+
     row(number('Seed','seed',runSeed,0,4294967295),number('Games','runs',runCount,1,10000))+
     section(line('<h4>Batch</h4>',btn('batch','Run games','v9-primary',!!checkGame())),
       result?summary(result):note('Run a batch to estimate wins with these rules.'))+
     section('<h4>One game</h4>',row(menu('Play as','mySeat',Object.fromEntries(Array.from({length:size},(_,i)=>[i,'Seat '+(i+1)])),mySeat),btn('play','Play as a character','',!!checkGame()),btn('direct','Director','',!!checkGame())),note('Play privately as one seat or inspect all decisions as Director. You can save and rewind Director decisions.'))+
     (db.scores.length?fold('Recent batches',db.scores.map(r=>`<p>${text(r.title)} · ${text(r.key)} · ${r.total} games · ${pct(r.good,r.total)} Good · ${r.shape===shape()?'Matching rules':'Historical'}</p>`).join('')):'')
 }
 function summary(result){
   const {good,evil,draw,total,seed,independent=0,stalled=0}=result
   return `<div class="v9-line"><b>Good ${pct(good,total)}</b>${independent?`<b>Independent ${pct(independent,total)}</b>`:''}<b>Evil ${pct(evil,total)}</b></div><div class="v9-result"><span style="width:${pct(good,total)}"></span>${independent?`<span class="v11-independent" style="width:${pct(independent,total)}"></span>`:''}<span style="width:${pct(evil,total)}"></span></div>`+
     note(`${total} games · ${draw} draws${stalled?' ('+stalled+' stalled)':''} · ${result.personal} personal wins · Seed ${seed}`)+
     Object.entries(result.reasons).map(([why,count])=>line(text(why),stamp(count))).join('')+
     row(btn('first','Replay first deal'),btn('result','Export result'))
 }
 function commandArgs(){return {n:size,config:game}}
 async function batch(){
   const token=++runToken,identity=shape()
   const result={total:runCount,key:id(),title:game.title,seed:runSeed,shape:identity,good:0,evil:0,draw:0,independent:0,stalled:0,personal:0,reasons:{}}
   bar.innerHTML='';body.innerHTML=`<div class="v9-layout"><div class="v9-paper v9-block">${heading('Playing '+result.total.toLocaleString()+' games')}<progress id="v9-progress" max="${result.total}" value="0"></progress><span id="v9-count" role="status"></span></div></div>`
   foot.innerHTML=btn('cancel','Stop run')
   let tick=performance.now()
   try{
     for(let i=0;i<result.total;i++){
       if(token!==runToken)return
       const r=engine({...commandArgs(),op:'auto',seed:(result.seed+i)>>>0})
       if(!['good','evil','draw','independent'].includes(r.winner))throw Error('No valid result for game '+(i+1))
       result[r.winner]++
       if(r.stalled)result.stalled++
       result.personal+=Array.isArray(r.personalWins)?r.personalWins.length:Number(r.personalWins||0)
       result.reasons[r.reason]=(result.reasons[r.reason]||0)+1
       if(performance.now()-tick>35||!i){
         el('v9-progress').value=i+1;el('v9-count').textContent=(i+1)+' / '+result.total
         await new Promise(res=>setTimeout(res,0));tick=performance.now()
       }
     }
     if(token!==runToken)return
     db.scores=[result,...db.scores].slice(0,20)
     notice='Batch complete.';persist()
   }catch(e){notice='Stopped without saving partial results. '+e.message}
   renderLab()
 }
 const nextSeat=()=>play.turn.choices.findIndex(x=>x!==null)
 function decide(s,pick){
   const {turn,history}=play
   const next=engine({op:'act',n:size,state:turn.state,seat:s,choice:pick})
   history.push({seat:s,choice:pick,label:turn.views[s].options[pick],phase:turn.views[s].phase})
   play.turn=next
 }
 function advance(auto=false){
   for(let i=0;i<4096;i++){
     const s=nextSeat()
     if(play.turn.state.winner){renderPlay();return}
     if(s<0)throw Error('No decisions are available for this phase.')
     // Online, idle seats answer too, so nobody can count who acts. Offline they can pass.
     if(!auto&&!play.turn.views[s].idle&&(play.director||s===mySeat)){renderPlay();return}
     decide(s,play.turn.choices[s])
   }
   throw Error('Stopped after 4,096 decisions. Review the phase order.')
 }
 function startPlay(director,seed,history=[],skip=false){
   book=bookFor(game)
   const turn=engine({op:'start',...commandArgs(),seed})
   play={director,seed,turn,history:[]}
   for(const d of history){
     if(nextSeat()!==d.seat||play.turn.views[d.seat].options[d.choice]!==d.label)throw Error('This recording uses a different rules version.')
     decide(d.seat,d.choice)
   }
   advance(skip)
 }
 function showState(v,i,detail){
   const person=v.players[i]
   return `<div class="v9-brand">${art(v.role)}<div><div class="v9-kicker">${text(person.name)} · ${text(v.identity?cap(v.identity):v.side)} ${person.alive?person.wounded?' · wounded':'':' · out'}</div>${heading(roleName(v.role))}</div></div>`+
     (game.catalog===1&&book.has(v.role)?activeDescription(v.objective?{...book.get(v.role),objective:v.objective}:book.get(v.role)):'')+
     (v.trials?.length?row(...v.trials.map(t=>stamp(t.name+(t.revealed?' · revealed':'')))):'')+
     (v.hand.length?row(...v.hand.map(c=>stamp(c))):'')+
     (v.equipment?.length?note('Equipped · '+v.equipment.join(', ')):'')+
     (detail?`<ol class="v9-log">${[...v.log].reverse().map(l=>`<li>${text(l)}</li>`).join('')}</ol>`:'')
 }
 const seatFacts=p=>[
   p.roleName,p.identity&&cap(p.identity),p.health!=null&&p.alive&&p.health+' of '+p.maxHealth+' health',
   p.handCount!=null&&p.alive&&p.handCount+' in hand',p.trialsHidden!=null&&p.alive&&p.trialsHidden+(p.trialsHidden===1?' hidden trial card':' hidden trial cards'),
   p.trialsShown?.length&&'Revealed '+p.trialsShown.join(', '),p.accusations&&p.accusations+(p.accusations===1?' accusation':' accusations'),p.stocks&&'In the stocks',
   p.equipment?.length&&'In play '+p.equipment.join(', ')].filter(Boolean).join(' · ')
 function tableFacts(v){
   const t=v.table,who=i=>v.players[i]?.name
   return [mode==='mission'&&'Passed '+v.score.good,mode==='mission'&&'Failed '+v.score.evil,t.mission&&'Mission '+t.mission,t.board&&'Missions left '+(t.board.flatMap((d,i)=>d===null?[i+1]:[]).join(', ')||'none'),t.mission!==null&&t.crewSize&&'Crew of '+t.crewSize,
     t.rejections!=null&&'Rejected '+t.rejections+' of 5',t.open!=null&&'Open '+t.open,t.quiet!=null&&'Quiet '+t.quiet,
     t.failures!=null&&'Failed governments '+t.failures+' of 3',t.captain!=null&&'Captain '+who(t.captain),t.deputy!=null&&'Deputy '+who(t.deputy),
     t.crew?.length&&'Crew '+t.crew.map(who).join(', '),t.lantern!=null&&'Lantern '+who(t.lantern),t.sheriff!=null&&'Sheriff '+who(t.sheriff),
     t.turn!=null&&'Turn '+who(t.turn),t.deck!=null&&'Deck '+t.deck,t.discard!=null&&'Discards '+t.discard].filter(Boolean)
 }
 function renderPlay(){
   const {turn,history,director,seed}=play
   const index=director?Math.max(nextSeat(),0):mySeat
   const v=turn.views[index],end=v.winner
   title.textContent=director?'Director':'Play as a character'
   bar.innerHTML=''
   const side=`<div class="v9-kicker">Round ${v.round} · ${text(game.title)}</div>`+route(game.phases.map(x=>x.type),v.phase)+
      (v.table?row(...tableFacts(v).map(x=>stamp(x))):v.score?row(stamp('Good '+v.score.good),stamp('Evil '+v.score.evil),has('strike')?stamp('Strikes '+v.score.strikes):''):'')+
      `<div>${v.players.map((p,i)=>line(text(p.name)+((director||end)&&!p.roleName?' · '+text(roleName(turn.views[i].role)):''),stamp(v.winners?.includes(i)?'Winner':!p.alive?'Out':p.wounded&&!v.table?'Wounded':p.personalWin?'Personal win':'In play'))+(v.table&&seatFacts(p)?note(seatFacts(p)):'')).join('')}</div>`+
      (director?fold('Inspect all seats',turn.views.map((x,i)=>showState(x,i,true)).join('')):'')
   const actions=end?section(heading(v.stalled?'Stalled':end==='draw'?'Draw':end==='independent'?v.winners.map(i=>v.players[i].name).join(' and ')+(v.winners.length>1?' win':' wins'):cap(end)+' wins'),`<p>${text(v.reason)}</p>`,v.personalWin?stamp('Personal win'):''):
     section(`<h4>${text(v.prompt)}</h4>`,row(...v.options.map((o,i)=>btn('answer:'+i,o))),btn('suggest','Use suggested choice'))
   const rewind=director&&history.length?row(menu('Rewind to decision','rewindChoice',Object.fromEntries(history.map((d,i)=>[i,(i+1)+'. '+v.players[d.seat].name+' · '+d.label])),history.length-1),btn('rewind','Rewind')):''
   layout(showState(v,index,false)+actions+rewind+'<h4>What this seat knows</h4>'+`<ol class="v9-log">${[...v.log].reverse().map(l=>`<li>${text(l)}</li>`).join('')}</ol>`,side)
   foot.innerHTML=`<span class="v9-status" role="status">Seed ${seed} · ${history.length} decisions</span>`+row(btn('exit','Setup'),btn('keep','Save replay'),end?'':btn('finish','Finish automatically','v9-primary'))
 }
 function layout(main,side){
   body.innerHTML=`<div class="v9-layout"><div class="v9-paper v9-block">${main}</div><aside class="v9-side">${side}</aside></div>`
 }
 function renderLab(keep=false){
   const prev=body.scrollTop
   if(!lab)book=bookFor(game)
   const problem=lab?'':checkGame()
   liveTimings=game.abilities.length?engine({op:'timings',...commandArgs()}):[]
   title.textContent=lab?'Avalon lab':'Game formats'
   const screens={setup:intro,roles:characterEditor,phases:phaseEditor,cards:cardsEditor,wins:winEditor,simulate:simulator,files:saved}
   bar.innerHTML=lab?'':`<div class="v9-tabs">${Object.entries(editorTabs).map(([key,label])=>btn('tab:'+key,label).replace('type="button"',`type="button" aria-pressed="${activeTab===key}"`)).join('')}</div>`
   const reportHref=location.pathname.includes('/source/dist/')?'../../balance/index.html':'balance/index.html'
   if(browse){
     body.innerHTML='<div class="v9-layout v10-browser"><div class="v9-paper v9-block">'+searchPanel()+'</div><aside id="v10-preview" class="v9-side" tabindex="-1" aria-live="polite">'+previewHtml()+'</aside></div>'
     foot.innerHTML='<span class="v9-status">Preview only · '+text(formats[mode])+' · '+size+' players</span>'+btn('leaveBrowse','Back to roster')
     body.scrollTop=0
     return
   }
   if(lab){
     layout(study(),'<div class="v9-kicker">Matched comparison</div>'+heading('Which lineup holds up?')+'<p>Both games start with five Good seats and three Evil seats. Only seats 3 and 8 change. Keep both the Judge and the Witness.</p>'+route(['Deal','Compare','Replay'])+'<p>The target is 45–55% Good under every nonrandom strategy, including mixed tables. Random is a separate check.</p><a href="'+reportHref+'" target="_blank" rel="noopener">Review the study ↗</a>')
     projectStudy()
   }else layout(screens[activeTab](),sidebar(problem))
   const label=notice||(lab?'No game rules change in this comparison.':custom?'Draft saved in this browser.':'Original preset · Edits start a local draft.')
   foot.innerHTML=`<span role="status" class="v9-status">${text(problem||label)}</span>`+(lab?btn('formats','Game formats'):row(btn('tab:files','Save / export'),activeTab!=='simulate'?btn('tab:simulate','Simulate','v9-primary',!!problem):btn('tab:setup','Edit setup')))
   notice='';body.scrollTop=keep?prev:0
   bar.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 function show(laboratory=false){
   browse=null;lab=laboratory;play=null;beforeReplay=null;activeTab='setup'
   if(lab)runSeed=studyMeasurements.seed
   choose(mode,n)
   if(!modal.open)modal.showModal()
   renderLab()
 }
 const readNew=k=>modal.querySelector('[data-vfield="'+k+'"]')?.value
 function runStudy(id){
   const strategy=readNew('styleNew'),profile=readNew('policyNew')
   const settings=profile==='Independent votes'?{coordination:0}:studyProfiles[profile]||{}
   const selected=winStudy.results.find(r=>r.preset==='v7-'+id&&r.size===8)
   if(!selected)throw Error('Archived lineup not found.')
   const countButton=b('sizes').querySelector('[data-size="8"]')
   if(n!==8){
     if(countButton)countButton.click()
     else {n=8;cfg=scratch[n]??=makeGame(n);seat=0;render()}
   }
   modal.close();seat=0
   setConfig(mapLineup({...clone(selected.config),preset:'custom',seed:runSeed},byId),false)
   openSimulator({count:10000,seed:runSeed,policy:'mixed',style:strategy,behavior:settings})
 }


 modal.addEventListener('change',e=>{
   const t=e.target,path=t.dataset.vfield;if(!path)return
   const value=t.type==='checkbox'?t.checked:t.type==='number'?t.valueAsNumber:t.value
   if(t.type==='number'&&(!t.reportValidity()||!Number.isInteger(value))){t.value=t.defaultValue;return}
   if(['policyNew','styleNew'].includes(path))return projectStudy()
   if(path==='browseTeam'||path==='browseFilter'){
     browse[path==='browseTeam'?'team':'filter']=value
     return refreshRows()
   }
   if(path==='previewFormat'){
     choose(value,size)
     book=bookFor(game)
     // A few roles exist in one format only.
     if(!book.has(browse.id))browse.id='villager'
     browse.destination=suggestedSlot(browse.id)
     browse.side=null
     renderLab()
     modal.querySelector('[data-vfield="previewFormat"]')?.focus({preventScroll:true})
     return
   }
   if(path==='destination'||path==='previewSide'){
     if(path==='destination')browse.destination=Number(value)
     else browse.side=value
     el('v10-preview').innerHTML=previewHtml()
     modal.querySelector('[data-vfield="'+path+'"]')?.focus({preventScroll:true})
     return
   }
   if(path==='targetFormat')return
   if(['goalNew','phaseNew','newName','rewindChoice'].includes(path))return
   if(path==='seed'){runSeed=value;if(lab)projectStudy();return}
   if(path==='runs'){runCount=value;return}
   if(path==='mySeat'){mySeat=Number(value);return}
   if(path==='format')choose(value,size)
   else if(path==='size')choose(mode,Number(value))
   else if(path==='versionChoice')choose(mode,size,value)
   else if(path==='ruleset')setRules(value)
   else if(path==='edition'){
     game.edition=value
     if(game.options)game.options=game.options.filter(o=>fits(game,o))
     game.victory=['packGone',value==='millers'?'goodGone':'parity'].map(kind=>({kind,threshold:1,timing:'now'}))
     saveDraft()
   }else if(path.startsWith('option.')){
     const key=path.slice(7)
     game.options=(game.options||[]).filter(o=>o!==key).concat(value?[key]:[])
     saveDraft()
   }
   else{
     if(path==='role')game=withCharacter(value)
     else if(path==='assignedSide')game=withCharacter(lineupRoles()[focus],focus,value)
     else{
       const segments=path.split('.'),key=segments.pop()
       const obj=segments.reduce((x,k)=>x[k],game)
       if(typeof obj[key]==='number'&&key==='copies'&&obj.suits?.length&&obj.suits.length!==value)delete obj.suits
       obj[key]=value
       if(path==='cards.enabled'&&value&&!deck().length)game.cards=clone(secretDeal()?variantDefaults[mode].cards:variantClassic.marshal.cards)
     }
     saveDraft()
   }
   renderLab(true)
   modal.querySelector('[data-vfield="'+path+'"]')?.focus({preventScroll:true})
 })
 modal.addEventListener('click',e=>{
   const target=e.target.closest('[data-vcmd]');if(!target)return
   const [cmd,id2,idx]=target.dataset.vcmd.split(':'),index=Number(idx)
   const named=db.copies[Number(id2)]
   const invalid=()=>{const t=body.querySelector('input:invalid');if(t)t.reportValidity();return !!t}
   try{
     switch(cmd){
       case 'close':modal.close();return
       case 'lab':show(true);return
       case 'formats':show(false);return
       case 'seedValidation':case 'seedOld':
         runSeed=cmd==='seedOld'?810209923:studyMeasurements.seed
         modal.querySelector('[data-vfield="seed"]').value=runSeed
         return projectStudy()
       case 'study':if(!invalid())runStudy(id2);return
       case 'browse':return openCatalog(lineupRoles()[focus])
       case 'previewRole':return previewRole(id2)
       case 'leaveBrowse':browse=null;return renderLab()
       case 'clearBrowse':
         Object.assign(browse,{query:'',team:'all',filter:'all'})
         renderLab()
         return el('v10-search').focus()
       case 'upgrade':game=upgraded(game);break
       case 'placeRole':{
         const {id,destination,side}=browse
         focus=destination;browse=null
         if(lineupRoles()[focus]!==id||game.catalog!==1||(side&&alignment(id)!==side)){
           game=withCharacter(id,focus,side)
           saveDraft()
         }
         return renderLab()
       }
       case 'tryCast':return tryCast()
       case 'tab':browse=null;activeTab=id2;return renderLab()
       case 'focus':focus=Number(id2);return renderLab(true)
       case 'auto':game.roles=[];delete game.sides;focus=0;break
       case 'native':case 'skill':{
         if(game.abilities.length>=48)throw Error('Use at most 48 ability rows.')
         const role=lineupRoles()[focus]
         const effect=cmd==='native'?nativeEffect[role]:Object.keys(effects).find(k=>k!==nativeEffect[role]&&!game.abilities.some(a=>a.role===role&&a.effect===k)&&!(k==='heal'&&!game.wounds))
         if(!effect)throw Error('No unused abilities. Edit an existing one.')
         game.abilities.push(skill(role,effect));break
       }
       case 'add':
         if(id2==='phases'&&game.phases.length>=24)throw Error('Use at most 24 phases.')
         if(id2==='phases')game.phases.push({type:readNew('phaseNew'),reaction:'simultaneous'})
         else game.victory.push({kind:readNew('goalNew'),threshold:1,timing:'now'})
         break
       case 'up':case 'down':{
         const collection=game[id2],other=index+(cmd==='up'?-1:1)
         ;[collection[other],collection[index]]=[collection[index],collection[other]]
         break
       }
       case 'repeat':game.phases.splice(index+1,0,clone(game.phases[index]));break
       case 'remove':game[id2].splice(index,1);break
       case 'card':deck().unshift({name:'New card',effect:'attack',copies:1,power:1,phase:has('turn')?'turn':configs()[0]||'turn',target:'other',visibility:'public'});break
       case 'turn':if(game.phases.length>=24)throw Error('Use at most 24 phases.');game.phases.push({type:'turn',reaction:'sequential'});break
       case 'deck':game.cards=clone(secretDeal()?variantDefaults[mode].cards:variantClassic.marshal.cards);break
       case 'dropCard':deck().splice(+id2,1);break
       case 'save':{
         const title=readNew('newName').trim()
         if(!title)throw Error('Give this copy a name.')
         const copy=wrapper()
         copy.config.title=title;db.copies.unshift(copy)
         notice='Saved “'+title+'”.';persist();return renderLab()
       }
       case 'open':
         if(db.drafts[slot(named.config.mode,named.n,named.config.rules)]&&JSON.stringify(db.drafts[slot(named.config.mode,named.n,named.config.rules)])!==JSON.stringify(named.config)&&!confirm('Replace the draft with a copy of these rules?'))return
         copyToDraft(named);return renderLab()
       case 'delete':if(confirm('Delete this named copy?')){db.copies.splice(+id2,1);persist();renderLab()}return
       case 'download':case 'export':{
         const setup=named||wrapper()
         validWrapper(setup)
         downloads(setup,'gambit-'+setup.config.mode+'-'+setup.n+'.json');return
       }
       case 'backup':downloads({type:'gambit-local-1',items:Object.fromEntries(storageKeys.filter(k=>localStorage.getItem(k)).map(k=>[k,localStorage.getItem(k)]))},'gambit-local.json');return
       case 'restore':case 'import':file.dataset.kind=cmd;file.value='';file.click();return
       case 'batch':if(!invalid())batch();return
       case 'cancel':runToken++;notice='Stopped. Partial games discarded.';return renderLab()
       case 'result':downloads({...wrapper(),result:stats()},'gambit-batch.json');return
       case 'first':return startPlay(true,stats().seed,[],true)
       case 'direct':case 'play':if(!invalid())startPlay(cmd==='direct',runSeed);return
       case 'answer':case 'suggest':{
         const seat=nextSeat()
         decide(seat,cmd==='suggest'?play.turn.choices[seat]:+id2);return advance()
       }
       case 'keep':
         db.sessions.unshift({...wrapper(),history:play.history.slice(),seed:play.seed,director:play.director,mySeat,kernelVersion})
         db.sessions.length=Math.min(10,db.sessions.length)
         persist();foot.querySelector('.v9-status').textContent=notice||'Replay saved under Saved games.';return
       case 'resume':{
         const snap=db.sessions[+id2]
         // Classic rules are frozen, and every recorded choice is checked on replay.
         if(snap.kernelVersion!==kernelVersion&&isReference(snap.config))throw Error('Use the original guide version to resume this recording.')
         validWrapper(snap)
         beforeReplay={mode,size,game,custom,focus,mySeat,ruleset}
         mode=snap.config.mode;size=snap.n;ruleset=isReference(snap.config)?1:0;standard.clear();game=clone(snap.config);mySeat=snap.mySeat;focus=0;activeTab='simulate'
         return startPlay(snap.director,snap.seed,snap.history)
       }
       case 'finish':return advance(true)
       case 'rewind':return startPlay(true,play.seed,play.history.slice(0,+readNew('rewindChoice')))
       case 'exit':
         play=null
         if(beforeReplay){
           ;({mode,size,game,custom,focus,mySeat,ruleset}=beforeReplay)
           standard.clear()
           beforeReplay=null
         }
         activeTab='simulate';return renderLab()
       default:return
     }
     saveDraft();renderLab(true)
   }catch(error){
     const status=foot.querySelector('.v9-status')
     if(status){status.textContent=error.message;status.style.color='#ffab92'}
     else{notice=error.message;renderLab()}
   }
 })
 modal.addEventListener('keydown',e=>e.stopPropagation())
 modal.addEventListener('input',e=>{
   if(e.target.id!=='v10-search')return
   browse.query=e.target.value
   refreshRows()
 })
 content.addEventListener('click',e=>{
   const source=e.target.closest('[data-format-role]')
   if(!source)return
   const id=source.dataset.formatRole
   if(!guide.has(id))return
   const group=Object.keys(formats).find(k=>formats[k]===originFilter.value)
   if(group)mode=group
   // Gallery shortcuts are a preview. Opening them never edits the roster.
   lab=false;play=null;beforeReplay=null
   choose(mode,n)
   book=bookFor(game)
   if(!modal.open)modal.showModal()
   openCatalog(id,true)
 })
 modal.addEventListener('close',()=>{runToken++;play=null;browse=null})
 el('v10-report').href=newStudy
 if(location.pathname.includes('/source/dist/'))el('v9-report').href='../../balance/index.html'
 el('v9-open').onclick=()=>show()
 el('v9-study').onclick=()=>show(true)
 function routeLab(){
   if(!['#formats','#avalon'].includes(location.hash))return
   showMode(true)
   show(location.hash==='#avalon')
 }
 window.addEventListener('hashchange',routeLab)
 queueMicrotask(routeLab)

}
installFormats()
