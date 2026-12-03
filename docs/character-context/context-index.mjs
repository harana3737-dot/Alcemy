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
 for(const s of d.interviews.sources)for(const b of s.blocks.filter(x=>String(x.question).toLocaleLowerCase("ru")===n))results.push({campaign:"talis",kind:s.kind,status:s.kind==="reconstruction"?"assistant_reconstruction_not_author":s.kind==="author_review"?"separate_author_review":s.kind==="author_response"?"verbatim_author_response_or_review_note":s.kind==="author_followup"?"author_followup":s.kind==="open_register"?b.status:"reviewed_mixed_authorship",path:s.path,revision:s.revision,blob_sha:s.blob_sha,...b});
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

function runMetadataTests(d,read){
 const results=[];function test(name,fn){try{if(!fn())throw Error("assertion failed");results.push({name,pass:true})}catch(e){results.push({name,pass:false,error:e.message})}}
 test("question 364 preserves both originals",()=>questionRefs(d,364).filter(x=>x.kind==="original_interview").length===2);
 test("question 791 distinguishes old pending and later editions",()=>{const r=questionRefs(d,791);return r.some(x=>x.status==="awaiting_answer")&&r.some(x=>x.kind==="reviewed")&&r.some(x=>x.kind==="author_review")&&r.some(x=>x.status==="assistant_reconstruction_not_author")});
 test("followup 836а separate",()=>questionRefs(d,"836а").some(x=>x.kind==="author_followup"));
 test("question 820 has all three late editions",()=>new Set(questionRefs(d,820).map(x=>x.kind)).size===3);
 test("question 904 separates reconstruction, author response and comparison",()=>{const r=questionRefs(d,904);return r.length===3&&r.some(x=>x.status==="assistant_reconstruction_not_author")&&r.some(x=>x.status==="verbatim_author_response_or_review_note")&&r.some(x=>x.status==="separate_author_review")});
 test("experience route includes biography and avoids unsupported reflection inference",()=>topicRefs(d,"experience").corrections.some(x=>x.id==="i891-experience"&&x.evidence[0].revision));
 test("herbarium and competence accessible",()=>topicRefs(d,"practical").evidence.some(x=>x.id==="i911-organization")&&topicRefs(d,"alchemy").evidence.some(x=>x.id==="i981-competence"));
 test("open register exposes the author answers for 991–995",()=>[991,992,993,994,995].every(n=>{const r=questionRefs(d,n);return r.length===1&&r[0].kind==="open_register"&&r[0].status==="author_answer_with_separate_analysis"&&read(r[0]).split(/\r?\n/).slice(r[0].start_line-1,r[0].end_line).some(line=>line.startsWith("**Ответ игрока"))}));
 test("session 19 author clarifications reachable by topic",()=>[["development","i993-training"],["experience","i994-teaching"],["dragon-nature","i995-scale"]].every(([topic,id])=>{const r=topicRefs(d,topic);return r.corrections.some(x=>x.id===id)&&r.evidence.some(x=>x.id===id&&x.session===19)}));
 test("completed stress test preserves frozen source status and next free number",()=>Array.from({length:100},(_,i)=>996+i).every(n=>{const r=questionRefs(d,n);return r.length===4&&r.some(x=>x.kind==="stress_questions"&&x.status==="awaiting_author_review")&&r.some(x=>x.kind==="reconstruction"&&x.status==="assistant_reconstruction_not_author")})&&questionRefs(d,1096).length===0);
 test("reviewed stress test preserves all four editions",()=>Array.from({length:100},(_,i)=>996+i).every(n=>{const r=questionRefs(d,n);return r.length===4&&["stress_questions","reconstruction","author_response","author_review"].every(k=>r.some(x=>x.kind===k))})&&[997,1000,1002,1003,1005,1006,1011,1087,1088,1089,1093,1094,1095].every(n=>questionRefs(d,n).some(x=>x.kind==="author_review"&&x.editorial_label==="miss")));
 test("unknown question returns no candidates",()=>questionRefs(d,99999).length===0);
 test("intellect route covers early competence, qualification and compensation",()=>{
   const ids=new Set(topicRefs(d,resolveTopic("интеллект")).evidence.map(x=>x.id));
   return ["army-competence","i820-intellect","i981-competence","i1033-usefulness"].every(id=>ids.has(id));
 });
 test("dragon nickname resolves to the player-level correction",()=>{
   const route=topicRefs(d,resolveTopic("белая ящерица"));
   return route.corrections.some(x=>x.id==="dragon-nickname"&&x.evidence.some(e=>e.source==="fifth_dialogue"));
 });
 test("curiosity prioritizes correction",()=>topicRefs(d,"curiosity").corrections.some(x=>x.id==="curiosity"&&x.evidence[0].revision));
 test("pleasure retrieves stronger correction",()=>topicRefs(d,"pleasure").corrections.some(x=>x.id==="pleasure"&&x.current.includes("не предвкушает")));
 test("asymmetry includes question 9 counterexample",()=>topicRefs(d,"asymmetry").evidence.some(x=>x.id==="i9-symmetric-error"));
 test("laboratory and related routes pair earlier evidence with both author-confirmed reactions",()=>["laboratory","pleasure","alchemy"].every(topic=>{
   const result=topicRefs(d,topic);
   const ids=new Set(result.evidence.map(x=>x.id));
   return ["s18-lab","s19-lab-work","i991-lab-anticipation","i992-lab-results"].every(id=>ids.has(id))
     && historicalTopic(d,topic,18,result).evidence.every(x=>!["i991-lab-anticipation","i992-lab-results"].includes(x.id));
 }));
 test("guard and city knowledge remain unknown",()=>["guard-contact","city-attack","city-garden","city-bath"].every(id=>topicRefs(d,"party").knowledge.some(x=>x.id===id&&x.talis_status==="confirmed_unknown")));
 test("s19 route",()=>sessionRefs(d,19).some(x=>x.path.includes("Сессия 19")));
 test("fenced headings ignored and duplicate headings retained",()=>{const h=headingBlocks("# A\n## B\n```\n## fake\n```\n## B\n","analysis");return h.length===3&&h[1].end_line===5&&h[2].occurrence===2});
 test("line shift preserves heading identity",()=>{const a=headingBlocks("# A\n## B\n","analysis"),b=headingBlocks("# A\ntext\n## B\n","analysis");return a[1].heading_id===b[1].heading_id&&b[1].start_line===3});
 test("post-interview corrections reachable via thematic routes",()=>[["self-worth","post-interview-usefulness"],["curiosity","post-interview-records"],["practical","post-interview-memory"],["autonomy","post-interview-help"],["experience","post-interview-specificity"],["attachment","post-interview-family"],["identity","post-interview-owl"]].every(([topic,id])=>topicRefs(d,topic).corrections.some(x=>x.id===id&&x.evidence.length>0)));
 test("latest correction resolves old regret uncertainty",()=>topicRefs(d,"attachment").corrections.some(x=>x.id==="i891-regrets"&&x.current.toLowerCase().includes("упущенная возможность")));
 test("herbarium practical rationale preserves treasure",()=>topicRefs(d,"practical").corrections.some(x=>x.id==="i891-practical"&&x.current.includes("личное сокровище")));
 test("only Talis source registry",()=>makeRegistry(d).every(x=>x.campaign==="talis"&&x.visibility==="player_only"));
 return results;
}

