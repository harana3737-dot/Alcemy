// Ручной диагностический репродуктор TX-02/03 до рефакторинга.
// Не включать в зелёный CI как доказательство атомарности: он показывает дефект.
// После выделения движка заменить адаптер реальным тестом его контракта.
const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'helper_tpl.html'),'utf8');
function between(a,b){
  const start=src.indexOf(a),end=src.indexOf(b,start);
  if(start<0||end<0)throw Error('Изменена граница диагностического адаптера: '+a);
  return src.slice(start,end);
}
const actual=between('let journalWrites=0, undoing=false;','function logx(')
  +between('let journalQueue=Promise.resolve();','function renderJournal()')
  +between('function probe(t,d,label,mult=1){','// натуральная 1 на пробе');
const simulate=new Function(actual+`
let ST={gold:20,hours:0,mat:{}},UNDO=[],JBUSY=new Set(),TR=[{id:'test',name:'test',current:0,target:3,cost:{type:'probe'}}],fail=true;
const el={hidden:true};const $=()=>el;const tidy=()=>{},save=()=>{},renderBelt=()=>{},renderJournal=()=>{},jstat=()=>{};
const researchAllowed=()=>true,spendProbe=()=>{ST.gold-=5;return '5';},addHours=h=>ST.hours+=h,probeHours=()=>2,logx=()=>{};
let saved={current:0,target:3};
const JDB={collection:()=>({doc:()=>({get:async()=>({exists:true,data:()=>saved}),update:async patch=>{if(fail)throw Error('test');Object.assign(saved,patch)}})})};
return (async()=>{const initial=JSON.stringify(ST);const first=await probe(TR[0],1,'успех');const afterFailure={gold:ST.gold,hours:ST.hours,current:saved.current,undoJournal:UNDO[0]?.journal.length??0};fail=false;const second=await probe(TR[0],1,'успех');return {initial:JSON.parse(initial),first,afterFailure,second,afterRetry:{gold:ST.gold,hours:ST.hours,current:saved.current},undoActions:UNDO.length}})();
`);
simulate().then(result=>{
  console.log(JSON.stringify(result,null,2));
  // Цель для стратегии rollback+retry: 20→20→15 зм, 0→0→2 ч, 0→0→1 отметок.
  // Стратегия восстановления pending-операции может иметь иное промежуточное
  // состояние, но тот же итог без двойного расхода; этот адаптер её не проверяет.
  const ok=result.afterRetry.gold===15&&result.afterRetry.hours===2&&result.afterRetry.current===1;
  console.log(ok?'Итог без двойного расхода (проверить полноценным тестом)':'Воспроизведён двойной расход при повторе после ошибки');
  if(!ok)process.exitCode=1;
}).catch(error=>{console.error(error);process.exitCode=1});
