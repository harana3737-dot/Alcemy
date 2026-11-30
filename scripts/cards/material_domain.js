// Расчёт потребности и распознавание прежних текстовых обозначений.
// Только предпросмотр: предлагает распределение, но не списывает запасы.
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
  // Максимальный поток: одна порция трофея может покрыть лишь одно требование.
  // Остаточные рёбра позволяют перераспределять ранние назначения, если
  // иначе более ограниченное требование останется незакрытым.
  // Предпочтения порядка обхода не являются оптимизацией цены/качества.
  function allocateEssences(needs,stock,now){
    const eps=1e-8;
    if(!Number.isFinite(now))throw new Error('Требуется время снимка');
    const ids=new Set();
    for(const item of stock){
      if(typeof item.id!=='string'||!item.id||ids.has(item.id)||!Number.isFinite(item.q)||item.q<0)
        throw new Error('Неоднозначный остаток эссенции');
      ids.add(item.id);
    }
    for(const need of needs)
      if(!Number.isFinite(need.q)||need.q<0)throw new Error('Некорректная потребность в эссенции');
    const available=stock.filter(e=>e.q>eps&&!e.held&&!(e.exp!=null&&now>=e.exp))
      .sort((a,b)=>a.types.length-b.types.length||a.l-b.l);
    const sink=1+available.length+needs.length, graph=Array.from({length:sink+1},()=>[]);
    function edge(from,to,cap){
      const forward={to,cap,initial:cap,rev:graph[to].length};
      graph[from].push(forward);
      graph[to].push({to:from,cap:0,initial:0,rev:graph[from].length-1});
      return forward;
    }
    const links=[];
    available.forEach((e,i)=>{
      edge(0,1+i,e.q);
      needs.forEach((need,j)=>{
        if(essMatch(e,need.type)&&e.l>=need.l&&need.q>eps)
          links.push({i,j,edge:edge(1+i,1+available.length+j,Math.min(e.q,need.q))});
      });
    });
    needs.forEach((need,j)=>edge(1+available.length+j,sink,need.q));
    while(true){
      const parent=Array(graph.length).fill(null), queue=[0];parent[0]=[-1,-1];
      for(let head=0;head<queue.length&&!parent[sink];head++){
        const u=queue[head];
        graph[u].forEach((e,k)=>{
          if(e.cap>eps&&!parent[e.to]){parent[e.to]=[u,k];queue.push(e.to)}
        });
      }
      if(!parent[sink])break;
      let amount=Infinity;
      for(let v=sink;v!==0;){const [u,k]=parent[v];amount=Math.min(amount,graph[u][k].cap);v=u}
      for(let v=sink;v!==0;){const [u,k]=parent[v],e=graph[u][k];e.cap-=amount;graph[v][e.rev].cap+=amount;v=u}
    }
    const allocations=links.map(({i,j,edge})=>({need_index:j,stock_id:available[i].id,q:edge.initial-edge.cap}))
      .filter(x=>x.q>eps);
    const covered=needs.map((_,j)=>allocations.filter(x=>x.need_index===j).reduce((s,x)=>s+x.q,0));
    const deficits=needs.map((need,j)=>({...need,need_index:j,q:Math.max(0,need.q-covered[j])})).filter(x=>x.q>eps);
    return {allocations,deficits,ready:!deficits.length};
  }
  return {ORD,potKind,essParse,essParseAll,essMatch,planMaterialUse,allocateEssences};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createMaterialDomain};
