// Finds visible controls with no name and gives them one, but only when the page itself says what they are.
var handrail = globalThis.handrail || (() => {
  const CONTROLS = 'button,a[href],[role=button],[role=link],[role=tab],[role=menuitem]';
  const GENERIC = new Set('logo image images img picture photo icon icons button link banner cover badge item card thumbnail thumb hero page content site default main media file index home details view node article articles post posts news category search product products desktop mobile small large html php aspx jsp www com en us app apps id'.split(' '));
  const SERVICES = { 'facebook.com': 'Facebook', 'instagram.com': 'Instagram', 'x.com': 'X', 'twitter.com': 'X', 'linkedin.com': 'LinkedIn', 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'tiktok.com': 'TikTok',
    'github.com': 'GitHub', 'discord.gg': 'Discord', 'discord.com': 'Discord', 'pinterest.com': 'Pinterest', 'reddit.com': 'Reddit', 'wa.me': 'WhatsApp', 'whatsapp.com': 'WhatsApp', 't.me': 'Telegram',
    'bsky.app': 'Bluesky', 'threads.net': 'Threads', 'medium.com': 'Medium', 'apps.apple.com': 'App Store', 'play.google.com': 'Google Play' };
  // Class or id words that state an action, checked in this order.
  const ACTIONS = [['close', /^(close|dismiss|xmark)$/], ['previous', /^(prev|previous)$/], ['next', /^next$/], ['back', /^back$/], ['pause', /^pause$/], ['play', /^play$/],
    ['menu', /^(hamburger|burger)$/], ['search', /^(search|magnifier)$/], ['cart', /^(cart|basket|minicart)$/], ['account', /^(signin|login)$/], ['menu', /^menu$/]];
  const KEYS = ['close', 'previous', 'next', 'back', 'menu', 'search', 'cart', 'account', 'pause', 'play', 'language'];
  const NAMES = { en: 'Close|Previous|Next|Back|Menu|Search|Shopping cart|Account|Pause|Play|Language', es: 'Cerrar|Anterior|Siguiente|Volver|Menú|Buscar|Carrito|Cuenta|Pausar|Reproducir|Idioma',
    fr: 'Fermer|Précédent|Suivant|Retour|Menu|Rechercher|Panier|Compte|Pause|Lecture|Langue', de: 'Schließen|Zurück|Weiter|Zurück|Menü|Suchen|Warenkorb|Konto|Pause|Abspielen|Sprache',
    pt: 'Fechar|Anterior|Próximo|Voltar|Menu|Buscar|Carrinho|Conta|Pausar|Reproduzir|Idioma', it: 'Chiudi|Precedente|Successivo|Indietro|Menu|Cerca|Carrello|Account|Pausa|Riproduci|Lingua' };
  const ICON_KEYS = { left: 'previous', right: 'next' };
  const ICON_ENGLISH = { bell: 'Notifications', bookmark: 'Save', heart: 'Favorite', more: 'More options', download: 'Download', upload: 'Upload', copy: 'Copy', settings: 'Settings', share: 'Share', filter: 'Filter', plus: 'Add',
    mail: 'Email', phone: 'Phone', calendar: 'Calendar', home: 'Home', info: 'Information', mic: 'Microphone', fullscreen: 'Expand', send: 'Send', chat: 'Chat', location: 'Location', edit: 'Edit', delete: 'Delete', refresh: 'Refresh',
    sun: 'Light theme', moon: 'Dark theme', facebook: 'Facebook', instagram: 'Instagram', 'x-logo': 'X', twitter: 'X', linkedin: 'LinkedIn', youtube: 'YouTube', tiktok: 'TikTok', github: 'GitHub', discord: 'Discord', whatsapp: 'WhatsApp', pinterest: 'Pinterest' };

  const SLIDE = { en: 'Slide # of @', es: 'Diapositiva # de @', fr: 'Diapositive # sur @', de: 'Folie # von @', pt: 'Slide # de @', it: 'Diapositiva # di @' };

  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const words = s => s.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[\W_]+/).filter(Boolean);
  const capital = s => s[0].toUpperCase() + s.slice(1);
  const added = [];

  // Naming a button inside a link would also change the link's own name, so leave those alone.
  const nested = el => el.parentElement?.closest(CONTROLS);
  const visible = el => {
    if (el.closest('[inert],[aria-hidden=true]') || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 6 && r.height >= 6;
  };
  // Deliberately cautious: anything that might already be a name counts as one, so a site's own name is never replaced.
  function hasName(el) {
    for (const n of [el, ...el.querySelectorAll('*')]) {
      if (clean(n.getAttribute('aria-label')) || clean(n.getAttribute('alt')) || clean(n.getAttribute('title')) || n.localName === 'title' && clean(n.textContent)) return true;
      if (n.hasAttribute('aria-labelledby') || n.shadowRoot || ['input', 'select', 'textarea', 'iframe', 'object', 'slot'].includes(n.localName)) return true;
      for (const pseudo of ['::before', '::after']) if (/[\p{L}\p{N}]/u.test(getComputedStyle(n, pseudo).content.replace(/^(none|normal|counter.*|url.*)$/, ''))) return true;
    }
    if (el.labels?.length) return true;
    // Text counts unless it is hidden from screen readers.
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const p = walk.currentNode.parentElement;
      if (clean(walk.currentNode.data) && !p.closest('[aria-hidden=true],script,style') && getComputedStyle(p).display !== 'none') return true;
    }
    return false;
  }
  // The control's name for use as a hint to its neighbours.
  const nameOf = el => clean(el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || el.querySelector('img[alt]')?.alt);

  // Readable words from the end of a link or file name; empty for ids and hashes.
  function slug(url, segments) {
    let parts;
    try { parts = decodeURIComponent(new URL(url, document.baseURI).pathname).split('/').filter(Boolean); } catch { return ''; }
    for (const part of parts.slice(-segments).reverse()) {
      const all = part.replace(/\.\w{2,5}$/, '').split(/[\W_]+/).filter(w => w && !(/\d/.test(w) && !/^\d{1,4}$|^[a-z]{1,6}\d{1,3}$/i.test(w)) && !(w.length > 2 && /^[a-z]+$/i.test(w) && !/[aeiouy]/i.test(w)));
      const real = all.filter(w => w.length > 2 && !/^\d+$/.test(w) && !GENERIC.has(w.toLowerCase()));
      if (real.length && real.join('').length >= 4 && !/[a-z][A-Z].*[a-z][A-Z]/.test(part)) return capital((real.length > 3 ? all : all.filter(w => !GENERIC.has(w.toLowerCase()))).slice(0, 10).join(' '));
    }
    return '';
  }
  function siteName(host) {
    const key = host.replace(/^www\./, '').split('.').slice(0, -1).filter(p => !['co', 'com', 'org', 'gov', 'ac'].includes(p)).pop() || host;
    const spelled = document.title.match(new RegExp(`\\b${key}\\b`, 'i'))?.[0];
    return host.replace(/^www\./, '') === location.hostname.replace(/^www\./, '') && spelled && spelled !== key ? spelled : key.length <= 3 ? key.toUpperCase() : capital(key);
  }

  // The site's own words inside the control, when they are hidden (often on narrow windows). Two or more pieces may be different states, so skip those.
  function hiddenText(el) {
    const parts = new Set(), walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('script,style,noscript,template')) parts.add(clean(walk.currentNode.data));
    parts.delete('');
    const [text] = parts;
    return parts.size === 1 && text.length <= 40 && /\p{L}{2}/u.test(text) && !/loading|error|[<>{}]/i.test(text) ? text : '';
  }
  // Empty buttons in a row under a slider: "Slide 2 of 5".
  function slide(el, lang) {
    if (!SLIDE[lang] || !el.matches('button,[role=button],[role=tab]') || el.querySelector('svg,img') || el.offsetWidth > 60 || el.offsetHeight > 40) return '';
    const item = el.parentElement.localName === 'li' ? el.parentElement : el, row = item.parentElement;
    const dots = [...row.children].map(n => n === item || item === el ? n : n.firstElementChild).map(n => n === item ? el : n).filter(n => n?.localName === el.localName && !clean(n.textContent) && !n.querySelector('svg,img'));
    const near = words([el, item, row, row.parentElement].map(n => n?.getAttribute('class') || '').join(' '));
    if (dots.length < 3 || dots.length > 100 || !dots.includes(el) || !near.some(w => /^(dots?|bullets?|indicators?|slides?|slider|slideshow|carousel|swiper|slick|splide|glide|flickity)$/.test(w))) return '';
    return SLIDE[lang].replace('#', dots.indexOf(el) + 1).replace('@', dots.length);
  }

  const language = () => (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
  const say = (key, why) => { const names = NAMES[language()]?.split('|'); return names ? { name: names[KEYS.indexOf(key)], why } : null; };
  // The name for an icon the recognizer is sure about, from either stage.
  function iconName(el, icon) {
    if (!icon || icon.confidence < .85 || icon.name === 'other') return null;
    const key = ICON_KEYS[icon.name] || icon.name, arrow = icon.name in ICON_KEYS, name = ICON_ENGLISH[icon.name];
    if (KEYS.includes(key) && !(el.localName === 'a' && arrow)) return say(key, 'its icon');
    return !arrow && name && (language() === 'en' || /^[A-Z]\w*[A-Z]|^X$|Facebook|Instagram|Discord|Pinterest/.test(name)) ? { name, why: 'its icon' } : null;
  }

  // Returns { name, why } or null.
  function suggest(el) {
    const lang = language(), english = lang === 'en';
    const link = el.localName === 'a' ? el : null, own = words(`${el.getAttribute('class') || ''} ${el.id}`);
    const inside = [...el.querySelectorAll('*')].slice(0, 40).flatMap(n => words(`${n.getAttribute('class') || ''} ${n.id}`));
    const near = [...(el.parentElement?.children || [])].filter(n => n !== el && n.matches(CONTROLS)).map(nameOf).filter(n => n && n.length < 60);

    const shown = clean(el.innerText);
    if (/\p{L}{2}/u.test(shown) && shown.length <= 60) return { name: shown, why: 'its visible text' };
    if (clean(el.dataset.tooltip)) return { name: clean(el.dataset.tooltip), why: 'its tooltip' };
    const hidden = hiddenText(el);
    if (hidden) return { name: hidden, why: 'its hidden text' };
    const dot = slide(el, lang);
    if (dot) return { name: dot, why: 'its place in the slider' };

    if (link && /^https?:$/.test(link.protocol)) {
      const service = Object.entries(SERVICES).find(([h]) => link.hostname === h || link.hostname.endsWith(`.${h}`));
      if (service && !location.hostname.endsWith(service[0])) return { name: service[1], why: 'where it links' };
    }
    // A lone "Next slide" beside it means this is "Previous slide".
    if (near.length === 1 && near[0].split(' ').length <= 5 && !own.includes('close')) for (const [a, b] of [['previous', 'next'], ['left', 'right'], ['play', 'pause'], ['anterior', 'siguiente'], ['zurück', 'weiter'], ['précédent', 'suivant']])
      for (const [x, y] of [[a, b], [b, a]]) if ((!link || el.getAttribute('role') === 'button') && new RegExp(`^${x}(\\s|$)|\\s${x}$`, 'i').test(near[0])) return { name: near[0].replace(new RegExp(x, 'i'), m => m[0] === m[0].toUpperCase() ? capital(y) : y), why: 'the button next to it' };

    const samePage = link && link.origin === location.origin && link.pathname === location.pathname;
    if (!link || samePage || el.getAttribute('role') === 'button') {
      const states = new Set([...own, ...inside]), toggle = states.has('open') && states.has('close') || states.has('play') && states.has('pause');
      // Code such as "search-camera" or "search-clear" is something next to a search box, not the search button.
      const beside = ['camera', 'mic', 'microphone', 'voice', 'visual', 'clear', 'reset', 'filter'].some(w => states.has(w));
      const actions = toggle ? [] : ACTIONS.filter(([key]) => !(beside && key === 'search'));
      const action = actions.find(([, test]) => own.some(w => test.test(w)));
      // "menu" is a common word in code, so look for something more specific first.
      if (action && action[0] !== 'menu') return say(action[0], 'its code');
      const specific = actions.find(([key, test]) => key !== 'menu' && inside.some(w => test.test(w)));
      if (specific) return say(specific[0], 'its code');
    }
    const svgs = [...el.querySelectorAll('svg')].filter(s => s.getBoundingClientRect().width > 0 && !s.parentElement.closest('svg'));
    if (svgs.length === 1) {
      const icon = iconName(el, handrailIcons.recognize(svgs[0]));
      if (icon) return icon;
    }
    if ((!link || samePage) && el.getAttribute('aria-haspopup') !== 'listbox' && (own.includes('menu') || [...own, ...inside].some(w => /^(hamburger|burger)$/.test(w)))) return say('menu', 'its code');

    if (link && /^https?:$/.test(link.protocol)) {
      const front = /^\/?$|^\/[a-z]{2}([-_][a-z]{2})?\/?$/i.test(link.pathname), other = link.hostname !== location.hostname;
      if (front && other) return { name: siteName(link.hostname), why: 'where it links' };
      // Many scripted links point at the front page, so only call it "home" when it looks like a logo.
      if (front) return /logo|brand/i.test(el.outerHTML.slice(0, 3000)) ? { name: english ? `${siteName(location.hostname)} home` : siteName(location.hostname), why: 'its logo and link' } : null;
      if (samePage && !link.hash && own.includes('logo')) return { name: english ? `${siteName(location.hostname)} home` : siteName(location.hostname), why: 'its logo and link' };
      const text = !samePage && slug(link.href, 3);
      if (text) return { name: text, why: 'where it links' };
    }
    const images = [...el.querySelectorAll('img[src]')];
    const text = images.length === 1 && !images[0].src.startsWith('data:') && slug(images[0].src, 1);
    return text ? { name: text, why: 'its image file' } : null;
  }

  // Optional hint, read after the name, so a guess doesn't sound like the site's own label.
  const HINT = { en: 'suggested by HandRail', es: 'sugerido por HandRail', fr: 'suggéré par HandRail', de: 'Vorschlag von HandRail', pt: 'sugerido pelo HandRail', it: 'suggerito da HandRail' };
  const HINTS = new Set(Object.values(HINT));
  let hinting = false;
  function setHint(el, on) {
    if (HINTS.has(el.getAttribute('aria-description'))) el.removeAttribute('aria-description');
    if (on && !el.hasAttribute('aria-description') && !el.hasAttribute('aria-describedby')) el.setAttribute('aria-description', HINT[language()] || HINT.en);
  }
  function hint(on) {
    hinting = on;
    for (const item of added) if (item.active) setHint(item.el, on);
  }

  // Controls given a temporary tabindex so that Show can focus them.
  const lent = new WeakSet();
  // What the control looked like when it was named. If this changes, the name may be wrong.
  const look = el => {
    const c = el.cloneNode(true);
    c.removeAttribute('aria-label');
    if (HINTS.has(c.getAttribute('aria-description'))) c.removeAttribute('aria-description');
    if (lent.has(el)) c.removeAttribute('tabindex');
    return c.outerHTML;
  };
  // Icons drawn with CSS can change without the control's code changing, so compare those too.
  const drawn = el => look(el) + [el, ...el.querySelectorAll('*')].slice(0, 20).flatMap(n => ['', '::before', '::after'].map(p => { const s = getComputedStyle(n, p); return s.display + s.content + s.backgroundImage + s.backgroundPosition + (s.maskImage || s.webkitMaskImage); })).join();
  let declined = new WeakSet();
  let unknown = 0;

  // Form fields. Their label is usually beside them on screen but not connected to them in the code.
  const FIELDS = 'input:not([type=hidden],[type=submit],[type=button],[type=reset],[type=image]),select,textarea';
  // Chrome already uses these as a name, the placeholder included.
  const fieldNamed = el => ['aria-label', 'aria-labelledby', 'title', 'placeholder', 'aria-placeholder'].some(a => clean(el.getAttribute(a))) || [...el.labels].some(l => clean(l.textContent) || l.querySelector('[alt],[aria-label],[title]'));
  // Only the field's own fixed details, because typing can change the rest.
  const fieldLook = el => [el.localName, ...['id', 'name', 'type', 'autocomplete'].map(a => el.getAttribute(a))].join('|');
  const FIELD_NAMES = { en: 'Email|Password|Phone number', es: 'Correo electrónico|Contraseña|Teléfono', fr: 'E-mail|Mot de passe|Téléphone', de: 'E-Mail|Passwort|Telefon', pt: 'E-mail|Senha|Telefone', it: 'Email|Password|Telefono' };
  // What the browser is told to fill in, or the field's own name in the code. English only, apart from the three above.
  const PURPOSE = [['Email', /^e?-?mail( ?address)?$|^user ?email$/], ['Password', /^(current |new )?password$|^pass(wd)?$/], ['Phone number', /^(tel|phone|mobile|telephone)( ?(number|no|national))?$/], ['First name', /^(given ?name|first ?name|fname)$/], ['Last name', /^(family ?name|last ?name|surname|lname)$/],
    ['Full name', /^(name|full ?name|your ?name)$/], ['Username', /^user ?name$/], ['Company', /^(organization|company)( ?name)?$/], ['Street address', /^(street ?address|address ?(line)? ?1)$/], ['Address line 2', /^address ?(line)? ?2$/], ['City', /^(city|town|address level2)$/],
    ['State or region', /^(state|province|region|address level1)$/], ['Postal code', /^(postal ?code|zip ?code|zip|post ?code)$/], ['Country', /^country( ?(name|code))?$/], ['Name on card', /^cc name$/], ['Card number', /^(cc number|card ?number)$/], ['Expiration date', /^cc exp$/], ['Security code', /^(cc csc|cvv|cvc)$/],
    ['One-time code', /^one time code$/], ['Date of birth', /^(bday|birth ?da(y|te)|date ?of ?birth|dob)$/], ['Website', /^website$/], ['Message', /^(message|comments?)$/], ['Subject', /^subject$/], ['Quantity', /^(qty|quantity)$/]];

  // Pieces of visible text before (or after) a field, nearest first, up to the next field, button or heading.
  function textBeside(el, step) {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), f = el.getBoundingClientRect(), pieces = [];
    walk.currentNode = el;
    let block = null, fresh = true, stop = null;
    for (let n = 0, node; n < 120 && pieces.length < 4 && (node = walk[step]()); n++) {
      if (node.nodeType === 1) {
        if (node.contains(el)) continue;
        if (node.matches(FIELDS)) { if (node.checkVisibility()) { stop = node; break; } continue; }
        if (node.matches('button,[role=button],input,h1,h2,h3,h4,h5,h6,iframe')) break;
        if (node.localName === 'br') fresh = true;
        continue;
      }
      const text = clean(node.data), parent = node.parentElement;
      if (!text || parent.closest('a,script,style,noscript,option,template') || !parent.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      if (parent.closest('button,h1,h2,h3,h4,h5,h6')) break;
      let own = parent;
      while (getComputedStyle(own).display === 'inline' && own.parentElement) own = own.parentElement;
      const range = document.createRange(); range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (own === block && !fresh) { const last = pieces[pieces.length - 1]; last.text = step === 'previousNode' ? `${text} ${last.text}` : `${last.text} ${text}`; last.r = r; continue; }
      block = own; fresh = false;
      pieces.push({ text, r, label: !!parent.closest('label,th,dt,legend') });
    }
    // The first text after a checkbox is that checkbox's label, not this field's.
    if (step === 'previousNode' && stop?.matches('[type=checkbox],[type=radio]')) pieces.pop();
    const near = ({ r }) => {
      const sameRow = r.bottom > f.top && r.top < f.bottom;
      if (step === 'nextNode') return sameRow && r.left >= f.left && r.left - f.right < 60;
      return sameRow ? f.left - r.right < 200 && r.left < f.right : r.bottom <= f.top + 4 && f.top - r.bottom < 48 && r.left < f.right && r.right > f.left - 20;
    };
    return pieces.filter(near).map(p => ({ ...p, text: p.text.replace(/\s*\((required|optional)\)\s*$/i, '').replace(/^[\s*•]+|[\s*:：]+$/g, '') }));
  }
  function suggestField(el) {
    const lang = language(), type = el.getAttribute('type')?.toLowerCase() || 'text', box = type === 'checkbox' || type === 'radio', code = s => s && words(s).join(' ');
    const fits = t => t.length <= (box ? 120 : 60) && /\p{L}{2}/u.test(t) && !/\b(error|invalid|must|please|required)\b/i.test(t);
    // A label that points at the field's name instead of its id.
    const name = el.getAttribute('name'), aimed = name && document.querySelectorAll(`label[for="${CSS.escape(name)}"]`);
    if (aimed?.length === 1 && !aimed[0].control && fits(clean(aimed[0].innerText))) return { name: clean(aimed[0].innerText).replace(/[\s*:]+$/, ''), why: 'its label' };
    const beside = textBeside(el, box ? 'nextNode' : 'previousNode'), labels = beside.filter(p => p.label);
    if (box) return beside[0] && fits(beside[0].text) ? { name: beside[0].text, why: 'the text next to it' } : null;
    // Some dropdowns show the current choice as text beside them. That isn't a label.
    const choice = t => [...(el.options || [])].some(o => clean(o.text).startsWith(t));
    if (labels.length === 1 && fits(labels[0].text) && !choice(labels[0].text)) return { name: labels[0].text, why: 'the text next to it' };
    if (type === 'search') return say('search', 'its type');
    const wanted = [...(el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/).slice(-1), name, el.id].map(code);
    const known = { email: 'Email', password: 'Password', tel: 'Phone number', url: 'Website' }[type], purpose = known || PURPOSE.find(([, test]) => wanted.some(w => w && test.test(w)))?.[0];
    if (purpose) {
      const translated = FIELD_NAMES[lang]?.split('|')[['Email', 'Password', 'Phone number'].indexOf(purpose)];
      if (translated || lang === 'en') return { name: translated || purpose, why: known ? 'its type' : 'its code' };
    }
    if (wanted.some(w => /^(q|query|search|search ?(query|term|text|box|input|field)|keywords?)$/.test(w || ''))) return say('search', 'its code');
    // Plain text counts only when it is alone, short, and not a sentence, a price or the dropdown's own choice.
    const plain = beside.length === 1 && !known && type !== 'range' ? beside[0].text : '';
    if (plain && fits(plain) && plain.split(' ').length <= 5 && !/[.!…]$|[$€£¥%]|\d{3}/.test(plain) && !choice(plain)) return { name: plain, why: 'the text next to it' };
    // A dropdown's first choice often says what it is, as in "Select a size".
    const first = el.localName === 'select' && el.options[0];
    if (first && !first.value && fits(clean(first.text))) return { name: clean(first.text).replace(/^[\s\-–—.]+|[\s\-–—.…:]+$/g, ''), why: 'its first choice' };
    return null;
  }
  const unnamedFields = () => [...document.querySelectorAll(FIELDS)].slice(0, 2000).filter(el => visible(el) && !fieldNamed(el));

  // What was saved for this site: names that are slow to work out again, and names the person removed.
  let saved = { names: {}, no: {}, pictures: false }, news = { names: {}, no: [] };
  const hash = text => {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  };
  // A control is recognized by how it looks and a picture by its address, so a changed one is worked out again.
  const iconKey = el => hash(`icon ${drawn(el)}`), pictureKey = el => hash(`picture ${el.currentSrc} ${el.naturalWidth}x${el.naturalHeight}`);
  const noKey = (el, name) => el.localName === 'img' ? pictureKey(el) : hash(`no ${el.matches(FIELDS) ? fieldLook(el) : look(el)} ${name}`);
  const refused = (el, name) => noKey(el, name) in saved.no;
  function recall({ names = {}, no = {} } = {}, pictures = saved.pictures) { saved = { names, no, pictures }; }
  function save(key, name) {
    if (saved.names[key] !== name) news.names[key] = saved.names[key] = name;
  }
  // What to save since the last call, or null.
  function toSave() {
    const now = news;
    news = { names: {}, no: [] };
    return now.no.length || Object.keys(now.names).length ? now : null;
  }
  function recallPictures() {
    if (saved.pictures) for (const el of document.images) if (undescribed(el)) {
      const key = pictureKey(el);
      if (key in saved.names && !(key in saved.no)) add(el, { name: saved.names[key], why: 'the local model, saved earlier' }, sameSource);
    }
  }

  function run({ again = false } = {}) {
    const found = [...document.querySelectorAll(CONTROLS)].slice(0, 5000).filter(el => (again || !declined.has(el)) && !nested(el) && visible(el) && !hasName(el));
    // Decide every name first, so names added now are not used as evidence for each other.
    const plans = found.map(el => {
      let plan = suggest(el), view = look;
      const key = !plan?.name && Object.keys(saved.names).length ? iconKey(el) : '';
      if (key in saved.names) { plan = { name: saved.names[key], why: 'its icon' }; view = drawn; }
      if (plan?.name && refused(el, plan.name)) { declined.add(el); return [el, null, look, true]; }
      return [el, plan, view];
    }).filter(([, , , removed]) => !removed);
    for (const el of unnamedFields()) if (again || !declined.has(el)) {
      const plan = suggestField(el);
      if (plan?.name && refused(el, plan.name)) declined.add(el);
      else plans.push([el, plan, fieldLook]);
    }
    for (const [el, plan, view] of plans) if (plan?.name) add(el, plan, view);
    if (again) { tried = new WeakMap(); shown = new WeakMap(); }
    recallPictures();
    unknown = plans.filter(([, plan]) => !plan?.name).length;
    return state();
  }
  function add(el, plan, view) {
    declined.delete(el);
    added.push({ el, ...plan, view, look: view(el), before: el.getAttribute('aria-label'), active: true });
    el.setAttribute('aria-label', plan.name);
    setHint(el, hinting);
  }

  // Stage 2 of the icon recognizer. First list the unnamed controls that are fully on screen and not covered by anything.
  // Each request keeps its own list, because the popup and "Always run" may ask at the same time.
  let tried = new WeakMap(), request = 0, away = 0;
  const asked = new Map();
  function toLookAt() {
    const waiting = [];
    away = 0;
    for (const el of [...document.querySelectorAll(CONTROLS)].slice(0, 5000)) {
      const r = el.getBoundingClientRect();
      if (Math.max(r.width, r.height) > 200 || declined.has(el) || nested(el) || !visible(el) || hasName(el)) continue;
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || waiting.length >= 40) { away++; continue; }
      const clear = [[.5, .5], [.2, .2], [.8, .8]].every(([x, y]) => el.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y)));
      const now = clear && drawn(el), before = tried.get(el);
      if (clear && !(before?.now === now && before.times >= 2)) waiting.push({ el, now, x: r.x, y: r.y, w: r.width, h: r.height });
    }
    if (!waiting.length) return null;
    asked.set(++request, waiting);
    asked.delete(request - 10);
    return { request, width: innerWidth, height: innerHeight, boxes: waiting.map(({ x, y, w, h }) => ({ x, y, w, h })) };
  }
  // Then name them from what stage 2 saw, unless the page moved or changed while the picture was taken.
  function saw(answer) {
    const waiting = asked.get(answer?.request) || [];
    asked.delete(answer?.request);
    if (waiting.length) answer.icons.forEach((icon, i) => {
      const { el, now, x, y } = waiting[i] || {}, r = el?.getBoundingClientRect();
      if (!el?.isConnected || Math.abs(r.x - x) > 1 || Math.abs(r.y - y) > 1 || hasName(el) || drawn(el) !== now) return;
      const plan = iconName(el, icon);
      if (plan && refused(el, plan.name)) { declined.add(el); unknown = Math.max(0, unknown - 1); }
      else if (plan) { save(iconKey(el), plan.name); add(el, plan, drawn); unknown = Math.max(0, unknown - 1); }
      else tried.set(el, { now, times: (tried.get(el)?.now === now ? tried.get(el).times : 0) + 1 });
    });
    return state();
  }
  // Pictures without any description, for the optional local model. An empty alt means the site marked the picture as decoration,
  // and a picture inside a link or button is part of that control's name, so both are left alone.
  let shown = new WeakMap(), current = null;
  const sameSource = el => el.currentSrc;
  const undescribed = el => !el.hasAttribute('alt') && !el.closest(CONTROLS) && !['role', 'title', 'aria-label', 'aria-labelledby', 'aria-describedby', 'aria-description'].some(a => el.hasAttribute(a))
    && !el.closest('[role=img]') && el.complete && el.naturalWidth > 0 && visible(el) && !declined.has(el) && shown.get(el) !== el.currentSrc && !(pictureKey(el) in saved.no);
  const onScreen = el => {
    const r = el.getBoundingClientRect();
    return r.width >= 120 && r.height >= 90 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
      && [[.5, .5], [.2, .2], [.8, .8], [.2, .8], [.8, .2]].every(([x, y]) => document.elementFromPoint(r.x + r.width * x, r.y + r.height * y) === el);
  };
  const pictures = () => language() === 'en' ? [...document.images].filter(el => undescribed(el) && onScreen(el)).length : -1;
  // The next picture to describe: where it is, and the text around it.
  function nextPicture() {
    const el = [...document.images].find(el => undescribed(el) && onScreen(el));
    if (!el) return null;
    shown.set(el, el.currentSrc);
    const r = el.getBoundingClientRect();
    let near = el.parentElement;
    while (near.parentElement && near.parentElement !== document.body && clean(near.innerText).length < 20 && near.parentElement.querySelectorAll('img').length < 4) near = near.parentElement;
    const heading = [...document.querySelectorAll('h1,h2,h3')].filter(h => h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
    current = { el, x: r.x, y: r.y, source: el.currentSrc };
    return { width: innerWidth, height: innerHeight, box: { x: r.x, y: r.y, w: r.width, h: r.height },
      title: clean(document.title).slice(0, 150), heading: clean(heading?.innerText || '').slice(0, 150), nearby: clean(near.innerText || '').slice(0, 300) };
  }
  // Whether the page stayed still while the picture was taken. If not, the picture may show something else.
  const still = () => { const r = current?.el.getBoundingClientRect(); return !!r && Math.abs(r.x - current.x) <= 1 && Math.abs(r.y - current.y) <= 1 && current.el.currentSrc === current.source; };
  function described(text) {
    const { el, source } = current || {};
    current = null;
    if (text && el?.isConnected && el.currentSrc === source && !el.hasAttribute('alt') && !el.hasAttribute('aria-label')) { save(pictureKey(el), text); add(el, { name: text, why: 'the local model' }, sameSource); }
    return state();
  }

  const state = () => ({ unknown, away, items: added.map(({ name, why, active }, id) => ({ id, name, why, active })) });
  function restore(item) {
    if (item.el.getAttribute('aria-label') === item.name) { if (item.before === null) item.el.removeAttribute('aria-label'); else item.el.setAttribute('aria-label', item.before); }
    setHint(item.el, false);
    item.active = false;
  }
  function undo(id) {
    for (const item of id === undefined ? added : [added[id]]) if (item?.active) { restore(item); declined.add(item.el); }
    // Removing one name means it was wrong, so remember that. Removing all of them doesn't.
    const one = added[id];
    if (one) { const key = noKey(one.el, one.name); saved.no[key] = 1; news.no.push(key); }
  }
  // Drop names whose control has changed or gone, e.g. a play button that became a pause button.
  function refresh() {
    for (const item of added) if (item.active && (!item.el.isConnected || item.el.getAttribute('aria-label') !== item.name || item.view(item.el) !== item.look)) restore(item);
  }
  // Scroll to the control, focus it so a screen reader reads it out, and outline it for four seconds. The outline is drawn on top, so the control itself isn't changed.
  function show(id) {
    const el = added[id]?.el;
    if (!el?.isConnected) return;
    el.scrollIntoView({ block: 'center' });
    el.focus();
    if (document.activeElement !== el && !el.hasAttribute('tabindex')) {
      lent.add(el);
      el.tabIndex = -1;
      el.focus();
      el.addEventListener('blur', () => { el.removeAttribute('tabindex'); lent.delete(el); }, { once: true });
    }
    const r = el.getBoundingClientRect(), box = document.createElement('div');
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = `all:initial;position:fixed;left:${r.x - 5}px;top:${r.y - 5}px;width:${r.width + 4}px;height:${r.height + 4}px;border:3px solid #d6006c;border-radius:6px;box-shadow:0 0 0 2px #fff;pointer-events:none;z-index:2147483647`;
    document.documentElement.append(box);
    setTimeout(() => box.remove(), 4000);
  }
  return { run, hint, recall, allow: () => { declined = new WeakSet(); }, recallPictures, toSave, toLookAt, saw, pictures, nextPicture, still, described, undo, refresh, state, show, unnamed: () => [...document.querySelectorAll(CONTROLS)].slice(0, 5000).some(el => !declined.has(el) && !nested(el) && visible(el) && !hasName(el)) || unnamedFields().some(el => !declined.has(el)) };
})();
globalThis.handrail = handrail;
