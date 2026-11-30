// Чистые расчёты эффекта без DOM и записи состояния.
const assert=require('node:assert/strict');
const {createEffectDomain}=require('./effect_domain.js');
const {flaskProfile,flaskNote,checkCombo,toxLive,durMin,endOf,isActive,toxVars}=createEffectDomain();
const eff={n:'Паук',k:'eff',d:'10 минут',t:'1',a:true};
const charge={n:'Щит',k:'rea',d:'до начала хода',t:'2',cc:true};
const variant={n:'Дыхание',k:'eff',d:'1 час',t:'2; вариант «задержать» — 1'};
assert.deepEqual(toxVars(variant),[{v:'основной',t:2},{v:'задержать',t:1}]);
assert.deepEqual(flaskProfile(variant,{heavy:true},1),{variant:'задержать',tox:2,duration:60,uses:1,clean:false});
assert.equal(durMin('1к4 часа'),240);assert.equal(durMin('мгновенно'),0);
assert.equal(durMin('сутки'),1440);assert.equal(durMin('до конца хода'),1);
assert.equal(flaskProfile({...eff,d:'8 часов'},{long:true}).duration,540);
assert.equal(flaskProfile({...eff,d:'24 часа'},{dbl:true}).duration,1920);
assert.equal(flaskProfile(eff,{long:true,short:true}).duration,8);
assert.deepEqual(flaskProfile(charge,{lwin:true,twin:true,clean:true}),{variant:'основной',tox:2,duration:240,uses:2,clean:false});
assert.equal(flaskProfile(charge,{lwin:true,short:true}).duration,10);
assert.deepEqual(flaskNote('Чистый + Долгое действие + дефект: Тяжёлое + неизвестное'),{clean:true,long:true,heavy:true});
const cards=[eff,charge,variant],byName=n=>cards.find(c=>c.n===n);
const base={tox:7,limit:8,alchemy:['Старый эффект'],names:['Паук'],concentration:'Туман'};
const items=[{n:'Паук',q:2},{n:'Щит',q:1},{n:'Дыхание',q:1,variant:1}];
const before=JSON.stringify({cards,base,items});
const combo=checkCombo(items,base,byName);
assert.equal(combo.added,5);assert.equal(combo.total,12);assert.equal(combo.excess,4);
for(const pattern of [/одноимённые/,/Алхимическая концентрация/,/Обычная концентрация/,/СЛ 18/,/1 истощение/])assert.ok(combo.warnings.some(w=>pattern.test(w)),pattern);
assert.equal(JSON.stringify({cards,base,items}),before);
assert.ok(checkCombo([{n:'Паук',other:['Сильная привязка','Крепкая привязка']}],base,byName).warnings.some(w=>w.includes('вместе они не складываются')));
assert.equal(checkCombo([{n:'Нет такой карточки'}],base,byName).rows.length,0);
const already=checkCombo([],{tox:9,limit:8},byName);
assert.equal(already.excess,1);assert.ok(already.warnings[0].includes('план не добавляет'));
const e={k:'eff',t0:0,dur:30,tox:2};
const ctx=(now,rests=[],shortBreaks=[],lastLongRest=-1)=>({now,rests,shortBreaks,lastLongRest});
assert.equal(endOf({...e,stopped:20}),20);assert.equal(isActive(e,30),false);
assert.equal(toxLive(e,ctx(20,[10])),2);
assert.equal(toxLive(e,ctx(30,[10])),0);
assert.equal(toxLive(e,ctx(30,[],[30])),2);
assert.equal(toxLive({...e,clean:true},ctx(30,[],[30])),0);
assert.equal(toxLive(e,ctx(30,[],[],20)),2);
assert.equal(toxLive(e,ctx(30,[],[],30)),0);
const ch={k:'chg',t0:0,win:30,tox:2};
assert.equal(toxLive(ch,ctx(30,[10])),2);assert.equal(toxLive(ch,ctx(30,[30])),0);
assert.equal(toxLive({...ch,stopped:10},ctx(20,[15])),0);
let cases=0;
for(const c of cards)for(const d of ['мгновенно','до конца хода','сутки','1к4 часа','1 минута','10 минут','8 часов','24 часа']){
  for(let bits=0;bits<128;bits++)for(const v of [-1,0,1,3]){
    const mods=Object.freeze(Object.fromEntries(['short','lwin','long','dbl','heavy','twin','clean'].map((k,i)=>[k,!!(bits&(1<<i))])));
    const card=Object.freeze({...c,d}),p=flaskProfile(card,mods,v);
    const charge=card.k==='rea'||card.k==='chg',duration=durMin(d);
    assert.ok(p.duration>=0);
    assert.equal(p.uses,charge&&mods.twin?2:1);
    assert.equal(p.clean,!charge&&mods.clean);
    if(charge)assert.equal(p.duration,mods.short?10:mods.lwin?240:60);
    else if(!mods.long&&!mods.dbl&&!mods.short)assert.equal(p.duration,duration);
    assert.equal(p.tox,toxVars(card)[Math.max(0,Math.min(toxVars(card).length-1,v))].t+(mods.heavy?1:0));
    cases++;
  }
}
console.log('Эффекты: '+cases+' комбинаций флакона и целевые проверки концентраций, передозировки и отдыха.');
