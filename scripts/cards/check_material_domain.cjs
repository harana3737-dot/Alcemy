// Чистый предпросмотр ресурсов: не списывает предметы, не проверяет транзакции.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createMaterialDomain}=require('./material_domain.js');
const tables=JSON.parse(fs.readFileSync(path.join(__dirname,'../rules.json'),'utf8')).tables;
const {ORD,potKind,essParse,essParseAll,essMatch,planMaterialUse:plan,allocateEssences,reviewMaterialUse,planProbeUse,inkMaterialPlan,antidoteMaterialPlan,reviewSpecialMaterialUse,catalystOutcome,reviewRefinement,refinementOutcome,sameRefinedStock}=createMaterialDomain(tables.ROM);
const result=(n20=0,hi=0,ok=0,un=0,fl=0)=>({n20,hi,ok,un,fl});
const card={n:'Паук',l:2,k:'eff',e:'Движение II',b:'лечебная',p:'25'};
assert.equal(plan('Паук',2,card,result(),0),null);
assert.deepEqual(plan('Паук',2,card,result(0,0,1),0),
  {att:1,kind:'heal',saved:0,byValue:false,lvl:2,herbs:{l:2,q:2},ess:[{type:'Движение',l:2,q:1}]});
const first=plan('Паук',2,card,result(1,1,1,1,1),2);
assert.equal(first.herbs.q,6);assert.equal(first.ess[0].q,5);assert.equal(first.saved,2);
assert.equal(plan('Паук',2,card,result(0,1),10).herbs.q,0);
const special={...card,l:3,k:'fl',p:'90',b:'ядовитая',e:'Тело III + Стихия: огонь',
  cm:{k:'пыль',t:'Алмазная пыль',gp:25,use:true}};
const p=plan('Склянка',3,special,result(1,1,1,1,1),2);
assert.deepEqual(p,{att:5,kind:'poison',saved:2,byValue:true,lvl:3,value:120,
  ess:[{type:'Тело',l:3,q:5},{type:'Стихия: огонь',l:3,q:5}],cat:{o:1,q:5},
  cm:{k:'пыль',t:'Алмазная пыль',gp:25,use:true,q:5}});
assert.deepEqual(essParse({e:'Разум II',l:3}),{type:'Разум',l:2});
assert.deepEqual(essParse({e:'Движение',l:2}),{type:'Движение',l:2});
assert.deepEqual(essParseAll({e:'Покров II + Смерть/душа',l:3}),[{type:'Покров',l:2},{type:'Смерть/душа',l:2}]);
assert.equal(essMatch({types:['Покров','Смерть/душа'],held:true},'Покров'),false);
assert.equal(essMatch({types:['Покров','Смерть/душа']},'Покров'),true);
assert.equal(essMatch({types:['Разум']},'Движение'),false);
assert.equal(essMatch({types:['Стихия']},'Стихия: огонь'),true);
assert.equal(potKind('Яд 2.2'),'poison');assert.equal(potKind('Зелье лечения 2.2'),'heal');
assert.equal(potKind('Зелье 2.2'),'potion');
for(let l=1;l<=10;l++)assert.equal(ORD(l),tables.CAT_ORDER_BY_LEVEL[l]);
let cases=0;
for(let l=1;l<=10;l++)for(const k of ['eff','chg','rea','fl','psn','oilw','salve','oils','basic']){
  for(const b of ['лечебная','ядовитая'])for(let att=1;att<=10;att++)for(let savings=0;savings<=att+1;savings++){
    const c=Object.freeze({...card,l,k,b,p:'90',e:'Тело '+tables.ROM[l]});
    const dice=Object.freeze(result(0,0,att)),r=plan('пример',l,c,dice,savings);
    const saved=Math.min(att,savings),byValue=['chg','rea','fl','psn','oils'].includes(k);
    assert.equal(r.att,att);assert.equal(r.saved,saved);assert.equal(r.kind,b==='ядовитая'?'poison':'heal');
    assert.equal(r.byValue,byValue);
    if(byValue)assert.equal(r.value,(att-saved/2)*30);
    else assert.deepEqual(r.herbs,{l,q:(att-saved)*l});
    assert.deepEqual(r.ess,[{type:'Тело',l,q:att}]);
    assert.deepEqual(r.cat,l>=3?{o:ORD(l),q:att}:undefined);
    cases++;
  }
}
console.log('Материалы: '+cases+' комбинаций потребности и целевые примеры; списание не проверено.');

