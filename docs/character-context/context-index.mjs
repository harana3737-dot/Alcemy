function linesOf(s){const a=s.replace(/\r\n/g,"\n").split("\n");if(a.at(-1)==="")a.pop();return a}

function normalize(s){return String(s??"").normalize("NFC").toLocaleLowerCase("ru").replace(/ё/g,"е")}

function sourceKey(s){return JSON.stringify([s.revision,s.path])}

function headingBlocks(text,kind){
 const lines=linesOf(text), out=[], stack=[], occurrences=new Map();let fence=null;
 for(let i=0;i<lines.length;i++){
  const line=lines[i], mark=line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if(fence){if(mark&&mark[1][0]===fence[0]&&mark[1].length>=fence.length&&!mark[2].trim())fence=null;continue}
  if(mark){fence=mark[1];continue}
  const m=line.match(/^ {0,3}(#{1,6})[ \t]+(.+?)\s*$/);if(!m)continue;
  const level=m[1].length,title=m[2].replace(/[ \t]+#+[ \t]*$/,"").trim();
  while(stack.length&&stack.at(-1).level>=level)stack.pop().end_line=i;
  const ancestry=stack.map(x=>x.title);const key=JSON.stringify([...ancestry,title]);const occurrence=(occurrences.get(key)||0)+1;occurrences.set(key,occurrence);
  const block={heading:title,level,ancestry,occurrence,start_line:i+1,end_line:lines.length,heading_id:JSON.stringify([...ancestry,title,occurrence])};
  const q=kind==="interview"?title.match(/^(?:Вопрос\s*(?:№\s*)?|№\s*)(\d+)(?!\d)/iu):null;if(q)block.question=q[1];
  out.push(block);stack.push(block);
 }
 return out;
}

function makeRegistry(d){
 const sources=new Map();
 function add(s,role){if(!s?.revision||!s.path||!s.blob_sha)throw Error("Incomplete source "+JSON.stringify(s));const key=sourceKey(s),old=sources.get(key);if(old&&old.blob_sha!==s.blob_sha)throw Error("Conflicting blob "+s.path);if(!old)sources.set(key,{campaign:"talis",visibility:"player_only",source_id:key,path:s.path,revision:s.revision,blob_sha:s.blob_sha,roles:[role]});else if(!old.roles.includes(role))old.roles.push(role)}
 for(const s of d.baseline.sources)add(s,s.kind);
 for(const s of d.interviews.sources)add(s,s.kind);
 for(const group of ["corrections","dynamics","knowledge"])for(const s of Object.values(d[group].sources))add(s,s.kind||group);
 return [...sources.values()].sort((a,b)=>a.path.localeCompare(b.path,"ru")||a.revision.localeCompare(b.revision));
}

function questionRefs(d,number){
 const n=String(number).replace(/^№\s*/,"").trim().toLocaleLowerCase("ru");const results=[];
 for(const s of d.baseline.sources.filter(x=>x.kind==="interview"))for(const b of s.blocks.filter(x=>String(x.question_number)===n))results.push({campaign:"talis",kind:"original_interview",status:/ожидает ответа/i.test(b.title)?"awaiting_answer":"inspect_original",path:s.path,revision:s.revision,blob_sha:s.blob_sha,question:n,heading:b.title,start_line:b.start_line,end_line:b.end_line});
 for(const s of d.interviews.sources)for(const b of s.blocks.filter(x=>String(x.question).toLocaleLowerCase("ru")===n))results.push({campaign:"talis",kind:s.kind,status:s.kind==="reconstruction"?"assistant_reconstruction_not_author":s.kind==="author_review"?"separate_author_review":s.kind==="author_followup"?"author_followup":"reviewed_mixed_authorship",path:s.path,revision:s.revision,blob_sha:s.blob_sha,...b});
 return results;
}

function recordRefs(map,record){
 function walk(x){if(!x||typeof x!=="object")return x;if(Array.isArray(x))return x.map(walk);const out={};for(const [k,v] of Object.entries(x))out[k]=walk(v);if(typeof x.source==="string"){const s=map.sources[x.source];if(!s)throw Error("Unknown source "+x.source);Object.assign(out,{path:s.path,revision:s.revision,blob_sha:s.blob_sha})}return out}
 return walk(record)
}

function topicRefs(d,topic){
 const t=normalize(topic),route=d.dynamics.topic_routes.find(x=>normalize(x.topic)===t),knowledgeKey=Object.keys(d.knowledge.topic_routes).find(k=>normalize(k)===t),correctionIds=new Set(route?.correction_ids||[]);
 for(const x of d.corrections.entries)if(normalize(x.id)===t||normalize(x.topic)===t)correctionIds.add(x.id);
 const dyn=[...d.dynamics.entries,...d.dynamics.historical_context,...d.dynamics.additional_interview_evidence];
 const related=route?.records||dyn.filter(x=>x.axes?.some(a=>normalize(a)===t)).map(x=>x.id);
 const kr=knowledgeKey?d.knowledge.topic_routes[knowledgeKey]:[];
 const corrections=d.corrections.entries.filter(x=>correctionIds.has(x.id)).map(x=>recordRefs(d.corrections,x));
 const constraints=d.dynamics.author_constraints.filter(x=>x.correction_ids?.some(id=>correctionIds.has(id))).map(x=>recordRefs(d.dynamics,x));
 const evidence=related.map(id=>{const x=dyn.find(x=>x.id===id);if(!x)throw Error("Unknown dynamic record "+id);return recordRefs(d.dynamics,x)});
 const knowledge=kr.map(id=>{const x=d.knowledge.entries.find(x=>x.id===id);if(!x)throw Error("Unknown knowledge record "+id);return recordRefs(d.knowledge,x)});
 return {corrections,constraints,evidence,knowledge,boundary:route?.boundary??null};
}

function sessionRefs(d,n){
 const out=[];for(const s of d.baseline.sources){if(s.kind==="session_mixed"){const m=s.blocks.find(b=>normalize(b.title)===`сессия ${n}`);if(m)out.push({path:s.path,revision:s.revision,blob_sha:s.blob_sha,heading:m.title,start_line:m.start_line,end_line:m.end_line})}else if(s.kind==="session"&&new RegExp(`Сессия ${n}(?!\\d)`).test(s.path)){out.push({path:s.path,revision:s.revision,blob_sha:s.blob_sha,heading:s.blocks[0]?.title,start_line:1,end_line:s.lines})}}return out;
}

function validateData(d,read){
 const problems=[],registry=makeRegistry(d),cache=new Map();
 function get(s){const key=sourceKey(s);if(!cache.has(key)){try{cache.set(key,read(s))}catch(e){problems.push(s.path+": "+e.message);cache.set(key,null)}}return cache.get(key)}
 function address(s,b,label){const raw=get(s);if(raw===null)return;const ls=linesOf(raw);if(b.section){if(!ls.some(l=>l.trim().replace(/^#{1,6}\s+/,"")===b.section))problems.push(label+": missing section "+b.section)}else if(!Number.isInteger(b.start_line)||!Number.isInteger(b.end_line)||b.start_line<1||b.end_line<b.start_line||b.end_line>ls.length)problems.push(label+": bad range")}
 for(const s of registry)get(s);
 for(const group of ["baseline","interviews"])for(const s of d[group].sources)for(const b of s.blocks)address(s,b,s.path);
 for(const group of ["corrections","dynamics","knowledge"]){const m=d[group];const seen=new Set();const records=group==="dynamics"?[...m.entries,...m.historical_context,...m.additional_interview_evidence,...m.author_constraints]:m.entries;for(const x of records){if(!x.id||seen.has(x.id))problems.push(group+": duplicate/missing ID "+x.id);seen.add(x.id);if(group==="knowledge"&&!m.statuses[x.talis_status])problems.push("Unknown knowledge status "+x.id)}
 function walk(x,label){if(!x||typeof x!=="object")return;if(typeof x.source==="string"){const s=m.sources[x.source];if(!s)problems.push(label+": missing source "+x.source);else address(s,x,label)}for(const v of Object.values(x))walk(v,label)}walk(m,group)}
 for(const t of d.dynamics.topic_routes){try{const p=topicRefs(d,t.topic);if(p.corrections.length!==new Set(t.correction_ids).size&& !p.corrections.some(x=>x.id===t.topic))problems.push("Unknown correction in route "+t.topic)}catch(e){problems.push(e.message)}}
 for(const t of Object.keys(d.knowledge.topic_routes))try{topicRefs(d,t)}catch(e){problems.push(e.message)}
 return {sources:registry.length,problems};
}

function runMetadataTests(d){
 const results=[];function test(name,fn){try{if(!fn())throw Error("assertion failed");results.push({name,pass:true})}catch(e){results.push({name,pass:false,error:e.message})}}
 test("question 364 preserves both originals",()=>questionRefs(d,364).filter(x=>x.kind==="original_interview").length===2);
 test("question 791 distinguishes old pending and later editions",()=>{const r=questionRefs(d,791);return r.some(x=>x.status==="awaiting_answer")&&r.some(x=>x.kind==="reviewed")&&r.some(x=>x.kind==="author_review")&&r.some(x=>x.status==="assistant_reconstruction_not_author")});
 test("followup 836а separate",()=>questionRefs(d,"836а").some(x=>x.kind==="author_followup"));
 test("question 820 has all three late editions",()=>new Set(questionRefs(d,820).map(x=>x.kind)).size===3);
 test("unknown question returns no candidates",()=>questionRefs(d,99999).length===0);
 test("curiosity prioritizes correction",()=>topicRefs(d,"curiosity").corrections.some(x=>x.id==="curiosity"&&x.evidence[0].revision));
 test("pleasure retrieves stronger correction",()=>topicRefs(d,"pleasure").corrections.some(x=>x.id==="pleasure"&&x.current.includes("не предвкушает")));
 test("asymmetry includes question 9 counterexample",()=>topicRefs(d,"asymmetry").evidence.some(x=>x.id==="i9-symmetric-error"));
 test("laboratory links historical and current state",()=>topicRefs(d,"pleasure").evidence.some(x=>x.id==="s18-lab")&&topicRefs(d,"pleasure").evidence.some(x=>x.id==="s19-lab-work"));
 test("guard and city knowledge remain unknown",()=>["guard-contact","city-attack","city-garden","city-bath"].every(id=>topicRefs(d,"party").knowledge.some(x=>x.id===id&&x.talis_status==="confirmed_unknown")));
 test("s19 route",()=>sessionRefs(d,19).some(x=>x.path.includes("Сессия 19")));
 test("fenced headings ignored and duplicate headings retained",()=>{const h=headingBlocks("# A\n## B\n```\n## fake\n```\n## B\n","analysis");return h.length===3&&h[1].end_line===5&&h[2].occurrence===2});
 test("line shift preserves heading identity",()=>{const a=headingBlocks("# A\n## B\n","analysis"),b=headingBlocks("# A\ntext\n## B\n","analysis");return a[1].heading_id===b[1].heading_id&&b[1].start_line===3});
 test("only Talis source registry",()=>makeRegistry(d).every(x=>x.campaign==="talis"&&x.visibility==="player_only"));
 return results;
}

import {resolveTopic,entityVariants,matchesEntity,knowledgeCandidates,historicalTopic,characterKnowledge,parseOptions,enforceMode,temporalTests} from "./context-views.mjs";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
const here=path.dirname(fileURLToPath(import.meta.url));
const root=execFileSync("git",["-C",here,"rev-parse","--show-toplevel"],{encoding:"utf8"}).trim();
const names={"baseline":"source-heading-baseline.json","interviews":"interview-review-addresses.json","corrections":"author-correction-map.json","dynamics":"psychological-dynamics-map.json","knowledge":"knowledge-map.json"};
const data=Object.fromEntries(Object.entries(names).map(([k,p])=>[k,JSON.parse(fs.readFileSync(path.join(here,p),"utf8"))]));
const git=(args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",maxBuffer:64*1024*1024,stdio:["ignore","pipe","pipe"]});
const cache=new Map();
function read(s){const key=sourceKey(s);if(cache.has(key))return cache.get(key);const object=s.revision+":"+s.path;const sha=git(["rev-parse",object]).trim();if(sha!==s.blob_sha)throw Error("Blob mismatch: "+s.path);const content=git(["show",object]);cache.set(key,content);return content}
function freshness(){const out={};for(const [name,branch] of Object.entries({campaign:"claude/alchemy-talis-crash-test-6g8sk7",analysis:"talis-character-analysis"})){const pinned=data.baseline.source_revisions[name];let current=null;for(const ref of ["refs/remotes/origin/"+branch,"refs/heads/"+branch]){try{current=git(["rev-parse","--verify",ref]).trim();break}catch{}}out[name]={pinned,current,status:!current?"unknown_fetch_required":current===pinned?"matches_local_ref":"stale_review_required"}}return out}
const [cmd,...rawArgs]=process.argv.slice(2);
const emit=(value)=>console.log(JSON.stringify({campaign:"talis",visibility:"player_only",coverage:"partial_selected_corpus",freshness:freshness(),...value},null,2));
try{
 const {args,asOf,perspective}=parseOptions(rawArgs);enforceMode(cmd,asOf,perspective);
 if(cmd==="--question"){const results=questionRefs(data,args[0]);emit({results,warning:results.length?null:"No indexed candidate; not proof of absence."})}
 else if(cmd==="--topic"){const topic=resolveTopic(args.join(" "));let result=topicRefs(data,topic);if(asOf!==null)result=historicalTopic(data,topic,asOf,result);emit({...result,warning:"Player-only candidate routes; author corrections are retrospective. Check historical as_of and primary evidence before roleplay."})}
 else if(cmd==="--knowledge"){if(perspective==="talis"){console.log(JSON.stringify(characterKnowledge(data,args.join(" "),asOf),null,2))}else{const results=knowledgeCandidates(data,args.join(" "),asOf).map(x=>recordRefs(data.knowledge,x));emit({session:asOf,results,warning:"Historical snapshots, not proof of persistence; includes player-only details."})}}
 else if(cmd==="--session"){const results=sessionRefs(data,args[0]);emit({results,warning:results.length?null:"No indexed candidate; not proof of absence."})}
 else if(cmd==="--verify"){const audit=validateData(data,read);const tests=[...runMetadataTests(data),...temporalTests(data)];emit({audit,tests});if(audit.problems.length||tests.some(t=>!t.pass))process.exitCode=1}
 else if(cmd==="--build"){const sources=makeRegistry(data).map(s=>({...s,blocks:headingBlocks(read(s),s.roles.includes("interview")?"interview":"other")}));emit({sources,note:"Generated structural headings only; annotated interview addresses and thematic maps remain separate."})}
 else if(cmd==="--find"||cmd==="--entity"){const query=normalize(args.join(" ").trim());if(!query)throw Error("Query required");const results=[];let total=0;for(const s of makeRegistry(data)){const ls=linesOf(read(s));for(let i=0;i<ls.length;i++)if(cmd==="--entity"?matchesEntity(ls[i],entityVariants(query)):normalize(ls[i]).includes(query)){total++;if(results.length<40)results.push({path:s.path,revision:s.revision,blob_sha:s.blob_sha,start_line:i+1,end_line:i+1})}}emit({results,total,truncated:total>40,warning:"Literal search or curated entity inflections (ё/е normalized); no automatic identity merging or general stemming; no result is not proof of absence."})}
 else {console.error("Usage: node context-index.mjs --question N | --topic ID | --session N | --find TEXT | --entity TEXT | --knowledge TOPIC --as-of N [--perspective talis] | --verify | --build");process.exitCode=2}
}catch(e){console.error(e.message);process.exitCode=1}
