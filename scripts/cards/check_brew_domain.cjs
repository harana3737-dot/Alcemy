// Проверка чистого модуля варки без DOM, сборки HTML и браузера.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const rules=JSON.parse(fs.readFileSync(path.join(__dirname,'../rules.json'),'utf8')).tables;
const source=fs.readFileSync(path.join(__dirname,'brew_domain.js'),'utf8');
const domain=vm.runInNewContext(source+'\ncreateBrewDomain(tables)',{tables:rules});
const {brew,batchInfo,batchable}=domain;
let cases=0;
const near=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-9,label+': '+a+' != '+b);
for(const k of ['eff','oilw','salve','chg','rea','fl','psn','oils','basic']){
  for(let l=1;l<=10;l++){
    const c=Object.freeze({k,l});
    for(let M=1;M<=10;M++){
      for(const B of [-2,0,7,12,20]){
        for(let bits=0;bits<32;bits++){
          const ctx=Object.freeze(Object.fromEntries(['lab','first','metamagic','ess','help'].map((key,i)=>[key,!!(bits&(1<<i))])));
          const r=brew(c,M,B,ctx);
          const dc=rules.P_SL[l]+2+(l>M?5+l-M:0)+(ctx.first?2:0)+(ctx.metamagic&&!['basic','psn'].includes(k)?2:0)+(ctx.ess?2:0);
          assert.equal(r.dc,dc);
          assert.equal(r.bonus,B+(ctx.help?2:0));
          const faces={n20:1,hi:0,ok:0,un:0,fail:1};
          for(let die=2;die<=19;die++){
            const margin=die+r.bonus-r.dc;
            faces[margin>=5?'hi':margin>=0?'ok':margin>=-4?'un':'fail']++;
          }
          for(const [key,count] of Object.entries(faces))near(r.p[key],count/20,key);
          const b=batchInfo('sample',l,c,M,ctx.lab);
          assert.equal(r.n,ctx.first?1:b.size);
          assert.ok(r.n>=1);
          if(l>=6||l>M||!batchable(c))assert.equal(r.n,1);
          cases++;
        }
      }
    }
  }
}
const normal=brew({k:'eff',l:2},2,7,{});
assert.equal(normal.dc,12);assert.equal(normal.n,2);assert.equal(normal.time,'2 часа');
near(normal.p.hi,.5,'historical +7 high');near(normal.p.ok,.25,'historical +7 ordinary');
near(normal.p.un,.15,'historical +7 unstable');near(normal.p.fail,.05,'historical +7 failure');
assert.equal(brew({k:'eff',l:2},2,7,{first:true}).dc,14);
assert.equal(brew({k:'eff',l:5},3,7,{first:true}).dc,26);
assert.equal(brew({k:'eff',l:6},6,7,{}).time,'объём '+rules.WORK_VOLUME[6]);
for(let l=1;l<=10;l++)for(let M=1;M<=10;M++){
  const b=batchInfo('Зелье',l,null,M,false);
  const n=rules.POTION_BATCH_STEP*(M-l)+rules.POTION_BATCH_OFFSET;
  const expected=l>=6||l>M?1:M<=rules.POTION_BATCH_SMALL_M?n:l===M?rules.POTION_BATCH_OWN:Math.min(rules.POTION_BATCH_MAX,Math.max(rules.POTION_BATCH_MIN,n));
  assert.equal(b.size,expected);assert.equal(b.t,2);
}
console.log('Варка: '+cases+' комбинаций условий, 100 партий обычных зелий и исторические примеры; без браузера.');
