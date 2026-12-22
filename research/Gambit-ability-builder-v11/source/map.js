// The map is an analyst view of the current sample deal. Changing the focus,
// filter or selected pair never changes the deal, saved lineup or simulator.
const gMap=(()=>{
 const dlg=el('gm-dialog'),big=el('gm-large');
 const kinds={all:'All',intel:'Intel',effect:'Effects',trigger:'Triggers',counter:'Counters',goal:'Goals'};
 const icons={intel:'●',effect:'▲',trigger:'◆',counter:'×',goal:'◎'};
 const motif=k=>'<span aria-hidden="true" class="gm-dot gm-'+k+'">'+icons[k]+'</span>';
 const code=i=>String(i+1).padStart(2,'0');
 const name=i=>deal[i].name;
 const role=i=>roles[cfg.seats[i].r].name;
 const office=i=>[cfg.seats[i].office,cfg.seats[i].extra].map(r=>roles[r]?.name).filter(Boolean).join(' + ');
 const objective=i=>roles[cfg.seats[i].objective]?.name||'';
 const full=i=>name(i)+' · '+role(i)+(office(i)?' + '+office(i):'')+(objective(i)?' · Goal from '+objective(i):'');
 const pair=e=>e.from+':'+e.to;
 let edges=[],filter='all',atDeal=false,chosen='',focus=-1,lastCfg=null,step=0,hub=-1;
 const matches=e=>(filter==='all'||filter===e.kind)&&(!atDeal||e.actual);
 const rank=e=>e.kind==='trigger'&&e.source?.seat===e.from?0:e.actual?1:e.kind==='trigger'?2:e.kind==='counter'?3:e.kind==='intel'?4:e.kind==='effect'?5:6;
 function reset(){
   b('map').disabled=blocked;
   if(blocked){edges=[];lastCfg=null;if(dlg.open)dlg.close();return}
   if(lastCfg!==cfg){chosen='';focus=-1;step=0;hub=-1;lastCfg=cfg}
   edges=gLineupLinks(cfg,deal,roles).sort((a,b)=>rank(a)-rank(b));
   if(dlg.open)big.innerHTML=markup(true);
 }
 function matrix(groups){
   const column=deal.map((x,i)=>'<th scope="col" title="'+text(full(i))+'"><span>'+text(x.name)+'</span></th>').join('');
   return '<div class="gm-matrix" tabindex="0" role="region" aria-label="Connections by player">'+
    '<table aria-label="Rows show the source, columns show who learns or responds"><thead><tr><th scope="col">From ↓ &nbsp; To →</th>'+column+'</tr></thead><tbody>'+
    deal.map((x,i)=>{
      const on=focus===i, head='<th scope="row"><button type="button" data-gm-seat="'+i+'" aria-label="'+text(full(i))+'" aria-pressed="'+on+'" title="'+text(full(i))+'">'+
       '<span class="gm-index">'+code(i)+'</span><span class="gm-rowtext"><strong>'+text(role(i))+'</strong><small>'+text(name(i)+(office(i)?' + '+office(i):''))+'</small></span></button></th>';
      return '<tr>'+head+deal.map((y,j)=>{
        const key=i+':'+j,links=groups.get(key)||[];
        if(!links.length)return '<td class="'+(i===j?'gm-self':'gm-empty')+'"></td>';
        const unique=Object.keys(icons).filter(k=>links.some(e=>e.kind===k));
        const title=full(i)+' → '+full(j)+' · '+[...new Set(links.map(e=>e.title))].join(', ');
        return '<td><button type="button" class="gm-cell'+(focus>=0&&i!==focus&&j!==focus?' gm-dim':'')+'" data-gm-pair="'+key+'" aria-pressed="'+(chosen===key)+'" title="'+text(title)+'" aria-label="'+text(title)+'">'+unique.map(motif).join('')+'</button></td>';
      }).join('')+'</tr>';
    }).join('')+'</tbody></table></div>';
 }
 const person=i=>'<button type="button" data-gm-person="'+i+'" class="gm-person" aria-label="Explore '+text(full(i))+'">'+
   photo(cfg.seats[i].r)+'<span><small>'+text(name(i))+' · '+(cfg.seats[i].side==='good'?'Good':'Evil')+(deal[i].leader?' · Leader':'')+'</small><strong>'+text(role(i))+'</strong>'+
   (office(i)?'<em>+ '+text(office(i))+'</em>':'')+(objective(i)?'<em>Goal from '+text(objective(i))+'</em>':'')+'</span></button>';
 function paths(groups){
   function wing(incoming){
     const keys=deal.map((_,i)=>incoming?i+':'+hub:hub+':'+i).filter(k=>groups.has(k));
     const items=keys.map(k=>{
       const links=groups.get(k),e=links[0],i=incoming?e.from:e.to;
       const symbols=Object.keys(icons).filter(type=>links.some(x=>x.kind===type)).map(motif).join('');
       return '<div class="gm-twig"><button type="button" data-gm-via="'+k+'" aria-pressed="'+(chosen===k)+'" title="'+text(full(i))+'">'+
         '<strong>'+text(role(i))+'</strong><small>'+text(name(i)+(office(i)?' + '+office(i):''))+'</small>'+
         '<span>'+symbols+' '+text(e.title)+(links.length>1?' +'+(links.length-1):'')+'</span></button></div>';
     }).join('');
     return '<div class="gm-wing '+(incoming?'gm-in':'gm-out')+'">'+(items||'<small>No '+(incoming?'incoming':'outgoing')+' links</small>')+'</div>';
   }
   return '<div class="gm-hubchoice"><label>Follow <select data-gm-hub aria-label="Player at center">'+
     options(deal.map((_,i)=>[i,full(i)]),hub)+'</select></label></div>'+
     '<div class="gm-tree">'+wing(true)+'<div class="gm-hub">'+person(hub)+'</div>'+wing(false)+'</div>';
 }
 function rule(ref){
   if(!ref)return '';
   const {r,slot,seat,when,branch}=ref, def=roles[r].definition,p=def.powers[slot];
   if(!p)return '<div class="gm-rule"><button type="button" data-gm-rule="'+r+'">'+text(name(seat)+' / '+roles[r].name)+' ↗</button></div>';
   const meta=gFlowWords.power(p);
   const timing=[meta.title,...meta.lines.slice(1),when,branch?'If '+branch:''].filter(Boolean).join(' · ');
   return '<div class="gm-rule"><button type="button" data-gm-rule="'+r+'" data-gm-slot="'+slot+'">'+text(name(seat)+' / '+roles[r].name+' · '+p.label)+' ↗</button><small>'+text(timing)+'</small></div>';
 }
 function card(e){
   return '<article data-gm-edge="'+e.kind+'" class="gm-event"><div class="gm-eyebrow">'+motif(e.kind)+' '+kinds[e.kind]+' / '+(e.actual?'At deal':'Possible')+'</div>'+
     '<b>'+text(e.title)+'</b><p>'+text(e.why)+'</p>'+rule(e.source)+rule(e.response)+'</article>';
 }
 function connections(list,heading){
   const unique=new Map();
   for(const e of list)if(!unique.has(pair(e)))unique.set(pair(e),e);
   if(!unique.size)return '';
   return '<div class="gm-continue"><div class="gm-eyebrow">'+text(heading)+'</div>'+
     [...unique.values()].map(e=>'<button type="button" data-gm-next="'+pair(e)+'" data-gm-edge="'+e.kind+'">'+motif(e.kind)+'<span>'+
      text(role(e.from)+' → '+role(e.to))+'<small>'+text(name(e.from)+' → '+name(e.to)+' · '+e.title)+'</small></span>'+ico('right')+'</button>').join('')+'</div>';
 }
 function detail(list,groups){
   if(focus>=0){
     const inbound=list.filter(e=>e.to===focus),outbound=list.filter(e=>e.from===focus);
     const seat=cfg.seats[focus];
     const profile=[['Primary',seat.r],['Office',seat.office],['Second character',seat.extra],['Goal only',seat.objective]].map(([label,r])=>{
       if(r==null)return '';
       const def=roles[r].definition,goal=cfg.rules?.renegadeEasy&&roles[r].id==='renegade'?'Survive and serve on a pass and a failure.':gFlowWords.goal(def);
       return '<div class="gm-rule"><button type="button" data-gm-rule="'+r+'">'+text(label+' · '+roles[r].name)+' ↗</button>'+
         (goal?'<small>Personal goal · '+text(goal)+'</small>':'')+'</div>';
     }).join('');
     return person(focus)+'<div class="gm-clues"><div class="gm-eyebrow">Private at the deal</div>'+
       playerPrivate(focus).map(s=>'<p>'+text(s)+'</p>').join('')+profile+'</div>'+
       (!inbound.length&&!outbound.length?empty():'')+
       connections(outbound,'From '+name(focus))+connections(inbound,'To '+name(focus));
   }
   const links=groups.get(chosen);
   if(!links)return empty();
   if(!links[step])step=0;
   const {from,to}=links[step];
   const related=list.filter(e=>e.from===to&&e.to!==from);
   const choices=links.length<2?'':'<div class="gm-steps"><button type="button" data-gm-step="-1" aria-label="Previous interaction">'+ico('left')+'</button>'+
     '<select data-gm-choice aria-label="Interaction between these players">'+links.map((e,i)=>{
       const which=[e.source,e.response].map(ref=>ref&&roles[ref.r].definition.powers[ref.slot]?.label).filter(Boolean).join(' → ');
       return '<option value="'+i+'"'+(i===step?' selected':'')+'>'+(i+1)+' / '+links.length+' · '+text(e.title+
         (which&&links.some(x=>x!==e&&x.title===e.title)?' · '+which:''))+'</option>';
     }).join('')+'</select><button type="button" data-gm-step="1" aria-label="Next interaction">'+ico('right')+'</button></div>';
   return choices+'<div class="gm-path">'+person(from)+'<div class="gm-arrow" aria-hidden="true"></div>'+
     '<div class="gm-events" aria-live="polite">'+card(links[step])+'</div><div class="gm-arrow" aria-hidden="true"></div>'+person(to)+'</div>'+
     (groups.has(to+':'+from)?'<button type="button" class="gm-backlink" data-gm-next="'+to+':'+from+'">Reverse · '+text(name(to)+' → '+name(from))+'</button>':'')+
     connections(related,'Explore other links from '+name(to));
 }
 function empty(){
   return '<div class="gm-clues"><p>No matching connections. Choose another player or filter.</p><button type="button" data-gm-clear>Show all links</button></div>';
 }
 // Project the active rules beside the designer's connections. No simulation
 // is run for this panel. The same preview deal supplies the people and links.
 function tableRules(){
   const r=cfg.rules;
   if(!r||!Object.keys(r).length)return '';
   const duties=gMapDuties(deal),health=r.health||'classic',rounds=r.rounds||5;
   const labels={classic:'Classic',secrets:'Secrets',wounds:'Wounds'};
   const rows=[];
   const row=(title,line)=>rows.push('<dt>'+text(title)+'</dt><dd>'+text(line)+'</dd>');
   const order=(r.priority||gRuleOrder).flatMap(key=>{
     const v=r.victory?.[key]||{time:['pack','parity'].includes(key)?'off':'final',lock:key==='claim'};
     if(v.time==='off'||(key==='objective'&&!Object.values(r.objectives||{}).includes('exclusive')))return [];
     const timing=v.time==='round'?'after round':v.time==='final'?'finale':'immediate';
     return [gRuleTitles[key]+' · '+timing+(v.time==='immediate'?'':v.lock?', locked':', recheck')];
   });
   row('Victory priority',order.join(' → ')+'. First eligible result at each checkpoint wins.');
   for(const [id,mode] of Object.entries(r.objectives||{})){
     const role=roles.find(x=>x.id===id);
     if(role)row(role.name,gModeTitles[mode]);
   }
   row(labels[health],health==='wounds'?'Wounded players can vote and use off-crew powers. Only healthy players can serve. Each wound advances on completed missions. An unfinished countdown at the finale is safe.':
     health==='secrets'?'Reveal one fact to prevent a strike or retaliation once. Execution bypasses Secrets.':'An unprotected strike can eliminate its target.');
   if(r.assassinCurve)row('Mission shot',r.assassinCurve.join('% → ')+'%. One attempt, no final shot. A miss or a block still gives the Judge evidence.');
   if(r.usurper)row('Elections',({crew:'After two failed missions, the table also votes on the crew. The elected Usurper needs approval for their proposed crew.',
     investigate:'The first failed mission grants one living Good player a private side check.',
     deputy:'The Usurper needs election as deputy after two failed missions.',joint:'Vote on a joint ticket. The Usurper must be the elected captain after two failed missions.'})[r.usurper]||'Elect a captain.');
   if(r.termLimits)row('Term limits','The previous deputy cannot be deputy again. With over five eligible seats, neither can the previous captain.');
   if(r.orders)row('Orders','The captain discards one of three orders. The deputy selects one of two. Open tells everyone how many players used powers. Quiet tells the deputy. Conflicting accounts raise suspicion.');
   if(r.hunt)row('Night','Evil privately knows the pack. A unanimous hunt targets one non-pack player on the crew.'+(r.packRest?' Each proposal skips the following hunt.':''));
   if(r.salem)row('Disclosure','Spend one fact before learning the night target. It protects you against the shared strike that night only.');
   if(r.dayVote)row('Day','More than half of all living players must vote for the same suspect.');
   if(r.renegadeEasy||r.renegadeEscape)row('Renegade',[r.renegadeEasy&&'No leader death required.',r.renegadeEscape&&'Escape one direct hit.'].filter(Boolean).join(' '));
   const dutyTitles={investigator:'Investigator',guard:'Night guard',healer:'Night healer',marshal:r.marshal==='public'?'Public Marshal':'Hidden Marshal',medic:'Medic',witness:'Witness'};
   const seats=Object.entries(duties).filter(([,i])=>i>=0).map(([k,i])=>'<button type="button" data-gm-person="'+i+'">'+text(dutyTitles[k]+' · '+name(i))+'</button>');
   return '<details class="gm-table-rules"><summary>Table rules · '+text(labels[health])+' · Up to '+text(String(rounds))+' missions</summary>'+
    (seats.length?'<div class="gm-duties">'+seats.join('')+'</div>':'')+'<dl>'+rows.join('')+'</dl></details>';
 }
 function markup(expanded){
   const list=edges.filter(matches),groups=new Map();
   for(const e of list){
     const key=pair(e);
     if(!groups.has(key))groups.set(key,[]);
     groups.get(key).push(e);
   }
   const trace=expanded&&hub>=0;
   if(trace&&focus<0&&(!groups.has(chosen)||!chosen.split(':').map(Number).includes(hub))){
     const next=list.find(e=>e.from===hub||e.to===hub);
     chosen=next?pair(next):'';
   }else if(focus<0&&!groups.has(chosen))chosen=list.length?pair(list[0]):'';
   const buttons=Object.entries(kinds).map(([id,k])=>'<button type="button" data-gm-filter="'+id+'" aria-pressed="'+(filter===id)+'">'+(icons[id]?motif(id):'')+k+'</button>').join('');
   return '<div class="gm-inner"><div class="gm-left"><div class="gm-top"><div><div class="gm-eyebrow">Designer view / '+n+' players</div><div class="gm-title">Interaction map</div></div>'+
    (expanded?'<button type="button" data-gm-close aria-label="Close interaction map" autofocus>'+ico('x')+'</button>':'<button type="button" data-gm-expand>Expand '+ico('outbound')+'</button>')+'</div>'+
    (expanded?'<div class="gm-views" role="group" aria-label="Map view"><button data-gm-view="grid" aria-pressed="'+!trace+'">Matrix</button><button data-gm-view="paths" aria-pressed="'+trace+'">Player paths</button></div>':'')+
    tableRules()+'<div class="gm-filters" role="group" aria-label="Type of connection">'+buttons+'</div>'+
    '<div class="gm-sub"><span aria-live="polite">'+(trace?Array.from(groups.values()).filter(([e])=>e.from===hub||e.to===hub).length:groups.size)+' connections</span><label><input type="checkbox" data-gm-deal '+(atDeal?'checked':'')+'> Opening deal only</label></div>'+
    (trace?'<p class="gm-help">Follow the arrows into and out of one seat. Select a connected character to inspect the link.</p>'+paths(groups):
      '<p class="gm-help">Rows show the source or subject. Columns show who learns or responds. Pick a player or a marked cell.</p>'+matrix(groups))+
    '<p class="gm-foot">Intel includes clues about a player. Goals show who can affect a personal objective. Later links depend on timing and choices.</p></div>'+
    '<section class="gm-detail" tabindex="-1" aria-label="Connection details" data-gm-detail>'+
    '<div class="gm-detailtop"><div class="gm-eyebrow">'+(focus>=0?'Player connections':'Follow the link')+'</div><button type="button" data-gm-return>↑ Map</button></div>'+
    detail(list,groups)+'</section></div>';
 }
 function inline(){return '<div id="gm-map" class="gm">'+markup(false)+'</div>'}
 function open(){
   if(blocked)return;
   big.innerHTML=markup(true);
   dlg.showModal();dlg.scrollTop=0;document.body.classList.add('no-scroll');
 }
 function refresh(area,target,detail){
   const x=area.querySelector('.gm-matrix')?.scrollLeft||0,y=b('panel').scrollTop;
   const top=area.querySelector('.gm-left').scrollTop;
   const keepRules=area.querySelector('.gm-table-rules')?.open;
   area.innerHTML=markup(area===big);
   if(keepRules&&area.querySelector('.gm-table-rules'))area.querySelector('.gm-table-rules').open=true;
   const grid=area.querySelector('.gm-matrix');
   if(grid)grid.scrollLeft=x;
   area.querySelector('.gm-left').scrollTop=top;
   b('panel').scrollTop=y;
   const dest=area.querySelector(target);
   dest?.focus({preventScroll:true});
   if(detail){
     const panel=area.querySelector('[data-gm-detail]');
     panel.scrollTop=0;
     if(panel.offsetTop>area.querySelector('.gm-left').offsetTop)
       panel.scrollIntoView({block:'start'});
   }
 }
 function interact(ev){
   const btn=ev.target.closest('button,input,select'),area=btn?.closest('.gm');
   if(!area||(ev.type==='change')!==btn.matches('input,select'))return;
   const d=btn.dataset;
   let target='',detail=false;
   if('gmExpand' in d){open();return}
   if('gmClose' in d){dlg.close();return}
   if('gmReturn' in d){
     const go=area.querySelector('.gm-cell[aria-pressed=true],[data-gm-seat][aria-pressed=true],[data-gm-hub]')||area.querySelector('[data-gm-filter]');
     go.focus({preventScroll:true});area.scrollIntoView({block:'start'});return;
   }
   if('gmRule' in d){
     gFlows.open(+d.gmRule);
     if(d.gmSlot!=null)el('flow-dialog').querySelector('[data-power-link="'+d.gmSlot+'"]')?.click();
     return;
   }
   if('gmChoice' in d||d.gmStep){
     const option=area.querySelector('[data-gm-choice]'),count=option.options.length;
     step=d.gmStep?(step+Number(d.gmStep)+count)%count:+btn.value;
     const panel=area.querySelector('[data-gm-detail]');
     option.value=String(step);
     const selected=edges.filter(e=>matches(e)&&pair(e)===chosen)[step];
     panel.querySelector('.gm-events').innerHTML=card(selected);
     return;
   }
   step=0;
   if(d.gmView){
     hub=d.gmView==='grid'?-1:focus>=0?focus:chosen?+chosen.split(':')[0]:0;
     focus=-1;target='[data-gm-view="'+d.gmView+'"]';
   }else if('gmHub' in d){hub=+btn.value;focus=-1;chosen='';target='[data-gm-hub]'}
   else if('gmDeal' in d){atDeal=btn.checked;focus=-1;target='[data-gm-deal]'}
   else if(d.gmFilter){filter=d.gmFilter;focus=-1;target='[data-gm-filter="'+filter+'"]'}
   else if('gmClear' in d){filter='all';atDeal=false;focus=-1;target='[data-gm-filter="all"]'}
   else if(d.gmSeat!=null||d.gmPerson!=null){
     focus=+(d.gmSeat??d.gmPerson);chosen='';detail=true;target='[data-gm-detail]';
   }else if(d.gmPair||d.gmNext||d.gmVia){
     chosen=d.gmPair||d.gmNext||d.gmVia;focus=-1;detail=true;target='[data-gm-detail]';
     if(hub>=0&&area===big&&!chosen.split(':').map(Number).includes(hub))hub=+chosen.split(':')[0];
   }else return;
   refresh(area,target,detail);
 }
 for(const parent of [root,dlg]){
   parent.addEventListener('click',interact);parent.addEventListener('change',interact);
 }
 dlg.addEventListener('keydown',e=>e.stopPropagation());
 dlg.addEventListener('close',()=>{
   hub=-1;
   if(location.hash==='#interactions')try{history.replaceState(null,'','#builder')}catch{}
   big.replaceChildren();
   const area=el('gm-map');
   if(area){
     const expanded=document.activeElement?.hasAttribute('data-gm-expand');
     area.innerHTML=markup(false);
     if(expanded)area.querySelector('[data-gm-expand]').focus({preventScroll:true});
   }
   document.body.classList.toggle('no-scroll',!!document.querySelector('dialog[open]')||rail.classList.contains('open'));
 });
 b('map').onclick=open;
 b('map').innerHTML=ico('network')+'<span>Map</span>';
 return {inline,reset,open};
})();