// Независимый перебор целых порций на малых графах: проверяем максимум,
// а не конкретное распределение, поскольку допустимых решений может быть много.
function brute(needs,stock){
  const units=stock.flatMap(e=>Array.from({length:e.q},()=>e));
  const left=needs.map(n=>n.q);
  function visit(i){
    if(i===units.length)return 0;
    let best=visit(i+1);
    for(let j=0;j<needs.length;j++)if(left[j]&&essMatch(units[i],needs[j].type)&&units[i].l>=needs[j].l){
      left[j]--;best=Math.max(best,1+visit(i+1));left[j]++;
    }
    return best;
  }
  return visit(0);
}
function verify(needs,stock,now){
  const before=JSON.stringify({needs,stock});
  const r=allocateEssences(needs,stock,now);
  assert.equal(JSON.stringify({needs,stock}),before);
  const sum=(xs)=>xs.reduce((s,x)=>s+x.q,0);
  for(const e of stock)assert.ok(sum(r.allocations.filter(a=>a.stock_id===e.id))<=e.q+1e-8);
  for(let i=0;i<needs.length;i++){
    const a=r.allocations.filter(a=>a.need_index===i);
    for(const x of a){
      const e=stock.find(e=>e.id===x.stock_id);
      assert.ok(essMatch(e,needs[i].type)&&e.l>=needs[i].l&&(e.exp==null||e.exp>now));
    }
    assert.ok(Math.abs(sum(a)+sum(r.deficits.filter(x=>x.need_index===i))-needs[i].q)<1e-8);
  }
  assert.equal(r.ready,r.deficits.length===0);
  return r;
}
const needs=[{type:'Тело',l:2,q:2},{type:'Разум',l:2,q:2}];
const shared={id:'shared',types:['Тело','Разум'],l:2,q:2};
const body={id:'body',types:['Тело','Покров'],l:3,q:2};
const mind={id:'mind',types:['Разум'],l:2,q:1};
assert.equal(verify(needs,[shared,body,mind],0).ready,true);
assert.equal(verify(needs,[shared],0).deficits.reduce((s,x)=>s+x.q,0),2);
assert.equal(verify(needs,[shared,{...body,held:true},{...mind,exp:0}],0).ready,false);
assert.equal(verify([{type:'Разум',l:2,q:.75}],[{...mind,q:.5},{...shared,q:.25}],0).ready,true);
assert.equal(verify([{type:'Тело',l:3,q:1}],[shared],0).ready,false);
assert.throws(()=>allocateEssences(needs,[shared,shared],0),/Неоднозначный/);
assert.throws(()=>allocateEssences(needs,[{...shared,q:-1}],0),/Неоднозначный/);
assert.deepEqual(allocateEssences([],[],0),{allocations:[],deficits:[],ready:true});
let graphs=0;
const types=['Тело','Разум','Покров'];
for(let a=1;a<8;a++)for(let b=1;b<8;b++)for(let c=1;c<8;c++){
  const stock=[a,b,c].map((mask,i)=>({id:String(i),types:types.filter((_,k)=>mask&(1<<k)),l:i===2?3:2,q:i===0?2:1}));
  for(let bits=0;bits<8;bits++){
    const need=types.map((type,i)=>({type,l:bits&(1<<i)?3:2,q:1+(i===0?1:0)}));
    const r=verify(need,stock,0);
    assert.equal(r.allocations.reduce((s,x)=>s+x.q,0),brute(need,stock));
    graphs++;
  }
}
console.log('Распределение эссенций: '+graphs+' графов сравнены с полным перебором; целевые случаи общего остатка, срока, held и дробных порций.');

