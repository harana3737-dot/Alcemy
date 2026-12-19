// Read-only player-analysis gate. Does not intercept ordinary ChatGPT replies or prove semantic correctness.
import fs from "node:fs";
import {execFileSync} from "node:child_process";
import path from "node:path";
import {fileURLToPath} from "node:url";
const SOURCE={
  "model": "docs/character-context/current-character-context.md",
  "bio": "Источники/Талис — предыстория.md",
  "s15": "Источники/Сессия 15 — расширенный сюжетный конспект.md",
  "s12": "Источники/Сессия 12 — расширенный сюжетный конспект.md",
  "notes": "Источники/Записки Талиса обо всём, что накопилось.md",
  "quest": "Источники/Логи сессий 1–13 и записки Талиса.md",
  "review": "docs/character-context/notes-reasoning-09-accumulated.md",
  "review12": "docs/character-context/notes-reasoning-08-quest.md"
};
const cardDir="docs/character-context/reasoning-pilot/";
function selectCards(read,request,add){
 const index=read(cardDir+"examples.md");
 const rows=[...index.text.matchAll(/^\| \[(.+?)\]\(cards\.md#(card-[\w-]+)\) \| (.+?) \|/gm)];
 const file=cardDir+"cards.md";
 const lines=read(file).text.replace(/\r\n/g,"\n").split("\n");
 const ranges=new Map();
 let active;
 for(const [i,line] of lines.entries()){
  if(/^## |^<a id="card-/.test(line)){
   if(active)active.end=i;
   active=null;
  }
  const id=line.match(/^<a id="(card-[\w-]+)">/)?.[1];
  if(id){
   if(ranges.has(id))throw Error("Duplicate card "+id);
   active={start:i+1,end:lines.length};
   ranges.set(id,active);
  }
 }
 if(!rows.length||new Set(rows.map(r=>r[2])).size!==rows.length||rows.length!==ranges.size||rows.some(r=>!ranges.has(r[2])))throw Error("Card index mismatch");
 const words=s=>new Set(s.toLowerCase().replaceAll("ё","е").match(/[а-я]{4,}/g)??[]);
 const query=words(request.question);
 const numbers=new Set([...request.question.matchAll(/№\s*(\d+)/g)].map(m=>"card-"+m[1]));
 const hits=rows.map(([,title,id,tags])=>{
  const terms=words(title+" "+tags);
  const matches=[...query].filter(w=>terms.has(w));
  const score=numbers.has(id)?1000:matches.reduce((n,w)=>n+1/rows.filter(r=>words(r[1]+" "+r[3]).has(w)).length,0);
  return {id,score,matches};
 }).filter(x=>x.score>=1).sort((a,b)=>b.score-a.score);
 let ids=request.cards;
 if(ids===undefined)ids=hits.slice(0,2).map(x=>x.id);
 if(!Array.isArray(ids)||ids.length>2||ids.some(id=>!ranges.has(id))||new Set(ids).size!==ids.length)throw Error("Choose up to two distinct card IDs from examples.md");
 for(const id of ids)add(id,file,ranges.get(id));
 return {indexBlob:index.blob,count:rows.length,selected:ids,method:request.cards===undefined?"question":"explicit",candidates:hits.slice(0,5)};
}
function packet(read,revision,request){
 if(!/^[a-f0-9]{40}$/.test(revision)||typeof request.question!=="string"||!request.question.trim())throw Error("Required commit SHA and question");
 if(request.perspective!=="player")throw Error("Player-only packet: not for character or GM");
 const session=request.session??null;if(session!==null&&(!Number.isInteger(session)||session<1))throw Error("Invalid session");
 const parts=[],seen=new Set();
 function add(id,path,range={}){
  if(seen.has(id)||!id||!path)throw Error("Duplicate or missing source id");seen.add(id);
  const f=read(path);if(!f?.text||!/^[a-f0-9]{40}$/.test(f.blob))throw Error("Missing source "+path);
  const ls=f.text.replace(/\r\n/g,"\n").split("\n");const unique=prefix=>{const hits=ls.flatMap((l,i)=>l.startsWith(prefix)?[i]:[]);if(hits.length!==1)throw Error("Missing/ambiguous anchor "+prefix);return hits[0]};
  const start=range.from?unique(range.from):range.start!==undefined?range.start-1:0;
  const end=range.until?unique(range.until):range.through?unique(range.through)+1:range.end??ls.length;
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>ls.length)throw Error("Invalid source range "+id);
  parts.push({id,path,blob:f.blob,revision,start:start+1,end,text:ls.slice(start,end).join("\n")});
 }
 add("model",SOURCE.model);add("bio",SOURCE.bio,{from:"## Кратко",until:"## Расширенный рассказ"});
 const required=["model","bio"],perspectives=[];
 const warnings=["Model and author knowledge are not the character's knowledge. Later material is retrospective, not contemporaneous. A source receipt is not proof of semantic reasoning."];
 const cards=selectCards(read,request,add);
 if(request.mode==="context"&&!cards.selected.length)add("card-index",cardDir+"examples.md");
 if(request.mode==="context"){return {revision,request,cards,parts,required:[],perspectives:[],warnings};}
 if(session===15||(session===null&&/воскреш|воскрес|адель|вернут.{0,25}(друга|близкого)/iu.test(request.question))){
  add("identity",SOURCE.bio,{from:"Талис не знал двух вещей.",until:"## Разговоры Томаса и Аэлиуса"});
  add("s12",SOURCE.s12,{from:"## Рад ли будет он тебя видеть?",until:"## Сад, который осыпался"});
  add("s15",SOURCE.s15,{from:"## Адель, я здесь",until:"## То, чего они не нашли"});
  add("notes",SOURCE.notes,{from:"Но, оказывается, я уже умудрился впустить в себя надежду",through:"Я ведь действительно грёбаный лицемер"});
  add("quest",SOURCE.quest,{from:"> Хотя Лаэль сказал, что можно попробовать его воскресить",through:"> Хотя Лаэль сказал, что можно попробовать его воскресить"});
  add("review",SOURCE.review,{from:"## 5. Надежда и Адель",until:"## 6. Вии и планы"});
  add("review12",SOURCE.review12,{from:"## 2. Вещи, свидетельство и приоритет друга",until:"## 3. Ответ Фаэнону"});
  required.push("identity","s15","notes","quest");perspectives.push("author","talis","retrospective");
  warnings.push("Regression S15: Aelius is alive (author level); Talis believes him dead. Do not treat resurrection as an objectively available return of a dead person. Distinguish Aelius's wishes and Talis's later explicit refusal to rely on Vii.");
 }
 const extra=request.evidence??[];if(!Array.isArray(extra))throw Error("Evidence must be an array");
 for(const e of extra){if(!e.path.startsWith("Источники/")&&!e.path.startsWith("docs/character-context/")&&!e.path.startsWith("Кампании/Талис/"))throw Error("Evidence outside player campaign");add(e.id,e.path,e);required.push(e.id)}
 if(required.length===2)throw Error("No primary scene: request.evidence must identify a relevant source/range.");
 if(session===15&&request.broad===true){add("full-session",SOURCE.s15);required.push("full-session")}
 return {revision,request,cards,parts,required,perspectives,warnings};
}
function check(p,answer){
 const errors=[];if(answer.revision!==p.revision||JSON.stringify(answer.request)!==JSON.stringify(p.request))errors.push("Wrong revision or request");
 if(p.request.mode==="context")return [...errors,"Context mode is not analysis"];
 if(!Array.isArray(answer.claims)||!answer.claims.length)return [...errors,"No claims"];
 const seen=new Set(),perspectives=new Set();
 for(const [i,c] of answer.claims.entries()){
  if(typeof c.text!=="string"||!c.text.trim()||!["author","talis","retrospective","inference"].includes(c.perspective))errors.push("Invalid claim "+i);
  let valid=false;
  if(!Array.isArray(c.evidence)||!c.evidence.length){errors.push("No evidence for claim "+i);continue}
  for(const e of c.evidence){const s=p.parts.find(x=>x.id===e.id);if(!s||typeof e.quote!=="string"||e.quote.trim().length<20||!s.text.includes(e.quote)){errors.push("Unverified quote: "+e.id);continue}seen.add(e.id);valid=true}
  if(valid)perspectives.add(c.perspective);
 }
 for(const id of p.required)if(!seen.has(id))errors.push("Required source not used: "+id);
 for(const t of p.perspectives)if(!perspectives.has(t))errors.push("Perspective missing: "+t);
 if(typeof answer.limits!=="string"||!answer.limits.trim())errors.push("No uncertainty/temporal limits");
 return errors;
}
function tests(read,revision){
 const request={question:"Как тебе восстановленная сессия 15?",session:15,broad:true,perspective:"player"};
 const p=packet(read,revision,request);
 const cite=(id,needle)=>{const quote=p.parts.find(x=>x.id===id).text.split("\n").find(x=>x.includes(needle));if(!quote)throw Error("Fixture missing "+id);return {id,quote}};
 const good={revision,request,limits:"Later notes are retrospective; future reaction not established.",claims:[
 {perspective:"author",text:"Аэлиус жив, Талис не знает его личности.",evidence:[cite("bio","Талис не знает, что Аэлиус и Аэлитриакс"),cite("identity","сымитировал собственную гибель и исчез"),cite("model","Аэлитриакс = Аэлиус")]},
 {perspective:"talis",text:"Надежда на известное заклинание оборвалась; учитывает желание друга.",evidence:[cite("s15","Теперь эта надежда оборвалась"),cite("quest","Если Аэлиус захочет вернуться"),cite("full-session","Теперь эта надежда оборвалась")]},
 {perspective:"retrospective",text:"Отказ снова надеяться на неопределенную помощь Вии.",evidence:[cite("notes","Лаэль, конечно, предлагал мне договориться")]}
 ]};
 const bad={...good,claims:[{perspective:"inference",text:"Сохранит ли Талис рассудительность, если сможет воскресить друга?",evidence:[cite("s15","Теперь эта надежда оборвалась")]}]};
 const reject=f=>{try{f();return false}catch{return true}};
 return {tests:[
 {name:"whole model",pass:p.parts.find(x=>x.id==="model").text===read(SOURCE.model).text.replace(/\r\n/g,"\n")},
 {name:"S15 original unsupported claim rejected",pass:check(p,bad).length>=6},
 {name:"grounded fixture accepted",pass:check(p,good).length===0},
 {name:"fabricated quote rejected",pass:check(p,{...good,claims:[{...good.claims[0],evidence:[{id:"identity",quote:"Несуществующая придуманная фраза."}]},...good.claims.slice(1)]}).length>0},
 {name:"stale receipt rejected",pass:check(p,{...good,revision:"0".repeat(40)}).length>0},
 {name:"missing model fails closed",pass:reject(()=>packet(path=>path===SOURCE.model?null:read(path),revision,request))},
 {name:"unrelated analysis requires source",pass:reject(()=>packet(read,revision,{question:"Почему он сделал зелье?",perspective:"player"}))},
 {name:"no player secrets in roleplay mode",pass:reject(()=>packet(read,revision,{...request,perspective:"talis"}))},
 {name:"numbered card loads exact excerpt",pass:packet(read,revision,{...request,mode:"context",question:"№157"}).parts.some(x=>x.id==="card-157"&&x.text.includes("Обязанность командира")&&!x.text.includes("card-109"))},
 {name:"scene card by topic",pass:packet(read,revision,{...request,mode:"context",question:"Почему Норт запомнил реверанс?"}).cards.selected.includes("card-nort-curtsy")},
 {name:"unknown card rejected",pass:reject(()=>packet(read,revision,{...request,cards:["card-unknown"]}))},
 {name:"card cannot replace scene",pass:reject(()=>packet(read,revision,{question:"№157",perspective:"player",cards:["card-157"]}))},
 {name:"context phrase loads whole model",pass:packet(read,revision,{question:"Контекст персонажа",perspective:"player",mode:"context"}).parts[0].text===p.parts[0].text}
 ],badErrors:check(p,bad),sourceCount:p.parts.length};
}
const root=execFileSync("git",["-C",path.dirname(fileURLToPath(import.meta.url)),"rev-parse","--show-toplevel"],{encoding:"utf8"}).trim();
const git=(...args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",maxBuffer:64*1024*1024});
const revision=git("rev-parse","HEAD^{commit}").trim();
const read=path=>({text:git("show",revision+":"+path),blob:git("rev-parse",revision+":"+path).trim()});
const emit=x=>console.log(JSON.stringify(x,null,2));
try {
 const [cmd,...args]=process.argv.slice(2);
 if(cmd==="--verify"){const result=tests(read,revision);emit(result);if(result.tests.some(t=>!t.pass))process.exitCode=1}
 else if(cmd==="--packet"){emit(packet(read,revision,JSON.parse(fs.readFileSync(args[0],"utf8"))))}
 else if(cmd==="--check"){const answer=JSON.parse(fs.readFileSync(args[0],"utf8"));const p=packet(read,revision,answer.request);const errors=check(p,answer);emit({revision,pass:errors.length===0,errors,warning:"Evidence coverage only; verify semantic entailment separately."});if(errors.length)process.exitCode=1}
 else throw Error("Usage: --verify | --packet request.json | --check answer.json. Fetch current main before running.");
} catch(e){console.error(e.message);process.exitCode=1}
