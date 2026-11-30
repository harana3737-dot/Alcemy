// Чистые расчёты варки. Входы — канонические таблицы rules.json и условия,
// без DOM, ST, хранения, случайных бросков или списания материалов.
// Возвращаем прежние структуры и текстовые пояснения помощника.
function createBrewDomain(tables){
  const DC=Object.keys(tables.P_SL).map(Number).sort((a,b)=>a-b).map(l=>tables.P_SL[l]+2);
  function elixirBatch(M,l,lab){
    return Math.min(M-l+tables.ELIXIR_BATCH_OFFSET,
      tables.ELIXIR_BATCH_CAP[l<=2?'low':'high']+(lab?1:0));
  }
  function potionBatch(M,lvl){
    const n=tables.POTION_BATCH_STEP*(M-lvl)+tables.POTION_BATCH_OFFSET;
    return M<=tables.POTION_BATCH_SMALL_M?n:
      (lvl===M?tables.POTION_BATCH_OWN:Math.min(tables.POTION_BATCH_MAX,Math.max(tables.POTION_BATCH_MIN,n)));
  }
  function workTime(l){
    return l<=2?'2 часа':l<=5?'4 часа':l<=7?'объём '+tables.WORK_VOLUME[6]:
      l<=9?'объём '+tables.WORK_VOLUME[8]:'объём '+tables.WORK_VOLUME[10];
  }
  const batchable=c=>['eff','oilw','salve'].includes(c.k)&&c.l<=5;
  function brew(c,M,B,t){
    let dc=DC[c.l-1], add=[];
    if(c.l>M){dc+=5+(c.l-M);add.push(`выше мастерства: +5 + ${c.l-M}`)}
    if(t.first){dc+=2;add.push('не освоен +2')}
    if(t.metamagic&&!['basic','psn'].includes(c.k)){dc+=2;add.push('метамагия при варке +2')}
    if(t.ess){dc+=2;add.push('эссенция +2')}
    const bonus=B+(t.help?2:0);
    let n=1, nwhy='';
    if(!batchable(c))nwhy=c.l>=6?'VI+ — одной дозой':'заряды, склянки и масла кары партиями не варятся';
    else if(c.l>M)nwhy='выше мастерства — одной дозой';
    else if(t.first)nwhy='рецепт ещё не освоен';
    else{n=elixirBatch(M,c.l,t.lab);nwhy='(мастерство − уровень) + 2'}
    const time=workTime(c.l);
    const tnote=c.l<=5?'':c.l<=7?'≈5 подходов по 2 часа':c.l<=9?'≈12 подходов по 2 часа':'≈24 подхода, сюжетные условия';
    const cat=c.l<=2?'не нужен':c.l<=5?'I порядка':c.l<=7?'II порядка':c.l<=9?'III порядка':'IV порядка';
    // шансы одной проверки
    const p={n20:.05,hi:0,ok:0,un:0,fail:.05};
    for(let r=2;r<=19;r++){const x=r+bonus;
      if(x>=dc+5)p.hi+=.05;else if(x>=dc)p.ok+=.05;else if(x>=dc-4)p.un+=.05;else p.fail+=.05}
    return {dc,add,bonus,n,nwhy,time,tnote,cat,p};
  }

  function batchInfo(n,lvl,c,M,lab){
    if(!c){ if(lvl>=6)return {size:1,why:'зелья 6.6+ партиями не варятся',t:2};
      if(lvl>M)return {size:1,why:'выше мастерства — одной дозой (3.1)',t:2};
      const sz=potionBatch(M,lvl);return {size:sz,why:`партия зелий до ${sz} (6.2)`,t:2,batch:true}}
    const t=c.l<=2?2:4;
    if(c.l>=6)return {size:1,why:'VI+ — объём работы',t:0};
    if(!['eff','oilw','salve'].includes(c.k))return {size:1,why:'заряды, склянки и масла кары партиями не варятся',t};
    if(c.l>M)return {size:1,why:'выше мастерства — одной дозой',t};
    const sz=elixirBatch(M,c.l,lab);return {size:sz,why:`партия эликсиров до ${sz} (6.2)`,t,batch:true};
  }

  // Долгая варка: чистое вычисление следующего состояния, без часов и записи.
  function volumeIdle(v,now,week,month){const idle=now-v.last;return {weeks:Math.floor(idle/week),def:Math.max(0,Math.floor(idle/week)-1),ruined:idle>=month}}
  function volumeModifier(v,now,week,month){const d=v.def+volumeIdle(v,now,week,month).def;return Math.max(-2,Math.min(2,v.marks-d))}
  const d20ok=x=>Number.isInteger(x)&&x>=1&&x<=20;
  function volumeApproach(project,face,total,help,minus,now,week,month){
    const v={...project,log:[...project.log]};
    if(!d20ok(face)||(face===1&&!d20ok(minus))||(face!==1&&!Number.isInteger(total)))return null;
    if(volumeIdle(v,now,week,month).ruined||v.prog>=v.volume)return null; // испорчена или объём уже набран
    const dc=v.dc;let add=0,txt='';if(help&&face!==1)total+=2; // помощник: +2 к проверке подхода (Ж-96)
    if(face===20){add=2*total;v.marks++;txt='нат. 20: прогресс ×2, +1 метка'}
    else if(face===1){add=-minus;v.def++;txt=`нат. 1: −${minus} прогресса, +1 дефект`}
    else if(total>=dc+10){add=total;v.marks+=2;txt='успех на 10+: +2 метки'}
    else if(total>=dc+5){add=total;v.marks++;txt='успех на 5+: +1 метка'}
    else if(total>=dc){add=total;txt='успех'}
    else if(total>=dc-4){add=Math.floor(total/2);v.hitch++;txt='провал на 1–4: половина, +1 заминка'}
    else{add=0;v.def++;txt='провал на 5+: +1 дефект'}
    if(help&&face!==1)txt+=', помощник +2 к проверке';
    if(v.hitch>=3){v.hitch-=3;v.def++;txt+='; три заминки → дефект'}
    const idl=volumeIdle(v,now,week,month);if(idl.def){v.def+=idl.def;txt+=`; простой — +${idl.def} дефект`}
    v.prog=Math.max(0,v.prog+add);v.last=now;
    v.log.unshift({T:now,t:`к20 ${face}, итог ${total}: ${txt} (${add>=0?'+':''}${add})`});v.log=v.log.slice(0,12);
    return {project:v,text:txt};
  }
  // Отображённый проект должен оставаться тем же объектом и состоянием.
  // После undo/import, другого подхода или завершения старый обработчик
  // не вправе менять новый снимок или повторно выдавать предмет.
  function volumeActionBlock(projects,project,expected,phase,now,week,month){
    if(!projects.includes(project)||JSON.stringify(project)!==expected)
      return 'Состояние варки изменилось. Открой актуальную запись.';
    if(phase==='abandon')return '';
    if(volumeIdle(project,now,week,month).ruined)
      return 'Варка испорчена (месяц простоя).';
    const done=project.prog>=project.volume;
    if(phase==='approach')return done?'Объём уже набран.':'';
    if(phase==='finish')return done?'':'Объём ещё не набран.';
    throw new Error('Неизвестное действие долгой варки');
  }
  return {batchable,brew,batchInfo,d20ok,volumeIdle,volumeModifier,volumeApproach,volumeActionBlock};
}
