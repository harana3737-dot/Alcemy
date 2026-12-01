// Контракт импорта версии 1. Лимиты и допустимые планы передаёт приложение.
const TALIS_SNAPSHOT_IDENTITY = Object.freeze({campaign:'talis', ruleset:'telessia'});
function validateSnapshotContract(data, limits, brewingNeeds){
  const fail=()=>{throw Error('Неверный или повреждённый файл сохранения')};
  // Обычное сохранение имеет глубину < 10; запас допускает новые вложенные поля.
  const pending=[[data,0]],seen=new WeakSet();
  while(pending.length){
    const [x,depth]=pending.pop();if(!x||typeof x!=='object')continue;
    if(depth>32)throw Error('Файл сохранения слишком вложенный (максимум 32 уровня)');
    if(seen.has(x))fail();seen.add(x);
    for(const k of Object.keys(x)){
      if(['__proto__','constructor','prototype'].includes(k))fail();
      const child=x[k];if(child&&typeof child==='object')pending.push([child,depth+1]);
    }
  }
  if(data?.format!=='alcemy-helper'||data.version!==1||data.state?.v!==1||!Array.isArray(data.tracks)||!data.settings)fail();
  for (const [field, expected] of Object.entries(TALIS_SNAPSHOT_IDENTITY)) {
    if (Object.hasOwn(data, field) && data[field] !== expected) {
      throw Error('Сохранение относится к другой кампании или набору правил');
    }
  }
  const s=data.state;
  if(data.situation&&(typeof data.situation!=='object'||Object.values(data.situation).some(v=>typeof v!=='boolean')))fail();
  for(const key of ['people','bag','ent','rests','r10','lrs','trig','log'])if(!Array.isArray(s[key]))fail();
  if(!Number.isFinite(s.T)||s.T<0||!s.people.length||!s.mat||!Number.isFinite(s.mat.gold)||s.mat.gold<0)fail();
  for(const key of ['rests','r10','lrs'])if(s[key].some(v=>!Number.isFinite(v)))fail();
  if(s.log.some(l=>typeof l.t!=='string'||!Number.isFinite(l.T)))fail();
  for(const e of s.ent)if(typeof e.n!=='string'||typeof e.who!=='string'||!Number.isFinite(e.t0)||!Number.isFinite(e.dur)||!Number.isFinite(e.tox))fail();
  if(s.mat.reagents!=null&&(!Number.isFinite(s.mat.reagents)||s.mat.reagents<0))fail();
  for(const key of ['herbs','ess','cat','other'])if(!Array.isArray(s.mat[key]))fail();
  const ids=new Set();for(const p of s.people){if(typeof p.id!=='string'||typeof p.name!=='string'||!Number.isFinite(p.limit)||ids.has(p.id))fail();ids.add(p.id);}
  if(s.ent.some(e=>!ids.has(e.who)))fail();
  if(s.trig.some(t=>!t||!ids.has(t.who)||!Number.isFinite(t.T)))fail();
  if(s.plan&&(!Array.isArray(s.plan.items)||s.plan.items.some(i=>typeof i.n!=='string'||!ids.has(i.who)||!Number.isFinite(i.q)||i.q<0)))fail();
  if(s.hrs&&(!Number.isFinite(s.hrs.total)||!Array.isArray(s.hrs.log)||s.hrs.log.some(l=>typeof l.w!=='string'||!Number.isFinite(l.T)||!Number.isFinite(l.h))))fail();
  if(s.hrs?.undated!=null&&(!Array.isArray(s.hrs.undated)||
    s.hrs.undated.some(l=>!l||typeof l.w!=='string'||!Number.isFinite(l.h)||l.h<0||l.h===0&&!(l.g>0)||
      l.g!=null&&(!Number.isFinite(l.g)||l.g<0)||
      (l.startDay!=null||l.endDay!=null)&&(!Number.isSafeInteger(l.startDay)||!Number.isSafeInteger(l.endDay)||l.endDay<l.startDay))))fail();
  if(s.fight){const f=s.fight,integer=(v,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
    if(typeof f.on!=='boolean'||!integer(f.round,0)||!Array.isArray(f.heals)||!Array.isArray(f.coats)||!Array.isArray(f.now)||f.now.some(t=>typeof t!=='string'))fail();
    if(f.sub!=null&&!integer(f.sub,0,9)||f.turned!=null&&typeof f.turned!=='boolean'||f.ctl!=null&&typeof f.ctl!=='boolean')fail();
    for(const h of f.heals)if(!h||!ids.has(h.who)||typeof h.n!=='string'||!integer(h.lv,1,10)||!integer(h.i,0)||!h.md||typeof h.md!=='object'||Array.isArray(h.md)||Object.values(h.md).some(v=>typeof v!=='boolean')||h.wait!=null&&typeof h.wait!=='boolean')fail();
    for(const c of f.coats)if(!c||!ids.has(c.who)||typeof c.n!=='string'||typeof c.ctl!=='boolean'||!integer(c.left,0))fail();
  }
  if(s.talis){const r=s.talis,n=x=>Number.isSafeInteger(x)&&x>=0;
    if(!n(r.hp)||r.hp>limits.hp||!n(r.temp)||!n(r.sp)||r.sp>limits.sp||!n(r.meta)||r.meta>limits.meta||
      !r.slots||![1,2].every(l=>n(r.slots[l]))||Object.keys(r.slots).some(l=>!Object.hasOwn(limits.slots,l)||!n(r.slots[l]))||typeof r.concentration!=='string'||typeof r.reaction!=='boolean'||
      (r.dc!==null&&(!n(r.dc)||r.dc<10))||!n(r.lastDamage))fail();}
  const lotIds=new Set();
  for(const b of s.bag){
    if(typeof b.n!=='string'||!ids.has(b.who)||!Number.isFinite(b.q)||b.q<0)fail();
    if(Object.hasOwn(b,'lot_id')){
      if(typeof b.lot_id!=='string'||!/^lot-v1-[a-z0-9-]{1,80}$/.test(b.lot_id)||lotIds.has(b.lot_id))fail();
      lotIds.add(b.lot_id);
    }
  }
  for(const h of s.mat.herbs)if(!['heal','poison'].includes(h.k)||!Number.isInteger(h.l)||h.l<1||h.l>10||!Number.isFinite(h.q)||h.q<0)fail();
  for(const e of s.mat.ess)if(typeof e.id!=='string'||typeof e.n!=='string'||!Array.isArray(e.types)||e.types.some(t=>typeof t!=='string')||!Number.isInteger(e.l)||e.l<1||e.l>10||!Number.isFinite(e.q)||e.q<0)fail();
  for(const c of s.mat.cat)if(typeof c.id!=='string'||!Number.isInteger(c.o)||c.o<1||c.o>4||!Number.isFinite(c.used)||c.used<0||
    c.risk!=null&&(!Number.isInteger(c.risk)||c.risk<0||c.risk>5))fail();
  for(const o of s.mat.other)if(typeof o.n!=='string'||!Number.isFinite(o.q)||o.q<0)fail();
  if(s.knownRecipes&&(!Array.isArray(s.knownRecipes)||s.knownRecipes.some(k=>typeof k!=='string')))fail();
  if(s.recipeReferences?.version===1&&(!Array.isArray(s.recipeReferences.ids)||
    s.recipeReferences.ids.some(id=>typeof id!=='string')))fail();
  if(s.mat.pools&&(!Array.isArray(s.mat.pools)||s.mat.pools.some(p=>!['heal','poison'].includes(p.k)||!Number.isInteger(p.min)||p.min<1||p.min>10||!Number.isFinite(p.v)||p.v<0)))fail();
  if(data.plans!=null){
    const c=data.plans.combo,b=data.plans.brewing;
    if(!c||!b||typeof c.who!=='string'||typeof c.catalog!=='boolean'||!Array.isArray(c.items)||c.items.length>5)fail();
    if(c.concentration!=null&&typeof c.concentration!=='string'||c.search!=null&&typeof c.search!=='string'||c.filter!=null&&!['','soft','alchemy','normal','none'].includes(c.filter))fail();
    for(const item of c.items){
      if(!item||typeof item.n!=='string'||!Number.isInteger(item.q)||item.q<1||item.q>5||item.variant!=null&&(!Number.isInteger(item.variant)||item.variant<0)||item.note!=null&&typeof item.note!=='string')fail();
      if(Object.hasOwn(item,'lot_id')||Object.hasOwn(item,'lot_key')){
        if(typeof item.lot_id!=='string'||!/^lot-v1-[a-z0-9-]{1,80}$/.test(item.lot_id)||typeof item.lot_key!=='string'||!item.lot_key)fail();
      }
      if(item.mods!=null&&(typeof item.mods!=='object'||Array.isArray(item.mods)||Object.values(item.mods).some(v=>typeof v!=='boolean')))fail();
      if(item.other!=null&&(!Array.isArray(item.other)||item.other.some(v=>typeof v!=='string')))fail();
    }
    for(const key of ['budget','hours','week','progress'])if(b[key]!=null&&(!Number.isFinite(b[key])||b[key]<0))fail();
    if(typeof b.search!=='string'||typeof b.stockOnly!=='boolean'||!brewingNeeds.includes(b.need))fail();
  }
  if(data.crafts!=null){
    const c=data.crafts,obj=x=>x&&typeof x==='object'&&!Array.isArray(x),scalar=x=>typeof x==='string'||typeof x==='number'&&Number.isFinite(x);
    if(!obj(c)||c.version!==1||!Object.hasOwn(c,'smith')||!Object.hasOwn(c,'scroll'))fail();
    if(c.smith!==null){const s=c.smith;
      if(!obj(s)||!Array.isArray(s.rolls)||s.sample!=null&&typeof s.sample!=='boolean')fail();
      for(const r of s.rolls)if(!obj(r)||!Number.isInteger(r.d)||r.d<1||r.d>20||['b','dc','sub'].some(k=>r[k]!=null&&(!Number.isFinite(r[k])||(k==='sub'&&(!Number.isInteger(r[k])||r[k]<1||r[k]>20)))))fail();
      if(s.mods!=null&&(!obj(s.mods)||Object.entries(s.mods).some(([k,v])=>!['str','dex','int','wis'].includes(k)||!Number.isFinite(v))))fail();
      if(['job','vol','dc','abk','ab','pb','ml','ws'].some(k=>s[k]!=null&&!scalar(s[k])))fail();
    }
    if(c.scroll!==null&&(!obj(c.scroll)||Object.values(c.scroll).some(v=>!scalar(v)&&typeof v!=='boolean')))fail();
  }
  for(const k of ['m','b','anar','sel','tab','theme'])if(data.settings[k]!=null&&typeof data.settings[k]!=='string')fail();
  if(data.settings.m!=null&&(!Number.isInteger(+data.settings.m)||+data.settings.m<1||+data.settings.m>10))fail();
  if(data.settings.b!=null&&(!Number.isFinite(+data.settings.b)||+data.settings.b< -5||+data.settings.b>30))fail();
  const tids=new Set();for(const t of data.tracks){if(typeof t.id!=='string'||!/^[\w-]+$/.test(t.id)||tids.has(t.id)||typeof t.name!=='string'||!Number.isFinite(t.current)||!Number.isFinite(t.target)||t.target<=0)fail();tids.add(t.id);}
  return data;
}
