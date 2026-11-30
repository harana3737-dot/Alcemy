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
  if(localTabBlocked)return;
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
  if(!DOC?.get||button.disabled||journalWrites||undoing||JBUSY.size||$('restoreApply').disabled)return;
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
  if(!sn.exists||sn.metadata?.hasPendingWrites||sn.metadata?.fromCache||cloudDirty||$('restoreApply').disabled)return;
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
    JDB=db;db.collection('tracks').onSnapshot(sn=>{TR=sn.docs.map(d=>({id:d.id,...d.data()}));jstat('Журнал сохраняется автоматически.');renderTrackViews()},()=>jstat('Связь с журналом потеряна — обнови страницу.',true));
    DOC=db.collection('belt').doc('state');
    let snap=await DOC.get();
    const shared=snap.exists;
    cloudBase=shared?snap.data():null;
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
    if(!JDB){
      localTabBlocked=!await claimLocalTab();
      document.body.inert=false;
      if(localTabBlocked){tabConflict.showModal();return}
      ST=readLocalBelt()||ST;
      JDB=localDB();
      JDB.collection('tracks').onSnapshot(sn=>{TR=sn.docs.map(d=>({id:d.id,...d.data()}));jstat('Журнал сохраняется только в этом браузере (не на claude.ai).');renderTrackViews()});
    }
    document.body.inert=false;
    if(matInit()){ST.u=Math.max(Date.now(),(ST.u||0)+1);save()}
    migrate();if(ST.seed===undefined)applySeed();else renderBelt();
  }
},0);