function locateBlock(oldText,newText,start,end){
 const old=linesOf(oldText),next=linesOf(newText);
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>old.length)return {status:"invalid_old_range"};
 const needle=old.slice(start-1,end);if(!needle.some(x=>x.trim()))return {status:"review_blank_block"};
 const hits=[];for(let i=0;i+needle.length<=next.length;i++){if(next[i]===needle[0]&&needle.every((v,j)=>next[i+j]===v))hits.push(i+1)}
 if(hits.length!==1)return {status:hits.length?"ambiguous_exact_match":"changed_or_removed",matches:hits.length};
 return {status:"exact_unique_candidate",start_line:hits[0],end_line:hits[0]+needle.length-1};
}

function classifySource(old,target){
 if(!target)return "missing_or_unmapped";
 if(old.blob_sha===target.blob_sha)return old.path===target.path?"unchanged_blob":"relocated_identical_blob";
 return "changed_blob_review_required";
}

function affectedRecords(data,changes){
 const keys=new Set(changes.filter(x=>x.status!=="unchanged_blob").map(x=>sourceKey(x.old)));
 const result={};
 for(const group of ["corrections","dynamics","knowledge"]){const m=data[group];const records=group==="dynamics"?[...m.entries,...m.historical_context,...m.additional_interview_evidence,...m.author_constraints]:m.entries;
 function depends(x){if(!x||typeof x!=="object")return false;if(typeof x.source==="string"&&m.sources[x.source]&&keys.has(sourceKey(m.sources[x.source])))return true;return Object.values(x).some(depends)}
 result[group]=records.filter(depends).map(x=>x.id);
 }
 return result;
}

