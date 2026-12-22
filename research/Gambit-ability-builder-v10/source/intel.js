function buildIntel(cfg){
 if(!cfg.seats.every(s=>s&&roles[s.r]&&[s.office,s.extra,s.objective].every(r=>r==null||roles[r])))return cfg.seats.map((_,i)=>({name:'Player '+(i+1),leader:false,clues:[]}));
 // Keep structured subjects and recipients from this exact draw. A rendered
 // message cannot reliably distinguish hidden roles, decoys or anonymous senders.
 const links=cfg.seats.map(()=>[]);
 const result=gRun(cfg,cfg.seed,{dealOnly:true,onDeal:info=>{
   for(const i of info.recipients)links[i].push(info);
 }});
 return result.players.map((p,i)=>({name:p.name||'Player '+(i+1),leader:!!p.leader,clues:p.knowledge||[],links:links[i]}));
}
