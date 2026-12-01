// Чистая логика идентичности и доступности рецепта. Не хранит состояние.
// Перенос прежнего поведения: открытие формулы не равно освоению варианта.
function createRecipeDomain(){
  const BASIC = ['heal','poison'].flatMap(kind=>Array.from({length:10},(_,i)=>({
    n:(kind==='heal'?'Зелье лечения ':'Яд ')+(i+1)+'.'+(i+1),l:i+1,k:'basic',b:kind==='heal'?'лечебная':'ядовитая',e:'',f:''
  })));
  const INK_RECIPE = {n:'Чернила',k:'ink',l:1,f:''};
  const tier=l=>l<=2?2:l<=5?5:l<=7?7:9;
  function recipeKey(c){
    if(c.k==='basic'||!c.f||c.l===10)return c.n;
    if(['chg','rea','fl','psn','oilw','salve','oils'].includes(c.k))return c.f;
    return c.f+' · '+({2:'обычная',5:'необычная',7:'редкая',9:'очень редкая'})[tier(c.l)];
  }
  function createRecipeReferences(cards){
    const families={'Тела':'body','Разума':'mind','Чувств':'senses','Движения':'motion',
      'Стихии':'element','Покрова':'ward','Воды/дыхания':'water','Смерти/души':'death',
      'Эфира':'aether','Сноровки':'skill'};
    const kinds={'Эликсир':'elixir','Заряд':'charge','Склянка':'flask'};
    const byKey=new Map(),byId=new Map();
    for(const c of [...BASIC,...cards,INK_RECIPE]){
      const key=recipeKey(c);
      let id;
      if(c.k==='basic')id='basic:'+(c.b==='лечебная'?'heal':'poison')+':'+c.l;
      else if(c.k==='ink')id='ink';
      else if(key==='Масла и мази')id='shared:oils';
      else if(key===c.n&&c.id)id='individual:'+c.id;
      else{
        const [kind,family]=c.f.split(' ');
        if(Object.hasOwn(kinds,kind)&&Object.hasOwn(families,family))
          id='formula:'+kinds[kind]+':'+families[family]+(c.k==='eff'?':'+tier(c.l):'');
      }
      if(!id)continue;
      if((byKey.has(key)&&byKey.get(key)!==id)||(byId.has(id)&&byId.get(id)!==key))throw Error('Неоднозначная ссылка на рецепт: '+key);
      byKey.set(key,id);byId.set(id,key);
    }
    function inspect(state){
      const legacy=Array.isArray(state.knownRecipes)?state.knownRecipes:null;
      const present=Object.hasOwn(state,'recipeReferences');
      const refs=state.recipeReferences,valid=refs?.version===1&&Array.isArray(refs.ids)&&refs.ids.every(id=>typeof id==='string');
      if(!present)return {keys:legacy||knownRecipeKeys(),conflicts:[],unknownIds:[],unknownKeys:(legacy||[]).filter(key=>!byKey.has(key)),unsupported:false};
      if(!valid)return {keys:[],conflicts:[],unknownIds:[],unknownKeys:legacy?.filter(key=>!byKey.has(key))||[],unsupported:true};
      const ids=new Set(refs.ids),names=new Set(legacy||[]);
      const unknownIds=[...ids].filter(id=>!byId.has(id)),unknownKeys=(legacy||[]).filter(key=>!byKey.has(key));
      const conflicts=legacy?[...new Set([...legacy.filter(key=>byKey.has(key)&&!ids.has(byKey.get(key))),...refs.ids.filter(id=>byId.has(id)&&!names.has(byId.get(id))).map(id=>byId.get(id))])]:[];
      // Согласованные известные ключи; неизвестные исторические названия
      // сохраняются как данные, но не распознаются как каталог.
      const keys=legacy?legacy.filter(key=>!byKey.has(key)||ids.has(byKey.get(key))):refs.ids.map(id=>byId.get(id)).filter(Boolean);
      return {keys,conflicts,unknownIds,unknownKeys,unsupported:false};
    }
    function read(state){return inspect(state).keys}
    function stamp(state){
      // Только миграция старого формата. Существующую ссылку никогда
      // не переписываем при импорте, даже если она конфликтует.
      if(Object.hasOwn(state,'recipeReferences')||!Array.isArray(state.knownRecipes))return;
      state.recipeReferences={version:1,ids:[...new Set(state.knownRecipes.map(key=>byKey.get(key)).filter(Boolean))]};
    }
    function setKnown(state,key,on){
      const id=byKey.get(key),info=inspect(state);
      if(!id)throw Error('Рецепт отсутствует в карте ID');
      if(info.unsupported)throw Error('Нужна сверка версии ссылок на рецепты');
      // Явная команда/завершённое исследование подтверждает только свой
      // ключ. Не удаляем другие расхождения и неизвестные записи.
      if(!Array.isArray(state.knownRecipes))state.knownRecipes=[...info.keys];
      stamp(state);
      const keys=state.knownRecipes.filter(k=>k!==key),ids=state.recipeReferences.ids.filter(x=>x!==id);
      if(on){keys.push(key);ids.push(id)}
      state.knownRecipes=keys;state.recipeReferences={...state.recipeReferences,ids};
    }
    return {read,stamp,inspect,setKnown};
  }
  function knownRecipeKeys(keys){return keys||['Зелье лечения 1.1']}
  function knows(c, keys, tracks){
    if(c.k==='ink')return tracks.some(t=>t.id==='research-ink'&&t.done);
    if(knownRecipeKeys(keys).includes(recipeKey(c)))return true;
    if(c.k==='eff'&&c.f&&c.l<10)return [2,5,7,9].filter(l=>l>tier(c.l)).some(l=>knownRecipeKeys(keys).includes(recipeKey({...c,l})));
    return false;
  }
  // Ж-153: только исследования обычных рецептов. Исторический ID или
  // точный образец + тип расхода; произвольное название проекта не определяет вид.
  function basicResearchTarget(t){
    const id=String(t.id||'').match(/^recipe-(heal|poison)-(\d+)$/);
    const c=t.cost;
    if(id){
      const l=Number(id[2].slice(0,id[2].length/2));
      if(Number.isInteger(l)&&l>=1&&l<=10&&id[2]===String(l)+String(l))
        return BASIC.find(x=>x.l===l&&x.b===(id[1]==='heal'?'лечебная':'ядовитая'));
    }
    if(!c||c.type!=='probe'||c.gold||c.ess||c.ess2||!c.sample)return null;
    return BASIC.find(x=>x.n===c.sample&&x.l===c.l&&x.b===(c.k==='heal'?'лечебная':c.k==='poison'?'ядовитая':''))||null;
  }
  function basicResearchBlock(t, mastery, keys, tracks){
    const target=basicResearchTarget(t);
    if(!target)return '';
    if(t.done||keys.includes(target.n))return 'Рецепт уже отмечен открытым; повторное исследование не требуется.';
    if(target.l>mastery)return 'Исследование выше текущего мастерства.';
    if(target.l===10)return 'Рецепт 10.10 открывается только по сюжету.';
    if(target.l===1)return '';
    const previous=BASIC.find(x=>x.b===target.b&&x.l===target.l-1);
    if(keys.includes(previous.n)||tracks.some(x=>x.done&&basicResearchTarget(x)?.n===previous.n))return '';
    return 'Ж-153: сначала открой рецепт «'+previous.n+'».';
  }
  // Ж-154: одна формула, один заявленный уровень, только неизвестные карточки.
  // Освоение передаётся явно (стабильные ID); особые ингредиенты не фильтруем
  // до подтверждения правила мастером. Подварианты одной карточки не перебираем.
  function unknownEffectVariants(cards,{formula,level,keys,tracks,masteredIds}){
    if(typeof formula!=='string'||!formula||!Number.isInteger(level)||level<1||level>9)
      throw new RangeError('Требуется формула и конкретный уровень I–IX');
    if(!Array.isArray(masteredIds))throw new Error('Требуется список подтверждённых освоенных вариантов');
    const mastered=new Set(masteredIds);
    return variantRollTable(cards.filter(c=>c.k==='eff'&&c.f===formula&&c.l===level&&
      knows(c,keys,tracks)&&!mastered.has(c.id)));
  }
  // Нумерует уже отобранный список. Не выполняет случайный бросок.
  function variantRollTable(candidates){
    const ids=new Set(),names=new Set();
    for(const c of candidates){
      if(typeof c.id!=='string'||!c.id||typeof c.n!=='string'||!c.n)
        throw new Error('Вариант требует стабильного ID и названия');
      if(ids.has(c.id)||names.has(c.n))throw new Error('Неоднозначный список вариантов');
      ids.add(c.id);names.add(c.n);
    }
    const sorted=[...candidates].sort((a,b)=>a.n.localeCompare(b.n,'ru'));
    return sorted.map((c,i)=>({roll:i+1,card_id:c.id,name:c.n,level:c.l}));
  }
  // Принимает зафиксированную таблицу на момент броска, не бросает кубик сам.
  function resolveVariantRoll(table,roll){
    if(!Number.isInteger(roll)||roll<1||roll>table.length||table[roll-1].roll!==roll)
      throw new RangeError('Результат броска вне таблицы вариантов');
    return {...table[roll-1]};
  }
  return {BASIC,INK_RECIPE,tier,recipeKey,knownRecipeKeys,createRecipeReferences,knows,basicResearchTarget,basicResearchBlock,unknownEffectVariants,variantRollTable,resolveVariantRoll};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createRecipeDomain};
