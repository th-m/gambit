// A target ranks measured outcomes. The game engine never receives this preference.
const winTarget=(()=>{
 const $=name=>el('wt-'+name);
 const key='gambit.winTarget.v1';
 const {count,results}=winStudy;
 let good=50,style='default',expanded=false,candidates=[],selected,current;
 const validTarget=value=>Number.isInteger(value)&&value>=0&&value<=100;
 try{
   const stored=JSON.parse(localStorage.getItem(key));
   if(validTarget(stored?.good))good=stored.good;
   if(Object.hasOwn(gPresets,stored?.style))style=stored.style;
 }catch{}
 $('style').innerHTML=options(Object.entries(gPresets),style);
 const pct=wins=>(100*wins/count).toFixed(2)+'%';
 const split=x=>'<b class="wt-good">'+pct(x.wins[style])+'</b><span class="wt-slash"> / </span><b class="wt-evil">'+pct(count-x.wins[style])+'</b>';
 const gap=x=>Math.abs(x.wins[style]*100-good*count);
 const distance=x=>gap(x)?(gap(x)/count).toFixed(2)+' pts':'Exact';
 // Compare the full rule-bearing setup. A preset ID alone can survive an edit.
 const identity=x=>JSON.stringify([x.leaders.good,x.leaders.evil,x.assassin,x.trialMode||'auto',
   x.seats.map(s=>[s.side,s.r,s.office,s.extra,s.objective]),gNormalizeRules(x.rules)]);
 function refresh(){
   candidates=[];
   const actual=identity(cfg);
   for(const row of results){
     if(row.size!==n)continue;
     const game=row.config?mapLineup({...row.config,preset:'custom',seed:cfg.seed},byId):makeGame(n,row.preset,cfg.seed);
     if(!validSetup(game,n)||assessGame(game).some(issue=>issue.kind==='block'))continue;
     candidates.push({...row,game,name:row.label||presets[row.preset],matches:identity(game)===actual});
   }
   const menu=b('preset'),group=document.createElement('optgroup');
   group.label='Tested variations';
   const studies=candidates.filter(row=>row.preset.startsWith('v7-'));
   for(const row of studies)group.append(new Option(row.name,row.preset));
   if(studies.length)menu.append(group);
   current=candidates.find(row=>row.matches);
   const filter=$('scope').value;
   if(filter==='variants')candidates=studies;
   if(filter==='base')candidates=candidates.filter(x=>!x.preset.startsWith('v7-'));
   if(filter==='rules')candidates=candidates.filter(x=>
      JSON.stringify(gNormalizeRules(x.game.rules))===JSON.stringify(gNormalizeRules(cfg.rules))&&
      x.game.assassin===cfg.assassin&&x.game.trialMode===cfg.trialMode);
   if(current?.config&&cfg.preset==='custom'&&b('preset').selectedOptions[0])b('preset').selectedOptions[0].textContent=current.name;
   if(current?.preset.startsWith('v7-')&&cfg.preset==='custom')menu.value=current.preset;
   rank(selected?.size===n?selected.preset:null);
 }
 function rank(keep){
   // Integer distances avoid rounding ties. Prefer an already loaded game on a tie.
   candidates.sort((a,b)=>gap(a)-gap(b)||Number(b.matches)-Number(a.matches)||a.preset.localeCompare(b.preset,'en'));
   selected=candidates.find(row=>row.preset===keep)||candidates[0];
   const best=candidates[0];
   $('target').innerHTML='<span class="wt-good">Good '+good+'%</span> · <span class="wt-evil">Evil '+(100-good)+'%</span>';
   $('good').value=good;
   $('evil').value=100-good;
   $('range').value=good;
   $('range').style.setProperty('--wt',good+'%');
   $('range').setAttribute('aria-valuetext',good+'% Good, '+(100-good)+'% Evil');
   $('guide').textContent=n+' players · '+candidates.length+' lineups · '+count.toLocaleString('en-US')+' simulated games per lineup';
   const rates=candidates.map(row=>row.wins[style]);
   const min=Math.min(...rates),max=Math.max(...rates);
   const outside=good*count<100*min||good*count>100*max;
   $('range-note').hidden=!!selected&&!outside;
   $('range-note').textContent=!selected?'No tested lineup matches these rules. Simulate this lineup or choose a different comparison.':outside?
     'Good’s simulated range for this play style is '+pct(min)+' to '+pct(max)+'.':'';
   $('live').textContent=best?'Closest for '+n+' players, '+best.name+'. Good '+pct(best.wins[style])+', Evil '+pct(count-best.wins[style])+'.':'No matching size.';
   drawList();
 }
 function drawList(){
   const rows=expanded?candidates:candidates.slice(0,3);
   if(!rows.includes(selected))selected=rows[0];
   $('list').innerHTML=rows.map(x=>'<label class="wt-choice"><span><input type="radio" name="wt-option" value="'+text(x.preset)+'" '+(x===selected?'checked':'')+'>'+text(x.name)+'</span>'+
    '<span>'+split(x)+'</span><span>'+distance(x)+'</span></label>').join('');
   $('more').hidden=candidates.length<=3;
   $('more').textContent=expanded?'Show closest three':'See all '+candidates.length+' lineups';
   $('more').setAttribute('aria-expanded',String(expanded));
   $('roster').parentElement.hidden=!selected;
   preview();
 }
 function preview(){
   if(!selected)return;
   const game=selected.game;
   const ranges=Object.values(selected.wins);
   $('spread').textContent=pct(Math.min(...ranges))+' – '+pct(Math.max(...ranges));
   $('bars').innerHTML=Object.entries(gPresets).map(([id,title])=>{
     const wins=selected.wins[id];
     return '<div class="wt-profile'+(id===style?' wt-active':'')+'"><span>'+text(title)+'</span>'+
       '<span class="wt-track" aria-hidden="true"><i style="width:'+pct(wins)+'"></i></span><b>'+pct(wins)+'</b></div>';
   }).join('')+'<p>Each row uses the same 10,000 deals. The white line marks 50%. Mixed seats assigns a style to each seat by seeded draw.</p>';
   $('fresh').hidden=!selected.holdout;
   $('fresh').textContent=selected.holdout?'Fresh deals · '+gPresets[style]+' · '+pct(selected.holdout[style])+' Good in another 10,000 games.':'';

   const team=side=>game.seats.filter(s=>s.side===side).map(s=>{
     const names=[s.r,s.office,s.extra].filter(valid).map(i=>text(labelFor(i))).join(' + ');
     return names+(valid(s.objective)?' (goal from '+text(labelFor(s.objective))+')':'');
   }).join(', ');
   const settings=game.leaders.good==='random'&&game.leaders.evil==='random'
     ? ['Random leaders']
     : sides.map(side=>sideName[side]+' leader · '+text(labelFor(game.leaders[side])));
   const cards=game.seats.flatMap(s=>[s.r,s.extra,s.office]).filter(valid);
   if(game.rules)settings.push(text(gRulesSummary(game)));
   if(!game.rules?.assassinCurve&&cards.includes(byId('assassin')))settings.push('Assassin · '+text(shots[game.assassin]));
   if(cards.some(i=>roles[i].definition.powers.some(p=>allSteps(p.steps).some(s=>s.op==='trial'))))
     settings.push('Trial · '+text(trialLabels[game.trialMode]));
   $('roster').innerHTML='<h3>'+text(selected.name)+'</h3>'+
     sides.map(side=>'<p><b class="wt-'+side+'">'+sideName[side]+'</b>'+team(side)+'</p>').join('')+
     '<p class="wt-settings">'+settings.join(' &nbsp; / &nbsp; ')+'</p>';
   $('current').innerHTML=selected.matches?'<b>Current lineup</b> · '+text(gPresets[style]):
      current?'Current lineup · '+split(current):'Current lineup has no matching study.';
   $('apply').textContent=selected.matches?'Verify in simulator':'Use lineup';
   $('foot').textContent=(style==='mixed'?'Mixed seats assigns one of five styles to each player per deal. ':'')+'Gap is measured in percentage points. Estimates use Adaptive (v8) and mixed Evil ballots. Actual players may get different results.';
 }
 function update(value){
   good=value;
   try{localStorage.setItem(key,JSON.stringify({good,style}))}catch{}
   rank();
 }
 for(const field of ['good','evil','range']){
   const input=$(field);
   input.oninput=()=>{
     if(!input.validity.valid||!validTarget(input.valueAsNumber))return;
     update(field==='evil'?100-input.valueAsNumber:input.valueAsNumber);
   };
   input.onchange=()=>{if(!input.validity.valid)input.value=field==='evil'?100-good:good};
   input.onblur=input.onchange;
 }
 $('styles-toggle').onclick=()=>{
   const open=$('bars').hidden;
   $('bars').hidden=!open;
   $('styles-toggle').setAttribute('aria-expanded',String(open));
 };
 $('scope').onchange=()=>{expanded=false;selected=null;render()};
 b('preset').addEventListener('change',e=>{
   if(!e.target.value.startsWith('v7-'))return;
   const row=results.find(x=>x.preset===e.target.value&&x.size===n);
   if(!row)return;
   e.stopPropagation();
   seat=0;if(tab!=='links')tab='intel';
   setConfig(mapLineup({...structuredClone(row.config),preset:'custom',seed:cfg.seed},byId),false);
   announce('Loaded '+row.label);
 });
 $('reset').onclick=()=>update(50);
 $('style').onchange=()=>{style=$('style').value;update(good)};
 $('more').onclick=()=>{expanded=!expanded;drawList()};
 $('list').onchange=e=>{
   selected=candidates.find(x=>x.preset===e.target.value);
   preview();
 };
 $('apply').onclick=()=>{
   if(!selected||selected.size!==n)return;
   if(selected.matches){
     openSimulator({count,seed:winStudy.seed,policy:winStudy.policy,style});
     return;
   }
   const chosen=selected;
   seat=0;
   if(tab!=='links')tab='intel';
   setConfig(structuredClone(chosen.game),false);
   announce('Loaded '+chosen.name+' for '+n+' players. Use Undo to restore your previous lineup.');
 };
 return {refresh};
})();
