// Runs inside the page. Finds visible controls whose name disappears once explicit labels are removed,
// and describes them as rendered: visible text, CSS images and position.
// Needs Chrome's computedName/computedRole (--enable-blink-features=ComputedAccessibilityInfo).
export function scan({ limit = 5, seed = 42, maxCandidates = 400 } = {}) {
  const SELECTOR = 'button,a[href],input:not([type=hidden]),select,textarea,[role=button],[role=link],[role=tab],[role=switch],[role=menuitem],[role=checkbox],[role=combobox]';
  const KEEP = new Set(['id', 'class', 'name', 'type', 'role', 'href', 'src', 'data-tooltip', 'data-action', 'title', 'placeholder', 'aria-expanded',
    'aria-pressed', 'aria-checked', 'aria-haspopup', 'd', 'viewBox', 'points', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r']);
  const LABELS = ['aria-label', 'aria-labelledby', 'alt'];
  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const url = value => {
    try {
      const u = new URL(value, document.baseURI);
      if (!/^https?:$/.test(u.protocol)) return null;
      u.username = u.password = u.search = u.hash = '';
      return u.href;
    } catch { return null; }
  };
  const visible = el => {
    if (el.closest('[inert],[aria-hidden=true]') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 6 && r.height >= 6 && r.right > 0 && r.left < innerWidth && r.bottom + scrollY > 0;
  };
  // Remove explicit labels, run fn, then put them back.
  const masked = (el, fn) => {
    const saved = [];
    for (const n of [el, ...el.querySelectorAll('*')]) for (const a of LABELS) if (n.hasAttribute(a)) { saved.push([n, a, n.getAttribute(a)]); n.removeAttribute(a); }
    try { return fn(); } finally { for (const [n, a, v] of saved) n.setAttribute(a, v); }
  };
  const markup = el => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('script,style,template,noscript').forEach(n => n.remove());
    for (const n of [copy, ...copy.querySelectorAll('*')]) for (const a of [...n.attributes]) {
      if (!KEEP.has(a.name)) n.removeAttribute(a.name);
      else if (a.name === 'href' || a.name === 'src') { const u = url(a.value); if (u) n.setAttribute(a.name, u); else n.removeAttribute(a.name); }
    }
    return copy.outerHTML;
  };
  const rendered = el => {
    const images = [], content = [];
    for (const n of [el, ...[...el.querySelectorAll('*')].slice(0, 40)]) for (const pseudo of [null, '::before', '::after']) {
      const s = getComputedStyle(n, pseudo);
      if (pseudo && s.content === 'none') continue;
      for (const p of [s.backgroundImage, s.maskImage, s.webkitMaskImage]) for (const m of (p || '').matchAll(/url\("?([^")]+)"?\)/g)) { const u = url(m[1]); if (u) images.push(u); }
      const text = pseudo ? clean(s.content.replace(/^["']|["']$/g, '')) : '';
      if (text && text !== 'normal') content.push(text);
    }
    const r = el.getBoundingClientRect();
    return { text: clean(el.innerText).slice(0, 120), images: [...new Set(images)].slice(0, 5), content: content.slice(0, 5), width: Math.round(r.width), height: Math.round(r.height) };
  };
  const hash = s => { let h = seed; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };

  const found = [], seen = new Set(), counts = { visible: 0, unnamed: 0, eligible: 0 };
  for (const el of [...document.querySelectorAll(SELECTOR)].slice(0, 3000)) {
    if (counts.visible >= maxCandidates) break;
    if (!visible(el)) continue;
    counts.visible++;
    const reference = clean(el.computedName);
    if (!reference) counts.unnamed++;
    if (!reference || reference.length > 240) continue;
    const item = masked(el, () => clean(el.computedName) ? null : { html: markup(el), kind: el.computedRole, rendered: rendered(el) });
    if (!item || item.html.length > 12000 || item.kind === 'img' || seen.has(item.html)) continue;
    seen.add(item.html);
    counts.eligible++;
    found.push({ el, reference, ...item });
  }
  // Mix roles, in a fixed pseudo-random order.
  const groups = new Map();
  for (const f of found) groups.set(f.kind, [...(groups.get(f.kind) || []), f]);
  for (const g of groups.values()) g.sort((a, b) => hash(a.html) - hash(b.html));
  const picked = [];
  for (let i = 0; picked.length < limit && [...groups.values()].some(g => g[i]); i++) for (const g of groups.values()) if (g[i] && picked.length < limit) picked.push(g[i]);

  const items = picked.map(({ el, reference, html, kind, rendered }, n) => {
    el.setAttribute('data-handrail-pilot', n);
    const siblings = [...(el.parentElement?.children || [])].filter(s => s !== el && visible(s)).map(s => clean(s.computedName)).filter(s => s && s !== reference && s.length < 120).slice(0, 3);
    return { reference, input: { kind, html, rendered, context: { page_url: url(location.href), title: clean(document.title).slice(0, 160), lang: document.documentElement.lang || 'und', siblings,
      landmark: el.closest('nav,main,aside,form,header,footer')?.tagName.toLowerCase() || '' } } };
  });
  return { counts, items };
}
