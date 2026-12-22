// Run with Bun in this folder. Inputs are the v10 release and an isolated Rust harness.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
process.chdir(import.meta.dir)
const root=process.env.GUIDE_ROOT||'../Gambit-ability-builder-v10'
const read=(f:string)=>JSON.parse(readFileSync(f,'utf8'))
const write=(f:string,x:any)=>writeFileSync(f,JSON.stringify(x,null,2)+'\n')
const original=JSON.parse(gunzipSync(readFileSync(root+'/formats-study/archive.json.gz')).toString()).scenarios
const starters=original.filter((j:any)=>j.kind==='base')
const choices:any[]=[]
function add(id:string,mode:string,title:string,category:string,roles='',settings:any={}){
  const ref=starters.find((v:any)=>v.mode===mode)
  const config=structuredClone(ref.config)
  const roster=roles?roles.split(' '):ref.roster
  if(roles)config.roles=roster
  if(settings.side)config.sides={[settings.side]:'evil'}
  if(settings.cap)config.limit=settings.cap
  if(settings.official)for(const r of config.victory) r.threshold=({usurper:3,quiet:6,open:5} as any)[r.kind]
  if(settings.extinct)config.victory[1].kind='goodGone'
  if(settings.noPoints)config.victory=config.victory.filter((r:any)=>r.kind!=='strikes')
  choices.push({id,mode,title,category,config,roster,n:roster.length})
}
for(const ref of starters)add(ref.mode,ref.mode,'v10 starter','starter')
add('hidden','mission','Sleeper in place of Minion','candidate','seer villager villager villager villager assassin insider sleeper')
add('decoys','mission','Oracle and Phantom','candidate','seer oracle villager villager villager assassin insider phantom')
add('decoysHidden','mission','Oracle, Phantom and Sleeper','candidate','seer oracle villager villager villager assassin phantom sleeper')
add('policy','election','Later mandate and longer tracks','candidate','',{official:true})
// Office-linked effects are NOT extra character identities in the source game.
add('clerk','election','Archivist in place of Villager','diagnostic','archivist villager villager villager villager usurper insider minion')
add('cartographer','election','Cartographer in place of Villager','diagnostic','cartographer villager villager villager villager usurper insider minion')
const village='seer villager villager villager villager villager wolf wolf'
add('village','hunt','Two wolves without protection','candidate',village)
add('villageEnd','hunt','Two wolves, elimination ending','candidate',village,{extinct:true})
add('one','hunt','One wolf, parity ending','candidate','seer villager villager villager villager villager villager wolf')
add('ward','hunt','Two wolves and a Guardian','candidate','seer guardian villager villager villager villager wolf wolf')
add('oneWatch','hunt','One wolf and a Guardian','diagnostic','seer guardian villager villager villager villager villager wolf')
add('second','hearing','Two Evil seats','diagnostic','examiner magistrate villager villager villager villager nightbinder minion')
add('watch','hearing','Add Watch Captain','diagnostic','examiner magistrate watch-captain villager villager nightbinder minion minion')
add('watch2','hearing','Watch Captain with two Evil seats','diagnostic','examiner magistrate watch-captain villager villager villager nightbinder minion')
for(const other of ['echo','stonewall','recycler','estate-keeper','unbound']){
  const roles='watch-captain examiner magistrate sanctuary twin-scribe deflector nightbinder '+other
  add('inquest-'+other,'hearing','Two Evil seats with '+other,'candidate',roles,{side:other,noPoints:true})
  add('hits-'+other,'hearing','Three-hit track with '+other,'diagnostic',roles,{side:other})
}
for (const [key,good] of Object.entries({
  reserves:'sanctuary recycler estate-keeper',
  protection:'stonewall sanctuary deflector',
  testimony:'recycler stonewall salvager',
  records:'estate-keeper twin-scribe inkreader'
})){
 for(const enemy of ['echo','unbound']){
  const roles='watch-captain examiner magistrate '+good+' nightbinder '+enemy
  add('inquest-'+key+enemy,'hearing',key+' with '+enemy,'candidate',roles,{side:enemy,noPoints:true})
  add('hits-'+key+enemy,'hearing','Three-hit track · '+key+' with '+enemy,'diagnostic',roles,{side:enemy})
 }
}
add('town','hearing','Single Witch holder','diagnostic','watch-captain examiner magistrate sanctuary twin-scribe deflector stonewall nightbinder',{noPoints:true})
add('cap','marshal','20 rounds, original roles','candidate','',{cap:20})
add('west7','marshal','Seven-seat control','diagnostic','marshal deputy deputy renegade outlaw outlaw outlaw')
add('west7long','marshal','Seven-seat control, 20 rounds','diagnostic','marshal deputy deputy renegade outlaw outlaw outlaw',{cap:20})
for(const [id,roles] of Object.entries({
  soldier:'marshal deputy deputy soldier renegade outlaw outlaw outlaw',
  guns:'marshal deputy deputy deputy renegade outlaw outlaw gunslinger',
  duel:'marshal deputy deputy soldier renegade outlaw outlaw gunslinger',
  martyr:'marshal deputy deputy martyr renegade outlaw outlaw gunslinger',
  trade:'marshal deputy deputy improviser renegade outlaw outlaw thief',
  cards:'marshal deputy deputy gambler renegade outlaw outlaw pickpocket'
})){
  add(id,'marshal','Character pair · '+id,'candidate',roles)
  add(id+'-20','marshal','20 rounds · '+id,'candidate',roles,{cap:20})
}
const styles=['stock','informed','guarded','assertive','mixed','field']
function profiles(c:any){return c.mode==='marshal'?[...styles,'escort']:['hunt','hearing'].includes(c.mode)?styles.slice(0,5):styles}
const experiment=(c:any,style:string,seed:number,count:number,stage:string)=>({...c,seed,count,style,stage,trace:stage==='validation' && style==='mixed'})
const study:any[]=[]
const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
function batch(jobs:any[]){
 const start=Date.now()
 const raw=execFileSync('shared/backend/variants/target/release/examples/parity',[],{input:JSON.stringify(jobs),encoding:'utf8',maxBuffer:128*1024*1024})
 const data=JSON.parse(raw)
 const rows=jobs.map((j,i)=>{
   const r=data[i]; if(r.error)throw Error(j.id+' '+r.error)
   const G=r.outcomes.split('G').length-1,E=r.outcomes.split('E').length-1,D=r.outcomes.split('D').length-1
   assert.equal(G+E+D,j.count)
   if(j.stage==='replicate')assert.equal(hash(r.outcomes),hash(starters.find((x:any)=>x.mode===j.mode).trials.winners))
   return {...j,...r,G,E,D,gap:100*Math.max(Math.abs(G/j.count-.5),Math.abs(E/j.count-.5))}
 })
 console.log(jobs[0].stage,rows.length,rows.reduce((s:number,r:any)=>s+r.count,0),Date.now()-start,'ms')
 study.push(...rows)
 return rows
}
const originalSeed=241022101,screenSeed=331100000,finalSeed=471600000
const screenFile='screen.json.gz'
if(!process.argv.includes('--validate-only')){
 const rep=batch(choices.slice(0,5).map(c=>experiment(c,'stock',originalSeed,10000,'replicate')))
 console.log(rep.map((j:any)=>[j.id,j.G,j.E,j.D]))
 batch(choices.flatMap(c=>profiles(c).map(s=>experiment(c,s,screenSeed,1000,'screen'))))
 writeFileSync(screenFile,gzipSync(JSON.stringify(study)))
}else study.push(...JSON.parse(gunzipSync(readFileSync(screenFile)).toString()))
const selection=starters.map((ref:any)=>{
 const pool=choices.filter(c=>c.mode===ref.mode && (c.category==='candidate'||c.category==='starter'&&['mission','election','marshal'].includes(c.mode)))
 const ranked=pool.map(c=>{
   const rows=study.filter(r=>r.id===c.id && r.stage==='screen' && ['informed','guarded','assertive','mixed'].includes(r.style))
   const worst=Math.max(...rows.map(r=>r.gap)),mean=rows.reduce((s,r)=>s+r.gap,0)/rows.length
   return {id:c.id,worst,mean}
 }).sort((a,b)=>a.worst-b.worst||a.mean-b.mean)
 const explore=study.filter(r=>r.stage==='screen'&&pool.some(c=>c.id===r.id)).sort((a,b)=>a.gap-b.gap)
 const top=explore[0]
 return {mode:ref.mode,id:ranked[0].id,trial:top.id,style:top.style,ranked}
})
write('selection.json',selection)
console.log(selection.map((s:any)=>s.ranked[0]))
if(process.argv.includes('--screen'))process.exit()
const selected=choices.filter(c=>c.category==='starter'||selection.some((r:any)=>r.id===c.id||r.trial===c.id))
const extra:any={mission:['noFire','covert','silent'],election:['silent'],hunt:['scatter','private','silent','hold'],hearing:['noCover','silent'],marshal:['noShield','silent']}
const special=['town','inquest-recycler','policy','west7','west7long','cap','second','watch','watch2','village','villageEnd','one','ward','hidden','decoys','decoysHidden','cartographer']
for(const r of selection.filter((s:any)=>s.mode==='hearing'))special.push(r.id.replace('inquest','hits'),r.trial.replace('inquest','hits'))
for(const c of selected.filter(c=>c.mode==='marshal'&&c.id.endsWith('-20')))special.push(c.id.slice(0,-3))
const jobs=[
 ...selected.flatMap(c=>profiles(c).map(s=>experiment(c,s,finalSeed,10000,'validation'))),
 ...choices.filter(c=>special.includes(c.id)&&!selected.includes(c)).flatMap(c=>['stock','mixed'].map(s=>experiment(c,s,finalSeed,10000,'diagnostic'))),
 ...choices.slice(0,5).flatMap(c=>extra[c.mode].map((s:string)=>experiment(c,s,finalSeed,10000,'diagnostic')))
]
write('setups.json',choices)
write('plan.json',jobs.map(({id,stage,seed,count,style})=>({id,stage,seed,count,style})))
const rows=batch(jobs)
writeFileSync('outcomes.json.gz',gzipSync(JSON.stringify(study)))
write('setups.json',choices)
write('results.json',study.map(({outcomes,config,sample,...r})=>({...r,sha256:hash(outcomes)})))
for (const j of rows)console.log(j.id,j.style,j.G,j.E,j.D)

