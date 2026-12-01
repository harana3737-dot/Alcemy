// Доступная варка и перенос полного сохранения. Встраивается в HTML генератором.
const {BASIC,INK_RECIPE,tier,recipeKey,createRecipeReferences,knows:recipeKnown,basicResearchTarget,basicResearchBlock}=createRecipeDomain();
const RECIPES = [...BASIC,...D,INK_RECIPE];
const recipeReferences=createRecipeReferences(D);
// Адаптеры состояния: доменный модуль не читает и не меняет ST/TR.
function knownRecipes(){return recipeReferences.read(ST)}
function knows(c){return recipeKnown(c,knownRecipes(),TR)}
const formulaResearchKeys=new Map([
  ['formula-mind-common','Эликсир Разума · обычная'],
  ['formula-move-common','Эликсир Движения · обычная']
]);
function learnCompletedResearch(state,id,previous,next){
  if(previous.done||!next.done||next.group!=='recipe')return;
  const key=basicResearchTarget({...next,id})?.n||formulaResearchKeys.get(id);
  if(!key)return;
  const known=recipeReferences.read(state);
  if(known.includes(key))return;
  recipeReferences.setKnown(state,key,true);
}
function researchBlock(t){
  const current=TR.find(x=>x.id===t.id)||t;
  return basicResearchBlock(current,+$('m').value||1,knownRecipes(),TR);
}
function researchAllowed(t){
  const reason=researchBlock(t);
  if(reason){jstat(reason,true);return false}
  return true;
}
function supply(c,q=1){
  if(c.k==='ink')return {deficits:[],warnings:['Уровень, резонанс и материалы выбери в форме варки чернил.'],ready:false};
  const deficits=[], warnings=[], M=+$('m').value||1;
  if(!knows(c))warnings.push('рецепт или ступень формулы не отмечены известными');
  if(c.l>M)warnings.push('выше текущего мастерства');
  if(c.l>(S.t.lab?PLACE_LIMIT[5]:$('anar').checked?PLACE_LIMIT[3]:PLACE_LIMIT[1]))warnings.push('нужно другое оборудование');
  const mat=ST.mat||{herbs:[],ess:[],cat:[],other:[]};
  const kind=c.b==='ядовитая'?'poison':'heal';
  const byValue=['chg','rea','fl','psn','oils'].includes(c.k);
  if(byValue){
    const want=q*(parseFloat(String(c.p).replace(/\s/g,'').replace(',','.'))||0)/3;
    const lack=Math.max(0,want-(mat.herbs.filter(h=>h.k===kind&&h.l>=c.l).reduce((s,h)=>s+h.q*HERB_P[h.l],0)+(mat.pools||[]).filter(p=>p.k===kind&&p.min>=c.l).reduce((s,p)=>s+p.v,0)+((!mat.pools&&c.l===1&&mat.pool?.[kind])||0)));
    if(lack>1e-8)deficits.push({n:KIND[kind]+' травы ур. '+c.l+'+ по ценности',q:lack,price:lack,value:true});
  }else{
    const lack=Math.max(0,c.l*q-herbCount(kind,c.l));
    if(lack)deficits.push({n:KIND[kind]+' травы ур. '+c.l,q:lack,price:lack*HERB_P[c.l]});
  }
  // Один общий остаток всех подходящих трофеев; допустимо распределить
  // потребность между несколькими запасами. Форма списания пока отдельная.
  const needs=c.e?essParseAll(c).map(e=>({...e,q})):[];
  let allocation;
  try{allocation=allocateEssences(needs,mat.ess,ST.T)}
  catch(e){warnings.push('Проверь учёт эссенций: '+e.message);deficits.push({n:'Сверка остатков эссенций',q:1,price:null})}
  if(allocation){
    for(const need of allocation.deficits)
      deficits.push({n:'Эссенция '+need.type+' '+ROM[need.l],q:need.q,price:need.l<=6?need.q*HERB_P[need.l]:null});
    if(allocation.allocations.some(a=>mat.ess.find(e=>e.id===a.stock_id)?.st==='bad'))
      warnings.push('нестабильная эссенция: +2 к СЛ');
    if(needs.some((_,i)=>allocation.allocations.filter(a=>a.need_index===i).length>1))
      warnings.push('Предпросмотр распределяет эссенции между запасами; в форме расхода пока один трофей на требование. Сверь списание или разбей варку на подходы.');
  }
  if(c.l>=3){
    const order=ORD(c.l),cats=mat.cat.filter(x=>x.o===order),remaining=cats.reduce((s,x)=>s+Math.max(0,cmax(x)-x.used),0);
    const stable=cats.reduce((s,x)=>s+Math.max(0,stab(x)-x.used),0);
    if(remaining<q){const count=Math.ceil((q-remaining)/CAT_STABLE);deficits.push({n:'Катализатор '+ROM[order]+' порядка'+(order===4?' — только изготовление из сюжетного сырья':''),q:count,price:order===4?null:CAT_PRICES[order]*count});}
    else if(stable<q)warnings.push('потребуются проверки нестабильности катализатора');
  }
  if(c.cm){
    const have=mat.other.filter(o=>o.n.toLowerCase().includes(c.cm.k)).reduce((s,o)=>s+o.q,0),lack=Math.max(0,(c.cm.use?q:1)-have);
    if(lack)deficits.push({n:c.cm.t,q:lack,price:lack*c.cm.gp});
  }
  return {deficits,warnings,ready:knows(c)&&c.l<=M&&c.l<=(S.t.lab?PLACE_LIMIT[5]:$('anar').checked?PLACE_LIMIT[3]:PLACE_LIMIT[1])&&!deficits.length};
}
let AV={mode:'known',selected:'Зелье лечения 1.1',q:1};
let BASIC_SELECTED=null;
function chooseAvailableRecipe(c){if(!c)return;AV.selected=c.n;const separate=['basic','ink'].includes(c.k);BASIC_SELECTED=separate?c:null;S.sel=separate?null:D.indexOf(c);ls.set('sel',c.n);list();render();}
function openInkRecipe(){tab('jour');$('jink').scrollIntoView({block:'start'});$('jink').querySelector('.il').focus({preventScroll:true});}
function renderBasicRecipe(c){
  if(c.k==='ink'){
    sitList(null);
    $('out').innerHTML=`<div class="title"><h2>Чернила</h2><span class="badge">Общая формула</span></div><p>${knows(c)?'Рецепт освоен.':'Рецепт ещё не исследован.'} Уровень набора и резонанс выбираются при варке; материалы и СЛ зависят от уровня.</p><button type="button" class="btn" id="inkRecipeOpen">Перейти к варке чернил</button>`;
    $('inkRecipeOpen').onclick=openInkRecipe;return;
  }
  sitList(null);const batch=batchInfo(c.n,c.l,null,Math.max(1,Math.min(10,+$('m').value||1)),S.t.lab);
  $('out').innerHTML=`<div class="title"><h2>${esc(c.n)}</h2><span class="badge">${ROM[c.l]} · ${c.b} основа</span></div><p class="note">Выбранный рецепт. ${esc(batch.why)}; ${batch.t} ч на подход. Записывай фактические исходы ниже; выбор рецепта материалы не тратит.</p><div id="basicRec"></div>`;
  recForm($('basicRec'),{name:c.n,lvl:c.l});
}
function renderAvailability(){
  const box=$('availability');if(!box||!ST.mat||$('tab-brew').hidden)return;
  const filtered=RECIPES.filter(c=>AV.mode==='all'||AV.mode==='known'&&knows(c)||AV.mode==='ready'&&supply(c).ready);
  if(filtered.length&&!filtered.some(c=>c.n===AV.selected))AV.selected=filtered[0].n;
  const c=RECIPES.find(c=>c.n===AV.selected)||RECIPES[0],check=supply(c,AV.q),ink=c.k==='ink',knowledge=recipeReferences.inspect(ST);
  const review=knowledge.unsupported?'Версия ссылок на рецепты не распознана; отметки заблокированы до сверки.':
    knowledge.conflicts.length||knowledge.unknownIds.length||knowledge.unknownKeys.length?
      'Нужна сверка рецептов: '+[...knowledge.conflicts,...knowledge.unknownIds,...knowledge.unknownKeys].join(' · ')+'. Спорные ссылки не подтверждают знание.':'';
  box.innerHTML=`<h2>Что могу сварить</h2><div class="row"><div><label class="f">Показать</label><select id="avMode"><option value="known">Известные рецепты</option><option value="ready">Есть материалы на одну попытку</option><option value="all">Все рецепты</option></select></div><div><label class="f">Рецепт</label><select id="avRecipe">${filtered.map(x=>`<option value="${esc(x.n)}">${esc(x.n)} · ${x.k==='ink'?'общая формула':ROM[x.l]}</option>`).join('')}</select></div><div><label class="f">Доз / попыток</label><input id="avQty" type="number" min="1" max="100" value="${AV.q}"></div></div>
  <p class="note">Отметь известные рецепты или ступени формул здесь — названия записей журнала могут быть произвольными. Материалы считаются на каждую попытку, без предполагаемой экономии на удачных бросках. Освоенные чернила берутся из завершённого исследования в журнале.</p>
  ${!filtered.length?'<p class="note">Подходящих рецептов нет. Можно вернуть отметку «Известно» у выбранного рецепта или показать все рецепты.</p><button id="avShowAll" type="button" class="btn soft">Показать все рецепты</button>':''}
  ${review?`<p class="note" id="recipeReview" role="status">${esc(review)}</p>`:''}
  <label class="tg"><input id="avKnown" type="checkbox" ${knows(c)?'checked':''}><span>Известно: ${esc(recipeKey(c))}</span></label>
  <p id="avWarnings" class="note">${check.warnings.map(esc).join(' · ')||'Мастерство и оборудование подходят.'}</p>
  <div id="avShopping">${ink?'Расход материалов проверяется в форме варки после выбора уровня набора.':check.deficits.length?'<b>Докупить:</b><ul>'+check.deficits.map(d=>`<li>${esc(d.n)} — ${fmtZ(d.q)}${d.value?' зм сырья':' шт.'}; ${d.price==null?'цена у мастера':fmtZ(d.price)+' зм'}</li>`).join('')+'</ul>':'Материалов хватает; списаний не было.'}</div>
  <p class="note">Докупка: <b>${fmtZ(check.deficits.reduce((s,d)=>s+(d.price||0),0))} зм</b>${check.deficits.some(d=>d.price==null)?' + позиции с ценой у мастера':''}; на руках ${fmtZ(ST.mat.gold||0)} зм. Цены справочные, наличие у продавца уточни.</p>
  <div class="btns"><button id="avCopy" type="button" class="btn soft">Скопировать докупку</button><button id="avOpen" type="button" class="btn">Перейти к варке</button></div>`;
  if(ink){$('avQty').disabled=true;$('avShopping').nextElementSibling.hidden=true;$('avCopy').disabled=true;$('avOpen').textContent='Перейти к варке чернил';}
  $('avMode').value=AV.mode;
  if(!filtered.length){const option=document.createElement('option');option.value=c.n;option.textContent=c.n+' — не входит в фильтр';$('avRecipe').appendChild(option)}
  $('avRecipe').value=c.n;
  $('avKnown').disabled=ink||knowledge.unsupported||(knows(c)&&!knownRecipes().includes(recipeKey(c)));$('avOpen').disabled=!filtered.length;
  $('avMode').onchange=e=>{AV.mode=e.target.value;renderAvailability();if($('avRecipe').value)chooseAvailableRecipe(RECIPES.find(c=>c.n===$('avRecipe').value))};
  if($('avShowAll'))$('avShowAll').onclick=()=>{$('avMode').value='all';$('avMode').dispatchEvent(new Event('change'))};
  $('avRecipe').onchange=e=>chooseAvailableRecipe(RECIPES.find(c=>c.n===e.target.value));
  $('avQty').onchange=e=>{AV.q=Math.max(1,Math.min(100,+e.target.value||1));renderAvailability()};
  $('avKnown').onchange=e=>{if(ink||recipeReferences.inspect(ST).unsupported)return;const on=e.target.checked;mutate(()=>{recipeReferences.setKnown(ST,recipeKey(c),on);logx('Известные рецепты: '+recipeKey(c)+' — '+(on?'да':'нет'))})};
  $('avCopy').onclick=async()=>{try{await navigator.clipboard.writeText('Докупка для '+c.n+' ×'+AV.q+'\n'+check.deficits.map(d=>`${d.n}: ${fmtZ(d.q)}${d.price==null?' — цена у мастера':' — '+fmtZ(d.price)+' зм'}`).join('\n'));$('avCopy').textContent='Скопировано'}catch(e){$('avCopy').textContent='Не скопировалось'}};
  $('avOpen').onclick=()=>{if(ink){openInkRecipe();return}if(c.k==='basic'){tab('jour');const el=$('jrec');el.querySelector('.rn').value=c.n;el.querySelector('.rn').dispatchEvent(new Event('input'));el.scrollIntoView({block:'center'})}else{S.sel=D.indexOf(c);render();$('out').scrollIntoView({block:'center'})}};
}
['m','anar'].forEach(id=>$(id).addEventListener('change',renderAvailability));

