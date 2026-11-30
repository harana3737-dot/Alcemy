// Проверка чистого модуля варки без DOM, сборки HTML и браузера.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const rules=JSON.parse(fs.readFileSync(path.join(__dirname,'../rules.json'),'utf8')).tables;
const source=fs.readFileSync(path.join(__dirname,'brew_domain.js'),'utf8');
const domain=vm.runInNewContext(source+'\ncreateBrewDomain(tables)',{tables:rules});
const {brew,batchInfo,batchable,volumeIdle,volumeModifier,volumeApproach,volumeActionBlock}=domain;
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

// Долгая варка: подходы — чистый переход; материалы, часы и запись вне него.
const week=10080,month=43200;
const initial={id:'v',dc:19,volume:90,prog:10,marks:0,hitch:2,def:0,last:0,log:[]};
const initialJSON=JSON.stringify(initial);
const approach=(v,face,total,help=false,minus=1,now=0)=>volumeApproach(v,face,total,help,minus,now,week,month);
const expectations=[
 [20,19,false,1,48,1,2,0],
 [10,29,false,1,39,2,2,0],
 [10,24,false,1,34,1,2,0],
 [10,19,false,1,29,0,2,0],
 [10,17,true,1,29,0,2,0],
 [10,15,false,1,17,0,0,1],
 [10,14,false,1,10,0,2,1],
 [1,100,true,20,0,0,2,1],
];
for(const [face,total,help,minus,prog,marks,hitch,def] of expectations){
  const next=approach(initial,face,total,help,minus);
  assert.equal(next.project.prog,prog);assert.equal(next.project.marks,marks);
  assert.equal(next.project.hitch,hitch);assert.equal(next.project.def,def);
  assert.equal(next.project.log.length,1);assert.equal(JSON.stringify(initial),initialJSON);
}
assert.equal(volumeIdle(initial,week-1,week,month).def,0);
assert.equal(volumeIdle(initial,week,week,month).def,0);
assert.equal(volumeIdle(initial,2*week,week,month).def,1);
assert.equal(volumeIdle(initial,month-1,week,month).ruined,false);
assert.equal(volumeIdle(initial,month,week,month).ruined,true);
const afterIdle=approach(initial,10,19,false,1,2*week).project;
assert.equal(afterIdle.def,1);assert.equal(afterIdle.last,2*week);
assert.equal(volumeIdle(afterIdle,2*week,week,month).def,0);
assert.equal(volumeModifier({...initial,marks:7},0,week,month),2);
assert.equal(volumeModifier({...initial,marks:1,def:6},0,week,month),-2);
assert.equal(volumeModifier({...initial,marks:2},3*week,week,month),0);
for(const [face,total,minus] of [[0,19,1],[21,19,1],[1.5,19,1],[1,19,0],[1,19,21],[2,NaN,1],[2,19.5,1]])assert.equal(approach(initial,face,total,false,minus),null);
assert.equal(approach({...initial,prog:90},20,30),null);
assert.equal(approach(initial,20,30,false,1,month),null);
const fullLog={...initial,log:Array.from({length:12},(_,i)=>({T:i,t:String(i)}))};
assert.equal(approach(fullLog,10,19).project.log.length,12);
assert.equal(fullLog.log[0].t,'0');
const check=(projects,v,expected,phase,now=0)=>volumeActionBlock(projects,v,expected,phase,now,week,month);
assert.equal(check([initial],initial,initialJSON,'approach'),'');
assert.ok(check([initial],initial,initialJSON,'finish'));
assert.ok(check([],initial,initialJSON,'approach'));
assert.ok(check([{...initial}],initial,initialJSON,'approach'));
assert.ok(check([initial],initial,'{}','approach'));
assert.ok(check([initial],initial,initialJSON,'approach',month));
assert.equal(check([initial],initial,initialJSON,'abandon',month),'');
const completed={...initial,prog:90},version=JSON.stringify(completed);
assert.equal(check([completed],completed,version,'finish'),'');
assert.ok(check([completed],completed,version,'approach'));
assert.ok(check([completed],completed,version,'finish',month));
assert.ok(check([],completed,version,'finish'));
console.log('Долгая варка: '+expectations.length+' исходов, границы простоя, журнал, завершение и устаревшие действия.');
