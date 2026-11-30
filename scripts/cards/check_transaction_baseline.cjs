// Ручная диагностика TX-02/03/04/05. Условные адаптеры, не браузер и не серверная CAS.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'helper_tpl.html'),'utf8');
const tools=fs.readFileSync(path.join(__dirname,'table_tools.js'),'utf8');
const storage=fs.readFileSync(path.join(__dirname,'table_storage.js'),'utf8');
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
const cloud=between(storage,'const CLOUD_RESEARCH_PENDING=','async function checkCloudBase(');
const simulate=new Function('mode',actual+"\n  const id='formula-move-common',key='Эликсир Движения · обычная';\n  let ST={v:1,u:1,gold:20,hours:0,mat:{},knownRecipes:[]},UNDO=[],JBUSY=new Set(),localTabBlocked=false;\n  const initialTrack={name:'Движение',group:'recipe',current:2,target:3,cost:{type:'probe'},log:[]};\n  let saved=JSON.parse(JSON.stringify(initialTrack)),belt={s:JSON.stringify(ST),u:ST.u};\n  let fail='',serial=0,trackWrites=0,beltWrites=0;\n  const store={tracks:JSON.stringify({[id]:initialTrack}),belt:belt.s};\n  const localStorage={\n    setItem(k,v){\n      if(fail==='local-pair'&&k==='tracks')throw Error('pair refused');\n      if(fail==='mirror'&&k==='belt')throw Error('mirror refused');\n      if(fail==='intent'&&k===CLOUD_RESEARCH_PENDING)throw Error('intent refused');\n      store[k]=v;\n    },\n    removeItem(k){delete store[k]}\n  };\n  const ls={get:k=>store[k]??null,set(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}}};\n  const elements=new Map(),$=id=>{\n    if(!elements.has(id))elements.set(id,{hidden:true,open:false,showModal(){this.open=true},close(){this.open=false}});\n    return elements.get(id);\n  };\n  const document={body:{inert:false}};\n  const tidy=()=>{},save=()=>{},renderBelt=()=>{},renderJournal=()=>{},renderTrackViews=()=>{},jstat=()=>{},setSave=()=>{};\n  const researchAllowed=()=>true,spendProbe=()=>{ST.gold-=5;return '5'},addHours=h=>ST.hours+=h,probeHours=()=>2,logx=()=>{};\n  const uid=()=>String(++serial),basicResearchTarget=()=>null,recipeReferences={read:s=>s.knownRecipes,stamp:()=>{}};\n  const clone=x=>JSON.parse(JSON.stringify(x));\n  const snap=value=>({exists:true,data:()=>clone(value)});\n  const DOC=mode==='local'?null:{\n    get:async()=>snap(belt),\n    set:async value=>{beltWrites++;belt=clone(value);if(fail==='belt-after')throw Error('belt response lost')}\n  };\n  const JDB=DOC?{collection:()=>({doc:()=>({\n    get:async()=>snap(saved),\n    set:async row=>{\n      trackWrites++;\n      if(fail==='track-before')throw Error('track refused');\n      saved=clone(row);\n      if(fail==='track-after')throw Error('track response lost');\n    }\n  })})}:localDB();\n  let TR=[{id,...initialTrack}],cloudDirty=false,cloudBootConflict=false,saveT=null,cloudTail=Promise.resolve(),cloudBase=belt;\n  // CLOUD_FUNCTIONS\n  cloudAccount='test-account';\n  const markCloudSaved=()=>{cloudDirty=false};\n  const current=()=>DOC?saved:readLocalTracks()[id];\n  const state=()=>({gold:ST.gold,hours:ST.hours,known:ST.knownRecipes.includes(key)});\n  const status=()=>({state:state(),row:current().current,undo:UNDO.length,pending:!!cloudResearchRaw(),dialog:recoveryDialog.open,\n    remoteGold:JSON.parse(belt.s).gold,trackWrites,beltWrites});\n  const attempt=()=>probe({...current(),id},1,'успех');\n  const retry=async()=>{$('cloudResearchRetry').disabled=false;await $('cloudResearchRetry').onclick();return status()};\n  return (async()=>{\n    const initial=status();\n    if(mode==='local'){\n      fail='local-pair';const first=await attempt(),afterFailure=status();\n      fail='mirror';const second=await attempt(),afterRetry=status(),recovered=readLocalBelt();\n      return {initial,first,afterFailure,second,afterRetry,recovered:{gold:recovered.gold,hours:recovered.hours,known:recovered.knownRecipes.includes(key)}};\n    }\n    if(mode==='intent'){\n      fail='intent';const first=await attempt();return {initial,first,afterFailure:status()};\n    }\n    fail=mode==='track-before'?'track-before':'track-after';\n    const first=await attempt(),afterFailure=status();\n    if(mode==='conflict'){\n      belt={s:JSON.stringify({...ST,gold:99,u:2}),u:2};\n      fail='';return {initial,first,afterFailure,afterRetry:await retry()};\n    }\n    if(mode==='wrong-account'){\n      cloudAccount='other-account';fail='';return {initial,first,afterFailure,afterRetry:await retry()};\n    }\n    fail='belt-after';const afterBelt=await retry();\n    fail='mirror';const afterMirror=await retry();\n    fail='';const afterRetry=await retry();\n    const undo=await undoCloudResearch(UNDO.at(-1)),afterUndo=status();\n    return {initial,first,afterFailure,afterBelt,afterMirror,afterRetry,undo,afterUndo};\n  })();\n".replace('// CLOUD_FUNCTIONS',()=>cloud));
async function main(){
  const local=await simulate('local');
  assert.equal(local.first,false);assert.deepEqual(local.afterFailure,local.initial);
  assert.equal(local.second,true);assert.deepEqual(local.recovered,{gold:15,hours:2,known:true});
  assert.equal(local.afterRetry.row,3);assert.equal(local.afterRetry.undo,1);
  const intent=await simulate('intent');
  assert.equal(intent.first,false);assert.deepEqual(intent.afterFailure,intent.initial);
  for(const mode of ['track-before','track-after']){
    const x=await simulate(mode);
    assert.equal(x.first,false);assert.deepEqual(x.afterFailure.state,x.initial.state);
    assert.equal(x.afterFailure.pending,true);assert.equal(x.afterFailure.dialog,true);
    assert.equal(x.afterFailure.row,mode==='track-before'?2:3);
    assert.equal(x.afterFailure.remoteGold,20);
    for(const stage of [x.afterBelt,x.afterMirror]){
      assert.deepEqual(stage.state,x.initial.state);assert.equal(stage.pending,true);
      assert.equal(stage.remoteGold,15);assert.equal(stage.row,3);assert.equal(stage.beltWrites,1);
    }
    assert.deepEqual(x.afterRetry.state,{gold:15,hours:2,known:true});
    assert.equal(x.afterRetry.pending,false);assert.equal(x.afterRetry.dialog,false);assert.equal(x.afterRetry.undo,1);
    assert.equal(x.afterRetry.trackWrites,mode==='track-before'?2:1);assert.equal(x.afterRetry.beltWrites,1);
    assert.equal(x.undo,true);assert.deepEqual(x.afterUndo.state,x.initial.state);assert.equal(x.afterUndo.row,2);
    assert.equal(x.afterUndo.pending,false);assert.equal(x.afterUndo.undo,0);assert.equal(x.afterUndo.remoteGold,20);
  }
  for(const mode of ['conflict','wrong-account']){
    const x=await simulate(mode);
    assert.equal(x.afterRetry.pending,true);assert.equal(x.afterRetry.dialog,true);
    assert.deepEqual(x.afterRetry.state,x.initial.state);
    assert.equal(x.afterRetry.trackWrites,1);assert.equal(x.afterRetry.beltWrites,0);
    assert.equal(x.afterRetry.remoteGold,mode==='conflict'?99:20);
  }
  console.log('PASS: локальная пара, отказ intent, отказ/потерянный ответ трека, потерянный ответ ресурсов, отказ зеркала, повтор, undo, конфликт, другой аккаунт');
}
main().catch(error=>{console.error(error);process.exitCode=1});
