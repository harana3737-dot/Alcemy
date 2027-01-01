// Конечный LSS сессии17: импорт не выдаёт подарки дважды и не повторяет расходы.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const base=process.env.ALCEMY_URL||'http://127.0.0.1:8770';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']});
 try{
  const context=await browser.newContext({acceptDownloads:true}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.fulfill({status:200,body:''}));
  await page.goto(base+'/'+encodeURIComponent('Помощник варки.html'));await page.waitForFunction(()=>JDB&&ST.mat);
  const file=path.resolve(__dirname,'../../Источники/Сохранения/alcemy-save-2026-11-09-session17.json');
  async function restore(snapshot=file){
   await page.locator('#backupFile').setInputFiles(snapshot);await page.locator('#restoreDialog').waitFor({state:'visible'});
   const download=page.waitForEvent('download');await page.locator('#restoreApply').click();await download;
   await page.locator('#restoreDialog').waitFor({state:'hidden'});
  }
  async function check(){
   const a=await page.evaluate(()=>({hp:talis().hp,sp:talis().sp+talis().meta,slots:talis().slots,gold:ST.mat.gold,
    q:['Зелье 3.3','Зелье лечения 2.2','Зелье лечения 1.1'].map(n=>ST.bag.filter(b=>b.who==='p1'&&b.n===n).reduce((a,b)=>a+b.q,0)),
    growth:TR.find(t=>t.id==='mastery-2-3').current,known22:ST.knownRecipes.some(n=>/2\.2/.test(n))}));
   assert.deepEqual(a,{hp:41,sp:3,slots:{1:1,2:1,3:0},gold:108.18,q:[2,2,2],growth:4,known22:false});
  }
  await restore();await check();await page.reload();await page.waitForFunction(()=>JDB&&ST.mat);await check();
  // В действующей сумке расходы уже внесены, но метка старой версии листа осталась.
  const old=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../Источники/Сохранения/alcemy-save-2026-11-02-recovered.json'),'utf8'));
  await page.evaluate(old=>mutate(()=>{ST.seed=old.seed;ST.seedQ=old.seedQ}),old.state);
  await page.reload();await page.waitForFunction(()=>JDB&&ST.mat);await check();
  await restore();await check();
  const current=path.resolve(__dirname,'../../Источники/Сохранения/alcemy-save-2026-11-22-talis-inventory.json');
  for(let i=0;i<2;i++){
   await restore(current);await page.reload();await page.waitForFunction(()=>JDB&&ST.mat&&TR.length);
   const now=await page.evaluate(()=>{
    const c=ST.mat.cat.find(x=>x.id==='brass-catalyst-20261122');
    return {gold:ST.mat.gold,hp:talis().hp,sp:sorceryTotal(),cap:cmax(c),safe:stab(c),
     growth:TR.find(t=>t.id==='mastery-2-3').current,tough:TR.find(t=>t.id==='project-tough').current,
     hours:ST.hrs.undated[0].h,total:ST.hrs.total,T:ST.T,
     shadow:ST.mat.ess.some(e=>e.n==='Сгусток удержанной тени')};
   });
   assert.deepEqual(now,{gold:77.79,hp:42,sp:6,cap:3,safe:3,growth:5,tough:44,
    hours:10,total:20,T:old.state.T,shadow:false});
   await page.locator('[data-tab="jour"]').click();
   assert.match(await page.locator('#jhrs').innerText(),/Сводные часы.*10 ч/s);
  }
  const session18=path.resolve(__dirname,'../../Источники/Сохранения/alcemy-save-2026-11-23-session18.json');
  await restore(session18);
  await page.reload();
  await page.waitForFunction(()=>JDB&&ST.mat&&TR.length);
  assert.deepEqual(await page.evaluate(()=>({
    day:dayOf(ST.T),minute:ST.T%1440,hours:ST.hrs.total,gold:ST.mat.gold,
    talisWarCaster:TR.find(t=>t.id==='project-war-caster').current,
  })),{day:17,minute:480,hours:20,gold:77.79,talisWarCaster:6});
  const session19=path.resolve(__dirname,'../../Источники/Сохранения/alcemy-save-2026-11-29-session19-material-history.json');
  for(let i=0;i<2;i++){
   await restore(session19);
   await page.reload();
   await page.waitForFunction(()=>JDB&&ST.mat&&TR.length);
   const latest=await page.evaluate(()=>({
    hp:talis().hp,sp:sorceryTotal(),gold:ST.mat.gold,reagents:ST.mat.reagents,hours:ST.hrs.total,
    day:dayOf(ST.T),minute:ST.T%1440,
    bonus:+$('b').value,lab:$('anar').checked,
    ready:['Бдительный отдых','Кинетический рывок','Паук'].map(name=>knows(D.find(c=>c.n===name))),
    doses:['Бдительный отдых','Кинетический рывок','Паук'].map(name=>ST.bag.find(b=>b.n===name)?.q||0),
    progress:['mastery-2-3','formula-mind-common','formula-move-common','project-tough','project-war-caster']
      .map(id=>TR.find(t=>t.id===id).current),
   }));
   await page.locator('[data-tab="jour"]').click();
   assert.match(await page.locator('#jhrs tbody').innerText(),/17–19\s+25 ч\s+151 зм/);
   assert.match(await page.locator('#jhrs tbody').innerText(),/травы у Магды.*\s+0 ч\s+60 зм/i);
   assert.match(await page.locator('#jhrs tfoot').innerText(),/Всего учтено\s+45 ч\s+421 зм/);
   const [progress, , , ingredients]=await page.evaluate(()=>lssBlocks().map(block=>block.x));
   assert.match(progress,/Калибровка: 30 из 30.*завершено/);
   assert.match(progress,/Драконья настройка: 38 из 45/);
   assert.match(progress,/Интеграция: 0 из 60/);
   assert.match(progress,/Бдительный отдых II — вариант освоен/);
   assert.match(ingredients,/Реактивы — на 20 зм/);
   assert.match(ingredients,/у Анариэль/);
   assert.deepEqual(latest,{hp:52,sp:7,gold:151.78,reagents:20,hours:45,day:20,minute:360,bonus:7,lab:true,
    ready:[true,true,true],doses:[0,2,1],progress:[12.5,3,4,50,14]});
  }
  assert.deepEqual(await page.evaluate(()=>{
   const held=ST.mat.ess.find(e=>e.id==='e4');
   const before=ST.mat.gold;
   spendProbe({cost:{gold:5}},1);
   return [ST.mat.reagents,ST.mat.gold===before,essMatch(held,'Тело')];
  }),[15,true,false]);
  // Текущий указатель проверяется в реальном браузере, а не только валидатором JSON.
  const saves=path.resolve(__dirname,'../../Источники/Сохранения');
  const pointer=JSON.parse(fs.readFileSync(path.join(saves,'current.json'),'utf8'));
  const currentFile=path.join(saves,pointer.snapshot);
  const data=JSON.parse(fs.readFileSync(currentFile,'utf8'));
  const expected={
   gold:data.state.mat.gold,hp:data.state.talis.hp,sp:data.state.talis.sp+data.state.talis.meta,
   slots:data.state.talis.slots,T:data.state.T,hours:data.state.hrs.total,reagents:data.state.mat.reagents,
   herbs:data.state.mat.herbs.map(h=>({k:h.k,l:h.l,q:h.q})),
   ess:data.state.mat.ess.map(e=>({id:e.id,q:e.q,st:e.st,note:e.note||''})),
   cat:data.state.mat.cat.map(c=>({id:c.id,o:c.o,stable:c.stable,used:c.used,risk:c.risk??5})),
   other:data.state.mat.other.map(e=>({n:e.n,q:e.q,note:e.note||''})),
   growth:data.tracks.find(t=>t.id==='mastery-2-3').current,
   root2:data.tracks.find(t=>t.id==='project-root-2').current
  };
  for(let i=0;i<2;i++){
   await restore(currentFile);await page.reload();await page.waitForFunction(()=>JDB&&ST.mat&&TR.length);
   const live=await page.evaluate(()=>({
    gold:ST.mat.gold,hp:talis().hp,sp:sorceryTotal(),slots:talis().slots,T:ST.T,hours:ST.hrs.total,reagents:ST.mat.reagents,
    herbs:ST.mat.herbs.map(h=>({k:h.k,l:h.l,q:h.q})),
    ess:ST.mat.ess.map(e=>({id:e.id,q:e.q,st:e.st,note:e.note||''})),
    cat:ST.mat.cat.map(c=>({id:c.id,o:c.o,stable:c.stable,used:c.used,risk:c.risk??5})),
    other:ST.mat.other.map(e=>({n:e.n,q:e.q,note:e.note||''})),
    growth:TR.find(t=>t.id==='mastery-2-3').current,root2:TR.find(t=>t.id==='project-root-2').current
   }));
   assert.deepEqual(live,expected,'current pointer survives repeated browser import and reload');
  }
  console.log('PASS: current snapshot pointer, raw trophies, resources and notes after two browser imports and reloads');
  assert.deepEqual(errors,[]);await context.close();
  console.log('PASS: session17 LSS resources, pooled points, gift once, no duplicate consumption, reload and repeated import');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
