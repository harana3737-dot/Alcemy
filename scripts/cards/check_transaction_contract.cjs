// Исполняемая спецификация для будущего адаптера. Сейчас тестируется ТОЛЬКО
// referenceStore, не helper, браузер, localStorage или облачная БД.
const assert=require('node:assert/strict');
const {referenceStore}=require('./transaction_contract_reference.cjs');
const initial={state:{mat:{gold:20,ess:[{id:'ess',q:2}]},hrs:{total:0},
  bag:[],knownRecipes:['Зелье лечения 1.1']},tracks:[{id:'recipe-heal-22',current:0,target:1,done:false}]};
const probe=s=>{s.state.mat.gold-=5;s.state.hrs.total+=2;s.tracks[0].current++;s.tracks[0].done=true;
  s.state.knownRecipes.push('Зелье лечения 2.2')};
const brew=s=>{s.state.mat.ess[0].q--;s.state.hrs.total+=2;s.state.bag.push({card_id:'e027',q:1,note:'качество отдельно'})};
const purchase=s=>{s.state.mat.gold-=10;s.state.knownRecipes.push('Подтверждённый рецепт')};
let cases=0;
for(const [kind,change] of [['probe',probe],['brew',brew],['purchase',purchase]]){
  for(const fault of ['none','before-write','after-write']){
    const store=referenceStore(initial),prepared=store.prepare(kind,change);
    assert.deepEqual(store.read().snapshot,initial);assert.equal(store.read().revision,0);
    const original=JSON.stringify(prepared);
    if(fault==='none')assert.equal(store.commit(prepared).replayed,false);
    else assert.throws(()=>store.commit(prepared,fault),fault==='before-write'?/write rejected/:/ack lost/);
    const persisted=store.restart();
    assert.equal(persisted.revision,fault==='before-write'?0:1);
    assert.deepEqual(persisted.snapshot,fault==='before-write'?initial:prepared.after);
    assert.equal(store.commit(prepared).replayed,fault!=='before-write');
    assert.equal(store.commit(prepared).replayed,true);
    assert.equal(store.read().revision,1);
    assert.equal(store.read().receipts.length,1);
    assert.deepEqual(store.read().snapshot,prepared.after);
    assert.equal(JSON.stringify(prepared),original);
    // Даже после перезагрузки повтор с изменённой нагрузкой — конфликт.
    assert.throws(()=>store.commit({...prepared,after:initial}),/collision/);
    for(const undoFault of ['before-write','after-write']){
      // Независимое воспроизведение каждой ошибки отмены.
      const u=referenceStore(initial),op=u.prepare(kind,change);u.commit(op);
      const undo=u.prepareUndo('undo-'+kind,kind);
      assert.throws(()=>u.commit(undo,undoFault),undoFault==='before-write'?/write rejected/:/ack lost/);
      u.restart();u.commit(undo);assert.equal(u.commit(undo).replayed,true);
      assert.equal(u.read().revision,2);assert.deepEqual(u.read().snapshot,initial);
      assert.equal(u.read().receipts.length,2);
      assert.throws(()=>u.prepareUndo('undo-again',kind),/undo conflict/);
      cases++;
    }
    cases++;
  }
}
// Два клиента с одной исходной ревизией: только одна запись принимается.
for(const order of [[0,1],[1,0]]){
  const store=referenceStore(initial),ops=[store.prepare('a',probe),store.prepare('b',brew)];
  store.commit(ops[order[0]]);
  assert.throws(()=>store.commit(ops[order[1]]),/revision conflict/);
  assert.deepEqual(store.read().snapshot,ops[order[0]].after);
  const retry=store.prepare('rebased-'+order[1],order[1]===0?probe:brew);
  store.commit(retry);
  assert.equal(store.read().revision,2);
  assert.equal(store.commit(ops[order[0]]).revision,1); // запоздалая квитанция не откатывает снимок
  assert.deepEqual(store.read().snapshot,retry.after);
  assert.throws(()=>store.prepareUndo('undo-old',ops[order[0]].id),/undo conflict/);
  cases++;
}
// Отмена последней варки оставляет предшествующую ручную поправку.
const store=referenceStore(initial);
store.commit(store.prepare('manual',s=>{s.tracks[0].current+=2}));
const manual=store.read().snapshot;
store.commit(store.prepare('brew',brew));
store.commit(store.prepareUndo('undo-brew','brew'));
assert.deepEqual(store.read().snapshot,manual);
// Не разрешаем потерять позднюю независимую поправку полным откатом.
const conflict=referenceStore(initial);
conflict.commit(conflict.prepare('brew',brew));
conflict.commit(conflict.prepare('manual',s=>{s.tracks[0].current+=2}));
const beforeConflict=conflict.read();
assert.throws(()=>conflict.prepareUndo('undo-brew','brew'),/undo conflict/);
assert.deepEqual(conflict.read(),beforeConflict);
assert.throws(()=>conflict.prepare('invalid',()=>{throw Error('calculation error')}),/calculation error/);
assert.deepEqual(conflict.read(),beforeConflict);
cases+=3;
console.log('Эталон транзакций: '+cases+' сценариев отказа, повтора, перезагрузки, конфликта и отмены. НЕ тест реального хранения.');
