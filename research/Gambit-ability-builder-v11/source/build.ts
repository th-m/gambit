import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {addTableRules} from './rules-build.ts';
// Rebuild with Bun. Uses the existing Ajv installation for offline validation.
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {expand,presets} from './expansion.ts';
import {layers} from './layers.ts';
import assert from 'node:assert/strict';
import {dirname,join} from 'node:path';
import {Script} from 'node:vm';
process.chdir(import.meta.dir);
const ajvRoot=process.env.AJV_ROOT||dirname(require.resolve('ajv/package.json'));
const Ajv=require(ajvRoot).default;
const standalone=require(join(ajvRoot,'dist/standalone')).default;
const read=(path:string)=>readFileSync(path,'utf8');
const write=(path:string,s:string)=>writeFileSync(path,s);
const readjson=(s:string)=>JSON.parse(read(s));
const base='original/gambit-characters';
const out='dist/gambit-characters';
mkdirSync('dist',{recursive:true});
let html=read(base+'.html');
const get=(a:string,b:string)=>{let i=html.indexOf(a),j=html.indexOf(b,i+a.length);assert(i>=0&&j>i,a+' / '+b);return html.slice(i,j)};
const rep=(s:string,r:string)=>{assert(html.indexOf(s)>=0,s.slice(0,100));html=html.replace(s,()=>r)};
const span=(a:string,b:string,r:string)=>rep(get(a,b),r+'\n');
const str=(x:any)=>JSON.stringify(x).replaceAll('<','\\u003c');
const catTag='<script id="catalog" type="application/json">';
const catalog=JSON.parse(get(catTag,'</script>').slice(catTag.length));
let kit=read('catalog.js');
const C=new Function(kit+'\nreturn V2Catalog;')();
const legacy=readjson(base+'.json').characters;
assert.deepEqual(catalog.roles.map(r=>r.definition),legacy);
// Migrate the bundled V1 copy once, including both directions of a relationship,
// the short role file and the definition used by exports. The V1 files stay intact.
const revisions = [
  ['Everyone on that side has the same chance, including leaders, eliminated players and anyone off the mission.', 'The Tracker is excluded from the draw. All other opponents of the chosen player have the same chance, including leaders, eliminated players and anyone off the mission.'],
  ['A shield acts first. No second transfer.', 'Check the target’s shield first. If several living escorts qualify, draw one at random. Check that escort’s shield before taking the hit. No second transfer.'],
  ['The Guardian’s shield acts first. If it stops the strike, the Ferryman survives without needing to take anyone’s place.', 'The Guardian can shield the original target or the Ferryman. The target’s shield stops a strike before interception. The Ferryman’s shield stops it after the transfer.'],
  ['Ring the bell without a death and the table has public evidence of a mission action.', 'The bell can mislead the table. The Judge needs independent evidence to open a trial.'],
  ['A public bell without a death still proves a signal was staged. The Judge can open a case without knowing who sent it.', 'A forged bell alone cannot open a case. A published Fail, a mission death or a verified witness can still give the Judge grounds to act.'],
  ['If both leaders die at one mission reveal, that mission decides. If both fall in the final, the overall score decides.', 'If both leaders die in the same wave of mission strikes, that mission decides. For separate waves, including a later death effect, or two final kills, use the overall score.'],
  ['Resume with the same voting rule and all surviving suspects if play continues.', 'Resume with the same voting rule and surviving suspects at the next played mission. If no mission follows, the case expires.'],
  ['Each sentence takes more than half of all living players.', 'Each sentence takes more than half of all living players. Suspects may vote for themselves.']
] as const;
let revised = JSON.stringify(catalog);
for(const [before,after] of revisions){
 assert(revised.includes(before),before);
 revised=revised.replaceAll(before,after);
}
Object.assign(catalog,JSON.parse(revised));
rep('More Yes than No approves the captain. A tie rejects them.', 'More Yes than No approves the captain. Ignore abstentions and missing votes. A tie, including zero votes on both sides, rejects the captain.');
rep('The Tracker signal comes after Pass or Fail.', 'The Tracker signal comes after Pass or Fail. The random partner comes from the chosen player’s opposing side and cannot be the Tracker.');
rep('A shield covers the causes printed on its card.', 'A shield covers the causes printed on its card. A direct strike checks the target’s shield first. If it gets through, a seeded draw picks one living escort for that target in this wave. Check the escort’s shield next. A strike can transfer only once.');
rep('a mission death, a public bell, a verified observation', 'a mission death, a verified observation');
rep('A forged message still proves someone sent it.', 'A forged message can prove delivery. The death bell is an exception. It can sound without a death, so the Judge needs independent evidence.');
rep('The Advocate may delay the whole case one mission.', 'Accused players may vote for themselves. The Advocate may delay the whole case until the next played mission. If there is none, the case expires.');
rep('If both die at one mission reveal, that mission decides.', 'If both die in one wave of mission strikes, that mission decides.');
rep('If both die in different events or both in the final, use the overall score.', 'Use the overall score if they die in different events, in separate waves of the same reveal, or both in the final. A death-triggered strike starts a separate wave.');
rep('If both leaders fall at one mission reveal, that mission decides. In the final, use the score.', 'Only a shared wave of mission strikes gives that mission the deciding vote. For separate waves or the final, use the score.');
// The practice panel lists and samples the exact same pool of eligible seats.
rep('function trackerPanel(){',`function trackerSeat(){
 return cfg.seats.findIndex(s=>roles[rosterKit(s.r)]?.id==='tracker');
}
function trackerPool(target){
 const holder=trackerSeat();
 return cfg.seats.map((s,i)=>i!==holder&&s.side!==cfg.seats[target].side?i:null).filter(i=>i!==null);
}
function trackerPanel(){`);
rep('const idx=cfg.seats.findIndex(s=>rosterKit(s.r)===14);','const idx=trackerSeat();');
rep('const pool=cfg.seats.map((s,i)=>s.side!==cfg.seats[target].side?i:null).filter(i=>i!==null);','const pool=trackerPool(target);');
rep('const list=cfg.seats.map((s,i)=>s.side!==cfg.seats[track.target].side?i:null).filter(i=>i!==null);','const list=trackerPool(track.target);');
rep('the game draws one partner from the target’s opposing side.', 'the game draws one partner from the target’s opposing side, excluding the Tracker.');
catalog.schema=C.schema(readjson(base+'.schema.json'));
for(const r of catalog.roles){
 r.definition.powers=r.definition.powers.map(C.convert).map(({targets,effects,choices,...p}:any)=>p);
 const report=C.validate(r.definition.powers);
 if(report.errors.length)throw Error(r.name+' '+report.errors.join(', '));
}
expand(catalog,C);
C.prepareInjuries?.(catalog.roles);
assert.equal(new Set(catalog.roles.map(r=>r.id)).size,catalog.roles.length);
assert.equal(catalog.art.length,catalog.roles.length);
for(const r of catalog.roles.slice(legacy.length)){
 const {errors}=C.validate(r.definition.powers);
 assert(!errors.length,r.name+' '+errors.join(', '));
 if(r.definition.goal&&!r.goal)r.goal=r.definition.goal.allOf.map((g:string)=>g.replaceAll('_',' ')).join(' · ');
}
catalog.lineups=presets.map((t:any)=>({
  preset:t.id,leaders:{good:'random',evil:'random'},assassin:'shared',trialMode:'auto',
  seats:[...t.good,...t.evil].map((r,i)=>({r,side:i<t.good.length?'good':'evil',office:t.offices?.[i]??null,extra:t.extras?.[i],objective:t.objectives?.[i]}))
}));
const data={version:2,characters:catalog.roles.map(r=>r.definition),lineups:catalog.lineups};
const ajv=new Ajv({strict:false,code:{source:true}});
const check=ajv.compile(catalog.schema);
assert(check(data),JSON.stringify(check.errors)?.slice(0,800));
const source=standalone(ajv,check).replaceAll('require("ajv/','require("'+ajvRoot+'/');
write('.check.cjs',source);
write('.entry.js',"import validate from './.check.cjs'; globalThis.studioValidate=validate;");
const bundle=await Bun.build({entrypoints:['.entry.js'],format:'iife',target:'browser',minify:true});
if(!bundle.success)throw Error(String(bundle.logs));
const compiled=await bundle.outputs[0].text();
assert(!compiled.includes('</script>')&&!compiled.includes('/Users/'));
span(catTag,'</script>',catTag+str(catalog));
span('/* Ajv validator','// Reconstitute saved drafts','/* Ajv offline validator\n'+read(ajvRoot+'/LICENSE')+'*/\n'+compiled+';\n'+kit+'\n'+read('describe.js'));
rep(" key='gambit.character.library.v1'"," key='gambit.character.library.v3'");
rep('const studio=(()=>{', 'const gLegacyPowers='+str(legacy.map((r:any)=>r.powers))+';\n'+
 'const gCleanPower=({targets,effects,choices,...p})=>p;\nconst gPowerSteps=steps=>steps.flatMap(s=>[s,...gPowerSteps(s.yes||[]),...gPowerSteps(s.no||[])]);\nconst studio=(()=>{');
