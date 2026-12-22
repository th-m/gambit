'use strict'
// Compare the actual module embedded in the delivered guide to the native Rust rules.
// Every transition checks all private and public views, prompts and legal options.
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process')
const app=process.env.GAMBIT_REPO||require('node:path').join(__dirname,'shared')
const html=fs.readFileSync(process.env.GUIDE||'dist/gambit-characters.html','utf8')
const bytes=html.match(/const kernelBytes="([^"]+)";/)[1]
const read=(name,file)=>{
 const value=JSON.parse(html.match(new RegExp('const '+name+'=(.*);\\n'))[1])
 assert.deepEqual(value,require(app+'/preview/'+file))
 return value
}
const sets={reference:read('variantDefaults','variant-defaults.json'),classic:read('variantClassic','variant-classic.json')}
const src=fs.readFileSync('variants.js','utf8').split('function installFormats()')[0]
assert(html.includes(src))
const run=new Function(src+';return createRuleEngine')()(bytes)
const trace=execFileSync('cargo',['run','--release','--locked','--example','guide_replay'],{cwd:app+'/backend/variants',encoding:'utf8',maxBuffer:1024*1024*1024})
let current,turn,actions=0,finished=0
const winners=['good','evil','draw','independent']
for(const line of trace.trim().split('\n')){
 const {rules,wild,mode,views,seat,choice,seed,setup}=JSON.parse(line),config=setup||sets[rules][mode],n=8,deal=[rules,mode,seed].join()
 if(current!==deal){
   current=deal;turn=run({op:'start',config,n,seed})
 }
 assert.deepEqual(turn.views,views)
 if(seat==null) {
   if(!wild){
     const end=run({op:'auto',n,config,seed})
     assert.equal(end.winner,turn.views[0].winner)
     assert.equal(end.reason,turn.views[0].reason)
   }
   console.log(rules,wild?'any legal choice':'recommended',mode,turn.views[0].winner,turn.views[0].reason)
   finished++
 }else{
   if(!wild)assert.equal(turn.choices[seat],choice)
   turn=run({op:'act',state:turn.state,n,seat,choice});actions++
 }
}
assert.equal(finished,17)
console.log('Matched',actions,'choices and',8*(actions+finished),'seat views across seventeen games')
for(const [rules,configs] of Object.entries(sets))for(const [mode,config] of Object.entries(configs)){
 let total=0
 for(let n=5;n<=10;n++)for(let seed=1;seed<=50;seed++){
   const final=run({op:'auto',config,n,seed})
   assert(winners.includes(final.winner))
   assert(!final.stalled)
   assert(final.round<=config.limit)
   total++
 }
 console.log(rules,mode,total,'complete games at 5–10 seats')
}
for(const mode of Object.keys(sets.classic)){
 const setup=JSON.parse(fs.readFileSync('../examples/'+mode+'.json','utf8'))
 assert.equal(setup.config.mode,mode)
 run({op:'validate',...setup})
 for(let seed=1;seed<=50;seed++){
   const final=run({op:'auto',...setup,seed})
   assert(winners.includes(final.winner))
 }
 console.log(setup.config.title,'50 complete example games')
}
