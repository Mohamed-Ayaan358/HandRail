// Collect pictures that already have a good description, so a model's description can be compared with it.
// Visits public homepages only, follows robots.txt, clicks nothing.
// node pilot/browser/pictures.mjs --out .local/picture-test --target 100
// Running it again continues until there are enough pictures.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';
import robotsParser from 'robots-parser';

const args = process.argv.slice(2), arg = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const out = arg('--out', '.local/picture-test'), target = Number(arg('--target', '100')), perHost = Number(arg('--per-host', '3'));
const fromRank = Number(arg('--from-rank', '1')), only = arg('--urls', ''), executablePath = arg('--chrome', undefined);
const UA = 'HandRailTrainingCollector/0.3';
const ADULT = /porn|xxx|sex|xvid|xnxx|hamster|hentai|nude|cam4|chaturbate|onlyfans|stripchat|erotic|escort|casino|bet\d|betting/i;
mkdirSync(`${out}/pictures`, { recursive: true });

const host = u => new URL(u).hostname.replace(/^www\./, '');
const lines = f => existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean) : [];
const records = lines(`${out}/pictures.jsonl`).map(l => JSON.parse(l));
const attempts = existsSync(`${out}/collection.json`) ? JSON.parse(readFileSync(`${out}/collection.json`, 'utf8')).attempts.filter(a => !/site timeout/.test(a.error || '')) : [];
const tried = new Set(attempts.map(a => host(a.url)));
// Sites that opened in earlier collections come first. Much of the ranking is servers without a real page.
const known = ['.local/browser-test', '.local/fresh-test', '.local/training-v2', 'pilot/data'].flatMap(d => lines(`${d}/corpus.jsonl`)).map(l => new URL(JSON.parse(l).source.url).origin + '/');
const ranked = only ? [] : lines('pilot/data/tranco.csv').slice(fromRank - 1, fromRank + 1999).map(l => `https://${l.split(',')[1].trim()}/`);
const seen = new Set(), urls = (only ? only.split(',') : [...known, ...ranked]).filter(u => {
  const h = only ? u : host(u);
  return !ADULT.test(h) && !tried.has(h) && !seen.has(h) && seen.add(h);
});

