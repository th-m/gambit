const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const br=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await br.newPage({viewport:{width:994,height:900},offline:true});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e);console.log(e.message,e.stack?.slice(0,450))});
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,150));console.log('console',m.text().slice(0,150))}});
 p.setDefaultTimeout(3000);
 const path=process.env.GUIDE||process.cwd()+'/dist/gambit-characters.html';
 await p.goto('file://'+path+'#builder');
 const q=s=>p.locator(s), click=s=>q(s).first().click(),act=a=>click('[data-gs="'+a+'"]'),shot=async name=>p.screenshot({path:name+'.png'});
 console.log('simulate',await q('#b-simulate').isEnabled());
 await click('#b-simulate');await shot('sim1');
 await p.fill('#sim-seed','12');await p.fill('#sim-count','1000');await act('go');await q('.gs-scores').waitFor({timeout:30000});
 console.log('batch',await q('.gs-scores').innerText());await shot('sim2');
 await click('[data-gs^="example-"]');await shot('sim3');await act('toggle');await act('toggle');await act('rewind-0');
 await act('suggested');await act('finish');await act('restore');await act('home');
 await act('tab-player');await act('go');await shot('sim4');assert.equal(await q('.gs-history').count(),0);
 await act('suggested');if(await q('[data-gs=finish]').isVisible())await act('finish');console.log('player',await q('.gs-verdict').innerText());await act('home');
 await act('tab-director');await act('go');await act('miss');await act('finish');await act('rewind-1');await act('suggested');await act('finish');await act('save');
 let verdict=await q('.gs-verdict').innerText();console.log('director',verdict);
 await p.reload();await click('#b-simulate');await click('summary:text("Saved replays")');await act('load-0');assert.equal(await q('.gs-verdict').innerText(),verdict);await act('home');
 await click('summary:text("Player strategies")');await act('add-rule');await p.selectOption('[data-rule=kind]','ballot');await p.selectOption('[data-rule=action]','label');await p.fill('[data-rule=label]','Pass');await p.selectOption('#gs-edit','1');await p.selectOption('#gs-preset','aggressive');await act('add-rule');await shot('sim5');
 await p.setViewportSize({width:320,height:650});await shot('sim6');
 const bounds=async()=>assert(await p.evaluate(()=>{const b=document.querySelector('#sim-dialog .sv-body');return b.scrollWidth<=b.clientWidth+1}));
 await bounds();await p.fill('#sim-seed','12');await p.fill('#sim-count','10000');await act('go');await act('stop');await q('#sim-count').waitFor();assert.match(await q('#gs-status').innerText(),/discarded/);
 await p.uncheck('#gs-compare');await act('go');await q('.gs-scores').waitFor({timeout:30000});await bounds();await shot('sim7');
 console.log('10k',await q('.gs-scores').innerText());await act('example');await bounds();await shot('sim8');await act('rewind-0');await bounds();await shot('sim9');await p.keyboard.press('Escape');
 assert.equal(errors.length,0);console.log('OK');
 }finally{await br.close()}
})().catch(e=>{console.error(e.message.slice(0,400),e.stack?.slice(-160));process.exitCode=1})
