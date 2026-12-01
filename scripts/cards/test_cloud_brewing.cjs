// Настоящие формы + управляемый имитатор облака, не живой аккаунт/CAS.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.ALCEMY_URL||'http://127.0.0.1:8770';
const key='test-cloud-brewing';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
  const completed=[];
  for(const kind of ['brew','ink','antidote','long-ink','long-elixir']){
   const context=await browser.newContext({viewport:{width:390,height:844}});
   try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://**/*',r=>r.abort());
    await page.goto(base+'/'+encodeURIComponent('Помощник варки.html'));
    await page.waitForFunction(()=>JDB&&ST.mat&&!document.body.inert);
    const level=kind.startsWith('long-')?6:kind==='brew'?2:4;
    const id='mastery-'+level+'-'+(level+1);
    await page.evaluate(({kind,level,id,key})=>{
     $('m').value=String(level);ls.set('m',String(level));
     mutate(()=>{
      ST.mat.herbs=[{k:'heal',l:level,q:1000},{k:'poison',l:level,q:1000}];
      ST.mat.ess=[{id:'cloud-ess',n:'Проверочная эссенция',types:['Разум'],l:level,q:5}];
      ST.mat.cat=[1,2,3].map(o=>({id:'cloud-cat-'+o,o,used:0}));
      ST.vol=kind.startsWith('long-')?[{id:'cloud-volume',kind:kind==='long-ink'?'ink':'elixir',
       n:kind==='long-ink'?inkName(level):D.find(c=>c.k==='eff'&&c.l===level).n,l:level,
       dc:19,volume:90,prog:90,marks:0,hitch:0,def:0,t0:ST.T,last:ST.T,log:[]}]:[];
      hrs().clock=true;
      matInit(); // Снимок уже прошёл штатные миграции, не создаём лишнюю запись при старте.
      delete ST.ledger; // Старый формат без учёта по дням.
     });
     // Обычная варка создаёт первый трек; остальные используют существующий.
     const row=kind==='brew'?null:{...masteryTrackData(level),current:2};
     localStorage.setItem(key,JSON.stringify({id,row,belt:{s:JSON.stringify(ST),u:ST.u},trackWrites:0,beltWrites:0}));
    },{kind,level,id,key});
    await page.addInitScript(key=>{
     const read=()=>JSON.parse(localStorage.getItem(key)),write=value=>localStorage.setItem(key,JSON.stringify(value));
     const snap=(x,cache=false)=>({exists:x!==null,data:()=>x,metadata:{fromCache:cache}});
     let notify=()=>{};
     const track={
      get:async()=>snap(read().row,!!window.cachedTrack),
      set:async row=>{
       const s=read();
       if(window.rejectBefore)throw Error('Трек не записан');
       write({...s,row,trackWrites:s.trackWrites+1});notify();
       if(window.rejectTrackReply)throw Error('Ответ трека потерян');
      }
     };
     const belt={get:async()=>snap(read().belt),set:async value=>{
      const s=read();write({...s,belt:value,beltWrites:s.beltWrites+1});
      if(window.rejectBeltReply)throw Error('Ответ ресурсов потерян');
     },onSnapshot(){}};
     const db={collection:name=>name==='tracks'?{doc:id=>{
      if(id!==read().id)throw Error('Неожиданный трек: '+id);
      return track;
     },onSnapshot(fn){
      notify=()=>{const s=read();fn({docs:s.row===null?[]:[{id:s.id,data:()=>s.row}]})};notify();
     }}:{doc:()=>belt}};
     window.claude={use:async name=>name==='db'?db:name==='user'?{id:async()=> 'cloud-brew-test'}:null};
    },key);
    await page.reload();
    await page.waitForFunction(()=>DOC&&cloudAccount==='cloud-brew-test'&&!cloudDirty&&!document.body.inert);
    const prepare=()=>page.evaluate(({kind,level})=>{
     $('m').value=String(level);tab('jour');
     if(kind==='ink'){$('jink').querySelector('.il').value=String(level);$('jink')._upd()}
     if(kind==='brew'){
      const input=$('jrec').querySelector('.rn');input.value='Зелье лечения 2.2';input.dispatchEvent(new Event('input'));
      const count=$('jrec').querySelector('[data-k=ok]');count.value='1';count.dispatchEvent(new Event('input'));
     }
     if(kind==='long-elixir')document.querySelector('#jvol .vfin [data-k="ok"]').value='1';
    },{kind,level});
    const submit=()=>page.evaluate(kind=>{
     const selectors={brew:'#jrec .rgo',ink:'#jink .iout [data-o="ok"]',antidote:'#janti .aout [data-o="ok"]',
      'long-ink':'#jvol .vfin [data-o="ok"]','long-elixir':'#jvol .vfin .rgo'};
     return document.querySelector(selectors[kind]).onclick();
    },kind);
    const read=()=>page.evaluate(key=>({state:JSON.parse(JSON.stringify(ST)),server:JSON.parse(localStorage.getItem(key)),
     tracks:TR,pending:cloudResearchRaw(),undo:UNDO.length}),key);
    const retry=async()=>{
     await page.locator('#cloudResearchRetry').click();
     await page.locator('#cloudResearchRecovery').waitFor({state:'hidden'});
    };
    await prepare();
    const before=await read();
    assert.equal(await page.evaluate(()=>sameCloudState(cloudBase,researchPayload(ST))),true,'открытие журнала не меняет снимок');
    assert.equal(Object.hasOwn(before.state,'ledger'),false,'просмотр не создаёт ledger');
    if(kind==='brew'){
     // Кэшированное «нет документа» не разрешает создать трек.
     await page.evaluate(()=>{window.cachedTrack=true});
     await submit();await submit();
     const refused=await read();
     assert.deepEqual(refused,before,'cached missing must not spend');
     await page.evaluate(()=>{window.cachedTrack=false});
     assert.equal(await page.locator('#jrec [data-k=ok]').inputValue(),'1');
    }
    await page.evaluate(()=>{window.rejectTrackReply=true});
    await submit();
    if(!await page.locator('#cloudResearchRecovery').isVisible())await submit();
    const failureDiagnostic=await page.evaluate(()=>({
      status:$('jstat').textContent,save:$('savest').textContent,
      messages:[...document.querySelectorAll('.rmsg,.imsg,.amsg,.vmsg')].map(x=>x.textContent),
      baseMatches:sameCloudState(cloudBase,researchPayload(ST)),dirty:cloudDirty,
      differences:Object.keys(ST).filter(k=>JSON.stringify(ST[k])!==JSON.stringify(JSON.parse(cloudBase?.s||'{}')[k])),
      master:$('m').value,track:TR.map(x=>[x.id,x.current]),
      visible:$('cloudResearchRecovery').open
    }));
    assert.equal(failureDiagnostic.visible,true,kind+': '+JSON.stringify(failureDiagnostic));
    const failed=await read(),delta=kind==='brew'||kind==='long-elixir'?1:0.5;
    assert.deepEqual(failed.state,before.state,kind);
    assert.equal(failed.server.row.current,(before.server.row?.current||0)+delta,kind);
    assert.equal(failed.server.beltWrites,0,kind);
    assert.equal(failed.server.trackWrites,1,kind);
    const intent=JSON.parse(failed.pending);
    assert.equal(intent.version,2);assert.equal(intent.operation,'brew');assert.equal(intent.delta,delta);
    if(kind==='brew'){
     assert.equal(intent.beforeRow,null);
     // Повтор в том же DOM очищает поля; второй клик не тратит повторно.
     await page.evaluate(()=>{window.rejectTrackReply=false});
     await retry();
     assert.equal(await page.locator('#jrec [data-k=ok]').inputValue(),'0');
     await submit();
    }else{
     // Сохраняем намерение при перезагрузке и потере ответа ресурсов.
     await page.reload();
     await page.locator('#cloudResearchRecovery').waitFor({state:'visible'});
     await page.evaluate(()=>{window.rejectBeltReply=true});
     await page.locator('#cloudResearchRetry').click();
     await page.waitForFunction(()=>$('cloudResearchStatus').textContent.includes('Ответ ресурсов потерян'));
     const split=await read();
     assert.equal(split.server.trackWrites,1);
     assert.equal(split.server.beltWrites,1);
     await page.evaluate(()=>{window.rejectBeltReply=false});
     await retry();
    }
    const after=await read();
    assert.equal(after.pending,null);assert.equal(after.server.trackWrites,1);assert.equal(after.server.beltWrites,1);
    assert.equal(after.undo,1);assert.equal(after.tracks.find(t=>t.id===id).current,(before.server.row?.current||0)+delta);
    assert.equal(after.state.bag.reduce((s,b)=>s+b.q,0),before.state.bag.reduce((s,b)=>s+b.q,0)+1,kind);
    assert.equal(after.state.vol.length,0,kind);
    if(!kind.startsWith('long-'))assert.ok(after.state.hrs.total>before.state.hrs.total,kind);
    assert.deepEqual(JSON.parse(after.server.belt.s),after.state);
    let writes=1;
    if(kind==='brew'){
     // Две последовательные варки одного трека, две отмены. Запись об
     // отмене второй не должна мешать сверке и отмене первой.
     await prepare();await submit();
     if((await read()).undo===1)await submit();
     const second=await read();
     assert.equal(second.undo,2);assert.equal(second.server.row.current,2);
     assert.equal(second.server.trackWrites,2);assert.equal(second.server.beltWrites,2);
     await page.evaluate(()=>$('undo').onclick());
     const firstAgain=await read();
     assert.equal(firstAgain.undo,1);assert.equal(firstAgain.server.row.current,1);
     assert.deepEqual({...firstAgain.state,u:after.state.u},after.state);
     writes=3;
    }
    // При потере ответа отмены retry не применяет отрицательную отметку дважды.
    await page.evaluate(()=>{window.rejectTrackReply=true;return $('undo').onclick()});
    await page.locator('#cloudResearchRecovery').waitFor({state:'visible'});
    const undoFailed=await read();assert.equal(undoFailed.server.trackWrites,writes+1);
    await page.evaluate(()=>{window.rejectTrackReply=false});
    await retry();
    const undone=await read();
    assert.equal(undone.pending,null);assert.equal(undone.undo,0);assert.equal(undone.server.trackWrites,writes+1);
    assert.equal(undone.server.beltWrites,writes+1);assert.equal(undone.server.row.current,before.server.row?.current||0);
    assert.equal(undone.server.row.log.at(-1).note,'отмена');
    assert.deepEqual({...undone.state,u:before.state.u},before.state,kind);
    assert.deepEqual(errors,[],kind);
    completed.push(kind);
    console.log('PASS cloud brew: '+kind+'; one expense, reload/retry, undo');
   }finally{await context.close()}
  }
  assert.deepEqual(completed,['brew','ink','antidote','long-ink','long-elixir']);
  console.log('PASS all five cloud brewing forms: '+completed.join(', '));
  for(const mode of ['local','cloud']){
   const context=await browser.newContext({viewport:{width:390,height:844}});
   try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://**/*',r=>r.abort());
    await page.goto(base+'/'+encodeURIComponent('Помощник варки.html'));
    await page.waitForFunction(()=>JDB&&ST.mat&&!document.body.inert);
    await page.evaluate(async({key})=>{
      mutate(()=>{ST.mat.herbs=[{k:'heal',l:2,q:1000}];ST.mat.pools=[];hrs().clock=true;matInit()});
      const rows={
       'herb-attempt':{name:'Травы',group:'research',mode:'roll',target:100,current:0,done:false,log:[],cost:{type:'herbval',k:'heal',value:30}},
       'stage-attempt':{name:'Этап',group:'project',mode:'roll',target:100,current:0,done:false,extra:0,log:[],cost:{type:'stage',mat:50,loss:[5,10,15]}}
      };
      for(const [id,row] of Object.entries(rows))await JDB.collection('tracks').doc(id).set(row);
      localStorage.setItem(key,JSON.stringify({rows,belt:researchPayload(ST),trackWrites:0,beltWrites:0}));
    },{key});
    if(mode==='cloud'){
     await page.addInitScript(key=>{
      const read=()=>JSON.parse(localStorage.getItem(key)),write=s=>localStorage.setItem(key,JSON.stringify(s));
      const snap=x=>({exists:x!==undefined,data:()=>x});
      let notify=()=>{};
      const db={collection:name=>name==='tracks'?{doc:id=>({
       get:async()=>snap(read().rows[id]),set:async row=>{
        const s=read();s.rows[id]=row;s.trackWrites++;write(s);notify();
        if(window.loseTrackReply)throw Error('Потерян ответ подхода');
       }}),onSnapshot(fn){notify=()=>fn({docs:Object.entries(read().rows).map(([id,row])=>({id,data:()=>row}))});notify()}
      }:{doc:()=>({get:async()=>snap(read().belt),set:async belt=>{const s=read();s.belt=belt;s.beltWrites++;write(s)},onSnapshot(){}})}};
      window.claude={use:async name=>name==='db'?db:name==='user'?{id:async()=> 'cloud-attempt-test'}:null};
     },key);
     await page.reload();
     await page.waitForFunction(()=>DOC&&cloudAccount==='cloud-attempt-test'&&!cloudDirty&&!document.body.inert);
    }
    await page.evaluate(()=>tab('jour'));
    for(const id of ['herb-attempt','stage-attempt']){
     const herb=id==='herb-attempt';
     const card=page.locator('.jc[data-id="'+id+'"]');
     const input=card.getByLabel('Сколько добавить');
     await input.fill('12');await card.getByLabel(herb?'Исход':'Исход подхода',{exact:true}).selectOption(herb?'1':'un');
     const read=()=>page.evaluate(({id,key})=>({state:JSON.parse(JSON.stringify(ST)),row:TR.find(x=>x.id===id),
      pending:cloudResearchRaw(),server:JSON.parse(localStorage.getItem(key)),undo:UNDO.length}),{id,key});
     const before=await read();
     if(mode==='local')await page.evaluate(()=>{
      window.oldSet=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k==='tracks')throw Error('quota');return window.oldSet.call(this,k,v)};
     });
     else await page.evaluate(()=>{window.loseTrackReply=true});
     const submit=()=>page.evaluate(id=>{
      const card=[...$('jgroups').querySelectorAll('.jc[data-id]')].find(x=>x.dataset.id===id);
      return [...card.querySelectorAll('button')].find(b=>b.textContent==='Добавить').onclick();
     },id);
     assert.equal(await submit(),false);
     const failed=await read();
     assert.deepEqual(failed.state,before.state,id);
     assert.equal(await input.inputValue(),'12');
     if(mode==='local'){
      assert.deepEqual(failed.row,before.row);
      await page.evaluate(()=>{Storage.prototype.setItem=window.oldSet});
      assert.equal(await submit(),true);
     }else{
      assert.ok(failed.pending);assert.equal(failed.server.beltWrites,before.server.beltWrites);
      await page.evaluate(()=>{window.loseTrackReply=false});
      await page.locator('#cloudResearchRetry').click();
      await page.locator('#cloudResearchRecovery').waitFor({state:'hidden'});
     }
     const after=await read();
     assert.equal(after.pending,null);assert.equal(after.row.current,herb?12:6);
     assert.equal(after.row.extra||0,herb?0:5);
     assert.equal(after.state.hrs.total,before.state.hrs.total+2);
     if(herb)assert.ok(after.state.mat.herbs[0].q<before.state.mat.herbs[0].q);
     else assert.equal(after.state.mat.gold,before.state.mat.gold);
     assert.equal(await input.inputValue(),'');
     if(mode==='cloud'){
      assert.equal(after.server.trackWrites,before.server.trackWrites+1);
      assert.equal(after.server.beltWrites,before.server.beltWrites+1);
     }
     await page.evaluate(()=>$('undo').onclick());
     const undone=await read();
     assert.equal(undone.row.current,before.row.current);assert.equal(undone.row.extra||0,before.row.extra||0);
     assert.deepEqual({...undone.state,u:before.state.u},before.state);
     console.log('PASS '+mode+' '+id+': failure, one attempt, undo');
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
  for(const mode of ['local','cloud']){
   const context=await browser.newContext({viewport:{width:390,height:844}});
   try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://**/*',r=>r.abort());
    await page.goto(base+'/'+encodeURIComponent('Помощник варки.html'));
    await page.waitForFunction(()=>JDB&&ST.mat&&!document.body.inert);
    await page.evaluate(({key,mode})=>{
      $('m').value='2';ls.set('m','2');
      mutate(()=>{ST.mat.gold=100;ST.mat.other=[{n:'Материал этапа',q:2}];matInit();hrs()});
      const rows={'paid-test':{name:'Этап',group:'project',mode:'roll',target:10,current:10,done:true,
        extra:5,log:[],cost:{type:'stage',mat:50,matItem:'Материал этапа',loss:[5,10,15]}}};
      // В облаке мастерство создаётся впервые, локально — уже существующий трек.
      if(mode==='local')rows['mastery-2-3']={...masteryTrackData(2),current:4};
      localStorage.setItem('tracks',JSON.stringify(rows));
      localStorage.setItem(key,JSON.stringify({rows,belt:researchPayload(ST),writes:{},beltWrites:0}));
    },{key,mode});
    if(mode==='cloud')await page.addInitScript(key=>{
      const read=()=>JSON.parse(localStorage.getItem(key)),write=s=>localStorage.setItem(key,JSON.stringify(s));
      const snap=x=>({exists:x!==undefined,data:()=>x});
      let notify=()=>{};
      const db={collection:name=>name==='tracks'?{doc:id=>({
        get:async()=>snap(read().rows[id]),
        set:async row=>{
          if(window.rejectMastery&&id==='mastery-2-3')throw Error('Мастерство не записано');
          const s=read();s.rows[id]=row;s.writes[id]=(s.writes[id]||0)+1;write(s);notify();
          if(window.loseMastery&&id==='mastery-2-3')throw Error('Потерян ответ мастерства');
        }
      }),onSnapshot(fn){notify=()=>fn({docs:Object.entries(read().rows).map(([id,row])=>({id,data:()=>row}))});notify()}
      }:{doc:()=>({get:async()=>snap(read().belt),set:async belt=>{const s=read();s.belt=belt;s.beltWrites++;write(s)},onSnapshot(){}})}};
      window.claude={use:async name=>name==='db'?db:name==='user'?{id:async()=> 'cloud-stage-test'}:null};
    },key);
    await page.reload();
    await page.waitForFunction(()=>JDB&&ST.mat&&!document.body.inert);
    if(mode==='cloud')await page.waitForFunction(()=>DOC&&cloudAccount==='cloud-stage-test'&&!cloudDirty);
    await page.evaluate(()=>{$('m').value='2';tab('jour')});
    const read=()=>page.evaluate(key=>({state:JSON.parse(JSON.stringify(ST)),tracks:TR,
      pending:cloudResearchRaw(),undo:UNDO.length,server:JSON.parse(localStorage.getItem(key))}),key);
    const before=await read();
    const submit=()=>page.evaluate(()=>{
      const card=$('jgroups').querySelector('[data-id="paid-test"]');
      return [...card.querySelectorAll('button')].find(b=>b.textContent.startsWith('Завершить этап')).onclick();
    });
    if(mode==='local')await page.evaluate(()=>{
      window.oldSet=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k==='tracks')throw Error('quota');return window.oldSet.call(this,k,v)};
    });
    else await page.evaluate(()=>{window.rejectMastery=true});
    assert.equal(await submit(),false);
    const failed=await read();
    assert.deepEqual(failed.state,before.state);
    if(mode==='local'){
      assert.deepEqual(failed.tracks,before.tracks);
      await page.evaluate(()=>{Storage.prototype.setItem=window.oldSet});
      assert.equal(await submit(),true);
    }else{
      assert.equal(JSON.parse(failed.pending).version,3);
      assert.equal(failed.server.rows['paid-test'].paid,true);
      assert.equal(failed.server.rows['mastery-2-3'],undefined);
      assert.equal(failed.server.beltWrites,0);
      await page.reload();
      await page.locator('#cloudResearchRecovery').waitFor({state:'visible'});
      await page.evaluate(()=>{window.loseMastery=true});
      await page.locator('#cloudResearchRetry').click();
      await page.waitForFunction(()=>$('cloudResearchStatus').textContent.includes('Потерян ответ мастерства'));
      await page.evaluate(()=>{window.loseMastery=false});
      await page.locator('#cloudResearchRetry').click();
      await page.locator('#cloudResearchRecovery').waitFor({state:'hidden'});
    }
    const after=await read();
    const mastery=mode==='local'?4:0;
    assert.equal(after.pending,null);assert.equal(after.undo,1);
    assert.equal(after.state.mat.gold,95);
    assert.equal(after.state.mat.other.find(o=>o.n==='Материал этапа').q,1);
    assert.equal(after.tracks.find(x=>x.id==='paid-test').paid,true);
    assert.equal(after.tracks.find(x=>x.id==='mastery-2-3').current,mastery+1);
    assert.equal(await page.locator('[data-id="paid-test"]').getByRole('button',{name:/Завершить этап/}).count(),0);
    if(mode==='cloud'){
      assert.deepEqual(after.server.writes,{'paid-test':1,'mastery-2-3':1});assert.equal(after.server.beltWrites,1);
      await page.evaluate(()=>{window.rejectMastery=true});
    }else await page.evaluate(()=>{
      window.oldSet=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k==='tracks')throw Error('quota');return window.oldSet.call(this,k,v)};
    });
    await page.evaluate(()=>$('undo').onclick());
    const undoFailed=await read();assert.deepEqual(undoFailed.state,after.state);
    if(mode==='cloud'){
      assert.ok(undoFailed.pending);assert.equal(undoFailed.server.beltWrites,1);
      await page.evaluate(()=>{window.rejectMastery=false});
      await page.locator('#cloudResearchRetry').click();
      await page.locator('#cloudResearchRecovery').waitFor({state:'hidden'});
    }else{
      assert.deepEqual(undoFailed.tracks,after.tracks);
      await page.evaluate(()=>{Storage.prototype.setItem=window.oldSet});
      await page.evaluate(()=>$('undo').onclick());
    }
    const undone=await read();
    assert.equal(undone.pending,null);assert.equal(undone.undo,0);
    assert.deepEqual({...undone.state,u:before.state.u},before.state);
    assert.equal(!!undone.tracks.find(x=>x.id==='paid-test').paid,false);
    assert.equal(undone.tracks.find(x=>x.id==='mastery-2-3').current,mastery);
    if(mode==='cloud'){assert.deepEqual(undone.server.writes,{'paid-test':2,'mastery-2-3':2});assert.equal(undone.server.beltWrites,2)}
    assert.deepEqual(errors,[]);
    console.log('PASS '+mode+' stage payment: two tracks, one expense, retry, undo');
   }finally{await context.close()}
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