rep('const p=copy(roles[i].definition.powers[idx||0]);','const p=copy(gLegacyPowers[i][idx||0]);');
rep('const powers=copy(role?.powers||[])','const powers=copy(gLegacyPowers[i]||[])');
rep('p=roles[base].definition.powers[bank[kind][4]||0]','p=gLegacyPowers[base][bank[kind][4]||0]');
rep('p?.effects[0]?.distortion?.chance','p?.effects?.[0]?.distortion?.chance');
rep('counts[l.uses],l.skipRounds',"(counts[l.uses]||l.uses+' times'),l.skipRounds");
rep('extras:[]};','extras:[],rules:copy(d?.powers||[])};');
rep(' function build(d,id){',' function legacyBuild(d,id){');
span('  require(studioValidate({version:1',' return {builtin,initialOrder','  return {definition};\n }\n'+read('relations.js')+read('library.js'));
rep("'+r.when+' '+r.effect+'","'+text(r.when)+' '+text(r.effect)+'");
rep("'+r.limit+'</p></div>'+goalFor(r)","'+text(r.limit)+'</p></div>'+goalFor(r)");
rep("const storageKey='gambit.practice.v1'","const storageKey='gambit.practice.v3'");
span("try{\n const last=JSON.parse(localStorage.getItem(storageKey)",'let cfg=scratch',read("lineups.js"));
rep('try{localStorage.setItem(storageKey,JSON.stringify({n,games:scratch}));saved=true}',"try{if(lineupWarning||(localStorage.getItem(storageKey)||'')!==lastLineups)throw Error('Changed elsewhere');const out=writeLineups();localStorage.setItem(storageKey,out);lastLineups=out;saved=true}");
rep("showMode(location.hash==='#builder');","");
// Inline the reviewed Graphite figures at build time. Keep the guide portable
// and omit the companion document's navigation and relative file links.
const figures = [...read('../gambit-character-builder.html').matchAll(/<section id="([\w-]+)"[^>]*>([\s\S]*?)<p class="sources">/g)];
assert.deepEqual(figures.map(m=>m[1]), ['architecture','data-flow','model','crosswind','warrant','simulation']);
const figureTemplates = figures.map(([,key,body])=>{
 assert(body.includes('<svg ') && !/<script|\son\w+\s*=|\shref=/i.test(body),key);
 return '<template id="figure-'+key+'">'+body+'</template>';
}).join('\n');
rep('<dialog id="studio"',figureTemplates+'\n'+read('flows.html')+'\n<dialog id="studio"');
rep('const glyphs={',"const glyphs={\n flow:'M9 3h6v5H9zM12 8v4m-7 4v-4h14v4M2 16h6v5H2zM16 16h6v5h-6z',");
rep('<button class="navbtn" id="schema-open"', '<button class="navbtn" id="flow-open" aria-label="Diagrams" title="Diagrams"><i data-icon="flow"></i><span>Diagrams</span></button><button class="navbtn" id="schema-open"');
rep("'<div class=\"st-commands\">'+",`'<div class="st-commands"><button class="ghost gf-current" data-flow-current="'+i+'">'+ico('flow')+'Flowchart</button>'+`);
rep("'<button class=\"ghost\" data-from-role=\"'+i+'\">'",`'<button class="ghost gf-current" data-flow-current="'+i+'">'+ico('flow')+'Flowchart</button> <button class="ghost" data-from-role="'+i+'">'`);
const helpers=get('function trialVerdict(','const gatedCharacters')+get('function practiceSeed(','function practiceReplay(');
span('// All powers lock','// The offline character handbook',helpers+'\n'+['specific.js','experiments.js','engine.js','strategies.js','flow-words.js','flows.js','editor.js'].map(read).join('\n')+'\n');
span('// A seeded practice deal','function rosterKit(',read('intel.js'));
span('function rosterKit(i){','function kitNames(',read('interactions.js'));
rep("p.targets.some(t=>t.pool==='other_mission_member'&&t.min>largest-Number(p.seat==='on'))","allSteps(p.steps).some(t=>t.op==='choose'&&t.pool==='other_mission_member'&&(t.min||t.count)>largest-Number(p.seat==='on'))");
rep("if(powers.filter(p=>p.illegal).length>1){",read('roster-check.js')+"\n    if(powers.filter(p=>p.illegal).length>1){");
rep("const hasCourt=()=>hasKit(45)||hasKit(58);","const hasCourt=()=>cardSet().some(i=>roles[i].definition.powers.some(p=>allSteps(p.steps).some(s=>s.op==='trial')));");
rep("function save(){try{localStorage.setItem(key,JSON.stringify(notes));", "function save(){try{const before=JSON.parse(localStorage.getItem(key)||'{}');for(const r of roles)delete before[r.id];localStorage.setItem(key,JSON.stringify({...before,...notes}));");
rep('if(blocked)b(\'foot\').innerHTML=',"if(lineupWarning||studio.problem)b('foot').textContent=[studio.problem,lineupWarning].filter(Boolean).join(' ');else if(blocked)b('foot').innerHTML=");
span("/* Local playtest report","})();\n</script>",read('sim.js')+"\nshowMode(location.hash==='#builder');\nif(location.hash==='#make-crosswind')document.dispatchEvent(new CustomEvent('studio-clone',{detail:byId('crosswind')}));\n");
rep("const obj=schema?characterSchema:all?{version:1,characters:defs}:defs[+type];","const obj=schema?characterSchema:{version:2,characters:all?defs:[defs[+type]]};");
rep("'gambit-'+obj.id+'.json'","'gambit-'+defs[+type].id+'.json'");
rep('Version 1 · All','Version 2 · All');
rep("'targets · choices · limit'","'steps · choose · decision · limit'");
rep("'kind · effects · timing'","'kind · steps · when'");
rep("'<div class=\"sc-grid\">'+\n   feature('Alignment","'<div class=\"sc-grid\">'+\n   feature('Composing abilities','powers[].steps · from · through','Select players, save a group, observe an event and report later. Change the number watched or the delivery round without changing the rest of the rule.',22,53)+\n   feature('Branching decisions','decision · condition · yes · no','Give one player or a group a choice. Use actual, public or received information and set a default for missing responses.',7,45)+\n   feature('Alignment");
rep("'<div class=\"sc-grid\">'+",str(read('recipes.html')+read('layers-help.html'))+"+'<div class=\"sc-grid\">'+");
span(' function effect(e){',' function showRole(i){',read('stepsheet.js'));
span('    const extra=draft?.extras','    cards.push(', "    const explanation=text(p.label||studio.kindTitle(p));");
rep('defs[byId(id)].name','defs[byId(id)]?.name||id');
rep('byId(defs[i].roster.synergies[0].character)','byId(defs[i].roster.synergies[0]?.character??roles[22].id)');
// Inline the deal explorer in the existing Interactions report. Keep it in
// the builder closure so it always reads the same lineup as the simulator.
rep('<button id="b-simulate"', '<button id="b-map" class="b-tool" title="Interaction map" aria-label="Interaction map"></button><button id="b-simulate"');
rep('<dialog id="flow-dialog"', '<dialog id="gm-dialog" aria-label="Interaction map"><div class="gm" id="gm-large"></div></dialog>\n<dialog id="flow-dialog"');
rep('function connectionsPanel(){',read('map-links.js')+'\n'+read('map.js')+'\nfunction connectionsPanel(){');
rep('drawTeams();drawReport();','gMap.reset();drawTeams();drawReport();');
rep("window.addEventListener('hashchange',()=>showMode(location.hash==='#builder'));",`function showGuideLocation(){
 const map=location.hash==='#interactions';
 if(!map&&el('gm-dialog').open)el('gm-dialog').close();
 showMode(map||location.hash==='#builder');
 if(map&&!blocked&&!document.querySelector('dialog[open]'))gMap.open();
}
window.addEventListener('hashchange',showGuideLocation);`);
rep("showMode(location.hash==='#builder');","showGuideLocation();");
rep('<h2 tabindex="-1">Interactions</h2>', '<h2 tabindex="-1" class="b-sr">Interactions</h2>${gMap.inline()}<h3>Table examples</h3>');
rep("seat=0;tab='intel';setConfig(makeGame(", "seat=0;if(tab!=='links')tab='intel';setConfig(makeGame(");
rep("seat=0;track=null;tab='intel';saveGame();render();","seat=0;track=null;if(tab!=='links')tab='intel';saveGame();render();");
rep('</head>','<style>\n'+['layers.css','editor.css','sim.css','flows.css','map.css','win-target.css'].map(read).join('\n')+'\n</style></head>');
rep('  const missionAssassin = has(',read('layer-checks.js')+'\n  const missionAssassin = has(');
layers(rep,presets,catalog.roles,read('seat-layers.js'),catalog.lineups);
 rep('const referenceTypes={Role:',"const referenceTypes={'Town Hall':'Town Hall ability','Secret role':'Secret role',Role:");
 rep("+'</p>'+source+'</section>';", `+'</p>'+source+(ref.cardSource?' <a class="ref-source" href="'+text(ref.cardSource)+'" target="_blank" rel="noopener noreferrer">Town Hall cards (Hungarian ZIP)</a>':'')+'</section>';`);
 // The original guide has separate reference menus for the gallery and the seat picker.
 for(const menu of ['game-group','b-group']){
   const option='<select id="'+menu+'" aria-label="Filter by game inspiration"><option value="">All groups</option>';
   rep(option,option+'<option>Salem</option>');
 }
 rep("else if(originFilter.value)hints.push(",
    "else if(originFilter.value==='Salem')hints.push('Each played mission is one night. Neutral town powers can belong to either side. A town power alone does not reveal a player’s secret allegiance. Open a card to compare its rules with Salem 1692.');\n else if(originFilter.value)hints.push(");
 rep('Choose eight seats to try the four additional lineups.', 'Choose Salem · The night watch under Lineup for 5–10 players. Each played mission counts as one night. A skipped mission after three rejected teams gives Evil a point without a night. Neutral town powers can serve either side. Four other example lineups are available at eight players.');