async function allowed(url) {
  if (only) return true;
  const at = new URL('/robots.txt', url).href;
  const r = await fetch(at, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
  if (r.status === 404) return true;
  if (!r.ok) throw Error(`robots HTTP ${r.status}`);
  return robotsParser(at, (await r.text()).slice(0, 300000)).isAllowed(url, UA) !== false;
}

// Runs inside the page. Marks up to `limit` pictures and returns their description and the text around them.
function find({ limit, adult }) {
  if (document.querySelector('meta[name="rating" i][content*="adult" i],meta[content*="RTA-5042"]') || new RegExp(adult, 'i').test(document.title)) return null;
  const clean = s => (s || '').replace(/\s+/g, ' ').trim(), words = s => clean(s).toLowerCase().match(/\p{L}{3,}/gu) || [];
  const lang = (document.documentElement.lang || '').slice(0, 2).toLowerCase(), items = [];
  if (lang !== 'en') return [];
  for (const img of document.images) {
    const alt = clean(img.alt), r = img.getBoundingClientRect();
    if (words(alt).length < 4 || alt.length > 200 || /[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(alt) || /\.(jpe?g|png|webp|gif|svg)|\blogo\b|\bicon\b|^(image|photo|picture)$/i.test(alt)) continue;
    if (r.width < 120 || r.height < 90 || r.width > 1280 || r.height > 900 || !img.complete || !img.naturalWidth || !img.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    // Text around the picture: its caption, its link or card, and the heading before it.
    let box = img.parentElement;
    while (box.parentElement && box.parentElement !== document.body && clean(box.innerText).length < 20 && box.parentElement.querySelectorAll('img').length < 4) box = box.parentElement;
    const nearby = clean(box.innerText).slice(0, 300);
    const heading = clean([...document.querySelectorAll('h1,h2,h3')].filter(h => h.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_FOLLOWING).pop()?.innerText).slice(0, 150);
    // Skip descriptions that only repeat the text next to them. They say nothing about the picture.
    const around = new Set(words(`${nearby} ${heading} ${document.title}`)), own = words(alt);
    if (own.filter(w => around.has(w)).length / own.length > .6 || items.some(i => i.reference === alt)) continue;
    img.setAttribute('data-handrail-picture', items.length);
    items.push({ reference: alt, context: { title: clean(document.title).slice(0, 150), heading, nearby } });
    if (items.length >= limit) break;
  }
  return items;
}

const start = () => chromium.launch({ ...(executablePath ? { executablePath } : { channel: 'chrome' }), args: ['--mute-audio'] });
let browser = await start();
const agent = `${(await (await browser.newPage()).evaluate(() => navigator.userAgent)).replace('Headless', '')} ${UA}`;
// Chrome can freeze after many sites, so replace it regularly. Don't wait long for a frozen one to close.
async function restart() {
  await Promise.race([browser.close().catch(() => {}), new Promise(done => setTimeout(done, 5000))]);
  browser = await start();
}
const save = () => {
  writeFileSync(`${out}/pictures.jsonl`, records.map(r => JSON.stringify(r) + '\n').join(''));
  writeFileSync(`${out}/collection.json`, JSON.stringify({ target, per_host: perHost, from_rank: fromRank, records: records.length, attempts }, null, 2));
};

async function visit(url) {
  if (!await allowed(url)) throw Error('robots disallow');
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, userAgent: agent, acceptDownloads: false, serviceWorkers: 'block' });
  context.setDefaultTimeout(8000);
  try {
    const page = await context.newPage();
    page.on('dialog', d => d.dismiss().catch(() => {}));
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    if (response && !response.ok()) throw Error(`HTTP ${response.status()}`);
    if (!only && host(page.url()) !== host(url) && (ADULT.test(page.url()) || records.some(r => host(r.url) === host(page.url())) || !await allowed(page.url()))) throw Error('redirected elsewhere');
    await page.waitForLoadState('load', { timeout: 8000 }).catch(() => {});
    await page.mouse.wheel(0, 1500);
    await page.waitForTimeout(2000);
    const items = await page.evaluate(find, { limit: perHost * 3, adult: ADULT.source });
    if (!items) throw Error('adult site');
    const rows = [];
    for (const [n, item] of items.entries()) {
      if (rows.length >= perHost) break;
      const id = createHash('sha256').update(`${page.url()}\n${item.reference}`).digest('hex').slice(0, 16), file = `pictures/${id}.jpg`;
      try {
        const img = page.locator(`[data-handrail-picture="${n}"]`);
        await img.scrollIntoViewIfNeeded({ timeout: 2000 });
        await page.waitForTimeout(400);
        const clip = await img.evaluate(e => {
          const r = e.getBoundingClientRect();
          // Skip pictures covered by something else, such as a cookie banner.
          const clear = [[.5, .5], [.2, .2], [.8, .8], [.2, .8], [.8, .2]].every(([x, y]) => { const t = document.elementFromPoint(r.x + r.width * x, r.y + r.height * y); return t && (t === e || t.contains(e) || e.parentElement.contains(t)); });
          return clear && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
        });
        if (!clip) continue;
        await page.screenshot({ path: `${out}/${file}`, type: 'jpeg', quality: 85, clip, animations: 'disabled', timeout: 5000 });
        rows.push({ id, url: page.url(), picture: file, ...item });
      } catch { /* the picture moved or vanished */ }
    }
    if (!rows.length) throw Error('no described pictures');
    return rows;
  } finally { await context.close().catch(() => {}); }
}

for (let i = 0; i < urls.length && records.length < target; i += 4) {
  let slow = 0;
  await Promise.all(urls.slice(i, i + 4).map(async url => {
    let clock;
    try {
      const timer = new Promise((_, no) => { clock = setTimeout(() => no(Error('site timeout')), 45000); });
      const rows = await Promise.race([visit(url), timer]);
      for (const row of rows) if (records.length < target && !records.some(r => r.id === row.id)) records.push(row);
      attempts.push({ url, pictures: rows.length });
    } catch (e) {
      if (/site timeout|has been closed/.test(String(e))) slow++;
      attempts.push({ url, error: String(e).split('\n')[0].slice(0, 160) });
    } finally { clearTimeout(clock); }
  }));
  save();
  console.log(`${records.length}/${target} pictures; ${attempts.length} sites tried`);
  if (slow > 1 || i % 40 === 36) await restart();
}
await Promise.race([browser.close().catch(() => {}), new Promise(done => setTimeout(done, 5000))]);
console.log(`Finished: ${records.length} pictures from ${new Set(records.map(r => host(r.url))).size} sites.`);
process.exit(0);
