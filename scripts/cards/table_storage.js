// хранение: аккаунт (db, личный документ) или браузер
let DOC=null,saveT=null,cloudTail=Promise.resolve(),saveGeneration=0,cloudDirty=false,cloudBase=null,cloudBootConflict=false;
const setSave=t=>{$('savest').textContent=t};
function showCloudConflict(){
  setSave(cloudConflict().message);
  $('cloudRecover').hidden=false;
}
let localTabBlocked=false;
const tabConflict=$('localTabConflict');
tabConflict.oncancel=event=>event.preventDefault();
$('localTabReload').onclick=()=>location.reload();

function claimLocalTab(){
  if(!navigator.locks)return Promise.resolve(true);
  return new Promise(resolve=>{
    navigator.locks.request('alcemy-helper-local-writer',{ifAvailable:true},lock=>{
      if(!lock){resolve(false);return}
      // Блокировка принадлежит документу и освобождается при уходе со страницы.
      return new Promise(release=>{
        window.addEventListener('pagehide',release,{once:true});
        resolve(true);
      });
    }).catch(()=>resolve(true));
  });
}
window.addEventListener('pageshow',event=>{if(event.persisted&&JDB?.commitBeltAndTrack)location.reload()});
document.body.inert=true;

const CLOUD_PENDING='alcemy-cloud-pending-belt';
// Устойчивое намерение для оплачиваемой пробы, разбора образца и варки с мастерством.
// API аккаунта не обещает CAS между устройствами. Сверяем точные снимки,
// при неизвестном результате продолжаем тот же intent, не пересчитываем расход.
const CLOUD_RESEARCH_PENDING='alcemy-cloud-research-intent';
const RESTORE_PENDING='alcemy-restore-intent';
const restoreRaw=()=>ls.get(RESTORE_PENDING);
let cloudAccount=null,cloudResearchActive=false,cloudOperationRecoveryReset=null;
const cloudResearchRaw=()=>ls.get(CLOUD_RESEARCH_PENDING);
const cloudResearchUnfinished=()=>cloudResearchActive||!!cloudResearchRaw();
function sameResearchRow(a,b){
  const canonical=v=>v&&typeof v==='object'
    ?Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]))
    :v;
  return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
}
function researchRow(t){const {id,...row}=t;return row}
function researchPayload(state){return {s:JSON.stringify(state),u:state.u}}
async function researchRead(doc,allowMissing=false){
  if(!doc?.get)throw Error('Сверка версии аккаунта недоступна.');
  const sn=await doc.get();
  if(sn.metadata?.fromCache||sn.metadata?.hasPendingWrites)throw Error('Подтверждённая версия аккаунта недоступна.');
  if(allowMissing&&sn.exists===false)return null;
  if(!sn.exists)throw Error('Подтверждённая версия аккаунта недоступна.');
  const row=sn.data();
  if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Версия аккаунта не распознана.');
  return row;
}
const recoveryDialog=$('cloudResearchRecovery');
recoveryDialog.oncancel=e=>e.preventDefault();
function showResearchRecovery(message){
  $('cloudResearchStatus').textContent=message;
  $('cloudResearchRetry').disabled=!DOC||!cloudAccount||cloudResearchActive;
  document.body.inert=false;
  if(!recoveryDialog.open)recoveryDialog.showModal();
}
function researchIntent(){
  const p=JSON.parse(cloudResearchRaw()||'null');
  const brew=p?.version===2&&p.operation==='brew'&&Number.isFinite(p.delta)&&p.delta>0;
  const missing=brew&&p.kind==='apply'&&p.beforeRow===null;
  const multi=p?.version===3&&p.operation==='stage-payment'&&Array.isArray(p.rows)&&p.rows.length===2&&
    p.rows.every((r,i)=>r&&typeof r.id==='string'&&r.id&&r.id!=='.belt'&&r.afterRow&&typeof r.afterRow==='object'&&
      !Array.isArray(r.afterRow)&&(r.beforeRow&&typeof r.beforeRow==='object'&&!Array.isArray(r.beforeRow)||
        i===1&&p.kind==='apply'&&r.beforeRow===null))&&p.rows[0].id===p.id&&p.rows[0].id!==p.rows[1].id;
  if(!p||p.account!==cloudAccount||!p.id||!p.before||!p.after||!['apply','undo'].includes(p.kind)||
      !(multi||(p.version===1||brew)&&((p.beforeRow||missing)&&p.afterRow)))
    throw Error('Намерение не распознано или принадлежит другому аккаунту.');
  return p;
}
function intentRows(p){
  return p.version===3?p.rows:[{id:p.id,beforeRow:p.beforeRow,afterRow:p.afterRow}];
}
function rebaseEarlierCloudUndo(id,expected,replacement){
  const earlier=UNDO.findLast(a=>a.cloudResearch?.id===id||a.cloudResearch?.rows?.some(r=>r.id===id))?.cloudResearch;
  if(!earlier)return;
  if(earlier.rows){
    const r=earlier.rows.find(r=>r.id===id);
    if(sameResearchRow(r.afterRow,expected))r.afterRow=replacement;
  }else if(sameResearchRow(earlier.after,expected))earlier.after=replacement;
}
async function finishResearchIntent(){
  const p=researchIntent(),rows=intentRows(p).map(r=>({...r,doc:JDB.collection('tracks').doc(r.id)}));
  const readRow=r=>researchRead(r.doc,r.beforeRow===null);
  const [belt,...actual]=await Promise.all([researchRead(DOC),...rows.map(readRow)]);
  const beltBefore=sameCloudState(belt,p.before),beltAfter=sameCloudState(belt,p.after);
  const valid=(r,row)=>sameResearchRow(row,r.beforeRow)||sameResearchRow(row,r.afterRow);
  if((!beltBefore&&!beltAfter)||rows.some((r,i)=>!valid(r,actual[i])||
      beltAfter&&!sameResearchRow(actual[i],r.afterRow)))throw cloudConflict();
  for(const r of rows){
    // Перепроверка непосредственно перед записью уменьшает окно гонки,
    // но не заменяет отсутствующую серверную CAS.
    const current=await readRow(r);
    if(sameResearchRow(current,r.afterRow))continue;
    if(!sameResearchRow(current,r.beforeRow)||!sameCloudState(await researchRead(DOC),p.before))throw cloudConflict();
    await r.doc.set(r.afterRow);
    if(!sameResearchRow(await readRow(r),r.afterRow))throw cloudConflict();
  }
  if(!beltAfter){
    const current=await Promise.all(rows.map(readRow));
    if(rows.some((r,i)=>!sameResearchRow(current[i],r.afterRow))||
       !sameCloudState(await researchRead(DOC),p.before))throw cloudConflict();
    await DOC.set(p.after);
  }
  const [finalBelt,...finalRows]=await Promise.all([researchRead(DOC),...rows.map(readRow)]);
  if(!sameCloudState(finalBelt,p.after)||rows.some((r,i)=>!sameResearchRow(finalRows[i],r.afterRow)))throw cloudConflict();
  // После отказа зеркала или потерянного ответа intent остаётся на диске.
  if(!ls.set('belt',p.after.s))throw Error('Версия аккаунта записана, но зеркало не сохранено.');
  localStorage.removeItem(CLOUD_RESEARCH_PENDING);
  ST=JSON.parse(p.after.s);cloudBase=p.after;cloudBootConflict=false;markCloudSaved();
  for(const r of rows){
    TR=TR.map(t=>t.id===r.id?{id:r.id,...r.afterRow}:t);
    if(!TR.some(t=>t.id===r.id))TR.push({id:r.id,...r.afterRow});
  }
  if(p.kind==='apply'){
    const cloudResearch=p.version===3?{id:p.id,rows:p.rows}:
      {id:p.id,before:p.beforeRow,after:p.afterRow,...(p.version===2?{delta:p.delta}:{})};
    UNDO.push({before:p.before.s,journal:[],cloudResearch});
    if(UNDO.length>30)UNDO.shift();
  }else if(UNDO.at(-1)?.cloudResearch?.id===p.id){
    const reverted=UNDO.pop().cloudResearch;
    if(p.version===2)rebaseEarlierCloudUndo(p.id,reverted.before,p.afterRow);
    if(p.version===3)for(const r of p.rows){
      const original=reverted.rows?.find(x=>x.id===r.id);
      if(original)rebaseEarlierCloudUndo(r.id,original.beforeRow,r.afterRow);
    }
  }else UNDO=[];
  setSave('сохранено в аккаунте');jstat('Сохранено');
  if(recoveryDialog.open)recoveryDialog.close();
  renderBelt();renderTrackViews();
  return true;
}
async function runCloudResearch(prepare){
  if(cloudResearchActive||cloudResearchRaw()||restoreRaw())return false;
  cloudResearchActive=true;document.body.inert=true;
  try{
    if(!cloudAccount||!DOC||cloudDirty||cloudBootConflict||saveT!==null)
      throw Error('Дождись подтверждения предыдущих ресурсов в аккаунте.');
    await cloudTail;
    const before=researchPayload(ST);
    if(!sameCloudState(cloudBase,before)||!sameCloudState(await researchRead(DOC),before))throw cloudConflict();
    const p=await prepare(before);
    if(!p)return false;
    if(!ls.set(CLOUD_RESEARCH_PENDING,JSON.stringify(p)))throw Error('Намерение не сохранено. Расход не записан.');
    return await finishResearchIntent();
  }catch(e){
    if(cloudResearchRaw())showResearchRecovery(e.message);
    else jstat('Операция не записана: '+e.message,true);
    return false;
  }finally{
    cloudResearchActive=false;document.body.inert=false;
    if(cloudResearchRaw())$('cloudResearchRetry').disabled=!DOC||!cloudAccount;
  }
}
function cloudResearch(t,d,apply,{fields={},extra=0,requireUnusedSample=false,learnResearch=true,onRecovered}={}){
  if(journalWrites||undoing||cloudResearchActive||cloudResearchRaw()){
    jstat('Дождись завершения предыдущей записи.',true);return false;
  }
  return queueJournal(()=>runCloudResearch(async before=>{
    const row=await researchRead(JDB.collection('tracks').doc(t.id));
    if(!sameResearchRow(row,researchRow(t))||(requireUnusedSample&&row.sampleUsed)||!researchAllowed(t))throw Error('Запись журнала изменилась.');
    const previous=ST,state=JSON.parse(before.s);let note;
    try{ST=state;note=apply();if(note===null)return null;tidy();state.u=Math.max(Date.now(),(previous.u||0)+1)}
    finally{ST=previous}
    const next={...row,...trackProgress(row,d,note,extra,fields),alcemyResearchOperation:uid()+uid()+'-'+state.u};
    if(learnResearch)learnCompletedResearch(state,t.id,row,next);
    return {version:1,kind:'apply',account:cloudAccount,id:t.id,before,after:researchPayload(state),beforeRow:row,afterRow:next};
  }),t.id).then(ok=>{
    if(!ok&&cloudResearchRaw()&&onRecovered)cloudOperationRecoveryReset=onRecovered;
    return ok;
  });
}
// Та же точка фиксации, что для исследования. Для первого мастерства
// null означает подтверждённое отсутствие документа, а не ошибку чтения.
async function cloudBrew(id,track,initial,d,note,apply,onRecovered){
  if(journalWrites||undoing||cloudResearchUnfinished()){
    jstat('Дождись завершения предыдущей записи.',true);return false;
  }
  const expected=track?researchRow(track):null;
  const result=await queueJournal(()=>runCloudResearch(async before=>{
    const row=await researchRead(JDB.collection('tracks').doc(id),!track);
    if(!sameResearchRow(row,expected))throw Error('Трек мастерства изменился; обнови журнал.');
    const previous=ST,state=JSON.parse(before.s);
    try{ST=state;apply();tidy();state.u=Math.max(Date.now(),(previous.u||0)+1)}
    finally{ST=previous}
    const base=row||initial;
    const next={...base,...trackProgress(base,d,note),alcemyResearchOperation:uid()+uid()+'-'+state.u};
    return {version:2,operation:'brew',delta:d,kind:'apply',account:cloudAccount,id,before,
      after:researchPayload(state),beforeRow:row,afterRow:next};
  }),id);
  if(!result&&cloudResearchRaw())cloudOperationRecoveryReset=onRecovered||null;
  return result;
}
function cloudStagePayment(t,id,track,initial){
  return queueJournal(()=>runCloudResearch(async before=>{
    const [stage,mastery]=await Promise.all([
      researchRead(JDB.collection('tracks').doc(t.id)),
      researchRead(JDB.collection('tracks').doc(id),!track)
    ]);
    if(!sameResearchRow(mastery,track?researchRow(track):null))throw Error('Трек мастерства изменился.');
    const state=JSON.parse(before.s),rows=stagePaymentPlan(t,id,stage,mastery,initial,state);
    for(const r of rows)r.afterRow.alcemyResearchOperation=uid()+uid()+'-'+state.u;
    return {version:3,operation:'stage-payment',kind:'apply',account:cloudAccount,id:t.id,
      before,after:researchPayload(state),rows};
  }),t.id);
}
function undoCloudResearch(action){
  const r=action.cloudResearch;
  return runCloudResearch(async before=>{
    if(r.rows){
      const state=JSON.parse(action.before);state.u=Math.max(Date.now(),(ST.u||0)+1);
      const current=await Promise.all(r.rows.map(x=>researchRead(JDB.collection('tracks').doc(x.id))));
      if(r.rows.some((x,i)=>!sameResearchRow(current[i],x.afterRow)))throw Error('Трек изменился после оплаты; нужна сверка.');
      const rows=r.rows.map((x,i)=>({id:x.id,beforeRow:current[i],
        afterRow:i===0?x.beforeRow:{...current[i],...trackProgress(current[i],-1,'отмена',0,{},true),
          alcemyResearchOperation:uid()+uid()+'-'+state.u}}));
      return {version:3,operation:'stage-payment',kind:'undo',account:cloudAccount,id:r.id,
        before,after:researchPayload(state),rows};
    }
    const row=await researchRead(JDB.collection('tracks').doc(r.id));
    if(!sameResearchRow(row,r.after))throw Error('Трек изменился после операции; нужна сверка.');
    const state=JSON.parse(action.before);state.u=Math.max(Date.now(),(ST.u||0)+1);
    if(r.delta!==undefined){
      // Как при локальной отмене: сохраняем трек (даже первый, с нулём)
      // и добавляем обратную запись. Не удаляем документ и чужую историю.
      const afterRow={...row,...trackProgress(row,-r.delta,'отмена',0,{},true),
        alcemyResearchOperation:uid()+uid()+'-'+state.u};
      return {version:2,operation:'brew',delta:r.delta,kind:'undo',account:cloudAccount,id:r.id,before,
        after:researchPayload(state),beforeRow:row,afterRow};
    }
    return {version:1,kind:'undo',account:cloudAccount,id:r.id,before,after:researchPayload(state),
      beforeRow:row,afterRow:r.before};
  });
}
$('cloudResearchRetry').onclick=async()=>{
  if(cloudResearchActive||!DOC||!cloudAccount)return;
  cloudResearchActive=true;$('cloudResearchRetry').disabled=true;
  try{
    await finishResearchIntent();
    const reset=cloudOperationRecoveryReset;cloudOperationRecoveryReset=null;
    // Ошибка обновления формы не превращает уже подтверждённую запись в незаписанную.
    try{reset?.()}catch(e){jstat('Запись завершена; обнови форму перед следующей варкой.',true)}
  }catch(e){showResearchRecovery(e.message)}
  finally{cloudResearchActive=false;$('cloudResearchRetry').disabled=!DOC||!cloudAccount}
};
$('cloudResearchDownload').onclick=async()=>{
  try{
    // Файл для ручной сверки не является импортом; ID аккаунта нужен только локальному retry.
    const intent=JSON.parse(cloudResearchRaw()||'null');
    if(!intent||typeof intent!=='object'||Array.isArray(intent))throw Error('Нет читаемых данных сверки. Локальная запись не изменена.');
    delete intent.account;
    const data={format:'alcemy-research-recovery',version:1,intent:JSON.stringify(intent)};
    if(!await downloadSnapshot(data,'alcemy-research-recovery'))throw Error('Файл не сохранён.');
  }catch(e){$('cloudResearchStatus').textContent=e.message}
};

