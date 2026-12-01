// Быстрая проверка Ж-153 без браузера и пересборки HTML.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const fixture = JSON.parse(fs.readFileSync(path.join(root, 'docs/architecture/basic-recipe-progression-tests.json'), 'utf8'));
const {createRecipeDomain} = require('./recipe_domain.js');
const {BASIC, INK_RECIPE, recipeKey, knownRecipeKeys, knows, basicResearchBlock: block, basicResearchTarget: target, unknownEffectVariants, variantRollTable, resolveVariantRoll} = createRecipeDomain();
const key = (family, level) => (family === 'heal' ? 'Зелье лечения ' : 'Яд ') + level + '.' + level;
const track = (family, level) => ({id: 'recipe-' + family + '-' + level + level});
const classifications = {
  eligible_for_other_checks: /^$/,
  missing_previous_recipe: /^Ж-153:/,
  above_mastery: /выше текущего мастерства/,
  story_only: /только по сюжету/,
  already_known_preserve_flag_gap: /уже отмечен открытым/,
};
let checked = 0;
const deferred = [];
for (const c of fixture.cases) {
  if (c.acquisition === 'purchase_or_find') {
    assert.equal(c.expected, 'master_confirmation_required');
    deferred.push(c.id);
    continue; // Это не исследование; мастером не решено.
  }
  const keys = [...c.known_heal.map(l => key('heal', l)), ...c.known_poison.map(l => key('poison', l))];
  const project = track(c.family, c.level), tracks = [];
  const before = JSON.stringify({keys, project, tracks});
  assert.ok(classifications[c.expected], c.id);
  assert.match(block(project, c.mastery, keys, tracks), classifications[c.expected], c.id);
  assert.equal(JSON.stringify({keys, project, tracks}), before, c.id + ': состояние изменилось');
  checked++;
}
const heal = {id:'custom-heal',cost:{type:'probe',k:'heal',l:3,herbs:.75,sample:key('heal',3)}};
assert.equal(target(heal).n,key('heal',3));
assert.match(block(heal,3,[key('heal',1)],[]),/2\.2/);
assert.equal(block(heal,3,[],[{...track('heal',2),done:true}]),'');
assert.match(block(heal,3,[],[{...track('poison',2),done:true}]),/2\.2/);
assert.equal(block({...heal,cost:{...heal.cost,sample:'Паук'}},1,[],[]),'');
assert.equal(block({...heal,cost:{...heal.cost,type:'stage'}},1,[],[]),'');
assert.equal(block({...heal,cost:{...heal.cost,ess:'Тело II'}},1,[],[]),'');
assert.equal(target({id:'recipe-heal-1010'}).l,10);
assert.equal(target({id:'recipe-heal-23'}),null);
console.log('Ж-153: '+checked+' сценариев фикстуры и 9 дополнительных проверок; отложено: '+deferred.join(', '));

// Реальные исторические данные. Доступность формулы не означает освоение
// конкретного варианта. Не выводить знание из предмета-пергамента автоматически.
const read = name => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const knowledge = read('docs/architecture/recipe-knowledge-migration.json');
const catalog = read('docs/architecture/catalog-identity-baseline.json');
const snapshot = read(knowledge.snapshot);
const {knownRecipes: historicalKeys} = snapshot.state;
const tracks = snapshot.tracks;
const classes = {'эликсир-эффект':'eff','заряд-реакция':'rea','заряд':'chg',
  'мазь':'salve','метательная склянка':'fl','масло оружия':'oilw',
  'контрольный яд':'psn','масло кары':'oils'};
const cards = catalog.rows.map(([id,n,l,cls,f]) => {
  assert.ok(classes[cls], cls);
  return {id,n,l,k:classes[cls],f};
});
const frozen = JSON.stringify({historicalKeys,tracks,cards});
const available = cards.filter(c => knows(c,historicalKeys,tracks)).map(c=>c.id).sort();
assert.deepEqual(available,knowledge.expected.available_common_effects.map(c=>c.card_id).sort());
assert.deepEqual(BASIC.filter(c=>knows(c,historicalKeys,tracks)).map(c=>c.n),knowledge.expected.known_basic_recipes);
assert.equal(knows(INK_RECIPE,historicalKeys,tracks),knowledge.expected.ink_recipe_open);
assert.equal(JSON.stringify({historicalKeys,tracks,cards}),frozen);
const mind = {n:'пример',k:'eff',l:1,f:'Эликсир Разума'};
for(const l of [1,2,3,4,5,6,7,8,9,10]){
  const c={...mind,l};
  assert.equal(knows(c,['Эликсир Разума · редкая'],[]),l<=7);
  assert.equal(knows(c,['Эликсир Разума · обычная'],[]),l<=2);
}
assert.equal(recipeKey({...mind,l:10}),'пример');
assert.equal(knows({...mind,l:10},['пример'],[]),true);
for(const k of ['chg','rea','fl','psn','oilw','salve','oils']){
  const c={...mind,k,f:'общий рецепт'};
  assert.equal(recipeKey(c),'общий рецепт');
  assert.equal(knows(c,['общий рецепт'],[]),true);
}
assert.deepEqual(knownRecipeKeys(undefined),[key('heal',1)]);
assert.deepEqual(knownRecipeKeys([]),[]);
assert.equal(knows(BASIC[0],undefined,[]),true);
assert.equal(knows(BASIC[0],[],[]),false);
assert.equal(knows(INK_RECIPE,['Чернила'],[]),false);
assert.equal(knows(INK_RECIPE,[],[{id:'research-ink',done:true}]),true);
const historyGap=[key('heal',3)];
assert.equal(knows(BASIC[2],historyGap,[]),true);
assert.equal(knows(BASIC[1],historyGap,[]),false);
assert.match(block(track('heal',3),3,historyGap,[]),/уже отмечен/);
assert.match(block(track('heal',4),4,historyGap,[]),/^$/);
// Зафиксировать существующую асимметрию для миграции: трек разрешает
// следующее исследование, но сам по себе не открывает рецепт в списке варки.
assert.equal(knows(BASIC[1],[],[{...track('heal',2),done:true}]),false);
assert.equal(block(track('heal',3),3,[],[{...track('heal',2),done:true}]),'');
console.log('Знания: '+cards.length+' карточек исторического каталога; доступно '+available.length+'; отдельные проверки ступеней, треков и отсутствующих полей.');