function updateTests(){
 const results=[];function test(name,fn){try{if(!fn())throw Error("assertion failed");results.push({name,pass:true})}catch(e){results.push({name,pass:false,error:e.message})}}
 test("unique exact block moves after inserted line",()=>{const r=locateBlock("# A\none\ntwo\n","# A\nnew\none\ntwo\n",2,3);return r.status==="exact_unique_candidate"&&r.start_line===3&&r.end_line===4});
 test("edited block cannot migrate automatically",()=>locateBlock("a\nb\n","a\nc\n",1,2).status==="changed_or_removed");
 test("duplicate content is ambiguous",()=>locateBlock("a\nb\n","a\nb\na\nb\n",1,2).status==="ambiguous_exact_match");
 test("missing source explicit",()=>classifySource({path:"a",blob_sha:"1"},null)==="missing_or_unmapped");
 test("rename with explicit target preserves identical blob",()=>classifySource({path:"a",blob_sha:"1"},{path:"b",blob_sha:"1"})==="relocated_identical_blob");
 test("same path changed content requires review",()=>classifySource({path:"a",blob_sha:"1"},{path:"a",blob_sha:"2"})==="changed_blob_review_required");
 test("blank block never silently migrated",()=>locateBlock("\n","\n",1,1).status==="review_blank_block");
 test("invalid range rejected",()=>locateBlock("a","a",2,3).status==="invalid_old_range");
 test("synthetic new session only extends structural index",()=>{const old="# Сессия 19\nСобытие\n",extra="# Сессия 20\nНовое событие\n",next=old+extra;const a=headingBlocks(old,"session"),b=headingBlocks(next,"session");return b.length===a.length+1&&b[0].heading_id===a[0].heading_id&&locateBlock(old,next,1,2).status==="exact_unique_candidate"});
 test("dependency routing marks only affected records",()=>{const s={revision:"r",path:"a"},t={revision:"r",path:"b"},m={sources:{a:s,b:t},entries:[{id:"a",evidence:[{source:"a"}]},{id:"b",evidence:[{source:"b"}]}]},d={corrections:m,dynamics:{...m,historical_context:[],additional_interview_evidence:[],author_constraints:[]},knowledge:m};return Object.values(affectedRecords(d,[{old:s,status:"changed_blob_review_required"}])).every(x=>x.length===1&&x[0]==="a")});
 return results;
}

