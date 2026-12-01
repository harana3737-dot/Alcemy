function initCraft(R,canSave=()=>true){
  const MAT={0:15,1:30,2:120,3:300,4:1200,5:2500};
  const $=id=>R.getElementById(id);
  const ids=['lvl','when','nth','base','ink','place'];
  const fields=[...R.querySelectorAll('.calc select,.calc input')],defaults=fields.map(el=>el.type==='checkbox'?el.checked:el.value);
  const storageStatus=document.createElement('p');storageStatus.className='muted';storageStatus.setAttribute('role','status');R.querySelector('.calc').appendChild(storageStatus);
  function load(value){try{const s=value===undefined?JSON.parse(localStorage.getItem('scroll-calc-3')||'{}'):value;
    if(!s)return;
    for(const k in s){const el=$(k);if(!el)continue;if(el.type==='checkbox')el.checked=s[k];else el.value=s[k];}}catch(e){}}
  function snapshot(){const s={};fields.forEach(el=>{s[el.id]=el.type==='checkbox'?el.checked:el.value});return s;}
  function save(){if(!canSave())return;try{localStorage.setItem('scroll-calc-3',JSON.stringify(snapshot()));storageStatus.textContent=''}catch(e){storageStatus.textContent='Не удалось сохранить свитки в браузере. Не закрывай страницу до переноса записей.'}}
  function pFace(k,dis){return dis?((21-k)**2-(20-k)**2)/400:1/20}
  function calc(){
    const lvl=+$('lvl').value, when=$('when').value;
    let dc=10+2*lvl; let dis=false;
    if(when==='short')dc+=3;
    if(when==='rush'){dc+=5;dis=true;}
    const [mult,inkB]=$('ink').value.split('|').map(Number);
    let b=(+$('base').value||0)+inkB+(+$('place').value)-(+$('nth').value);
    R.querySelectorAll('.checks input').forEach(c=>{if(!c.checked)return;if(c.dataset.dis)dis=true;else b+=+c.dataset.b;});
    let cost=MAT[lvl]*mult; if($('c-more').checked)cost+=MAT[lvl]*0.25;
    const o={nat20:0,great:0,ok:0,unst:0,fail:0};
    for(let k=1;k<=20;k++){const p=pFace(k,dis),t=k+b;
      if(k===20)o.nat20+=p;else if(k===1)o.fail+=p;
      else if(t>=dc+5)o.great+=p;else if(t>=dc)o.ok+=p;else if(t>=dc-4)o.unst+=p;else o.fail+=p;}
    const need=Math.min(20,Math.max(2,dc-b));
    $('o-dc').textContent=dc;
    $('o-bonus').textContent=(b>=0?'+':'')+b;
    $('o-need').textContent=(dc-b>20?'только 20':need);
    $('o-cost').textContent=(Math.round(cost*100)/100).toLocaleString('ru-RU')+' зм';
    const parts=[['Идеальный (20)',o.nat20,'var(--good)'],['Хороший, 5+',o.great,'color-mix(in srgb,var(--good) 70%,var(--panel))'],['Создан',o.ok,'color-mix(in srgb,var(--good) 40%,var(--panel))'],['Нестабильный',o.unst,'var(--mid)'],['Провал и осечка',o.fail,'var(--bad)']];
    $('o-bar').innerHTML=parts.map(p=>`<i style="width:${p[1]*100}%;background:${p[2]}"></i>`).join('');
    $('o-leg').innerHTML=parts.map(p=>`<span><span class="dot" style="background:${p[2]}"></span>${p[0]} ${Math.round(p[1]*100)}%</span>`).join('');
    const notes=[];
    if(dis)notes.push('Бросок с помехой.');
    if(lvl>=4)notes.push('Быстро — только 1–3 уровень; 4+ с разрешения мастера, хорошим местом, дорогими чернилами и редкими компонентами.');
    if(when==='long')notes.push('Ячейка вернётся в конце большого отдыха. Только один свиток за отдых. Усталость от дневных свитков на него действует; утром счёт с нуля.');
    else notes.push('Ячейка тратится сразу.');
    notes.push('Дорогой компонент заклинания — сверх этой суммы.');
    $('o-note').textContent=notes.join(' ');
    save();
  }
  load();
  R.querySelectorAll('.calc select,.calc input').forEach(el=>el.addEventListener('input',calc));
  document.addEventListener('alcemy-craft-snapshot',e=>{e.detail.scroll=snapshot()});
  document.addEventListener('alcemy-crafts-restored',e=>{fields.forEach((el,i)=>{if(el.type==='checkbox')el.checked=defaults[i];else el.value=defaults[i]});load(e.detail.scroll);calc();});
  calc();
}
