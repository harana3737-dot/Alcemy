// Только диагностика перехода legacy name/card -> постоянный card_id.
// Не подключать к импорту или живому ST: исторические поля не переписываются.
function createIdentityAudit(rows){
  const byId=new Map(),byName=new Map();
  for(const [id,name,level,cls,formula] of rows){
    if(byId.has(id)||byName.has(name))throw Error('Неоднозначный каталог');
    const card={id,name,level,cls,formula};byId.set(id,card);byName.set(name,card);
  }
  function resolve(record,{explicitCard=false,stableIds=false}={}){
    const ref=explicitCard?record.card:undefined;
    const named=byName.get(record.n),linked=byName.get(ref);
    const result=(status,card)=>({status,...(card?{card_id:card.id}:{})});
    if(ref!=null&&ref!==''&&!linked)return result('unresolved_explicit_card');
    if(linked&&named&&linked.id!==named.id)return result('conflicting_names');
    const candidate=linked||named;
    if(Object.hasOwn(record,'card_id')){
      const id=byId.get(record.card_id);
      if(!id)return result('unresolved_id');
      if(candidate&&candidate.id!==id.id)return result('conflicting_id');
      if(!stableIds)return result('unverified_id_revision');
      return result('verified_id',id);
    }
    if(candidate)return result(linked?'explicit_name_match':'exact_name_match',candidate);
    const basic=String(record.n||'').match(/^(Зелье лечения|Яд) (\d+)\.\2$/);
    if(basic&&+basic[2]>=1&&+basic[2]<=10&&String(+basic[2])===basic[2])
      return {status:'basic_recipe',recipe_kind:basic[1]==='Яд'?'poison':'heal',level:+basic[2]};
    return result('outside_catalog_or_unresolved');
  }
  function audit(snapshot,options={}){
    const s=snapshot.state,entries=[];
    function scan(path,items,explicitCard=false){
      if(items==null)return;
      if(!Array.isArray(items))throw Error('Ожидался массив: '+path);
      items.forEach((item,index)=>entries.push({path:path+'['+index+']',name:item.n,
        ...resolve(item,{...options,explicitCard})}));
    }
    scan('state.bag',s.bag,true);
    scan('state.ent',s.ent);
    scan('state.plan.items',s.plan?.items);
    // Чернила — другой тип проекта, не карточка эликсира.
    if(s.vol!=null){
      if(!Array.isArray(s.vol))throw Error('Ожидался массив: state.vol');
      s.vol.forEach((v,i)=>entries.push({path:'state.vol['+i+']',name:v.n,
        ...(v.kind==='ink'?{status:'ink_project'}:v.kind==='elixir'?resolve(v,options):{status:'unresolved_project_kind'})}));
    }
    scan('plans.combo.items',snapshot.plans?.combo?.items);
    // Ключ знания и название образца — НЕ идентификатор карточки.
    return {entries,known_recipe_keys:[...(s.knownRecipes||[])],
      known_recipes_field_present:Object.hasOwn(s,'knownRecipes'),
      track_ids:(snapshot.tracks||[]).map(t=>t.id)};
  }
  return {resolve,audit};
}
module.exports={createIdentityAudit};
