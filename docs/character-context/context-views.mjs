const aliases={
  "самооценка": "self-worth",
  "интеллект": "intellect",
  "эстетика": "aesthetics",
  "эстетическое восприятие": "aesthetics",
  "опыт": "experience",
  "биографический опыт": "experience",
  "мораль": "morality",
  "справедливость": "morality",
  "быт": "practical",
  "развитие характера": "development",
  "любопытство": "curiosity",
  "удовольствие": "pleasure",
  "ангедония": "pleasure",
  "привязанности": "attachment",
  "отношения": "attachment",
  "автономия": "autonomy",
  "эмоции": "emotion",
  "вспыльчивость": "temperament",
  "темперамент": "temperament",
  "асимметрия": "asymmetry",
  "драконья природа": "dragon-nature",
  "собор": "cathedral",
  "вии джас": "vii",
  "вии": "vii",
  "гильдия": "guild",
  "пакт": "guild",
  "магия": "magic",
  "алхимия": "alchemy",
  "товарищи": "party",
  "знания товарищей": "party",
  "аэлиус": "identity",
  "аэлитриакс": "identity",
  "белая ящерица": "identity",
  "паразит": "identity",
  "сова": "identity",
  "личность": "identity",
  "лаборатория": "laboratory",
  "прощение": "forgiveness",
  "опоры": "support"
};
const entityForms=[
  [
    "Аэлиус",
    "Аэлиуса",
    "Аэлиусу",
    "Аэлиусом",
    "Аэлиусе"
  ],
  [
    "Аэлитриакс",
    "Аэлитриакса",
    "Аэлитриаксу",
    "Аэлитриаксом",
    "Аэлитриаксе"
  ],
  [
    "Паразит",
    "Паразита",
    "Паразиту",
    "Паразитом",
    "Паразите"
  ],
  [
    "Талис",
    "Талиса",
    "Талису",
    "Талисом",
    "Талисе"
  ],
  [
    "Томас",
    "Томаса",
    "Томасу",
    "Томасом",
    "Томасе"
  ],
  [
    "Лаэль",
    "Лаэля",
    "Лаэлю",
    "Лаэлем",
    "Лаэле"
  ],
  [
    "Фаэнон",
    "Фаэнона",
    "Фаэнону",
    "Фаэноном",
    "Фаэноне"
  ],
  [
    "Анариэль"
  ],
  [
    "Вии Джас",
    "Вии"
  ],
  [
    "Сыч",
    "Сыча",
    "Сычу",
    "Сычом",
    "Сыче"
  ]
];
const charEntities={
  "Аэлиус": [
    "aelius-belief-early",
    "aelius-identity"
  ],
  "Аэлитриакс": [
    "scale-control-early",
    "magic-direction-choice",
    "scale-control",
    "scale-growth-belief-s19"
  ],
  "Паразит": [],
  "сова": []
};
const safeViews={
  "scale-growth-belief-s19": {
    "as_of": "конец с19",
    "statement": "После обнаружения дальнейшего распространения чешуи в с19 считает, что его опыты с корнем дополнительно стимулируют изменение, начатое драконом, которого он называет «белой ящерицей». Это его вывод, а не установленный механизм."
  },
  "herbarium-use-s19": {
    "as_of": "конец с19",
    "statement": "Берёт гербарий Сарры на сверку растений; в нём есть рисунки и текстовые варианты. Хочет сохранить свидетельство пережитой истории."
  },
  "memory-after-transformation": {
    "as_of": "конец с19",
    "statement": "Если книгу нельзя копировать, рассчитывает записать прочитанное по памяти; старается запоминать как можно больше."
  },
  "aelius-belief-early": {
    "as_of": "до с1",
    "statement": "Считает Аэлиуса погибшим; помнит его как полевого лекаря, сильного мага и близкого друга."
  },
  "aelius-identity": {
    "as_of": "конец с19",
    "statement": "Считает Аэлиуса погибшим; помнит его как полевого лекаря, сильного мага и близкого друга."
  },
  "dragon-transformation": {
    "as_of": "конец с19",
    "statement": "Знает отдельные изменения тела и проявления своей магии."
  },
  "body-design": {
    "as_of": "конец с19",
    "statement": "Знает физические ограничения тела по собственному опыту."
  },
  "scale-control-early": {
    "as_of": "с5",
    "statement": "Воспринял спасение как вмешательство дракона."
  },
  "scale-control": {
    "as_of": "с5 и с19",
    "statement": "В с5 воспринял спасение как вмешательство дракона; к концу с19 вновь наблюдал срабатывание чешуйки, его новая реакция не установлена."
  },
  "hoard": {
    "as_of": "с12",
    "statement": "Хочет сохранить гербарий Сарры как свидетельство пережитой истории."
  },
  "guild-attack-link": {
    "as_of": "интервью после с18",
    "statement": "Предполагает связь нападавших с Сычом, хочет предотвратить утечку сведений."
  },
  "pact-ink": {
    "as_of": "интервью после с18",
    "statement": "Предполагает, что найденные чернила предназначены для Пактов."
  },
  "eilin": {
    "as_of": "с18",
    "statement": "Слышал рассказ Эйлин о видениях и Госпоже; группа предположила, что уже видела Вии в её теле."
  },
  "vii-imprisonment": {
    "as_of": "после с18",
    "statement": "Считает заточение Вии наиболее подтверждённым; причины заточения и последствия освобождения неясны."
  },
  "vii-protection": {
    "as_of": "после с18",
    "statement": "Не считает утверждение Вии о защите людей подтверждённым."
  },
  "memories": {
    "as_of": "с18 после рассказа",
    "statement": "Лаэль рассказал ему о воспоминаниях родителей. Точный объём пересказа не установлен."
  },
  "pact-tracking": {
    "as_of": "после с18",
    "statement": "Знает о возможности отслеживания через Пакт, но не понимает намерений Гильдии."
  },
  "resurrection-limit": {
    "as_of": "после с18",
    "statement": "Хочет выяснить, можно ли обойти десятидневное ограничение воскрешения."
  },
  "lab-access-s18": {
    "as_of": "с18",
    "statement": "Договорился об использовании лаборатории и размещении последователей Вии; передал ключи стражнику."
  },
  "lab-ownership": {
    "as_of": "с18–19",
    "statement": "Договорился об использовании лаборатории и совместном размещении последователей Вии; восстановил лабораторию и работал в ней."
  },
  "anariel-results": {
    "as_of": "конец с19",
    "statement": "Анариэль обещала сюрприз после завершения проекта; результаты исследования крови и руды не сообщила."
  },
  "cathedral-exit": {
    "as_of": "с2",
    "statement": "Обратный проход не пустил группу. Предположил необходимость выполнить условие этажа; свиток перенёс в зал порталов."
  },
  "diary-creatures": {
    "as_of": "с5",
    "statement": "Из дневника заключает, что не все существа враждебны; знает о невидимых тварях, предполагает невидимые предметы."
  },
  "diary-path": {
    "as_of": "с5",
    "statement": "Не понимает механизм изменчивости пространства; допускает иллюзии или произвольное изменение."
  },
  "diary-environment": {
    "as_of": "с7",
    "statement": "Прочитал об опасном воздухе и зельях адаптации; Лаэль рассказал о склянке для дыхания под водой."
  },
  "diary-depth": {
    "as_of": "с7",
    "statement": "Прочитал об отличии каждого пятого этажа и встрече родителей Лаэля с Пожирателем; допускает, что они дошли до десятого."
  },
  "waves-early": {
    "as_of": "с7",
    "statement": "На момент записей с7 ещё не видел Волн; подозревал связь с набором исследователей и Пактом."
  },
  "waves-report-s8": {
    "as_of": "с8",
    "statement": "Лаэль рассказал о больших и малых Волнах и песочных часах Гильдии; точность сроков вызывает подозрение."
  },
  "magic-perception-s5": {
    "as_of": "с5",
    "statement": "Хорошо видит свою магию, чужую почти нет; пытается понять видимые клубки."
  },
  "magic-perception-early": {
    "as_of": "с5–7",
    "statement": "Видит собственную магию лучше чужой; пытается судить о ней по нитям и косвенным признакам."
  },
  "vii-gift-patterns": {
    "as_of": "с7",
    "statement": "Исследует обрывки структур дара Вии, закрепил два узора, замечает ограничения удержания сходных силовых узлов."
  },
  "vii-early-claims": {
    "as_of": "с7",
    "statement": "Слышал заявления Вии о душах, принадлежности и чужой крови; не понимает цену дара и мотивы."
  },
  "guild-fog": {
    "as_of": "с15",
    "statement": "Лаэль определил магию призыва и иллюзии; Фалко сообщил, что туман удивил нападавших. Группа предположила связь с ритуалом."
  },
  "goddess-statue-s15": {
    "as_of": "с15",
    "statement": "Вместе с Фаэноном узнал черты девочки из Собора в восстановленном лице статуи."
  },
  "goddess-statue": {
    "as_of": "с15–16",
    "statement": "Узнал черты девочки из Собора в статуе богини смерти; предполагает, но не знает, та ли статуя у таверны."
  },
  "guild-illegal-entry": {
    "as_of": "с16",
    "statement": "Фалко рассказал о нелегальном входе и единственном вернувшемся, о случайном и опасном входе до Пакта."
  },
  "guild-sych-goal": {
    "as_of": "с16",
    "statement": "Слышал предположения о попытке Сыча обойти Гильдию и обязательства Пакта; причина не установлена."
  },
  "cathedral-past-theory": {
    "as_of": "с16",
    "statement": "Считает гипотезу Лаэля об иллюзии прошлого интересной, но не обязательно верной."
  },
  "alchemy-memory": {
    "as_of": "с3",
    "statement": "Узнал саникулу по готовому зелью, вспомнив лекарственные знания Аэлиуса; считает, что восстановил рецепт."
  },
  "alchemy-purity": {
    "as_of": "с6",
    "statement": "Проверял чистоту воды и сока, пропорции и время; предполагает влияние качества трав."
  },
  "alchemy-method-limits": {
    "as_of": "с7",
    "statement": "Столкнулся с увяданием сырья и неприменимостью метода саникулы к водорослям; ищет иные способы обработки."
  },
  "alchemy-substitution": {
    "as_of": "с12",
    "statement": "Получил зелье лечения из мха, изменив способ обработки."
  },
  "ink-components": {
    "as_of": "с12",
    "statement": "Различил растительную основу чернил и некротический след; предположил роль животного компонента и замену костяной пылью."
  },
  "root-first-stage": {
    "as_of": "с12",
    "statement": "Следовал рецепту Анариэль, наблюдал ожидаемое изменение цвета матрицы."
  },
  "ink-binder": {
    "as_of": "с18",
    "statement": "Сравнил способы введения костяной пыли и получил рабочий состав."
  },
  "ink-magic-variation": {
    "as_of": "с18",
    "statement": "Обнаружил, что некротическая составляющая чернил необязательна; предполагает подбор магической основы под свойства."
  },
  "alchemy-magic-hypothesis": {
    "as_of": "с18",
    "statement": "Предполагает воспроизведение отдельных свойств магии через эликсиры, не заклинаний целиком."
  },
  "alchemy-formulas19": {
    "as_of": "конец с19",
    "statement": "Получил Бдительный отдых, Кинетический рывок и Паук, но не искомую Левитацию; проанализировал работу."
  },
  "magic-tactical-reserve": {
    "as_of": "с5",
    "statement": "Замечает тактическую пользу паутины, ограничения резерва и необходимость избегать поражения своих."
  },
  "magic-psychic-pattern": {
    "as_of": "с7",
    "statement": "Ощущает крючки магии, цепляющиеся за разум, замечает замедление поражённого скелета и трудность раздвоения плети."
  },
  "root-affinity": {
    "as_of": "с8",
    "statement": "Чувствует сродство корня со своей магией; наблюдал холодное дыхание и изменение чувствительности к холоду; отложил опыты до безопасного способа."
  },
  "blood-fractions": {
    "as_of": "с10",
    "statement": "Видел разделение крови на две фракции; Анариэль распознала драконью магию, вторую не определила."
  },
  "magic-direction-choice": {
    "as_of": "с10",
    "statement": "Выбрал знакомую драконью магию, несмотря на ненависть к давшему её дракону."
  },
  "anariel-blood": {
    "as_of": "с10",
    "statement": "Знает, что присутствие Анариэль сбивает перестройку корня; причина реакции её крови не раскрыта."
  },
  "root-protocol": {
    "as_of": "с10",
    "statement": "Получил инструкции Анариэль для трёх этапов работы с корнем; предупреждён о риске использования дыхания."
  },
  "root-magic-separation": {
    "as_of": "с18",
    "statement": "При работе с корнем ощущает драконью магию естественным продолжением себя, различает нити и магические составляющие; опыт не завершён."
  }
};
function normalize(s){return String(s??"").normalize("NFC").toLocaleLowerCase("ru").replace(/ё/g,"е")}

