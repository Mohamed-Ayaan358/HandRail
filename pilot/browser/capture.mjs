// Collect controls as they look in a real browser. Visits public homepages only, follows robots.txt, clicks nothing.
// node pilot/browser/capture.mjs --out .local/browser-test --from-rank 851 --target 400
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';
import robotsParser from 'robots-parser';
import { scan } from './scan.js';

const args = process.argv.slice(2), arg = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const out = arg('--out', '.local/browser-test'), target = Number(arg('--target', '400')), perHost = Number(arg('--per-host', '5'));
const fromRank = Number(arg('--from-rank', '851')), only = arg('--urls', ''), executablePath = arg('--chrome', undefined);
const UA = 'HandRailTrainingCollector/0.3';
if (existsSync(`${out}/corpus.jsonl`)) throw Error(`${out} already has data; choose another --out.`);
mkdirSync(`${out}/pictures`, { recursive: true });

const hash = s => createHash('sha256').update(s).digest('hex');
const host = u => new URL(u).hostname.replace(/^www\./, '');
const used = new Set();
for (const f of ['pilot/data/corpus.jsonl', '.local/training-v2/corpus.jsonl', '.local/fresh-test/corpus.jsonl'])
  if (existsSync(f)) for (const l of readFileSync(f, 'utf8').trim().split('\n')) used.add(host(JSON.parse(l).source.url));
const urls = only ? only.split(',') : readFileSync('pilot/data/tranco.csv', 'utf8').trim().split('\n').slice(fromRank - 1, fromRank + 999)
  .map(s => s.split(',')[1].trim()).filter(d => !used.has(d)).map(d => `https://${d}/`);

async function allowed(url) {
  if (only) return true;
  const at = new URL('/robots.txt', url).href;
  const r = await fetch(at, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
  if (r.status === 404) return true;
  if (!r.ok) throw Error(`robots HTTP ${r.status}`);
  return robotsParser(at, (await r.text()).slice(0, 300000)).isAllowed(url, UA) !== false;
}

const browser = await chromium.launch({ ...(executablePath ? { executablePath } : { channel: 'chrome' }), args: ['--enable-blink-features=ComputedAccessibilityInfo', '--mute-audio'] });
const agent = `${(await (await browser.newPage()).evaluate(() => navigator.userAgent)).replace('Headless', '')} ${UA}`;
const records = [], attempts = [];
let accepted = 0;
const save = () => {
  writeFileSync(`${out}/corpus.jsonl`, records.map(r => JSON.stringify(r)).join('\n') + (records.length ? '\n' : ''));
  writeFileSync(`${out}/collection.json`, JSON.stringify({ target, per_host: perHost, from_rank: fromRank, records: records.length, accepted, attempts }, null, 2));
};

async function visit(url) {
  if (!await allowed(url)) throw Error('robots disallow');
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, userAgent: agent, acceptDownloads: false, serviceWorkers: 'block' });
  context.setDefaultTimeout(8000);
  try {
    const page = await context.newPage();
    page.on('dialog', d => d.dismiss().catch(() => {}));
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    if (response && !response.ok()) throw Error(`HTTP ${response.status()}`);
    if (!only && host(page.url()) !== host(url)) throw Error('cross-domain redirect');
    await page.waitForLoadState('load', { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(2000);
    const { counts, items } = await page.evaluate(scan, { limit: perHost });
    if (!items.length) throw Error(`no eligible controls (${counts.visible} visible)`);
    const rows = [];
    for (const [n, item] of items.entries()) {
      const id = hash(`browser\n${page.url()}\n${item.input.html}`).slice(0, 20), row = { id, source: { url: page.url(), captured_at: new Date().toISOString(), synthetic: false }, ...item };
      const { width, height } = item.input.rendered;
      if (width <= 240 && height <= 160) try {
        const el = page.locator(`[data-handrail-pilot="${n}"]`);
        await el.scrollIntoViewIfNeeded({ timeout: 2000 });
        // Skip the picture when something else, such as a cookie banner, covers the control.
        const box = await el.evaluate(e => {
          const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return top && (e.contains(top) || top.contains(e)) ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
        });
        if (box) { await page.screenshot({ path: `${out}/pictures/${id}.png`, clip: box, animations: 'disabled', timeout: 5000 }); row.picture = `pictures/${id}.png`; }
      } catch { /* the control moved or vanished; keep the record without a picture */ }
      rows.push(row);
    }
    return { rows, counts };
  } finally { await context.close().catch(() => {}); }
}

for (let i = 0; i < urls.length && records.length < target; i += 4) {
  await Promise.all(urls.slice(i, i + 4).map(async url => {
    try {
      const timer = new Promise((_, no) => setTimeout(() => no(Error('site timeout')), 60000).unref());
      const { rows, counts } = await Promise.race([visit(url), timer]);
      if (records.length < target) { records.push(...rows.slice(0, target - records.length)); accepted++; attempts.push({ url, accepted: true, ...counts }); }
    } catch (e) { attempts.push({ url, accepted: false, error: String(e).split('\n')[0].slice(0, 160) }); }
  }));
  save();
  console.log(`${records.length}/${target} controls; ${accepted} sites accepted; ${attempts.length} attempted`);
}
await browser.close();
console.log(`Complete: ${records.length} controls from ${accepted} sites; ${records.filter(r => r.picture).length} with pictures.`);
process.exit(0);