// Ж-154: исторические списки конкретной формулы и уровня.
let rolls=0;
for(const group of knowledge.variant_roll_examples.groups){
  const mastered=new Set(knowledge.expected.mastered_effect_card_ids);
  assert.equal(group.levels.length,1);
  const scope={formula:group.formula,level:group.levels[0],keys:historicalKeys,tracks,masteredIds:[...mastered]};
  const before=JSON.stringify(cards);
  const table=unknownEffectVariants(cards,scope);
  assert.deepEqual(table,group.candidates);
  assert.equal(table.length,group.die_faces);
  for(let roll=1;roll<=table.length;roll++){
    assert.deepEqual(resolveVariantRoll(table,roll),group.candidates[roll-1]);
    rolls++;
  }
  for(const bad of [0,-1,table.length+1,1.5,NaN,'1'])
    assert.throws(()=>resolveVariantRoll(table,bad),RangeError);
  assert.equal(JSON.stringify(cards),before);
  assert.deepEqual(unknownEffectVariants([...cards].reverse(),scope),table);
  assert.deepEqual(unknownEffectVariants(cards,{...scope,keys:[]}),[]);
  assert.deepEqual(unknownEffectVariants(cards,{...scope,masteredIds:[...mastered,...table.map(r=>r.card_id)]}),[]);
  for(const row of table)assert.equal(row.level,scope.level);
}
assert.deepEqual(variantRollTable([]),[]);
assert.throws(()=>resolveVariantRoll([],1),RangeError);
assert.throws(()=>variantRollTable([cards[0],cards[0]]),/Неоднозначный/);
assert.throws(()=>variantRollTable([{n:'Без ID',l:1}]),/ID/);
console.log('Ж-154: '+knowledge.variant_roll_examples.groups.length+' исторических таблиц, '+rolls+' возможных результатов; конкретный уровень.');
assert.throws(()=>unknownEffectVariants(cards,{formula:'Эликсир Движения',level:[1,2],keys:historicalKeys,tracks,masteredIds:[]}),RangeError);

 // Два представления знания: импорт не решает расхождение, явная команда
 // исправляет только выбранный рецепт, отсутствие и пустой список различны.
 const refs=createRecipeDomain().createRecipeReferences([]);
 const legacy={knownRecipes:['Зелье лечения 1.1','неизвестное название']};
 refs.stamp(legacy);assert.deepEqual(legacy.recipeReferences,{version:1,ids:['basic:heal:1']});
 const conflict={knownRecipes:['Зелье лечения 1.1','Зелье лечения 2.2','старый ключ'],
   recipeReferences:{version:1,ids:['basic:heal:1','basic:heal:3','unknown:id']}};
 const old=JSON.stringify(conflict);
 assert.deepEqual(refs.read(conflict),['Зелье лечения 1.1','старый ключ']);
 assert.deepEqual(refs.inspect(conflict).conflicts,['Зелье лечения 2.2','Зелье лечения 3.3']);
 refs.stamp(conflict);assert.equal(JSON.stringify(conflict),old);
 refs.setKnown(conflict,'Зелье лечения 2.2',true);
 assert.deepEqual(refs.inspect(conflict).conflicts,['Зелье лечения 3.3']);
 assert.ok(conflict.recipeReferences.ids.includes('unknown:id'));
 assert.ok(conflict.knownRecipes.includes('старый ключ'));
 refs.setKnown(conflict,'Зелье лечения 3.3',false);
 assert.deepEqual(refs.inspect(conflict).conflicts,[]);
 assert.deepEqual(refs.read({knownRecipes:[],recipeReferences:{version:1,ids:['basic:heal:1']}}),[]);
 assert.deepEqual(refs.read({recipeReferences:{version:1,ids:['basic:heal:3']}}),['Зелье лечения 3.3']);
 assert.deepEqual(refs.read({recipeReferences:{version:2,ids:['basic:heal:1']}}),[]);
 assert.deepEqual(refs.read({}),['Зелье лечения 1.1']);
 const unsupported={knownRecipes:['Зелье лечения 1.1'],recipeReferences:{version:2,ids:['basic:heal:1']}};
 const saved=JSON.stringify(unsupported);assert.throws(()=>refs.setKnown(unsupported,'Зелье лечения 2.2',true),/сверка/);
 assert.equal(JSON.stringify(unsupported),saved);
 console.log('PASS recipe references: legacy, explicit empty, intersection, unknowns, targeted resolution and unsupported version');
