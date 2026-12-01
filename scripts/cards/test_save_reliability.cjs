// Реальные отказы localStorage, перенос ремёсел и безопасный вывод импортированного боя.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.env.ALCEMY_URL||'http://127.0.0.1:8770';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const contexts=[];
 async function open(){
  const context=await browser.newContext({viewport:{width:390,height:844}});contexts.push(context);
  const page=await context.newPage();page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));
  await page.route('https://**/*',r=>r.abort());await page.goto(base+'/'+encodeURIComponent('Помощник варки.html'));
  await page.waitForFunction(()=>JDB&&ST.mat);return page;
 }
 async function load(page,data){
  await page.locator('#backupFile').setInputFiles({name:'test-save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await page.locator('#restoreDialog').waitFor({state:'visible'});
 }
 async function restore(page,data){await load(page,data);await page.locator('#restoreApply').click();await page.locator('#restoreDialog').waitFor({state:'hidden'})}
 async function failWrites(page,key,once=false){
  await page.evaluate(({key,once})=>{window.originalSetItem=Storage.prototype.setItem;let failed=false;
   Storage.prototype.setItem=function(k,v){if(k===key&&(!once||!failed)){failed=true;throw new DOMException('Проверочный отказ','QuotaExceededError')}return window.originalSetItem.call(this,k,v)};
  },{key,once});
 }
 async function allowWrites(page){await page.evaluate(()=>{Storage.prototype.setItem=window.originalSetItem})}
 try{
  const writer=await open();
  const follower=await writer.context().newPage();
  await follower.route('https://**/*',r=>r.abort());
  await follower.goto(writer.url());
  await follower.locator('#localTabConflict').waitFor({state:'visible'});
  await follower.keyboard.press('Escape');
  assert.equal(await follower.locator('#localTabConflict').isVisible(),true);
  await writer.evaluate(async()=>{
   mutate(()=>{ST.mat.gold=20;ST.mat.reagents=0});
   await JDB.collection('tracks').doc('tab-probe').set({name:'Проба вкладки',group:'research',
    target:3,current:0,cost:{type:'probe',l:2,gold:5},log:[]});
   await probe(TR.find(t=>t.id==='tab-probe'),1,'успех');
  });
  const staleWrite=await follower.evaluate(()=>({
   action:mutate(()=>{ST.mat.gold=999}),
   stored:JSON.parse(localStorage.getItem('belt')).mat.gold,
  }));
  assert.deepEqual(staleWrite,{action:null,stored:15});
  await writer.close();
  await follower.locator('#localTabReload').click();
  await follower.waitForFunction(()=>JDB&&TR.some(t=>t.id==='tab-probe'&&t.current===1));
  assert.equal(await follower.locator('#localTabConflict').isVisible(),false);
  assert.equal(await follower.evaluate(()=>ST.mat.gold),15);
  await follower.close();
  const cloud=await open();
  await cloud.evaluate(()=>{
   window.cloudWrites=[];
   window.cloudReleases=[];
   DOC={set:payload=>new Promise((resolve,reject)=>{
    window.cloudWrites.push(payload);
    window.cloudReleases.push(ok=>ok?resolve():reject(Error('Нет связи')));
   })};
   mutate(()=>{ST.mat.gold=21});
  });
  await cloud.waitForFunction(()=>window.cloudWrites.length===1);
  await cloud.evaluate(()=>mutate(()=>{ST.mat.gold=22}));
  // Дожидаемся, когда вторая запись встанет в очередь, при первой без ответа.
  await cloud.waitForFunction(()=>saveT===null);
  assert.equal(await cloud.evaluate(()=>window.cloudWrites.length),1);
  await cloud.evaluate(()=>window.cloudReleases[0](false));
  await cloud.waitForFunction(()=>window.cloudWrites.length===2);
  assert.deepEqual(await cloud.evaluate(()=>window.cloudWrites.map(x=>JSON.parse(x.s).mat.gold)),[21,22]);
  assert.doesNotMatch(await cloud.locator('#savest').textContent(),/не сохранилось/);
  await cloud.evaluate(()=>{
   const remote={...ST,u:ST.u+1,mat:{...ST.mat,gold:99}};
   window.remoteBelt={exists:true,data:()=>({u:remote.u,s:JSON.stringify(remote)})};
   acceptCloudState(window.remoteBelt);
  });
  assert.equal(await cloud.evaluate(()=>ST.mat.gold),22);
  await cloud.evaluate(()=>window.cloudReleases[1](false));
  await cloud.waitForFunction(()=>$('savest').textContent.includes('осталось в этом браузере'));
  await cloud.evaluate(()=>acceptCloudState(window.remoteBelt));
  assert.equal(await cloud.evaluate(()=>JSON.parse(localStorage.getItem('belt')).mat.gold),22);
  assert.equal(await cloud.evaluate(()=>ST.mat.gold),22);
  await cloud.evaluate(()=>save());
  await cloud.waitForFunction(()=>window.cloudWrites.length===3);
  await cloud.evaluate(()=>window.cloudReleases[2](true));
  await cloud.waitForFunction(()=>$('savest').textContent==='сохранено в аккаунте');
  await cloud.evaluate(()=>acceptCloudState(window.remoteBelt));
  assert.equal(await cloud.evaluate(()=>ST.mat.gold),99);
  await cloud.evaluate(()=>{
   const remote={...ST,mat:{...ST.mat,gold:120}};
   const stored={u:remote.u,s:JSON.stringify(remote)};
   DOC={get:async()=>({exists:true,data:()=>stored}),set:async payload=>window.cloudWrites.push(payload)};
   mutate(()=>{ST.mat.gold=98});
  });
  await cloud.waitForFunction(()=>$('savest').textContent.includes('Версия в аккаунте изменилась'));
  assert.equal(await cloud.evaluate(()=>window.cloudWrites.length),3);
  assert.equal(await cloud.evaluate(()=>JSON.parse(localStorage.getItem('belt')).mat.gold),98);
  // Reload with a competing account revision. The dirty local copy must survive startup.
  await cloud.addInitScript(()=>{
   const local=JSON.parse(localStorage.getItem('belt'));
   const remote={...local,u:local.u+1,mat:{...local.mat,gold:120}};
   const doc={get:async()=>({exists:true,data:()=>({u:remote.u,s:JSON.stringify(remote)})}),
    set:async()=>{window.overwroteRemote=true},onSnapshot(){}};
   const db={collection:name=>name==='tracks'?{onSnapshot(fn){fn({docs:[]})}}:{doc:()=>doc}};
   window.claude={use:async name=>name==='db'?db:name==='user'?{id:async()=> 'test-account'}:null};
  });
  await cloud.reload();
  await cloud.waitForFunction(()=>DOC&&$('savest').textContent.includes('Версия в аккаунте изменилась'));
  assert.equal(await cloud.evaluate(()=>ST.mat.gold),98);
  assert.equal(await cloud.evaluate(()=>!!window.overwroteRemote),false);
  const resourceDownload=cloud.waitForEvent('download');
  await cloud.locator('#cloudRecover').click();
  const resourceFile=await resourceDownload;
  const localResources=JSON.parse(fs.readFileSync(await resourceFile.path(),'utf8'));
  assert.equal(localResources.format,'alcemy-conflict-resources');
  assert.equal(localResources.state.mat.gold,98);
  await cloud.waitForFunction(()=>ST.mat.gold===120&&$('cloudRecover').hidden);
  assert.equal(await cloud.evaluate(()=>!!window.overwroteRemote),false);
  assert.equal(await cloud.evaluate(()=>ls.get(CLOUD_PENDING)),null);
  assert.deepEqual(cloud.errors,[]);
  await cloud.close();
  // Облачная проба: потерянный ответ после записи трека, затем восстановление.
  const recovery=await open();
  await recovery.evaluate(async()=>{
   const id='formula-move-common';
   mutate(()=>{ST.mat.gold=20;ST.mat.reagents=0;hrs().clock=true;ST.knownRecipes=[];delete ST.recipeReferences;recipeReferences.stamp(ST)});
   await JDB.collection('tracks').doc(id).set({name:'Движение',group:'recipe',target:3,current:2,
    cost:{type:'probe',l:2,gold:5},log:[]});
   const stored=JSON.parse(localStorage.getItem('tracks'))[id];
   const server={row:stored,belt:{s:JSON.stringify(ST),u:ST.u}};
   localStorage.setItem('test-research-server',JSON.stringify(server));
  });
  await recovery.addInitScript(()=>{
   const key='test-research-server',read=()=>JSON.parse(localStorage.getItem(key)),write=x=>localStorage.setItem(key,JSON.stringify(x));
   const snap=x=>({exists:true,data:()=>x});
   const track={get:async()=>snap(read().row),set:async row=>{write({...read(),row});if(window.rejectTrackReply)throw Error('Ответ трека потерян')}};
   const belt={get:async()=>snap(read().belt),set:async value=>{write({...read(),belt:value});if(window.rejectBeltReply)throw Error('Ответ ресурсов потерян')},onSnapshot(){}};
   const db={collection:name=>name==='tracks'?{doc:()=>track,onSnapshot(fn){fn({docs:[{id:'formula-move-common',data:()=>read().row}]})}}:{doc:()=>belt}};
   window.claude={use:async name=>name==='db'?db:name==='user'?{id:async()=> 'test-research'}:null};
  });
  await recovery.reload();await recovery.waitForFunction(()=>DOC&&cloudAccount==='test-research'&&!cloudDirty&&!document.body.inert);
  const originalResearch=await recovery.evaluate(()=>({gold:ST.mat.gold,T:ST.T,hours:hrs().total}));
  await recovery.evaluate(()=>{window.rejectTrackReply=true});
  assert.equal(await recovery.evaluate(()=>probe(TR.find(t=>t.id==='formula-move-common'),1,'успех')),false);
  await recovery.locator('#cloudResearchRecovery').waitFor({state:'visible'});
  assert.equal(await recovery.evaluate(()=>ST.mat.gold),20);
  assert.equal(await recovery.evaluate(()=>JSON.parse(localStorage.getItem('test-research-server')).row.current),3);
  assert.ok(await recovery.evaluate(()=>cloudResearchRaw()));
  const incomplete=await recovery.evaluate(async()=>{
   const intent=cloudResearchRaw(),gold=ST.mat.gold;
   await $('backupExport').onclick();
   const exportStatus=$('backupStatus').textContent;
   $('lssOpen').onclick();
   const lssStatus=$('backupStatus').textContent;
   await $('restoreApply').onclick();
   return {intentUnchanged:cloudResearchRaw()===intent,goldUnchanged:ST.mat.gold===gold,
    exportStatus,lssStatus,restoreStatus:$('restoreSummary').textContent,lssOpen:$('lssDialog').open};
  });
  assert.equal(incomplete.intentUnchanged,true);assert.equal(incomplete.goldUnchanged,true);
  for(const message of [incomplete.exportStatus,incomplete.lssStatus,incomplete.restoreStatus])
   assert.match(message,/Сначала заверши незаписанную облачную операцию/);
  assert.equal(incomplete.lssOpen,false);
  const download=recovery.waitForEvent('download');
  await recovery.locator('#cloudResearchDownload').click();
  const recoveryFile=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
  assert.equal(recoveryFile.format,'alcemy-research-recovery');
  const sanitized=JSON.parse(recoveryFile.intent);
  const original=await recovery.evaluate(()=>JSON.parse(cloudResearchRaw()));
  assert.equal(original.account,'test-research');
  assert.equal(Object.hasOwn(sanitized,'account'),false);
  const {account,...remaining}=original;
  assert.equal(account,'test-research');
  assert.deepEqual(sanitized,remaining);
  await recovery.reload();
  await recovery.locator('#cloudResearchRecovery').waitFor({state:'visible'});
  await recovery.evaluate(()=>{window.rejectBeltReply=true});
  await recovery.locator('#cloudResearchRetry').click();
  await recovery.waitForFunction(()=>$('cloudResearchStatus').textContent.includes('Ответ ресурсов потерян'));
  assert.equal(await recovery.evaluate(()=>JSON.parse(JSON.parse(localStorage.getItem('test-research-server')).belt.s).mat.gold),15);
  await recovery.evaluate(()=>{window.rejectBeltReply=false});
  await recovery.locator('#cloudResearchRetry').click();
  await recovery.locator('#cloudResearchRecovery').waitFor({state:'hidden'});
  assert.deepEqual(await recovery.evaluate(()=>({gold:ST.mat.gold,T:ST.T,hours:hrs().total,progress:TR[0].current,known:knownRecipes().includes('Эликсир Движения · обычная'),pending:cloudResearchRaw()})),
   {gold:15,T:originalResearch.T+120,hours:originalResearch.hours+2,progress:3,known:true,pending:null});
  await recovery.evaluate(()=>$('undo').onclick());
  assert.deepEqual(await recovery.evaluate(()=>({gold:ST.mat.gold,T:ST.T,hours:hrs().total,progress:TR[0].current,known:knownRecipes().includes('Эликсир Движения · обычная'),pending:cloudResearchRaw()})),
   {...originalResearch,progress:2,known:false,pending:null});
  assert.deepEqual(recovery.errors,[]);
  await recovery.close();
  const page=await open();
  await page.evaluate(async()=>{await JDB.collection('tracks').doc('quota-test').set({name:'Проверка',group:'project',target:10,current:1,log:[]})});
  await failWrites(page,'tracks');
  const quota=await page.evaluate(async()=>({ok:await jUpdate('quota-test',{current:2}),current:TR.find(t=>t.id==='quota-test').current,status:$('jstat').textContent}));
  assert.equal(quota.ok,false);assert.equal(quota.current,1);assert.match(quota.status,/Не сохранено.*переполнено/);
  const ghost=await page.evaluate(async()=>{const action=mutate(()=>logx('проверка отмены'));const ok=await jAdd(TR.find(t=>t.id==='quota-test'),1,'проверка',action);return {ok,ghost:action.journal.length>0}});
  assert.deepEqual(ghost,{ok:false,ghost:false});await allowWrites(page);
  // Расход, рабочие часы и отметка локальной пробы сохраняются одной записью.
  const research=await open();
  const researchId='research-transaction';
  await research.evaluate(async id=>{
   await JDB.collection('tracks').doc(id).set({name:'Проверка пробы',group:'research',target:3,current:0,
    cost:{type:'probe',l:2,gold:5},log:[]});
   mutate(()=>{ST.mat.gold=20;ST.mat.reagents=0;hrs().clock=true});
  },researchId);
  const readResearch=()=>research.evaluate(id=>({
   gold:ST.mat.gold,time:ST.T,hours:hrs().total,progress:TR.find(t=>t.id===id).current,
  }),researchId);
  const applyResearch=()=>research.evaluate(id=>probe(TR.find(t=>t.id===id),1,'успех'),researchId);
  const beforeResearch=await readResearch();
  await failWrites(research,'tracks');
  assert.equal(await applyResearch(),false);
  assert.deepEqual(await readResearch(),beforeResearch);
  await allowWrites(research);
  await failWrites(research,'belt');
  assert.equal(await applyResearch(),true);
  const completed={...beforeResearch,gold:15,time:beforeResearch.time+120,hours:beforeResearch.hours+2,progress:1};
  assert.deepEqual(await readResearch(),completed);
  assert.match(await research.locator('#savest').textContent(),/сохранено в этом браузере/);
  await allowWrites(research);
  await failWrites(research,'tracks');
  await research.evaluate(()=>$('undo').onclick());
  assert.deepEqual(await readResearch(),completed);
  await allowWrites(research);
  // Старое зеркало может быть без номера версии состояния.
  await research.evaluate(()=>{
   const old=JSON.parse(localStorage.getItem('belt'));
   delete old.u;
   localStorage.setItem('belt',JSON.stringify(old));
  });
  // Даже если зеркало ресурсов не записалось, прогресс и расход переживают перезагрузку вместе.
  await research.reload();await research.waitForFunction(()=>JDB&&ST.mat);
  assert.deepEqual(await readResearch(),completed);
  assert.equal(await applyResearch(),true);
  await research.evaluate(()=>$('undo').onclick());
  assert.deepEqual(await readResearch(),completed);
  await research.reload();await research.waitForFunction(()=>JDB&&ST.mat);
  assert.deepEqual(await readResearch(),completed);
  await research.evaluate(async id=>{
   const sample='Проверочный образец';
   await JDB.collection('tracks').doc(id).update({cost:{sample}});
   mutate(()=>ST.bag.push({who:'p1',n:sample,q:2}));
  },researchId);
  const useSample=()=>research.evaluate(id=>sampleBtn(TR.find(t=>t.id===id)).onclick(),researchId);
  const sampleState=()=>research.evaluate(id=>{
   const row=TR.find(t=>t.id===id);
   return {q:ST.bag.find(b=>b.n===row.cost.sample).q,used:row.sampleUsed??false,progress:row.current};
  },researchId);
  await failWrites(research,'tracks');
  assert.equal(await useSample(),false);
  assert.deepEqual(await sampleState(),{q:2,used:false,progress:1});
  await allowWrites(research);
  assert.equal(await useSample(),true);
  assert.deepEqual(await sampleState(),{q:1,used:true,progress:2});
  await research.evaluate(()=>$('undo').onclick());
  assert.deepEqual(await sampleState(),{q:2,used:false,progress:1});
  assert.deepEqual(research.errors,[]);
  // Все формы с практикой используют согласованную запись, включая удаление долгого проекта.
  const special=await open();
  for(const kind of ['ink','antidote','long-ink','long-elixir']){
   await special.evaluate(kind=>{
    const long=kind.startsWith('long-'),level=long?6:4;
    $('m').value=String(level);
    mutate(()=>{
     ST.mat.herbs=[{k:'heal',l:4,q:1000},{k:'poison',l:4,q:1000}];
     ST.mat.ess=[{id:'special-test',n:'Проверочная эссенция',types:['Разум'],l:4,q:5}];
     ST.mat.cat=[1,2].map(o=>({id:'special-cat-'+o,o,used:0}));
     ST.vol=long?[{id:'special-volume',kind:kind==='long-ink'?'ink':'elixir',
      n:kind==='long-ink'?inkName(level):D.find(c=>c.k==='eff'&&c.l===level).n,l:level,
      dc:19,volume:90,prog:90,marks:0,hitch:0,def:0,t0:ST.T,last:ST.T,log:[]}]:[];
    });
    tab('jour');
    if(kind==='ink'){
     $('jink').querySelector('.il').value='4';
     $('jink')._upd();
    }
   },kind);
   const read=()=>special.evaluate(()=>({state:ST,tracks:TR}));
   const submit=()=>special.evaluate(kind=>{
    const selectors={ink:'#jink .iout [data-o="ok"]',antidote:'#janti .aout [data-o="ok"]',
     'long-ink':'#jvol .vfin [data-o="ok"]','long-elixir':'#jvol .vfin .rgo'};
    if(kind==='long-elixir')document.querySelector('#jvol .vfin [data-k="ok"]').value='1';
    return document.querySelector(selectors[kind]).onclick();
   },kind);
   const before=await read();
   await failWrites(special,'tracks');
   await submit();
   assert.deepEqual(await read(),before,kind);
   assert.match(await special.locator('.imsg,.amsg,#jvol .vmsg,#jvol .rmsg').allTextContents().then(x=>x.join(' ')),/Варка не сохранена/);
   await allowWrites(special);
   await submit();
   const after=await read(),level=kind.startsWith('long-')?6:4;
   const progress=x=>x.tracks.find(t=>t.id===`mastery-${level}-${level+1}`)?.current||0;
   assert.equal(progress(after)-progress(before),kind==='long-elixir'?1:0.5,kind);
   assert.equal(after.state.bag.reduce((sum,b)=>sum+b.q,0),before.state.bag.reduce((sum,b)=>sum+b.q,0)+1,kind);
   assert.equal(after.state.vol.length,0,kind);
   await special.evaluate(()=>$('undo').onclick());
   const undone=await read();
   assert.equal(progress(undone),progress(before),kind);
   assert.deepEqual({...undone.state,u:before.state.u},before.state,kind);
  }
  assert.deepEqual(special.errors,[]);
  // Две быстрые варки и ручная запись образуют три независимых изменения журнала.
  // Первую запись задерживаем до регистрации второй варки.
  const undoPage=await open();
  const writes=await undoPage.evaluate(async()=>{
   const id='mastery-2-3', db=JDB, col=db.collection('tracks');
   await col.doc(id).set({name:'Мастерство 2 → 3',group:'mastery',target:15,current:4,log:[]});
   let release;
   const waiting=new Promise(resolve=>{release=resolve});
   let signal;
   const started=new Promise(resolve=>{signal=resolve});
   let first=true;
   JDB={collection:()=>({...col,doc:key=>{
    const doc=col.doc(key);
    return {...doc,update:async patch=>{
     if(first&&key===id){first=false;signal();await waiting}
     return doc.update(patch);
    }};
   }})};
   try{
    hrs().clock=true;
    const start=ST.T;
    const brew=()=>{
     const form=$('jrec'), submit=form.querySelector('.rgo').onclick;
     const pending=submit();
     return form.dataset.armed==='1'?submit():pending;
    };
    const prepare=()=>{
     const input=document.querySelector('#jrec .rn');
     input.value='Зелье лечения 2.2';
     input.dispatchEvent(new Event('input'));
     const count=document.querySelector('#jrec [data-k=ok]');
     count.value='1';
     count.dispatchEvent(new Event('input'));
    };
    prepare();const firstBrew=brew();
    await Promise.race([started,firstBrew.then(()=>{throw Error("Первая варка не записалась в журнал")})]);
    prepare();const secondBrew=brew();
    const manual=jAdd(TR.find(t=>t.id===id),1,'Отдельная ручная запись');
    const locked=$('undo').disabled;
    await $('undo').onclick();
    release();await Promise.all([firstBrew,secondBrew,manual]);
    return {start,locked,current:TR.find(t=>t.id===id).current,elapsed:ST.T-start,
      linked:UNDO.slice(-2).map(action=>action.journal.length)};
   }finally{JDB=db}
  });
  assert.deepEqual(writes,{start:writes.start,locked:true,current:7,elapsed:240,linked:[1,1]});
  await failWrites(undoPage,'tracks',true);
  await undoPage.evaluate(()=>$('undo').onclick());
  assert.equal(await undoPage.evaluate(()=>ST.T),writes.start+240,'отказ журнала сохраняет состояние для повторной отмены');
  assert.equal(await undoPage.evaluate(()=>TR.find(t=>t.id==='mastery-2-3').current),7);
  await allowWrites(undoPage);
  await undoPage.evaluate(()=>$('undo').onclick());
  assert.equal(await undoPage.evaluate(()=>ST.T),writes.start+120);
  assert.equal(await undoPage.evaluate(()=>TR.find(t=>t.id==='mastery-2-3').current),6);
  await undoPage.evaluate(()=>$('undo').onclick());
  assert.equal(await undoPage.evaluate(()=>ST.T),writes.start);
  assert.equal(await undoPage.evaluate(()=>TR.find(t=>t.id==='mastery-2-3').current),5,'ручная запись остаётся');
  assert.deepEqual(undoPage.errors,[]);
  const oldGold=await page.evaluate(()=>JSON.parse(localStorage.getItem('belt')).mat.gold);
  await failWrites(page,'belt');
  await page.evaluate(()=>mutate(()=>{ST.mat.gold=12.34}));
  assert.match(await page.locator('#savest').innerText(),/Не сохранено в браузере/);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('belt')).mat.gold),oldGold);
  // Отказ обоих способов хранения не должен обещать локальную копию.
  await page.evaluate(()=>{DOC={set:async()=>{throw Error('Нет связи')}};save()});
  await page.waitForFunction(()=>$('savest').textContent.includes('ни в аккаунте, ни в браузере'));
  await page.evaluate(()=>{DOC={set:async()=>{}};save()});
  await page.waitForFunction(()=>$('savest').textContent.includes('Сохранено в аккаунте; в браузере не сохранилось'));
  await page.evaluate(()=>{DOC=null});await allowWrites(page);
  await page.reload();await page.waitForFunction(()=>JDB&&ST.mat);
  assert.equal(await page.evaluate(()=>ST.mat.gold),oldGold);
  assert.equal(await page.evaluate(()=>TR.find(t=>t.id==='quota-test').current),1);
  // Заполняем ремёсла через настоящие формы и скачиваем общий JSON.
  await page.locator('[data-section="craft"]').click();await page.locator('[data-tab="smith"]').click();const smith=page.locator('#craft-smith');
  await smith.locator('#d20').fill('10');await smith.locator('#add').click();
  const progress=await smith.locator('#o-p').innerText();assert.equal(progress,'22/100');
  await page.locator('[data-tab="scroll"]').click();const scroll=page.locator('#craft-scroll');
  await scroll.locator('#when').selectOption('rush');await scroll.locator('#ink').selectOption('2|4');
  if(await page.locator('#backupExport').isHidden())await page.locator('#mobileTools').click();
  const downloaded=page.waitForEvent('download');await page.locator('#backupExport').click();
  const save=JSON.parse(fs.readFileSync(await (await downloaded).path(),'utf8'));
  assert.equal(save.crafts.version,1);assert.equal(save.crafts.smith.rolls[0].d,10);assert.equal(save.crafts.scroll.when,'rush');
  const fresh=await open();await restore(fresh,save);
  assert.equal(await fresh.locator('#craft-scroll #when').inputValue(),'rush');
  assert.equal(await fresh.locator('#craft-scroll #o-cost').innerText(),'60 зм');
  await fresh.locator('[data-section="craft"]').click();await fresh.locator('[data-tab="smith"]').click();assert.equal(await fresh.locator('#craft-smith #o-p').innerText(),progress);
  await fresh.reload();await fresh.waitForFunction(()=>JDB&&ST.mat);
  assert.equal(await fresh.locator('#craft-smith #o-p').innerText(),progress);
  // Старые JSON не очищают уже перенесённую работу. Явное null в новом очищает.
  const legacy=structuredClone(save);delete legacy.crafts;
  await restore(fresh,legacy);assert.equal(await fresh.locator('#craft-smith #o-p').innerText(),progress);
  const empty=structuredClone(save);empty.crafts={version:1,smith:null,scroll:null};await restore(fresh,empty);
  assert.equal(await fresh.locator('#craft-smith #o-p').innerText(),'0/100');
  assert.equal(await fresh.locator('#craft-scroll #when').inputValue(),'2h');
  await restore(fresh,save);
  // Ошибка после записи ремёсел откатывает также настройки, планы и видимые формы.
  const before=await fresh.evaluate(()=>snapshot()),bad=structuredClone(empty);bad.settings.b='7';bad.state.mat.gold=77;
  await load(fresh,bad);await failWrites(fresh,'b',true);await fresh.locator('#restoreApply').click();
  await fresh.waitForFunction(()=>$('restoreSummary').textContent.includes('Предыдущее состояние возвращено'));
  await allowWrites(fresh);await fresh.locator('#restoreCancel').click();
  assert.equal(await fresh.evaluate(()=>ST.mat.gold),before.state.mat.gold);
  assert.equal(await fresh.locator('#b').inputValue(),before.settings.b||'5');
  assert.equal(await fresh.locator('#craft-smith #o-p').innerText(),progress);
  assert.equal(await fresh.locator('#craft-scroll #when').inputValue(),'rush');
  await fresh.reload();await fresh.waitForFunction(()=>JDB&&ST.mat);
  assert.equal(await fresh.locator('#craft-smith #o-p').innerText(),progress);
  // Двойной отказ: импорт дошёл до настроек, компенсация не может вернуть belt.
  const recoveryBefore=await fresh.evaluate(()=>snapshot()),damaged=structuredClone(recoveryBefore);
  damaged.state.mat.gold=77;damaged.settings.b='7';
  damaged.tracks=[{id:'new-import-track',name:'Импорт',group:'research',mode:'count',current:1,target:3,log:[]}];
  await load(fresh,damaged);
  await fresh.evaluate(()=>{
   window.originalSetItem=Storage.prototype.setItem;let beltWrites=0;
   Storage.prototype.setItem=function(k,v){
    if(k==='b'||k==='belt'&&++beltWrites>1)throw Error('Проверочный двойной отказ');
    return window.originalSetItem.call(this,k,v);
   };
  });
  await fresh.locator('#restoreApply').click();
  await fresh.locator('#restoreRecovery').waitFor({state:'visible'});
  assert.ok(await fresh.evaluate(()=>restoreRaw()));
  assert.match(await fresh.locator('#restoreRecoveryStatus').innerText(),/Откат не завершён/);
  assert.equal(await fresh.evaluate(()=>JSON.parse(restoreRaw()).account),null,'local intent has no account identifier');
  await fresh.reload();await fresh.locator('#restoreRecovery').waitFor({state:'visible'});
  const blocked=await fresh.evaluate(async()=>{
   const raw=restoreRaw(),before=JSON.stringify(ST);
   mutate(()=>{ST.mat.gold=999});
   await $('backupExport').onclick();$('lssOpen').onclick();
   return {same:before===JSON.stringify(ST)&&raw===restoreRaw(),lss:$('lssDialog').open};
  });
  assert.deepEqual(blocked,{same:true,lss:false});
  const rollbackFile=fresh.waitForEvent('download');
  await fresh.locator('#restoreRecoveryDownload').click();
  const savedOld=JSON.parse(fs.readFileSync(await (await rollbackFile).path(),'utf8'));
  assert.deepEqual(savedOld.state,recoveryBefore.state);
  // Неизвестное изменение после сбоя не должно быть затёрто откатом.
  await fresh.evaluate(()=>{localStorage.setItem('b','29')});
  await fresh.locator('#restoreRecoveryRetry').click();
  await fresh.waitForFunction(()=>$('restoreRecoveryStatus').textContent.includes('ручная сверка'));
  assert.equal(await fresh.evaluate(()=>ls.get('b')),'29');
  assert.ok(await fresh.evaluate(()=>restoreRaw()));
  await fresh.evaluate(()=>{
    const value=JSON.parse(restoreRaw()).stored.b;
    if(value===null)localStorage.removeItem('b');else localStorage.setItem('b',value);
  });
  await fresh.locator('#restoreRecoveryRetry').click();
  await fresh.waitForFunction(()=>$('restoreRecoveryRetry').disabled===false);
  const recoveryDiagnostic=await fresh.evaluate(()=>{
    const p=JSON.parse(restoreRaw()||'null');
    return {open:$('restoreRecovery').open,status:$('restoreRecoveryStatus').textContent,
      mismatched:p?restoreKeys.filter(k=>{const v=localStorage.getItem(k);return v!==p.stored[k]&&v!==p.target[k]}):[]};
  });
  assert.equal(recoveryDiagnostic.open,false,JSON.stringify(recoveryDiagnostic));
  const recovered=await fresh.evaluate(()=>snapshot());
  assert.deepEqual(recovered.state,recoveryBefore.state);
  assert.deepEqual(recovered.tracks,recoveryBefore.tracks);
  assert.deepEqual(recovered.crafts,recoveryBefore.crafts);
  assert.equal(await fresh.evaluate(()=>restoreRaw()),null);
  console.log('PASS import recovery: persistent failed compensation, reload, blocked export, conflict, exact rollback');
  // Враждебная строка импортируется как текст; обработчик не попадает в DOM.
  const hostile=await fresh.evaluate(()=>snapshot());
  const payload='<img src=x onerror="window.importExecuted=true">';
  hostile.state.fight={on:true,round:1,heals:[],coats:[],now:[payload]};hostile.settings.tab='belt';
  await restore(fresh,hostile);
  assert.equal(await fresh.locator('#fight .fnow').innerText(),payload);
  assert.equal(await fresh.locator('#fight .fnow img').count(),0);
  assert.equal(await fresh.evaluate(()=>window.importExecuted),undefined);
  for(const invalid of [{now:[{}]},{heals:[null]},{coats:[{who:'p1',n:'яд',ctl:false,left:'<img>'}]}]){
   const data=structuredClone(hostile);Object.assign(data.state.fight,invalid);
   await fresh.locator('#backupFile').setInputFiles({name:'bad-fight.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
   await fresh.waitForFunction(()=>$('backupStatus').textContent.includes('Не восстановлено'));
   assert.equal(await fresh.locator('#restoreDialog').evaluate(d=>d.open),false);
  }
  // Ошибки записи встроенных ремёсел видны рядом с их формами.
  await failWrites(fresh,'smith-log-5');await fresh.locator('[data-section="craft"]').click();await fresh.locator('[data-tab="smith"]').click();
  await fresh.locator('#craft-smith #d20').fill('10');await fresh.locator('#craft-smith #add').click();
  assert.match(await fresh.locator('#craft-smith [role="status"]').innerText(),/Не удалось сохранить кузню/);
  assert.equal(await fresh.evaluate(()=>snapshot().crafts.smith.rolls.length),2,'backup includes the unsaved new roll');await allowWrites(fresh);
  await failWrites(fresh,'scroll-calc-3');await fresh.locator('[data-tab="scroll"]').click();
  await fresh.locator('#craft-scroll #when').selectOption('short');
  assert.match(await fresh.locator('#craft-scroll [role="status"]').innerText(),/Не удалось сохранить свитки/);
  assert.equal(await fresh.evaluate(()=>snapshot().crafts.scroll.when),'short');await allowWrites(fresh);
  assert.deepEqual(page.errors,[]);assert.deepEqual(fresh.errors,[]);
  console.log('PASS: storage failures, truthful status, linked and retried undo, craft export to fresh browser, legacy/null, rollback and reload, imported HTML stays text');
 }finally{for(const c of contexts)await c.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
