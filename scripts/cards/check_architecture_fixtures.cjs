// Проверка исторических эталонов, не движка игры и не браузера.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = name => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const fixture = name => read('docs/architecture/' + name + '.json');
const r=fixture('session19-replay'), k=fixture('recipe-knowledge-migration'), p=fixture('party-profile-migration');
const before=read(r.sources.before), after=read(r.sources.after);
let checks=0;
function eq(a,b,label){assert.deepEqual(a,b,label);checks++;}
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const qty=(xs,pred)=>sum(xs.filter(pred).map(x=>x.q));
function track(save,id){
  const matches=save.tracks.filter(t=>t.id===id);
  assert.equal(matches.length,1,id);
  return matches[0];
}
function extract(save){
  const s=save.state,m=s.mat;
  const herb=(kind,l)=>qty(m.herbs,x=>x.k===kind&&x.l===l);
  const ess=(type,l)=>qty(m.ess,x=>x.types.includes(type)&&x.l===l&&!x.held);
  const dose=n=>qty(s.bag,x=>x.who==='p1'&&x.n===n);
  return {gold_copper:Math.round(m.gold*100),heal_ii:herb('heal',2),heal_iii:herb('heal',3),
    poison_iii:herb('poison',3),mind_ii:ess('Разум',2),movement_ii:ess('Движение',2),
    reagents_gold:m.reagents??null,alchemy_hours:s.hrs.total,practice:track(save,'mastery-2-3').current,
    mind_marks:track(save,'formula-mind-common').current,movement_marks:track(save,'formula-move-common').current,
    kinetic_doses:dose('Кинетический рывок'),spider_doses:dose('Паук'),watchful_doses:dose('Бдительный отдых'),
    hp:s.talis.hp,sorcery_points:s.talis.sp+s.talis.meta,slots:s.talis.slots,clock:{T:s.T,dayOff:s.dayOff}};
}
for(const [label,save] of [['opening',before],['closing',after]]){
  const actual=extract(save);
  eq(Object.keys(actual).sort(),Object.keys(r[label]).sort(),label+' fields');
  for(const key of Object.keys(actual))eq(actual[key],r[label][key],label+'.'+key);
}
// Промежуточные остатки — расчётная последовательность, не реальные снимки.
const money=r.settlement.money;
function payment(id){const a=money.filter(x=>x.id===id);assert.equal(a.length,1,id);return a[0];}
eq(sum(money.filter(x=>x.delta_copper>0).map(x=>x.delta_copper)),r.settlement.income_copper,'income');
eq(-sum(money.filter(x=>x.delta_copper<0).map(x=>x.delta_copper)),r.settlement.expenses_copper,'expenses');
eq(-sum(money.filter(x=>x.kind==='materials').map(x=>x.delta_copper)),r.settlement.material_purchases_copper,'materials');
eq(r.opening.gold_copper+sum(money.map(x=>x.delta_copper)),r.closing.gold_copper,'wallet');
const keys=Object.keys(r.checkpoints.values[0]).filter(key=>key!=='after');
const state=Object.fromEntries(keys.map(key=>[key,r.opening[key]]));
state.heal_ii+=payment('heal-ii').quantity;
state.movement_ii+=payment('movement-ii').quantity;
state.reagents_gold=-payment('reagent-stock').delta_copper/100;
const periods={};
eq(r.operations.length,r.checkpoints.values.length,'checkpoint count');
for(const [i,op] of r.operations.entries()){
  state.alchemy_hours+=op.hours;state.practice+=op.practice;
  periods[op.period]=(periods[op.period]??0)+op.hours;
  for(const [key,v] of Object.entries(op.delta??{})){
    assert.ok(Object.hasOwn(state,key),'Unknown delta: '+key);
    state[key]+=v;assert.ok(state[key]>=0,'Negative resource: '+op.id+' '+key);
  }
  eq({after:op.id,...state},r.checkpoints.values[i],op.id);
}
for(const key of keys)eq(state[key],r.closing[key],'replay.'+key);
eq(periods,r.time.period_hours,'period hours');
eq(sum(Object.values(periods)),r.time.alchemy_hours,'total hours');
const f=r.final_reconciliation,mat=after.state.mat;
eq(after.state.knownRecipes,f.known_recipe_keys,'known recipes');
eq(after.state.bag.filter(x=>!['Кинетический рывок','Паук'].includes(x.n)),before.state.bag,'original bag');
eq(qty(mat.ess,x=>x.held&&x.l===2&&x.types.includes('Тело')),f.held_body_ii,'held body');
for(const [type,l,st,expected] of [['Стихия: огонь',3,'stable',f.stable_fire_iii],['Чувства',3,'stable',f.stable_feelings_iii],['Смерть/душа',3,'good',f.excellent_death_iii]])
  eq(qty(mat.ess,x=>x.types.includes(type)&&x.l===l&&x.st===st),expected,type);
