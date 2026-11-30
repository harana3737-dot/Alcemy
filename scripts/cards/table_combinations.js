// План сочетаний: проверка не расходует предметы и не меняет действующие эффекты.
let COMBO={who:'p1',catalog:false,items:[],concentration:''};
try{const saved=JSON.parse(ls.get('combo')||'null');if(saved&&Array.isArray(saved.items))COMBO={...COMBO,...saved,items:saved.items.filter(x=>x&&typeof x.n==='string').slice(0,5).map(x=>({...x,n:x.n,q:Math.max(1,Math.min(5,Math.floor(+x.q||1)))}))}}catch(e){}
const COMBO_KITS={
  'Защита':['Доспехи мага','Щит веры'],
  'Разведка':['Видение невидимого','Паук'],
  'Урон и реакция':['Психическая плеть','Щит']
};
function comboMatches(c){return (!COMBO.search||c.n.toLocaleLowerCase('ru').includes(COMBO.search.toLocaleLowerCase('ru')))&&(!COMBO.filter||COMBO.filter==='soft'&&toxVars(c).some(v=>v.t===0)||COMBO.filter==='alchemy'&&c.a||COMBO.filter==='normal'&&c.cc||COMBO.filter==='none'&&!c.a&&!c.cc)}
function checkCombo(items,context){
  const unresolved=items.filter(item=>!cardForRecord(item));
  const result=checkEffectCombo(items.filter(item=>cardForRecord(item)).map(item=>({...item,n:cardForRecord(item).n})),context,byName);
  for(const item of unresolved)result.warnings.push(`«${item.n}»: не учтён в расчёте; ${cardReferenceIssue(item)||'карточка не найдена'}.`);
  return result;
}
function comboStock(pid){
  const stock=new Map();
  for(const b of myBag(pid)){const c=cardForRecord(b);if(c&&DRINK(c)&&b.q>0)stock.set(c.n,(stock.get(c.n)||0)+b.q)}
  return stock;
}
// Ссылка на строку запасов и снимок её свойств. План не резервирует
// и не списывает дозы; устаревшую ссылку не заменяем другой строкой.
function comboLot(item,pid,bag=ST.bag){
  if(!Object.hasOwn(item,'lot_id'))return null;
  const row=bag.find(b=>b.lot_id===item.lot_id);
  return row&&row.q>0&&row.who===pid&&cardForRecord(row)&&cardForRecord(row)===cardForRecord(item)&&
    item.lot_key===bagLotKey(row)?row:null;
}
function clearComboLot(item){
  delete item.lot_id;delete item.lot_key;delete item.note;
}
function comboStockWarnings(items,pid,bag=ST.bag){
  const warnings=[],exact=new Map(),notes=new Map(),all=new Map();
  const owned=bag.filter(b=>b.who===pid&&b.q>0&&cardForRecord(b));
  for(const item of items){
    const c=cardForRecord(item);if(!c)continue;
    all.set(c.n,(all.get(c.n)||0)+item.q);
    if(Object.hasOwn(item,'lot_id')){
      const row=comboLot(item,pid,bag);
      if(!row){warnings.push(`«${item.n}»: выбранная партия недоступна или её свойства изменились. Расчёт — только сценарий; выбери флакон заново.`);continue}
      exact.set(row.lot_id,(exact.get(row.lot_id)||0)+item.q);
    }else if(item.note!==undefined){
      const key=JSON.stringify([c.n,item.note]);
      notes.set(key,(notes.get(key)||0)+item.q);
    }
  }
  for(const [id,q] of exact){
    const row=owned.find(b=>b.lot_id===id);
    if(q>row.q)warnings.push(`«${row.n}»: в выбранной партии не хватает ${q-row.q} доз.`);
  }
  for(const [key,q] of notes){
    const [name,note]=JSON.parse(key);
    const have=owned.filter(b=>cardForRecord(b).n===name&&(b.note||'')===note)
      .reduce((s,b)=>s+Math.max(0,b.q-(exact.get(b.lot_id)||0)),0);
    if(q>have)warnings.push(`«${name}» (${note||'обычный'}): не хватает ${q-have} доз с этой пометкой.`);
  }
  for(const [name,q] of all){
    const have=owned.filter(b=>cardForRecord(b).n===name).reduce((s,b)=>s+b.q,0);
    if(q>have)warnings.push(`«${name}»: не хватает ${q-have} доз в сумке.`);
  }
  return warnings;
}
function renderCombo(){
  if($('tab-combo').hidden)return;
  if(!P(COMBO.who))COMBO.who=ST.people[0]?.id;
  const p=P(COMBO.who);if(!p)return;
  $('comboSearch').value=COMBO.search||'';$('comboFilter').value=COMBO.filter||'';
  const stock=comboStock(p.id),options=D.filter(c=>DRINK(c)&&(COMBO.catalog||stock.has(c.n))&&comboMatches(c)).sort((a,b)=>a.n.localeCompare(b.n,'ru'));
  $('comboWho').innerHTML=ST.people.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');$('comboWho').value=p.id;
  $('comboCatalog').checked=!!COMBO.catalog;
  $('comboConcentration').value=p.id==='p1'?(ST.talis?.concentration||COMBO.concentration):COMBO.concentration;
  $('comboConcentration').readOnly=p.id==='p1'&&!!ST.talis?.concentration;
  const root=$('comboItems');root.innerHTML='';
  COMBO.items.forEach((item,index)=>{
    const row=document.createElement('div');row.className='row combo-row';
    const c=cardForRecord(item),name=c?.n||item.n;
    const missing=!options.some(c=>c.n===name);
    row.innerHTML=`<div><label class="f">Эликсир ${index+1}</label><select class="combo-name" aria-label="Эликсир ${index+1}">${missing?`<option value="${esc(name)}">${esc(name)} — вне фильтра или нет в сумке</option>`:''}${options.map(c=>`<option value="${esc(c.n)}">${esc(c.n)}${COMBO.catalog?'':' · '+stock.get(c.n)+' доз'}</option>`).join('')}</select></div><div style="flex:0 0 70px"><label class="f">Доз</label><input class="combo-qty" aria-label="Доз ${index+1}" type="number" min="1" max="5" value="${item.q}"></div><button type="button" class="btn ghost combo-remove" aria-label="Убрать эликсир ${index+1}">Убрать</button>`;
    row.querySelector('select').value=name;
    row.querySelector('select').onchange=e=>{COMBO.items[index]=stampCardReference({n:e.target.value,q:item.q});saveCombo()};
    row.querySelector('input').onchange=e=>{COMBO.items[index].q=Math.max(1,Math.min(5,Math.floor(+e.target.value||1)));saveCombo()};
    row.querySelector('button').onclick=()=>{COMBO.items.splice(index,1);saveCombo()};root.appendChild(row);
    if(!c)return;
    const extras=document.createElement('div');extras.className='card';extras.style.marginBottom='12px';
    const bottles=myBag(p.id).filter(b=>cardForRecord(b)===c&&b.q>0);
    const choices=bottles.filter((b,i)=>b.lot_id||bottles.findIndex(x=>!x.lot_id&&(x.note||'')===(b.note||''))===i)
      .map(b=>({value:b.lot_id?'lot:'+b.lot_id:'note:'+(b.note||''),row:b}));
    const selected=Object.hasOwn(item,'lot_id')?'lot:'+item.lot_id:item.note===undefined?'':'note:'+item.note;
    const stale=Object.hasOwn(item,'lot_id')?!comboLot(item,p.id):selected&&!choices.some(x=>x.value===selected);
    extras.innerHTML=`<label class="f">Флакон из сумки / сценарий</label><select class="combo-bottle"><option value="">Сценарий: бонусы задаются вручную</option>${stale?`<option value="__stale__" disabled>${Object.hasOwn(item,'lot_id')?'Партия недоступна — выбери заново':'Старая пометка — выбери заново'}</option>`:''}${choices.map(({value,row:b})=>`<option value="${esc(value)}">${esc(b.note||'Обычный')}${b.variant!=null?' · '+esc(b.variant):''} · ${b.lot_id?esc(b.lot_id.slice(-8)):'без ID (по пометке)'} · ${b.lot_id?b.q:bottles.filter(x=>!x.lot_id&&(x.note||'')===(b.note||'')).reduce((n,x)=>n+x.q,0)} доз</option>`).join('')}</select><label class="f">Вариант токсичности</label><select class="combo-variant">${toxVars(c).map((v,i)=>`<option value="${i}">${esc(v.v)} · ${v.t}</option>`).join('')}</select><div class="toggles">${MODS[isChg(c)?'chg':'eff'].filter(m=>isChg(c)||durMin(c.d)>0||!['long','dbl','short'].includes(m[0])).map(([id,n,h])=>`<label class="tg"><input type="checkbox" data-mod="${id}" ${item.mods?.[id]?'checked':''}><span>${esc(n)}<small>${esc(h)}</small></span></label>`).join('')}</div><p class="note">5+: ${esc(c.b5)}. Нат. 20: ${esc(c.b20)}. Бонусы к СЛ, кубам и целям применяются по карточке; продление ограниченного ресурса не добавляет применений.</p>`;
    const special=document.createElement('div');special.className='toggles';
    const basicNames=new Set(MODS[isChg(c)?'chg':'eff'].map(x=>x[1]));
    const qualities=bonusLists(c.n,c.l,c),other=[...qualities.L5,...qualities.L20].filter(n=>!KEEP_OFF.has(n)&&!basicNames.has(n));
    special.innerHTML=other.map(n=>`<label class="tg"><input type="checkbox" data-quality="${esc(n)}" ${(item.other||[]).includes(n)?'checked':''}><span>${esc(n)}</span></label>`).join('');
    special.querySelectorAll('input').forEach(el=>el.onchange=()=>{item.other=(item.other||[]).filter(n=>n!==el.dataset.quality);if(el.checked)item.other.push(el.dataset.quality);clearComboLot(item);saveCombo()});extras.appendChild(special);
    extras.querySelector('.combo-bottle').value=stale?'__stale__':selected;
    extras.querySelector('.combo-bottle').onchange=e=>{
      const choice=choices.find(x=>x.value===e.target.value);
      clearComboLot(item);
      if(choice){
        const b=choice.row;item.note=b.note||'';
        if(b.lot_id){item.lot_id=b.lot_id;item.lot_key=bagLotKey(b)}
        item.mods=flaskNote(item.note);item.other=item.note.split(' + ').filter(n=>other.includes(n));
        const variant=toxVars(c).findIndex(v=>v.v!=='основной'&&item.note.includes(v.v));
        // Не выводим неизвестный вариант из произвольной пометки партии.
        item.variant=Math.max(0,variant);
      }
      saveCombo();
    };
    extras.querySelector('.combo-variant').value=item.variant||0;
    extras.querySelector('.combo-variant').onchange=e=>{item.variant=+e.target.value;clearComboLot(item);saveCombo()};
    extras.querySelectorAll('[data-mod]').forEach(el=>el.onchange=()=>{item.mods={...item.mods,[el.dataset.mod]:el.checked};clearComboLot(item);if(el.checked&&el.dataset.mod==='long')item.mods.dbl=false;if(el.checked&&el.dataset.mod==='dbl')item.mods.long=false;saveCombo()});root.appendChild(extras);
  });
  const result=checkCombo(COMBO.items,{tox:toxOfP(p.id),limit:p.limit,
    alchemy:ST.ent.filter(e=>e.who===p.id&&e.a&&isActive(e)).map(e=>e.n),
    names:ST.ent.filter(e=>e.who===p.id&&isActive(e)&&e.k==='eff').map(e=>e.n),
    concentration:$('comboConcentration').value});
  const stockWarnings=comboStockWarnings(COMBO.items,p.id);
  const warnings=[...result.warnings,...stockWarnings];
  $('comboResult').innerHTML=`<p><b>Токсичность: ${toxOfP(p.id)} + ${result.added} = ${result.total} из ${p.limit}</b>${result.excess?' · превышение '+result.excess:' · запас '+(p.limit-result.total)}</p>
    ${warnings.length?'<ul class="combo-warnings">'+warnings.map(w=>`<li>${esc(w)}</li>`).join('')+'</ul>':'<p>Конфликтов концентрации и превышения токсичности по выбранному плану нет.</p>'}
    ${result.rows.map(r=>`<details><summary>${esc(r.c.n)} ×${r.q} · токсичность ${r.tox} · ${r.c.a?'алхимическая концентрация':r.c.cc?'обычная концентрация после применения':'без концентрации'}</summary><p>${esc(r.note)}${r.note?'<br>':''}${r.profile.variant!=='основной'?esc(r.profile.variant)+' · ':''}${isChg(r.c)?'Окно':'Длительность'}: ${r.profile.duration} мин${/\dк\d/.test(r.c.d)&&!isChg(r.c)?' (максимум; фактически брось кубы)':''}${isChg(r.c)?' · применений на флакон: '+r.profile.uses:''}. ${r.profile.clean?'Остаточная токсичность снимается 10 минутами отдыха после конца эффекта.':'Остаточная токсичность — до короткого отдыха.'}</p><p>${r.profile.other.map(n=>esc(n)+(n==='Сильная привязка'?' — +1 к СЛ эффекта / атаке; свои заклинательные значения не повышает':n==='Крепкая привязка'?' — +2 к СЛ эффекта / атаке; свои заклинательные значения не повышает':n==='Усиленное заклинание'?' — кубы как ячейкой на уровень выше; цели и длительность не меняются':n==='Полное усиление'?' — как ячейкой на уровень выше, по строке усиления исходного заклинания':n==='Лёгкий глоток'?' — влить союзнику бонусным действием':'' )).join('<br>')}</p><p>${esc(r.c.eff)}</p></details>`).join('')}`;
  $('comboAdd').disabled=COMBO.items.length>=5||!options.length;
  $('comboAdd').onclick=()=>{COMBO.items.push(stampCardReference({n:options[0].n,q:1}));saveCombo()};
}
$('comboKit').innerHTML='<option value="">Выбрать комплект…</option>'+Object.keys(COMBO_KITS).map(n=>`<option>${esc(n)}</option>`).join('');
$('comboKit').onchange=e=>{const kit=COMBO_KITS[e.target.value];if(kit){COMBO.items=kit.filter(n=>byName(n)).map(n=>stampCardReference({n,q:1}));COMBO.catalog=true;COMBO.search='';COMBO.filter='';$('comboSearch').value='';$('comboFilter').value='';saveCombo()}};
$('comboSearch').value=COMBO.search||'';$('comboSearch').oninput=e=>{COMBO.search=e.target.value;saveCombo()};
$('comboFilter').value=COMBO.filter||'';$('comboFilter').onchange=e=>{COMBO.filter=e.target.value;saveCombo()};
function saveCombo(){ls.set('combo',JSON.stringify(COMBO));renderCombo()}
$('comboWho').onchange=e=>{COMBO.who=e.target.value;COMBO.concentration='';saveCombo()};
$('comboCatalog').onchange=e=>{COMBO.catalog=e.target.checked;saveCombo()};
$('comboConcentration').onchange=e=>{COMBO.concentration=e.target.value.trim();saveCombo()};
$('comboClear').onclick=()=>{COMBO.items=[];saveCombo()};

function renderActiveBrews(){
  const box=$('activeBrews');if(!box||$('tab-brew').hidden)return;
  const list=ST.vol||[];box.hidden=!list.length;
  box.innerHTML=list.length?`<b>Незавершённые варки: ${list.length}</b><ul>${list.map(v=>`<li>${esc(v.n)}: ${fmtZ(v.prog)} / ${v.volume}${volIdle(v).ruined?' — испорчена':v.prog>=v.volume?' — готова к завершающей проверке':''}</li>`).join('')}</ul><button type="button" class="btn soft" id="openActiveBrews">Открыть в журнале</button>`:'';
  if(list.length)$('openActiveBrews').onclick=()=>{tab('jour');$('jvol').scrollIntoView({block:'start'})};
}
