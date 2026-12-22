import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
process.chdir(import.meta.dir)
const read=(p:string)=>JSON.parse(readFileSync(p+'.json','utf8'))
const raw=(p:string)=>JSON.parse(gunzipSync(readFileSync(p+'.json.gz')).toString())
const write=(p:string,data:string)=>writeFileSync(p,data)
const setups=read('setups'), catalog=read('shared/preview/variant-catalog')
const selected=read('review-plan').selection
const audit=read('audit'), trace=read('checks/trace')
const games:any={mission:'Avalon',election:'Secret Hitler',hunt:'Werewolf',hearing:'Salem',marshal:'BANG!'}
const rows:any[]=[]
for(const [f,a] of [['outcomes','results'],['confirm','confirm'],['watch','watch'],['review','review']]){
 const results=read(a);const summary=results.rows||results
 const outcomes=raw(f)
 assert.equal(outcomes.length,summary.length)
 for(const [i,r] of outcomes.entries()){
   const j=summary[i]
   assert.equal(createHash('sha256').update(r.outcomes).digest('hex'),j.sha256)
   for(const k of ['G','E','D'])assert.equal(r.outcomes.split(k).length-1,j[k])
   assert.equal(j.G+j.E+j.D,j.count)
   assert.deepEqual(j.counts,r.counts)
   assert.deepEqual(r.config,setups.find((c:any)=>r.id===c.id).config)
   rows.push(r)
 }
}
const pct=(n:number,total:number)=>+(100*n/total).toFixed(2)
const wilson=(k:number,n:number)=>{
 const p=k/n,z=1.96,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d
 return [pct(c-h,1),pct(c+h,1)]
}
const csv=(name:string,rows:any[])=>write(name,[Object.keys(rows[0]),...rows.map(r=>Object.values(r))].map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n')+'\n')
const compact=rows.map(r=>({id:r.id,mode:r.mode,style:r.style,stage:r.stage,seed:r.seed,n:r.n,count:r.count,G:r.G,E:r.E,D:r.D,band:wilson(r.G,r.count),personal:r.counts.personal??0}))
csv('all-results.csv',compact.map(r=>({...r,game:games[r.mode],goodPct:pct(r.G,r.count),evilPct:pct(r.E,r.count),drawPct:pct(r.D,r.count),band:r.band.join(' to ')})))
csv('reference-audit.csv',audit.refs.map(({gameChecks,...x}:any)=>({...x,checks:gameChecks.map((r:any)=>r.side+' '+r.marked+'/'+r.n).join(' | ')})))
const compare:any[]=[]
for(const r of rows.filter(r=>r.stage==='review')){
 const control=rows.find(q=>q.stage==='review'&&q.id===r.mode&&q.style==='stock')
 const shares:any={}
 for(const letter of ['G','E','D']){
   let plus=0,minus=0
   for(let i=0;i<r.count;i++){const d=Number(r.outcomes[i]===letter)-Number(control.outcomes[i]===letter)
      if(d===1)plus++
      if(d===-1)minus++
   }
   const mean=(plus-minus)/r.count,sd=Math.sqrt((plus+minus-r.count*mean*mean)/(r.count-1)/r.count)
   shares[letter+'plus']=plus;shares[letter+'minus']=minus;shares[letter+'change']=pct(mean,1)
   shares[letter+'low']=sd?pct(mean-1.96*sd,1):'';shares[letter+'high']=sd?pct(mean+1.96*sd,1):''
 }
 compare.push({game:games[r.mode],id:r.id,style:r.style,seats:r.n,baseSeats:control.n,...shares})
}
csv('paired.csv',compare)
mkdirSync('playtest',{recursive:true})
for(const [mode,id,style] of selected){
 const {config,n}=setups.find((s:any)=>s.id===id)
 write('playtest/'+mode+'.json',JSON.stringify({config,n},null,2)+'\n')
 const q=compact.find(r=>r.stage==='review'&&r.id===id&&r.style===style)!
 console.log(games[mode],q.G,q.E,q.D,q.band)
}
const stages=rows.reduce((o,r)=>{o[r.stage]=(o[r.stage]||0)+r.count;return o},{})
console.log('Stages',stages)
console.log('Game runs excluding repeat checks and v10 replication',rows.filter(r=>!['replicate','check'].includes(r.stage)).reduce((n,r)=>n+r.count,0))
const matrix=Object.keys(games).flatMap(k=>read('checks/'+k))
const payload={audit,catalog,games,selected,setups,rows:compact,trace,matrix}
const template=readFileSync('layout.html','utf8')
write('index.html',template.replace('/*DATA*/',()=>JSON.stringify(payload).replaceAll('<','\\u003c')))