addTableRules(rep,read);
// Refuse to label estimates from a different engine or set of characters as current.
// A study-only build can bootstrap a new simulation run without embedding old results.
if(!process.argv.includes('--prepare-study')){
 let study;
 if(!process.argv.includes('--refreshed-study')){
   // These are labelled and matched as archived v8 results, never as custom v9 runs.
   const archive=read('v8-archive.json');
   assert.equal(createHash('sha256').update(archive).digest('hex'),'8dacae53b88881115703dbe7c48cc4449f34229a33d3056833054bcbf5dec6be');
   study=JSON.parse(archive);
 } else {
 const {studyKey}=require('./win-study.cjs');
 study=readjson('win-rates.json');
 assert.equal(study.key,studyKey(html,data.characters),'Rebuild with --prepare-study, run node win-study.cjs, then build again');
 const extra=readjson('rulebook-lineups.json');
 const lab=readjson('v7-picker.json');
 assert.equal(lab.key,require('./v7-study.cjs').fingerprint(),'Rebuild simulation results with node v7-study.cjs');
 for(const key of ['count','seed','social','policy'])assert.equal(study[key],lab[key]);
 study.results.push(...lab.results);
 const styles=Object.keys(new Function(read('strategies.js')+';return gPresets;')());
 const mixed=readjson('mixed-rates.json');
 assert.equal(mixed.key,study.key,'Rebuild mixed baseline data with node mixed-study.cjs');
 assert.equal(mixed.fingerprint,lab.key,'Rebuild mixed experiment data with node mixed-study.cjs');
 for(const key of ['count','seed','social','policy'])assert.equal(study[key],mixed[key]);
 assert.equal(mixed.results.length,study.results.length);
 const bySetup=new Map<string,number>(mixed.results.map((row:any)=>[row.size+'/'+row.preset,row.wins.mixed]));
 styles.push('mixed');
 // The holdout is display-only. Never use it to sort the recommendations.
 const validation=readjson('../study/results.json');
 assert.equal(validation.key,lab.key);
 assert.equal(validation.initial,study.seed);
 assert.equal(validation.n,study.count);
 assert.notEqual(validation.fresh,study.seed);
 // Control tables already in the base picker retain their public preset IDs.
 const controls:Record<string,string>={'av-final':'rb-avalon-8','sh-base':'rb-election-8',ww:'rb-ultimate-8',salem:'salem-8'};
 const holdouts=new Map<string,{id:string,scores:Record<string,number>}>();
 for(const cell of validation.rows){
   if(cell.start!==validation.fresh)continue;
   const preset=controls[cell.id]||'v7-'+cell.id;
   const scores=holdouts.get(preset)?.scores||{};
   assert(!Object.hasOwn(scores,cell.profile)&&cell.n===study.count);
   assert(Number.isInteger(cell.stats.good)&&cell.stats.good>=0&&cell.stats.good<=study.count);
   scores[cell.profile]=cell.stats.good;
   holdouts.set(preset,{id:cell.id,scores});
 }
 for(const [preset,{scores}] of holdouts){
   assert(study.results.some((r:any)=>r.preset===preset),'Missing picker control '+preset);
   assert(styles.every(k=>Object.hasOwn(scores,k)));
 }
 study.fresh=validation.fresh;
 const seen=new Set();
 for(const row of study.results){
   row.wins.mixed=bySetup.get(row.size+'/'+row.preset);
   const repeat=holdouts.get(row.preset);
   if(repeat){
     const {id,scores}=repeat;
     const original=validation.rows.filter((run:any)=>run.id===id&&run.start===validation.initial);
     assert.equal(original.length,styles.length);
     for(const run of original)assert.equal(row.wins[run.profile],run.stats.good,row.preset);
     row.holdoutId=id;row.holdout=scores;
   }
   const id=row.size+'/'+row.preset;
   assert(!seen.has(id)&&Number.isInteger(row.size)&&row.size>=5&&row.size<=10,id);
   seen.add(id);
   assert(styles.every(style=>Number.isInteger(row.wins[style])&&row.wins[style]>=0&&row.wins[style]<=study.count),id);
   if(row.preset.startsWith('v7-'))assert(row.config?.seats?.length===row.size);
   if(row.preset.startsWith('rb-')){
     const table=extra.find((t:any)=>t.preset===row.preset&&t.size===row.size);
     assert(table&&table.config.seats.length===row.size,id);
     Object.assign(row,table);
   }
 }
 }
 rep('<div id="b-teams">',read('win-target.html')+'<div id="b-teams">');
 rep('gMap.reset();drawTeams();drawReport();','gMap.reset();drawTeams();drawReport();winTarget.refresh();');
 rep("\nshowGuideLocation();","\nconst winStudy="+str(study)+";\n"+read('win-target.js')+"\nshowGuideLocation();");
 rep("showMode(map||location.hash==='#builder');", `const match=location.hash==='#win-target';
 if(match){b('win').open=true;lineup=screenSmall.matches}
 showMode(map||match||location.hash==='#builder');`);
}
const archiveProfile=existsSync('../balance/profiles.json')?readjson('../balance/profiles.json'):{};
rep('const openSimulator=(()=>{','const studyProfiles='+str(archiveProfile)+';\nconst openSimulator=(()=>{');
if(!process.argv.includes('--prepare-study')){
 const app=process.env.GAMBIT_REPO||join(import.meta.dir,'shared');
 const validation=readjson('../balance/validate.json');
 const measurements={seed:validation.start,n:validation.n,rates:validation.rows.map(({tag,id,profile,good}:any)=>[tag,id,profile,good])};
 const defaults=readjson(app+'/preview/variant-defaults.json');
 const classic=readjson(app+'/preview/variant-classic.json');
 const library=readjson(app+'/preview/variant-catalog.json');
 const roleById=new Map<string,any>(library.map((r:any)=>[r.id,r]));
 assert.equal(roleById.size,library.length,'Duplicate variant IDs');
 for(const {id,name,alignment} of data.characters){
   const row=roleById.get(id);
   assert(row&&row.name===name&&row.alignment===alignment,'Mismatched format entry for '+id);
 }
 const kernel=join(app,'backend/variants');
 const target=join(kernel,'target');
 execFileSync('cargo',['build','--release','--locked','--target','wasm32-unknown-unknown','--target-dir',target],{cwd:kernel,stdio:'inherit'});
 const bytes=readFileSync(join(target,'wasm32-unknown-unknown/release/gambit_variants.wasm'));
 const hash=createHash('sha256').update(bytes).digest('hex').slice(0,16);
 rep('</head>','<style>'+read('variants.css')+'</style></head>');
 const compareLink = "'<button class=\"use-in-table ghost\" id=\"use-in-table\"";
 rep(compareLink, `(r.custom?'':'<button class="use-in-table ghost v10-preview-link" type="button" data-format-role="'+text(r.id)+'">'+ico('tune')+' Compare game formats</button> ')+\n `+compareLink);
 rep('  <div class="b-grid">',read('variants.html')+'\n  <div class="b-grid">');
 rep('\nshowGuideLocation();','\nconst studyMeasurements='+str(measurements)+';\nconst variantDefaults='+str(defaults)+';\nconst variantClassic='+str(classic)+';\nconst defaultRuleset=1;\nconst kernelVersion='+str(hash)+';\nconst kernelBytes='+str(bytes.toString('base64'))+';\n'+read('variants.js')+'\nshowGuideLocation();');
}
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert(scripts.length===2);
scripts.forEach(s=>new Script(s[1]));
for(const [suffix,obj] of [['.json',data],['.schema.json',catalog.schema]])write(out+suffix,JSON.stringify(obj,null,2)+'\n');
write(out+'.html',html);
console.log('Guide built',data.characters.length,data.characters.flatMap(c=>c.powers).length,html.length);

