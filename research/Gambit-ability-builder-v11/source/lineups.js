
function mapLineup(v,convert){
 const s={...v};
 s.seats=v.seats.map(x=>({...x,r:convert(x.r),office:x.office===null?null:convert(x.office),...(x.extra==null?{}:{extra:convert(x.extra)}),...(x.objective==null?{}:{objective:convert(x.objective)})}));
 s.leaders=Object.fromEntries(Object.entries(v.leaders).map(([k,x])=>[k,x===null||x==='random'?x:convert(x)]));
 return s;
}
const writeLineups=()=>JSON.stringify({version:2,n,games:Object.fromEntries(Object.entries(scratch).map(([k,v])=>[k,mapLineup(v,i=>roles[i].id)]))});
let lastLineups='',lineupWarning='';
try{
 lastLineups=localStorage.getItem(storageKey)||'';
 const previous=lastLineups||localStorage.getItem('gambit.practice.v2');
 const raw=previous||localStorage.getItem('gambit.practice.v1');
 if(raw){
   const last=JSON.parse(raw);
   if(previous&&last.version!==2)throw Error('Unsupported lineup version.');
   for(const size of Object.keys(rosters).map(Number)){
     const src=last.games?.[size];if(!src)continue;
     const game=mapLineup(src,x=>{
        const id=previous?byId(x):x>=61?studio.builtin+(x-61):x;
        if(!valid(id))throw Error(size+' players · missing character '+x);
        return id;
     });
     if(!validSetup(game,size))throw Error('Check the saved '+size+'-player lineup.');
     scratch[size]=game;
   }
   if(Number.isInteger(last.n)&&scratch[last.n])n=last.n;
   if(!lastLineups&&!studio.problem){
     const out=writeLineups();localStorage.setItem(storageKey,out);lastLineups=out;
   }
 }
}catch(e){saved=false;lineupWarning='Saved lineup could not be loaded. '+e.message+' Previous saves were left untouched.';el('st-library-warning').textContent=[studio.problem,lineupWarning].filter(Boolean).join(' ')}

