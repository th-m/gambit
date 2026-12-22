    const checks=powers.flatMap(p=>allSteps(p.steps));
    if(checks.some(s=>s.op==='choose'&&['other_living','other_including_dead','any_living'].includes(s.pool)&&(s.min||s.count)>n-Number(s.pool!=='any_living'))){
      warn(role.name+' needs a larger table','The required group is larger than the available seats. Lower the minimum, configure a fallback or increase the table size.',role.id);
    }
    for(const target of new Set(checks.filter(s=>s.audience==='role').map(s=>s.role))){
      if(!has(target))warn(role.name+' has an absent recipient','There is no '+(roles[ids[target]]?.name||target)+' in this lineup. The step will use its unavailable-player rule.',role.id);
    }
    if(checks.some(s=>s.op==='observe'&&s.what==='seer_options')&&!has('seer')&&!extras.some(x=>x.value==='evil_names_visible_to_seer'))warn(role.name+' has no real candidate','Include a character who can see the Evil team to supply a Seer candidate.',role.id);
    if(checks.some(s=>s.when==='round'&&s.round>=4))warn(role.name+' may miss a late trigger','The game can finish before round four. Check the end-of-game setting on delayed steps.',role.id);
