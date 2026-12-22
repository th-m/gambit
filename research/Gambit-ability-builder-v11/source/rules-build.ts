// Named insertion points for the self-contained guide. No fetch or service worker.
export function addTableRules(rep:(a:string,b:string)=>void, read:(path:string)=>string){
  // Embed the same seeded seat assignment used by the study. Manual seat
  // overrides retain precedence. Compute once per deal, including during replay.
  const lab=read('v7-variants.cjs');
  const profiles=lab.match(/const profileNames=\[[^;]+;/)?.[0];
  if(!profiles||!lab.includes('function policy('))throw Error('Missing strategy generator');
  const choose=lab.slice(lab.indexOf('function policy('),lab.indexOf('function asIds('));
  rep("random:'Random'};", "random:'Random',mixed:'Mixed seats'};");
  rep('function gRun(cfg, seed, opt={}) {',`function gMixedTable(style,seed,n){
    ${profiles}
    ${choose}
    const table=policy('mixed',seed,n);
    table.rules=style.rules||[];
    for(const [i,over] of Object.entries(style.players||{})){
      if(table.players[i])table.players[i]={preset:over.preset||table.players[i].preset,rules:over.rules||[]};
    }
    return table;
  }
  function gRun(cfg, seed, opt={}) {
    if(opt.strategy?.preset==='mixed')opt={...opt,strategy:gMixedTable(opt.strategy,seed,cfg.seats.length)};`);
  rep('<div id="b-teams">','<button id="b-gr-edit" type="button" aria-haspopup="dialog"><i data-icon="tune"></i><strong>Game rules</strong><span id="b-gr-copy"></span><i data-icon="next"></i></button>\n<div id="b-teams">');
  rep('</head>','<style>'+read('rules-ui.css')+'</style>\n</head>');
  rep('const n = seats.length, wanted = (','const n = seats.length, wanted = cfg.rules && gUnusualSplit(cfg) ? seats.filter(x=>x.side==="good").length : (');
  rep("i<rosters[size][0].length?'good':'evil'","i<(v.rules && gUnusualSplit(v)?v.seats.filter(s=>s.side==='good').length:rosters[size][0].length)?'good':'evil'");
  rep('  if (issues.length) return issues;', '  if (issues.length) return issues;\n  gOptionsCheck(cfg,counts,block,add);');
  rep('gMap.reset();drawTeams();drawReport();','gTableRules.render();gMap.reset();drawTeams();drawReport();');
  rep('const sizes=([[2,3,2,3,3],[2,3,4,3,4],[2,3,3,4,4]])[n-5]||[3,4,4,5,5];','const sizes=Array.from({length:cfg.rules?.rounds||5},(_,i)=>gCrewSize(n,i+1));');
  rep('Recalculate for survivors before the next mission.', 'Recalculate for healthy players before the next mission. A captain must be healthy. Wounded players still vote.');
  rep("b('settings').innerHTML=(hasKit(28)?", "b('settings').innerHTML=(cfg.rules?.assassinCurve?'<span>Assassin · Mission shot only</span>':hasKit(28)?");
  rep('const openSimulator=(()=>{',read('rules-ui.js')+'\nconst openSimulator=(()=>{');
  rep('<h3>Character groups</h3>',read('guide-v7.html')+'<h3>Character groups</h3>');
  rep('Use the current round and living player count. Lock the size and Fail threshold before team selection. An elimination affects later missions.', 'Use the healthy player count for crew size. Keep the living count for the Fail threshold. Lock both before team selection. For missions six through ten, use the fifth column.');
  rep('<th>Living</th><th>M1</th>', '<th>Healthy</th><th>M1</th>');
  rep('<td>3–4*</td>', '<td>2–4*</td>');
  rep('* Proposed for small groups of survivors.', '* Start the finale if fewer than three people are alive or fewer than two are healthy.');
  rep('Personal success never changes the team winner,', 'Under shared victory the team result stands,');
  rep('At three points, finish applicable votes before the final round.', 'In the default five-mission game, finish applicable votes at three points before the final round. In a longer game, play to a majority of available points or the mission limit.');
  rep('Even an incorrect final guess kills an unprotected target and triggers their death effects.', 'In Classic, even an incorrect final guess kills an unprotected target and triggers their death effects.');
  rep("html+=opt(i,'assign',i,labelFor(i),roles[i].brief,current?", "if(gNeedsWounds(i,cfg)){html+=opt(i,'assign',i,labelFor(i),'Choose Wounds in Game rules to use this healer.','Needs Wounds',true);continue}\n    html+=opt(i,'assign',i,labelFor(i),roles[i].brief,current?");
  rep("html+=opt(r,dest?'place':'to-office'", "if(dest&&gNeedsWounds(candidate,cfg)){html+=opt(r,'place',i,deal[i].name,'Choose Wounds in Game rules first.','Needs Wounds',true);return}\n   html+=opt(r,dest?'place':'to-office'");
}
