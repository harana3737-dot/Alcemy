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
  function allocateEssences(needs,stock,now,preferLevel=false){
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
      .sort((a,b)=>preferLevel?a.l-b.l:a.types.length-b.types.length||a.l-b.l);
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
  // Проверка именно выбранных запасов, без автоматической подмены выбора.
  // Недостаток в одной строке не резервирует часть порции; пригодные строки
  // можно записать отдельно как расход при подтверждённом внешнем событии.
  function reviewMaterialUse(plan,mat,selection,now,config){
    const eps=1e-8,issues=[],essenceDebits=[];
    const issue=(code,message)=>issues.push({code,message});
    if(!plan)return {ready:true,issues,essenceDebits};
    if(!mat){issue('missing_stock','Нет снимка материалов');return {ready:false,issues,essenceDebits}}
    if(plan.herbs){
      const have=mat.herbs.filter(h=>h.k===plan.kind&&h.l===plan.herbs.l).reduce((s,h)=>s+h.q,0);
      if(have+eps<plan.herbs.q)issue('herbs_count','Не хватает трав нужного уровня');
    }else if(plan.value){
      const pools=mat.pools??['heal','poison'].filter(k=>mat.pool?.[k]).map(k=>({k,min:1,v:mat.pool[k]}));
      const have=mat.herbs.filter(h=>h.k===plan.kind&&h.l>=plan.lvl).reduce((s,h)=>s+h.q*config.herbPrices[h.l],0)
        +pools.filter(p=>p.k===plan.kind&&p.min>=plan.lvl).reduce((s,p)=>s+p.v,0);
      if(have+eps<plan.value)issue('herbs_value','Не хватает трав по ценности');
    }
    const byId=new Map(),ambiguous=new Set(),used=new Map();
    for(const e of mat.ess){
      if(byId.has(e.id))ambiguous.add(e.id);
      byId.set(e.id,e);
    }
    (plan.ess||[]).forEach((need,i)=>{
      const id=selection.essIds?.[i],e=byId.get(id);
      const label='Эссенция '+need.type+' '+(ROM[need.l]||'');
      if(!id){issue('essence_unselected',label+': не выбрана');return}
      if(!e||ambiguous.has(id)){issue('essence_unknown',label+': выбранный остаток не найден или неоднозначен');return}
      if(!essMatch(e,need.type)||e.l<need.l){issue('essence_ineligible',label+': выбран неподходящий или удержанный трофей «'+e.n+'»');return}
      if(e.exp!=null&&now>=e.exp){issue('essence_expired',label+': «'+e.n+'» просрочена; требуется разрешение мастера и отдельная сверка');return}
      if(e.q-(used.get(id)||0)+eps<need.q){issue('essence_short',label+': не хватает общего остатка «'+e.n+'»');return}
      used.set(id,(used.get(id)||0)+need.q);
      essenceDebits.push({need_index:i,stock_id:id,q:need.q});
    });
    if(plan.cat){
      const matching=mat.cat.filter(x=>x.id===selection.catId);
      const x=matching.length===1?matching[0]:null;
      if(!x||x.o!==plan.cat.o)issue('catalyst_unselected','Не выбран подходящий катализатор');
      else if((x.stable||config.catStable)+(x.risk??config.instabilityCount)-x.used<plan.cat.q)
        issue('catalyst_short','Не хватает применений выбранного катализатора');
    }
    if(plan.cm){
      const have=mat.other.find(o=>o.q>0&&o.n.toLowerCase().includes(plan.cm.k));
      if(!plan.cm.use){if(!have)issue('tool_missing','Нет инструмента рецепта: '+plan.cm.t)}
      else if(selection.componentMode==='other'){
        if(!have||have.q+eps<plan.cm.q)issue('component_short','Не хватает выбранного компонента: '+plan.cm.t);
      }else if(selection.componentMode==='gold'){
        if((mat.gold||0)+eps<plan.cm.gp*plan.cm.q)issue('gold_short','Не хватает монет на компонент: '+plan.cm.t);
      }else issue('component_unselected','Не выбран расход компонента: '+plan.cm.t);
    }
    return {ready:!issues.length,issues,essenceDebits};
  }
  // Предпросмотр исследовательской пробы. Один расчёт для предупреждений
  // и списания. Смешанные травы не заменяют поштучные; реактивы прежде монет.
  function planProbeUse(cost,mat,mult,now,herbPrices){
    const eps=1e-8,issues=[],herbDebits=[],essenceDebits=[];
    const result={issues,herbDebits,essenceDebits,reagents:0,gold:0};
    if(!cost||cost.type==='stage'||mult===0)return result;
    if(!Number.isFinite(mult)||mult<0)throw new Error('Некорректный множитель пробы');
    const c=cost;
    // Расчёт на копии учитывает уже зарезервированные поштучные травы.
    const herbs=mat.herbs.map(h=>({...h}));
    const pools=(mat.pools??['heal','poison'].filter(k=>mat.pool?.[k]).map(k=>({k,min:1,v:mat.pool[k]}))).map(p=>({...p}));
    const eligible=(kind,l)=>herbs.filter(h=>h.k===kind&&h.l>=l);
    const value=(kind,l)=>kind==='any'?value('heal',l)+value('poison',l):
      eligible(kind,l).reduce((s,h)=>s+h.q*herbPrices[h.l],0)+pools.filter(p=>p.k===kind&&p.min>=l).reduce((s,p)=>s+p.v,0);
    function reserveValue(kind,l,amount){
      if(kind==='any'){
        const heal=Math.min(amount,value('heal',l));
        reserveValue('heal',l,heal);reserveValue('poison',l,amount-heal);return;
      }
      for(const p of pools.filter(p=>p.k===kind&&p.min>=l&&p.v>0).sort((a,b)=>a.min-b.min)){
        if(amount<=eps)break;const x=Math.min(p.v,amount);p.v=+(p.v-x).toFixed(2);amount-=x;
      }
      for(const h of eligible(kind,l).filter(h=>h.q>0).sort((a,b)=>a.l-b.l)){
        if(amount<=eps)break;const x=Math.min(h.q,amount/herbPrices[h.l]);h.q=+(h.q-x).toFixed(4);amount-=x*herbPrices[h.l];
      }
    }
    function needValue(kind,l,q){
      if(q<=eps)return;
      if(value(kind,l)+eps<q){issues.push('Не хватает трав на '+q+' зм (ур. '+l+'+)');return}
      reserveValue(kind,l,q);herbDebits.push({mode:'value',kind,l,q});
    }
    if(c.type==='herbval'){needValue(c.k,c.l||1,c.value*mult);return result}
    if(c.herbs){
      const q=c.herbs*mult,hs=herbs.filter(h=>h.k===c.k&&h.l===c.l);
      if(hs.reduce((s,h)=>s+h.q,0)+eps<q)issues.push('Не хватает трав ур. '+c.l+' ×'+q);
      else{
        let left=q;for(const h of hs){if(left<=eps)break;const x=Math.min(h.q,left);h.q=+(h.q-x).toFixed(4);left-=x}
        herbDebits.push({mode:'count',kind:c.k,l:c.l,q});
      }
    }
    if(c.hv)needValue(c.k,c.l,c.hv*mult);
    const needs=[c.ess,c.ess2].filter(Boolean).map(e=>({...e,q:mult}));
    if(needs.length){
      try{
        const allocation=allocateEssences(needs,mat.ess,now,true);
        // Не расходовать неполный набор эссенций по догадке. Если проба
        // состоялась, дефицит и ручную сверку записывает вызывающий код.
        if(allocation.ready)essenceDebits.push(...allocation.allocations);
        else{
          for(const d of allocation.deficits)issues.push('Не хватает эссенции '+d.type+' '+ROM[d.l]+' ×'+d.q);
          issues.push('Набор эссенций не списан целиком; сверить фактический расход');
        }
      }catch(e){issues.push('Сверить остатки эссенций: '+e.message)}
    }
    if(c.gold){
      const need=c.gold*mult,stock=Math.min(need,mat.reagents||0),gold=+(need-stock).toFixed(2);
      if((mat.gold||0)+eps<gold)issues.push('Не хватает запаса реактивов и монет');
      else{result.reagents=stock;result.gold=gold}
    }
    return result;
  }
  // Чернила и противоядия: две равные по ценности части матрицы.
  // Цены передаются из существующих таблиц; экономия только для противоядия.
  function inkMaterialPlan(level,price){
    const l=Math.max(1,level),o=ORD(l);
    return {lvl:l,value:price/6,ess:{l,q:level===0?.5:1},cat:o?{o,q:1}:null};
  }
  function antidoteMaterialPlan(tier,save=false){
    return {lvl:tier.m,value:tier.p/6/(save?2:1),ess:null,cat:{o:tier.o,q:1}};
  }
  function reviewSpecialMaterialUse(plan,mat,selection,now,config){
    const result={ready:false,issues:[],herbDebits:[],essenceDebits:[],catDebit:null,essType:''};
    if(!mat){result.issues.push({code:'missing_stock',message:'Нет снимка материалов'});return result}
    for(const kind of ['heal','poison']){
      const r=reviewMaterialUse({kind,lvl:plan.lvl,value:plan.value},mat,{},now,config);
      if(r.ready)result.herbDebits.push({kind,l:plan.lvl,q:plan.value});
      else result.issues.push(...r.issues.map(x=>({...x,message:(kind==='heal'?'Лечебные':'Ядовитые')+': '+x.message})));
    }
    // Для чернил подходит любой тип; резонанс записывается только при
    // полном списании выбранной эссенции, не из отсутствующего трофея.
    const chosen=mat.ess.find(e=>e.id===selection.essId);
    const type=chosen?.types?.[0]||'';
    const needs=plan.ess?[{...plan.ess,type}]:[];
    const r=reviewMaterialUse({ess:needs,cat:plan.cat},mat,
      {essIds:[selection.essId],catId:selection.catId},now,config);
    result.issues.push(...r.issues);
    if(plan.ess&&r.essenceDebits.length){
      if(type){result.essenceDebits=r.essenceDebits;result.essType=type}
      else result.issues.push({code:'essence_type',message:'Не определён тип эссенции для резонанса'});
    }
    if(plan.cat&&!r.issues.some(x=>x.code.startsWith('catalyst_')))
      result.catDebit={stock_id:selection.catId,q:plan.cat.q};
    result.ready=!result.issues.length;
    return result;
  }
  // Результат объявляет игрок. Никаких случайных бросков или изменения запасов.
  const craftOutcomes=['n20','hi','ok','un','fl','n1'];
  const ESS_DAYS={n20:60,hi:30,ok:30,un:1};
  function catalystOutcome(order,result,stable,risk){
    if(!Number.isInteger(order)||order<1||order>4||!craftOutcomes.includes(result))
      throw new Error('Некорректный порядок или результат катализатора');
    const delta={n20:2,hi:1,ok:0,un:-1}[result];
    if(delta===undefined)return {item:null,total:0,mishap:result==='n1'};
    const sb=stable+delta,note={n20:'отличный (нат. 20)',hi:'качественный (5+)',un:'нестабильный (5.3)'}[result];
    return {item:{o:order,used:0,stable:sb,...(note?{note}:{})},total:sb+risk,mishap:false};
  }
  function reviewRefinement(stock,id,now,allowExpired=false){
    const matches=stock.filter(e=>e.id===id);
    const e=matches.length===1?matches[0]:null;
    if(!e)return {ready:false,reason:'Выбранный трофей отсутствует или неоднозначен'};
    if(e.held||!Number.isFinite(e.q)||e.q<=0||!['fresh','bad'].includes(e.st))
      return {ready:false,reason:'Выбранный трофей удержан, исчерпан или не требует переработки'};
    if(e.exp!=null&&now>=e.exp&&!allowExpired)
      return {ready:false,reason:'Срок хранения вышел: требуется разрешение мастера'};
    return {ready:true,amount:Math.min(1,e.q),repeat:e.st==='bad'};
  }
  function refinementOutcome(review,result,finishedAt){
    if(!review.ready||!craftOutcomes.includes(result)||!Number.isFinite(finishedAt))
      throw new Error('Некорректная переработка');
    const st=result==='ok'?'stable':['hi','n20'].includes(result)?'good':result==='un'&&!review.repeat?'bad':null;
    return {amount:review.amount,st,exp:st?finishedAt+ESS_DAYS[result]*1440:null,
      repeat:review.repeat,mishap:result==='n1'};
  }
  // Не сливать с удержанным запасом или записью с иным происхождением/заметкой.
  // Совпадение срока проверяет вызывающий код (с учётом игрового календаря).
  function sameRefinedStock(a,b){
    return !a.held&&!b.held&&a.n===b.n&&a.l===b.l&&a.st===b.st&&
      a.types.join()===b.types.join()&&(a.note||'')===(b.note||'');
  }
  return {ORD,potKind,essParse,essParseAll,essMatch,planMaterialUse,allocateEssences,reviewMaterialUse,planProbeUse,inkMaterialPlan,antidoteMaterialPlan,reviewSpecialMaterialUse,catalystOutcome,reviewRefinement,refinementOutcome,sameRefinedStock};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createMaterialDomain};
