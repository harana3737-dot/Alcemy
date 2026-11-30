// Ручная диагностика локальной и облачной ветвей TX-02/03/04.
// Не входит в зелёный CI: облачный разрыв пока ожидаемо приводит к exitCode=1.
// Извлекает действующие функции; адаптеры хранилищ и стоимости условны, не браузер.
const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'helper_tpl.html'),'utf8');
const tools=fs.readFileSync(path.join(__dirname,'table_tools.js'),'utf8');
function between(source,a,b){
  const start=source.indexOf(a),end=source.indexOf(b,start);
  if(start<0||end<0)throw Error('Изменена граница диагностического адаптера: '+a);
  return source.slice(start,end);
}
const actual=between(src,'let journalWrites=0, undoing=false;','function logx(')
  +between(src,'function readLocalTracks(){','const JG=')
  +between(src,'let journalQueue=Promise.resolve();','function addPractice(')
  +between(src,'function commitLocalProgress(','// натуральная 1 на пробе')
  +between(tools,'const formulaResearchKeys=new Map(','function researchBlock(');
const simulate=new Function('mode',actual+`
const id='formula-move-common',key='Эликсир Движения · обычная';
let ST={v:1,u:1,gold:20,hours:0,mat:{},knownRecipes:[]},UNDO=[],JBUSY=new Set(),localTabBlocked=false;
let fail=true,failMirror=false;
const initialTrack={name:'Движение',group:'recipe',current:2,target:3,cost:{type:'probe'},log:[]};
let saved={...initialTrack};
const store={tracks:JSON.stringify({[id]:initialTrack}),belt:JSON.stringify(ST)};
const localStorage={setItem(k,v){if(fail&&k==='tracks')throw Error('test storage refusal');if(failMirror&&k==='belt')throw Error('test mirror refusal');store[k]=v}};
const ls={get:k=>store[k]};
const el={hidden:true},$=()=>el;
const tidy=()=>{},save=()=>{},renderBelt=()=>{},renderJournal=()=>{},jstat=()=>{},setSave=()=>{};
const researchAllowed=()=>true,spendProbe=()=>{ST.gold-=5;return '5';},addHours=h=>ST.hours+=h,probeHours=()=>2,logx=()=>{};
const basicResearchTarget=()=>null,recipeReferences={read:s=>s.knownRecipes,stamp:()=>{}};
const DOC=mode==='cloud'?{}:null;
const JDB=DOC?{collection:()=>({doc:()=>({get:async()=>({exists:true,data:()=>saved}),update:async patch=>{if(fail)throw Error('test journal refusal');saved={...saved,...patch}}})})}:localDB();
const current=()=>DOC?saved:readLocalTracks()[id];
const snapshot=()=>({gold:ST.gold,hours:ST.hours,current:current().current,done:!!current().done,known:ST.knownRecipes.includes(key),undo:UNDO.length});
return (async()=>{
 const initial=snapshot();
 const first=await probe({...current(),id},1,'успех');
 const afterFailure=snapshot();
 fail=false;failMirror=!DOC;
 const second=await probe({...current(),id},1,'успех');
 const afterRetry=snapshot();
 const recovered=DOC?null:readLocalBelt();
 return {mode,initial,first,afterFailure,second,afterRetry,recovered:recovered&&{gold:recovered.gold,hours:recovered.hours,known:recovered.knownRecipes.includes(key)}};
})();
`);
async function main(){
 const local=await simulate('local'),cloud=await simulate('cloud');
 console.log(JSON.stringify({local,cloud},null,2));
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const expected={gold:15,hours:2,current:3,done:true,known:true,undo:1};
 const localOK=local.first===false&&local.second===true&&eq(local.initial,local.afterFailure)&&eq(local.afterRetry,expected)&&eq(local.recovered,{gold:15,hours:2,known:true});
 const cloudOK=cloud.first===false&&cloud.second===true&&eq(cloud.initial,cloud.afterFailure)&&eq(cloud.afterRetry,expected);
 console.log('Локальная проба, знание и восстановление зеркала: '+(localOK?'OK':'FAIL'));
 console.log('Облачная проба, повтор и знание: '+(cloudOK?'OK':'FAIL'));
 if(!localOK||!cloudOK)process.exitCode=1;
}
main().catch(error=>{console.error(error);process.exitCode=1});
