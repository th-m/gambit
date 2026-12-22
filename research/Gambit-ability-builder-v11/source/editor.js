// Character workshop. All controls write to the same draft that is passed to the compiler.
(()=>{
 const S=studio,C=V2Catalog,win=el('studio'),form=el('st-form'),live=el('st-live'),error=el('st-error'),outer=win.querySelector('.st-body');
 const sideLabels={good:'Good',evil:'Evil',neutral:'Neutral',office:'Public office'};
 const sorted=S.initialOrder.slice().sort((a,b)=>roles[a].name.localeCompare(roles[b].name));
 const designOptions=sorted.map(i=>[i,roles[i].name]);
 const opt=(v,l,x)=>'<option value="'+text(v)+'"'+(String(v)===String(x)?' selected':'')+'>'+text(l)+'</option>';
 const opts=(pairs,selected)=>pairs.map(([v,l])=>opt(v,l,selected)).join('');
 const small=(txt)=>'<p class="st-hint">'+text(txt)+'</p>';
 const mkId=()=>'custom-'+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
 const standard=()=>order.filter(i=>!!roles[i].custom);
 const pretty=s=>{const str=String(s).replaceAll('_',' ');return str.charAt(0).toUpperCase()+str.slice(1)};
 const pairs=list=>Array.isArray(list)?list.map(x=>Array.isArray(x)?x:[x,pretty(x)]):Object.entries(list);
 const titles=list=>Object.fromEntries(list.map(x=>[x,pretty(x)]));
 let d,id,editing=-1,selected=-1,lastName='',dirty=false,tab='identity',currentRule=0;
 let handlers=[],opened={},history=[],future=[],typing=null,stepPaths=[];
 function pickerOptions(value){
  const mine=standard();
  return opt(-1,'Blank character',value)+(mine.length?'<optgroup label="My characters">'+opts(mine.map(i=>[i,roles[i].name]),value)+'</optgroup>':'')+
    ['good','evil','neutral','office'].map(side=>'<optgroup label="'+sideLabels[side]+'">'+opts(designOptions.filter(([i])=>roles[i].side===side),value)+'</optgroup>').join('');
 }
 function replaceDraft(index){
  selected=index;
  d=roles[index]?.custom?S.copy(roles[index].custom):S.draft(index);
  if(roles[index]?.custom)d.name+=' copy';
  let name=d.name.slice(0,44),v=2;
  while(name&&roles.some((r,i)=>i!==editing&&r.name.toLowerCase()===name.toLowerCase()))name=d.name.slice(0,39)+' '+v++;
  d.name=lastName=name;
  currentRule=0;tab=d.rules.length?'powers':'identity';opened={};
 }
 const snapshot=()=>S.copy({d,lastName,selected,currentRule,tab,opened});
 function pushUndo(){
   history.push(snapshot());if(history.length>45)history.shift();
   future=[];dirty=true;
 }
 function restore(undo){
   const source=undo?history:future;
   if(!source.length)return;
   (undo?future:history).push(snapshot());
   ({d,lastName,selected,currentRule,tab,opened}=source.pop());dirty=true;
   renderEditor(undo?'st-undo':'st-redo');
 }
 function bind(fn){handlers.push(fn);return ' data-ev="'+(handlers.length-1)+'"'}
 const button=(id,label,html,fn,cls='',attr='')=>'<button type="button" id="'+id+'" class="'+cls+'" aria-label="'+text(label)+'" '+attr+bind(fn)+'>'+html+'</button>';
 const ctrl=(id,label,body,cls='')=>'<label class="st-field '+cls+'"><span>'+text(label)+'</span>'+body+'</label>';
 function select(id,label,values,value,fn,cls=''){
   const list=pairs(values);
   if(value!=null&&!list.some(([k])=>String(k)===String(value)))list.unshift([value,pretty(value)]);
   return ctrl(id,label,'<select id="'+id+'"'+bind(e=>fn(e.value))+'>'+opts(list,value)+'</select>',cls);
 }
 const change=(id,fn,reveal=false)=>{pushUndo();fn();renderEditor(id,reveal)};
 const input=(id,label,value,fn,len=60,placeholder='',multi=false)=>ctrl(id,label,
    (multi?'<textarea rows="2"':'<input type="text" value="'+text(value??'')+'"')+' autocomplete="off" id="'+id+'" maxlength="'+len+'" placeholder="'+text(placeholder)+'" data-typing'+bind(e=>fn(e.value))+(multi?'>'+text(value??'')+'</textarea>':'>'));
 const check=(id,label,value,fn)=>'<label class="st-check"><input id="'+id+'" type="checkbox"'+(value?' checked':'')+bind(e=>change(id,()=>fn(e.checked)))+'>'+text(label)+'</label>';
 const pick=(id,label,values,obj,k,parse=String)=>select(id,label,values,obj[k],v=>change(id,()=>obj[k]=parse(v)));
 const details=(id,label,body,open=false,cls='')=>'<details class="ga-details '+cls+'" data-ga-key="'+id+'"'+((opened[id]??open)?' open':'')+'><summary id="'+id+'">'+label+'</summary>'+body+'</details>';
 const addSelect=(id,label,body,fn)=>'<label class="st-add">'+ico('plus')+'<select id="'+id+'" aria-label="'+text(label)+'"'+bind(e=>{if(e.value)fn(e.value)})+'><option value="">'+text(label)+'</option>'+body+'</select>'+ico('down')+'</label>';
 function switchTab(t,focus){
   tab=t;renderEditor(focus||'ga-'+t,true);
 }
 function identity(){
   const sideButtons=Object.entries(sideLabels).map(([s,name])=>'<label class="st-side"><input type="radio" name="st-side" value="'+s+'" id="ga-side-'+s+'" '+(d.side===s?'checked ':'')+bind(e=>change(e.id,()=>{d.side=s;d.allies=s==='evil';d.hiddenFromAllies=false;if(s==='office')d.goal=[]}))+ '>'+ico(s)+name+'</label>').join('');
   const office=d.side==='office';
   const starts=d.rules.map((p,i)=>[p,i]).filter(([p])=>p.event==='deal');
   return '<section class="st-section"><h3>Identity</h3>'+pick('st-art','Portrait',designOptions,d,'art',Number)+
    '<fieldset><legend>Alignment</legend><div class="st-sides">'+sideButtons+'</div></fieldset>'+
    (office?small('A public office can serve either side. Its name is revealed on use.'):d.side==='neutral'?small('Your seat determines your side. The role stays secret.'):'')+
    input('st-bio','Description (optional)',d.bio,v=>d.bio=v,260,'What makes this character interesting?',true)+'</section>'+
    '<section class="st-section"><h3>Starting information</h3>'+small('Every player knows their own role, side and leadership status.')+
    (d.side==='good'?'':check('st-allies','See visible Evil teammates',d.allies,v=>d.allies=v)+check('st-hidden','Hide from Evil teammates’ starting lists',!!d.hiddenFromAllies,v=>d.hiddenFromAllies=v)+small('These settings apply to the primary character on an Evil seat. Hiding from an investigator requires a separate power.'))+
    starts.map(([p,i])=>button('ga-clue-'+i,'Edit '+p.label,ico('pen')+text(p.label),()=>{currentRule=i;switchTab('powers','ga-active')},'ga-sub')).join('')+
    addSelect('st-add-deal','Add a starting clue',opt('blank','Create a clue from scratch','')+powerCopies(true),v=>addPower(v,true))+'</section>'+
    (office?'':'<section class="st-section"><h3>Personal objective</h3>'+small('Optional. Meet all checked conditions to earn a personal win alongside the team result.')+
     '<div class="st-conditions">'+Object.entries(S.goals).map(([k,l])=>check('ga-goal-'+k,l,d.goal.includes(k),v=>d.goal=v?[...d.goal,k]:d.goal.filter(x=>x!==k))).join('')+'</div></section>')+
    button('ga-to-powers','Design abilities','Design abilities '+ico('next'),()=>switchTab('powers'),'ga-main');
 }
 function powerCopies(dealOnly=false){
   const entries=[...sorted,...standard()].flatMap(i=>roles[i].definition.powers.map((p,k)=>{
     if(dealOnly&&p.event!=='deal')return '';
     const label=roles[i].name+(roles[i].definition.powers.length>1?' · '+p.label:'');
     return opt(i+'/'+k,label,'');
   }));
   const injuries=dealOnly?'':'<optgroup label="Wound abilities">'+opts([['medic','Medic · treat an injury'],['poison','Poison · fatal countdown'],['bruise','Concussion · temporary injury'],['gunshot','Gunshot · second hit kills']],'')+'</optgroup>';
   return injuries+'<optgroup label="Copy from a character">'+entries.join('')+'</optgroup>';
 }
 function addPower(v,dealOnly=false){
   const next=d.rules.length;
   change('ga-label',()=>{
    let p;
    if(v==='blank'){
      p=C.newPower();
      if(dealOnly)Object.assign(p,{kind:'start_information',event:'deal',category:'information',illegal:false,label:'Starting clue'});
    }else if(['medic','poison','bruise','gunshot'].includes(v)){
      const medic=v==='medic';
      p=C.newPower();
      p.label={medic:'Treat one injury',poison:'Poison',bruise:'Concussion',gunshot:'Gunshot'}[v];
      p.category=medic?'protection':'attack';
      p.through=10;
      p.seat=medic?'any':'on';
      p.limit.uses=medic?'each_event':1;
      p.steps=medic?[C.step('heal',{set:'living'})]:[
        C.step('choose',{pool:'other_living',count:1}),C.step('strike',{wound:C.wound(v==='poison'?'fatal':v==='bruise'?'nonlethal':'persistent')})
      ];
    }else if(v==='copy'){
      p=S.copy(d.rules[currentRule]);p.label=p.label.slice(0,33)+' copy';
    }else{
      const [i,j]=v.split('/').map(Number);
      p=S.copy(roles[i].definition.powers[j]);
    }
    p.id='power-'+mkId().slice(7,19);
    d.rules.push(p);currentRule=next;tab='powers';
   },true);
 }
 const D=characterSchema.definitions?.power?.properties||{};
 const optionsFor=(key,defaults)=>D[key]?.enum||defaults;
 const eventNames=C.events;
 const kinds={action:'Chosen action',start_information:'Starting clue',passive_information:'Automatic information',passive_modifier:'Passive modifier',reaction:'Reaction'};
 const categories=titles(optionsFor('category',['investigation','information','attack','protection','charm','communication','deception','office','sabotage','signal','wager']));
 const conditions=D.requires?.items?.enum||Array.from(new Set(sorted.flatMap(i=>roles[i].definition.powers.flatMap(p=>p.requires))));
 const range=(lo,hi,name=String)=>Array.from({length:hi-lo+1},(_,i)=>[i+lo,name(i+lo)]);
 const rounds=range(1,10,k=>'Round '+k);
 const curveModes={fixed:'Fixed',increasing:'Increasing',decreasing:'Decreasing',custom:'Custom'};
 function chancePanel(p){
   const length=cfg.rules?.rounds||5, id='ga-chance';
   const curve=p.curve||{mode:'fixed',values:[100]},mode=curve.mode;
   const series=C.probabilities(curve,length);
   const setCurve=(next)=>change(id,()=>{
     p.curve={mode:next,values:next==='custom'?series:next==='fixed'?[series[0]]:next==='increasing'?[20,100]:[100,20]};
   });
   const control=(index,label)=>{
     const key=id+'-'+index;
     const val=curve.values[index]??series[index];
     return ctrl(key,label,'<input type="number" id="'+key+'" min="0" max="100" step="1" required value="'+text(val??'')+'"'+
       bind(e=>change(key,()=>{
         const values=mode==='custom'&&curve.values.length<length?series:curve.values.slice();
         values[index]=e.value===''?null:Number(e.value);
         p.curve={mode,values};
       })) + '>');
   };
   const choices=select(id,'Success chance',curveModes,mode,setCurve);
   const fields=mode==='custom'?'':mode==='fixed'?control(0,'Chance (%)'):control(0,'First mission (%)')+control(1,'Last mission (%)');
   const chart='<div class="ga-prob" aria-label="Chance per played mission">'+series.map((v,i)=>'<div><small>M'+(i+1)+'</small><span><i style="height:'+Math.max(0,Math.min(100,Number(v)||0))+'%"></i></span><b>'+text(v??'—')+'%</b></div>').join('')+'</div>';
   const exact=mode==='custom'?'<div class="ga-chances">'+series.map((_,i)=>control(i,'M'+(i+1)+' (%)')).join('')+'</div>':'';
   const msg=p.limit.sharedPool==='assassin_host_setting'&&p.event==='mission_commit'?
     'A host-selected Assassin curve overrides this chance. Misses still leave evidence.':
     'Each activation rolls once. A miss spends the use. Rejected proposals never advance this sequence.';
   return '<div class="ga-chance"><div class="st-grid">'+choices+fields+'</div>'+chart+exact+small(msg)+'</div>';
 }
 function injuryFields(key,s){
   const w=s.wound,base=key+'-injury';
   const type=select(base,'Wound type',{persistent:'Persistent',fatal:'Fatal',nonlethal:'Nonlethal'},w.type,type=>change(base,()=>s.wound=C.wound(type)));
   const severity=pick(base+'-severity','Severity',range(1,3),w,'severity',Number);
   const recovery=w.type!=='nonlethal'?'':select(base+'-recovery','Recovery',{natural:'Natural recovery only',treatment:'Treatment required',either:'Either'},w.recovery,next=>change(base+'-recovery',()=>{
     w.recovery=next;
     if(next==='treatment')delete w.duration;else w.duration??=1;
     if(next==='natural')delete w.treatment;else w.treatment??='medicine';
   }));
   const duration=w.duration==null?'':pick(base+'-delay',w.type==='fatal'?'Missions until death':'Missions until recovery',range(1,w.type==='fatal'?2:10),w,'duration',Number);
   const treatment=w.treatment?pick(base+'-treatment','Eligible treatment',C.treatments,w,'treatment'):'';
   const info=w.type==='persistent'?'Another unblocked hit kills before treatment.':w.type==='fatal'?'The player survives if the game ends before the deadline.':'The injury never kills on its own.';
   return '<div class="ga-injury"><b>Wounds mode</b><div class="st-grid">'+type+severity+recovery+duration+treatment+'</div>'+small(info+' Timers count completed missions only.')+'</div>';
 }
 function trigger(p){
   const hasTeam=event=>['team_proposed','ballots_locked','mission_commit','mission_reveal','next_mission_commit','failed_mission_reveal','second_mission_reveal'].includes(event);
   const mission=hasTeam(p.event);
   const deal=p.event==='deal';
   const update=(k,v)=>{
     p[k]=v;
     if(k==='kind'){
       if(v==='start_information')p.event='deal';
       else if(p.event==='deal'&&v!=='passive_modifier')p.event=v==='action'?'mission_commit':'mission_reveal';
     }else if(v==='deal'&&p.kind!=='passive_modifier')p.kind='start_information';
     else if(v!=='deal'&&p.kind==='start_information')p.kind='passive_information';
     if(!hasTeam(p.event))p.seat='any';
     if(p.event==='deal'){p.unlock=null;p.from=1;p.through=5}
     p.illegal=p.kind==='action'&&['mission_commit','next_mission_commit'].includes(p.event);
   };
   const ids='ga-trig-';
   const period=(key,label)=>select(ids+key,label,rounds,p[key],v=>change(ids+key,()=>{
     p[key]=Number(v);
     if(p.from>p.through)p[key==='from'?'through':'from']=Number(v);
     p.requires=p.requires.filter(r=>!['round_1_or_2','round_1_to_4'].includes(r));
   }));
   const main='<div class="st-grid">'+input('ga-label','Ability name',p.label,v=>p.label=v,80)+
     select('ga-kind','Type',kinds,p.kind,v=>change('ga-kind',()=>update('kind',v)))+
     select('ga-event','Activate at',eventNames,p.event,v=>change('ga-event',()=>update('event',v)))+
     pick('ga-uses','Uses per game',[...range(1,10,k=>S.counts[k]||k+' times'),['each_event','Every trigger']],p.limit,'uses',v=>v==='each_event'?v:Number(v))+
     (!deal?period('from','First round')+period('through','Last round'):'')+
     (mission?pick('ga-seat','Eligible seat',S.seatNames,p,'seat'):'')+
     (!deal?select('ga-gate','Unlock after',S.tracks,p.unlock?.track||'none',v=>change('ga-gate',()=>{p.unlock=v==='none'?null:{track:v,atLeast:p.unlock?.atLeast||1}}))+
     (p.unlock?pick('ga-after','Results needed',range(1,10,k=>k+' mission'+(k===1?'':'s')),p.unlock,'atLeast',Number):''):'')+'</div>';
   const conds=conditions.filter(k=>!['round_1_or_2','round_1_to_4'].includes(k));
   const extra='<div class="st-grid">'+pick('ga-category','Category',categories,p,'category')+
    pick('ga-ballot','Mission ballot',{unchanged:'Independent',must_pass:'Must pass',must_fail:'Must fail'},p,'ballot')+
    pick('ga-cool','Cooldown',range(0,10,k=>k?'Skip '+k+' round'+(k===1?'':'s'):'None'),p.limit,'skipRounds',Number)+
    select('ga-shared','Shared uses',{'':'Independent',one_shot:'One shared shot',assassin_host_setting:'Host’s Assassin rule'},p.limit.sharedPool||'',v=>change('ga-shared',()=>p.limit.sharedPool=v||null))+
    '</div>'+small(p.illegal?'Voluntary mission actions count as illegal activity.':'This trigger does not count as illegal mission activity.')+
    details('ga-requirements','Conditions ('+p.requires.length+')',small('All checked conditions must apply.')+'<div class="st-conditions">'+conds.map(k=>check('ga-require-'+k,pretty(k),p.requires.includes(k),v=>p.requires=v?[...p.requires,k]:p.requires.filter(x=>x!==k))).join('')+'</div>');
   return main+chancePanel(p)+details('ga-gates',ico('tune')+' Limits, ballot and conditions',extra);
 }
 const visible=(field,s)=>!field.when||Object.entries(field.when).every(([k,v])=>Array.isArray(v)?v.includes(s[k]):v===s[k]);
 // Wire each dropdown to the selections and observations already available on
 // this path. Branch-local names cannot leak into a sibling or later branch.
 const resultRef=s=>['condition','report'].includes(s.op);
 const vars=(refs,key)=>[...refs].filter(([,entry])=>entry.kind===key);
 function stepField(path,s,k,f,refs){
   const id=path+'-'+k,val=s[k]??f.default;
   const set=x=>change(id,()=>{
     if(s.op==='choose'&&k==='count'&&(s.min==null||s.min===s.count||s.min>x))s.min=x;
     if(s.op==='choose'&&k==='min'&&x>s.count)s.count=x;
     if(s.op==='observe'&&k==='what'&&x!=='action')s.scope=x==='leader'?'team':['same','side','shield','tip','tally','investigated','tamper','fail'].includes(x)?'targets':'all';
     if(s.op==='notify'&&k==='value'&&x==='death_bell')s.evidence='none';
     if(s.op==='resource'&&k==='value'){
       if(x==='inherit')s.set='victims';
       else if(['recover','spend'].includes(x))s.set='owner';
       else if(['owner','holder','victims'].includes(s.set))s.set=vars(refs,'players').at(-1)?.[0]||'targets';
     }
     s[k]=x;
   });
   if(k==='role')return select(id,'Character',[...sorted,...standard()].map(i=>[roles[i].id,roles[i].name]),val,set);
   if(k==='set'||k==='value'&&resultRef(s)){
     const group=k==='set'?'players':'result';
     const list=vars(refs,group).map(([name,source])=>[name,source.label+' · '+name]);
     if(group==='players'){
       if(s.op!=='resource'||s.value!=='copy')list.push(['owner','Ability owner']);
       list.push(['living','All living players'],['team','Mission team']);
     }
     if(!list.some(([name])=>name===val))list.unshift([val,list.length?'Choose a source':group==='players'?'Add a selection first':'Add an observation first']);
     return select(id,f.label,list,val,set);
   }
   if(f.options)return select(id,f.label,f.options,val,v=>set(typeof f.default==='number'?Number(v):v));
   if(typeof f.default==='boolean')return check(id,f.label,val,set);
   if(f.min!=null||typeof f.default==='number'){
    const a=f.min??0,b=f.max??10;
    if(b-a<=12)return select(id,f.label,range(a,b),val,v=>set(Number(v)));
    return ctrl(id,f.label,'<input id="'+id+'" type="number" min="'+a+'" max="'+b+'" value="'+text(val)+'" required'+bind(e=>set(e.value===''?null:Number(e.value)))+'>');
   }
   if(k==='save')return ctrl(id,f.label,'<input type="text" id="'+id+'" value="'+text(val)+'" maxlength="48" autocomplete="off"'+bind(e=>{
     const from=s.save,to=e.value.trim();
     if(!to||from===to)return;
     change(id,()=>{
       s.save=to;
       function relink(list,linked=false){
         for(const step of list){
           if(linked&&step.set===from)step.set=to;
           if(linked&&resultRef(step)&&step.value===from)step.value=to;
           if(step===s)linked=true;
           else if(step.save===from)linked=false;
           if(step.yes)relink(step.yes,linked);
           if(step.no)relink(step.no,linked);
         }
       }
       relink(d.rules[currentRule].steps);
     });
   })+'>');
   return input(id,f.label,val,v=>s[k]=v,f.maxLength||80,f.placeholder||'');
 }
 function makeStep(op,refs,existing){
   const item=existing?S.copy(existing):C.step(op);
   if(item.save){
     const base=item.save.slice(0,43);let n=1;
     while(refs.has(item.save))item.save=base+(++n);
   }
   if(!existing){
     if(resultRef(item))item.value=vars(refs,'result').at(-1)?.[0]||item.value;
     const players=vars(refs,'players').at(-1);
     if(item.set&&players)item.set=players[0];
     if(op==='recast'&&!players)item.set='team';
     if(op==='heal'&&!players)item.set='living';
     const power=d.rules[currentRule];
     if(op==='observe'){
       if(power.event==='deal')Object.assign(item,{what:'mixed',scope:'all'});
       else {
         if(!players)item.scope='team';
         if(['mission_commit','next_mission_commit'].includes(power.event))item.when='reveal';
       }
     }
     if(op==='notify'&&!players)item.audience='holder';
   }
   return item;
 }
 function stepMenu(path,list,refs){
    const groups=new Map();
    Object.entries(C.ops).forEach(([op,info])=>{
      const key=info.group||'Step';if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push([op,info.label]);
    });
    const add=op=>{
      const next=path+'-'+list.length;
      change(next+'-type',()=>list.push(makeStep(op,refs)),true);
    };
    const groupsHtml=Array.from(groups,([group,choices])=>'<optgroup label="'+text(group)+'">'+opts(choices,'')+'</optgroup>').join('');
    return addSelect(path+'-add','Add a step',groupsHtml,add);
 }
 function editSteps(list,path,depth=0,refs=new Map()){
   if(depth>10)return small('This branch is too deep. Simplify one of the earlier steps.');
   return list.map((s,index)=>{
    const key=path+'-'+index,info=C.ops[s.op]||{label:'Unrecognized step',fields:{}};
    const before=new Map(refs);stepPaths.push(key);
    const buttons=[[-1,'Move up','left'],[1,'Move down','right']].map(([delta,label,icon])=>button(key+'-'+icon,label+' · '+info.label,ico(icon),()=>{
      const to=index+delta;
      change(path+'-'+to+'-type',()=>{
        [list[index],list[to]]=[list[to],list[index]];
      },true);
    },'ga-tool ga-rotate',list[index+delta]?'':'disabled')).join('')+
    button(key+'-copy','Duplicate step · '+info.label,ico('groups'),()=>change(path+'-'+(index+1)+'-type',()=>list.splice(index+1,0,makeStep(s.op,refs,s)),true),'ga-tool')+
    button(key+'-remove','Remove step · '+info.label,ico('x'),()=>change(path+'-add',()=>list.splice(index,1),true),'ga-tool ga-delete');
    const entries=Object.entries(info.fields).filter(([k,f])=>{
      if(!visible(f,s)||s.op==='resource'&&s.value==='inherit'&&k==='set')return false;
      if(s.op==='notify'&&s.value==='death_bell'&&['evidence','evidenceLife','evidenceDelay','evidenceUses','transfer','purpose'].includes(k))return false;
      if(['notify','report'].includes(s.op)&&k==='set')return s.audience==='targets';
      if(s.op==='observe'){
        if(k==='scope')return s.what==='action';
        if(k==='set')return ['action','same','side','shield','tip','tally','investigated','tamper','fail','record'].includes(s.what);
      }
      return true;
    });
    const advanced=[],fields=[],evidence=[];
    for(const [k,f] of entries){
      const control=stepField(key,s,k,f,before);
      if(['evidenceLife','evidenceDelay','transfer','purpose','evidenceUses'].includes(k))evidence.push(control);
      else if(f.advanced||['save','missing','timeout','anonymous','min','missed','endgame'].includes(k))advanced.push(control);
      else fields.push(control);
    }
    const proof=s.op==='notify'&&s.value==='death_bell'?'<p class="fine">The bell can be forged. The Judge needs independent evidence.</p>':evidence.length?details(key+'-evidence',ico('good')+' Evidence and transfer','<div class="st-grid">'+evidence.join('')+'</div>'):'';
    const addl=advanced.length?details(key+'-more',ico('tune')+' More settings','<div class="st-grid">'+advanced.join('')+'</div>'):'';
    const remember=(name,kind,label)=>{refs.delete(name);refs.set(name,{kind,label})};
    if(s.save)remember(s.save,['choose','pair'].includes(s.op)?'players':'result',(index+1)+' · '+info.label);
    if(s.op==='decision'){
      remember('refusedPlayers','players','Refused');
      remember('acceptedPlayers','players','Accepted');
      
    }
    const branches=Object.entries(info.branches||{}).map(([k,label],j)=>{
      const chain=s[k]||[];
      const branchRefs=new Map(refs);
      if(s.op==='decision'&&s.rule==='each')branchRefs.set('respondent',{kind:'players',label:'Current respondent'});
      if(s.op==='decision'&&s.rule!=='each'){
        const selected=k==='yes'?'acceptedPlayers':'refusedPlayers';
        branchRefs.delete(selected);branchRefs.set(selected,refs.get(selected));
      }
      return '<div class="ga-branch '+(j?'ga-else':'')+'"><div class="ga-fork">'+ico('network')+text(label)+'</div>'+
       (chain.length?'':small('End this path, or add another step.'))+editSteps(chain,key+'-'+k,depth+1,branchRefs)+'</div>';
    }).join('');
    const menu=select(key+'-type','Step type',Object.entries(C.ops).map(([op,meta])=>[op,meta.label]),s.op,v=>change(key+'-type',()=>list[index]=makeStep(v,before)));
    const body='<div class="ga-stepform"><div class="st-grid">'+menu+fields.join('')+'</div>'+(s.op==='strike'&&s.wound?injuryFields(key,s):'')+proof+addl+branches+'</div>';
    return '<section class="ga-step" id="'+key+'"><div class="ga-strip"><span class="ga-num">'+String(index+1).padStart(2,'0')+'</span><b>'+text(info.label)+'</b><div>'+buttons+'</div></div>'+
      (info.description?small(info.description):'')+body+'</section>';
   }).join('')+stepMenu(path,list,refs);
 }
 function abilityPanel(){
   const p=d.rules[currentRule];
   const add='<div class="ga-add">'+
    button('st-add-power','Add a power',ico('plus')+'Add a power',()=>addPower('blank'),'ga-main')+
    addSelect('ga-copy-power','Copy a power',powerCopies(),addPower)+'</div>';
   if(!p)return '<div class="ga-empty">'+ico('charge')+'<h3>Build your first ability</h3>'+small('Start with an empty power or copy one from a character. Add steps to choose players, observe activity and share a result.')+add+'</div>';
   const tabs=d.rules.map((r,i)=>button('ga-power-'+i,'Edit '+r.label,text(r.label||'Untitled power'),()=>{currentRule=i;renderEditor('ga-power-'+i)},'ga-pill','aria-pressed="'+(i===currentRule)+'"')).join('');
   const del=()=>change('ga-powers',()=>{d.rules.splice(currentRule,1);currentRule=Math.max(0,currentRule-1)},true);
   const path='ga-r'+currentRule;
   return '<div class="ga-pills">'+tabs+'</div><div class="ga-active" id="ga-active">'+
     '<div class="ga-head"><h3>'+ico('time')+'Activation</h3><div>'+
     button('ga-duplicate','Duplicate power',ico('groups')+'Copy',()=>addPower('copy'),'ga-sub')+
     button('ga-remove','Remove power',ico('x')+'Remove',del,'ga-sub ga-delete')+
     '</div></div>'+trigger(p)+
     '<div class="ga-head"><h3>'+ico('network')+'Steps</h3></div>'+
     (p.steps.length?'':small('Try “Choose players”, then an observation and a private report.'))+
     editSteps(p.steps,path)+'</div>'+add;
 }
 function renderEditor(focus,reveal=false){
   const top=form.scrollTop,outerTop=outer.scrollTop;handlers=[];typing=null;stepPaths=[];
   const preset=ctrl('st-preset','Start from preset','<select id="st-preset"'+bind(e=>change('st-preset',()=>{
      const keep=d.name&&d.name!==lastName?d.name:null;
      replaceDraft(+e.value);if(keep)d.name=keep;
   },true))+'>'+pickerOptions(selected)+'</select>');
   const title=input('st-name','Character name',d.name,v=>d.name=v,44,'e.g. Night Watch');
   const section=(key,name)=>button('ga-'+key,name,text(name),()=>switchTab(key),'ga-tab','aria-pressed="'+(tab===key)+'"');
   const tabBar='<div class="ga-bar"><div>'+section('identity','Identity')+section('powers','Abilities · '+d.rules.length)+'</div><div>'+
      button('st-undo','Undo last change',ico('back'),()=>restore(true),'ga-tool')+
      button('st-redo','Redo change',ico('next'),()=>restore(false),'ga-tool')+'</div></div>';
   form.innerHTML='<div class="st-start st-grid">'+preset+title+'</div>'+tabBar+
      (tab==='identity'?identity():abilityPanel());
   form.scrollTop=top;outer.scrollTop=outerTop;
   refresh();
   if(focus){
     const node=el(focus)||el('ga-'+tab);
     if(node&&win.open){
       node.focus({preventScroll:true});
       if(reveal)node.scrollIntoView({block:'nearest',inline:'nearest'});
     }
   }
 }
 function testSlot(role,i){
  const target=studioBaseFor(role,i);
  const validSide=s=>[s.side,'neutral','office'].includes(role.side);
  const second=cfg.seats.findIndex(s=>s.extra===i||s.extra!=null&&studioBase(s.extra)===target);
  if(second>=0)return [cfg.seats[second].side,'neutral'].includes(role.side)?{seat:second,extra:true}:null;
  const match=cfg.seats.findIndex(s=>[s.r,s.office].some(j=>j===i||j!=null&&studioBase(j)===target));
  if(match!==-1){
   const s=cfg.seats[match],office=s.office===i||s.office!=null&&studioBase(s.office)===target;
   if(office?role.side==='office':validSide(s))return {seat:match,office};
   return null;
  }
  if(role.side==='office'){
    const empty=cfg.seats.findIndex(s=>s.office==null);
    if(empty!==-1)return {seat:empty,office:true};
  }
  const list=cfg.seats.map((s,j)=>({s,j})).filter(x=>validSide(x.s));
  const rank=s=>Number(cfg.leaders[s.side]===s.r)*50+Number(roles[s.r].custom!=null)*10+Number(!repeatable(s.r))*5+Number(s.office!==null);
  list.sort((a,b)=>rank(a.s)-rank(b.s));
  return list.length?{seat:list[0].j,office:false}:null;
 }
 function studioBaseFor(r,i){return [20,31,-1].includes(r.custom.base)?i:r.custom.base}
 // Keep timing separate. Every link opens the setting that generated it.
 function pathPreview(power){
   if(!power||!power.steps.length||tab!=='powers')return '';
   const line=(id,verb,when)=>'<button type="button" data-ga-jump="'+id+'"><span>'+text(verb)+'</span><b>'+text(when)+'</b>'+ico('next')+'</button>';
   const window=power.from===power.through?'Round '+power.from:power.from===1&&power.through===5?'Any round':'Rounds '+power.from+'–'+power.through;
   const activate=['mission_commit','mission_reveal','next_mission_commit','failed_mission_reveal','second_mission_reveal'].includes(power.event);
   const first=line(activate?'ga-trig-from':'ga-event','Activate',activate?window:eventNames[power.event]);
   const rows=power.steps.map((s,i)=>{
     const path='ga-r'+currentRule+'-'+i+'-';
     if(s.op==='choose')return line(path+'count',s.pool==='past_mission'?'Missions':'Choose',(s.min&&s.min<s.count?s.min+'–':'')+s.count+(s.pool==='past_mission'?' past':s.count===1?' player':' players'));
     if(!s.when)return '';
     const at={now:i===0?'At activation':'After previous step',next:'Next mission reveal',reveal:'This mission reveal',round:'Round '+s.round+' reveal',commit_next:'Next mission start',after_tips:'After tips'};
     const title={observe:'Observe',report:'Report',notify:'Signal',decision:'Ask',condition:'Check'}[s.op]||C.ops[s.op].label;
     return line(path+'when',title,at[s.when]);
   }).filter(Boolean);
   return rows.length?'<nav class="ga-timeline" aria-label="Jump to ability settings">'+first+rows.join('')+'</nav>':'';
 }
 function jump(id){
   const node=el(id);if(!node)return;
   node.focus({preventScroll:true});node.scrollIntoView({block:'center',inline:'nearest'});
 }
 let diagramDraft;
 live.addEventListener('click',e=>{
   if(e.target.closest('[data-flow-draft]')){gFlows.open(current,diagramDraft);return}
   const step=e.target.closest('[data-flow-jump]');
   if(step){
     if(tab!=='powers'){tab='powers';renderEditor()}
     jump(step.dataset.flowJump);return;
   }
   const link=e.target.closest('[data-ga-jump]');
   if(link)jump(link.dataset.gaJump);
 });
 error.addEventListener('click',e=>{
   if(!e.target.closest('[data-error-jump]'))return;
   const pos=error.textContent.match(/^Power (\d+) · (?:Step (\d+) · )?/);
   if(!pos)return;
   currentRule=Number(pos[1])-1;tab='powers';renderEditor();
   const id=stepPaths[Number(pos[2])-1];
   jump(id?id+'-type':d.rules[currentRule].steps.length?'ga-label':'ga-r'+currentRule+'-add');
 });
 function refresh(){
   let candidate,err=S.problem,warnings=[];
   try{
     const validation=C.validate(d.rules);
     warnings=validation.warnings||[];
     candidate=S.build({...d,name:d.name.trim()||'Untitled character'},id);
   }catch(e){err=e.message}
   if(d.name.trim()&&roles.some((r,i)=>i!==editing&&r.name.toLowerCase()===d.name.trim().toLowerCase()))err='Give this character a unique name.';
   error.textContent=err;error.hidden=!err;
   if(err&&/^Power (\d+) · /.test(err)){
      const jump=document.createElement('button');jump.type='button';jump.dataset.errorJump='';jump.textContent='Show setting';error.append(' ',jump);
   }
   const updating=editing>=0;
   const activeJson=live.querySelector('[data-preview-json]')?.open;
   const expanded=live.querySelector('[data-flow-inline]')?.open??!matchMedia('(max-width:680px)').matches;
   const oldScroll=live.scrollTop;
   const place=candidate&&testSlot(candidate,updating?editing:roles.length);
   const powers=d.rules,plan=place?cfg.seats[place.seat]:null;
   // Preserve incomplete branches in the preview, even before they validate.
   const def=candidate?.definition||{name:d.name,alignment:d.side,powers};
   diagramDraft={def,art:d.art,error:err};
   const was=plan?.[place?.extra?'extra':place?.office?'office':'r'];
   const line=!plan?'Choose a compatible seat in Game builder.':was===editing?'Retests the existing seat.':place.extra?'Replaces the second character on seat '+(place.seat+1)+'.':place.office?'Assigns the office to '+roles[plan.r].name+'.':'Replaces '+roles[plan.r].name+' in the '+n+'-player lineup.';
   const origin=roles[d.base];
   const blurb=d.bio.trim()||candidate?.brief||gDescribeCard(d.rules)||'Choose an ability or leave this character without powers.';
   live.innerHTML='<div class="st-prev"><div class="st-portrait '+d.side+'">'+photo(d.art)+'<span class="st-emblem">'+ico(d.side)+sideLabels[d.side]+'</span></div>'+
    '<div class="st-prev-body"><h3>'+text(d.name.trim()||'Untitled character')+'</h3><p>'+text(blurb)+'</p></div></div>'+
    (candidate&&!err?'<div class="st-ticket">'+ico('good')+'Valid schema · '+powers.length+' power'+(powers.length===1?'':'s')+'</div>':'')+
    (origin?'<div class="ga-origin">Independent copy of '+text(origin.name)+'</div>':'')+
    pathPreview(powers[currentRule])+
    warnings.map(w=>'<div class="ga-warning">'+text(w)+'</div>').join('')+
    gFlows.preview(def,currentRule,expanded)+
    '<div class="st-recap">'+powers.map((p,k)=>'<div><b>'+text(p.label||'New ability')+'</b><span>'+text(gDescribePower(p))+'</span>'+(p.illegal?'<small>Illegal mission activity</small>':'')+'</div>').join('')+'</div>'+
    (candidate?.goal?'<p class="st-small">Personal win · '+text(candidate.goal)+'</p>':'')+
    '<details data-preview-json '+(activeJson?'open':'')+'><summary>Preview JSON</summary><pre tabindex="0">'+text(JSON.stringify(candidate?.definition||{powers},null,2))+'</pre></details>';
   live.scrollTop=oldScroll;
   el('st-target').textContent=err?'':line+(d.base===3&&!cfg.seats.some(s=>studioBase(s.r)===2)?' Choose a Seer before simulating.':'');
   for(const b of win.querySelectorAll('[data-st-save]'))b.disabled=!!err;
   el('st-duplicate').hidden=!updating;
   el('st-save').textContent=updating?'Save changes':'Save character';
   el('st-undo').disabled=!history.length;el('st-redo').disabled=!future.length;
 }
 function open(index,edit){
   editing=edit?index:-1;
   dirty=false;history=[];future=[];opened={};currentRule=0;
   if(edit){
     d=S.copy(roles[index].custom);id=roles[index].id;selected=d.base;lastName=d.name;
     tab=d.rules.length?'powers':'identity';
   }else{replaceDraft(index);id=mkId()}
   el('st-title').textContent=edit?'Edit character':'Character builder';
   renderEditor();
   win.showModal();document.body.classList.add('no-scroll');form.scrollTop=live.scrollTop=outer.scrollTop=0;
   el(edit||index>=0?'st-name':'st-preset').focus({preventScroll:true});
 }
 function saveCustom(action){
  const copy=action==='duplicate',edit=editing>=0&&!copy;
  const idx=edit?editing:roles.length;
  try{
   if(!d.name.trim()){el('st-name').focus();throw Error('Enter a character name.')}
   if(copy&&d.name.trim()===roles[editing].name){
    let candidate=d.name.slice(0,36)+' copy',j=2;
    while(roles.some(r=>r.name.toLowerCase()===candidate.toLowerCase()))candidate=d.name.slice(0,34)+' copy '+j++;
    d.name=candidate;
   }
   const candidate=S.build(d,copy?mkId():id);
   if(roles.some((r,i)=>i!==idx&&r.name.toLowerCase()===candidate.name.toLowerCase()))throw Error('Choose a unique name.');
   if(edit&&Object.values(scratch).some(game=>game.seats.some(s=>s.r===idx&&![s.side,'neutral','office'].includes(candidate.side)||s.office===idx&&candidate.side!=='office'||s.extra===idx&&![s.side,'neutral'].includes(candidate.side)||s.objective===idx&&!candidate.definition.goal)))throw Error('A saved seat needs this alignment, office or objective. Save as copy to make a new version.');
   const place=testSlot(candidate,idx);
   S.commit(candidate,idx);
   buildGallery();noteIndicators();trail=[];side='';mode.value='';query.value='';originFilter.value='My characters';current=idx;
   filter();show(idx);dirty=false;win.close();
   if(active()){prevFile=idx;render()}
   if(action==='test'){
    navigate(true);
    if(!place){showPicker({add:idx});return}
    const s=cfg.seats[place.seat];
    if(place.extra){if(s.extra!==idx)change(next=>next.seats[place.seat].extra=idx)}
    else if((place.office?s.office:s.r)!==idx)assign(place.seat,idx,place.office);
    if(!cardSet().includes(idx)){showPicker({add:idx});return}
    if(blocked){viewTab('balance');return}
    seePlayer(place.seat);b('simulate').click();
   }else{
    navigate(false);choose(idx);el('role-'+idx).scrollIntoView({block:'nearest'});
   }
  }catch(e){
   error.hidden=false;
   error.textContent=e.name==='QuotaExceededError'?'No storage space left. Free browser storage and try again.':e.message;
  }
 }
 function leave(){
  if(dirty){el('st-confirm').hidden=false;el('st-keep').focus()}else win.close();
 }
 el('st-keep').onclick=()=>{el('st-confirm').hidden=true;el('st-exit').focus()};
 el('st-discard').onclick=()=>win.close();
 document.addEventListener('studio-clone',ev=>{if(!win.open&&valid(ev.detail))open(ev.detail,false)});
 el('st-exit').onclick=leave;
 win.addEventListener('cancel',e=>{e.preventDefault();leave()});
 win.addEventListener('keydown',e=>{e.stopPropagation()});
 win.addEventListener('close',()=>{
  el('st-confirm').hidden=true;
  document.body.classList.toggle('no-scroll',!!document.querySelector('dialog[open]')||rail.classList.contains('open'));
 });
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-create-role],[data-st-edit],[data-st-clone]');
  if(!b||win.open)return;
  const index=+(b.dataset.stEdit??b.dataset.stClone??-1);
  open(index,b.hasAttribute('data-st-edit'));
 });
 function capturePanels(){
   form.querySelectorAll('details[data-ga-key]').forEach(t=>opened[t.dataset.gaKey]=t.open);
 }
 form.addEventListener('input',e=>{
   const node=e.target;
   if(!node.hasAttribute('data-typing'))return;
   if(typing!==node){capturePanels();pushUndo();typing=node}
   handlers[node.dataset.ev](node);
   refresh();
 });
 form.addEventListener('change',e=>{
   const node=e.target;
   if(node.hasAttribute('data-typing')){typing=null;return}
   if(node.dataset.ev!==undefined){capturePanels();handlers[node.dataset.ev](node)}
 });
 form.addEventListener('click',e=>{
   const b=e.target.closest('button[data-ev]');
   if(b){capturePanels();handlers[b.dataset.ev](b)}
 });
 win.addEventListener('click',e=>{
   const b=e.target.closest('[data-st-save]');if(b)saveCustom(b.dataset.stSave);
 });
})();