function resolveTopic(s){const t=normalize(s).trim();return aliases[t]||t}

function snapshot(s){if(s==="до с1")return 0;const m=String(s??"").match(/^(?:конец |после |интервью после )?с(\d+)(?:[–-](\d+)| и с(\d+))?(?: в момент атаки| после рассказа)?$/u);return m?Math.max(Number(m[1]),Number(m[2]||m[3]||0)):null}

function validSession(n){if(!/^\d+$/.test(String(n))||Number(n)<1||Number(n)>19)throw Error("Use a session number 1–19; later sessions are not indexed.");return Number(n)}

function entityVariants(q){const t=normalize(q).trim();return (entityForms.find(a=>a.some(f=>normalize(f)===t))||[q]).map(normalize)}

function matchesEntity(text,forms){const normalized=normalize(text);return forms.some(form=>{const escaped=form.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");return new RegExp("(?<![\\p{L}\\p{N}_])"+escaped+"(?![\\p{L}\\p{N}_])","u").test(normalized)})}

function knowledgeCandidates(d,topic,n){const key=resolveTopic(topic), ids=d.knowledge.topic_routes[key]||[];return d.knowledge.entries.filter(x=>(key==="all"||ids.includes(x.id))&&snapshot(x.as_of)!==null&&snapshot(x.as_of)<=n)}

function historicalTopic(d,topic,n,result){const evidence=result.evidence.filter(x=>Number.isInteger(x.session)&&x.session<=n);const knowledge=result.knowledge.filter(x=>snapshot(x.as_of)!==null&&snapshot(x.as_of)<=n);return {...result,evidence,knowledge,time_filter:{session:n,scope:"end_of_session_and_associated_interview; historical evidence, not proof of persistence",undated_or_later_evidence_withheld:result.evidence.length-evidence.length,undated_or_later_knowledge_withheld:result.knowledge.length-knowledge.length,author_corrections:"retrospective player-level context; not contemporaneous character knowledge"}}}

function characterKnowledge(d,topic,n){
 const q=normalize(topic).trim(),entity=Object.keys(charEntities).find(x=>entityVariants(x).includes(q));
 const candidates=entity?d.knowledge.entries.filter(x=>charEntities[entity].includes(x.id)&&snapshot(x.as_of)!==null&&snapshot(x.as_of)<=n):knowledgeCandidates(d,topic,n);
 const results=candidates.filter(x=>Object.hasOwn(safeViews,x.id)&&safeViews[x.id].as_of===x.as_of).map(x=>({recorded_after_session:snapshot(x.as_of),statement:safeViews[x.id].statement})).sort((a,b)=>a.recorded_after_session-b.recorded_after_session);
 return {session:n,scope:"curated_character_view; historical observations, not current-state guarantee",results,warning:"Partial curated observations only. Do not infer missing information, read player-only material into character speech, or assume earlier beliefs persist."};
}

function parseOptions(rawArgs){const args=[];let asOf=null,perspective="player";for(let i=0;i<rawArgs.length;i++){if(rawArgs[i]==="--as-of"){if(asOf!==null)throw Error("Duplicate --as-of");asOf=validSession(rawArgs[++i]);}else if(rawArgs[i]==="--perspective"){perspective=rawArgs[++i];if(!["player","talis"].includes(perspective))throw Error("Unknown perspective");}else if(rawArgs[i].startsWith("--"))throw Error("Unknown option "+rawArgs[i]);else args.push(rawArgs[i]);}return {args,asOf,perspective}}

function enforceMode(cmd,asOf,perspective){if(perspective==="talis"&&cmd!=="--knowledge")throw Error("Character projection is only supported by --knowledge; raw source commands are player-only.");if(asOf!==null&&!["--topic","--knowledge"].includes(cmd))throw Error("--as-of is only supported for --topic and --knowledge.");if(cmd==="--knowledge"&&asOf===null)throw Error("--knowledge requires --as-of N")}

function temporalTests(d){const results=[];function test(name,fn){try{if(!fn())throw Error("assertion failed");results.push({name,pass:true})}catch(e){results.push({name,pass:false,error:e.message})}}
test("all historical labels parsed",()=>d.knowledge.entries.every(x=>snapshot(x.as_of)!==null));
test("range requires final endpoint",()=>snapshot("с18–19")===19&&snapshot("с5 и с19")===19&&snapshot("до с1")===0);
test("unknown time not guessed",()=>snapshot("раннее интервью")===null);
test("session 7 does not include blood experiments",()=>!knowledgeCandidates(d,"magic",7).some(x=>x.id==="blood-fractions"));
test("session 10 includes blood experiment but not session 18",()=>knowledgeCandidates(d,"магия",10).some(x=>x.id==="blood-fractions")&&!knowledgeCandidates(d,"magic",10).some(x=>x.id==="root-magic-separation"));
test("session 18 excludes restored laboratory and retains agreement",()=>{const r=knowledgeCandidates(d,"alchemy",18);return !r.some(x=>x.id==="lab-ownership")&&r.some(x=>x.id==="lab-access-s18")});
test("character view schema excludes player fields",()=>{const p=characterKnowledge(d,"all",19);return Object.keys(p).sort().join(",")==="results,scope,session,warning"&&p.results.every(x=>Object.keys(x).sort().join(",")==="recorded_after_session,statement")});
test("character statements hide known player secrets",()=>!characterKnowledge(d,"all",19).results.some(x=>/Аэлитриакс|сокровищниц|пари выигра|теплиц|бан[ея]|тождеств/.test(x.statement)));
test("character view party never names unseen s19 events",()=>!characterKnowledge(d,"party",19).results.some(x=>/нападени|теплиц|бан[ея]|стражник/.test(x.statement)));
test("character view does not emit future records",()=>characterKnowledge(d,"all",7).results.every(x=>x.recorded_after_session<=7));
test("invalid session rejected",()=>{try{validSession(20);return false}catch{return true}});
test("entity aliases do not merge identities in character output",()=>{const a=characterKnowledge(d,"Аэлиусом",19).results,b=characterKnowledge(d,"Аэлитриакс",19).results,c=characterKnowledge(d,"Паразит",19).results;return a.length>0&&a.every(x=>!x.statement.includes("дракон"))&&b.length>0&&b.every(x=>!x.statement.includes("Аэлиус"))&&c.length===0});
test("early belief accessible without late spoiler",()=>characterKnowledge(d,"Аэлиус",1).results.some(x=>x.recorded_after_session===0));
test("unknown topic no candidates",()=>characterKnowledge(d,"неизвестная тема",19).results.length===0);
test("entity inflections match without cross-identity or substring",()=>matchesEntity("Рассказ Аэлиуса.",entityVariants("Аэлиусом"))&&!matchesEntity("Аэлитриакс и псевдоАэлиус",entityVariants("Аэлиус")));
test("raw source search denied in character mode",()=>{try{enforceMode("--find",null,"talis");return false}catch{return true}});
test("changed time fails closed in character projection",()=>{const clone={knowledge:{...d.knowledge,entries:d.knowledge.entries.map(x=>x.id==="aelius-identity"?{...x,as_of:"с1"}:x)}};return characterKnowledge(clone,"Аэлиус",1).results.length===1});
test("scale inference only after session 19",()=>!characterKnowledge(d,"magic",18).results.some(x=>x.statement.includes("дополнительно стимулируют"))&&characterKnowledge(d,"magic",19).results.some(x=>x.statement.includes("дополнительно стимулируют")));
test("dragon nickname remains character speech in the scale-growth explanation",()=>{
  const record=knowledgeCandidates(d,"magic",19).find(x=>x.id==="scale-growth-belief-s19");
  const projection=characterKnowledge(d,"magic",19).results.find(x=>x.statement.includes("дополнительно стимулируют"));
  return record?.talis_view.includes("называет «белой ящерицей»")&&projection?.statement.includes("называет «белой ящерицей»");
});
test("late herbarium use and memory are safe without author-only motive",()=>{const early=characterKnowledge(d,"alchemy",18).results,late=characterKnowledge(d,"alchemy",19).results;return !early.some(x=>x.statement.includes("текстовые варианты"))&&late.some(x=>x.statement.includes("текстовые варианты"))&&late.some(x=>x.statement.includes("по памяти"))&&!late.some(x=>/сокровищниц|Аэлитриакс/.test(x.statement))});
test("Aelius death belief and known magic do not imply a change",()=>{const early=characterKnowledge(d,"Аэлиус",1).results,late=characterKnowledge(d,"Аэлиус",19).results;return early.length===1&&late.length===2&&late.every(x=>x.statement===early[0].statement)&&!late.some(x=>x.statement.includes("скрывал"))});
return results}
export {resolveTopic,snapshot,validSession,entityVariants,matchesEntity,knowledgeCandidates,historicalTopic,characterKnowledge,parseOptions,enforceMode,temporalTests};