eq(qty(mat.ess,x=>x.types.includes('Стихия: огонь')&&x.l===2),f.remaining_fire_ii,'fire II');
// Знания: сверка исторического снимка, без открытия новых рецептов.
eq(k.snapshot,r.sources.after,'same snapshot');
eq(k.legacy.knownRecipes,after.state.knownRecipes,'legacy keys');
for(const [id,t] of Object.entries(k.legacy.completed_variant_tracks)){
  const old=track(after,id);eq([old.current,old.target,old.done],[t.current,t.target,true],id);
}
for(const t of k.legacy.research){
  const old=track(after,t.id);eq([old.name,old.current,old.target],[t.name,t.current,t.target],t.id);
}
eq(mat.other.find(x=>x.n===k.legacy.separate_recipe_item.n),k.legacy.separate_recipe_item,'separate recipe');
eq(k.expected.open_effect_formulas.map(x=>x.source_key).sort(),after.state.knownRecipes.filter(x=>x.startsWith('Эликсир ')).sort(),'open formulas');
eq(k.expected.known_basic_recipes,after.state.knownRecipes.filter(x=>x.startsWith('Зелье лечения ')||x.startsWith('Яд ')),'basic recipes');
eq(k.expected.ink_recipe_open,track(after,'research-ink').done,'ink');
const cards=k.expected.available_common_effects,mastered=k.expected.mastered_effect_card_ids.slice().sort();
eq(new Set(cards.map(x=>x.card_id)).size,cards.length,'unique historical cards');
eq(cards.filter(x=>x.status==='mastered').map(x=>x.card_id).sort(),mastered,'mastered cards');
eq(Object.values(k.legacy.completed_variant_tracks).map(x=>x.card_id).sort(),mastered,'track to card map');
for(const c of cards)eq(c.first_brew_surcharge,c.status==='mastered'?0:2,c.card_id+' first brew');
// Контрольные числа профиля относятся к указанному историческому срезу.
const chars=p.characters,e=p.acceptance_examples.expected,ctx=p.work_contexts;
for(const [id,c] of Object.entries(chars)){
  for(const [ability,score] of Object.entries(c.abilities.scores))
    if(score!==null)eq(c.abilities.modifiers[ability],Math.floor((score-10)/2),id+'.'+ability);
  eq(c.abilities.modifiers.con+(c.saving_throw_proficiencies.includes('con')?c.proficiency_bonus:0),e.constitution_saves[id],id+' con save');
}
const p1=chars.p1,pF=chars.pF,pL=chars.pL;
eq(p1.limits.hp,after.state.talis.hp,'historical HP at rest');
eq(p1.limits.slots,after.state.talis.slots,'historical slots at rest');
eq(p1.limits.sorcery_points.class,after.state.talis.sp,'historical class SP');
eq(p1.limits.sorcery_points.feat,after.state.talis.meta,'historical feat SP');
// Мастерство II в этом срезе даёт +1, не универсальная формула шкалы.
eq(p1.mastery.alchemy,2,'alchemy mastery');eq(pF.mastery.hearth,2,'hearth mastery');
const alchemy=p1.abilities.modifiers.int+p1.tools.alchemist.bonus+1;
for(const place of ['ordinary','restored_lab'])eq(alchemy+ctx.alchemy.places[place],e.alchemy[place],place);
for(const [kind,tool] of [['smith','smith'],['jewelry','jeweler']]){
  for(const [ability,values] of Object.entries(e[kind])){
    const base=pF.abilities.modifiers[ability]+pF.tools[tool].bonus+1;
    eq(p.acceptance_examples.array_place_order[kind].map(place=>base+ctx[kind].places[place]),values,kind+'.'+ability);
  }
}
const ins=pL.confirmed_skill_bonuses.arcana+sum(Object.values(ctx.inscription.home));
for(const [quality,value] of Object.entries(e.inscription))eq(ins+ctx.inscription.ink_quality_bonus[quality],value,'ink.'+quality);
// Ж-155: историческая оценка предложения, не канонический прайс.
const catalog=fixture('catalog-identity-baseline'),impact=fixture('recipe-price-impact');
eq(impact.status,'not_live_data','price impact status');
eq(impact.source_revision,catalog.source_revision,'price revision');
eq(impact.source_blob_sha,catalog.source_blob_sha,'price source blob');
eq(impact.multiplier_proposed,10,'proposal factor');
const all=impact.groups.flatMap(g=>g.cards);
eq(all.length,catalog.expected_count,'price coverage');
eq(new Set(all.map(c=>c.id)).size,all.length,'unique price IDs');
const byId=new Map(catalog.rows.map(row=>[row[0],row]));
const tiers=l=>l<=2?'обычный':l<=5?'необычный':l<=7?'редкий':'очень редкий';
for(const group of impact.groups){
  eq(group.confirmed_purchase_price_gold,null,group.knowledge_group+' not approved');
  eq(group.card_count,group.cards.length,group.knowledge_group+' count');
  const numbers=group.cards.map(c=>c.illustrative_10x_gold).filter(x=>x!==null);
  eq(group.illustrative_min_gold,numbers.length?Math.min(...numbers):null,group.knowledge_group+' min');
  eq(group.illustrative_max_gold,numbers.length?Math.max(...numbers):null,group.knowledge_group+' max');
  eq(group.unpriced_count,group.cards.length-numbers.length,group.knowledge_group+' unpriced');
  for(const c of group.cards){
    const row=byId.get(c.id);
    assert.ok(row,c.id+' unknown legacy ID');
    eq([c.name,c.level],row.slice(1,3),c.id+' identity');
    const raw=c.catalog_price_raw;
    const gold=/^\d[\d ]*$/.test(raw)?Number(raw.replaceAll(' ','')):null;
    eq(c.catalog_price_gold,gold,c.id+' catalog price');
    eq(c.illustrative_10x_gold,gold===null||c.level===10?null:gold*10,c.id+' illustrative');
    const formula=row[4];
    const key=c.level===10?'Сюжетное открытие X':formula.startsWith('Эликсир ')?formula+' / '+tiers(c.level):formula.replace(/^(Заряд|Склянка) /,'Заряды и склянки ');
    eq(group.knowledge_group,key,c.id+' knowledge group');
  }
}
console.log('Исторические фикстуры: '+checks+' проверок; интеграция приложения не проверена.');
