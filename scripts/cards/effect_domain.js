// Чистые расчёты флакона, сочетаний и остаточной токсичности.
// Сохраняет прежнюю механику; выбор фактического варианта не моделируется.
function createEffectDomain(){
  const DRINK=c=>['eff','chg','rea'].includes(c.k);
  const isChg=c=>c.k==='chg'||c.k==='rea';
  const toxVars=c=>{const s=String(c.t),r=[{v:'основной',t:+((s.match(/^(\d+)/)||[0,0])[1])}];for(const m of s.matchAll(/вариант «([^»]+)» — (\d+)/g))r.push({v:m[1],t:+m[2]});return r};
  function durMin(d){
    if(/^мгновенно/.test(d))return 0;
    if(/^до (конца|начала)/.test(d))return 1;
    if(/^сутки/.test(d))return 1440;
    const m=d.match(/(\d+)(?:к(\d+))?\s*(минут|час|сут|дн|ден)/);
    if(m){const v=+m[1]*(+m[2]||1);return m[3]==='минут'?v:m[3]==='час'?v*60:v*1440}
    return 60;
  }

  function flaskProfile(c,mods={},variant=0){
    const variants=toxVars(c),v=variants[Math.max(0,Math.min(variants.length-1,Math.floor(+variant||0)))];
    const charge=isChg(c),base=durMin(c.d);
    let duration=charge?(mods.short?10:mods.lwin?240:60):base;
    if(!charge){if(mods.long)duration=Math.min(Math.round(base*1.5),base+60);if(mods.dbl)duration=Math.min(base*2,base+480);if(mods.short)duration=Math.round(duration/2)}
    return {variant:v.v,tox:v.t+(mods.heavy?1:0),duration,uses:charge&&mods.twin?2:1,clean:!charge&&!!mods.clean};
  }
  const FLASK_NAMES={'Долгое действие':'long','Двойной срок':'dbl','Чистый':'clean','Долгое окно':'lwin','Двойной заряд':'twin','дефект: Короткое':'short','дефект: Тяжёлое':'heavy'};
  function flaskNote(note){const mods={};String(note||'').split(' + ').forEach(x=>{if(FLASK_NAMES[x.trim()])mods[FLASK_NAMES[x.trim()]]=true});return mods}

  function checkCombo(items,context,byName){
    const rows=items.map(item=>{
      const c=byName(item.n),q=Math.max(1,Math.min(5,Math.floor(+item.q||1)));
      const profile=c&&flaskProfile(c,item.mods||{},item.variant);if(profile)profile.other=item.other||[];return c&&DRINK(c)?{c,q,profile,note:item.note||'',tox:profile.tox*q}:null;
    }).filter(Boolean);
    const warnings=[],alchemy=[...(context.alchemy||[])],normal=[];
    const names=new Set(context.names||[]);
    for(const row of rows){
      if(row.c.a)alchemy.push(...Array(row.q).fill(row.c.n));
      if(row.c.cc)normal.push(...Array(row.q).fill(row.c.n));
      if(!isChg(row.c)&&(names.has(row.c.n)||row.q>1))warnings.push(`«${row.c.n}»: одноимённые эффекты не складываются, токсичность каждой дозы сохраняется.`);
      names.add(row.c.n);
    }
    if(alchemy.length>1)warnings.push(`Алхимическая концентрация: одновременно один эффект. Новый прекратит предыдущий: ${alchemy.join(' → ')}.`);
    const concentration=(context.concentration||'').trim();
    if(normal.length+(concentration?1:0)>1)warnings.push(`Обычная концентрация: одновременно один эффект. После применения заряда прежний прекратится: ${[concentration,...normal].filter(Boolean).join(' → ')}.`);
    for(const item of items){const qualities=Object.entries(item.mods||{}).filter(([k,v])=>v&&['long','dbl','clean','lwin','twin'].includes(k)).length+(item.other||[]).length;if(qualities>2||qualities>1&&(item.mods?.dbl||item.mods?.twin||(item.other||[]).some(n=>['Крепкая привязка','Полное усиление'].includes(n))))warnings.push('Качество одного флакона: натуральная 20 даёт один бонус 20 либо два разных бонуса 5+; проверь выбранное сочетание бонусов.');if((item.other||[]).includes('Сильная привязка')&&(item.other||[]).includes('Крепкая привязка'))warnings.push('Привязка одного флакона: выбери +1 или +2; вместе они не складываются.')}
    const added=rows.reduce((sum,row)=>sum+row.tox,0),total=context.tox+added,excess=Math.max(0,total-context.limit);
    if(excess&&added)warnings.push(`Передозировка: превышение ${excess}, спасбросок Телосложения СЛ ${10+2*excess}. При провале — интоксикация и ${excess}к6 урона без типа${excess>=3?', также 1 истощение':''}.`);
    else if(excess)warnings.push('Текущая токсичность уже выше предела; план не добавляет токсичности.');
    return {rows,added,total,excess,warnings};
  }

  const endOf=e=>Math.min(e.stopped??Infinity,e.t0+(e.k==='chg'?e.win:e.dur));
  const isActive=(e,now)=>now<endOf(e);
  function toxLive(e,{now,lastLongRest,rests,shortBreaks}){
    if(lastLongRest>e.t0&&endOf(e)<=lastLongRest)return 0; // долгий отдых снимает только закончившиеся (Ж-98)
    if(isActive(e,now))return e.tox;
    const end=endOf(e), ref=e.k==='chg'?end:e.t0;
    // эффект: пока действует или до короткого отдыха — что дольше; заряд: после применения или окна — до короткого отдыха
    if(rests.some(r=>r>=ref&&r>e.t0))return 0;
    if(e.clean&&shortBreaks.concat(rests).some(r=>r>=end&&r>e.t0))return 0;
    return e.tox;
  }
  return {DRINK,isChg,toxVars,durMin,flaskProfile,flaskNote,checkCombo,endOf,isActive,toxLive};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createEffectDomain};
