// Чистые боевые расчёты; без DOM, хранения, списания доз и бросков.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createCombatDomain}=require('./combat_domain.js');
const root=path.resolve(__dirname,'../..');
const tables=JSON.parse(fs.readFileSync(path.join(root,'scripts/rules.json'),'utf8')).tables;
const {healLvl,healMods,healRound,healingStep,sorceryTotal,sorceryChange,damageResult}=createCombatDomain({
 HEAL_R:tables.HEAL_ROUNDS,HEAL_F:tables.HEAL_ADD,HEAL_D:tables.HEAL_DICE});
assert.equal(healLvl('Зелье лечения 2.2'),2);
assert.equal(healLvl('Зелье 10.10 (нестабильное)'),10);
assert.equal(healLvl('Яд 2.2'),0);
assert.deepEqual(healMods('Крепкое + Сдвоенная + Слабое + Медленное'),{strong:true,twin:true,weak:true,slow:true});
assert.equal(healRound(4,0,{}),'1к6+1к4');
assert.equal(healRound(4,1,{}),'1к6');
assert.equal(healRound(5,0,{strong:true,weak:true}),'2к6+3 −2 (не ниже 1)');
let healingCases=0;
for(let lv=1;lv<=10;lv++)for(let i=0;i<=tables.HEAL_ROUNDS[lv];i++)for(let bits=0;bits<16;bits++){
 const md=Object.freeze(Object.fromEntries(['strong','twin','weak','slow'].map((k,j)=>[k,!!(bits&(1<<j))])));
 const h=Object.freeze({lv,i,md});
 for(const first of [true,false]){
  const expected=Math.min(tables.HEAL_ROUNDS[lv],i+(first&&md.twin?2:1));
  const next=healingStep(h,first);
  assert.equal(next.i,expected);
  assert.equal(next.out.length,expected-i);
  for(let j=0;j<next.out.length;j++)assert.equal(next.out[j],healRound(lv,i+j,md));
  healingCases++;
 }
}
// Снимок сессии 19 — исторический, а не новый источник максимумов.
const snap=JSON.parse(fs.readFileSync(path.join(root,'Источники/Сохранения/alcemy-save-2026-11-29-session19-material-history.json'),'utf8'));
const historical=snap.state.talis,original=JSON.stringify(historical);
const limits={hp:52,sp:5,meta:2};
assert.equal(sorceryTotal(historical),7);
assert.deepEqual(sorceryChange(historical,6,limits),{sp:0,meta:1});
assert.deepEqual(sorceryChange(historical,7,limits),{sp:0,meta:0});
assert.equal(sorceryChange(historical,8,limits),null);
assert.equal(sorceryChange(historical,1,limits,true),null);
assert.deepEqual(sorceryChange({sp:3,meta:0},4,limits,true),{sp:5,meta:2});
assert.equal(JSON.stringify(historical),original);
let poolCases=0;
for(let sp=0;sp<=5;sp++)for(let meta=0;meta<=2;meta++)for(const n of [-1,0,1,2,3,4,5,6,7,8,1.5]){
 const r=Object.freeze({sp,meta});
 for(const gain of [false,true]){
  const valid=Number.isSafeInteger(n)&&n>=0&&(gain?sp+meta+n<=7:n<=sp+meta);
  const out=sorceryChange(r,n,limits,gain);
  if(!valid)assert.equal(out,null);
  else{
   assert.equal(sorceryTotal(out),sp+meta+(gain?n:-n));
   assert.ok(out.sp>=0&&out.sp<=5&&out.meta>=0&&out.meta<=2);
   assert.equal(out.sp,gain?Math.min(5,sp+n):Math.max(0,sp-n));
  }
  poolCases++;
 }
}
let damageCases=0;
for(const hp of [0,1,10,52])for(const temp of [0,1,8,20])for(const concentration of ['','Паутина'])for(const n of [0,1,5,10,19,20,21,30,55,80]){
 const r=Object.freeze({hp,temp,concentration,lastDamage:0,dc:null});
 const {used,patch}=damageResult(r,n);
 assert.equal(used,Math.min(temp,n));assert.equal(patch.temp,Math.max(0,temp-n));
 assert.equal(patch.hp,Math.max(0,hp-Math.max(0,n-temp)));
 assert.equal(patch.dc,n&&concentration?Math.max(10,Math.floor(n/2)):null);
 assert.equal(patch.concentration,patch.hp===0?'':concentration);
 assert.equal(patch.lastDamage,n);
 damageCases++;
}
console.log('Бой: '+healingCases+' шагов лечения, '+poolCases+' операций общего пула, '+damageCases+' вариантов урона; исторический снимок не изменён.');
