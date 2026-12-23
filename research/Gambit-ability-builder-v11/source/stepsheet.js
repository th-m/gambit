
 function power(p,k){
  const gate=p.unlock, opName=x=>V2Catalog.ops[x.op]?.label||title(x.op);
  function walk(items,indent=0){
   return items.map(s=>{
    const fields=V2Catalog.ops[s.op]?.fields||{};
    const vals=Object.keys(fields).filter(key=>{
     const f=fields[key];
     return s[key]!==undefined&&s[key]!==''&&(!f.when||Object.entries(f.when).every(([j,v])=>[v].flat().includes(s[j])));
    }).map(key=>{
     const value=s[key],f=fields[key];
     return text(f.label||title(key))+' · '+text(f.options?.[value]??(typeof value==='boolean'?value?'Yes':'No':value));
    });
    if(s.wound)vals.push('Wounds · '+text(V2Catalog.woundText(s.wound)));
    const child=Object.entries(s).filter(([j,v])=>Array.isArray(v)&&v.length&&v[0]?.op).map(([j,v])=>'<div class="sc-label">'+text(V2Catalog.ops[s.op].branches?.[j]||title(j))+'</div>'+walk(v,indent+1)).join('');
    return '<div class="sc-fx"><strong>'+text(opName(s))+'</strong><span class="sc-label">'+vals.join(' / ')+'</span>'+child+'</div>';
   }).join('');
  }
  return '<div class="sc-kind"><b>'+String(k+1).padStart(2,'0')+'</b>'+text(p.label||label[p.kind])+'</div><dl>'+
    lines('Trigger',gFlowWords.power(p).title+' · '+positions[p.seat]+' · rounds '+p.from+'–'+p.through)+
    (p.curve?lines('Chance',text(p.curve.mode+' · '+p.curve.values.join('% → ')+'%')):'')+
    lines('Unlock',gate?trackText(gate):'No score threshold')+lines('Limit',studio.timing(p))+
    lines('Activity',title(p.category)+' · '+(p.illegal?'Illegal mission action':'Legal')+(p.ballot==='unchanged'?'':' · '+title(p.ballot)))+
    '<dt>Steps in order</dt></dl>'+walk(p.steps)+(gate?'<button class="ghost" data-tab="2">'+ico('charge')+' Test the unlock</button>':'');
 }

