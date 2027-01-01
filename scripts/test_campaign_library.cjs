const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.ALCEMY_URL||'http://127.0.0.1:8771';
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{
const context=await browser.newContext();const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',route=>route.abort());
await page.goto(base+'/'+encodeURIComponent('Для игрока — логи, записки и предыстория.html'));
const items=await page.evaluate(()=>JSON.parse(document.getElementById('data').textContent));
await page.evaluate(()=>{window.copied=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied.push(text);}}});});
const story=items.find(item=>item.label==='S19');
const journal=items.find(item=>item.category==='Разборы сессий' && item.source.endsWith('Сессия 19 — алхимия Талиса.md'));
const sessionPage=await context.newPage();
await sessionPage.goto(page.url()+'#S19');
const storyCard=sessionPage.locator(`[data-id="${story.id}"]`);
assert.ok(await storyCard.locator('.text').isVisible());
await storyCard.getByRole('link',{name:'Технический журнал сессии 19'}).click();
await sessionPage.locator(`[data-id="${journal.id}"].target .text`).waitFor();
assert.equal(decodeURIComponent(new URL(sessionPage.url()).hash),'#'+journal.label);
await sessionPage.close();
const vordt=items.find(item=>item.source==='Кампании/Талис/Боевые журналы/Бой с Вордтом — журнал.md');
assert.ok(vordt,'Журнал находится в архиве');
const oldVordtId=require('node:crypto').createHash('sha256').update(`Бой с Вордтом — журнал.md:${vordt.context}:${vordt.title}`).digest('hex').slice(0,12);
assert.equal(vordt.id,oldVordtId,'Перенос сохраняет адрес материала');
const vordtPage=await context.newPage();
await vordtPage.goto(page.url()+'#'+encodeURIComponent(vordt.label));
await vordtPage.locator(`[data-id="${vordt.id}"]`).getByRole('link',{name:'Сессия 14 — Вордт, баррикады и Ренгамар'}).click();
await vordtPage.locator(`[data-label="S14"].target .text`).waitFor();
assert.equal(new URL(vordtPage.url()).hash,'#S14');
await vordtPage.close();
assert.equal(await page.locator('[data-label="КВ5"]').isVisible(),false);
assert.equal(await page.locator('[data-label="РС7"]').isVisible(),false);
await page.locator('#category').selectOption('*');
for(const item of items){await page.locator(`[data-id="${item.id}"] .copy`).click();assert.equal(await page.evaluate(()=>window.copied.at(-1)),item.copy_text??item.reader_text??item.text,'Копируется выбранный текст без источников у логов');}
for(const item of items.filter(i=>i.reader_text)){
 const card=page.locator(`[data-id="${item.id}"]`);
 await card.locator('.technical summary').click();
 await card.locator('.copy-original').click();
 assert.equal(await page.evaluate(()=>window.copied.at(-1)),item.text);
 if(!item.reader_source){
  await card.locator('.copy-technical').click();
  assert.equal(await page.evaluate(()=>window.copied.at(-1)),item.technical_text);
 } else {
  assert.match(await card.locator('.technical summary').innerText(),/Исторический авторский лог/);
  assert.match(await card.locator('header .meta').innerText(),/расширенный сюжетный конспект|Сессия 0[456]\.md/i);
 }
 await card.locator('.technical summary').click();
}
for(const label of ['S04','S05','S06','S07','S08','S09','S11','S12','S13','S14','S15','S16']){
 const item=items.find(i=>i.label===label);
 assert.ok(item?.reader_source,'Утверждённый конспект '+label+' выбран для читателя');
 assert.ok(item.reader_text.startsWith('# Сессия '),'Полный литературный конспект '+label);
 assert.ok(item.copy_text.startsWith('# Сессия '));
 assert.doesNotMatch(item.copy_text,/https?:\/\/|www\.|github(?:usercontent)?\.com\/|\]\(|Примечания к источникам/i);
 assert.ok(item.reader_text.includes('Примечания к источникам'));
}
await page.locator('#category').selectOption({label:'Логи'});
await page.locator('#copyAll').click();
assert.equal(await page.evaluate(()=>window.copied.at(-1)),items.filter(i=>i.category==='Логи').map(i=>i.copy_text.replace(/\s+$/,'')).join('\n\n')+'\n');
assert.doesNotMatch(await page.evaluate(()=>window.copied.at(-1)),/https?:\/\/|github(?:usercontent)?\.com\/|\]\(/i);
await page.locator('#category').selectOption({label:'Опорные диалоги'});assert.equal(await page.locator('.material:visible').count(),6);
await page.locator('#search').fill('ФРАЗА-КОТОРОЙ-НЕТ-7193');assert.equal(await page.locator('.material:visible').count(),0);
await page.locator('#search').fill('');await page.locator('#category').selectOption('');
const settled=target=>target.waitForFunction(()=>document.getElementById('materials').getAttribute('aria-busy')==='false');
await page.locator('#search').fill('веревку');await settled(page);const warm=await page.locator('.material:visible').count();assert.ok(warm>0,'ё и е не различаются');
assert.equal(await page.locator('.material:visible details[open]').count(),warm,'найденные карточки раскрыты');assert.ok(await page.locator('.material:visible .text mark').count()>0,'совпадения подсвечены');assert.match(await page.locator('.material:visible .hits').first().innerText(),/Совпадений в тексте: \d+/);
await page.locator('#search').fill('');await settled(page);assert.equal(await page.locator('.material details[open]').count(),0,'после очистки поиска карточки свёрнуты');assert.equal(await page.locator('.text mark').count(),0);
// Частый запрос, смена фильтра и ввод посреди порции не оставляют старую подсветку.
async function checkSearch(target){
  await settled(target);
  const original=await target.locator('.text').allTextContents();
  const markup=await target.locator('.text').evaluateAll(nodes=>nodes.map(node=>node.innerHTML));
  await target.locator('#search').fill('на');await settled(target);
  assert.ok(await target.locator('.text mark').count()>1000);
  await target.evaluate(()=>{search.value='на';filter();clearTimeout(pending);highlight(fold(search.value),searchVersion);search.value='ФРАЗА-КОТОРОЙ-НЕТ-7193';filter();});
  await settled(target);assert.equal(await target.locator('.material:visible').count(),0);
  assert.equal(await target.locator('.text mark').count(),0);
  await target.locator('#search').fill('Талис');
  await target.locator('#category').selectOption({label:'Опорные диалоги'});await settled(target);
  assert.equal(await target.locator('.material[hidden] .text mark').count(),0);
  await target.locator('#search').fill('');await target.locator('#category').selectOption('');await settled(target);
  assert.deepEqual(await target.locator('.text').allTextContents(),original,'порции и отмена сохраняют исходный текст');
  assert.equal(await target.locator('.text mark').count(),0);
  assert.deepEqual(await target.locator('.text').evaluateAll(nodes=>nodes.map(node=>node.innerHTML)),markup,'очистка восстанавливает исходный DOM без лишних обёрток');
}
await checkSearch(page);
await page.locator('#category').selectOption({label:'— Дело связки Маррена Вельда'});const velds=items.filter(item=>item.context==='Дело связки Маррена Вельда');assert.equal(await page.locator('.material:visible').count(),velds.length);
await page.locator('#copyAll').click();assert.equal(await page.evaluate(()=>window.copied.at(-1)),velds.map(item=>(item.copy_text??item.reader_text??item.text).replace(/\s+$/,'')).join('\n\n')+'\n');await page.locator('#category').selectOption('');
const s13=items.find(item=>item.label==='S13');await page.locator(`[data-id="${s13.id}"] .link`).click();assert.match(await page.evaluate(()=>window.copied.at(-1)),/#S13$/);
const first=page.locator(`[data-id="${items[0].id}"] .copy`);await first.click();assert.equal(await first.innerText(),'Скопировано');await page.waitForTimeout(2300);assert.equal(await first.innerText(),'Скопировать');
const linked=await context.newPage();await linked.route('https://**/*',route=>route.abort());await linked.goto(base+'/'+encodeURIComponent('Для игрока — логи, записки и предыстория.html')+'#'+encodeURIComponent('ДМ8'));const target=items.find(item=>item.label==='ДМ8');
assert.equal(await linked.locator(`[data-id="${target.id}"] details`).evaluate(element=>element.open),true);assert.equal(await linked.locator(`[data-id="${target.id}"]`).evaluate(element=>element.classList.contains('target')),true);
assert.equal(await linked.locator(`[data-id="${target.id}"]`).evaluate(element=>{const rect=element.getBoundingClientRect();return rect.top<innerHeight&&rect.bottom>0;}),true,'ссылка прокручивает к нужной карточке');await linked.close();
await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied');}}});document.execCommand=()=>false;});
await page.locator('.copy').first().click();assert.equal(await page.locator('#manual').inputValue(),(items[0].copy_text??items[0].reader_text??items[0].text));assert.equal(await page.locator('#fallback').isVisible(),true);
assert.equal(await page.locator('#manual').evaluate(element=>element.selectionEnd-element.selectionStart),(items[0].copy_text??items[0].reader_text??items[0].text).length);
await page.locator('#close').click();
await page.evaluate(()=>{document.execCommand=()=>true;});await page.locator('.copy').first().click();assert.match(await page.locator('#status').innerText(),/Скопировано/);
for(const width of [360,1280]){await page.setViewportSize({width,height:900});if(width===360){const [field,select]=await Promise.all(['#search','#category'].map(selector=>page.locator(selector).evaluate(element=>element.getBoundingClientRect().width)));assert.equal(Math.round(field),Math.round(select),'на телефоне список во всю ширину');}await page.locator('.material details').first().locator('summary').click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.locator('.material details').first().locator('summary').click();}
await page.locator('#category').selectOption('*');
const last=page.locator('.material').last();await last.scrollIntoViewIfNeeded();await last.locator('summary').click();assert.equal(await last.locator('.text').isVisible(),true,'последний материал читается после прокрутки');await last.locator('summary').click();
await page.emulateMedia({media:'print'});assert.equal(await last.evaluate(element=>getComputedStyle(element).contentVisibility),'visible','печать не пропускает карточки вне экрана');await page.emulateMedia({media:'screen'});
const offline=await browser.newContext({javaScriptEnabled:false});const reader=await offline.newPage();await reader.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());await reader.goto(base+'/'+encodeURIComponent('Для игрока — логи, записки и предыстория.html'));assert.equal(await reader.locator('.material').count(),items.length);await reader.locator('summary').first().click();assert.equal(await reader.locator('.text').first().isVisible(),true);await offline.close();
assert.deepEqual(errors,[]);await context.close();console.log(`PASS: ${items.length} exact copies, filters, search highlight, links, copy all, clipboard denial and fallback, mobile/desktop, reading without JavaScript`);
}finally{await browser.close();}})().catch(error=>{console.error(error);process.exitCode=1});
