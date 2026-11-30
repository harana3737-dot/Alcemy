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
  return {batchable,brew,batchInfo};
}
