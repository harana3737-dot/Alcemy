// Диагностический эталон, не проверка фактического импорта.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createIdentityAudit}=require('./identity_audit_reference.cjs');
const root=path.resolve(__dirname,'../..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const baseline=read('docs/architecture/catalog-identity-baseline.json');
const {resolve,audit}=createIdentityAudit(baseline.rows);
for(const [id,n] of baseline.rows){
  assert.deepEqual(resolve({n}),{status:'exact_name_match',card_id:id});
  assert.deepEqual(resolve({n:'Иное название дозы',card:n},{explicitCard:true}),{status:'explicit_name_match',card_id:id});
}
const oldPath='Источники/Сохранения/alcemy-save-2026-11-29-mind-essences.json';
const currentPath='Источники/Сохранения/alcemy-save-2026-11-29-session19-material-history.json';
const knowledge=read('docs/architecture/recipe-knowledge-migration.json');
const expected=[
 ['basic_recipe',null],['outside_catalog_or_unresolved',null],['outside_catalog_or_unresolved',null],
 ['outside_catalog_or_unresolved',null],['explicit_name_match','e080'],['explicit_name_match','e059'],
 ['basic_recipe',null],['explicit_name_match','e059'],['explicit_name_match','e059'],
 ['basic_recipe',null],['basic_recipe',null],['explicit_name_match','e039'],['explicit_name_match','e037']
];
let positions=0;
for(const [p,n] of [[oldPath,11],[currentPath,13]]){
  const s=read(p),before=JSON.stringify(s),r=audit(s);
  assert.equal(r.entries.length,n);
  assert.deepEqual(r.entries.map(e=>[e.status,e.card_id??null]),expected.slice(0,n));
  assert.deepEqual(r.known_recipe_keys,s.state.knownRecipes);
  assert.deepEqual(r.track_ids,s.tracks.map(t=>t.id));
  assert.equal(JSON.stringify(s),before);
  positions+=n;
}
const current=read(currentPath);
const completed=Object.entries(knowledge.legacy.completed_variant_tracks).map(([id,k])=>{
  const t=current.tracks.find(t=>t.id===id);
  assert.ok(t&&t.done);assert.equal(t.current,k.current);assert.equal(t.target,k.target);
  return k.card_id;
});
assert.deepEqual(completed.sort(),[...knowledge.expected.mastered_effect_card_ids].sort());
assert.deepEqual(current.state.knownRecipes,knowledge.legacy.knownRecipes);
assert.deepEqual(resolve({n:'Паук',card:'Кинетический рывок'},{explicitCard:true}),{status:'conflicting_names'});
assert.deepEqual(resolve({n:'Паук',card:'Неизвестный'},{explicitCard:true}),{status:'unresolved_explicit_card'});
assert.deepEqual(resolve({n:'Паук',card_id:'e039'},{stableIds:true}),{status:'conflicting_id'});
assert.deepEqual(resolve({n:'Паук',card_id:'e037'}),{status:'unverified_id_revision'});
assert.deepEqual(resolve({n:'Паук',card_id:'e037'},{stableIds:true}),{status:'verified_id',card_id:'e037'});
assert.deepEqual(resolve({n:'Паук',card_id:'e013'},{stableIds:true}),{status:'unresolved_id'});
for(const n of ['Паук (нестабильное)','Цепкая хватка','Пергамент «Цепкая хватка»','Эликсир Разума · обычная','Яд 2.3','Зелье лечения 11.11','Зелье лечения 02.02']){
  assert.equal(resolve({n}).status,'outside_catalog_or_unresolved',n);
}
const synthetic={state:{bag:[{n:'Паук (нестабильное)',card:'Паук',q:1,note:'дефект: ещё не назначен'}],
  ent:[{id:'dose-use',n:'Паук',k:'eff'}],plan:{items:[{id:'plan',n:'Паук'}]},
  vol:[{id:'brew',kind:'elixir',n:'Паук'},{id:'ink',kind:'ink',n:'Чернила VI'}]},
  plans:{combo:{items:[{n:'Паук',q:1,variant:0}]}},tracks:[]};
const before=JSON.stringify(synthetic),a=audit(synthetic);
assert.deepEqual(a.entries.map(x=>x.path),['state.bag[0]','state.ent[0]','state.plan.items[0]','state.vol[0]','state.vol[1]','plans.combo.items[0]']);
assert.deepEqual(a.entries.map(x=>x.card_id??null),['e037','e037','e037','e037',null,'e037']);
assert.equal(a.entries[4].status,'ink_project');
assert.equal(a.known_recipes_field_present,false);
assert.equal(JSON.stringify(synthetic),before);
assert.throws(()=>createIdentityAudit([...baseline.rows,baseline.rows[0]]),/Неоднозначный/);
const folder='Источники/Сохранения';
const archive=fs.readdirSync(path.join(root,folder),{withFileTypes:true})
  .filter(item=>item.isFile()&&item.name.endsWith('.json')&&item.name!=='current.json')
  .map(item=>item.name).sort();
let snapshots=0,total=0;
const counts=new Map(),issues=[];
for(const name of archive){
  const data=read(path.join(folder,name));
  if(data.format!=='alcemy-helper'||data.version!==1||!data.state)continue;
  snapshots++;
  const result=audit(data);
  total+=result.entries.length;
  for(const entry of result.entries){
    counts.set(entry.status,(counts.get(entry.status)||0)+1);
    if(/^(conflicting|unverified|unresolved)/.test(entry.status))
      issues.push([name,entry.path,entry.name,entry.status]);
  }
}
assert.ok(snapshots>=2);
console.log('Исторические сохранения: '+snapshots+' файлов, '+total+' ссылок.');
for(const [status,count] of [...counts].sort())console.log('  '+status+': '+count);
for(const [file,position,name,status] of issues)console.log('  '+file+' '+position+' «'+name+'» — '+status);
console.log('Идентичность: '+baseline.rows.length+' карточек × 2 способа ссылки, '+positions+' исторических позиций, 3 подтверждённых трека, конфликтные и синтетические ссылки. Не миграция.');