const CRAFT_KEYS={smith:'smith-log-5',scroll:'scroll-calc-3'};
const SAVE_SETTINGS=['m','b','anar','sel','tab','theme'];
function craftSnapshot(){
  const crafts={version:1};document.dispatchEvent(new CustomEvent('alcemy-craft-snapshot',{detail:crafts}));
  for(const [name,key] of Object.entries(CRAFT_KEYS))if(!Object.hasOwn(crafts,name))crafts[name]=JSON.parse(localStorage.getItem(key)||'null');
  return JSON.parse(JSON.stringify(crafts)); // Включая текущие подходы, если запись в браузер не удалась.
}
function writeCrafts(crafts){
  if(!crafts)return; // Старый JSON не заменяет текущие ремёсла.
  for(const [name,key] of Object.entries(CRAFT_KEYS)){if(crafts[name]===null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(crafts[name]))}
}
function refreshRestoredUI(crafts){
  $('m').value=ls.get('m')||2;lastM=+$('m').value;$('b').value=ls.get('b')||5;$('anar').checked=ls.get('anar')==='1';
  if(ls.get('theme'))document.documentElement.dataset.theme=ls.get('theme');else delete document.documentElement.dataset.theme;
  S.sel=D.findIndex(c=>c.n===ls.get('sel'));if(S.sel<0)S.sel=null;
  if(crafts)document.dispatchEvent(new CustomEvent('alcemy-crafts-restored',{detail:crafts}));
  list();render();tab(ls.get('tab'));renderBelt();
}
// Настройки старого расчёта остаются в JSON версии 1 для переноса между сборками.
const LEGACY_BREWING_NEEDS=['','Лечение','Защита','Контроль','Мобильность','Разведка','Урон','Рост мастерства'];
let legacyBrewingPlan={budget:null,hours:2,need:'Лечение',stockOnly:false,search:'',week:12,progress:null};
try{
  const saved=JSON.parse(ls.get('brewing-plan')||'null');
  if(saved&&typeof saved==='object')for(const key of Object.keys(legacyBrewingPlan))if(Object.hasOwn(saved,key))legacyBrewingPlan[key]=saved[key];
}catch(e){}
function snapshot(){
  return {crafts:craftSnapshot(),plans:{combo:JSON.parse(JSON.stringify(COMBO)),brewing:{...legacyBrewingPlan}},format:'alcemy-helper',version:1,...TALIS_SNAPSHOT_IDENTITY,created:new Date().toISOString(),state:JSON.parse(JSON.stringify(ST)),situation:{...S.t},tracks:JSON.parse(JSON.stringify(TR)),settings:Object.fromEntries(SAVE_SETTINGS.map(k=>[k,ls.get(k)]))};
}
let DL;  // в опубликованном помощнике — capability downloads; вне Claude — обычная ссылка
async function downloadSnapshot(data,prefix='alcemy-save'){
  const name=prefix+'-'+new Date().toISOString().slice(0,10)+'.json',text=JSON.stringify(data,null,2);
  if(DL===undefined)DL=window.claude&&window.claude.use?await window.claude.use('downloads').catch(()=>null):null;
  if(DL){try{await DL.save({filename:name,data:text});return true}catch(e){return false}}
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return true;
}
function validateSnapshot(data){
  return validateSnapshotContract(data, TALIS_LIMITS, LEGACY_BREWING_NEEDS);
}
let PENDING_SAVE=null;
$('backupExport').onclick=async()=>{if(restoreRaw()){showRestoreRecovery('Сначала заверши откат восстановления.');return}if(cloudResearchUnfinished()){$('backupStatus').textContent='Сначала заверши незаписанную облачную операцию или скачай данные сверки.';return}if(!JDB||JBUSY.size||journalWrites||undoing){$('backupStatus').textContent='Дождись загрузки и сохранения журнала.';return}try{$('backupStatus').textContent=await downloadSnapshot(snapshot())?'Сохранение скачано: сумки, материалы, журнал, кузня, свитки и настройки.':'Файл не сохранён.'}catch(err){$('backupStatus').textContent='Файл не сохранён: '+err.message}};
$('backupImport').onclick=()=>{if(restoreRaw()){showRestoreRecovery('Сначала заверши откат восстановления.');return}if(cloudResearchUnfinished()){$('backupStatus').textContent='Сначала заверши незаписанную облачную операцию или скачай данные сверки.';return}$('backupFile').value='';$('backupFile').click()};
$('backupFile').onchange=async e=>{
  if(restoreRaw()){showRestoreRecovery('Сначала заверши откат восстановления.');return}if(cloudResearchUnfinished()){$('backupStatus').textContent='Сначала заверши незаписанную облачную операцию или скачай данные сверки.';return}
  try{const file=e.target.files[0];if(!file)return;if(file.size>5*1024*1024)throw Error('Файл больше 5 МБ');PENDING_SAVE=validateSnapshot(JSON.parse(await file.text()));
    const d=PENDING_SAVE,issues=snapshotCardIssues(d),knowledge=recipeReferences.inspect(d.state),recipeIssues=knowledge.conflicts.length+knowledge.unknownIds.length+knowledge.unknownKeys.length+(knowledge.unsupported?1:0);$('restoreSummary').textContent=`В файле: ${d.state.bag.length} позиций в сумках, ${d.tracks.length} записей журнала, ${fmtZ(d.state.mat.gold)} зм. ${d.crafts?'Кузня и свитки будут восстановлены из файла.':'В старом файле нет кузни и свитков — текущие записи останутся.'} ${DOC?'Обновится и общая база помощника.':'Восстановление в этом браузере.'}${issues?' Требуют сверки ссылки на карточки: '+issues+'. Исходные поля сохранятся; спорные карточки не будут автоматически подставлены.':''}${recipeIssues?' Требуют сверки ссылки на рецепты: '+recipeIssues+'. Исходные значения сохранятся.':''}`;$('restoreDialog').showModal();
  }catch(err){PENDING_SAVE=null;$('backupStatus').textContent='Не восстановлено: '+err.message}
};
$('restoreCancel').onclick=()=>{PENDING_SAVE=null;$('restoreDialog').close()};
$('restoreDialog').oncancel=e=>{if($('restoreApply').disabled)e.preventDefault();else PENDING_SAVE=null};
// Устойчивый откат импорта. Старый JSON остаётся обычным файлом сохранения;
// служебное намерение хранится отдельно и никогда не импортируется как JSON игрока.
const restoreKeys=['belt','combo','brewing-plan',...SAVE_SETTINGS,...Object.values(CRAFT_KEYS)];
const restoreDialog=$('restoreRecovery');
restoreDialog.oncancel=e=>e.preventDefault();
let restoreBusy=false;
function showRestoreRecovery(message){
  $('restoreRecoveryStatus').textContent=message;
  $('restoreRecoveryRetry').disabled=restoreBusy||!JDB||localTabBlocked;
  document.body.inert=false;
  if(!restoreDialog.open)restoreDialog.showModal();
}
function restoreIntent(){
  const p=JSON.parse(restoreRaw()||'null');
  const validRow=r=>r===null||r&&typeof r==='object'&&!Array.isArray(r);
  if(!p||p.version!==1||!p.old?.state||!Array.isArray(p.old.tracks)||!p.stored||!p.target||
    !Array.isArray(p.rows)||!p.after||!['local','cloud'].includes(p.mode)||
    Object.keys(p.stored).length!==restoreKeys.length||Object.keys(p.target).length!==restoreKeys.length||
    restoreKeys.some(k=>![p.stored[k],p.target[k]].every(v=>v===null||typeof v==='string'))||
    new Set(p.rows.map(r=>r?.id)).size!==p.rows.length||
    p.rows.some(r=>!r||typeof r.id!=='string'||!/^[\w-]+$/.test(r.id)||!validRow(r.before)||!validRow(r.after)))
    throw Error('Данные отката не распознаны. Не изменяй сохранение.');
  return p;
}
async function restoreReadRow(doc){
  const sn=await doc.get();
  if(sn.metadata?.fromCache||sn.metadata?.hasPendingWrites||typeof sn.exists!=='boolean')
    throw Error('Подтверждённая версия журнала недоступна.');
  return sn.exists?sn.data():null;
}
function restoreSetKey(key,value){
  if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);
}
async function restoreCheckRows(rows,col,allowTarget){
  const actual=await Promise.all(rows.map(r=>restoreReadRow(col.doc(r.id))));
  if(rows.some((r,i)=>!sameResearchRow(actual[i],r.before)&&!(allowTarget&&sameResearchRow(actual[i],r.after))))
    throw Error('Журнал изменился независимо от восстановления; нужна ручная сверка.');
  return actual;
}
async function restoreRollback(p){
  if(localTabBlocked||!JDB||p.mode!==(DOC?'cloud':'local')||(p.mode==='cloud'&&(!cloudAccount||p.account!==cloudAccount)))
    throw Error('Откат доступен только в исходном хранилище и аккаунте.');
  const col=JDB.collection('tracks');
  const readBelt=()=>researchRead(DOC);
  const allowedBelt=x=>sameCloudState(x,p.cloudBefore)||sameCloudState(x,p.after);
  // Сначала сверка всего известного набора. При неизвестных изменениях
  // не начинаем компенсацию. Между чтением и записью серверной CAS нет.
  await restoreCheckRows(p.rows,col,true);
  for(const key of restoreKeys){
    const v=localStorage.getItem(key);
    if(v!==p.stored[key]&&v!==p.target[key])throw Error('Настройки или локальные данные изменились; нужна ручная сверка.');
  }
  if(DOC&&!allowedBelt(await readBelt()))throw cloudConflict();
  for(const r of p.rows){
    const doc=col.doc(r.id),current=await restoreReadRow(doc);
    if(sameResearchRow(current,r.before))continue;
    if(!sameResearchRow(current,r.after))throw Error('Журнал изменился; нужна ручная сверка.');
    if(r.before===null)await doc.delete();else await doc.set(r.before);
    if(!sameResearchRow(await restoreReadRow(doc),r.before))throw Error('Откат журнала не подтверждён.');
  }
  for(const key of restoreKeys){
    const v=localStorage.getItem(key);
    if(v===p.stored[key])continue;
    if(v!==p.target[key])throw Error('Локальные данные изменились; нужна ручная сверка.');
    restoreSetKey(key,p.stored[key]);
    if(localStorage.getItem(key)!==p.stored[key])throw Error('Откат браузера не подтверждён.');
  }
  if(DOC){
    const remote=await readBelt();
    if(!allowedBelt(remote))throw cloudConflict();
    if(!sameCloudState(remote,p.cloudBefore))await DOC.set(p.cloudBefore);
    if(!sameCloudState(await readBelt(),p.cloudBefore))throw Error('Откат ресурсов аккаунта не подтверждён.');
    cloudBase=p.cloudBefore;cloudBootConflict=false;markCloudSaved();
  }
  await restoreCheckRows(p.rows,col,false);
  if(restoreKeys.some(k=>localStorage.getItem(k)!==p.stored[k]))throw Error('Откат браузера не подтверждён.');
}
function applyRestoreView(old,undo=[]){
  ST=old.state;TR=old.tracks;S.t={...old.situation};COMBO=old.plans.combo;legacyBrewingPlan=old.plans.brewing;UNDO=undo;
  refreshRestoredUI(old.crafts);
}
$('restoreRecoveryRetry').onclick=async()=>{
  if(restoreBusy||localTabBlocked||!JDB)return;
  restoreBusy=true;$('restoreRecoveryRetry').disabled=true;
  try{
    const p=restoreIntent();
    await restoreRollback(p);
    applyRestoreView(p.old);
    localStorage.removeItem(RESTORE_PENDING);
    restoreDialog.close();PENDING_SAVE=null;
    $('backupStatus').textContent='Предыдущее состояние возвращено.';
  }catch(err){showRestoreRecovery('Откат не завершён: '+err.message)}
  finally{restoreBusy=false;$('restoreRecoveryRetry').disabled=!JDB||localTabBlocked;renderUndo()}
};
$('restoreRecoveryDownload').onclick=async()=>{
  try{
    const p=restoreIntent();
    if(!await downloadSnapshot(p.old,'alcemy-before-restore'))throw Error('Файл не сохранён.');
  }catch(err){$('restoreRecoveryStatus').textContent=err.message}
};
$('restoreApply').onclick=async()=>{
  if(restoreRaw()){showRestoreRecovery('Сначала заверши откат восстановления.');return}
  if(cloudResearchUnfinished()){$('restoreSummary').textContent='Сначала заверши незаписанную облачную операцию или скачай данные сверки.';return}
  if(restoreBusy||!PENDING_SAVE||!JDB||JBUSY.size||journalWrites||undoing){$('restoreSummary').textContent='Дождись загрузки и сохранения журнала.';return}
  const next=PENDING_SAVE,col=JDB.collection('tracks');let old,stored;
  try{old=snapshot();stored=Object.fromEntries(restoreKeys.map(k=>[k,localStorage.getItem(k)]))}
  catch(err){$('restoreSummary').textContent='Не удалось прочитать текущее сохранение: '+err.message;return}
  const undo=UNDO;$('restoreApply').disabled=true;$('restoreCancel').disabled=true;restoreBusy=true;
  let p=null;
  try{
    if(!await downloadSnapshot(old,'alcemy-before-restore'))throw Error('Копия текущего состояния не сохранена — восстановление отменено.');
    if(DOC){
      if(cloudDirty||cloudBootConflict||!cloudAccount||!cloudBase)throw Error('Сначала дождись подтверждения ресурсов аккаунта или разреши конфликт.');
      await cloudTail;await checkCloudBase(DOC);
    }
    const restored=JSON.parse(JSON.stringify(next.state));restored.u=Math.max(Date.now(),(ST.u||0)+1);
    recipeReferences.stamp(restored);
    restored.bag.forEach(b=>stampBagLot(b,restored.bag));
    for(const records of [restored.ent,restored.plan?.items])records?.forEach(stampCardReference);
    if(Array.isArray(restored.vol))restored.vol.filter(v=>v?.kind==='elixir'&&cardForRecord(v)?.l===v.l).forEach(stampCardReference);
    next.plans?.combo.items.forEach(stampCardReference);
    migrateWatchfulRestEssence(restored.mat);
    if(migrateHeldShadow(restored.mat))restored.log.unshift({T:restored.T,t:'Уточнение учёта: Эктоплазма полтергейста / Сгусток удержанной тени — одна непереработанная эссенция II'});
    if(restoreConfirmedSpark(restored.mat)===2)restored.log.unshift({T:restored.T,t:'Исправлен неполный старый снимок: восстановлена запись Искры заблудшей души; тип и число порций не назначены'});
    const target={...stored,belt:JSON.stringify(restored)};
    if(next.crafts)for(const [name,key] of Object.entries(CRAFT_KEYS))target[key]=next.crafts[name]===null?null:JSON.stringify(next.crafts[name]);
    if(next.plans){target.combo=JSON.stringify(next.plans.combo);target['brewing-plan']=JSON.stringify(next.plans.brewing)}
    for(const key of SAVE_SETTINGS)if(Object.hasOwn(next.settings,key))target[key]=next.settings[key]==null?null:String(next.settings[key]);
    const beforeRows=new Map(old.tracks.map(t=>[t.id,researchRow(t)])),afterRows=new Map(next.tracks.map(t=>[t.id,researchRow(t)]));
    const rows=[...new Set([...beforeRows.keys(),...afterRows.keys()])].map(id=>({id,before:beforeRows.get(id)??null,after:afterRows.get(id)??null}));
    await restoreCheckRows(rows,col,false);
    if(restoreKeys.some(k=>localStorage.getItem(k)!==stored[k]))throw Error('Локальное состояние изменилось перед восстановлением.');
    p={version:1,mode:DOC?'cloud':'local',account:DOC?cloudAccount:null,old,stored,target,rows,
      cloudBefore:DOC?cloudBase:null,after:researchPayload(restored)};
    // До первой записи: отказ квоты здесь оставляет всё состояние прежним.
    if(!ls.set(RESTORE_PENDING,JSON.stringify(p)))throw Error('Не удалось сохранить данные отката. Импорт не начат.');
    for(const r of rows){
      const doc=col.doc(r.id);
      if(!sameResearchRow(await restoreReadRow(doc),r.before))throw Error('Журнал изменился перед записью.');
      if(sameResearchRow(r.before,r.after))continue;
      if(r.after===null)await doc.delete();else await doc.set(r.after);
      if(!sameResearchRow(await restoreReadRow(doc),r.after))throw Error('Запись журнала не подтверждена.');
    }
    for(const key of restoreKeys){
      if(localStorage.getItem(key)!==stored[key])throw Error('Локальное состояние изменилось перед записью.');
      if(stored[key]!==target[key])restoreSetKey(key,target[key]);
      if(localStorage.getItem(key)!==target[key])throw Error('Локальная запись не подтверждена.');
    }
    if(DOC){
      await writeCloudState(DOC,p.after);
      if(!sameCloudState(await researchRead(DOC),p.after))throw Error('Запись ресурсов аккаунта не подтверждена.');
      markCloudSaved();
    }
    ST=restored;TR=next.tracks;S.t={...(next.situation||{})};UNDO=[];
    if(next.plans){COMBO=JSON.parse(JSON.stringify(next.plans.combo));legacyBrewingPlan={...next.plans.brewing}}
    refreshRestoredUI(next.crafts);
    localStorage.removeItem(RESTORE_PENDING);
    PENDING_SAVE=null;$('restoreDialog').close();$('backupStatus').textContent='Сохранение восстановлено.';
  }catch(err){
    if(p&&restoreRaw()){
      try{
        await restoreRollback(p);applyRestoreView(old,undo);
        localStorage.removeItem(RESTORE_PENDING);
        $('restoreSummary').textContent='Не восстановлено: '+err.message+'. Предыдущее состояние возвращено.';
      }catch(rollbackError){
        $('restoreSummary').textContent='Не восстановлено: '+err.message+'. Откат не завершён.';
        $('restoreDialog').close();
        showRestoreRecovery('Откат не завершён: '+rollbackError.message);
      }
    }else $('restoreSummary').textContent='Не восстановлено: '+err.message;
  }finally{
    restoreBusy=false;$('restoreApply').disabled=false;$('restoreCancel').disabled=false;
    $('restoreRecoveryRetry').disabled=!JDB||localTabBlocked;renderUndo();
  }
};

