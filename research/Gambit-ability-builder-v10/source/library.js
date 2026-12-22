
 // All saves use the steps in the editor. The old editor is read only during import.
 function build(d,id){
   const i=d.base,base=baseline(i),office=d.side==='office',side=d.side;
   require(Number.isInteger(i)&&i>=-1&&i<builtin,'Choose a character to start from.');
   require(/^custom-[a-z0-9-]+$/.test(id),'Invalid character ID.');
   require(['office','good','evil','neutral'].includes(side),'Select a side.');
   require(typeof d.name==='string'&&d.name.trim().length&&d.name.trim().length<=44&&!/[<>"\u0000-\u001f]/.test(d.name),'Use 1–44 characters without angle brackets or double quotes for the name.');
   require(Number.isInteger(d.art)&&d.art>=0&&d.art<builtin,'Select a portrait.');
   require(typeof d.bio==='string'&&d.bio.length<=260&&!/[<>]/.test(d.bio),'Use up to 260 characters without angle brackets for the description.');
   require((d.hiddenFromAllies==null||typeof d.hiddenFromAllies==='boolean')&&typeof d.allies==='boolean'&&Array.isArray(d.rules)&&Array.isArray(d.goal)&&d.goal.every(g=>Object.hasOwn(goals,g)),'Check the rules and personal objective.');
   const powers=copy(d.rules).map(gCleanPower);
   const validation=V2Catalog.validate(powers);
   if(validation.errors.length)throw Error(validation.errors[0]);
   const alignment=side==='neutral'||office?'either':side;
   const same=base&&base.side===side&&!!base.definition.knowledge.hiddenFromAllies===!!d.hiddenFromAllies&&(base.definition.knowledge.evilAllies==='if_evil_primary')===d.allies&&JSON.stringify(powers)===JSON.stringify(base.definition.powers);
   const desc=powers.map(p=>gDescribe(p)).join(' ');
   const contact=side==='good'||same?'':(d.allies?'As an Evil primary you know visible allies. ':'As an Evil primary you receive no ally list. ')+(d.hiddenFromAllies?'Allies do not see you on their lists. ':'');
   const rule=contact+((same?base.definition.card.rule:desc)||'No special powers. Use public information and your normal ballot.');
   const summary=d.bio.trim()||(same?base.brief:null)||gDescribeCard(powers)||(rule.length>144?rule.slice(0,141).trimEnd()+'…':rule);
   const limits=(same?base.limit:'')||(powers.map(p=>p.label+' · '+timing(p)).join(' / ')||'Your assigned side determines your ballot.');
   const evidence=same?base.evidence||null:powers.some(p=>gPowerSteps(p.steps).some(s=>s.evidence&&s.evidence!=='none'||s.op==='evidence'))?'Only verified mission activity can support an anonymous tip. Each item follows its own limits.':null;
   const definition={id,name:d.name.trim(),alignment,
    identity:{slot:office?'character_or_office':'character',reveal:office?(base?.side==='office'?base.definition.identity.reveal:'on_public_use'):'secret',leaderEligible:true,copies:'unique'},
    knowledge:{atDeal:['own_side','own_role','own_leadership'],evilAllies:side!=='good'&&d.allies?'if_evil_primary':'none',extraOffice:'inherit_seat',...(side!=='good'&&d.hiddenFromAllies?{hiddenFromAllies:true}:{})},
    ballot:alignment==='good'?'pass_only':alignment==='evil'?'pass_or_fail':'by_assigned_side',powers,
    goal:d.goal.length?{kind:'additional',allOf:d.goal.slice()}:null,
    roster:same?copy(base.definition.roster):customRoster(powers),card:{summary,rule,limits,evidence}};
   if(!studioValidate({version:2,characters:[definition]})){
     const e=studioValidate.errors?.[0];throw Error('Check '+(e?.instancePath?.replace('/characters/0/','').replaceAll('/',' › ')||'this rule')+' · '+(e?.message||'invalid definition'));
   }
   const custom=copy({...d,extras:[],rules:powers});
   return {id,definition,custom,name:definition.name,side,group:'My characters · '+(base?'Based on '+base.name:'Custom character'),groups:['My characters'],references:{},
    aliases:[],alias:'',mode:powers.some(p=>p.kind==='action')?'Active':powers.some(p=>p.kind==='reaction')?'Reactive':powers.length?'Passive':'Plain',
    h:roles[d.art].h,y:roles[d.art].y,brief:summary,when:rule,effect:'',limit:limits,evidence,
    timing:powers.length?kindTitle(powers[0]):'No special power',uses:powers.length+' power'+(powers.length===1?'':'s'),
    goal:d.goal.length?d.goal.map(k=>goals[k]).join(' · '):null,keywords:[base?.name,...powers.map(p=>p.label)].join(' '),prompt:'How did these rules change the outcome?'};
 }
 const entries=[];
 let last='',problem='';
 const toStored=({id,draft:d})=>({id,draft:{...d,art:roles[d.art].id,base:d.base<0?null:roles[d.base].id}});
 const encode=items=>JSON.stringify({version:2,entries:items.map(toStored)});
 function resolveRef(key){
   const i=roles.slice(0,builtin).findIndex(r=>r.id===key);
   if(i<0)throw Error('Missing reference “'+String(key).slice(0,70)+'”. Your earlier data is untouched.');
   return i;
 }
 try{
   last=localStorage.getItem(key)||'';
   const previous=last||localStorage.getItem('gambit.character.library.v2');
   const raw=previous||localStorage.getItem('gambit.character.library.v1');
   if(raw){
     const source=JSON.parse(raw),v1=!previous;
     require(source.version===(v1?1:2)&&Array.isArray(source.entries),'Unrecognized library format.');
     const loaded=source.entries.map(({id,draft:d})=>{
       try{
         if(v1){
           const old=legacyBuild(d,id);
           d={...d,rules:old.definition.powers.map(V2Catalog.convert).map(gCleanPower)};
         }else d={...d,base:d.base===null?-1:resolveRef(d.base),art:resolveRef(d.art)};
         V2Catalog.prepareInjuries([{powers:d.rules}]);
         return build(d,id);
       }catch(e){throw Error((d?.name||id)+' · '+e.message)}
     });
     require(new Set(loaded.map(r=>r.id)).size===loaded.length,'Duplicate character IDs.');
     loaded.forEach(r=>{entries.push({id:r.id,draft:r.custom});order.push(roles.length);roles.push(r)});
     if(!last){const v2=encode(entries);localStorage.setItem(key,v2);last=v2}
   }
 }catch(e){problem='Could not migrate the character library. '+e.message}
 function commit(r,i){
   if(problem)throw Error(problem);
   const changed=entries.slice();
   changed[i-builtin]={id:r.id,draft:r.custom};
   const serialized=encode(changed);
   require((localStorage.getItem(key)||'')===last,'Your library changed in another tab. Reload this page to see those changes before editing.');
   localStorage.setItem(key,serialized);last=serialized;
   entries[i-builtin]=changed[i-builtin];if(!roles[i])order.push(i);roles[i]=r;
 }

