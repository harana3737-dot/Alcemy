// Повтор трёх подтверждённых результатов варки через форму журнала.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

const base = process.env.ALCEMY_URL || 'http://127.0.0.1:8770';
const save = path.resolve(__dirname, '../../Источники/Сохранения/alcemy-save-2026-11-29-session19-material-history.json');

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
        empty:recipeReferences.read(explicitEmpty),
        idsOnly:recipeReferences.read({recipeReferences:{version:1,ids:['basic:heal:3']}})};
    });
    assert.deepEqual(recipeLinks.saved,{version:1,ids:['basic:heal:1','formula:elixir:mind:2','formula:elixir:motion:2']});
    assert.deepEqual(recipeLinks.legacy,['Зелье лечения 1.1','Эликсир Разума · обычная','Эликсир Движения · обычная']);
    assert.deepEqual(recipeLinks.older,{knownRecipes:['Зелье лечения 3.3','Рецепт из старой записи'],
      recipeReferences:{version:1,ids:['basic:heal:3']}});
    assert.deepEqual(recipeLinks.empty,[]);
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
      const row=[...$('bag').querySelectorAll('.bagi')].find(x=>x.textContent.includes('Передача'));
      const owner=row.querySelector('.give');
      owner.value='pF';owner.onchange();
      const rows=ST.bag.filter(b=>b.who==='pF'&&b.note==='Передача');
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
    const legacy = await page.evaluate(() => {
      const state=snapshot(),effect=state.state.ent.find(e=>e.n==='Паук');
      delete effect.card_id;delete effect.card_ref_version;
      state.state.plan={title:'',expect:'',items:[{id:'plan-ref',n:'Паук',who:'p1',q:1,price:17,hours:3}]};
      const card=D.find(c=>c.k==='eff'&&c.l===6);
      const project={id:'volume-ref',kind:'elixir',n:card.n,l:card.l,dc:18,volume:90,prog:29,marks:1,hitch:0,def:0,t0:ST.T,last:ST.T,log:[]};
      state.state.vol=[project,{...project,id:'ink-ref',kind:'ink',n:'Чернила VI'}];
      state.plans.combo={who:'p1',catalog:true,items:[{n:'Паук',q:1,variant:0}]};
      return {state,cardId:card.id,effect};
    });
    await page.locator('#backupFile').setInputFiles({name:'legacy-refs.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy.state))});
    const beforeRestore=page.waitForEvent('download');
    await page.locator('#restoreApply').click();
    await beforeRestore;
    await page.locator('#restoreDialog').waitFor({state:'hidden'});
    const links=await page.evaluate(()=>({
      effect:ST.ent.find(e=>e.n==='Паук'),plan:ST.plan.items[0],project:ST.vol[0],ink:ST.vol[1],
      combo:COMBO.items[0],
    }));
    assert.deepEqual(links.effect,{...legacy.effect,card_id:'e037',card_ref_version:1});
    assert.deepEqual(links.plan,{...legacy.state.state.plan.items[0],card_id:'e037',card_ref_version:1});
    assert.deepEqual(links.project,{...legacy.state.state.vol[0],card_id:legacy.cardId,card_ref_version:1});
    assert.deepEqual(links.ink,legacy.state.state.vol[1]);
    assert.deepEqual(links.combo,{...legacy.state.plans.combo.items[0],card_id:'e037',card_ref_version:1});
    assert.deepEqual(errors, []);
    console.log('PASS: session 19 brewing results, resource use, mastery and undo');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
