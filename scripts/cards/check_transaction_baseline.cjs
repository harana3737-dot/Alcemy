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
const simulate=new Function('mode',actual+String.raw`
  const id='formula-move-common',key='Эликсир Движения · обычная';
  let ST={v:1,u:1,gold:20,hours:0,mat:{},knownRecipes:[]},UNDO=[],JBUSY=new Set(),localTabBlocked=false;
  const initialTrack={name:'Движение',group:'recipe',current:2,target:3,cost:{type:'probe'},log:[]};
  let saved=JSON.parse(JSON.stringify(initialTrack)),belt={s:JSON.stringify(ST),u:ST.u};
  let fail='',serial=0,trackWrites=0,beltWrites=0;
  const store={tracks:JSON.stringify({[id]:initialTrack}),belt:belt.s};
  const localStorage={
    setItem(k,v){
      if(fail==='local-pair'&&k==='tracks')throw Error('pair refused');
      if(fail==='mirror'&&k==='belt')throw Error('mirror refused');
      if(fail==='intent'&&k===CLOUD_RESEARCH_PENDING)throw Error('intent refused');
      store[k]=v;
    },
    removeItem(k){delete store[k]}
  };
  const ls={get:k=>store[k]??null,set(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}}};
  const elements=new Map(),$=id=>{
    if(!elements.has(id))elements.set(id,{hidden:true,open:false,showModal(){this.open=true},close(){this.open=false}});
    return elements.get(id);
  };
  const document={body:{inert:false}};
  const tidy=()=>{},save=()=>{},renderBelt=()=>{},renderJournal=()=>{},renderTrackViews=()=>{},jstat=()=>{},setSave=()=>{};
  const researchAllowed=()=>true,spendProbe=()=>{ST.gold-=5;return '5'},addHours=h=>ST.hours+=h,probeHours=()=>2,logx=()=>{};
  const uid=()=>String(++serial),basicResearchTarget=()=>null,recipeReferences={read:s=>s.knownRecipes,setKnown:(s,k,on)=>{s.knownRecipes=s.knownRecipes.filter(x=>x!==k);if(on)s.knownRecipes.push(k)}};
  const clone=x=>JSON.parse(JSON.stringify(x));
  const snap=value=>({exists:true,data:()=>clone(value)});
  const DOC=mode==='local'?null:{
    get:async()=>snap(belt),
    set:async value=>{beltWrites++;belt=clone(value);if(fail==='belt-after')throw Error('belt response lost')}
  };
  const JDB=DOC?{collection:()=>({doc:()=>({
    get:async()=>snap(saved),
    set:async row=>{
      trackWrites++;
      if(fail==='track-before')throw Error('track refused');
      saved=clone(row);
      if(fail==='track-after')throw Error('track response lost');
    }
  })})}:localDB();
  let TR=[{id,...initialTrack}],cloudDirty=false,cloudBootConflict=false,saveT=null,cloudTail=Promise.resolve(),cloudBase=belt;
  // CLOUD_FUNCTIONS
  cloudAccount='test-account';
  const markCloudSaved=()=>{cloudDirty=false};
  const current=()=>DOC?saved:readLocalTracks()[id];
  const state=()=>({gold:ST.gold,hours:ST.hours,known:ST.knownRecipes.includes(key)});
  const status=()=>({state:state(),row:current().current,undo:UNDO.length,pending:!!cloudResearchRaw(),dialog:recoveryDialog.open,
    remoteGold:JSON.parse(belt.s).gold,trackWrites,beltWrites});
  const attempt=()=>probe({...current(),id},1,'успех');
  const retry=async()=>{$('cloudResearchRetry').disabled=false;await $('cloudResearchRetry').onclick();return status()};
  return (async()=>{
    const initial=status();
    if(mode==='local'){
      fail='local-pair';const first=await attempt(),afterFailure=status();
      fail='mirror';const second=await attempt(),afterRetry=status(),recovered=readLocalBelt();
      return {initial,first,afterFailure,second,afterRetry,recovered:{gold:recovered.gold,hours:recovered.hours,known:recovered.knownRecipes.includes(key)}};
    }
    if(mode==='intent'){
      fail='intent';const first=await attempt();return {initial,first,afterFailure:status()};
    }
    fail=mode==='track-before'?'track-before':'track-after';
    const first=await attempt(),afterFailure=status();
    if(mode==='conflict'){
      belt={s:JSON.stringify({...ST,gold:99,u:2}),u:2};
      fail='';return {initial,first,afterFailure,afterRetry:await retry()};
    }
    if(mode==='wrong-account'){
      cloudAccount='other-account';fail='';return {initial,first,afterFailure,afterRetry:await retry()};
    }
    fail='belt-after';const afterBelt=await retry();
    fail='mirror';const afterMirror=await retry();
    fail='';const afterRetry=await retry();
    const undo=await undoCloudResearch(UNDO.at(-1)),afterUndo=status();
    return {initial,first,afterFailure,afterBelt,afterMirror,afterRetry,undo,afterUndo};
  })();
`.replace('// CLOUD_FUNCTIONS',()=>cloud));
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
