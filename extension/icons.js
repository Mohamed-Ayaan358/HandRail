// Recognizes inline SVG icons by shape. A small network trained on open-source icon libraries; weights are in icons.bin.
var handrailIcons = globalThis.handrailIcons || (() => {
  const CLASSES = ["account","apple","bell","bookmark","calendar","cart","chat","check","close","copy","delete","discord","down","download","edit","external","facebook","filter","fullscreen","github","heart","home","info","instagram","language","left","linkedin","location","mail","menu","mic","minus","moon","more","mute","pause","phone","pinterest","play","plus","refresh","right","search","send","settings","share","sun","tiktok","twitter","up","upload","volume","whatsapp","x-logo","youtube","other"];
  let weights = null, at = 0;
  const load = base64 => { weights = new Float32Array(Uint8Array.from(atob(base64), c => c.charCodeAt(0)).buffer); };
  const take = n => weights.subarray(at, at += n);

  // 3x3 convolution with padding 1, then ReLU. x holds `from` channels of size n x n.
  function conv(x, n, from, to, stride) {
    const w = take(to * from * 9), bias = take(to), m = Math.ceil(n / stride), p = n + 2, size = m * m;
    // Add the border once, so the inner loop needs no bounds checks.
    const padded = new Float32Array(from * p * p), y = new Float32Array(to * size);
    for (let i = 0; i < from; i++) for (let r = 0; r < n; r++) padded.set(x.subarray((i * n + r) * n, (i * n + r + 1) * n), (i * p + r + 1) * p + 1);
    for (let o = 0; o < to; o++) {
      const start = o * size;
      y.fill(bias[o], start, start + size);
      for (let i = 0; i < from; i++) {
        const k = (o * from + i) * 9, base = i * p * p;
        const a = w[k], b = w[k + 1], c = w[k + 2], d = w[k + 3], e = w[k + 4], f = w[k + 5], g = w[k + 6], h = w[k + 7], l = w[k + 8];
        for (let r = 0; r < m; r++) {
          let q = base + r * stride * p, t = start + r * m;
          for (let col = 0; col < m; col++, q += stride, t++) {
            y[t] += a * padded[q] + b * padded[q + 1] + c * padded[q + 2] + d * padded[q + p] + e * padded[q + p + 1] + f * padded[q + p + 2] + g * padded[q + 2 * p] + h * padded[q + 2 * p + 1] + l * padded[q + 2 * p + 2];
          }
        }
      }
      for (let t = start; t < start + size; t++) if (y[t] < 0) y[t] = 0;
    }
    return y;
  }
  function pool(x, n, channels, reduce) {
    const m = n >> 1, y = new Float32Array(channels * m * m);
    for (let c = 0; c < channels; c++) for (let r = 0; r < m; r++) for (let k = 0; k < m; k++) {
      const p = c * n * n + 2 * r * n + 2 * k;
      y[c * m * m + r * m + k] = reduce(x[p], x[p + 1], x[p + n], x[p + n + 1]);
    }
    return y;
  }
  function dense(x, to) {
    const w = take(to * x.length), bias = take(to);
    return Float32Array.from(bias, (b, o) => x.reduce((sum, v, i) => sum + v * w[o * x.length + i], b));
  }
  function classify(x) {
    at = 0;
    x = conv(x, 48, 2, 24, 2); x = conv(x, 24, 24, 48, 1); x = pool(x, 24, 48, Math.max);
    x = conv(x, 12, 48, 96, 1); x = conv(x, 12, 96, 96, 1); x = pool(x, 12, 96, Math.max);
    x = conv(x, 6, 96, 160, 1); x = pool(x, 6, 160, (a, b, c, d) => (a + b + c + d) / 4);
    x = dense(dense(x, 192).map(v => Math.max(v, 0)), CLASSES.length);
    const top = Math.max(...x), total = x.reduce((s, v) => s + Math.exp(v - top), 0);
    return { name: CLASSES[x.indexOf(top)], confidence: 1 / total };
  }

  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
  // Collect the drawn shapes, following <use href="#id"> to symbols on the same page.
  function shapes(root, depth = 0) {
    const found = [];
    for (const el of root.children) {
      const tag = el.localName;
      if (['defs', 'clipPath', 'mask', 'symbol', 'title', 'style'].includes(tag)) continue;
      if (tag === 'use') {
        const id = (el.getAttribute('href') || el.getAttribute('xlink:href') || '').match(/^#(.+)/)?.[1], target = id && document.getElementById(id);
        if (target && depth < 3) found.push(...(target.children.length ? shapes(target, depth + 1) : [target]));
      } else if (['path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon'].includes(tag)) found.push(el);
      else found.push(...shapes(el, depth));
    }
    return found;
  }
  function outline(el) {
    const n = a => parseFloat(el.getAttribute(a)) || 0, p = new Path2D(), r = el.localName;
    if (r === 'path') return new Path2D(el.getAttribute('d') || '');
    if (r === 'circle') p.arc(n('cx'), n('cy'), n('r'), 0, 7);
    if (r === 'ellipse') p.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, 7);
    if (r === 'rect') p.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx') || n('ry'));
    if (r === 'line') { p.moveTo(n('x1'), n('y1')); p.lineTo(n('x2'), n('y2')); }
    if (r === 'polyline' || r === 'polygon') {
      const v = (el.getAttribute('points') || '').match(/-?[\d.]+/g)?.map(Number) || [];
      for (let i = 0; i + 1 < v.length; i += 2) p[i ? 'lineTo' : 'moveTo'](v[i], v[i + 1]);
      if (r === 'polygon') p.closePath();
    }
    return p;
  }
  // Draw the icon filled and stroked, crop both to the icon, and scale to the 48 x 48 the network expects.
  function picture(svg) {
    let view = svg;
    const use = svg.querySelector('use'), symbol = use && document.getElementById((use.getAttribute('href') || use.getAttribute('xlink:href') || '').slice(1));
    if (!svg.getAttribute('viewBox') && symbol?.getAttribute('viewBox')) view = symbol;
    let box = (view.getAttribute('viewBox') || '').match(/-?[\d.]+/g)?.map(Number);
    if (box?.length !== 4 || !(box[2] > 0 && box[3] > 0)) box = [0, 0, parseFloat(svg.getAttribute('width')) || 24, parseFloat(svg.getAttribute('height')) || 24];
    const [x, y, w, h] = box, size = Math.max(w, h), scale = 96 / (size * 1.3);
    // Material icons include an invisible full-size square; skip it.
    const list = shapes(svg).filter(s => !(s.localName === 'path' && /^\s*M\s*0[ ,]+0\s*h\s*[\d.]+\s*v\s*[\d.]+\s*h\s*-?[\d.]+(\s*v\s*-?[\d.]+)?\s*z?\s*$/i.test(s.getAttribute('d') || ''))
      && !(s.localName === 'rect' && parseFloat(s.getAttribute('width')) >= .98 * w && parseFloat(s.getAttribute('height')) >= .98 * h));
    if (!list.length || list.length > 60) return null;
    const layers = ['fill', 'stroke'].map(how => {
      const g = canvas(96, 96);
      g.setTransform(scale, 0, 0, scale, 48 - (x + w / 2) * scale, 48 - (y + h / 2) * scale);
      g.lineWidth = .08 * size; g.lineCap = g.lineJoin = 'round';
      for (const s of list) g[how](outline(s));
      return g;
    });
    const pixels = layers.map(g => g.getImageData(0, 0, 96, 96).data);
    let left = 96, top = 96, right = -1, bottom = -1;
    for (let i = 0; i < 9216; i++) if (Math.max(pixels[0][i * 4 + 3], pixels[1][i * 4 + 3]) > 40) {
      const c = i % 96, r = i / 96 | 0;
      left = Math.min(left, c); right = Math.max(right, c); top = Math.min(top, r); bottom = Math.max(bottom, r);
    }
    if (right < 0) return null;
    const cw = right - left + 1, ch = bottom - top + 1, n = Math.max(cw, ch), input = new Float32Array(2 * 48 * 48);
    layers.forEach((g, layer) => {
      const o = canvas(48, 48);
      o.imageSmoothingQuality = 'high';
      o.drawImage(g.canvas, left, top, cw, ch, (n - cw) / 2 * 48 / n, (n - ch) / 2 * 48 / n, cw * 48 / n, ch * 48 / n);
      const d = o.getImageData(0, 0, 48, 48).data;
      for (let i = 0; i < 2304; i++) input[layer * 2304 + i] = d[i * 4 + 3] / 255;
    });
    return input;
  }
  // Pages often repeat an icon, so remember each picture's answer.
  const seen = new Map();
  function recognize(svg) {
    const p = weights && picture(svg);
    if (!p) return null;
    const key = p.map(v => Math.round(v * 15)).join('');
    if (!seen.has(key)) seen.set(key, classify(p));
    return seen.get(key);
  }
  return { load, recognize };
})();
globalThis.handrailIcons = handrailIcons;
