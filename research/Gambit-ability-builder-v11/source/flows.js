// A read-only projection. No game is dealt and no saved definition is modified.
const gFlows=(()=>{
 const dlg=el('flow-dialog'), select=q=>dlg.querySelector(q);
 const topic=select('[data-flow-topic]'), picker=select('[data-flow-role]'), scroll=select('.gf-scroll');
 let draft=null;
 const pad=n=>String(n+1).padStart(2,'0');
 const lines=desc=>desc.lines.map(s=>'<span class="gf-line">'+text(s)+'</span>').join('');
 const down='<div class="gf-down" aria-hidden="true"></div>';
 const tag=(kind,icon='')=>'<span class="gf-tag">'+(icon?ico(icon):'')+text(kind)+'</span>';
 const operations={choose:'group',observe:'ref',report:'note',notify:'charge',decision:'flow',condition:'flow',
   pair:'network',trial:'office',strike:'evil',prevent:'good',redirect:'ref',delay:'time',forecast:'time',
   victory:'office',resource:'charge',recast:'group',ratify:'office',ward:'good'};
 function box(desc,label,attrs,icon,jump){
   const inside=tag(label,icon)+'<strong>'+text(desc.title)+'</strong>'+lines(desc);
   if(jump)return '<button type="button" class="gf-node" '+attrs+' data-flow-jump="'+text(jump)+'" title="Edit this setting">'+inside+'</button>';
   return '<div class="gf-node" '+attrs+'>'+inside+'</div>';
 }
 function chain(steps,p,def,path,preview,depth=0){
   if(!steps?.length)return '<div class="gf-stop">No further step on this path</div>';
   if(depth>10)return '<div class="gf-stop">Branch exceeds the editor depth limit</div>';
   return steps.map((s,i)=>{
     const key=path+'-'+i,desc=gFlowWords.step(s,p,def);
     const fork=s.op==='decision'||s.op==='condition';
     const label=pad(i)+' / '+(V2Catalog.ops[s.op]?.label||s.op);
     let out=box(desc,label,'data-flow-op="'+text(s.op)+'"',operations[s.op]||'charge',preview?key+'-type':null);
     if(fork){
       const arm=k=>'<div class="gf-arm"><div class="gf-option">'+text(desc[k]||k)+'</div>'+
         chain(s[k],p,def,key+'-'+k,preview,depth+1)+'</div>';
       out+='<div class="gf-fork"><div class="gf-arms">'+arm('yes')+arm('no')+'</div></div>';
     }
     return out;
   }).join(down);
 }
 function power(p,i,def,preview){
   const desc=gFlowWords.power(p,def);
   // Like invoke() in engine.js, a follow-up or leading decision is its own prompt.
   const optional=p.kind==='action'&&p.event!=='next_mission_commit'&&p.steps[0]?.op!=='decision';
   const start=box(desc,'Trigger','data-flow-trigger','time',preview?'ga-event':null);
   const use=optional?'<div class="gf-use"><span>Use</span><span>Skip · Keep this use</span></div>':down;
   const steps=p.steps.length?chain(p.steps,p,def,'ga-r'+i,preview):'<div class="gf-stop">Add a step in Abilities</div>';
   return '<section data-flow-power="'+i+'" aria-label="'+text(p.label||'New power')+'">'+
     '<div class="gf-power-title">'+tag('Power '+pad(i))+'<h4>'+text(p.label||'New power')+'</h4></div>'+
     start+use+steps+'</section>';
 }
 function preview(def,which,expanded){
   const p=def.powers[which];
   const inner=p?power(p,which,def,true):'<div class="gf-stop">'+lines(gFlowWords.identity(def))+'</div>';
   return '<div class="gf-previewbar"><button type="button" data-flow-draft>'+ico('flow')+'Full flowchart'+ico('outbound')+'</button></div>'+
     '<details data-flow-inline '+(expanded?'open':'')+'><summary>Live flowchart</summary>'+
     '<div data-flow-preview class="gf-graph">'+(p?'<div class="gf-help">Select a step to edit it.</div>':'')+inner+'</div></details>';
 }
 function character(def,artIndex,warning){
   const info=gFlowWords.identity(def);
   const jumps=def.powers.length>1?'<div class="gf-jumps">'+tag('Jump to power')+
     def.powers.map((p,i)=>'<button type="button" data-power-link="'+i+'">'+text(p.label||'New power')+ico('down')+'</button>').join('')+'</div>':'';
   const card='<div class="gf-profile">'+photo(artIndex)+'<div class="gf-bio">'+
     tag(def===draft?.def?'Unsaved draft':'Character file')+'<h3>'+text(info.title)+'</h3>'+lines(info)+jumps+'</div></div>';
   const powers=def.powers.length?def.powers.map((p,i)=>power(p,i,def,false)).join(''):
     '<div class="gf-plain">'+tag('Standard actions')+down+
     box({title:'Vote on captains',lines:['Propose a team when you are captain.']},'At the table','','group')+down+
     box({title:'Submit a mission ballot',lines:[def.ballot==='pass_only'?'Pass only':def.ballot==='pass_or_fail'?'Choose Pass or Fail':'Follow your assigned side']},'On the team','','good')+'</div>';
   return '<div class="gf-role-view">'+card+'<div class="gf-graph">'+
     (warning?'<p class="gf-invalid">Draft needs attention · '+text(warning)+'</p>':'')+powers+'</div></div>';
 }
 function render(){
   const isRole=topic.value==='character';
   select('.gf-picker').hidden=!isRole;
   if(isRole){
     const fromDraft=draft&&picker.value==='@draft';
     const i=byId(picker.value);
     scroll.innerHTML=fromDraft?character(draft.def,draft.art,draft.error):character(roles[i].definition,i);
   }else{
     const figure=el('figure-'+topic.value).content.cloneNode(true);
     const view=document.createElement('div');view.className='gf-figure';view.append(figure);
     const wrap=view.querySelector('.diagram-container');
     wrap.setAttribute('tabindex','0');
     const example={crosswind:'crosswind',warrant:'writ-bearer'}[topic.value];
     if(example){
       const jump=document.createElement('button');
       jump.className='gf-example';jump.dataset.flowExample=example;
       jump.textContent='View '+roles[byId(example)].name+' preset flowchart →';view.append(jump);
     }
     scroll.replaceChildren(view);
   }
   scroll.scrollTop=0;
   scroll.scrollLeft=0;
 }
 function open(index,edit=null,view='character'){
   draft=edit;
   const list=roles.slice().sort((a,b)=>a.name.localeCompare(b.name));
   const group=(label,items)=>items.length?'<optgroup label="'+label+'">'+items.map(r=>'<option value="'+text(r.id)+'">'+text(r.name)+'</option>').join('')+'</optgroup>':'';
   picker.innerHTML=(draft?'<option value="@draft">Current draft</option>':'')+
     group('My characters',list.filter(r=>r.custom))+group('Presets',list.filter(r=>!r.custom));
   picker.value=draft?'@draft':roles[index].id;
   topic.value=view;
   render();
   if(!dlg.open)dlg.showModal();
   document.body.classList.add('no-scroll');
 }
 topic.onchange=picker.onchange=render;
 dlg.addEventListener('keydown',e=>e.stopPropagation());
 dlg.addEventListener('close',()=>{
   draft=null; scroll.replaceChildren();
   document.body.classList.toggle('no-scroll',!!document.querySelector('dialog[open]')||rail.classList.contains('open'));
 });
 dlg.addEventListener('click',e=>{
   if(e.target===dlg){
     const r=dlg.getBoundingClientRect();
     if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();
     return;
   }
   const b=e.target.closest('button');
   if(!b)return;
   const a=b.dataset;
   if(a.flowClose!=null)dlg.close();
   else if(a.flowMove){
     const n=picker.options.length;
     picker.selectedIndex=(picker.selectedIndex+Number(a.flowMove)+n)%n;render();
   }else if(a.flowExample){
     picker.value=a.flowExample;topic.value='character';render();picker.focus();
   }else if(a.powerLink!=null){
     const power=scroll.querySelectorAll('[data-flow-power]')[Number(a.powerLink)];
     power.tabIndex=-1;power.focus({preventScroll:true});power.scrollIntoView({block:'start'});
   }
 });
 el('flow-open').onclick=()=>open(current,null,'architecture');
 document.addEventListener('click',e=>{
   const b=e.target.closest('[data-flow-current]');
   if(b)open(+b.dataset.flowCurrent);
 });
 // A bookmark opens the chart without changing the saved lineup or library.
 function onBookmark(){
   const key=location.hash.slice(1);
   const index=key.startsWith('flow-')?byId(key.slice(5)):-1;
   if(key!=='diagrams'&&index<0){
     if(dlg.open&&!draft)dlg.close();
     return;
   }
   if(draft||(!dlg.open&&document.querySelector('dialog[open]')))return;
   if(index>=0)open(index);
   else open(current,null,'architecture');
 }
 window.addEventListener('hashchange',onBookmark);
 onBookmark();
 return {open,preview};
})();
