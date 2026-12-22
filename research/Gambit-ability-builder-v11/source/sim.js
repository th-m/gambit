const openSimulator=(()=>{
 const dialog=document.createElement('dialog');
 dialog.id='sim-dialog';dialog.className='paper';dialog.setAttribute('aria-labelledby','sim-title');
 dialog.innerHTML='<div class="sv-head"><div class="sv-line"><h2 id="sim-title">Game simulator</h2><span id="sim-table" class="mono"></span></div><button id="sim-close" class="iconbutton" aria-label="Close simulator">'+ico('x')+'</button></div><div class="sv-body"><div id="gs-top"></div><div id="gs-status" role="status"></div><div id="gs-output"></div></div>';
 document.body.append(dialog);
 const $=id=>dialog.querySelector('#'+id),body=dialog.querySelector('.sv-body'),top=$('gs-top'),out=$('gs-output'),status=$('gs-status');
 const bt=(a,t,k='',attrs='')=>'<button type="button" class="gs-btn '+k+'" data-gs="'+a+'" '+attrs+'>'+t+'</button>';
 const field=(label,control)=>'<label class="gs-field"><span>'+text(label)+'</span>'+control+'</label>';
 const menu=(name,pairs,value,attrs='')=>'<select '+name+' '+attrs+'>'+options(pairs,value)+'</select>';
 const box=(name,value,type='text',attrs='')=>'<input '+name+' value="'+text(value??'')+'" type="'+type+'" '+attrs+'>';
 const info=t=>'<p class="sv-fine">'+t+'</p>';
 const section=(label,content,open=false)=>'<details class="gs-fold" '+(open?'open':'')+'><summary>'+label+'</summary>'+content+'</details>';
 const win=s=>s==='good'?'Good':s==='individual'?'Individual':'Evil',pct=(x,n)=>n?(100*x/n).toFixed(1)+'%':'—',delta=(x,digits=1)=>(x>0?'+':'')+x.toFixed(digits)+' pp';
 const profileKey='gambit.strategies.v2',replayKey='gambit.replays.v2';
 const profile=()=>({preset:'default',rules:[],players:{}});
 let prefs=profile(),editing='all',key,tab='batch',num=100,seed=1,compare=true,playing=0,policy='mixed',job=null,report,previous,record,trace,mode,original,muted=-1,library=[],backup=null;
 const reasoning={adaptive:'Adaptive (v8)',v7:'Adaptive (v7)',classic:'Classic (v3)'};
 const reasoningHelp={
   adaptive:'Players bluff, weigh clues and react to the score. Evil players coordinate with known allies. The Assassin weighs hit chances against remaining opportunities. Random play stays random.',
   v7:'Players bluff and update their suspicions from clues and public claims. Named styles use the earlier sabotage rates and timing rules. Keep the same seed and game count to compare runs.',
   classic:'Replay the earlier simulator with its original suspicion and discussion rules.'
 };
 let model='adaptive',perspective='all';
 const modelName=s=>{
   if(!s.cfg.social||!s.cfg.tactics)return reasoning[s.cfg.social?'v7':'classic'];
   const settings=gNormalizeBehavior(s.cfg.behavior);
   return Object.keys(gBehaviorDefaults).some(k=>settings[k]!==gBehaviorDefaults[k])?'Adaptive (custom)':reasoning.adaptive;
 };
 const strategyName=s=>{
   const players=Object.values(s.players),custom=players.filter(p=>p.preset).length;
   const rules=s.rules.length+players.reduce((a,p)=>a+p.rules.length,0);
   return gPresets[s.preset]+(custom?' · '+custom+' seat override'+(custom===1?'':'s'):'')+(rules?' · '+rules+' rule'+(rules===1?'':'s'):'');
 };
 const reportName=s=>modelName(s)+' · '+strategyName(s.strategy)+' · Seed '+s.seed+' · '+s.cfg.policy+' ballots'+(s.cfg.tactics?' · '+describeHabits(gNormalizeBehavior(s.cfg.behavior)):'');
 const who=(s,i)=>text(s.book[i]?.name??'Open seat');
 const seatLabel=(s,i)=>{const p=s.cfg.seats[i];return (i+1)+' · '+s.book[p.r].name+(p.office==null?'':' + '+s.book[p.office].name)+(p.extra==null?'':' + '+s.book[p.extra].name)};
 const habits=()=>gNormalizeBehavior(prefs.behavior);
 const describeHabits=h=>'Coordination '+h.coordination+'% · '+h.deduction+' deduction · '+h.bluffing+' bluffing · '+h.sharing+' sharing · '+h.mistakes+'% mistakes';
 const habitPanel=()=>{
   const fields={coordination:'Evil coordination',deduction:'Deduction',bluffing:'Bluffing',sharing:'Sharing clues',mistakes:'Mistakes'};
   const active=habits();
   return '<div class="gs-row">'+Object.entries(fields).map(([k,label])=>field(label,menu('data-behavior="'+k+'"',gBehaviorOptions[k].map(v=>[v,typeof v==='number'?v+'%':v[0].toUpperCase()+v.slice(1)]),active[k]))).join('')+'</div>'+
    info('Coordination only helps allies who know each other. No setting grants hidden knowledge. Random seats ignore these controls. Explicit rules and manual choices take priority.')+
    '<div class="gs-row">'+bt('behavior-default','Restore v8','gs-small')+bt('behavior-independent','Independent votes','gs-small')+
    Object.keys(studyProfiles).map((key,i)=>bt('profile-'+i,text(key),'gs-small')).join('')+'</div>';
 };
 function setHabits(value){
   prefs.behavior={...gNormalizeBehavior(value)};storePrefs();
   $('gs-habits').innerHTML=habitPanel();
   $('gs-habits').closest('details').querySelector('summary').textContent='Intelligence & coordination · '+habits().coordination+'%';
 }
 const makeSetup=()=>gSnapshot({...cfg,policy,behavior:habits(),social:model!=='classic',tactics:model==='adaptive'},seed,prefs);
 function getStore(k,def){try{return JSON.parse(localStorage.getItem(k)||'null')??def}catch{return def}}
 function announce(msg){status.textContent=msg||''}
 let beforeStudy;
 function storePrefs(){
   if(beforeStudy)return;
   try{const all=getStore(profileKey,{});all[key]=prefs;localStorage.setItem(profileKey,JSON.stringify(all))}
   catch{announce('This strategy will last until the page is closed. Browser storage is unavailable.')}
 }
 const strategyTitle=()=> 'Player strategies · '+text(strategyName(prefs));
 function strategy(){
   const local=editing!=='all',p=local?prefs.players[editing]||{preset:'',rules:[]}:prefs;
   const customRules=p.rules.map((r,i)=>{
     const sel=(label,k,choices)=>field(label,menu('data-rule="'+k+'"',Object.entries(choices),r[k]));
     const input=(label,k,type,attrs)=>field(label,box('data-rule="'+k+'"',r[k],type,attrs));
     return '<div class="gs-rule" data-scope="'+editing+'" data-rule-index="'+i+'"><div class="gs-row"><b>Rule '+(i+1)+'</b>'+bt('earlier-'+i,'Move up','gs-small',i?'':'disabled')+bt('delete-'+i,'Remove','gs-small')+'</div><div class="gs-grid">'+
      sel('When choosing', 'kind',gDecisionKinds)+input('Power name contains','power','text','maxlength="60" placeholder="Any power"')+
      input('First round','start','number','min="0" max="10"')+input('Last round','end','number','min="0" max="10"')+
      input('Minimum best score','threshold','number','placeholder="Any" step="0.1" min="-50" max="50"')+
      input('Chance (%)','chance','number','min="0" max="100"')+sel('Response','action',{best:'Highest score',lowest:'Lowest score',first:'First option',last:'Last option',random:'Pick randomly',label:'Match answer',timeout:'No response',default:'Role default'})+
      (r.action==='label'?input('Answer text','label','text','maxlength="90" placeholder="e.g. Pardon"'):'')+'</div></div>';
   }).join('');
   return '<div class="gs-row">'+field('Strategy for',menu('id="gs-edit"',[['all','Whole table'],...cfg.seats.map((p,i)=>[i,(i+1)+' · '+roles[p.r].name])],editing))+
   field('Play style',menu('id="gs-preset"',[...(local?[['','Use table style']]:[]),...Object.entries(gPresets).filter(([id])=>!local||id!=='mixed')],p.preset))+
   bt('reset-style','Reset strategy','gs-small')+'</div>'+
   info('The first matching rule wins. Seat rules run before table rules. Scores reflect a player’s own clues and preferences. Round 0 is the deal. Exact text works for a single answer. Timed-out choices follow the ability’s fallback.')+
   customRules+bt('add-rule',ico('plus')+' Add decision rule')+info('Mixed seats assigns a style to each player for each deal. It draws from role defaults, aggressive, cautious, opportunistic and conservative. You can override individual seats. '+(beforeStudy?'Verification settings last until you close this window.':'Changes are saved locally for this lineup.'));
 }
 function showLibrary(){
   return library.length?section('Saved replays · '+library.length,library.map((r,i)=>'<div class="gs-row gs-saved"><strong>'+text(r.title)+' · '+modelName(r.setup)+'</strong>'+bt('load-'+i,'Open replay','gs-small')+bt('drop-'+i,'Remove','gs-small')+'</div>').join('')):'';
 }
 function home(){
   mode=null;record=null;backup=null;
   const isBatch=tab==='batch',isPlayer=tab==='player';
   const labels={batch:'Batch',player:'Play as a character',director:'Director'};
   $('sim-table').textContent=n+' players';
   top.innerHTML='<div class="gs-tabs">'+Object.entries(labels).map(([k,t])=>bt('tab-'+k,t,'','aria-pressed="'+(tab===k)+'"')).join('')+'</div>'+
   '<div class="gs-settings"><p>'+({batch:'Play repeated games with the current lineup. Replay a turning point or compare two strategies using the same deals.',player:'Make decisions for one seat. You’ll see the table and your private clues. Other players follow their strategies.',director:'Pause at every decision. Inspect private information and rewind any choice to explore a different outcome.'})[tab]+'</p>'+
   '<div class="gs-row">'+(isBatch?field('Games',box('id="sim-count"',num,'number','min="1" max="10000"')):isPlayer?field('Your seat',menu('id="gs-seat"',cfg.seats.map((p,i)=>[i,(i+1)+' · '+roles[p.r].name+(p.office!=null?' + '+roles[p.office].name:'')+(p.extra!=null?' + '+roles[p.extra].name:'')]),playing)):'')+
   '<div class="gs-row gs-seed">'+field('Starting seed',box('id="sim-seed"',seed,'number','min="0" max="4294967295"'))+bt('seed',ico('shuffle'),'gs-icon','aria-label="Shuffle seed" title="Shuffle seed"')+'</div>'+
   field('Evil ballots',menu('id="gs-evil"',[['mixed','Mixed'],['quiet','Cautious'],['bold','Aggressive']],policy))+
   field('Player reasoning',menu('id="gs-social"',Object.entries(reasoning),model,'aria-describedby="gs-reasoning"'))+
   bt('go',ico('next')+(isBatch?'Run games':isPlayer?'Take my seat':'Direct game'),'gs-primary','id="sim-run"')+'</div>'+
   info(text(gRulesSummary(cfg)))+'<p class="sv-fine" id="gs-reasoning" aria-live="polite">'+reasoningHelp[model]+'</p>'+
   (isBatch?'<label class="gs-check"><input id="gs-compare" type="checkbox" '+(compare?'checked':'')+'> Measure each character’s impact with paired games <small>Slower</small></label>':'')+
   '<div id="gs-habit-wrap" '+(model==='adaptive'?'':'hidden')+'>'+section('Intelligence & coordination · '+habits().coordination+'%','<div id="gs-habits">'+habitPanel()+'</div>')+'</div>'+
   section(strategyTitle(),'<div id="gs-strategy">'+strategy()+'</div>')+showLibrary()+'</div>';
   out.innerHTML=isBatch&&report?results():'';
   body.scrollTop=0;
 }
 function editProfile(){
   if(editing==='all')return prefs;
   return prefs.players[editing]??={preset:'',rules:[]};
 }
 function redrawStrategy(){storePrefs();const area=$('gs-strategy');area.closest('details').querySelector('summary').textContent=strategyTitle();area.innerHTML=strategy()}
 function rulesChanged(el){
   const k=el.dataset.rule,row=el.closest('[data-rule-index]');
   if(!row||row.dataset.scope!==editing)return;
   const r=editProfile().rules[+row.dataset.ruleIndex];
   if(el.type==='number'){
      if(k==='threshold'&&!el.value)r[k]=null;
      else{const val=Math.min(+el.max,Math.max(+el.min,+el.value));el.value=r[k]=k==='threshold'?val:Math.round(val)}
   }else r[k]=el.value;
   if(r.start>r.end){if(k==='start')r.end=r.start;else r.start=r.end;redrawStrategy()}
   else if(k==='action')redrawStrategy();else storePrefs();
 }
 const capture=()=>({setup:makeSetup(),mode:tab,seat:playing,answers:[],muted:-1});
 async function batch(){
   const setup=makeSetup(),ctl=new AbortController();job=ctl;
   top.innerHTML='<div class="gs-settings"><h3>Playing '+num.toLocaleString()+' games</h3><div class="gs-row"><progress id="gs-progress" max="'+num+'" value="0"></progress><span id="gs-done">0%</span>'+bt('stop','Stop run')+'</div></div>';
   out.innerHTML='';
   let notice='';
   try{
    await new Promise(r=>setTimeout(r,20));
    const result=await gBatch(setup,num,(done,n)=>{if(job===ctl){$('gs-progress').value=done;$('gs-done').textContent=pct(done,n)}},ctl.signal,compare);
    previous=report;report={setup,result};
   }catch(e){notice=e.name==='AbortError'?'Stopped. Partial games were discarded.':e.message}
   finally{if(job===ctl){job=null;home();announce(notice);if(!notice)out.scrollIntoView({block:'start'})}}
 }
 function results(){
   const {setup:s,result:r}=report,den=r.count,avg=x=>(x/den).toFixed(2);
   const digits=beforeStudy||den===10000?2:1;
   const winRate=wins=>(100*wins/den).toFixed(digits)+'%';
   const percent=r.good/den*100,p=r.good/den,z=1.96,center=(p+z*z/(2*den))/(1+z*z/den),spread=z*Math.sqrt(p*(1-p)/den+z*z/(4*den*den))/(1+z*z/den);
   const replay=(i,r=-1)=>bt('example-'+i+'-'+(r+1),'Game '+(i+1),'gs-small');
   const grid=(head,rows)=>'<div class="gs-scroll"><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
   let compareText='';
   if(previous&&previous.setup.seed===s.seed&&previous.result.count===den){
      compareText='<div class="gs-compare">Good win rate vs previous run on the same deals <b>'+delta((r.good-previous.result.good)*100/den,digits)+'</b> · '+text(reportName(previous.setup))+' · '+winRate(previous.result.good)+' '+bt('swap','View previous','gs-small')+'</div>';
   }
   const behavior=s.cfg.social?'<section class="gs-behavior"><h4>Table averages per game</h4><dl>'+
     Object.entries({socialClaims:'Public claims',socialBluffs:'Bluffs within those claims',socialUpdates:'Private belief changes',socialRevisions:'Trust updates'})
       .map(([k,label])=>'<div><dt>'+label+'</dt><dd>'+avg(r.measures[k]||0)+'</dd></div>').join('')+
     '</dl></section>':'';
   const mLabels={assassinAttempts:'Assassin shots',assassinHits:'Shots on target before defenses',assassinBlocked:'Blocked shots',witnessChecks:'Witness checks',witnessIDs:'Private identifications',witnessTips:'Anonymous tips',witnessAccusations:'Public accusations',wounds:'Wounds',healed:'Treated injuries',recovered:'Natural recoveries',poisonDeaths:'Fatal deadlines',secretsRevealed:'Secrets spent',earlyWoundFinale:'Early finales from wounds',woundedMisses:'Missions missed by wounded seats',crewSeats:'Crew seats filled',escapes:'Renegade escapes',renegadeServed:'Renegade missions',mandates:'Election claims',eligibleElections:'Eligible elections',crewVotes:'Crew votes',crewApprovals:'Crew approvals',proposalLosses:'Rejected pairs or crews',investigations:'Investigations',huntAttempts:'Pack votes',hunts:'Pack hunts',dayExecutions:'Day executions',marshalAttacks:'Attacks on the Marshal'};
   Object.assign(mLabels,{
     tacticalBallots:'Evil ballot choices, including revotes',
     tacticalFails:'Fail votes on those ballots',
     tacticalCover:'Pass votes to cover a known ally',
     tacticalUrgent:'Evil ballot choices at Good’s match point',
     tacticalBlocks:'Fail votes at Good’s match point',
     tacticalShotOffers:'Mission shot opportunities',
     tacticalShotUses:'Mission shots chosen'
   });
   const extraEvents=Object.entries(r.measures).filter(([k,v])=>v&&!['executions','multi','tipOnly','trials','rejections'].includes(k)&&!k.startsWith('social'));
   const personalWin=r.individual?'<div class="gs-gold">Individual <b>'+winRate(r.individual)+'</b><small>'+r.individual+' wins</small></div>':'';
   return '<section class="gs-report"><div class="gs-row"><h3>Results</h3><span class="gs-stamp">'+den.toLocaleString()+' games · '+text(reportName(s))+'</span></div>'+
   '<div class="gs-scores"><div>Good <b>'+winRate(r.good)+'</b> <small>'+r.good+' wins</small></div>'+personalWin+'<div>Evil <b>'+winRate(r.evil)+'</b> <small>'+r.evil+' wins</small></div></div><div class="gs-meter"><div style="width:'+percent+'%"></div><span style="width:'+((r.individual||0)*100/den)+'%"></span></div>'+
   info('Good win rate, 95% Wilson interval '+pct(center-spread,1)+' – '+pct(center+spread,1)+' · '+avg(r.missions)+' missions per game. These estimates reflect the chosen strategies and need tabletop playtesting.')+compareText+behavior+
   '<div class="gs-row">'+field('Game number',box('id="gs-index"',1,'number','min="1" max="'+den+'"'))+bt('example','Review game')+bt('repeat','Use these deals')+'</div>'+
   section('How games ended',grid(['Decided by','Wins'],Object.entries({byScore:'Mission score',byLeader:'One surviving leader',byDouble:'Same-wave leader deaths',byClaim:'Sealed victory claim',byParity:'Evil parity',byPack:'Pack eliminated',byObjective:'Exclusive objective'}).map(([k,v])=>[v,r.reasons[k]||0]))+
    grid(['Events','Total','Per game'],Object.entries({rejections:'Three rejected captains',trials:'Trials',tipOnly:'Trials from tips alone',multi:'Multiple suspects',executions:'Executions'}).map(([k,v])=>[v,r.measures[k]||0,avg(r.measures[k]||0)]))+
    (extraEvents.length?grid(['Mechanic','Total','Per game'],extraEvents.map(([k,v])=>[mLabels[k]||text(k.replace(/[A-Z]/g,l=>' '+l.toLowerCase())),v,avg(v)])):'')+
    (Object.keys(r.goals).length?grid(['Personal objective','Met','Won'],Object.entries(r.goals).map(([k,v])=>[who(s,k),pct(r.completed?.[k]??v,r.attempts[k]),pct(v,r.attempts[k])])):'')+
    (Object.keys(r.personal).length?grid(['Personal claim','Games earned'],Object.entries(r.personal).map(([k,v])=>[who(s,k),pct(v,den)])):'') )+
   section('Character impact',info(r.compare?'Each paired game disables all powers and special knowledge for one character. Good Δ is the change in Good wins with the character enabled, in percentage points. Flips count changed winners. Open a game to compare both versions.':'Enable paired games to measure the change in winner when all of a character’s powers are off.')+
     grid(['Character','Used in','Uses / game',...(r.compare?['Good Δ','Flips','Compare']:[])],r.stats.map(t=>[who(s,t.r),t.dealOnly?'At deal':pct(t.used,den),t.dealOnly?'—':avg(t.total),...(r.compare?[delta((r.good-t.off)*100/den),t.flips,replay(Math.max(0,t.sample),t.r)]:[])])),true)+
   section('Ability branches · '+r.branches.size,info('Counts are events across all automatic games. A saved report can resolve later or expire without reaching a player.')+
    grid(['Character and step','Offered','Chosen','Resolved','Expired','Replay'],Array.from(r.branches.values()).map(t=>[who(s,t.r)+' · '+text(t.k),t.offered,t.chosen,t.resolved,t.expired,replay(t.example)])),true)+
   section('Run settings','<pre>'+text(JSON.stringify({social:s.cfg.social,tactics:s.cfg.tactics,behavior:s.cfg.tactics?s.cfg.behavior:null,policy:s.cfg.policy,gameRules:s.cfg.rules||{},...s.strategy},null,2))+'</pre>')+'</section>';
 }


 function start(r){
   // Missing flags identify snapshots from before each reasoning mode existed.
   r.setup.cfg.social??=false;
   r.setup.cfg.tactics??=false;
   record=r;mode=r.mode;muted=r.muted??-1;original=null;backup=null;perspective='all';
   drawGame();
 }
 function drawGame(){
   const s=record.setup,player=mode==='player',idx=record.seat;
   trace=gTrace(s,record.answers,mode,idx,muted);
   const {next:d,choices,events,game}=trace;
   const people=game?.players||gRun(s.cfg,s.seed,{dealOnly:true,roles:s.book,muted}).players;
   const actor=i=>text(people[i].name);
   const identity=(p)=>who(s,p.r)+(p.office!=null?' + '+who(s,p.office):'')+(p.extra!=null?' + '+who(s,p.extra):'')+(p.objective!=null?' · Objective from '+who(s,p.objective):'')+' · '+win(p.side)+(p.leader?' · Leader':'');
   $('sim-table').textContent=(player?'Your seat':mode==='director'?'Director':'Replay')+' · '+modelName(s)+' · '+s.seed;
   const tools=bt('home','Back to setup')+(!player&&record.compare!=null?bt('toggle',muted===-1?'Turn off '+who(s,record.compare):'Restore '+who(s,record.compare)):'')+
     (backup?bt('restore','Original replay'):'')+bt('save','Save replay')+(d?bt('finish',player?'Auto-play my remaining turns':'Finish automatically'):'');
   top.innerHTML='<div class="gs-toolbar">'+tools+'</div>';
   const roster=player?'<div class="gs-player"><span class="gs-stamp">You are '+actor(idx)+'</span><h3>'+identity(people[idx])+'</h3>'+[people[idx].r,people[idx].office,people[idx].extra].filter(Number.isInteger).map(r=>info(text(s.book[r].definition.card.rule))).join('')+[...new Set([people[idx].r,people[idx].office,people[idx].extra,people[idx].objective])].filter(i=>s.book[i]?.goal).map(i=>info('Goal · '+text(s.book[i].goal))).join('')+'</div>':
   section('Director’s table',people.map((p,i)=>'<div class="gs-saved"><b>'+actor(i)+'</b> · '+identity(p)+(p.alive?'':' · Out')+'</div>').join(''),false);
   const summary=game?'<div class="gs-verdict gs-'+game.winner+'"><span class="gs-stamp">Good '+game.score[0]+' — '+game.score[1]+' Evil</span><h3>'+win(game.winner)+' wins</h3><p>'+text(game.reason)+'</p></div>':'';
   const prompt=d?'<form id="gs-answer"><span class="gs-stamp">'+text(d.phase)+' · '+actor(d.seat)+(player?'':' · '+who(s,d.role))+'</span><h3 tabindex="-1" id="gs-prompt">'+text(d.title)+'</h3>'+
   (d.reason&&!player?info('Strategy · '+text(d.reason)):'')+(d.branch&&!player?'<p>'+text(d.branch)+'</p>':'')+
   info(d.max>1?'Choose '+(d.min===d.max?d.min:d.min+' to '+d.max)+'.':'Choose one response.')+
   '<div class="gs-choices">'+d.options.map((o,k)=>'<label><input type="'+(d.max===1?'radio':'checkbox')+'" name="pick" value="'+k+'"><span>'+text(o.label)+'</span></label>').join('')+'</div><div class="gs-row"><button type="submit" class="gs-btn gs-primary" disabled>Confirm</button>'+
   bt('suggested','Use strategy')+bt('miss','No response')+'</div>'+info('Strategy · '+(d.defaults.map(v=>text(d.options.find(o=>String(o.id)===v)?.label||'')).join(', ')||'No response'))+'</form>':'';
   const lens=!player&&s.cfg.social?menu('id="gs-perspective"',[['all','All events'],['public','Public events only'],...people.map((p,i)=>[String(i),p.name+' · public and private'])],perspective,'aria-label="Event log perspective"'):'';
   const legend=s.cfg.social?info('Positive suspicion points toward Evil. Negative points toward Good. Each player can be mistaken.'):'';
   function updateLog(){
     const view=player?String(idx):perspective;
     let last='';
     const log=events.map(e=>{
        if(view!=='all'&&e.to!=='table'&&(view==='public'||!Array.isArray(e.to)||!e.to.includes(+view)))return '';
        const phase=e.phase!==last?'<h4>'+text(e.phase)+'</h4>':'';last=e.phase;
        const dest=e.to==='table'?'Table':view!=='all'?'Private':Array.isArray(e.to)?e.to.map(actor).join(', '):'Director';
        return phase+'<div class="gs-log"><b>'+dest+'</b> '+text(e.text)+'</div>';
     }).join('');
     const logbook=out.querySelector('.gs-logbook');
     logbook.innerHTML=log||info('Waiting for the first event.');
     logbook.scrollTop=d?logbook.scrollHeight:0;
   }
   const change=player?'':section('Rewind a decision · '+choices.length,info('Return to a choice and replace it. Earlier responses stay fixed. Every later choice is recalculated and the original replay stays available.')+
    '<div class="gs-rewind">'+box('id="gs-search"','','search','aria-label="Search decisions" placeholder="Search players, powers or answers"')+menu('id="gs-filter"', [['','All decisions'],...Object.entries(gDecisionKinds).filter(([k])=>choices.some(x=>x.info.kind===k))],'','aria-label="Filter by type of decision"')+'</div><div class="gs-history">'+choices.map(({info:x,answer,manual},i)=>'<div class="gs-turn" data-kind="'+text(x.kind)+'"><div><span class="gs-stamp">'+text(x.phase)+' · '+actor(x.seat)+(x.branch?' · '+text(x.branch):'')+(manual?' · Manual':'')+'</span><br>'+text(x.title)+' <strong>'+ (answer.map(id=>text(x.options.find(o=>String(o.id)===id)?.label||id)).join(', ')||'No response')+'</strong></div>'+bt('rewind-'+i,'Rewind','gs-small')+'</div>').join('')+'</div>',!!game);
   const banner=(muted!==-1?'<div class="gs-banner">All powers off · '+who(s,muted)+'</div>':backup?'<div class="gs-banner">Changed decision · Original '+text(original||'in progress')+'</div>':'');
   out.innerHTML='<div class="gs-session">'+banner+'<div class="gs-play"><div>'+summary+prompt+roster+'</div><div><div class="gs-row gs-log-head"><h3>'+(player?'What you know':'Event log')+'</h3>'+lens+'</div>'+legend+'<div class="gs-logbook" tabindex="0"></div></div></div>'+change+
    (!player?section('Rules for this replay',s.ids.map(i=>'<p><b>'+who(s,i)+'</b> '+text(s.book[i].definition.card.rule)+'</p>').join('')):'')+'</div>';
   body.scrollTop=0;updateLog();
   if(lens)$('gs-perspective').onchange=e=>{perspective=e.target.value;updateLog()};
   if(d)$('gs-prompt').focus({preventScroll:true});
 }
 function reply(answer){
   record.answers=[...gCompact(trace.choices),{id:trace.next.id,answer,manual:true}];drawGame();
 }
 function savedRecord(){
   return {...record,answers:gCompact(trace.choices),mode,muted};
 }
 function storeLibrary(next){
   try{localStorage.setItem(replayKey,JSON.stringify(next));library=next;return true}
   catch{announce('Could not save. Free browser storage or remove an old replay.');return false}
 }
 function save(){
   const s=record.setup,title=(mode==='player'?'My seat':mode==='director'?'Director':'Game')+' · '+s.cfg.seats.length+' players · '+s.seed+' · '+(trace.game?win(trace.game.winner)+' wins':trace.next.phase);
   if(storeLibrary([{...savedRecord(),title},...library]))announce('Saved in this browser. Open Saved replays to return to this game.');
 }
 function example(i,r){
   if(!Number.isInteger(i)||i<0||i>=report.result.count)return announce('Choose a game from this batch.');
   const setup={...report.setup,seed:practiceSeed(report.setup.seed,i)};
   start({setup,answers:[],mode:'review',seat:0,compare:r>=0?r:null,muted:-1});
 }
 const checked=()=>Array.from($('gs-answer').querySelectorAll('[name=pick]:checked'),v=>String(trace.next.options[+v.value].id));
 dialog.addEventListener('submit',e=>{
   e.preventDefault();if(e.target.id==='gs-answer'&&!e.target.querySelector('button[type=submit]').disabled)reply(checked());
 });
 dialog.addEventListener('input',e=>{
    if(['gs-search','gs-filter'].includes(e.target.id)){
       const needle=$('gs-search').value.trim().toLowerCase(),kind=$('gs-filter').value;
       for(const item of out.querySelectorAll('.gs-turn'))item.hidden=!!(kind&&kind!==item.dataset.kind)||!item.textContent.toLowerCase().includes(needle);
       out.querySelector('.gs-history').scrollTop=0;
    }
    if(e.target.dataset.rule&&e.target.type==='text')rulesChanged(e.target);
 });
 dialog.addEventListener('change',e=>{
   const t=e.target;
   if(t.name==='pick'){const len=checked().length;$('gs-answer').querySelector('button[type=submit]').disabled=len<trace.next.min||len>trace.next.max;return}
   if(t.dataset.behavior){
     const k=t.dataset.behavior;
     prefs.behavior={...habits(),[k]:typeof gBehaviorDefaults[k]==='number'?+t.value:t.value};
     storePrefs();
     $('gs-habits').closest('details').querySelector('summary').textContent='Intelligence & coordination · '+habits().coordination+'%';
     return;
   }
   if(t.dataset.rule){if(t.type!=='text')rulesChanged(t);return}
   switch(t.id){
    case 'gs-edit':editing=t.value;return redrawStrategy();
    case 'gs-preset':editProfile().preset=t.value;storePrefs();t.closest('details').querySelector('summary').textContent=strategyTitle();break;
    case 'gs-seat':playing=+t.value;break;
    case 'gs-evil':policy=t.value;break;
    case 'gs-social':model=t.value;$('gs-habit-wrap').hidden=model!=='adaptive';$('gs-reasoning').textContent=reasoningHelp[model];break;
    case 'gs-compare':compare=t.checked;break;
    case 'sim-count':num=+t.value;break;
    case 'sim-seed':seed=+t.value;break;
   }
 });
 dialog.addEventListener('click',e=>{
   const button=e.target.closest('[data-gs]');if(!button)return;
   const a=button.dataset.gs,[cmd,id,extra]=a.split('-'),i=Number(id);
   announce('');
   try{
    if(cmd==='tab'){tab=id;return home()}
    if(cmd==='behavior')return setHabits(id==='independent'?{coordination:0}:{});
    if(cmd==='profile')return setHabits(Object.values(studyProfiles)[i]);
    if(a==='go'){
      if(!$('sim-seed').value||!$('sim-seed').reportValidity())return announce('Choose a whole seed from 0 to 4294967295.');
      seed=+$('sim-seed').value;
      if(tab==='batch'){num=+$('sim-count').value;if(!num||!$('sim-count').reportValidity())return announce('Choose 1 to 10,000 games.');return batch()}
      return start(capture());
    }
    if(a==='seed'){seed=crypto.getRandomValues(new Uint32Array(1))[0];$('sim-seed').value=seed;return}
    if(a==='add-rule'){editProfile().rules.push({kind:'activate',power:'',start:1,end:5,threshold:null,chance:100,action:'first',label:''});redrawStrategy();$('gs-strategy').querySelector('.gs-rule:last-of-type select')?.focus();return}
    if(a==='reset-style'){if(editing==='all')prefs={...profile(),behavior:habits()};else delete prefs.players[editing];return redrawStrategy()}
    if(cmd==='delete'||cmd==='earlier'){
      const arr=editProfile().rules;const [item]=arr.splice(i,1);if(cmd==='earlier')arr.splice(i-1,0,item);return redrawStrategy();
    }
    if(a==='stop'){job?.abort();return}
    if(a==='repeat'){seed=report.setup.seed;num=report.result.count;return home()}
    if(a==='swap'){[report,previous]=[previous,report];return home()}
    if(cmd==='example')return example(id==null?+$('gs-index').value-1:i,(Number(extra)||0)-1);
    if(a==='home')return home();
    if(a==='suggested')return reply(trace.next.defaults.slice());
    if(a==='miss')return reply([]);
    if(a==='save')return save();
    if(cmd==='load')return start(structuredClone(library[i]));
    if(cmd==='drop'){
      if(button.textContent==='Remove'){button.textContent='Confirm removal';return}
      if(storeLibrary(library.filter((_,k)=>k!==i)))home();return;
    }
    if(a==='finish'){
      record.answers=gCompact(trace.choices);
      if(mode==='player'){
        const played=gTrace(record.setup,record.answers,'review',record.seat,muted);
        record.answers=gCompact(played.choices);
      }else mode='review';
      return drawGame();
    }
    if(a==='toggle'){
      muted=muted===-1?record.compare:-1;record.answers=[];return drawGame();
    }
    if(cmd==='rewind'){
      if(!backup){backup=savedRecord();original=trace.game?win(trace.game.winner)+' won':null}
      record={...record,answers:gCompact(trace.choices.slice(0,i)),compare:null};
      mode='director';return drawGame();
    }
    if(a==='restore')return start(backup);
   }catch(err){announce(err.message);console.error(err)}
 });
 $('sim-close').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{
   job?.abort();job=null;
   if(beforeStudy){
     ({prefs,editing,tab,num,seed,compare,policy,model,report,previous}=beforeStudy);
     beforeStudy=null;
   }
   document.body.classList.toggle('no-scroll',!!document.querySelector('dialog[open]')||rail.classList.contains('open'));});
 b('simulate').addEventListener('click',()=>openSimulator());
 return function open(study){
   if(blocked)return;
   const nextKey=JSON.stringify(mapLineup({...cfg,seed:0},i=>roles[i].id));
   const rosterVersion=JSON.stringify([cfg,[...cardSet(),...cfg.seats.map(s=>s.objective).filter(valid)].map(i=>roles[i].definition)]);
   if(dialog.rosterVersion!==rosterVersion){report=previous=null;seed=cfg.seed>>>0;dialog.rosterVersion=rosterVersion}
   if(key!==nextKey){report=previous=null;seed=cfg.seed>>>0;key=nextKey;editing='all';prefs=getStore(profileKey,{})[key]||profile();tab='batch'}
   library=getStore(replayKey,[]);playing=Math.max(0,Math.min(seat,cfg.seats.length-1));
   if(study){
     beforeStudy={prefs,editing,tab,num,seed,compare,policy,model,report,previous};
     prefs={...profile(),preset:study.style,behavior:study.behavior};editing='all';tab='batch';num=study.count;seed=study.seed;
     policy=study.policy;model='adaptive';compare=false;report=previous=null;
   }
   announce(study?'Ready to verify the match. Select Run games to repeat the study.':'');
   home();dialog.showModal();document.body.classList.add('no-scroll');
 }
})();