// ===== Блоки для листа LSS: текст для ручного переноса (лист в LSS правит игрок) =====
const LSS_UNIT={marks:' отметок',count:' успехов'};
function lssLabel(t){
  let m=t.name.match(/^Формула «(.+?)».*цель (.+)$/);if(m)return `${m[1]} (${m[2]})`;
  m=t.name.match(/^Формула «(.+?)».*по образцу (.+)$/);if(m)return `${m[1]} (по образцу ${m[2]})`;
  m=t.name.match(/^Мастерство (\d+) → (\d+)$/);if(m)return `Рост мастерства ${m[1]} → ${m[2]}`;
  return t.name;
}
function lssBlocks(){
  const m=+$('m').value||1,out=[],tr=[...TR].sort((a,b)=>(a.order??99)-(b.order??99));
  const bonus=+$('b').value||0;
  const prog=[`${m} уровень алхимии, бонус мастерства алхимии +${MB(m)}, общий бонус проверки ${bonus>=0?'+':''}${bonus}.`,
    ...tr.map(t=>`${lssLabel(t)}: ${fmtZ(t.current)} из ${fmtZ(t.target)}${LSS_UNIT[t.mode]||''}${t.done?' — завершено':''}.`)];
  out.push({t:'Прогресс — обновить соответствующие строки',x:prog.join('\n')});
  const rec=tr.filter(t=>t.done&&/^(Рецепт|Формула)/.test(t.name)).map(t=>'Рецепт открыт: '+t.name.replace(/^Рецепт:\s*/,''));
  out.push({t:'Открытые рецепты — обновить список в прогрессе или заметке о рецептах',x:rec.join('\n')||'Открытых рецептов нет.'});
  const unit=n=>(SEED.items.find(i=>i.n===n)||{}).u,qty=(n,q)=>unit(n)?` (${q} ${unit(n)})`:q!==1?` ×${fmtZ(q)}`:'';
  const mine=ST.bag.filter(i=>i.who==='p1'&&i.q>0),line=i=>i.n+qty(i.n,i.q)+(i.note&&i.note!=='на разборку'?` (${i.note})`:'');
  const bag=['Зелья и расходники',...mine.filter(i=>i.note!=='на разборку').map(line),'','На разборку',...mine.filter(i=>i.note==='на разборку').map(line)];
  out.push({t:'Снаряжение: подразделы «Зелья и расходники» и «На разборку» — заменить',x:bag.join('\n')});
  const M=ST.mat||{herbs:[],ess:[],cat:[],other:[]};
  const note=i=>i.note?` — ${i.note}`:'';
  const ing=['Ингредиенты',...(M.reagents==null?[]:[`Реактивы — на ${fmtZ(M.reagents)} зм`]),
    ...(M.pools||[]).filter(p=>p.v>0).map(p=>`${KIND[p.k]} смешанные травы от ур. ${p.min} — на ${fmtZ(p.v)} зм`),
    ...M.herbs.filter(h=>h.q>0).map(h=>`${KIND[h.k]||h.k} травы ${h.l} ур. ×${fmtZ(h.q)}`),
    ...M.ess.filter(e=>e.q>0).map(e=>`${e.n} (эссенция ${e.types.join(' / ')} ${ROM[e.l]})${e.q!==1?' ×'+fmtZ(e.q):''}${note(e)}`),
    ...M.cat.map(c=>`Катализатор ${ROM[c.o]} порядка — применений ${c.used} из ${cmax(c)}${note(c)}`),
    ...M.other.filter(o=>o.q>0).map(o=>o.n+(o.q!==1?' ×'+fmtZ(o.q):'')+note(o))];
  out.push({t:'Снаряжение: подраздел «Ингредиенты» — заменить',x:ing.join('\n')});
  out.push({t:'Монеты — сверить сумму',x:`Всего ${fmtZ(M.gold||0)} зм. Раздели на зм, см и мм как удобно: 1 зм = 10 см = 100 мм.`});
  return out;
}
$('lssOpen').onclick=()=>{
  if(restoreRaw()){showRestoreRecovery('Сначала заверши откат восстановления.');return}if(cloudResearchUnfinished()){$('backupStatus').textContent='Сначала заверши незаписанную облачную операцию или скачай данные сверки.';return}
  if(!JDB||!ST.mat){$('backupStatus').textContent='Дождись загрузки сумки и журнала.';return}
  const box=$('lssBody');box.innerHTML='';
  lssBlocks().forEach(b=>{const d=document.createElement('div');d.className='lb';
    d.innerHTML=`<h3>${esc(b.t)}</h3><textarea readonly aria-label="${esc(b.t)}"></textarea><button type="button" class="btn sm soft">Скопировать</button>`;
    const ta=d.querySelector('textarea'),bt=d.querySelector('button');ta.value=b.x;ta.rows=Math.min(14,b.x.split('\n').length+1);
    bt.onclick=async()=>{try{await navigator.clipboard.writeText(b.x);bt.textContent='Скопировано'}catch(e){ta.select();bt.textContent='Выделено — скопируй вручную'}setTimeout(()=>bt.textContent='Скопировать',1600)};
    box.appendChild(d)});
  $('lssDialog').showModal();
};
$('lssClose').onclick=()=>$('lssDialog').close();
