// Проверка валидатора без браузера: обычный JSON, граница глубины и опасные ключи.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'snapshot_contract.js'),'utf8');
const context=vm.createContext({});
vm.runInContext(source,context);
const valid={format:'alcemy-helper',version:1,settings:{},tracks:[],state:{v:1,T:0,
 people:[{id:'p1',name:'Талис',limit:7}],bag:[],ent:[],rests:[],r10:[],lrs:[],trig:[],log:[],
 mat:{gold:1,herbs:[],ess:[],cat:[],other:[]}}};
const validate=data=>{context.data=data;return vm.runInContext('validateSnapshotContract(data, typeof TALIS_LIMITS === "undefined" ? {} : TALIS_LIMITS, typeof LEGACY_BREWING_NEEDS === "undefined" ? [] : LEGACY_BREWING_NEEDS)',context)};
assert.equal(validate(valid),valid);
const identified={...valid,campaign:'talis',ruleset:'telessia'};
assert.equal(validate(identified),identified);
for (const fields of [{campaign:'shaerra'}, {ruleset:'other'}, {campaign:null}]) {
 assert.throws(()=>validate({...identified,...fields}),/другой кампании или набору правил/);
}
const withLots=ids=>({...valid,state:{...valid.state,bag:ids.map(lot_id=>({n:'Паук',who:'p1',q:1,...(lot_id===undefined?{}:{lot_id})}))}});
assert.doesNotThrow(()=>validate(withLots([undefined,'lot-v1-a','lot-v1-b'])));
for(const invalid of [['lot-v1-a','lot-v1-a'],[null],['e037'],['lot-v2-x'],[123]])assert.throws(()=>validate(withLots(invalid)),/Неверный/);
const withPlan=item=>({...valid,plans:{combo:{who:'p1',catalog:true,items:[{n:'Паук',q:1,...item}]},brewing:{search:'',stockOnly:false,need:''}}});
context.LEGACY_BREWING_NEEDS=[''];
assert.doesNotThrow(()=>validate(withPlan({lot_id:'lot-v1-a',lot_key:'[]'})));
for(const invalid of [{lot_id:'lot-v1-a'},{lot_key:'[]'},{lot_id:'e037',lot_key:'[]'}])assert.throws(()=>validate(withPlan(invalid)),/Неверный/);
delete context.LEGACY_BREWING_NEEDS;
const crafts={...valid,crafts:{version:1,smith:{rolls:[{d:10,b:7,dc:14}],mods:{str:4},sample:false},scroll:{lvl:'1',when:'rush','c-more':true}}};
assert.equal(validate(crafts),crafts);
assert.doesNotThrow(()=>validate({...valid,crafts:{version:1,smith:null,scroll:null}}));
for(const value of [{version:2,smith:null,scroll:null},{version:1,smith:{rolls:[{d:'<img>'}]},scroll:{}},{version:1,smith:null,scroll:{lvl:{}}}]){
 assert.throws(()=>validate({...valid,crafts:value}),/Неверный/);
}
const nested=depth=>{let value={};for(let i=0;i<depth;i++)value={child:value};return value};
assert.doesNotThrow(()=>validate({...valid,extra:nested(31)})); // root 0, extra 1 → 32
assert.throws(()=>validate({...valid,extra:nested(32)}),/слишком вложенный/);
const deep={...valid,extra:nested(15000)};
assert.throws(()=>validate(deep),/слишком вложенный/);
for(const key of ['__proto__','constructor','prototype']){
 const bad=JSON.parse(JSON.stringify(valid));bad.extra=JSON.parse(`{"${key}":{}}`);
 assert.throws(()=>validate(bad),/Неверный/);
}
assert.equal(validate(valid),valid);
// Подтверждённый источник для новой сумки проходит тот же штатный валидатор.
const folder=require('node:path').resolve(__dirname,'../../Источники/Сохранения');
const helper=fs.readFileSync(require('node:path').resolve(__dirname,'../../Помощник варки.html'),'utf8');
context.TALIS_LIMITS=JSON.parse(helper.match(/const TALIS_LIMITS=(.*);/)[1]);
vm.runInContext(helper.match(/^const LEGACY_BREWING_NEEDS=.*;$/m)[0],context);
const current=JSON.parse(fs.readFileSync(require('node:path').join(folder,'current.json'),'utf8'));
assert.equal(require('node:path').basename(current.snapshot),current.snapshot);
const archived=fs.readdirSync(folder).filter(name=>name.endsWith('.json')&&name!=='current.json');
assert.ok(archived.includes(current.snapshot));
for(const name of archived){
 const data=JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'));
 assert.deepEqual(validate(data),data,name);
}
console.log(`PASS: ${archived.length} historical exports`);
console.log('PASS: valid snapshot, legacy and craft data, invalid crafts, depth boundary, deep input, unsafe keys');
