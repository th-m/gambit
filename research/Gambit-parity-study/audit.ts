// Cross-check v10 in its own WebAssembly engine and build the coverage matrix.
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
process.chdir(import.meta.dir)
const root=process.env.GUIDE_ROOT||'../Gambit-ability-builder-v10'
const text=(p:string)=>readFileSync(p,'utf8')
const read=(p:string)=>JSON.parse(text(p))
const load=(p:string)=>JSON.parse(gunzipSync(readFileSync(p)).toString())
const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
const store=(f:string,a:any)=>writeFileSync(f,JSON.stringify(a,null,2)+'\n')
const fmt:Record<string,string>={mission:'Avalon',election:'Secret Hitler',hunt:'Werewolf',hearing:'Salem',marshal:'BANG!'}
const release=text(root+'/gambit-characters.html')
const bridge=text(root+'/source/variants.js').split('function installFormats()')[0]
assert(release.includes(bridge))
const engine=new Function(bridge+';return createRuleEngine')()(release.match(/const kernelBytes="([^"]+)";/)![1])
const library=JSON.parse(release.split('<script id="catalog" type="application/json">')[1].split('</script>')[0]).roles
const refs=['council','night','west'].flatMap(k=>read('references/'+k+'.json'))
const metadata=read('shared/preview/variant-catalog.json')
const names=new Map(metadata.map((r:any)=>[r.id,r.name]))
const data=load(root+'/formats-study/archive.json.gz').scenarios
const who=process.argv[2],symbols:any={good:'G',evil:'E',draw:'D'}
if(fmt[who]){
 const checks=[]
 for(const r of data.filter((x:any)=>x.mode===who&&['role','reverse'].includes(x.kind))){
   const call=(op:string,seed:number=r.seed)=>engine({op,config:r.config,n:8,seed})
   assert.equal(call('validate'),true)
   assert.deepEqual(call('defaults'),r.roster)
   const card=call('catalog').find((a:any)=>a.id===r.id)
   assert.deepEqual(card,r.rule)
   const turn=call('start')
   const holder=turn.views.find((v:any)=>v.role===r.id)
   assert.deepEqual(holder.character,card)
   assert.equal(holder.side,card.side==='neutral'?'independent':card.side)
   assert(!turn.views.some((v:any)=>v.players.some((a:any)=>a.side||a.role||a.roleName)))
   for(let j=0;j<r.count;j++){
      const sim=call('auto',r.seed+j)
      assert.equal(symbols[sim.winner],r.trials.winners[j])
      assert.equal(+sim.activated.includes(r.id),Number(r.trials.activated[j]))
      assert.equal(+sim.personalRoles.includes(r.id),Number(r.trials.goals[j]))
   }
   checks.push({mode:who,id:r.id,kind:r.kind,side:r.side,card,seed:r.seed,n:r.count,marked:r.trials.activated.split('1').length-1,goals:r.trials.goals.split('1').length-1})
 }
 store('checks/'+who+'.json',checks)
 console.log(who,checks.length,'configuration and ability checks',checks.reduce((s,c)=>s+c.n,0),'replays')
}else if(who==='replay'){
  const cases=['outcomes','confirm','watch','review'].flatMap(f=>load(f+'.json.gz'))
  let plays=0,steps=0
  for(const r of cases){
    if(!r.sample.length)continue
    let t=engine({op:'start',config:r.config,seed:r.seed,n:r.n})
    for(const [seat,choice] of r.sample){
        assert(t.views[seat].options[choice]!==undefined)
        t=engine({op:'act',state:t.state,seat,choice,n:r.n})
        steps++
    }
    assert(t.views.every((v:any)=>symbols[v.winner]===r.outcomes[0]))
    plays++
  }
  assert(plays>=5)
  const m=read(root+'/formats-study/source-hashes.json')
  for(const [p,v] of Object.entries(m)){
    const raw=text(p.startsWith('preview/')?'shared/'+p:p==='gambit-characters.json'?root+'/'+p:'shared/backend/variants/'+p)
    const src=p==='src/lib.rs'?raw.split('\n// Offline study only.')[0]:raw
    assert.equal(hash(src),v,p)
  }
  console.log({plays,steps,rulesFiles:Object.keys(m).length})
  store('checks/trace.json',{plays,steps,rulesFiles:Object.keys(m).length,guideHash:hash(release)})
}else{
  const checks=Object.keys(fmt).flatMap(f=>read('checks/'+f+'.json'))
  const setup=read('setups.json')
  let links=0
  for(const [mode,game] of Object.entries(fmt)){
    const roles=library.filter((c:any)=>c.groups.includes(game))
    for(const r of roles){
      const matches=refs.filter(x=>x.game===game&&x.id===r.id)
      assert.equal(matches.length,1,r.id)
      links++
    }
    assert.equal(new Set(checks.filter(c=>c.mode===mode&&c.kind==='role').map(c=>c.id)).size,100)
    for(const s of setup.filter((c:any)=>c.mode===mode)){
      for(const id of s.roster){
        if(['villager','minion'].includes(id)) continue
        assert(refs.some(r=>r.game===game&&r.id===id),game+' '+id)
      }
      assert.equal(engine({op:'validate',config:s.config,n:s.n}),true)
    }
  }
  assert.equal(links,114)
  assert.equal(checks.length,674)
  for(const row of refs){
    const mode=Object.keys(fmt).find(k=>fmt[k]===row.game)!
    const r=library.find((x:any)=>x.id===row.id)
    row.name=names.get(row.id)||'Unrepresented'
    row.kind=!row.id?'Missing':r?'Gallery':'Support'
    if(row.id)assert(names.has(row.id))
    row.provisional=mode==='hearing'&&r?.references?.Salem?.kind==='Town Hall'
    const outcomes=checks.filter(c=>c.mode===mode&&c.id===row.id)
    row.gameChecks=outcomes.map(c=>({side:c.side,marked:c.marked,n:c.n}))
    if(row.kind==='Support'){
      const v=data.find((d:any)=>d.mode===mode&&d.kind==='base')
      const card=engine({op:'catalog',config:v.config,n:8}).find((a:any)=>a.id===row.id)
      assert(card)
      const holder=engine({op:'start',config:v.config,n:8,seed:v.seed}).views.find((q:any)=>q.role===row.id)
      assert.deepEqual(holder.character,card)
    }
    assert(['close','partial','different','missing'].includes(row.fit))
    assert(row.url.startsWith('https://'))
  }
  const none=metadata.filter((r:any)=>!refs.find(x=>x.id===r.id)).map((r:any)=>r.name)
  const summary={links,nonMapped:none,checks:checks.length,archived:checks.reduce((s,c)=>s+c.n,0),source:hash(release),distinct:new Set(refs.filter(r=>r.id).map(r=>r.id)).size,provisional:refs.filter(x=>x.provisional).length}
  console.log(summary)
  store('audit.json',{summary,refs})
}

