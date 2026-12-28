import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axe = require.resolve('axe-core/axe.min.js');
const root = fileURLToPath(new URL('../', import.meta.url));
const qa = process.env.DIELNA_QA || tmpdir();
const folder = await mkdtemp(join(qa, 'dielna-test-'));
const args = ['--no-browser', '--data-dir', folder];
const executable = process.env.DIELNA_EXE;
const python = process.env.DIELNA_PYTHON || 'python';
const child = spawn(executable || python, executable ? args : ['-B','server.py', ...args], {
  cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
});
const exited = once(child, 'exit');
const lines = createInterface({input: child.stdout});
let base, browser, audits = 0;
const errors = [], external = [];
const width = async (page, n) => page.setViewportSize({ width:n, height: n < 800 ? 810 : 940 });
const ready = async page => {
  await page.locator('body[data-ready="true"]').waitFor();
  await page.evaluate(() => document.fonts.ready);
};
const enter = (page, selector) => page.locator(selector).press('Enter');
const read = (page, selector) => page.locator(selector).innerText();
async function audit(page) {
  const report = await page.evaluate(async () => {
    const rules = await window.axe.run(document, {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
    const ids = [...document.querySelectorAll('[id]')].map(e => e.id);
    return {
      violations: rules.violations.map(v => [v.id,v.nodes[0].target]),
      overflow: [document.documentElement, ...document.querySelectorAll('dialog[open]')]
        .some(el => el.scrollWidth > el.clientWidth + 1),
      ids: ids.length === new Set(ids).size,
    };
  });
  assert.deepEqual(report, {violations: [], overflow: false, ids: true});
  audits++;
}
async function shot(page, name) {
  if (!process.env.DIELNA_QA) return;
  await page.screenshot({path:join(folder,name+'.png'),fullPage:true,animations:'disabled'});
}
async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), enter(page, selector)]);
  const stream = await file.createReadStream();
  const parts = [];
  for await (const chunk of stream) parts.push(chunk);
  return Buffer.concat(parts);
}
async function input(page, name, value) {
  await page.locator('[name='+name+']').first().fill(value);
}
async function submit(page) {
  await enter(page, '#save');
  await page.locator('#edit').waitFor({state:'hidden'});
}
async function advance(page) {
  const response = page.waitForResponse(r => r.url().endsWith('/api/jobs') && r.request().method()==='POST');
  await enter(page,'#next');
  if (await page.locator('#handover-complete').count()) {
    assert.ok(await page.isDisabled('#handover-complete'));
    for (const box of await page.locator('.check-row input').all()) await box.check();
    await enter(page,'#handover-complete');
  }
  await enter(page,'#ok');
  assert.equal((await response).status(),200);
  await page.waitForFunction(()=>!document.querySelector('#save').disabled);
}
async function stop() {
  const response = await fetch(base+'api/quit', {
    method:'POST', headers:{Origin:new URL(base).origin,'Content-Type':'application/json'},
    body:JSON.stringify({close:true}),
  });
  assert.equal(response.status,200);
}
try {
  const [first] = await once(lines, 'line');
  const found = /^Dielna +([a-z0-9.:/]+)$/.exec(first);
  assert.match(found?.[1] || '', /^http:\/\/127\.0\.0\.1:\d+\/$/);
  base = found[1];
  browser = await chromium.launch({
    channel:process.env.CHANNEL || 'msedge',
    args:['--disable-gpu','--disable-accelerated-video-decode','--disable-accelerated-video-encode','--disable-background-networking'],
  });
  const context = await browser.newContext({locale:'sk-SK', viewport:{width:1366,height:940}});
  await context.addInitScript({path:axe});
  // Suppress OS print dialogs. The application still prepares the real sheet.
  await context.addInitScript(() => { window.print = () => {}; });
  context.on('page', p => {
    p.setDefaultTimeout(9000);
    p.on('pageerror', e => errors.push(e.message));
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(base).origin) {
      external.push(url.origin);
      return route.abort();
    }
    const prefix = '/play/dielna/';
    if (url.pathname.startsWith(prefix)) {
      const file = url.pathname.substring(prefix.length) || 'index.html';
      assert.match(file, /^(fonts\/)?[a-zA-Z0-9-]+\.[a-z0-9]+$/);
      return route.fulfill({ path:join(root,'web',file) });
    }
    return route.continue();
  });
  const a = await context.newPage();
  const b = await context.newPage();
  await a.goto(base + '?lang=sk');
  await ready(a);
  assert.equal(await a.locator('#list button').count(),0);
  await audit(a);
  await shot(a,'empty');
  await enter(a,'#new');
  await enter(a,'#save');
  await audit(a);
  assert.ok(await a.locator('#errors button').count() >= 4);
  await input(a,'title','Ľavá časť vitríny');
  await input(a,'client','Vzorový ateliér');
  await input(a,'supplier','Dielňa č. 7');
  await input(a,'name','Lišta');
  await input(a,'qty','1,50');
  await input(a,'price','1.99');
  await a.fill('#discount','7');
  assert.equal((await read(a,'#total')).replace(/\s/g,''),'2,78€');
  await submit(a);
  assert.equal(await a.locator('#list button').count(),1);
  await b.goto(base+'?lang=en');
  await ready(b);
  await width(b,375);
  await enter(a,'#detail .actions button:first-child');
  await input(a,'qty','2');
  await submit(a);
  await enter(b,'#quote');
  await b.locator('#notice').waitFor();
  assert.match(await read(b,'#notice'),/Refresh/);
  await enter(b,'#detail .actions button:first-child');
  await input(b,'title','Second copy');
  await enter(b,'#save');
  await b.locator('#keep-copy').waitFor();
  await audit(b);
  assert.equal(await b.inputValue('[name=title]'),'Second copy');
  await enter(b,'#keep-copy');
  await enter(b,'#ok');
  await b.locator('#edit').waitFor({state:'hidden'});
  await b.reload();
  await ready(b);
  assert.equal(await b.locator('#quick option').count(),2);
  await b.selectOption('#quick','2');
  assert.match(await read(b,'#detail h2'), /Second copy/);
  await advance(a);
  await advance(b);
  await a.reload();
  await ready(a);
  await audit(a);
  await shot(a,'saved');
  const pdf = await download(a,'#quote');
  assert.equal(pdf.subarray(0,4).toString(),'%PDF');
  if (process.env.DIELNA_QA) await writeFile(join(folder,'quote.pdf'),pdf,{flag:'wx'});
  await enter(a,'#prepare');
  await audit(a);
  assert.match(await read(a,'#prep-lines'),/3,5/);
  const csv = (await download(a,'#prep-csv')).toString('utf8');
  assert.match(csv,/items;Lišta;ks;3,50;/);
  assert.doesNotMatch(csv,/ateliér|vitríny|Second copy/);
  await advance(b);
  const stalePrint = a.waitForResponse(r => r.url().endsWith('/api/check'));
  await enter(a,'#prep-print');
  assert.equal((await stalePrint).status(),409);
  await a.locator('#prep-error:not(:empty)').waitFor();
  assert.equal(await a.locator('#paper').count(),0);
  const staleExport = a.waitForResponse(r => r.url().endsWith('/api/preparation.csv'));
  await enter(a,'#prep-csv');
  assert.equal((await staleExport).status(),409);
  await a.locator('#prep-error:not(:empty)').waitFor();
  await a.keyboard.press('Escape');
  assert.equal(await a.evaluate(()=>document.activeElement.id),'prepare');
  await advance(b);
  await advance(b);
  assert.equal(await b.locator('#next').count(),0);
  const full = (await download(b,'#export')).toString('utf8');
  assert.match(full,/;paid;278/);
  assert.match(full,/;approved;370/);
  const saved = await (await fetch(base+'api/jobs')).json();
  assert.equal(saved.length,2);
  assert.equal(saved[0].title,'Ľavá časť vitríny');
  assert.equal(saved[1].events.length,5);
  console.log('ok - local quotes, stale PDF, stale edit, explicit copy, aggregate CSV, payment and revision history');
  await a.reload();
  await ready(a);
  await a.focus('#tab-quote');
  await a.keyboard.press('ArrowRight');
  assert.equal(await a.evaluate(()=>document.activeElement.id),'tab-versions');
  assert.equal(await a.getAttribute('#tab-versions','aria-selected'),'true');
  await audit(a);
  assert.match((await read(a,'#rev-delta')).replace(/\s/g,''),/\+0,92€/);
  await a.selectOption('#rev-from','2');
  assert.match((await read(a,'#rev-delta')).replace(/\s/g,''),/0,00€/);
  await a.keyboard.press('Tab');
  await enter(a,'#fork');
  assert.ok(await a.locator('[name=client]').evaluate(el=>el.readOnly));
  assert.ok(await a.locator('[name=supplier]').evaluate(el=>el.readOnly));
  await input(a,'title','Vitrína B');
  await input(a,'qty','3');
  await a.fill('#discount','10');
  assert.match((await read(a,'#variant-price')).replace(/\s/g,''),/\+1,67€/);
  await submit(a);
  assert.equal(await a.inputValue('#compare-with'),'3');
  assert.match((await read(a,'#net-delta')).replace(/\s/g,''),/\+1,67€/);
  const forked = await (await fetch(base+'api/jobs')).json();
  assert.equal(forked.length,3);
  assert.deepEqual(forked.find(j=>j.id===1),saved[0]);
  assert.deepEqual(forked.find(j=>j.id===2),saved[1]);
  assert.equal(forked.find(j=>j.id===3).revision,1);
  await a.check('#changed-only');
  assert.equal(await a.locator('.diff .edited').count(),1);
  await enter(a,'#comparison-print');
  await a.locator('#paper').waitFor({state:'attached'});
  assert.match(await a.locator('#paper').textContent(),/Vitrína B/);
  await a.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await enter(a,'#open-variant');
  assert.match(await read(a,'#detail h2'), /Vitrína B/);
  assert.match((await read(a,'#net-delta')).replace(/\s/g,''),/−1,67€/);
  await a.keyboard.press('End');
  assert.equal(await a.evaluate(()=>document.activeElement.id),'tab-handover');
  assert.equal(await a.locator('#sheet-kind').count(),0);
  await a.keyboard.press('Home');
  await advance(a);
  await enter(a,'#tab-handover');
  assert.equal(await a.inputValue('#sheet-kind'),'work');
  assert.ok(await a.isDisabled('#sheet-kind'));
  await a.check('.check-row input');
  const work = await download(a,'#sheet-print');
  assert.equal(work.subarray(0,4).toString(),'%PDF');
  await enter(a,'#tab-quote');
  await advance(a);
  await enter(a,'#next');
  assert.ok(await a.isDisabled('#handover-complete'));
  assert.equal(await a.inputValue('#sheet-kind'),'handover');
  await a.check('.check-row input');
  await enter(a,'#tab-versions');
  await enter(a,'#tab-handover');
  assert.ok(await a.isChecked('.check-row input'));
  const handover = await download(a,'#sheet-print');
  assert.equal(handover.subarray(0,4).toString(),'%PDF');
  if (process.env.DIELNA_QA) {
    await writeFile(join(folder,'work.pdf'),work,{flag:'wx'});
    await writeFile(join(folder,'handover.pdf'),handover,{flag:'wx'});
  }
  await b.reload();
  await ready(b);
  await b.selectOption('#quick','3');
  await enter(b,'#tab-versions');
  await enter(b,'#fork');
  await input(b,'title','Uncommitted choice');
  await enter(a,'#handover-complete');
  await enter(a,'#ok');
  await a.locator('#tab-quote[aria-selected="true"]').waitFor();
  await enter(b,'#save');
  await b.locator('#keep-copy').waitFor();
  assert.equal(await b.inputValue('[name=title]'),'Uncommitted choice');
  assert.equal((await (await fetch(base+'api/jobs')).json()).length,3);
  await b.keyboard.press('Escape');
  await enter(b,'#ok');
  await enter(b,'#comparison-print');
  await b.locator('.warning:not(:empty)').waitFor();
  assert.match(await read(b,'.warning'),/Refresh/);
  assert.equal(await b.locator('#paper').count(),0);
  await enter(b,'#tab-handover');
  await enter(b,'#sheet-print');
  await b.locator('.warning:not(:empty)').waitFor();
  assert.match(await read(b,'.warning'),/Refresh/);
  await b.check('.check-row input');
  const staleHandover = b.waitForResponse(r => r.url().endsWith('/api/jobs') && r.request().method()==='POST');
  await enter(b,'#handover-complete');
  await enter(b,'#ok');
  assert.equal((await staleHandover).status(),409);
  await enter(b,'#refresh');
  await b.locator('.check-row').waitFor();
  await b.locator('#handover-complete').waitFor({state:'detached'});
  assert.equal(await b.locator('.check-row input').count(),0);
  await audit(b);
  for (const kind of ['work','handover','quote']) {
    if (kind==='quote') await enter(b,'#tab-quote');
    else await b.selectOption('#sheet-kind',kind);
    const file = await download(b,kind==='quote'?'#quote':'#sheet-print');
    assert.equal(file.subarray(0,4).toString(),'%PDF');
    if (process.env.DIELNA_QA) await writeFile(join(folder,kind+'-en.pdf'),file,{flag:'wx'});
  }
  console.log('ok - source-preserving variants, integer deltas, revision guards, handover, six PDF routes');
  const demo = await context.newPage();
  const leaked = [];
  demo.on('request',req => {
    const url = new URL(req.url());
    if (req.method()!=='GET'||url.pathname.startsWith('/api/')) leaked.push(url.pathname);
  });
  for (const [lang, w] of [['sk',1366],['en',375],['sk',288],['en',790]]) {
    await width(demo,w);
    await demo.goto(base+'play/dielna/?lang='+lang);
    await ready(demo);
    await audit(demo);
    await enter(demo,'#tab-versions');
    await audit(demo);
    assert.equal(await demo.inputValue('#compare-with'),'6');
    assert.equal(await demo.locator('.diff .added').count(),2);
    assert.equal(await demo.locator('.diff .removed').count(),1);
    assert.equal(await demo.locator('.diff .edited').count(),1);
    assert.equal(await demo.locator('.diff .same').count(),1);
    assert.match((await read(demo,'#net-delta')).replace(/\s/g,''),lang==='en'?/−€58\.19/:/−58,19€/);
    await demo.check('#changed-only');
    assert.equal(await demo.locator('.diff .same').count(),0);
    await enter(demo,'#comparison-print');
    assert.equal(await demo.locator('#paper .same').count(),1);
    await demo.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
    await enter(demo,'#tab-handover');
    await audit(demo);
    await demo.check('.check-row:first-child input');
    await enter(demo,'#sheet-print');
    assert.equal(await demo.locator('#paper .tick-box').count(),3);
    const printText = await demo.locator('#paper').textContent();
    assert.match(printText,/✓/);
    assert.doesNotMatch(printText,/Ateliér|Atelier|€|Jaseň|Ash Workshop|Local delivery|dovoz/);
    await demo.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
    await enter(demo,'#tab-quote');
    await enter(demo,'#show-week');
    assert.equal(await demo.locator('#quick option').count(),2);
    await enter(demo,'#prepare');
    await enter(demo,'#sel-none');
    assert.ok(await demo.isDisabled('#prep-csv'));
    await enter(demo,'#sel-all');
    await audit(demo);
    await demo.keyboard.press('Escape');
    await enter(demo,'#duplicate');
    assert.equal(await demo.inputValue('[name=client]'),'');
    assert.equal(await demo.inputValue('#discount'),'0');
    await input(demo,'title','Scratch');
    await demo.selectOption('#reuse',{index:1});
    await audit(demo);
    await demo.keyboard.press('Escape');
    await demo.locator('#confirm[open]').waitFor();
    await demo.keyboard.press('Escape');
    assert.equal(await demo.inputValue('[name=title]'),'Scratch');
    await demo.keyboard.press('Escape');
    await enter(demo,'#ok');
    assert.ok(await demo.isHidden('#edit'));
    if(lang==='sk') {
      await demo.fill('#search','skArovka');
      assert.equal(await demo.locator('#quick option').count(),1);
    }
  }
  await enter(demo,'#show-all');
  await enter(demo,'#tab-versions');
  await enter(demo,'#fork');
  assert.ok(await demo.isDisabled('[name=client]'));
  await input(demo,'title','Draft B');
  await input(demo,'qty','2.50');
  await submit(demo);
  assert.equal(await demo.locator('#quick option').count(),7);
  assert.equal(await demo.inputValue('#compare-with'),'7');
  assert.match(await read(demo,'#detail h2'), /Built-in bookcase/);
  await enter(demo,'#open-variant');
  assert.equal(await read(demo,'#detail h2'),'Draft B');
  await enter(demo,'#tab-quote');
  await enter(demo,'#next'); await enter(demo,'#ok');
  await enter(demo,'#next'); await enter(demo,'#ok');
  await enter(demo,'#next');
  for(const box of await demo.locator('.check-row input').all()) await box.check();
  await enter(demo,'#sheet-print');
  const handoverText = await demo.locator('#paper').textContent();
  assert.match(handoverText,/North Atelier/);
  assert.match(handoverText,/Ash Workshop/);
  assert.doesNotMatch(handoverText,/€|Local delivery/);
  assert.equal(await demo.locator('#paper .paper-sign span').count(),3);
  await demo.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await enter(demo,'#handover-complete');
  await enter(demo,'#ok');
  await demo.reload();
  await ready(demo);
  assert.equal(await demo.locator('#quick option').count(),7);
  assert.match(await demo.locator('#quick option[value="7"]').innerText(),/Done/);
  await enter(demo,'#quit');
  await enter(demo,'#ok');
  assert.equal(await demo.locator('#quick option').count(),6);
  await enter(demo,'#language');
  await demo.waitForURL(/lang=sk/);
  await ready(demo);
  assert.equal(await demo.locator('html').getAttribute('lang'),'sk');
  assert.deepEqual(leaked,[]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  console.log('ok - bilingual private demo, preparation, filters, keyboard recovery, '+audits+' axe checks, '+browser.version());
  console.log('QA folder '+folder);
} finally {
  await browser?.close();
  if (base && child.exitCode===null) await stop();
  lines.close();
  assert.equal((await exited)[0],0);
}