function planUpdate(targetRef,kind,renameMap={}){
 if(!["campaign","analysis"].includes(kind))throw Error("Use campaign or analysis");
 const oldRev=data.baseline.source_revisions[kind],newRev=git(["rev-parse","--verify",targetRef+"^{commit}"]).trim();
 const selected=makeRegistry(data).filter(x=>x.revision===oldRev);
 const changes=selected.map(old=>{const targetPath=Object.hasOwn(renameMap,old.path)?renameMap[old.path]:old.path;let target=null;try{target={path:targetPath,revision:newRev,blob_sha:git(["rev-parse",newRev+":"+targetPath]).trim()}}catch{}return {old,target,status:classifySource(old,target)}});
 const existing=new Set(changes.map(x=>x.target?.path).filter(Boolean));
 // Git may quote non-ASCII paths; use NUL separation for actual paths.
 const additions=git(["diff","-z","--name-only","--diff-filter=A",oldRev,newRev,"--","Источники/"]).split("\0").filter(x=>x&&!existing.has(x));
 const newSessionCandidates=additions.filter(p=>/^Источники\/Сессия \d+\b/u.test(p));
 const migrations=[];
 function collect(s,b,label){const c=changes.find(x=>sourceKey(x.old)===sourceKey(s));if(!c||!c.target||c.status==="unchanged_blob")return;if(b.section){migrations.push({label,old:s.path,section:b.section,status:"named_section_review_required"});return}let result;try{result=locateBlock(read(c.old),read(c.target),b.start_line,b.end_line)}catch(e){result={status:"read_error",error:e.message}}migrations.push({label,old:s.path,new_path:c.target.path,old_start:b.start_line,old_end:b.end_line,...result})}
 for(const g of ["baseline","interviews"])for(const s of data[g].sources)for(const b of s.blocks)collect(s,b,g);
 for(const g of ["corrections","dynamics","knowledge"]){const m=data[g];function walk(x,label){if(!x||typeof x!=="object")return;if(x.id)label=g+":"+x.id;if(typeof x.source==="string"&&m.sources[x.source])collect(m.sources[x.source],x,label);for(const v of Object.values(x))walk(v,label)}walk(m,g)}
 return {kind,old_revision:oldRev,target_revision:newRev,changes,affected:affectedRecords(data,changes),migration_candidates:migrations,new_session_candidates:newSessionCandidates,other_added_paths:additions.filter(x=>!newSessionCandidates.includes(x)),state_review_required:newRev!==oldRev,warning:"Read-only plan. Exact text matches are candidates, not approved new evidence. New session files require campaign verification and explicit inclusion; no automatic canon or state updates."};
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
function freshness(){const out={};let current=null;try{current=git(["rev-parse","HEAD"]).trim()}catch{}for(const name of ["campaign","analysis"]){const pinned=data.baseline.source_revisions[name];out[name]={pinned,current,status:!current?"unknown_fetch_required":current===pinned?"matches_local_ref":"stale_review_required"}}return out}
const analysisDir="Кампании/Талис/Талис — анализ персонажа/02 — Хронология сессий";
const reasoningRanges=[[1,50],[51,100],[101,150],[151,200],[201,250],[251,300],[301,348],[349,398],[399,448],[449,498],[499,548],[549,598],[599,648],[650,699],[700,749],[750,790],[791,840],[841,890],[891,940],[941,990],[991,995],[996,1045],[1046,1095]];
const sessionRanges=[[1,6],[7,12],[13,18]];

function workingRange(args,ranges,width,kind){
 const count=kind==="session"?2:1;
 if(args.length<1||args.length>count||!/^\d+$/.test(args[0]))throw Error("Expected a numbered section");
 const number=Number(args[0]),range=ranges.find(([start,end])=>number>=start&&number<=end);
 if(!range)throw Error("No working section for "+number+". See docs/character-context/README.md.");
 const [start,end]=range.map(n=>String(n).padStart(width,"0"));
 const prefix=kind==="session"?"session":"reasoning";
 const base=prefix+"-"+String(number).padStart(width,"0");
 const file=kind==="session"?analysisDir+"/Сессии "+start+"–"+end+".md":
  "docs/character-context/reasoning-review-"+start+"-"+end+".md";
 const fragment=args[1]??base;
 if(fragment!==base&&!fragment.startsWith(base+"-"))throw Error("Section does not belong to "+base);
 const lines=linesOf(fs.readFileSync(path.join(root,file),"utf8"));
 const anchor='<a id="'+fragment+'"></a>';
 const first=lines.indexOf(anchor);
 if(first<0)throw Error("Unknown section "+fragment);
 const headingLine=lines.findIndex((line,i)=>i>first&&/^#{2,5} /.test(line));
 const level=lines[headingLine].match(/^#+/)[0].length;
 let last=lines.findIndex((line,i)=>i>headingLine&&/^#{1,5} /.test(line)&&line.match(/^#+/)[0].length<=level);
 if(last<0)last=lines.length;
 while(last>headingLine+1&&(!lines[last-1].trim()||lines[last-1].startsWith("<a id=")))last--;
 const section=lines.slice(first,last).join("\n");
 const sections=kind==="session"&&fragment===base?lines.slice(first+1,last).flatMap((line,i,slice)=>{
  const match=line.match(/^<a id="([^"]+)"><\/a>$/);
  if(!match)return [];
  return [{fragment:match[1],heading:slice[i+2]?.replace(/^#+ /,"")}];
 }):undefined;
 return {path:file,fragment,start_line:first+1,end_line:last,text_bytes:Buffer.byteLength(section),sections};
}

function workingRangeTests(){
 const results=[];
 for(const [kind,ranges,width,prefix] of [["reasoning",reasoningRanges,3,"reasoning"],["session",sessionRanges,2,"session"]]){
  try{
   for(const [first,last] of ranges)for(let n=first;n<=last;n++){
    const item=workingRange([String(n)],ranges,width,kind);
    if(item.fragment!==prefix+"-"+String(n).padStart(width,"0")||item.end_line<=item.start_line)throw Error("Missing range "+n);
    for(const child of item.sections??[]){
     const sub=workingRange([String(n),child.fragment],ranges,width,kind);
     if(!child.heading||sub.start_line<=item.start_line||sub.end_line>item.end_line)throw Error("Invalid scene range "+child.fragment);
    }
   }
   results.push({name:"Working "+kind+" sections have bounded addresses",pass:true});
  }catch(e){results.push({name:"Working "+kind+" sections have bounded addresses",pass:false,error:e.message})}
 }
 return results;
}
const [cmd,...rawArgs]=process.argv.slice(2);
const emit=(value)=>console.log(JSON.stringify({campaign:"talis",visibility:"player_only",coverage:"partial_selected_corpus",freshness:freshness(),...value},null,2));
try{
 const {args,asOf,perspective}=parseOptions(rawArgs);enforceMode(cmd,asOf,perspective);
 if(cmd==="--question"){const results=questionRefs(data,args[0]);emit({results,warning:results.length?null:"No indexed candidate; not proof of absence."})}
 else if(cmd==="--reasoning"||cmd==="--analysis-session"){const session=cmd==="--analysis-session";emit(workingRange(args,session?sessionRanges:reasoningRanges,session?2:3,session?"session":"reasoning"))}
 else if(cmd==="--topic"){const topic=resolveTopic(args.join(" "));let result=topicRefs(data,topic);if(asOf!==null)result=historicalTopic(data,topic,asOf,result);emit({...result,warning:"Player-only candidate routes; author corrections are retrospective. Check historical as_of and primary evidence before roleplay."})}
 else if(cmd==="--knowledge"){if(perspective==="talis"){console.log(JSON.stringify(characterKnowledge(data,args.join(" "),asOf),null,2))}else{const results=knowledgeCandidates(data,args.join(" "),asOf).map(x=>recordRefs(data.knowledge,x));emit({session:asOf,results,warning:"Historical snapshots, not proof of persistence; includes player-only details."})}}
 else if(cmd==="--session"){const results=sessionRefs(data,args[0]);emit({results,warning:results.length?null:"No indexed candidate; not proof of absence."})}
 else if(cmd==="--verify"){const audit=validateData(data,read);const tests=[...runMetadataTests(data,read),...temporalTests(data),...updateTests(),...workingRangeTests()];emit({audit,tests});if(audit.problems.length||tests.some(t=>!t.pass))process.exitCode=1}
 else if(cmd==="--plan-update"){if(args.length<2||args.length>3)throw Error("Usage: --plan-update campaign|analysis TARGET_REF [rename-map.json]");const renames=args[2]?JSON.parse(fs.readFileSync(args[2],"utf8")):{};emit(planUpdate(args[1],args[0],renames))}
 else if(cmd==="--build"){const sources=makeRegistry(data).map(s=>({...s,blocks:headingBlocks(read(s),s.roles.includes("interview")?"interview":"other")}));emit({sources,note:"Generated structural headings only; annotated interview addresses and thematic maps remain separate."})}
 else if(cmd==="--find"||cmd==="--entity"){const query=normalize(args.join(" ").trim());if(!query)throw Error("Query required");const results=[];let total=0;for(const s of makeRegistry(data)){const ls=linesOf(read(s));for(let i=0;i<ls.length;i++)if(cmd==="--entity"?matchesEntity(ls[i],entityVariants(query)):normalize(ls[i]).includes(query)){total++;if(results.length<40)results.push({path:s.path,revision:s.revision,blob_sha:s.blob_sha,start_line:i+1,end_line:i+1})}}emit({results,total,truncated:total>40,warning:"Literal search or curated entity inflections (ё/е normalized); no automatic identity merging or general stemming; no result is not proof of absence."})}
 else {console.error("Usage: node context-index.mjs --question N | --reasoning N | --analysis-session N [ANCHOR] | --topic ID | --session N | --find TEXT | --entity TEXT | --knowledge TOPIC --as-of N [--perspective talis] | --plan-update campaign|analysis REF [rename-map.json] | --verify | --build");process.exitCode=2}
}catch(e){console.error(e.message);process.exitCode=1}
