const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(f=>require('node:fs').existsSync(f)),headless:true,args:['--no-sandbox']});
 try {
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://**/*',r=>r.abort());
 await page.goto((process.env.ALCEMY_URL||'http://127.0.0.1:8770')+'/'+encodeURIComponent('Помощник варки.html'));
 await page.waitForFunction(()=>!!JDB&&!!ST.mat);
 await page.evaluate(()=>mutate(()=>{ST.mat.herbs=[{k:'heal',l:1,q:5}];ST.mat.pools=[]}));
 assert.deepEqual(errors,[]);
 assert.match(await page.locator('#availability').innerText(),/Зелье лечения 1.1/);
 assert.equal(await page.locator('#avRecipe option').count(),1);
 assert.match(await page.locator('#out').innerText(),/Зелье лечения 1.1/);
 assert.doesNotMatch(await page.locator('#out').innerText(),/Выбери рецепт слева/);
 // Последнюю снятую отметку можно вернуть, не меняя фильтр и игровые ресурсы.
 const resources=await page.evaluate(()=>JSON.stringify({mat:ST.mat,bag:ST.bag,T:ST.T}));
 await page.locator('#avKnown').uncheck();
 assert.equal(await page.locator('#avKnown').isEnabled(),true);
 assert.equal(await page.locator('#avRecipe').inputValue(),'Зелье лечения 1.1');
 await page.locator('#avKnown').check();
 assert.equal(await page.locator('#avRecipe option').count(),1);
 await page.reload();await page.waitForFunction(()=>JDB&&ST.mat);
 assert.equal(await page.locator('#avKnown').isChecked(),true);
 assert.equal(await page.evaluate(()=>JSON.stringify({mat:ST.mat,bag:ST.bag,T:ST.T})),resources);
 await page.locator('#avKnown').uncheck();await page.locator('#avShowAll').click();
 assert.equal(await page.locator('#avMode').inputValue(),'all');
 await page.locator('#avKnown').check();await page.locator('#avMode').selectOption('known');
 await page.locator('#avQty').fill('6');await page.locator('#avQty').dispatchEvent('change');
 assert.match(await page.locator('#avShopping').innerText(),/1.*0,1 зм/);
 const logic=await page.evaluate(()=>{
  const old=JSON.stringify(ST);recipeReferences.setKnown(ST,recipeKey(D.find(c=>c.n==='Подмога')),true);ST.mat.herbs=[];
  // Для проверки двойного расхода нужна одна единица, независимо от настоящего запаса игрока.
  Object.assign(ST.mat.ess.find(e=>e.id==='e4'),{q:1,held:false});
  const aid=D.find(c=>c.n==='Подмога');const first=supply(aid,1);ST.mat.herbs.push({k:'heal',l:2,q:2});
  const ready=supply(aid,1);ST.mat.ess.find(e=>e.id==='e4').exp=ST.T-1;const expired=supply(aid,1);
  const before=JSON.stringify(ST);supply(aid,2);supply(D.find(c=>c.k==='fl'),1);const pure=before===JSON.stringify(ST);
  ST.mat.ess.find(e=>e.id==='e4').exp=null;const shared=supply({...aid,e:'Тело II + Тело II'},1).deficits.find(d=>d.n.startsWith('Эссенция')).q;
  const state=snapshot();validateSnapshot(state);let rejects=0;
  for(const bad of [{...state,version:2},{...state,state:{...state.state,bag:[{n:'x',who:'bad',q:1}]}},JSON.parse('{"format":"alcemy-helper","__proto__":{}}')])try{validateSnapshot(bad)}catch(e){rejects++}
  ST=JSON.parse(old);return {first:first.deficits.length,ready:ready.ready,expired:expired.ready,pure,rejects,shared};
 });
 assert.deepEqual(logic,{first:1,ready:true,expired:false,pure:true,rejects:3,shared:1});
 // Два требования, общая эссенция и два дополнительных трофея:
 // прежний жадный порядок давал ложный дефицит. Предпросмотр не списывает.
 const allocation=await page.evaluate(()=>{
  const old=ST.mat,oldKeys=ST.knownRecipes,oldRefs=ST.recipeReferences,oldM=$('m').value;
  try{
   $('m').value='2';
   const aid=D.find(c=>c.n==='Подмога');recipeReferences.setKnown(ST,recipeKey(aid),true);
   ST.mat={...old,herbs:[{k:'heal',l:2,q:4}],ess:[
    {id:'shared',n:'Общая',types:['Тело','Разум'],l:2,q:2},
    {id:'body',n:'Тело и Покров',types:['Тело','Покров'],l:3,q:2},
    {id:'mind',n:'Разум',types:['Разум'],l:2,q:1}
   ]};
   const before=JSON.stringify(ST.mat);
   const recipe={...aid,e:'Тело II + Разум II'};
   const full=supply(recipe,2),pure=JSON.stringify(ST.mat)===before;
   ST.mat.ess[1].held=true;ST.mat.ess[2].exp=ST.T;
   const restricted=supply(recipe,2);
   return {full:full.ready,pure,restricted:restricted.ready,
           missing:restricted.deficits.filter(d=>d.n.startsWith('Эссенция')).reduce((n,d)=>n+d.q,0)};
  }finally{ST.mat=old;if(oldKeys===undefined)delete ST.knownRecipes;else ST.knownRecipes=oldKeys;if(oldRefs===undefined)delete ST.recipeReferences;else ST.recipeReferences=oldRefs;$('m').value=oldM}
 });
 assert.deepEqual(allocation,{full:true,pure:true,restricted:false,missing:2});
 await page.locator('#avMode').selectOption('all');await page.locator('#avRecipe').selectOption('Подмога');
 assert.equal(await page.locator('#out h2').innerText(),'Подмога');
 await page.locator('#avRecipe').selectOption('Яд 1.1');
 assert.equal(await page.locator('#out h2').innerText(),'Яд 1.1');
 await page.locator('#avRecipe').selectOption('Подмога');
 await page.locator('#avKnown').check();
 assert(await page.evaluate(()=>knows(D.find(c=>c.n==='Щит веры'))));
 await page.reload();await page.waitForFunction(()=>JDB&&ST.mat);
 assert(await page.evaluate(()=>knows(D.find(c=>c.n==='Подмога'))));
 const save=await page.evaluate(async()=>{await JDB.collection('tracks').doc('test-root').set({name:'Корневая метка тест',group:'project',mode:'roll',target:30,current:0,done:false,log:[],cost:{type:'stage',mat:60,loss:[10,20,30]},rule:'СЛ 14'});return snapshot()});
 await page.locator('[data-tab="jour"]').click();
 const card=page.locator('.jc[data-id="test-root"]');await card.locator('input[aria-label="Сколько добавить"]').fill('11');
 await card.locator('select[aria-label="Исход подхода"]').selectOption('un');
 await card.getByRole('button',{name:'Добавить',exact:true}).click();
 await page.waitForFunction(()=>TR.find(t=>t.id==='test-root').current===5.5);
 const download=page.waitForEvent('download');await page.locator('#backupExport').click();const file=await download;const exported=JSON.parse(require('node:fs').readFileSync(await file.path(),'utf8'));assert.equal(exported.format,'alcemy-helper');assert.equal(exported.campaign,'talis');assert.equal(exported.ruleset,'telessia');assert.equal(exported.tracks.find(t=>t.id==='test-root').current,5.5);
 save.state.mat.gold=77.25;save.settings.m='2';save.settings.b=null;
 await page.locator('#backupFile').setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});
 await page.locator('#restoreApply').click();await page.waitForFunction(()=>ST.mat.gold===77.25&&TR.find(t=>t.id==='test-root').current===0);
 assert.equal(await page.locator('#b').inputValue(),'5','старое сохранение без бонуса: текущее значение +5');
 await page.reload();await page.waitForFunction(()=>JDB&&ST.mat);assert.equal(await page.evaluate(()=>ST.mat.gold),77.25);assert.equal(await page.locator('#b').inputValue(),'5');
 const rollback=await page.evaluate(()=>{
  // Импорт неизменённых треков больше не вызывает set. Меняем именно трек, чтобы отказ был реальным.
   const s=snapshot();s.state.mat.gold=22;s.tracks.find(t=>t.id==='test-root').current=2;window.oldJDB=JDB;let fail=true;
  JDB={collection:()=>({doc:id=>{
   const d=oldJDB.collection('tracks').doc(id);
   return {...d,set:async value=>{if(fail){fail=false;throw Error('Проверочный сбой записи')}return d.set(value)}};
  }})};return s;
 });
 await page.locator('#backupFile').setInputFiles({name:'rollback.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(rollback))});await page.locator('#restoreApply').click();
 await page.waitForFunction(()=>document.getElementById('restoreSummary').textContent.includes('Предыдущее состояние возвращено'));assert.equal(await page.evaluate(()=>ST.mat.gold),77.25);assert.equal(await page.evaluate(()=>TR.find(t=>t.id==='test-root').current),0);assert.equal(await page.evaluate(()=>restoreRaw()),null);await page.locator('#restoreCancel').click();await page.evaluate(()=>{JDB=oldJDB});
 // Ж-153: проверяем запрет до любых расходов, независимо от отображения кнопок.
 // Проверка реальных адаптеров исследования на отдельной копии состояния.
 // Специальные формы: проверка выбранного ресурса и подтверждение отклонения.
 const special=await page.evaluate(()=>{
  const old=ST;
  try{
   ST=JSON.parse(JSON.stringify(old));
   ST.mat.herbs=[];ST.mat.pools=[{k:'heal',min:1,v:2.5},{k:'poison',min:1,v:2.5}];
   ST.mat.ess=[{id:'ink-test',n:'Разум I',types:['Разум'],l:1,q:.5}];ST.mat.cat=[];
   const box=document.createElement('div');
   box.innerHTML='<select class="ie"><option value="ink-test">Разум I</option></select><span class="imsg"></span>';
   const plan=inkMaterialPlan(0,INK.price[0]),before=JSON.stringify(ST);
   const review=specialExpense(plan,box,'.ie',null),pure=JSON.stringify(ST)===before;
   const spent=applySpecialExpense(review,box);
   const shortage=specialExpense(plan,box,'.ie',null),request={kind:'ink',l:0,o:'ok'};
   const first=confirmSpecialExpense(box,shortage,request,'.imsg');
   ST.mat.ess.push({id:'ink-test',n:'Разум I',types:['Разум'],l:1,q:.25});
   const changed=specialExpense(plan,box,'.ie',null);
   const second=confirmSpecialExpense(box,changed,request,'.imsg');
   const third=confirmSpecialExpense(box,changed,request,'.imsg');
   return {ready:review.ready,pure,type:review.essType,spent:spent.includes('0,5'),
    pools:ST.mat.pools.length,missing:!shortage.ready,first,second,third};
  }finally{ST=old}
 });
 assert.deepEqual(special,{ready:true,pure:true,type:'Разум',spent:true,pools:0,missing:true,first:false,second:false,third:true});
 // Устаревший выбор сырья не должен списать соседнюю строку; удержанный
 // трофей не перерабатывается даже при сохранённом селекторе.
 const craftSelection=await page.evaluate(()=>{
  const old=ST;
  try{
   ST=JSON.parse(JSON.stringify(old));
   ST.mat.other=[{n:'Сырой катализатор I порядка',q:1},{n:'Другой трофей',q:1}];
   ST.mat.ess=[{id:'refine-test',n:'Трофей',types:['Разум'],l:2,q:1,st:'fresh'}];
   const catBox=document.createElement('div'),essBox=document.createElement('div');
   catForm(catBox);essForm(essBox);
   const selected=catBox.querySelector('.cr').value;
   ST.mat.other.shift();
   const before=JSON.stringify(ST);
   catBox.querySelector('.cout [data-o="ok"]').click();
   const safe=JSON.stringify(ST)===before,empty=catBox.querySelector('.cr').value==='';
   ST.mat.ess[0].held=true;
   const beforeEss=JSON.stringify(ST);
   essBox.querySelector('.eout [data-o="ok"]').click();
   const heldSafe=JSON.stringify(ST)===beforeEss;
   essBox._upd();
   return {selected,safe,empty,heldSafe,essEmpty:essBox.querySelector('.er').value==='',
     catWarning:catBox.querySelector('.cmsg').textContent.includes('Выбранное сырьё'),
     essWarning:essBox.querySelector('.emsg').textContent.includes('удержан')};
  }finally{ST=old}
 });
 assert.deepEqual(craftSelection,{selected:'0',safe:true,empty:true,heldSafe:true,essEmpty:true,catWarning:true,essWarning:true});
 // Долгая варка: старый обработчик не повторяет подход/финал и не
 // завершает проект из заменённого снимка. Не записываем тестовый ST в storage.
 const volumeActions=await page.evaluate(()=>{
  const old=ST,oldMutate=mutate,oldMessage=VOLMSG;
  let calls=0;
  try{
   ST=JSON.parse(JSON.stringify(old));
   ST.vol=[{id:'volume-test',kind:'ink',n:inkName(6),l:6,dc:19,volume:90,
     prog:75,marks:0,hitch:0,def:0,t0:ST.T,last:ST.T,log:[],ess:'Разум',spell:''}];
   ST.hrs={total:0,log:[],clock:false};ST.ledger={};ST.bag=[];VOLMSG='';
   const materials=JSON.stringify(ST.mat);
   mutate=fn=>{fn();calls++;return {before:'',journal:[]}};
   renderVol();
   const host=$('jvol'),go=host.querySelector('.vgo');
   host.querySelector('.vf').value='10';host.querySelector('.vt').value='19';
   go.click();go.click();
   const progress=ST.vol[0].prog, hours=ST.hrs.total;
   renderVol();
   const stale=host.querySelector('.vfin [data-o="un"]');
   ST.vol=JSON.parse(JSON.stringify(ST.vol)); // undo/import заменяет объекты
   stale.click();
   const staleSafe=ST.vol.length===1&&ST.bag.length===0;
   renderVol();
   const finish=host.querySelector('.vfin [data-o="un"]');
   finish.click();finish.click();
   return {calls,progress,hours,staleSafe,projects:ST.vol.length,doses:ST.bag.reduce((n,b)=>n+b.q,0),
     materialSafe:JSON.stringify(ST.mat)===materials,finalHours:ST.hrs.total};
  }finally{ST=old;mutate=oldMutate;VOLMSG=oldMessage;renderVol()}
 });
 assert.deepEqual(volumeActions,{calls:2,progress:94,hours:2,staleSafe:true,projects:0,doses:1,materialSafe:true,finalHours:2});
 const researchExpenseCheck=await page.evaluate(()=>{
  const old=ST;
  try{
   ST=JSON.parse(JSON.stringify(old));
   ST.mat.herbs=[{k:'heal',l:2,q:1}];
   ST.mat.pools=[];ST.mat.gold=20;ST.mat.reagents=3;
   ST.mat.ess=[{id:'common-test',n:'Общая',types:['Тело','Разум'],l:2,q:1},
    {id:'mind-test',n:'Разум',types:['Разум'],l:2,q:1}];
   const t={cost:{type:'probe',k:'heal',l:2,herbs:.5,ess:{type:'Тело',l:2},ess2:{type:'Разум',l:2},gold:5}};
   const before=JSON.stringify(ST), normal=costShort(t,1), double=costShort(t,2);
   const pure=JSON.stringify(ST)===before;
   const spent=spendProbe(t,1);
   return {normal,pure,doubleShort:double.some(x=>x.includes('Не хватает эссенции')),
     herbs:ST.mat.herbs[0].q,essences:ST.mat.ess.length,reagents:ST.mat.reagents,gold:ST.mat.gold,
     spent:spent.includes('реактивы монетами')};
  }finally{ST=old}
 });
 assert.deepEqual(researchExpenseCheck,{normal:[],pure:true,doubleShort:true,herbs:.5,
  essences:0,reagents:0,gold:18,spent:true});
 const research=await page.evaluate(async()=>{
  const oldKeys=ST.knownRecipes,oldRefs=ST.recipeReferences, oldMastery=$('m').value;
  ST.knownRecipes=['Зелье лечения 1.1'];delete ST.recipeReferences;recipeReferences.stamp(ST);$('m').value='3';
  const t={id:'test-basic-33',name:'Проверка последовательности',mode:'marks',target:4,current:0,done:false,cost:{type:'probe',k:'heal',l:3,herbs:.75,sample:'Зелье лечения 3.3'}};
  const p={...t,id:'test-poison-22',cost:{type:'probe',k:'poison',l:2,herbs:.5,sample:'Яд 2.2'}};
  const before=JSON.stringify(ST);
  const reason=researchBlock(t), separate=researchBlock(p);
  await probe(t,1,'тест');
  const unchanged=before===JSON.stringify(ST);
  const button=jCard(t);const disabled=[...button.querySelectorAll('button')].filter(b=>['успех +1','Добавить'].includes(b.textContent)).every(b=>b.disabled);
  const allowed=basicResearchBlock(t,3,['Зелье лечения 1.1','Зелье лечения 2.2'],[]);
  const above=basicResearchBlock(t,2,['Зелье лечения 2.2'],[]);
  const fromTrack=basicResearchBlock(t,3,['Зелье лечения 1.1'],[{id:'recipe-heal-22',done:true}]);
  const unrelated=basicResearchBlock({...t,cost:{...t.cost,sample:'Паук'}},1,[],[]);
  if(oldKeys===undefined)delete ST.knownRecipes;else ST.knownRecipes=oldKeys;if(oldRefs===undefined)delete ST.recipeReferences;else ST.recipeReferences=oldRefs;$('m').value=oldMastery;
  return {reason,separate,unchanged,disabled,allowed,above,fromTrack,unrelated};
 });
 assert.match(research.reason,/2\.2/);assert.match(research.separate,/Яд 1\.1/);
 assert.equal(research.unchanged,true);assert.equal(research.disabled,true);
 assert.equal(research.allowed,'');assert.match(research.above,/мастерства/);
 assert.equal(research.fromTrack,'');assert.equal(research.unrelated,'');
 const before=await page.evaluate(()=>JSON.stringify(ST));
 await page.locator('#backupFile').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"version":99}')});
 await page.waitForFunction(()=>document.getElementById('backupStatus').textContent.includes('Не восстановлено'));assert.equal(await page.evaluate(()=>JSON.stringify(ST)),before);
 const deepSave=await page.evaluate(()=>{const d=snapshot();let x={};for(let i=0;i<100;i++)x={child:x};d.extra=x;return JSON.stringify(d)});
 await page.locator('#backupFile').setInputFiles({name:'deep.json',mimeType:'application/json',buffer:Buffer.from(deepSave)});
 await page.waitForFunction(()=>document.getElementById('backupStatus').textContent.includes('слишком вложенный'));
 assert.equal(await page.evaluate(()=>JSON.stringify(ST)),before);
 assert.equal(await page.locator('#restoreDialog').evaluate(d=>d.open),false);
 const depth=await page.evaluate(()=>{const stack=[[snapshot(),0]];let max=0;while(stack.length){const [x,n]=stack.pop();if(x&&typeof x==='object'){max=Math.max(max,n);Object.values(x).forEach(v=>stack.push([v,n+1]))}}return max});
 assert(depth<10,`normal snapshot depth ${depth}`);
 assert.deepEqual(errors,[]);console.log('PASS: availability, shortages, shared formulas, expired stock, purity, validation, 5.5 progress, export, restore, persistence');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
