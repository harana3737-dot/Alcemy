function initCraft(R,canSave=()=>true){
  const JOBS=[['Заточка оружия',15,10],['Мелкий ремонт',20,10],['Ремонт брони после боя',30,12],['Восстановить ржавый кинжал или нож',20,11],
    ['Восстановить ржавый меч',35,12],['Восстановить воинское оружие',50,14],['Переплавка хлама в заготовки',25,12],['Создать простое оружие',60,12],
    ['Создать воинское оружие',100,14],['Вычурное / кастомное оружие',140,16],['Создать щит',60,12],['Создать лёгкую броню',120,13],
    ['Создать среднюю броню',200,15],['Создать тяжёлую броню',350,17],['Своя работа',100,14]];
  const $=id=>R.getElementById(id);
  const job=$('job');
  JOBS.forEach((j,i)=>{const o=document.createElement('option');o.value=i;o.textContent=`${j[0]} — объём ${j[1]}, СЛ ${j[2]}`;job.appendChild(o);});
  job.value=8;
  const freshState=()=>({rolls:[],sample:false,mods:{...forgeModifiers}});
  let st=freshState();
  const F=['job','vol','dc','abk','ab','pb','ml','ws'];
  const defaults=Object.fromEntries(F.map(k=>[k,$(k).value]));
  const storageStatus=document.createElement('p');storageStatus.className='muted';storageStatus.setAttribute('role','status');R.querySelector('.calc').appendChild(storageStatus);
  function load(value){try{const s=value===undefined?JSON.parse(localStorage.getItem('smith-log-5')||'null'):value;if(s){F.forEach(k=>{if(s[k]!=null)$(k).value=s[k]});st.rolls=s.rolls||[];st.sample=s.sample===true;if(s.mods)st.mods=s.mods;}}catch(e){}}
  function snapshot(){const s={rolls:st.rolls,sample:st.sample,mods:st.mods};F.forEach(k=>s[k]=$(k).value);return s;}
  function save(){if(!canSave())return;try{localStorage.setItem('smith-log-5',JSON.stringify(snapshot()));storageStatus.textContent=''}catch(e){storageStatus.textContent='Не удалось сохранить кузню в браузере. Не закрывай страницу до переноса записей.'}}
  const mlb=l=>l<=1?0:l<=3?1:l<=5?2:l<=7?3:l<=9?4:5;
  const bonus=()=>(+$('ab').value||0)+(+$('pb').value||0)+mlb(+$('ml').value||0)+(+$('ws').value||0);
  const fmt=x=>(Math.round(x*10)/10).toLocaleString('ru-RU');
  // один подход: возвращает прогресс, метки, заминки, дефекты, текст
  function render(){
    const b=bonus(),dc=+$('dc').value||10,vol=+$('vol').value||1;
    let prog=0,mk=0,sn=0,df=0;const rows=[];
    st.rolls.forEach((r,i)=>{
      // Старые сохранения не содержали условий подхода: фиксируем их при первом чтении.
      // Пример можно пересчитывать; выполненная работа сохраняет свой бонус и СЛ.
      if(!st.sample){r.b??=b;r.dc??=dc;}
      const rb=st.sample?b:r.b,rdc=st.sample?dc:r.dc;
      const s=step(r.d,rb,rdc,r.sub);prog=Math.max(0,prog+s.p-s.minus);mk+=s.mk;sn+=s.sn;df+=s.df;
      const add=s.minus?`−${s.minus}`:'+'+fmt(s.p);
      rows.push(`<tr><td class="n" data-label="№">${i+1}</td><td class="n" data-label="d20">${r.d}</td><td class="n" data-label="Итог">${r.d+rb}</td><td data-label="Исход"><span class="dot ${s.c}"></span>${s.txt}${s.mk?`, +${s.mk} метк.`:''}${s.sn?', заминка':''}${s.df?', дефект':''}</td><td class="n" data-label="+Прогресс">${add}</td><td class="n" data-label="Всего">${fmt(Math.min(prog,vol))}</td></tr>`);});
    const dfTot=df+Math.floor(sn/3), snLeft=sn%3;
    $('log').caption&&$('log').deleteCaption();if(st.sample){const c=$('log').createCaption();c.className='muted';c.style.textAlign='left';c.textContent='Пример: четыре подхода для показа. «Новая работа» очищает журнал.';}
    $('log').tBodies[0].innerHTML=rows.join('')||'<tr><td colspan="6" class="muted">Подходов пока нет. Введите d20 и нажмите «Записать подход».</td></tr>';
    $('o-b').textContent=(b>=0?'+':'')+b;
    $('sample-banner').hidden=!st.sample;
    $('sample-banner').closest('.calc').classList.toggle('sample-on',st.sample);
    $('o-p').textContent=`${st.sample?'пример · ':''}${fmt(Math.min(prog,vol))}/${vol}`;
    $('o-mk').textContent=`${mk} / ${snLeft} / ${dfTot}`;
    $('o-bar').style.width=Math.min(100,prog/vol*100)+'%';
    const a=avg(b,dc);
    $('o-left').textContent=!st.rolls.length?'подходов нет':prog>=vol?'готово':(a>0?`≈${Math.ceil((vol-prog)/a)} (${Math.ceil((vol-prog)/a)*2} ч)`:'—');
    const mod=Math.max(-5,Math.min(5,mk-dfTot));
    $('final').innerHTML=prog>=vol
      ? `<b>Прогресс набран.</b> Финальная отделка: d20 ${b>=0?'+':''}${b} ${mod>=0?'+':'−'} ${Math.abs(mod)} (метки и дефекты) против СЛ ${dc}. Обычное от ${dc-b-mod}, хорошее от ${dc+5-b-mod}, отличное от ${dc+10-b-mod} на d20.`
      : `Поправка к отделке сейчас: ${mod>=0?'+':'−'}${Math.abs(mod)} (метки минус дефекты, предел ±5).`;
    save();
  }
  job.addEventListener('input',()=>{const j=JOBS[+job.value];$('vol').value=j[1];$('dc').value=j[2];render();});
  ['vol','dc','pb','ml','ws'].forEach(k=>$(k).addEventListener('input',render));
  $('ab').addEventListener('input',()=>{st.mods[$('abk').value]=+$('ab').value||0;render();});
  $('abk').addEventListener('input',()=>{$('ab').value=st.mods[$('abk').value]??0;render();});
  $('d20').addEventListener('input',()=>{$('sub-l').hidden=+$('d20').value!==1;});
  $('add').addEventListener('click',()=>{const d=Math.round(+$('d20').value);if(!(d>=1&&d<=20)){$('d20').focus();return;}
    const r={d,b:bonus(),dc:+$('dc').value||10};if(d===1){const s=Math.round(+$('sub').value);if(!(s>=1&&s<=20)){$('sub').focus();return;}r.sub=s;}
    if(st.sample){if(!confirm('Очистить пример и записать настоящий подход?'))return;st.rolls=[];st.sample=false;}st.rolls.push(r);$('d20').value='';$('sub').value='';$('sub-l').hidden=true;render();});
  $('d20').addEventListener('keydown',e=>{if(e.key==='Enter')$('add').click();});
  $('undo').addEventListener('click',()=>{st.rolls.pop();render();});
  $('reset').addEventListener('click',()=>{st.sample=false;st.rolls=[];render();});
  load();
  $('sample').addEventListener('click',()=>{if(st.rolls.length&&!st.sample&&!confirm('Заменить текущую работу примером?'))return;st.rolls=[{d:11},{d:16},{d:8},{d:20}];st.sample=true;render();});
  document.addEventListener('alcemy-craft-snapshot',e=>{e.detail.smith=snapshot()});
  document.addEventListener('alcemy-crafts-restored',e=>{F.forEach(k=>$(k).value=defaults[k]);st=freshState();load(e.detail.smith);render();});
  render();
}