// Проверяется именно выбранный пользователем запас, не возможная замена.
const useConfig={herbPrices:[0,1,2,3,4],catStable:5,instabilityCount:3};
const usePlan={att:1,kind:'heal',lvl:2,herbs:{l:2,q:2},ess:[{type:'Тело',l:2,q:1},{type:'Разум',l:2,q:1}]};
const useStock={herbs:[{k:'heal',l:2,q:2}],ess:[{...shared,n:'Общий',q:1},{...mind,n:'Разум'}],cat:[],other:[],gold:0};
const review=(p,m,selection,now=0)=>reviewMaterialUse(p,m,selection,now,useConfig);
const pristine=JSON.stringify(useStock);
const both=review(usePlan,useStock,{essIds:['shared','mind']});
assert.equal(both.ready,true);assert.equal(both.essenceDebits.length,2);
const duplicate=review(usePlan,useStock,{essIds:['shared','shared']});
assert.equal(duplicate.ready,false);assert.equal(duplicate.issues[0].code,'essence_short');
assert.deepEqual(duplicate.essenceDebits,[{need_index:0,stock_id:'shared',q:1}]);
assert.equal(review(usePlan,useStock,{essIds:['mind','mind']}).issues[0].code,'essence_ineligible');
assert.equal(review(usePlan,useStock,{essIds:['','mind']}).issues[0].code,'essence_unselected');
assert.equal(review(usePlan,useStock,{essIds:['missing','mind']}).issues[0].code,'essence_unknown');
assert.equal(review(usePlan,{...useStock,ess:[{...useStock.ess[0],held:true},useStock.ess[1]]},{essIds:['shared','mind']}).issues[0].code,'essence_ineligible');
const expired=review(usePlan,{...useStock,ess:[{...useStock.ess[0],exp:10},useStock.ess[1]]},{essIds:['shared','mind']},10);
assert.equal(expired.issues[0].code,'essence_expired');assert.equal(expired.essenceDebits.length,1);
assert.equal(review(usePlan,{...useStock,ess:[...useStock.ess,useStock.ess[0]]},{essIds:['shared','mind']}).issues[0].code,'essence_unknown');
assert.equal(JSON.stringify(useStock),pristine);
assert.equal(review(usePlan,{...useStock,herbs:[]},{essIds:['shared','mind']}).issues[0].code,'herbs_count');
const valuePlan={kind:'heal',lvl:1,value:4};
const legacyStock={...useStock,herbs:[],pool:{heal:4}};
assert.equal(review(valuePlan,legacyStock,{}).ready,true);
assert.equal(review({...valuePlan,lvl:2},legacyStock,{}).issues[0].code,'herbs_value');
assert.equal(legacyStock.pools,undefined);assert.equal(legacyStock.pool.heal,4);
const catPlan={cat:{o:1,q:2}},catStock={...useStock,cat:[{id:'cat',o:1,used:6}]};
assert.equal(review(catPlan,catStock,{catId:'cat'}).ready,true);
assert.equal(review({cat:{o:1,q:3}},catStock,{catId:'cat'}).issues[0].code,'catalyst_short');
assert.equal(review(catPlan,catStock,{catId:''}).issues[0].code,'catalyst_unselected');
const cm={k:'пыль',t:'Алмазная пыль',gp:25,use:true,q:2};
const cmStock={...useStock,other:[{n:'Алмазная пыль',q:1}],gold:50};
assert.equal(review({cm},cmStock,{componentMode:'other'}).issues[0].code,'component_short');
assert.equal(review({cm},cmStock,{componentMode:'gold'}).ready,true);
assert.equal(review({cm},{...cmStock,gold:49},{componentMode:'gold'}).issues[0].code,'gold_short');
assert.equal(review({cm},cmStock,{}).issues[0].code,'component_unselected');
assert.equal(review({cm:{...cm,use:false}},cmStock,{}).ready,true);
assert.equal(review({cm:{...cm,use:false}},useStock,{}).issues[0].code,'tool_missing');
console.log('Проверка выбранного расхода: общий остаток, ручной выбор, срок, held, травы, катализатор, компоненты и монеты.');

// Исследование: один план для предупреждения и фактического расхода.
const researchMat={herbs:[{k:'heal',l:2,q:1},{k:'poison',l:2,q:2}],ess:[
 {id:'common',n:'Общая',types:['Тело','Разум'],l:2,q:1},
 {id:'mind',n:'Разум',types:['Разум'],l:2,q:1}],
 gold:9,reagents:3};
