 function customRoster(powers){
   const steps=powers.flatMap(p=>gPowerSteps(p.steps)),synergies=[],requires=[];
   const add=(id,relation,why)=>{
     if(roles.slice(0,builtin).some(r=>r.id===id)&&!synergies.some(s=>s.character===id))synergies.push({character:id,relation,why});
   };
   for(const s of steps){
     if(s.audience==='role')add(s.role,'Pairing','A step addresses this specific character. Without them, check the fallback for that audience.');
     if(s.op==='resource'){
       if(s.value==='copy')add('tracker','Pairing','Copy one unused action for its next eligible trigger. The original holder keeps all their charges.');
       if(s.value==='steal'||s.value==='inherit')add('tracker','Pairing','A limited unused action can change hands. Its new holder must still meet the original timing and seat requirements.');
       if(['give','take'].includes(s.value))add('quartermaster','Timing','Charges can move between separate, limited powers. Shared shots cannot be transferred.');
     }
     if(s.op==='ratify')add('usurper','Timing','Rejecting a team does not cancel a captain’s election claim.');
     if(s.op==='recast')add('chancellor','Timing','A rejected proposal never reaches the ballot window.');
     if(s.op==='victory'&&s.value!=='personal')add('usurper','Counter','Opposing team claims cancel. A decisive leader result has priority.');
     if(s.op==='ward')add('sniper','Protection','The ward restricts direct targeting during missions.');
     if(s.op==='strike'){
       add('guardian','Protection',s.shields===2?'Two shields must cover the same target. A single Guardian is insufficient.':'A shield can stop a direct mission strike.');
       add('soldier','Counter','Check whether a first hit is absorbed before elimination.');
     }
     if(s.op==='observe'&&s.what==='action'){
       add('crosswind','Timing','Compare the activation window, watched players and the mission each report describes.');
       add('sleuth','Alternative','The Sleuth counts players who acted. An any-activity report can hide the exact count.');
     }
     if(s.op==='observe'&&s.what==='seer_options')add('seer','Pairing','A real Seer supplies a candidate for this clue.');
     if(s.op==='observe'&&s.what==='visible_evil')add('saboteur','Deception','The Saboteur can stay hidden from this opening clue.');
     if(s.op==='trial')add('bookmaker','Evidence','A verified observation can support a private tip to a trial holder.');
     if(['notify','report'].includes(s.op)&&s.evidence!=='none')add('judge','Evidence','Check whether this signal or verified observation gives the Judge a reason to open a case.');
     if(s.op==='prevent'&&['all','direct'].includes(s.value))add('assassin','Protection','Compare the protection window against the Assassin’s mission and final opportunities.');
   }
   return {requires,synergies};
 }

