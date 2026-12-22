import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
process.chdir(import.meta.dir)
const setups=JSON.parse(readFileSync('setups.json','utf8'))
const run=(jobs:any[])=>{
 const raw=JSON.parse(execFileSync('shared/backend/variants/target/release/examples/parity',[],{encoding:'utf8',input:JSON.stringify(jobs),maxBuffer:60*1024*1024}))
 return jobs.map((j,i)=>{
  const r=raw[i]
  assert(!r.error)
  const G=r.outcomes.split('G').length-1,E=r.outcomes.split('E').length-1,D=r.outcomes.split('D').length-1
  assert.equal(G+E+D,j.count)
  return {...j,...r,G,E,D,gap:100*Math.max(Math.abs(G/j.count-.5),Math.abs(E/j.count-.5))}
 })
}
const cases=setups.filter((s:any)=>s.id.startsWith('inquest-')||s.id==='watch2')
const screen=run(cases.flatMap((c:any)=>['patrol','patrolQuiet','reserve'].map(style=>({...c,style,stage:'watchScreen',count:1000,seed:711500000}))))
// Prefer the table that stays closest under both a cooperative and a silent rival.
const ranking=cases.filter((s:any)=>s.category==='candidate').map((c:any)=>{
 const vals=screen.filter(r=>r.id===c.id&&r.style!=='reserve')
 return {id:c.id,gap:Math.max(...vals.map(r=>r.gap)),mean:vals.reduce((s,x)=>s+x.gap,0)/2}
}).sort((a:any,b:any)=>a.gap-b.gap||a.mean-b.mean)
const winner=ranking[0].id
const jobs=cases.filter((c:any)=>[winner,'inquest-recycler','inquest-reservesunbound','watch2'].includes(c.id)).flatMap((c:any)=>['informed','patrol','patrolQuiet','reserve'].map(style=>({...c,style,stage:'watch',seed:752060000,count:10000,trace:true})))
const rows=run(jobs)
console.log(winner,ranking[0])
for(const j of rows)console.log(j.id,j.style,j.G,j.E,j.D)
const all=[...screen,...rows]
writeFileSync('watch.json.gz',gzipSync(JSON.stringify(all)))
writeFileSync('watch.json',JSON.stringify({ranking,rows:all.map(({sample,config,outcomes,...r})=>({...r,sha256:createHash('sha256').update(outcomes).digest('hex')}))},null,2)+'\n')