const researchCost={type:'probe',k:'heal',l:2,herbs:.5,ess:{type:'Тело',l:2},ess2:{type:'Разум',l:2},gold:5};
const research=(c,m,mult=1,now=0)=>planProbeUse(c,m,mult,now,tables.HERB);
const frozenResearch=JSON.stringify(researchMat);
const normal=research(researchCost,researchMat);
assert.deepEqual(normal.issues,[]);
assert.deepEqual(normal.herbDebits,[{mode:'count',kind:'heal',l:2,q:.5}]);
assert.equal(normal.essenceDebits.reduce((s,x)=>s+x.q,0),2);
assert.equal(normal.reagents,3);assert.equal(normal.gold,2);
assert.equal(JSON.stringify(researchMat),frozenResearch);
const twice=research(researchCost,researchMat,2);
assert.equal(twice.herbDebits[0].q,1);assert.equal(twice.essenceDebits.length,0);
assert.ok(twice.issues.some(x=>x.includes('Не хватает эссенции')));
assert.equal(twice.reagents,3);assert.equal(twice.gold,7);
assert.equal(research(researchCost,{...researchMat,ess:[researchMat.ess[0]]}).essenceDebits.length,0);
assert.equal(research(researchCost,{...researchMat,ess:[{...researchMat.ess[0],held:true},researchMat.ess[1]]}).essenceDebits.length,0);
assert.equal(research(researchCost,{...researchMat,ess:[{...researchMat.ess[0],exp:10},researchMat.ess[1]]},1,10).essenceDebits.length,0);
const missingMoney=research(researchCost,{...researchMat,gold:1});
assert.ok(missingMoney.issues.some(x=>x.includes('реактивов')));assert.equal(missingMoney.gold,0);assert.equal(missingMoney.reagents,0);
const noCost={issues:[],herbDebits:[],essenceDebits:[],reagents:0,gold:0};
assert.deepEqual(research(researchCost,researchMat,0),noCost);
assert.deepEqual(research({type:'stage',gold:100},researchMat),noCost);
assert.deepEqual(research(null,researchMat),noCost);
const combined=research({type:'probe',k:'heal',l:2,herbs:1,hv:tables.HERB[2]},researchMat);
assert.equal(combined.herbDebits.length,1);assert.ok(combined.issues.some(x=>x.includes('Не хватает трав на')));
const pooled=research({type:'herbval',k:'any',value:5},{...researchMat,herbs:[],pool:{heal:2,poison:3}});
assert.deepEqual(pooled.issues,[]);assert.deepEqual(pooled.herbDebits,[{mode:'value',kind:'any',l:1,q:5}]);
const split=research({...researchCost,ess2:undefined},{...researchMat,ess:[
 {id:'a',types:['Тело'],l:2,q:1},{id:'b',types:['Тело'],l:2,q:1}]},2);
assert.equal(split.essenceDebits.length,2);assert.equal(split.essenceDebits.reduce((s,x)=>s+x.q,0),2);
const preference=research({...researchCost,ess2:undefined},{...researchMat,ess:[
 {id:'higher',types:['Тело'],l:3,q:1},{id:'lower',types:['Тело','Разум'],l:2,q:1}]});
assert.equal(preference.essenceDebits[0].stock_id,'lower');
console.log('Исследования: целевые сценарии обычного и двойного расхода, общих остатков, сроков, трав, реактивов и монет.');

// Специальные формы: матрица двух видов трав, выбранная эссенция и катализатор.
const specialConfig={herbPrices:tables.HERB,catStable:tables.CAT_STABLE,instabilityCount:5};
const checkSpecial=(p,m,choice,now=0)=>reviewSpecialMaterialUse(p,m,choice,now,specialConfig);
let specialCases=0;
for(let l=0;l<=9;l++){
  const p=inkMaterialPlan(l,tables.INK_PRICES[l]),expectedOrder=ORD(Math.max(1,l));
  assert.equal(p.lvl,Math.max(1,l));assert.equal(p.value,tables.INK_PRICES[l]/6);
  assert.equal(p.ess.q,l===0?.5:1);assert.deepEqual(p.cat,expectedOrder?{o:expectedOrder,q:1}:null);
  const m={herbs:[],pools:['heal','poison'].map(k=>({k,min:p.lvl,v:p.value})),
    ess:[{id:'ess',n:'Эссенция',types:['Разум'],l:p.lvl,q:p.ess.q}],
    cat:expectedOrder?[{id:'cat',o:expectedOrder,used:0}]:[],other:[],gold:0};
  const before=JSON.stringify(m),r=checkSpecial(p,m,{essId:'ess',catId:'cat'});
  assert.equal(r.ready,true);assert.equal(r.essType,'Разум');
  assert.equal(r.essenceDebits[0].q,p.ess.q);assert.equal(r.herbDebits.length,2);
  assert.equal(r.catDebit?.q,expectedOrder?1:undefined);assert.equal(JSON.stringify(m),before);
  for(const item of [{...m.ess[0],q:p.ess.q/2},{...m.ess[0],held:true},{...m.ess[0],exp:0},{...m.ess[0],l:p.lvl-1}]){
    const bad=checkSpecial(p,{...m,ess:[item]},{essId:'ess',catId:'cat'});
    assert.equal(bad.ready,false);assert.equal(bad.essenceDebits.length,0);assert.equal(bad.essType,'');
  }
  assert.equal(checkSpecial(p,{...m,pools:[m.pools[0]]},{essId:'ess',catId:'cat'}).herbDebits.length,1);
  if(expectedOrder){
    const exhausted=checkSpecial(p,{...m,cat:[{id:'cat',o:expectedOrder,used:tables.CAT_STABLE+5}]},{essId:'ess',catId:'cat'});
    assert.equal(exhausted.ready,false);assert.equal(exhausted.catDebit,null);
  }
  specialCases++;
}
for(const a of [{m:4,o:1,p:50},{m:6,o:2,p:250},{m:8,o:3,p:1500},{m:10,o:4,p:4000}]){
  for(const save of [false,true]){
    const p=antidoteMaterialPlan(a,save);
    assert.equal(p.value,a.p/6/(save?2:1));assert.equal(p.ess,null);
    const m={herbs:[],pools:['heal','poison'].map(k=>({k,min:a.m,v:p.value})),ess:[],
      cat:[{id:'cat',o:a.o,used:0}],other:[]};
    const r=checkSpecial(p,m,{catId:'cat'});
    assert.equal(r.ready,true);assert.deepEqual(r.essenceDebits,[]);assert.equal(r.essType,'');
    assert.equal(r.catDebit.q,1);assert.equal(r.herbDebits[0].q,p.value);
    assert.equal(checkSpecial(p,{...m,cat:[{id:'cat',o:0,used:0}]},{catId:'cat'}).catDebit,null);
    specialCases++;
  }
}
console.log('Специальные формы: '+specialCases+' базовых конфигураций и проверки недостатка, срока, held, уровня и катализатора.');

