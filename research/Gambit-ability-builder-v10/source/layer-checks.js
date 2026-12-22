  // Check the actual combined seat. A second character can supply a reserve,
  // but borrowing its goal does not add any powers to the inventory.
  const kits=seats.map(s=>[s.r,s.office,s.extra].filter(valid));
  const inventory=kits.map(indices=>indices.flatMap(r=>roles[r].definition.powers.map(p=>({p,r,steps:allSteps(p.steps)}))));
  const finite=({p})=>Number.isFinite(p.limit.uses)&&(!p.limit.sharedPool||p.limit.sharedPool==='assassin_host_setting'&&cfg.assassin==='split');
  const limits=inventory.map(list=>list.filter(finite));
  const lethal=inventory.some(list=>list.some(item=>item.steps.some(s=>s.op==='trial'||s.op==='strike')));
  for(const [i,slot] of seats.entries()){
    const local=inventory[i], cards=kits[i];
    const flag=(title,why)=>add('warn','Seat '+(i+1)+' · '+title,why,cards);
    for(const role of new Set([...cards,slot.objective].filter(valid))){
      const goal=roles[role].definition.goal?.allOf||[];
      if(goal.includes('all_other_survivors_charmed')&&!local.some(a=>a.steps.some(s=>s.op==='mark'&&s.value==='charm')))
        flag('Missing a charm power','This goal counts only the holder’s own charms. Add a power that can mark other players or choose another objective.');
      if(goal.includes('sole_survivor')&&goal.includes('other_survivor_exists'))
        flag('Conflicting survival goals','The same objective requires you to survive both alone and with someone else.');
      if(!lethal&&goal.some(g=>['sole_survivor','enemy_leader_dead','leader_died'].includes(g)))
        flag('No route to elimination','A personal goal needs someone to fall. Add a strike or a trial to the lineup.');
    }
    for(const item of local){
      for(const step of item.steps.filter(s=>s.op==='resource')){
        const others=limits.flatMap((list,j)=>i===j?[]:list);
        if(step.value==='copy'){
          if(!others.some(a=>a.p.kind==='action'&&a.steps.length&&!a.steps.some(s=>s.op==='resource'&&s.value==='copy')))
            flag('No action to copy','Another player needs a finite, unshared action without a copy step.');
          continue;
        }
        if(['steal','inherit'].includes(step.value)){
          if(!others.some(a=>a.p.kind==='action'))flag('No action to acquire','Other players need at least one limited action outside a shared pool.');
          if(step.value==='inherit'&&!lethal)flag('No inheritance trigger','This lineup has no strike or trial that can cause an elimination.');
          continue;
        }
        if(!limits[i].some(a=>a.p!==item.p))
          flag('No independent reserve','Add another limited power or a second character to supply or receive charges. Shared shots and unlimited powers are excluded.');
        if(['take','give'].includes(step.value)&&!others.length)
          flag('No transfer partner','Another seat needs a limited, unshared power to exchange charges.');
      }
    }
  }
