// Extend the audited handbook at its named integration points without modifying
// the original fixture. All references use stable IDs at the storage boundary.
export function layers(rep:(a:string,b:string)=>void, presets:any[], roles:any[], panel:string, lineups:any[]){
 const ids=new Map(roles.map((r,i)=>[r.id,i]));
 const pos=(id:string)=>{if(!ids.has(id))throw Error('Unknown preset role '+id);return ids.get(id)!};
 const expanded=Object.fromEntries(lineups.map(({preset,seats,leaders,assassin,trialMode})=>{
   const label=presets.find(t=>t.id===preset)?.label;
   const good=({5:3,6:4,7:4,8:5,9:6,10:6} as Record<number,number>)[seats.length];
   if(!label||!good)throw Error('Invalid expansion table '+preset);
   const salem=preset.startsWith('salem-');
   if(salem&&preset!=='salem-'+seats.length)throw Error('Wrong table size for '+preset);
   const indexed=seats.map((item:any,i:number)=>{
     const side=i<good?'good':'evil',r=pos(item.r),office=item.office?pos(item.office):null;
     const extra=item.extra?pos(item.extra):undefined,objective=item.objective?pos(item.objective):undefined;
     if(side!==item.side||![side,'neutral','office'].includes(roles[r].side)||office!=null&&roles[office].side!=='office'||
        extra!=null&&![side,'neutral'].includes(roles[extra].side)||objective!=null&&!roles[objective].definition.goal)
       throw Error('Invalid seat in '+preset+' · '+i);
     return {r,side,office,extra,objective};
   });
   const leader=(id:string)=>id==='random'?id:pos(id);
   return [preset,{label,seats:indexed,leaders:{good:leader(leaders.good),evil:leader(leaders.evil)},
     assassin,trialMode,...(salem?{characterSet:'Salem'}:{})}];
 }));
 rep('const obj=schema?characterSchema:{version:2,characters:all?defs:[defs[+type]]};',
  'const obj=schema?characterSchema:{version:2,characters:all?defs:[defs[+type]],...(all?{lineups:sampleLineups}:{})};');
 rep('art,schema:characterSchema}', 'art,schema:characterSchema,lineups:sampleLineups}');
 rep("feature('Alignment & identity'", [
  "feature('Asymmetric visibility','knowledge · evilAllies · hiddenFromAllies','A player can receive names, appear on other lists, both or neither. This is independent of the Seer.',byId('sleeper'),byId('insider'))",
  "feature('Changing hands','resource · steal · inherit','Move one unused limited action to a new player. They keep its original conditions and must wait for its next trigger.',byId('thief'),byId('inheritor'))",
  "feature('Charges','resource · amount · missing','Give or take charges, recover spent uses or pay a cost before the next step. Unlimited and shared powers cannot fund a payment.',byId('quartermaster'),byId('survivor'))",
  "feature('Elections and claims','captain_elected · team_proposed · ballots_locked','An election can seal a win. A later rejection of the team or a replacement ballot cannot undo an election.',byId('usurper'),byId('chancellor'))",
  "feature('One seat, several roles','lineup · seat · extra · office · objective','Stack powers on one side with one vote. Assign a separate personal goal without giving that player its source character’s powers.',byId('last-witness'),byId('renegade'))",
  "feature('Alignment & identity'"
 ].join('+\n'));
 rep("p.event==='before_captain_vote'?'Next vote':'Next mission'", "p.event==='before_captain_vote'?'Next vote':p.event==='captain_elected'?'When elected':p.event==='team_proposed'?'Next proposal':p.event==='ballots_locked'?'Ballot lock':'Next mission'");
 rep('61 presets +',roles.length+' presets +');
 rep('const goals={', "const goals={sole_survivor:'Be the only survivor',elected_captain:'Be elected captain',enemy_leader_dead:'See the opposing leader fall',own_leader_alive:'Keep your leader alive',");
 rep("bio:'',allies:d?.knowledge", "bio:'',hiddenFromAllies:!!d?.knowledge.hiddenFromAllies,allies:d?.knowledge");
 rep("'Sees teammates when dealt as an Evil character.'))", "'Sees visible teammates as an Evil primary.')+(known.hiddenFromAllies?' Hidden from Evil ally lists.':''))");
 rep("const presets={starter:",'const expansionTables='+JSON.stringify(expanded)+';\n'+
  'const tableFits=(id,count)=>!Object.hasOwn(expansionTables,id)||expansionTables[id].seats.length===count;\nconst presets={starter:');
 rep("surveillance:'Under surveillance'};", "surveillance:'Under surveillance',...Object.fromEntries(Object.entries(expansionTables).map(([k,v])=>[k,v.label]))};");
 rep(" let [g,e]=rosters[count]", ` if(Object.hasOwn(expansionTables,preset)){
   if(!tableFits(preset,count))throw RangeError('Wrong player count for '+preset);
   const {label,...table}=structuredClone(expansionTables[preset]);
   return {...table,seed:deal,preset};
 }
 let [g,e]=rosters[count]`);
 rep("options(Object.entries(presets),cfg.preset)", "options(Object.entries(presets).filter(([k])=>tableFits(k,n)),cfg.preset)");
 rep("Object.hasOwn(presets,v.preset)", "Object.hasOwn(presets,v.preset)&&tableFits(v.preset,size)");
 rep("s.office===null||valid(s.office)&&roles[s.office].side==='office'))", "s.office===null||valid(s.office)&&roles[s.office].side==='office')&&(s.extra==null||valid(s.extra)&&[s.side,'neutral'].includes(roles[s.extra].side))&&(s.objective==null||valid(s.objective)&&roles[s.objective].definition.goal))");
 rep('const { r, side, office } = seats[i]', 'const { r, side, office, extra:second, objective } = seats[i]');
 rep('for (const index of [r, office])', "if(second!=null&&(!valid(second)||![side,'neutral'].includes(roles[second].side)))block(seat+' needs a compatible second character','Choose a secret character on this side.');\n    if(objective!=null&&!roles[objective]?.definition.goal)block(seat+' needs an objective','Choose a character with a personal goal.');\n    for (const index of [r, office, second])");
 rep('s?.r===i||s?.office===i','s?.r===i||s?.office===i||s?.extra===i');
 rep('s => [s.r, s.office]','s => [s.r, s.office, s.extra]');
 rep("const cardSet=()=>cfg.seats.flatMap(s=>[s.r,s.office])","const cardSet=()=>cfg.seats.flatMap(s=>[s.r,s.office,s.extra])");
 rep('[player.r,player.office]','[player.r,player.office,player.extra]');
 rep('s=>s.r===r||s.office===r','s=>s.r===r||s.office===r||s.extra===r');
 rep('ids.includes(cfg.seats[i].office)', 'ids.includes(cfg.seats[i].office)||ids.includes(cfg.seats[i].extra)||ids.includes(cfg.seats[i].objective)');
 rep('({r,office},i)=>{\n  const hits=which.filter(id=>id===r||id===office)', '({r,office,extra},i)=>{\n  const hits=which.filter(id=>id===r||id===office||id===extra)');
 rep("s=>roles[rosterKit(s.r)]?.id==='tracker'", "s=>[s.r,s.extra].some(j=>roles[rosterKit(j)]?.id==='tracker')");
 rep("if('size'in d){", "if('clearExtra'in d){seat=+d.clearExtra;change(next=>delete next.seats[seat].extra);return}\n if('size'in d){");
 rep('${blockers&&screenSmall.matches?', '${blockers?clearSecondButtons():""}${blockers&&screenSmall.matches?');
 rep('function intelPanel(){',panel+'\nfunction intelPanel(){');
 rep(' <div class="b-edit-links"><button data-swap=', ' ${layerPanel(seat)}\n <div class="b-edit-links"><button data-swap=');
 rep("</small>`:''}</span></button>", "</small>`:''}${layerNote(cfg.seats[i])}</span></button>");
 rep("if(t===b('preset')){", "if(t.id==='b-extra'||t.id==='b-objective'){recordLayer(t);return}\n if(t===b('preset')){");
 rep("if(asOffice)next.seats[i].office=", "if(r===s.objective)delete next.seats[i].objective;\n  if(asOffice)next.seats[i].office=");
 rep("+(valid(s.office)?' + '+labelFor(s.office):'')+(!blocked", "+(valid(s.office)?' + '+labelFor(s.office):'')+(valid(s.extra)?' + '+labelFor(s.extra):'')+(valid(s.objective)?' · Goal from '+labelFor(s.objective):'')+(!blocked");
 rep("...(valid(s.office)?['',labelFor(s.office)+' · '+powers(s.office)]:[])", "...[s.office,s.extra].filter(valid).flatMap(j=>['',labelFor(j)+' · '+powers(j),...(roles[j].goal?['Personal mission · '+roles[j].goal]:[])]),...(valid(s.objective)?['Independent objective · '+roles[s.objective].goal]:[])");
 rep("if(roles[i].custom){\n    const role=roles[i], powers=", "if(roles[i].custom||i>=61){\n    const role=roles[i], powers=");
 rep("The Neutral filter includes seven public roles and four secret characters. Only the Charmer and Renegade have personal goals.", "Neutral includes public offices and secret characters. Some characters also score personal goals.");
 rep("<h3>Finish the game</h3>", "<p><b>Last Witness</b> · Be the only player left alive. You can assign this goal separately from a character in the Intel panel.</p><h3>Finish the game</h3>");
 rep("Use the overall score if they die in different events, in separate waves of the same reveal, or both in the final.", "Leader deaths in separate waves or during the final cancel each other out.");
 rep("With both alive, use the score too.", "Without a deciding leader result, a single side’s sealed victory claim overrides the score. Opposing claims cancel. If no claim stands, use the score.");
 rep("<h3>Reveal the mission</h3>", "<h3>Expanded tables</h3><p>Choose eight seats to try the four additional lineups. In Intel, a second character adds powers and goals alongside a primary character and a public office. Only the primary determines ally visibility. A separate objective adds a goal without its powers. Each player still has one side, one vote and one leadership status.</p><p>After a successful election, the captain’s powers can register a secret victory claim. A Chancellor can reject the proposed team before commitments. A Censor can require a replacement ballot after cards lock. Only the final cards count.</p><p>Steal or inherit one unused, finite action, including its remaining uses. Its new holder waits for its next trigger. Give or take transfers charges between finite powers. Recovery restores spent uses and spending can fund another effect. Linked pools are excluded. Personal victories are scored independently.</p><h3>Reveal the mission</h3>");
}