// Изготовление и переработка: результат броска вводится, а не генерируется.
let catalystCases=0;
for(let o=1;o<=4;o++)for(const r of ['n20','hi','ok','un','fl','n1']){
  const p=catalystOutcome(o,r,tables.CAT_STABLE,5),stable={n20:7,hi:6,ok:5,un:4}[r];
  assert.equal(p.mishap,r==='n1');
  if(stable!==undefined){assert.equal(p.item.o,o);assert.equal(p.item.used,0);assert.equal(p.item.stable,stable);assert.equal(p.total,stable+5)}
  else{assert.equal(p.item,null);assert.equal(p.total,0)}
  catalystCases++;
}
assert.throws(()=>catalystOutcome(0,'ok',5,5),/Некорректный/);
assert.throws(()=>catalystOutcome(1,'unknown',5,5),/Некорректный/);
let refiningCases=0;
for(let l=1;l<=10;l++)for(const st of ['fresh','bad'])for(const q of [.25,.5,1,2.5])for(const r of ['n20','hi','ok','un','fl','n1']){
  const e={id:'raw',n:'Трофей',types:['Разум'],l,q,st};
  const before=JSON.stringify(e),review=reviewRefinement([e],'raw',1000);
  assert.equal(review.ready,true);
  const p=refinementOutcome(review,r,1060);
  const expected=r==='ok'?'stable':['hi','n20'].includes(r)?'good':r==='un'&&st==='fresh'?'bad':null;
  assert.equal(p.st,expected);assert.equal(p.amount,Math.min(q,1));
  assert.equal(p.exp,expected?1060+({n20:60,hi:30,ok:30,un:1}[r])*1440:null);
  assert.equal(p.repeat,st==='bad');assert.equal(p.mishap,r==='n1');assert.equal(JSON.stringify(e),before);
  refiningCases++;
}
const raw={id:'r',q:1,n:'Трофей',types:['Разум'],l:2,st:'fresh',exp:100};
assert.equal(reviewRefinement([raw],'r',99).ready,true);
assert.equal(reviewRefinement([raw],'r',100).ready,false);
assert.equal(reviewRefinement([raw],'r',100,true).ready,true);
assert.equal(reviewRefinement([{...raw,held:true}],'r',100,true).ready,false);
assert.equal(reviewRefinement([{...raw,st:'stable'}],'r',99).ready,false);
assert.equal(reviewRefinement([{...raw,q:0}],'r',99).ready,false);
assert.equal(reviewRefinement([raw,raw],'r',99).ready,false);
assert.equal(reviewRefinement([],'r',99).ready,false);
const refined={...raw,st:'good',note:'переработана'};
assert.equal(sameRefinedStock(refined,{...refined,id:'x'}),true);
assert.equal(sameRefinedStock(refined,{...refined,held:true}),false);
assert.equal(sameRefinedStock(refined,{...refined,note:'другая история'}),false);
assert.equal(sameRefinedStock(refined,{...refined,types:['Тело']}),false);
console.log('Изготовление и переработка: '+catalystCases+' результатов катализатора, '+refiningCases+' результатов переработки; срок, повторная попытка, дроби и удержание.');
