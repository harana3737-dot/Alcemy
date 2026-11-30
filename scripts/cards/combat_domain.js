// Чистые расчёты боя, не изменяют ST, сумку, журнал или часы.
function createCombatDomain({HEAL_R,HEAL_F,HEAL_D}){
  const healLvl=n=>{const m=String(n).match(/^Зелье(?: лечения)? (\d+)\.\1\b/);return m&&+m[1]<=10?+m[1]:0};
  const healMods=t=>({strong:/\+2 к лечению|Крепк/i.test(t),twin:/Сдвоен/i.test(t),weak:/Слаб/i.test(t),slow:/Медлен/i.test(t)});
  function healRound(lv,k,md){const d=HEAL_D[lv].slice(Math.min(k,HEAL_D[lv].length-1)),f=HEAL_F[lv]+(md.strong?2:0),cnt={};
    d.forEach(x=>cnt[x]=(cnt[x]||0)+1);const dice=Object.keys(cnt).map(Number).sort((a,b)=>b-a).map(x=>`${cnt[x]}к${x}`).join('+');
    return dice+(f>0?'+'+f:f<0?'−'+(-f):'')+(md.weak?' −2 (не ниже 1)':'')}
  function healingStep(h,first){
    const out=[];let i=h.i;
    const n=first&&h.md.twin?2:1;
    for(let j=0;j<n&&i<HEAL_R[h.lv];j++){out.push(healRound(h.lv,i,h.md));i++}
    return {i,out};
  }
  const sorceryTotal=r=>r.sp+r.meta;
  function sorceryChange(r,n,limits,gain=false){
    if(!Number.isSafeInteger(n)||n<0)return null;
    if(gain){
      if(sorceryTotal(r)+n>limits.sp+limits.meta)return null;
      const main=Math.min(limits.sp-r.sp,n);
      return {sp:r.sp+main,meta:r.meta+n-main};
    }
    if(n>sorceryTotal(r))return null;
    const main=Math.min(r.sp,n);
    return {sp:r.sp-main,meta:r.meta-(n-main)};
  }
  function damageResult(r,n){
    const used=Math.min(r.temp,n),hp=Math.max(0,r.hp-(n-used));
    return {used,patch:{temp:r.temp-used,hp,lastDamage:n,
      dc:n>0&&r.concentration?Math.max(10,Math.floor(n/2)):null,
      concentration:hp===0?'':r.concentration}};
  }
  return {healLvl,healMods,healRound,healingStep,sorceryTotal,sorceryChange,damageResult};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createCombatDomain};
