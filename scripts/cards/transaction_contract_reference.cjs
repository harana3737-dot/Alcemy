// Эталон приёмки TX-01/02/03/04/05/06/07/08/11/16.
// НЕ подключать к helper и НЕ считать реализацией хранения.
// Условная атомарная граница: снимок и квитанции коммитятся вместе.
// Реальный адаптер обязан обеспечить эквивалентное поведение при отказах.
const copy=x=>JSON.parse(JSON.stringify(x));
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?
  Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>JSON.stringify(canonical(x));
function referenceStore(snapshot){
  let durable={revision:0,snapshot:copy(snapshot),receipts:[]};
  const read=()=>copy(durable);
  // Подготовка не пишет ни в ST, ни в TR, ни в очередь сохранения.
  function prepare(id,change){
    if(typeof id!=='string'||!id)throw Error('operation id required');
    const before=read(),after=copy(before.snapshot);
    change(after);
    return {id,base:before.revision,kind:'change',after};
  }
  function prepareUndo(id,target){
    const receipt=durable.receipts.find(r=>r.id===target);
    if(!receipt||receipt.kind!=='change')throw Error('unknown undo target');
    // Безопасная ограниченная стратегия: не откатывать чужие поздние правки.
    // Реальному движку нужны более гибкие адресные обратные операции.
    if(durable.revision!==receipt.revision)throw Error('undo conflict');
    return {id,base:durable.revision,kind:'undo',target,after:copy(receipt.before)};
  }
  function commit(op,fault='none'){
    if(typeof op.id!=='string'||!op.id||!Number.isInteger(op.base))throw Error('bad command');
    const key=fingerprint(op);
    const previous=durable.receipts.find(r=>r.id===op.id);
    // Важно: узнаём повтор ДО проверки ревизии. Ответ мог потеряться.
    if(previous){
      if(previous.key!==key)throw Error('operation id collision');
      return {id:op.id,revision:previous.revision,replayed:true};
    }
    if(op.base!==durable.revision)throw Error('revision conflict');
    if(fault==='before-write')throw Error('write rejected');
    const next=read();
    next.revision++;
    next.receipts.push({id:op.id,key,kind:op.kind,target:op.target??null,
      revision:next.revision,before:copy(next.snapshot)});
    next.snapshot=copy(op.after);
    // Моделируем одну атомарную запись; не имитируем её двумя setItem.
    durable=next;
    if(fault==='after-write')throw Error('ack lost');
    return {id:op.id,revision:next.revision,replayed:false};
  }
  const restart=()=>{durable=JSON.parse(JSON.stringify(durable));return read()};
  return {read,prepare,prepareUndo,commit,restart};
}
module.exports={referenceStore};
