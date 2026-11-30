// Чистый предпросмотр ресурсов: не списывает предметы, не проверяет транзакции.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createMaterialDomain}=require('./material_domain.js');
const tables=JSON.parse(fs.readFileSync(path.join(__dirname,'../rules.json'),'utf8')).tables;
const {ORD,potKind,essParse,essParseAll,essMatch,planMaterialUse:plan}=createMaterialDomain(tables.ROM);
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
