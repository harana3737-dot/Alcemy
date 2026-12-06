// Приёмка подтверждённых результатов и расчётов сессии 19 через формы помощника.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

const base = process.env.ALCEMY_URL || 'http://127.0.0.1:8770';
const replay = require('../../docs/architecture/session19-replay.json');
const openingSave = path.resolve(__dirname, '../..', replay.sources.before);
const save = path.resolve(__dirname, '../../Источники/Сохранения/alcemy-save-2026-11-29-session19-material-history.json');

async function checkRefinement(page) {
  const operation = replay.operations.find(item => item.id === 'refine');
  const read = () => page.evaluate(() => ({
    hours:hrs().total, essences:ST.mat.ess, other:ST.mat.other,
    practice:TR.find(t=>t.id==='mastery-2-3').current,
  }));
  const before = await read();
  const grain = operation.result_essences.find(item=>item.source_name);
  await page.locator('#mat .bagi').filter({hasText:grain.source_name})
    .getByRole('button',{name:'Меньше'}).click();
  await page.locator('#men').fill(grain.source_name);
  await page.locator('#met').fill(grain.type);
  await page.locator('#mel').selectOption(String(grain.level));
  await page.locator('#mef').check();
  await page.locator('#mea').click();
  await page.locator('[data-tab="jour"]').click();
  const form=page.locator('#jess');
  const names = [];
  // Выбираем по известным результатам. Связь отдельных бросков с трофеями неизвестна.
  for (const expected of operation.result_essences) {
    const source = (await read()).essences.find(e=>expected.source_id
      ? e.id===expected.source_id
      : e.n===expected.source_name && e.st==='fresh');
    assert.ok(source, expected.source_id||expected.source_name);
    await form.locator('.er').selectOption(source.id);
    await form.locator('.eout [data-o="' + (expected.quality==='excellent'?'hi':'ok') + '"]').click();
    const after = await read();
    assert.equal(after.essences.some(e=>e.id===source.id),false);
    const refined = after.essences.find(e=>e.n===source.n&&e.st!=='fresh'&&e.id!==source.id);
    assert.ok(refined, source.n);
    assert.equal(refined.q,1);
    assert.equal(refined.l,expected.level);
    assert.deepEqual(refined.types,[expected.type]);
    assert.equal(refined.st,expected.quality==='excellent'?'good':'stable');
    names.push(refined.n);
  }
  const after = await read();
  assert.equal(after.hours,before.hours+operation.hours);
  assert.equal(after.practice,before.practice);
  assert.equal(after.other.find(o=>o.n===grain.source_name)?.q||0,0);
  assert.equal(operation.association_between_rolls_and_trophies,null);
  await page.locator('[data-tab="belt"]').click();
  return names[0];
}

