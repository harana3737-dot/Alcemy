// Расчёт потребности и распознавание прежних текстовых обозначений.
// Только предпросмотр: не выбирает и не списывает конкретные запасы.
function createMaterialDomain(ROM){
  const ORD=l=>l<=2?0:l<=5?1:l<=7?2:l<=9?3:4;

  function potKind(n){return /^Яд(\s|$)/.test(n)?'poison':/лечени/i.test(n)?'heal':'potion'}

  function essParseAll(c){const parts=String(c.e).split(' + ');const first=essParse({e:parts[0],l:c.l});
    return [first,...parts.slice(1).map(x=>{const p=essParse({e:x,l:first.l});if(!/\s(X|IX|VIII|VII|VI|V|IV|III|II|I)\b/.test(x))p.l=first.l;return p})]}
  function essParse(c){const m=String(c.e).match(/^(.*?)\s+(X|IX|VIII|VII|VI|V|IV|III|II|I)\b/);return m?{type:m[1],l:ROM.indexOf(m[2])}:{type:String(c.e),l:c.l}}
  const essMatch=(it,type)=>!it.held&&it.types.some(t=>t===type||type.startsWith(t)||t.startsWith(type));

  function planMaterialUse(n,lvl,c,k,savings){
    const att=k.n20+k.hi+k.ok+k.un+k.fl;if(!att)return null;
    const saved=Math.min(att,savings);
    const kind=c?(c.b==='ядовитая'?'poison':'heal'):(potKind(n)==='poison'?'poison':'heal');
    const byValue=!!c&&['chg','psn','rea','fl','oils'].includes(c.k);
    const P={att,kind,saved,byValue,lvl};
    if(byValue){const v=parseFloat(String(c.p).replace(/\s/g,'').replace(',','.'))||0;P.value=Math.max(0,att-saved/2)*v/3}
    else P.herbs={l:lvl,q:Math.max(0,att-saved)*lvl};
    if(c)P.ess=essParseAll(c).map(e=>({...e,q:att}));
    if(lvl>=3)P.cat={o:ORD(lvl),q:att};
    if(c&&c.cm)P.cm={...c.cm,q:att};
    return P;
  }
  return {ORD,potKind,essParse,essParseAll,essMatch,planMaterialUse};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createMaterialDomain};
