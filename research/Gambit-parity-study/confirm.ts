import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
process.chdir(import.meta.dir)
const read=(f:string)=>JSON.parse(readFileSync(f+'.json','utf8'))
const setups=read('setups'), chosen=read('selection'), previous=JSON.parse(gunzipSync(readFileSync('outcomes.json.gz')).toString())
const jobs:any[]=[]
const add=(id:string,style:string,seed=529070000,stage='confirm')=>{
  if(jobs.find(x=>x.id===id && x.style===style && x.seed===seed))return
  const c=setups.find((x:any)=>x.id===id)
  assert(c,id)
  jobs.push({...c,style,stage,seed,count:10000,trace:true})
}
for(const {trial,mode,style} of chosen){
  for(const id of [trial,mode])for(const profile of [style,'stock','mixed']) add(id,profile)
}
for(const [id,styles] of Object.entries({
  'mission':['noFire','covert'],'election':['field'],'policy':['stock','field'],
  'village':['stock','informed'],'hunt':['private','informed'],
  'inquest-recycler':['withhold'],'inquest-reservesunbound':['informed'],
  'hits-recycler':['informed'],'watch2':['informed'],'second':['informed'],
  'marshal':['informed','selfOnly','noShield'],'cap':['field','stock'],'soldier':['field','stock'],
  'soldier-20':['selfOnly','informed'],'west7':['field','stock'],'west7long':['field','stock']
})){
  for(const style of styles)add(id,style)
}
for(const id of ['inquest-recycler','marshal','soldier-20']){
  add(id,'informed',471600000,'check')
  add(id,id==='inquest-recycler'?'withhold':'selfOnly',471600000,'sensitivity')
}
const file='shared/backend/variants/target/release/examples/parity'
const rows=JSON.parse(execFileSync(file,[],{encoding:'utf8',input:JSON.stringify(jobs),maxBuffer:50*1024*1024}))
const analyses=jobs.map((j,i)=>{
 const r=rows[i]
 assert(!r.error)
 const G=r.outcomes.split('G').length-1,E=r.outcomes.split('E').length-1,D=r.outcomes.split('D').length-1
 assert.equal(G+E+D,j.count)
 if(j.stage==='check'){
  const before=previous.find((a:any)=>a.id===j.id&&a.style===j.style&&a.seed===j.seed)
  assert.deepEqual(r.outcomes,before.outcomes)
  assert.deepEqual(r.counts,before.counts)
 }
 console.log(j.stage,j.id,j.style,G,E,D)
 return {...j,...r,G,E,D,gap:100*Math.max(Math.abs(G/j.count-.5),Math.abs(E/j.count-.5))}
})
writeFileSync('confirm.json.gz',gzipSync(JSON.stringify(analyses)))
writeFileSync('confirm.json',JSON.stringify(analyses.map(({outcomes,config,sample,...r})=>({...r,sha256:createHash('sha256').update(outcomes).digest('hex')})),null,2)+'\n')

