// Freeze the proposed review lineups before opening a new seed block.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
process.chdir(import.meta.dir)
const setups=JSON.parse(readFileSync('setups.json','utf8'))
const selection=[
 ['mission','hidden','mixed'],
 ['election','election','field'],
 ['hunt','one','stock'],
 ['hearing','inquest-testimonyecho','reserve'],
 ['marshal','soldier-20','field']
]
const jobs:any[]=[]
const add=(id:string,style:string)=>{
 if(jobs.some(x=>x.id===id&&x.style===style))return
 const c=setups.find((s:any)=>s.id===id)
 assert(c)
 jobs.push({...c,style,stage:'review',seed:894520000,count:10000,trace:true})
}
for(const [mode,id,profile] of selection){
 for(const choice of [mode,id]) for(const style of ['stock',profile,'informed','guarded','assertive','mixed'])add(choice,style)
}
for(const [id,styles] of Object.entries({mission:['noFire','covert'],village:['stock','mixed'],hunt:['scatter','private'],policy:['field','stock'],marshal:['noShield','selfOnly'],cap:['stock','field'],soldier:['stock','field'],west7:['stock','field'],'soldier-20':['selfOnly','escort'],'inquest-testimonyecho':['patrol','patrolQuiet'],'inquest-recycler':['informed','withhold'],second:['stock'],watch2:['stock','reserve']})){
 for(const style of styles)add(id,style)
}
writeFileSync('review-plan.json',JSON.stringify({selection,seed:jobs[0].seed,count:10000,arms:jobs.map(({id,style})=>[id,style])},null,2)+'\n')
const raw=JSON.parse(execFileSync('shared/backend/variants/target/release/examples/parity',[],{encoding:'utf8',input:JSON.stringify(jobs),maxBuffer:64*1024*1024}))
const rows=jobs.map((j,i)=>{
 const r=raw[i]
 assert(!r.error)
 const G=r.outcomes.split('G').length-1,E=r.outcomes.split('E').length-1,D=r.outcomes.split('D').length-1
 assert.equal(G+E+D,j.count)
 return {...j,...r,G,E,D,gap:100*Math.max(Math.abs(G/j.count-.5),Math.abs(E/j.count-.5))}
})
for(const j of rows)console.log(j.id,j.style,j.G,j.E,j.D)
writeFileSync('review.json.gz',gzipSync(JSON.stringify(rows)))
writeFileSync('review.json',JSON.stringify(rows.map(({sample,config,outcomes,...r})=>({...r,sha256:createHash('sha256').update(outcomes).digest('hex')})),null,2)+'\n')

