// One seat retains its original side, vote and leader designation. A goal-only
// assignment is intentionally absent from cardSet() and the power registry.
function layerPanel(index){
 const s=cfg.seats[index], second=roles[s.extra], objective=roles[s.objective];
 const assigned=cardSet().map(rosterKit);
 const choices=condition=>order.filter(condition)
    .sort((i,j)=>roles[i].name.localeCompare(roles[j].name)).map(i=>[i,roles[i].name]);
 const extras=choices(i=>i===s.extra||[s.side,'neutral'].includes(roles[i].side)&&
   !assigned.includes(rosterKit(i))&&i!==s.objective);
 const objectives=choices(i=>roles[i].definition.goal&&![s.r,s.office,s.extra].includes(i));
 const control=(slot,label,list)=>'<label><span class="label">'+label+'</span><span class="b-select"><select aria-label="'+label+'" id="b-'+slot+'">'+
    options([['','None'],...list],s[slot]??'')+'</select></span></label>';
 return '<section class="b-layers" aria-label="Seat assignments"><div>'+
  control('extra','Second character',extras)+control('objective','Independent objective',objectives)+'</div>'+
  '<small>Share one vote and side. A second character adds powers. An independent objective adds only its goal.</small>'+
  (second?'<h3>'+text(second.name)+'</h3><p>'+text(powers(s.extra))+'</p>'+goalFor(second)+
    '<button class="b-inline" data-file="'+s.extra+'">Read second character</button>':'')+
  (objective?'<div class="b-mission"><span class="label">Goal from '+text(objective.name)+'</span><p>'+text(objective.goal)+'</p></div>':'')+'</section>';
}
function clearSecondButtons(){
 return cfg.seats.map((s,i)=>valid(s.extra)?'<button class="smallbtn b-snug" data-clear-extra="'+i+'">Remove '+text(labelFor(s.extra))+' from seat '+(i+1)+'</button>':'').join('');
}
function layerNote(s){
 return (valid(s.extra)?'<small>+ '+text(labelFor(s.extra))+'</small>':'')+
   (valid(s.objective)?'<small>Goal · '+text(labelFor(s.objective))+'</small>':'');
}
function recordLayer(t){
 const field=t.id.slice(2),r=t.value===''?null:Number(t.value);
 const scroll=b('panel').scrollTop;
 change(next=>{if(r==null)delete next.seats[seat][field];else next.seats[seat][field]=r});
 b('panel').scrollTop=scroll;
 focusOn('#'+t.id);
 announce((field==='extra'?'Second character':'Objective')+(r==null?' removed':' assigned · '+labelFor(r)));
}
