// Быстрая проверка Ж-153 без браузера и пересборки HTML.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const fixture = JSON.parse(fs.readFileSync(path.join(root, 'docs/architecture/basic-recipe-progression-tests.json'), 'utf8'));
const source = fs.readFileSync(path.join(__dirname, 'table_tools.js'), 'utf8');
// Временный адаптер к монолиту: исполняем исходные функции, не копию алгоритма.
// После выделения чистого модуля заменить этот адаптер обычным импортом.
const boundary = source.indexOf('\nfunction supply(');
assert.ok(boundary > 0, 'Изменена граница адаптера table_tools.js');
const {block, target} = vm.runInNewContext(source.slice(0, boundary) +
  '\n;({block: basicResearchBlock, target: basicResearchTarget})', {D: []});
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