function sameCloudState(a,b){
  return a===b||!!(a&&b&&a.u===b.u&&a.s===b.s);
}
function cloudConflict(){
  const error=Error('Версия в аккаунте изменилась. Скачай локальную копию перед сверкой.');
  error.code='alcemy_cloud_conflict';
  return error;
}
async function checkCloudBase(doc){
  if(cloudBootConflict)throw cloudConflict();
  if(!doc.get)return;
  const stored=await doc.get();
  if(stored.metadata?.fromCache||stored.metadata?.hasPendingWrites)throw Error('Версию аккаунта не удалось проверить.');
  if(!sameCloudState(cloudBase,stored.exists?stored.data():null))throw cloudConflict();
}
function markCloudSaved(){
  cloudDirty=false;
  $('cloudRecover').hidden=true;
  try{localStorage.removeItem(CLOUD_PENDING)}catch(e){}
}
function writeCloudState(doc,payload){
  const write=cloudTail.then(async()=>{
    await checkCloudBase(doc);
    await doc.set(payload);
    cloudBase=payload;
  });
  cloudTail=write.catch(()=>{});
  return write;
}
function cancelCloudSave(){
  clearTimeout(saveT);
  saveT=null;
  saveGeneration++;
}
function save(){
  if(localTabBlocked||restoreRaw())return;
  const payload={s:JSON.stringify(ST),u:ST.u};
  const local=ls.set('belt',payload.s);
  if(!DOC){if(local)setSave('сохранено в этом браузере');return}
  cancelCloudSave();
  const generation=saveGeneration,doc=DOC;
  cloudDirty=true;
  if(local)ls.set(CLOUD_PENDING,String(payload.u));
  saveT=setTimeout(async()=>{
    saveT=null;
    try{
      await writeCloudState(doc,payload);
      if(generation!==saveGeneration)return;
      markCloudSaved();
      setSave(local?'сохранено в аккаунте':'Сохранено в аккаунте; в браузере не сохранилось.');
    }catch(e){
      if(generation!==saveGeneration)return;
      if(e?.code==='alcemy_cloud_conflict'){showCloudConflict();return}
      setSave(local?'в аккаунт не сохранилось, осталось в этом браузере':'Не сохранено ни в аккаунте, ни в браузере. Не закрывай страницу; скачай сохранение.');
    }
  },700);
}
$('cloudRecover').onclick=async()=>{
  const button=$('cloudRecover');
  if(!DOC?.get||button.disabled||journalWrites||undoing||JBUSY.size||$('restoreApply').disabled||restoreRaw())return;
  button.disabled=true;
  document.body.inert=true;
  cancelCloudSave();
  try{
    await cloudTail;
    const stored=await DOC.get();
    if(!stored.exists||stored.metadata?.fromCache||stored.metadata?.hasPendingWrites)throw Error('Версия ресурсов аккаунта недоступна.');
    const remote=stored.data(), state=JSON.parse(remote.s);
    if(state?.v!==1||!state.mat||!Array.isArray(state.bag))throw Error('Версия ресурсов аккаунта не распознана.');
    const local={format:'alcemy-conflict-resources',version:1,state:ST};
    if(!await downloadSnapshot(local,'alcemy-local-resources'))throw Error('Локальная копия не скачана.');
    const latest=await DOC.get();
    if(!latest.exists||latest.metadata?.fromCache||latest.metadata?.hasPendingWrites||!sameCloudState(remote,latest.data()))throw cloudConflict();
    if(!ls.set('belt',remote.s))throw Error('Версия аккаунта не записалась в браузер.');
    ST=state;cloudBase=remote;cloudBootConflict=false;UNDO=[];
    markCloudSaved();
    setSave('Загружены ресурсы аккаунта. Предыдущие ресурсы скачаны отдельно.');
    renderBelt();
  }catch(error){setSave(error.message)}
  finally{document.body.inert=false;button.disabled=false}
};
function acceptCloudState(sn){
  if(!sn.exists||sn.metadata?.hasPendingWrites||sn.metadata?.fromCache||cloudDirty||cloudResearchActive||cloudResearchRaw()||restoreRaw()||$('restoreApply').disabled)return;
  const d=sn.data();
  if(!d||!d.s||(d.u||0)<=(ST.u||0))return;
  try{
    const x=JSON.parse(d.s);
    if(x&&x.v===1){ST=x;cloudBase=d;ls.set('belt',d.s);UNDO=[];renderBelt()}
  }catch(e){}
}
setTimeout(async()=>{
  setSave('сохраняется в этом браузере');
  try{
    if(!window.claude||!window.claude.use)return;
    const db=await window.claude.use('db'), user=await window.claude.use('user');
    if(!db||!user)return;
    const id=await user.id();if(!id)return;
    cloudAccount=id;
    JDB=db;db.collection('tracks').onSnapshot(sn=>{TR=sn.docs.map(d=>({id:d.id,...d.data()}));jstat('Журнал сохраняется автоматически.');renderTrackViews()},()=>jstat('Связь с журналом потеряна — обнови страницу.',true));
    DOC=db.collection('belt').doc('state');
    let snap=await DOC.get();
    const shared=snap.exists;
    cloudBase=shared?snap.data():null;
    if(cloudResearchRaw()||restoreRaw()){DOC.onSnapshot(acceptCloudState,()=>{});return}
    const local=readLocalBelt();
    const pending=!!local&&ls.get(CLOUD_PENDING)===String(local.u);
    const localPayload=local?{s:JSON.stringify(local),u:local.u}:null;
    const conflict=shared&&local&&((local.u||0)>=(cloudBase?.u||0)||pending)
      &&!sameCloudState(cloudBase,localPayload);
    if(conflict){
      // Версия в аккаунте могла измениться за время отсутствия связи.
      // Сохраняем обе копии до ручной сверки.
      cloudDirty=true;
      cloudBootConflict=true;
      showCloudConflict();
    }else{
      if(!shared){const old=await db.collection('data/users/'+id).doc('belt').get().catch(()=>null);if(old&&old.exists)snap=old}
      if(snap.exists){const d=snap.data();if(d&&d.s&&(d.u||0)>=(ST.u||0)){const x=JSON.parse(d.s);if(x&&x.v===1){ST=x;ls.set('belt',d.s)}}}
      markCloudSaved();
      if(!shared)save();
      setSave('сохраняется в аккаунте');
    }
    // подхватывать правки из других вкладок, устройств и от Claude
    DOC.onSnapshot(acceptCloudState,()=>{});
    renderBelt();
  }catch(e){setSave('сохраняется в этом браузере')}
  finally{
    if(cloudResearchRaw()){showResearchRecovery('Найдена незавершённая запись. Продолжи её в том же аккаунте.');return}
    if(!JDB){
      localTabBlocked=!await claimLocalTab();
      document.body.inert=false;
      if(localTabBlocked){tabConflict.showModal();return}
      ST=readLocalBelt()||ST;
      JDB=localDB();
      JDB.collection('tracks').onSnapshot(sn=>{TR=sn.docs.map(d=>({id:d.id,...d.data()}));jstat('Журнал сохраняется только в этом браузере (не на claude.ai).');renderTrackViews()});
    }
    document.body.inert=false;
    if(restoreRaw()){showRestoreRecovery('Найдено незавершённое восстановление. Повтори откат после сверки связи.');return}
    if(matInit()){ST.u=Math.max(Date.now(),(ST.u||0)+1);save()}
    migrate();if(ST.seed===undefined)applySeed();else renderBelt();
  }
},0);
