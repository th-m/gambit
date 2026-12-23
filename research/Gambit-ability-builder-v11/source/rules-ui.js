// Game-level options are stored with each deal. Match on normalized rules so
// a view-only change or a different property order cannot break a match.
const gRuleTitles={leader:'Leader deaths',claim:'Election or team claim',parity:'Evil reaches parity',pack:'Last Evil player dies',objective:'Exclusive objective',points:'Mission points'};
const gRuleOrder=['leader','claim','parity','pack','objective','points'];
const gModeTitles={shared:'Shared victory',exclusive:'Exclusive victory',achievement:'Achievement only',team:'Needs team victory'};
const gToggles={
 medic:['Medic','A randomly chosen Good player can treat one injury on another player each mission.'],
 witness:['Witness','One random Good player can identify the shooter privately. Their chance is 60% on the crew and 20% off it. Stay silent, accuse or tip the Judge.'],
 renegadeEasy:['Relax the Renegade goal','Survive and serve on a pass and a fail. No leader death required.'],
 renegadeEscape:['Renegade escape','Dodge one direct strike after defenses.'],
 orders:['Private orders','The pair draws three orders. Compare their public accounts. Joint elections replace the Chancellor veto.'],
 termLimits:['Deputy term limits','Restrict who may serve on the next joint ticket.'],
 scan:['Investigator','Check one apparent side per mission. Replaces the Lamplighter or Seer’s opening power, otherwise goes to the first Good seat.'],
 hunt:['Pack hunt','Evil agrees on a single victim from the crew each night.'],
 dayVote:['Daytime vote','Living players vote after the night’s events.'],
 packRest:['Rest after hunting','Skip the next hunt after an attack.'],
 nightGuard:['Rotating guard','Protect a player from the hunt.'],
 nightRescue:['One rescue','Give the village a single chance to prevent a hunt.'],
 healerStrike:['Healer strike','Test the healer’s separate attack.'],
 salem:['Advance disclosure','Players may spend a fact before learning who the pack targeted.']
};
function gNormalizeRules(src={}){
 const obj={};
 for(const k of Object.keys(gToggles))if(src[k])obj[k]=true;
 if(src.rounds&&src.rounds!==5)obj.rounds=src.rounds;
 if(src.health&&src.health!=='classic')obj.health=src.health;
 if(src.usurper&&src.usurper!=='captain')obj.usurper=src.usurper;
 if(src.marshal&&src.marshal!=='off')obj.marshal=src.marshal;
 for(const k of ['witnessSeat','medicSeat','assassinCurve'])if(src[k]!=null)obj[k]=src[k];
 const order=src.priority||gRuleOrder;
 if(order.join()!==gRuleOrder.join())obj.priority=order;
 for(const k of gRuleOrder){
   const setting=src.victory?.[k],def=['pack','parity'].includes(k)?'off':'final';
   if(!setting||setting.time===def&&(def==='off'||!!setting.lock===(k==='claim')))continue;
   (obj.victory??={})[k]={time:setting.time,lock:!!setting.lock};
 }
 for(const [k,v] of Object.entries(src.objectives||{}).sort())if(v!=='shared')(obj.objectives??={})[k]=v;
 return obj;
}
function gRulesSummary(game){
 const r=game.rules||{},health={classic:'Classic',wounds:'Wounds',secrets:'Secrets'};
 const lines=[health[r.health]||'Classic',(r.rounds||5)+' missions'];
 if(r.assassinCurve)lines.push('Shot '+r.assassinCurve.join(' / ')+'%');
 if(r.usurper)lines.push('Election · '+({investigate:'early investigation',crew:'accepted crew',joint:'joint ticket',deputy:'deputy',captain:'captain'}[r.usurper]||'captain'));
 if(r.marshal&&r.marshal!=='off')lines.push('Marshal · '+r.marshal);
 for(const k in gToggles)if(r[k])lines.push(gToggles[k][0]);
 for(const key of (r.priority||gRuleOrder)){
   const v=r.victory?.[key];
   if(v)lines.push(gRuleTitles[key]+' · '+v.time+(v.time==='off'||v.time==='immediate'?'':v.lock?' (locked)':' (recheck)'));
 }
 if(r.priority)lines.push('First · '+gRuleTitles[r.priority[0]]);
 for(const [id,mode] of Object.entries(r.objectives||{}))lines.push(id+' · '+gModeTitles[mode]);
 return lines.join('  /  ');
}
function gHealingOnly(power){
 const steps=allSteps(power.steps);
 return steps.some(t=>t.op==='heal')&&steps.every(t=>['choose','heal','condition','decision','observe'].includes(t.op));
}
function gNeedsWounds(i,game){
 const def=roles[i]?.definition;
 return game.rules?.health!=='wounds'&&!!def?.powers.length&&!def.goal&&def.powers.every(gHealingOnly);
}
function gOptionsCheck(game,counts,block,add){
 const r=game.rules||{},wounds=r.health==='wounds',n=game.seats.length;
 const warn=(label,msg,ids=[])=>add('warn',label,msg,ids);
 const field=[...counts.keys()],has=id=>field.some(i=>roles[i].id===id);
 const hits=[],treatments=[];
 const evil=game.seats.filter(s=>s.side==='evil').length;
 if(r.victory?.parity?.time==='immediate'&&evil*2>=n)block('Evil wins at the deal','Use fewer Evil seats or check parity later.');
 if(r.assassinCurve&&(!Array.isArray(r.assassinCurve)||r.assassinCurve.length!==(r.rounds||5)||r.assassinCurve.some(x=>!Number.isFinite(x)||x<0||x>100)))block('Invalid shot curve','Choose one chance between 0 and 100 for every mission.');
 if(r.marshal&&r.marshal!=='off'&&typeof gMarshalSeat==='function'){
   const m=gMarshalSeat(game,roles);
   if(m<0)block('No eligible Marshal','Choose a random Good leader or add another Good seat besides the Renegade.');
   else if(game.leaders.good===game.seats[m].r)block('The Marshal cannot be the secret leader','Choose another Good leader or draw a random one.',game.seats[m].r);
 }
 if(r.assassinCurve&&!has('assassin'))block('The shot curve needs an Assassin','Add the Assassin or turn off mission shots in Game rules.');
 if(r.witness&&!has('assassin'))block('The Witness needs an Assassin','Deal the Assassin or turn off the Witness.');
 if(r.witness&&!r.assassinCurve)block('Enable a mission shot','Turn on mission shots to use the Witness.');
 if(r.renegadeEasy||r.renegadeEscape){
   if(!has('renegade')&&!game.seats.some(s=>roles[s.objective]?.id==='renegade'))block('No Renegade at the table','Deal the Renegade or turn off the Renegade experiments.');
 }
 if(r.salem&&!r.hunt&&!has('nightbinder'))block('No shared attack','Enable the pack hunt or deal the Nightbinder to use advance disclosure.');
 if(r.medic&&!wounds)block('The Medic needs Wounds','Change the health model or remove the Medic.');
 if(!r.hunt&&(r.nightRescue||r.healerStrike||r.packRest||r.nightGuard))block('Night powers need a hunt','Enable the pack hunt first.');
 for(const i of field){
   const role=roles[i],def=role.definition;
   let disabled=0;
   for(const p of def.powers){
     const s=allSteps(p.steps),heals=s.filter(t=>t.op==='heal');
     if(heals.length){
       if(wounds)treatments.push(...heals);
       else if(gHealingOnly(p))disabled++;
     }
     if(wounds)for(const t of s)if(t.op==='strike'&&t.wound&&t.wound.recovery!=='natural')hits.push([i,t.wound,p.label||p.id]);
   }
   if(disabled){
     if(gNeedsWounds(i,game))block(role.name+' needs Wounds','Choose Wounds or swap this healing character.',i);
     else warn(role.name+' · healing disabled','The other abilities remain available. Choose Wounds to heal injuries.',[i]);
   }
 }
 if(wounds&&!r.medic){
   const covered=w=>treatments.some(h=>(h.treatment==='any'||h.treatment===w.treatment)&&h.severity>=w.severity);
   const harm=w=>w.type==='persistent'?'The next hit kills before healing.':w.type==='fatal'?
     'Death follows after '+w.duration+' more completed mission'+(w.duration===1?'':'s')+'.':
     w.recovery==='either'?'Natural recovery takes '+w.duration+' completed mission'+(w.duration===1?'':'s')+'.':'This player stays off the crew until treated.';
   const warnings=new Set();
   for(const [i,w,power] of hits){
     if(covered(w))continue;
     const message=roles[i].name+' · '+power+' needs '+w.treatment+' at severity '+w.severity+' or higher. '+harm(w);
     if(!warnings.has(message))warn('Injuries without treatment',message+' Add a compatible healer or play as dealt.',[i]);
     warnings.add(message);
   }
   if((r.hunt||has('nightbinder'))&&!covered({treatment:'surgery',severity:1}))warn('No healer for the pack attack','A second hit on a persistent wound kills. Add a Medic or play as dealt.');
 }
 if(has('assassin')&&!field.some(i=>roles[i].definition.powers.some(p=>allSteps(p.steps).some(s=>['prevent','redirect'].includes(s.op)))))warn('No direct protection','The Assassin has no shield or escort to overcome.');
}
const gTableRules=(()=>{
 const dialog=document.createElement('dialog');
 dialog.className='gr-dialog';dialog.id='gr-rules';dialog.setAttribute('aria-labelledby','gr-heading');
 document.body.append(dialog);
 const buttons=['Game','Victory','Abilities','Experiments'];
 const $=s=>dialog.querySelector(s);
 let draft,r,view=0;
 const sorted=()=>r.priority||gRuleOrder;
 const on=key=>r[key]?' checked':'';
 const checkbox=k=>'<label class="gr-check"><input type="checkbox" data-rule="'+k+'"'+on(k)+'><span><b>'+gToggles[k][0]+'</b><small>'+gToggles[k][1]+'</small></span></label>';
 const choice=(label,attr,items,value)=>'<label class="gr-field"><span>'+label+'</span><select '+attr+'>'+items.map(([v,t])=>'<option value="'+text(String(v))+'"'+(v===value?' selected':'')+'>'+text(t)+'</option>').join('')+'</select></label>';
 const select=(k,label,items,value)=>choice(label,'data-rule="'+k+'"',items,value);
 const section=(title,copy='')=>'<h3>'+title+'</h3>'+(copy?'<p>'+copy+'</p>':'');
 const has=id=>draft.seats.some(s=>[s.r,s.office,s.extra,s.objective].some(i=>roles[i]?.id===id));
 const tips=()=>assessGame(draft).filter(x=>x.kind==='block');
 function draw(focus){
   const half=Math.floor((r.rounds||5)/2)+1,health=r.health||'classic';
   let html='';
   if(view===0){
     html=section('Mission length','The first team to reach '+half+' points ends mission play. At the limit, a tie goes to the team that scored last.')+
       select('rounds','Mission limit',Array.from({length:6},(_,i)=>[5+i,(5+i)+' missions']),r.rounds||5)+
       section('Health model','The same model applies to attacks and retaliation. A conviction is lethal unless an ability prevents execution.')+
       '<div class="gr-models">'+[['classic','Classic','One unblocked hit kills.'],['wounds','Wounds','Each ability defines its own injuries.'],['secrets','Secrets','Reveal one fact to survive a hit once.']].map(([v,t,c])=>
         '<label><input type="radio" name="gr-hp" data-rule="health" value="'+v+'"'+(v===health?' checked':'')+'><b>'+t+'</b><small>'+c+'</small></label>').join('')+'</div>';
     if(health==='wounds')html+=section('Wound rules','Each injury heals separately. Only completed missions advance timers. Poison must reach zero before the game ends. An existing persistent wound makes the next hit lethal.')+
        '<p>Wounded players vote and use powers from outside the crew. The next crew and captain come from healthy players. Fewer than two healthy players starts the finale.</p>'+checkbox('medic');
     html+=section('Starting crew sizes','Recalculate before each mission. A rejected captain never advances a wound timer.')+
       '<div class="gr-sizes">'+Array.from({length:r.rounds||5},(_,i)=>'<span>M'+(i+1)+'<b>'+gCrewSize(n,i+1)+'</b></span>').join('')+'</div>';
     if(n===6||n===8)html+=section('Faction split','Changing the split replaces ordinary seats first. Check the lineup before saving.')+
       choice('Good / Evil','id="gr-split"',(n===6?[2,3]:[3,2,1]).map(i=>[i,(n-i)+' Good / '+i+' Evil'+(i===(n===6?2:3)?' · standard':'')]),draft.seats.filter(s=>s.side==='evil').length);
   }else if(view===1){
     html=section('Victory priority','Drag a row or use the arrows. The first eligible condition at a checkpoint wins. Lock keeps a claim once earned. Recheck requires it to remain true at resolution.')+
       '<div class="gr-conditions">'+sorted().map((key,i)=>{
         const optional=['pack','parity'].includes(key);
         const v=r.victory?.[key]||{time:optional?'off':'final',lock:key==='claim'};
         return '<div class="gr-condition" draggable="true" data-order="'+i+'"><div class="gr-move"><span>'+String(i+1).padStart(2,'0')+'</span><b>'+gRuleTitles[key]+'</b>'+
          [-1,1].map(d=>'<button type="button" aria-label="Move '+gRuleTitles[key]+(d<0?' up':' down')+'" data-move="'+d+'"'+(i+d<0||i+d>=sorted().length?' disabled':'')+'>'+(d<0?'↑':'↓')+'</button>').join('')+'</div>'+
          choice('Timing','data-time="'+key+'"',[...(optional?[['off','Off']]:[]),['immediate','Immediate'],['round','After round'],['final','Finale']],v.time)+
          (['immediate','off'].includes(v.time)?'<span></span>':choice('Claim','data-lock="'+key+'"',[['lock','Lock'],['recheck','Recheck']],v.lock?'lock':'recheck'))+'</div>';
       }).join('')+'</div>'+section('Personal objectives','Select an outcome for each goal in play. The order above determines whether an exclusive victory beats a team result.');
     const ids=[...new Set(draft.seats.flatMap(s=>[s.r,s.extra,s.objective,s.office]).filter(i=>roles[i]?.definition?.goal||roles[i]?.definition?.powers.some(p=>allSteps(p.steps).some(t=>t.op==='victory'&&t.value==='personal'))))];
     html+=ids.length?ids.map(i=>choice(text(roles[i].name),'data-goal="'+i+'"',Object.entries(gModeTitles),r.objectives?.[roles[i].id]||'shared')).join(''):'<p>Add a personal objective to a seat to configure its result.</p>';
   }else if(view===2){
     html=section('Assassin accuracy','One shot while serving on a mission. A miss still creates evidence. With this curve enabled, the Assassin cannot fire in the finale.');
     if(!has('assassin'))html+='<p>Add the Assassin to the lineup to test hit chances and the Witness.</p>';
     const menu=[['off','Use the lineup’s existing shot rule'],['steady','Decline evenly to 20%'],['floor','Drop by 20 points, minimum 20%'],['sure','Always hit before defenses'],['custom','Custom chances']];
     html+=choice('Accuracy','id="gr-curve"',menu,r.assassinCurve?'custom':'off');
     if(r.assassinCurve){
       html+='<div class="gr-curve">'+r.assassinCurve.map((v,i)=>'<label><span>M'+(i+1)+'</span><i><em style="height:'+Number(v)+'%"></em></i><input type="number" aria-label="Mission '+(i+1)+' hit percent" min="0" max="100" step="any" data-chance="'+i+'" value="'+Number(v)+'"></label>').join('')+'</div>'+checkbox('witness');
     }
     html+=section('Usurper','A claim requires two actual mission failures. Rejected proposals never count.')+
       select('usurper','Election rule',[['captain','Elect the captain'],['investigate','Good investigates after one failure'],['crew','Also approve the crew'],['joint','Joint ticket · captain claims'],['deputy','Joint ticket · deputy claims']],r.usurper||'captain');
     if(['joint','deputy'].includes(r.usurper))html+=checkbox('orders')+checkbox('termLimits');
     html+=section('Renegade','Compare each change separately or together. Personal outcomes are under Victory.')+checkbox('renegadeEasy')+checkbox('renegadeEscape');
   }else{
     html=section('Night and day','A mission counts as a night. A rejected proposal does not start a night. Choose ten missions in Game to run a longer table.')+
       checkbox('scan')+checkbox('hunt')+(r.hunt?['packRest','nightGuard','nightRescue','healerStrike'].map(checkbox).join(''):'')+checkbox('dayVote')+checkbox('salem')+
       section('Marshal','The Marshal may nominate the next captain once. A Marshal cannot be the Good leader.')+
       select('marshal','Visibility',[['off','No Marshal'],['public','Public at the deal'],['hidden','Hidden · anonymous nomination']],r.marshal||'off');
   }
   const errors=tips();
   dialog.innerHTML='<header><div><small>GAMBIT &nbsp; / &nbsp; '+n+' PLAYERS</small><h2 id="gr-heading">Game rules</h2></div><button type="button" data-cancel aria-label="Close game rules">'+ico('x')+'</button></header>'+
     '<nav aria-label="Rule categories">'+buttons.map((t,i)=>'<button type="button" data-pane="'+i+'" aria-pressed="'+(i===view)+'">'+t+'</button>').join('')+'</nav>'+
     '<div class="gr-page">'+html+'</div><footer><div role="status">'+(errors.length?text(errors[0].title):'Changes stay with this lineup.')+'</div><button type="button" data-cancel>Cancel</button><button type="button" data-apply>Apply rules</button></footer>';
   if(focus)$(focus)?.focus({preventScroll:true});
 }
 function redraw(focus){
   const y=$('.gr-page').scrollTop;
   draw(focus);$('.gr-page').scrollTop=y;
 }
 function reorder(from,to){
   const order=sorted().slice();
   if(!Number.isInteger(from)||to<0||to>=order.length||from<0||from>=order.length)return;
   order.splice(to,0,order.splice(from,1)[0]);r.priority=order;
   redraw('[data-order="'+to+'"] button:not([disabled])');
 }
 dialog.ondragstart=e=>{const row=e.target.closest('[data-order]');if(row)e.dataTransfer.setData('text/plain',row.dataset.order)};
 dialog.ondragover=e=>{if(e.target.closest('[data-order]'))e.preventDefault()};
 dialog.ondrop=e=>{e.preventDefault();const row=e.target.closest('[data-order]');if(row)reorder(+e.dataTransfer.getData('text/plain'),+row.dataset.order)};
 dialog.onclick=e=>{
   const btn=e.target.closest('button');if(!btn)return;
   if(btn.hasAttribute('data-cancel'))dialog.close();
   if(btn.hasAttribute('data-pane')){view=+btn.dataset.pane;draw('[data-pane="'+view+'"]')}
   if(btn.dataset.move){const i=+btn.closest('[data-order]').dataset.order;reorder(i,i+ +btn.dataset.move)}
   if(btn.hasAttribute('data-apply')){
     draft.rules=gNormalizeRules(r);
     if(!Object.keys(draft.rules).length&&!gUnusualSplit(draft))delete draft.rules;
     if(r.assassinCurve)draft.assassin='shared';
     dialog.close();setConfig(draft);announce('Saved the rules for this lineup.');
   }
 };
 dialog.onchange=e=>{
   const t=e.target,d=t.dataset;
   if(d.rule){
     r[d.rule]=t.type==='checkbox'?t.checked:d.rule==='rounds'?+t.value:t.value;
     if(d.rule==='rounds'&&r.assassinCurve)r.assassinCurve=Array.from({length:r.rounds},(_,i)=>r.assassinCurve[i]??r.assassinCurve.at(-1));
     if(d.rule==='health'&&t.value!=='wounds')delete r.medic;
     if(d.rule==='marshal'&&t.value!=='off')draft.leaders.good='random';
     if(d.rule==='usurper'&&!['joint','deputy'].includes(t.value)){delete r.orders;delete r.termLimits}
     if(d.rule==='hunt'&&!r.hunt)for(const k of ['nightGuard','healerStrike','packRest','nightRescue'])delete r[k];
     redraw('[data-rule="'+d.rule+'"]'+(t.type==='radio'?':checked':''));
   }else if(d.time||d.lock){
     const k=d.time||d.lock;
     const v=(r.victory??={})[k]??={time:'final',lock:k==='claim'};
     if(d.time)v.time=t.value;else v.lock=t.value==='lock';
     redraw('[data-time="'+k+'"]');
   }else if(d.goal){
     (r.objectives??={})[roles[+d.goal].id]=t.value;
   }else if(d.chance!=null){
     const value=Math.min(100,Math.max(0,Number(t.value)||0));
     r.assassinCurve[+d.chance]=value;t.value=value;t.parentNode.querySelector('em').style.height=value+'%';
   }else if(t.id==='gr-curve'){
     const count=r.rounds||5;
     if(t.value==='off'){delete r.assassinCurve;delete r.witness}
     else r.assassinCurve=Array.from({length:count},(_,i)=>t.value==='steady'?Math.round(100-80*i/(count-1)):t.value==='floor'?Math.max(20,100-i*20):100);
     redraw('#gr-curve');
   }else if(t.id==='gr-split'){
     const evil=+t.value;
     while(draft.seats.filter(s=>s.side==='evil').length!==evil){
       const to=draft.seats.filter(s=>s.side==='evil').length<evil?'evil':'good',from=to==='good'?'evil':'good';
       const source=draft.seats.filter(s=>s.side===from);
       const slot=source.find(s=>s.r===byId(from==='evil'?'minion':'villager'))||source.at(-1);
       Object.assign(slot,{side:to,r:byId(to==='evil'?'minion':'villager'),extra:null,office:null,objective:null});
       if(!source.some(s=>s.side===from&&s.r===draft.leaders[from]))draft.leaders[from]='random';
     }
     draft.seats.sort((a,b)=>Number(a.side==='evil')-Number(b.side==='evil'));
     redraw('#gr-split');
   }
 };
 b('gr-edit').onclick=()=>{view=0;draft=structuredClone(cfg);r=draft.rules??={};draw();dialog.showModal()};
 function render(){
   const s=b('gr-copy');
   s.textContent=gRulesSummary(cfg);
   s.title=s.textContent;
 }
 return {render};
})();
function gUnusualSplit(g){
 const n=g.seats.length,k=g.seats.filter(s=>s.side==='evil').length;
 return (n===6&&k===3)||(n===8&&[1,2].includes(k));
}