async function checkInkSettlement(page) {
  await page.locator('#backupFile').setInputFiles(openingSave);
  const backup = page.waitForEvent('download');
  await page.locator('#restoreApply').click();
  await backup;
  await page.locator('#restoreDialog').waitFor({state:'hidden'});
  await page.locator('[data-tab="belt"]').click();

  const settlementStarted = performance.now();
  const wallet = () => page.evaluate(() => Math.round(ST.mat.gold * 100));
  const recordMoney = async id => {
    const entry = replay.settlement.money.find(item => item.id === id);
    const next = (await wallet()) + entry.delta_copper;
    await page.getByRole('spinbutton', {name:'Монеты, зм'}).evaluate((input, value)=>{
      input.value = String(value / 100);
      input.dispatchEvent(new Event('change', {bubbles:true}));
    }, next);
    assert.equal(await wallet(), next, id);
  };
  const ink = replay.operations.find(item => item.id === 'ink-batch');
  assert.equal(await wallet(), replay.opening.gold_copper);
  const fireEssence=await checkRefinement(page);
  await recordMoney('lael-herb-funding');
  await recordMoney('ink-herbs');
  await recordMoney('ink-essences');

  // Цена сделки 90 зм подтверждена. Разбивка растений неизвестна.
  // Для проверки списания задаём отдельную матрицу по расчёту формы.
  const matrix = await page.evaluate(level => inkMaterialPlan(level, INK.price[level]).value, ink.output.level);
  for (const kind of ['heal', 'poison']) {
    await page.locator('#mhk').selectOption(kind);
    await page.locator('#mhl').selectOption(String(ink.output.level));
    await page.locator('#mhu').selectOption('mix');
    await page.locator('#mhq').fill(String(matrix * (ink.output.good + ink.output.ordinary)));
    await page.locator('#mha').click();
  }
  const purchased = ['Тип покупки 1 не уточнён', 'Тип покупки 2 не уточнён'];
  for (const type of purchased) {
    await page.locator('#men').fill('Сценарий сессии 19 · ' + type);
    await page.locator('#met').fill(type);
    await page.locator('#mel').selectOption(String(ink.output.level));
    await page.locator('#mea').click();
  }
  const resources = () => page.evaluate(() => ({
    hours:hrs().total, practice:TR.find(t=>t.id==='mastery-2-3').current,
    herbs:ST.mat.herbs, pool:pools().filter(p=>p.min===2).reduce((sum,p)=>sum+p.v,0),
    ess:ST.mat.ess.filter(e=>e.n.startsWith('Сценарий сессии 19')).length,
    sets:ST.bag.filter(b=>b.note?.includes('для «Приёмка сессии 19»')),
  }));
  const before = await resources();
  await page.locator('[data-tab="jour"]').click();
  const form = page.locator('#jink');
  await form.locator('.il').selectOption(String(ink.output.level));
  await form.locator('.isp').fill('Приёмка сессии 19');
  // Журнал подтверждает количества по качеству. Порядок трёх варок неизвестен.
  const essences = [fireEssence,...purchased.map(type=>'Сценарий сессии 19 · '+type)];
  const outcomes = [...Array(ink.output.good).fill('hi'), ...Array(ink.output.ordinary).fill('ok')];
  for (const [index, outcome] of outcomes.entries()) {
    await form.locator('.ie').selectOption({label:await form.locator('.ie option')
      .filter({hasText:essences[index]}).textContent()});
    await form.locator('.iout [data-o="' + outcome + '"]').click();
    await form.getByText(/В рост мастерства 2 → 3: \+0,5/).waitFor();
  }
  const brewed = await resources();
  assert.equal(brewed.hours, before.hours + ink.hours);
  assert.equal(brewed.practice, before.practice + ink.practice);
  assert.deepEqual(brewed.herbs, before.herbs);
  assert.equal(brewed.pool, before.pool - matrix * 2 * outcomes.length);
  assert.equal(brewed.ess, 0);
  assert.equal(await page.evaluate(name=>ST.mat.ess.some(e=>e.n===name),fireEssence),false);

  await page.locator('[data-tab="belt"]').click();
  await page.locator('#bag').getByRole('button', {name:/^Талис(?: ·|$)/}).click();
  const handoff = page.locator('#bag .bagi').filter({hasText:'Приёмка сессии 19'});
  for (const _ of outcomes) {
    await handoff.first().getByRole('combobox', {name:'Отдать один'}).selectOption('pL');
  }
  const handed = (await resources()).sets;
  assert.equal(handed.every(b=>b.who==='pL'), true);
  assert.equal(handed.filter(b=>b.n.includes('качественные')).reduce((n,b)=>n+b.q,0),ink.output.good);
  assert.equal(handed.filter(b=>b.n.includes('стандартные')).reduce((n,b)=>n+b.q,0),ink.output.ordinary);

  await recordMoney('lael-ink-payment');
  const settled = await wallet();
  await recordMoney('lael-ink-payment'); // Намеренный ошибочный дубль.
  await page.locator('#tab-belt #undo').click();
  assert.equal(await wallet(), settled);
  const actualNet = ['lael-herb-funding','ink-herbs','ink-essences','lael-ink-payment']
    .reduce((sum,id)=>sum+replay.settlement.money.find(item=>item.id===id).delta_copper,0);
  assert.equal(settled, replay.opening.gold_copper + actualNet);
  assert.deepEqual((await resources()).sets, handed);

  const inkEntries = new Set(['lael-herb-funding','ink-herbs','ink-essences','lael-ink-payment']);
  for (const entry of replay.settlement.money) {
    if (!inkEntries.has(entry.id)) await recordMoney(entry.id);
  }
  const healingPurchase = replay.settlement.money.find(item=>item.id==='heal-ii');
  await page.locator('#mhk').selectOption('heal');
  await page.locator('#mhl').selectOption('2');
  await page.locator('#mhu').selectOption('pc');
  await page.locator('#mhq').fill(String(healingPurchase.quantity));
  await page.locator('#mha').click();
  const purchasedHerbs = (await resources()).herbs.find(h=>h.k==='heal'&&h.l===2).q;
  assert.equal(purchasedHerbs, replay.opening.heal_ii + healingPurchase.quantity);
  const finalGold = replay.opening.gold_copper + replay.settlement.money.reduce((sum,entry)=>sum+entry.delta_copper,0);
  assert.equal(finalGold, replay.closing.gold_copper);
  assert.equal(await wallet(), replay.closing.gold_copper);
  // Снимок перед сессией содержит незавершённый трек Движения.
  // Отдельная тестовая подготовка задаёт материалы двух подтверждённых проб.
  await page.evaluate(() => {
    mutate(()=>{
      ST.mat.ess.push({id:'session19-test-move',n:'Движение II, приёмка',types:['Движение'],l:2,q:2});
      ST.mat.reagents=10;
    });
  });
  await page.locator('[data-tab="jour"]').click();
  const project=page.locator('[data-id="formula-move-common"]');
  const movement=() => page.evaluate(() => {
    const track=TR.find(t=>t.id==='formula-move-common');
    return {marks:track.current,done:!!track.done,knowledge:knownRecipes(),
      hours:hrs().total,reagents:ST.mat.reagents,essence:ST.mat.ess.find(e=>e.id==='session19-test-move')?.q||0};
  });
  const initialMove=await movement();
  const mark=project.getByRole('button',{name:'на 5+ +2',exact:true});
  await mark.click();
  await page.waitForFunction(()=>TR.find(t=>t.id==='formula-move-common').current===2);
  const firstMove=await movement();
  assert.deepEqual(firstMove,{...initialMove,marks:2,hours:initialMove.hours+2,reagents:5,essence:1});
  await page.evaluate(()=>{
    window.probeWrite=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==='tracks')throw new DOMException('Тестовый отказ','QuotaExceededError');
      return window.probeWrite.call(this,key,value);
    };
  });
  await mark.click();
  await page.waitForFunction(()=>$('jstat').textContent.includes('переполнено'));
  assert.deepEqual(await movement(),firstMove);
  await page.evaluate(()=>{Storage.prototype.setItem=window.probeWrite});
  await mark.click();
  await page.waitForFunction(()=>TR.find(t=>t.id==='formula-move-common').done);
  assert.deepEqual(await movement(),{...firstMove,marks:4,done:true,
    knowledge:[...firstMove.knowledge,'Эликсир Движения · обычная'],
    hours:initialMove.hours+4,reagents:0,essence:0});
  await page.locator('[data-tab="belt"]').click();
  await page.locator('#tab-belt #undo').click();
  assert.deepEqual(await movement(),firstMove);

  console.log('PASS: session 19 ink purchases, three sets, transfer, payment and duplicate-payment undo');
  if (process.env.ALCEMY_MEASURE_SESSION19 === '1') {
    console.log(JSON.stringify({ink_refinement_purchase_transfer_research_ms: Math.round(performance.now() - settlementStarted),
      ink_confirmations: outcomes.length, transfers: outcomes.length, research_confirmations: 2,
      research_failed_write: 1, undos: 2}));
  }
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/opt/pw-browsers/chromium',
    headless: true,
    args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage({acceptDownloads: true});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://**/*', route => route.abort());
    await page.goto(base + '/' + encodeURIComponent('Помощник варки.html'));
    await page.waitForFunction(() => JDB && ST.mat);
    await page.locator('#backupFile').setInputFiles(save);
    const download = page.waitForEvent('download');
    await page.locator('#restoreApply').click();
    await download;
    await page.locator('#restoreDialog').waitFor({state: 'hidden'});
    const restoredCardLinks = await page.evaluate(() => {
      const spider=ST.bag.find(b=>b.n==='Паук');
      return {id:spider.card_id,version:spider.card_ref_version,lookup:cardForRecord(spider).id,
        outside:ST.bag.find(b=>b.n==='Аптечка')?.card_id??null};
    });
    assert.deepEqual(restoredCardLinks,{id:'e037',version:1,lookup:'e037',outside:null});
    const recipeLinks=await page.evaluate(()=>{
      const older={knownRecipes:['Зелье лечения 3.3','Рецепт из старой записи']};
      recipeReferences.stamp(older);
      const explicitEmpty={knownRecipes:[],recipeReferences:{version:1,ids:['basic:heal:1']}};
      recipeReferences.stamp(explicitEmpty);
      return {saved:ST.recipeReferences,legacy:ST.knownRecipes,older,
        empty:recipeReferences.read(explicitEmpty),emptyRef:explicitEmpty.recipeReferences,
        idsOnly:recipeReferences.read({recipeReferences:{version:1,ids:['basic:heal:3']}})};
    });
    assert.deepEqual(recipeLinks.saved,{version:1,ids:['basic:heal:1','formula:elixir:mind:2','formula:elixir:motion:2']});
    assert.deepEqual(recipeLinks.legacy,['Зелье лечения 1.1','Эликсир Разума · обычная','Эликсир Движения · обычная']);
    assert.deepEqual(recipeLinks.older,{knownRecipes:['Зелье лечения 3.3','Рецепт из старой записи'],
      recipeReferences:{version:1,ids:['basic:heal:3']}});
    assert.deepEqual(recipeLinks.empty,[]);
    assert.deepEqual(recipeLinks.emptyRef,{version:1,ids:['basic:heal:1']});
    assert.deepEqual(recipeLinks.idsOnly,['Зелье лечения 3.3']);
    await page.locator('[data-tab="jour"]').click();

    const form = page.locator('#jrec');
    const scenarios = [
      {name: 'Бдительный отдых', result: 'hi', bonus: 'Экономия трав', type: 'Разум', herbs: 0, doses: 1, practice: 1},
      {name: 'Кинетический рывок', result: 'n20', bonus: 'Ещё одна доза', type: 'Движение', herbs: 2, doses: 2, practice: 2},
      {name: 'Паук', result: 'ok', type: 'Движение', herbs: 2, doses: 1, practice: 1},
    ];

    async function resources({name, type}) {
      return page.evaluate(({name, type}) => ({
        doses: ST.bag.filter(item => item.who === 'p1' && item.n === name && !item.note)
          .reduce((sum, item) => sum + item.q, 0),
        herbs: ST.mat.herbs.filter(item => item.k === 'heal' && item.l === 2)
          .reduce((sum, item) => sum + item.q, 0),
        essences: ST.mat.ess.filter(item => item.l === 2 && item.types.includes(type))
          .reduce((sum, item) => sum + item.q, 0),
        hours: ST.hrs.total,
        practice: TR.find(track => track.id === 'mastery-2-3').current,
        gold: ST.mat.gold,
      }), {name, type});
    }

    const brewingStarted = performance.now();
    for (const scenario of scenarios) {
      const before = await resources(scenario);
      await form.locator('.rn').fill(scenario.name);
      await form.locator(`[data-k="${scenario.result}"]`).fill('1');
      if (scenario.bonus) {
        const bonus = scenario.result === 'hi' ? '.b5s' : '.b20s';
        await form.locator(bonus).selectOption({value: scenario.bonus});
      }
      assert.deepEqual(await resources(scenario), before, 'Предпросмотр ничего не списывает');
      if (scenario === scenarios[0]) {
        await page.evaluate(() => {
          window.brewTestSetItem = Storage.prototype.setItem;
          Storage.prototype.setItem = function (key, value) {
            if (key === 'tracks') throw new DOMException('Тестовый отказ', 'QuotaExceededError');
            return window.brewTestSetItem.call(this, key, value);
          };
        });
        await form.locator('.rgo').click();
        await form.getByText(/Варка не сохранена.*переполнено/).waitFor();
        assert.deepEqual(await resources(scenario), before, 'Ошибка записи сохраняет расход, дозы и прогресс');
        assert.equal(await form.locator('[data-k="hi"]').inputValue(), '1');
        assert.equal(await form.locator('.b5s').inputValue(), scenario.bonus);
        await page.evaluate(() => { Storage.prototype.setItem = window.brewTestSetItem; });
      }
      await form.locator('.rgo').click();
      await form.getByText(`В рост мастерства 2 → 3: +${scenario.practice}`, {exact: false}).waitFor();
      assert.deepEqual(await resources(scenario), {
        doses: before.doses + scenario.doses,
        herbs: before.herbs - scenario.herbs,
        essences: before.essences - 1,
        hours: before.hours + 2,
        practice: before.practice + scenario.practice,
        gold: before.gold,
      }, scenario.name);
      await page.locator('[data-tab="belt"]').click();
      await page.locator('#tab-belt #undo').click();
      await page.waitForFunction(practice => TR.find(track => track.id === 'mastery-2-3').current === practice,
        before.practice);
      assert.deepEqual(await resources(scenario), before, 'Отмена возвращает запасы, дозы, время и практику');
      await page.locator('[data-tab="jour"]').click();
    }

    if (process.env.ALCEMY_MEASURE_SESSION19 === '1') {
      console.log(JSON.stringify({brew_three_variants_with_undo_ms: Math.round(performance.now() - brewingStarted),
        confirmations: scenarios.length, undos: scenarios.length, failed_write: 1,
        clicks: scenarios.length * 4 + 1, fills: scenarios.length * 2,
        selects: scenarios.filter(scenario => scenario.bonus).length}));
    }

    // Первая варка записывает новый трек и практику вместе с дозой.
    await page.evaluate(() => JDB.collection('tracks').doc('mastery-2-3').delete());
    await form.locator('.rn').fill('Паук');
    await form.locator('[data-k="ok"]').fill('1');
    await form.locator('.rgo').click();
    await form.getByText(/В рост мастерства 2 → 3: \+1/).waitFor();
    assert.equal(await page.evaluate(() => TR.find(track => track.id === 'mastery-2-3').current), 1);
    await page.reload();
    await page.waitForFunction(() => TR.some(track => track.id === 'mastery-2-3' && track.current === 1));
    await page.locator('[data-tab="belt"]').click();
    const transfer = await page.evaluate(() => {
      mutate(()=>{
        putBagLot({n:'Паук',who:'p1',q:1,note:'Передача',variant:'один'});
        putBagLot({n:'Паук',who:'pF',q:1,note:'Передача',variant:'два'});
      });
      const source=ST.bag.find(b=>b.who==='p1'&&b.note==='Передача');
      const sourceId=source.lot_id;
      const row=[...$('bag').querySelectorAll('.bagi')].find(x=>x.textContent.includes('Передача'));
      if(row.dataset.lotId!==sourceId)throw Error('ID строки не связан с формой');
      const owner=row.querySelector('.give');
      owner.value='pF';owner.onchange();
      const rows=ST.bag.filter(b=>b.who==='pF'&&b.note==='Передача');
      if(rows.find(b=>b.variant==='один').lot_id!==sourceId)throw Error('Перенос всей строки изменил ID');
      if(new Set(rows.map(b=>b.lot_id)).size!==2)throw Error('ID двух строк совпали');
      return rows.map(b=>({id:b.card_id,variant:b.variant,q:b.q}));
    });
    assert.deepEqual(transfer,[{id:'e037',variant:'два',q:1},{id:'e037',variant:'один',q:1}]);
    const consumed = await page.evaluate(() => {
      BAGWHO='pF';renderBag();
      const rows=[...$('bag').querySelectorAll('.bagi')].filter(x=>x.textContent.includes('Передача'));
      rows[1].querySelectorAll('button')[2].onclick();
      const selected=$('fromBag').selectedOptions[0].textContent;
      $('drink').onclick();
      return {selected,remaining:ST.bag.filter(b=>b.who==='pF'&&b.note==='Передача').map(b=>b.variant)};
    });
    assert.match(consumed.selected,/один/);
    assert.deepEqual(consumed.remaining,['два']);
    // Разделение при назначении дефекта, объединение одинаковых свойств,
    // сохранение ID при перезагрузке и точная отмена.
    const lots=await page.evaluate(()=>{
      BAGWHO='p1';
      mutate(()=>putBagLot({n:'Паук (нестабильное)',card:'Паук',who:'p1',q:3,note:'дефект: ещё не назначен',variant:'lot-test'}));
      const source=ST.bag.find(b=>b.variant==='lot-test'),id=source.lot_id;
      const pick=()=>[...$('bag').querySelectorAll('.bagi')].find(x=>x.dataset.lotId===id).querySelector('[aria-label="Назначить дефект"]');
      const apply=()=>{const sel=pick();sel.selectedIndex=1;sel.onchange()};
      const before=JSON.stringify(ST.bag);
      apply();const afterFirst=ST.bag.filter(b=>b.variant==='lot-test').map(b=>({id:b.lot_id,q:b.q,note:b.note}));
      apply();const afterSecond=ST.bag.filter(b=>b.variant==='lot-test').map(b=>({id:b.lot_id,q:b.q,note:b.note}));
      return {id,before,afterFirst,afterSecond};
    });
    assert.equal(lots.afterFirst.length,2);assert.equal(lots.afterFirst.find(b=>b.id===lots.id).q,2);
    const split=lots.afterFirst.find(b=>b.id!==lots.id);assert.equal(split.q,1);
    assert.equal(lots.afterSecond.find(b=>b.id===split.id).q,2);
    assert.equal(lots.afterSecond.find(b=>b.id===lots.id).q,1);
    await page.evaluate(()=>$('undo').onclick());
    assert.deepEqual(await page.evaluate(()=>ST.bag.filter(b=>b.variant==='lot-test').map(b=>({id:b.lot_id,q:b.q,note:b.note}))),lots.afterFirst);
    await page.reload();await page.waitForFunction(()=>JDB&&ST.mat);
    assert.deepEqual(await page.evaluate(()=>ST.bag.filter(b=>b.variant==='lot-test').map(b=>({id:b.lot_id,q:b.q,note:b.note}))),lots.afterFirst);
    const legacy = await page.evaluate(() => {
      const state=snapshot(),effect=state.state.ent.find(e=>e.n==='Паук');
      state.state.bag.push({n:'Легаси-партия',who:'p1',q:2,note:'неизвестное происхождение'});
      state.state.bag.push({n:'Паук',who:'p1',q:1,note:'конфликт ссылки',card_id:'e039',card_ref_version:1});
      delete effect.card_id;delete effect.card_ref_version;
      state.state.plan={title:'',expect:'',items:[{id:'plan-ref',n:'Паук',who:'p1',q:1,price:17,hours:3}]};
      const card=D.find(c=>c.k==='eff'&&c.l===6);
      const project={id:'volume-ref',kind:'elixir',n:card.n,l:card.l,dc:18,volume:90,prog:29,marks:1,hitch:0,def:0,t0:ST.T,last:ST.T,log:[]};
      state.state.vol=[project,{...project,id:'ink-ref',kind:'ink',n:'Чернила VI'}];
      state.plans.combo={who:'p1',catalog:true,items:[{n:'Паук',q:1,variant:0}]};
      return {state,cardId:card.id,effect};
    });
    await page.locator('#backupFile').setInputFiles({name:'legacy-refs.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy.state))});
    await page.locator('#restoreDialog').waitFor({state:'visible'});
    assert.match(await page.locator('#restoreSummary').innerText(),/Требуют сверки ссылки на карточки: 1/);
    const beforeRestore=page.waitForEvent('download');
    await page.locator('#restoreApply').click();
    await beforeRestore;
    await page.locator('#restoreDialog').waitFor({state:'hidden'});
    const links=await page.evaluate(()=>({
      effect:ST.ent.find(e=>e.n==='Паук'),plan:ST.plan.items[0],project:ST.vol[0],ink:ST.vol[1],
      combo:COMBO.items[0],bag:ST.bag,
    }));
    assert.deepEqual(links.effect,{...legacy.effect,card_id:'e037',card_ref_version:1});
    assert.deepEqual(links.plan,{...legacy.state.state.plan.items[0],card_id:'e037',card_ref_version:1});
    assert.deepEqual(links.project,{...legacy.state.state.vol[0],card_id:legacy.cardId,card_ref_version:1});
    assert.deepEqual(links.ink,legacy.state.state.vol[1]);
    assert.deepEqual(links.combo,{...legacy.state.plans.combo.items[0],card_id:'e037',card_ref_version:1});
    assert.equal(new Set(links.bag.map(b=>b.lot_id)).size,links.bag.length);
    for(const old of legacy.state.state.bag.filter(b=>b.lot_id))assert.ok(links.bag.some(b=>b.lot_id===old.lot_id));
    const migrated=links.bag.find(b=>b.n==='Легаси-партия');
    assert.match(migrated.lot_id,/^lot-v1-/);assert.equal(migrated.q,2);assert.equal(migrated.note,'неизвестное происхождение');
    const conflicts=await page.evaluate(()=>{
      const a=ST.bag.find(b=>b.note==='конфликт ссылки'),before=JSON.stringify(ST);
      const oldName={n:'Старое название',card_id:'e037',card_ref_version:1};
      const unknown={n:'Паук',card_id:'e013',card_ref_version:1};
      const ambiguous={n:'Паук',card:'Кинетический рывок'};
      const unstamped=stampCardReference({...ambiguous});
      BAGWHO='p1';renderBag();
      const row=$('bag').querySelector('[data-lot-id="'+a.lot_id+'"]'),btn=row.querySelectorAll('button')[2];
      btn.onclick(); // Проверяем также прямой вызов, а не только disabled.
      const combo=checkCombo([{...a,q:1}],{tox:0,limit:8});
      return {blocked:btn.disabled,unchanged:JSON.stringify(ST)===before,warning:row.textContent,
        preserved:a.card_id,renamed:cardForRecord(oldName)?.id,unknown:!!cardForRecord(unknown),
        ambiguous:!!cardForRecord(ambiguous),stamped:!!unstamped.card_id,combo:combo.warnings,added:combo.added};
    });
    assert.equal(conflicts.blocked,true);assert.equal(conflicts.unchanged,true);assert.match(conflicts.warning,/Нужна сверка/);
    assert.equal(conflicts.preserved,'e039');assert.equal(conflicts.renamed,'e037');assert.equal(conflicts.unknown,false);
    assert.equal(conflicts.ambiguous,false);assert.equal(conflicts.stamped,false);assert.equal(conflicts.added,0);
    assert.ok(conflicts.combo.some(w=>w.includes('противоречит')));
    console.log('PASS card reference conflict: original fields, no automatic fallback, blocked consumption and calculation');
    console.log('PASS lot identities: transfer, split, merge, undo, reload, legacy import');
    await checkInkSettlement(page);
    // Импорт конфликтных знаний не присваивает ни одного спорного рецепта.
    const conflict=await page.evaluate(()=>{
      const data=snapshot();data.state.knownRecipes=['Зелье лечения 1.1','Зелье лечения 2.2','старый ключ'];
      data.state.recipeReferences={version:1,ids:['basic:heal:1','basic:heal:3','unknown:id']};
      data.settings.tab='brew';return data;
    });
    await page.locator('#backupFile').setInputFiles({name:'recipe-conflict.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(conflict))});
    await page.locator('#restoreDialog').waitFor({state:'visible'});
    assert.match(await page.locator('#restoreSummary').innerText(),/Требуют сверки ссылки на рецепты: 4/);
    const copy=page.waitForEvent('download');await page.locator('#restoreApply').click();await copy;
    await page.locator('#restoreDialog').waitFor({state:'hidden'});
    const imported=await page.evaluate(()=>({names:ST.knownRecipes,refs:ST.recipeReferences,known:knownRecipes()}));
    assert.deepEqual(imported.names,conflict.state.knownRecipes);
    assert.deepEqual(imported.refs,conflict.state.recipeReferences);
    assert.deepEqual(imported.known,['Зелье лечения 1.1','старый ключ']);
    await page.locator('[data-tab="brew"]').click();
    await page.locator('#avMode').selectOption('all');
    await page.locator('#avRecipe').selectOption('Зелье лечения 2.2');
    assert.match(await page.locator('#recipeReview').innerText(),/Зелье лечения 2.2/);
    await page.locator('#avKnown').check();
    const resolved=await page.evaluate(()=>({refs:ST.recipeReferences,info:recipeReferences.inspect(ST)}));
    assert.ok(resolved.refs.ids.includes('basic:heal:2'));
    assert.ok(resolved.refs.ids.includes('basic:heal:3'));
    assert.ok(resolved.refs.ids.includes('unknown:id'));
    assert.deepEqual(resolved.info.conflicts,['Зелье лечения 3.3']);
    await page.reload();await page.waitForFunction(()=>JDB&&ST.mat);
    assert.deepEqual(await page.evaluate(()=>recipeReferences.inspect(ST).conflicts),['Зелье лечения 3.3']);
    console.log('PASS recipe conflict import: original fields, no automatic learning, targeted confirmation, reload');
    assert.deepEqual(errors, []);
    console.log('PASS: session 19 brewing results, resource use, mastery and undo');
    // Отдельный чистый контекст: проверяем импорт частичного снимка сессии 20.
    const session20 = await browser.newContext({acceptDownloads:true});
    try {
      const current = await session20.newPage();
      await current.goto(base+'/'+encodeURIComponent('Помощник варки.html'));
      await current.waitForFunction(()=>JDB&&ST.mat);
      await current.locator('#backupFile').setInputFiles(path.resolve(__dirname, '../../Источники/Сохранения/alcemy-save-2026-12-06-session20-long-rest.json'));
      await current.locator('#restoreDialog').waitFor({state:'visible'});
      const download = current.waitForEvent('download');
      await current.locator('#restoreApply').click();await download;
      await current.locator('#restoreDialog').waitFor({state:'hidden'});
      const resources = await current.evaluate(()=>({
        gold:ST.mat.gold, poison:ST.mat.herbs.find(h=>h.k==='poison'&&h.l===3).q,
        sacs:ST.mat.ess.filter(e=>e.id.startsWith('session20-')).reduce((n,e)=>n+e.q,0),
        raw:ST.mat.ess.filter(e=>e.id.startsWith('session20-')).every(e=>e.st==='fresh'),
        talis:ST.bag.filter(b=>b.n==='Кинетический рывок'&&b.who==='p1').reduce((n,b)=>n+b.q,0),
        faenon:ST.bag.filter(b=>b.n==='Кинетический рывок'&&b.who==='pF').reduce((n,b)=>n+b.q,0),
        sp:ST.talis.sp+ST.talis.meta,
        kit:ST.mat.other.find(o=>o.n==='Набор для консервации влажных трофеев').q,
        tubes:ST.mat.other.find(o=>o.n==='Пустая пробирка').q,
        time:ST.T
      }));
      assert.deepEqual(resources,{gold:172.28,poison:10,sacs:4,raw:true,talis:1,faenon:1,sp:7,kit:1,tubes:3,time:9000});
      console.log('PASS: session 20 after-rest snapshot import, resources, raw trophies and transfer');
    } finally {await session20.close();}

  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
