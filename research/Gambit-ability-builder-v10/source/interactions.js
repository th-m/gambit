// Follow actual steps, including nested and delayed paths, when assessing a lineup.
function rosterKit(i){
 const r=roles[i],base=r?.custom?.base;
 if(!r?.custom||base==null||base<0||base===20||base===31)return i;
 const orig=roles[base];
 return orig&&orig.side===r.side&&JSON.stringify(orig.definition.powers)===JSON.stringify(r.definition.powers)?base:i;
}
const allSteps=gPowerSteps;
function addedEffects(i){
 const r=roles[i];
 if(!r||!r.custom&&i<61||rosterKit(i)!==i)return [];
 const clues={leader_name:'own_leader_name',visible_evil:'evil_names_visible_to_seer',side:'apparent_side',same:'same_apparent_side'};
 return r.definition.powers.flatMap(p=>allSteps(p.steps).map(s=>{
   let {op,value}=s;
   if(op==='observe'){
     op='report';
     value=clues[s.what]||(s.what==='action'?(s.scope==='opposing'?'any_opposing_power_at_table':s.scope==='team'?'any_team_power':'voluntary_user_count'):s.what);
   }
   if(op==='prevent'&&['direct','all'].includes(value))value='direct_strikes_this_mission';
   return {...s,op,value,event:p.event,illegal:p.illegal};
 }));
}
