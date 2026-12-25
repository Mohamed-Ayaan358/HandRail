import { JSDOM, VirtualConsole } from 'jsdom';
import { computeAccessibleName, getRole } from 'dom-accessibility-api';
import { createHash } from 'node:crypto';

export const EXTRACTOR_VERSION = '2';
export const hash = s => createHash('sha256').update(s).digest('hex');
const clean = s => (s || '').replace(/\s+/g, ' ').trim();
const options = { computedStyleSupportsPseudoElements: false };
const allowed = new Set(['id','class','name','type','role','href','src','data-tooltip','data-action',
  'title','placeholder','aria-expanded','aria-pressed','aria-checked','aria-haspopup',
  'd','viewBox','points','x','y','x1','y1','x2','y2','width','height','rx','ry','cx','cy','r']);

function publicURL(value, base) {
  if (!value || /^(?:javascript:|data:|blob:|void\s*\()/i.test(value.trim())) return null;
  try {
    const u = new URL(value, base);
    if (!['https:', 'http:'].includes(u.protocol)) return null;
    u.username=''; u.password=''; u.search=''; u.hash='';
    return u.href;
  } catch { return null; }
}
function precedingHeading(el) {
  // Look backwards near this control, never at the first heading in a main/section.
  let cursor=el;
  for(let depth=0; cursor && depth<3; depth++,cursor=cursor.parentElement) {
    let sibling=cursor.previousElementSibling;
    for(let n=0; sibling && n<3; n++,sibling=sibling.previousElementSibling) {
      if (/^H[1-6]$/.test(sibling.tagName)) return clean(sibling.textContent).slice(0,160);
      if (['SECTION','ARTICLE','MAIN','NAV','FORM'].includes(sibling.tagName)) break;
    }
    if (cursor.matches('section,article,main,nav,form')) break;
  }
  return '';
}
export function extract(html, url, source = {}) {
  const dom = new JSDOM(html, { url, virtualConsole: new VirtualConsole() });
  const d=dom.window.document, result=[], seen=new Set();
  try {
    for (const el of d.querySelectorAll('button,a[href],input,select,textarea,img,[role="button"],[role="link"]')) {
      if (el.closest('[hidden],[inert],[aria-hidden="true"],template') || el.matches('input[type="hidden"]')) continue;
      const original=clean(computeAccessibleName(el,options));
      if (!original || original.length>240) continue;
      const saved=[];
      for(const n of [el,...el.querySelectorAll('*')]) {
        for(const attr of ['aria-label','aria-labelledby','alt']) {
          if(n.hasAttribute(attr)) { saved.push([n,attr,n.getAttribute(attr)]); n.removeAttribute(attr); }
        }
      }
      let masked;
      try {
        if(computeAccessibleName(el,options).trim()) continue;
        const clone=el.cloneNode(true);
        clone.querySelectorAll('script,style,template').forEach(n=>n.remove());
        for(const n of [clone,...clone.querySelectorAll('*')]) {
          for(const a of [...n.attributes]) {
            if(!allowed.has(a.name)) n.removeAttribute(a.name);
            else if(['href','src'].includes(a.name)) {
              const safe=publicURL(a.value,d.baseURI);
              if(safe) n.setAttribute(a.name,safe); else n.removeAttribute(a.name);
            }
          }
        }
        masked=clone.outerHTML;
        // Skip oversized controls rather than create malformed, truncated markup.
        if(masked.length>12000) continue;
      } finally { for(const [n,a,v] of saved) n.setAttribute(a,v); }
      const key=hash(masked);
      if(seen.has(key)) continue;
      seen.add(key);
      const siblings=[...(el.parentElement?.children||[])].filter(n=>n!==el && !n.matches('script,style,template,[hidden],[aria-hidden="true"]'))
        .map(n=>clean(computeAccessibleName(n,options))).filter(n=>n&&n!==original).slice(0,3);
      const heading=precedingHeading(el);
      result.push({id:hash('v2\n'+url+'\n'+key).slice(0,20),source:{...source,url,extractor_version:EXTRACTOR_VERSION},reference:original,
        input:{kind:getRole(el)||el.tagName.toLowerCase(),html:masked,context:{
          page_url:publicURL(url,url),title:clean(d.title).slice(0,160),lang:d.documentElement.lang||'und',
          preceding_heading:heading===original?'':heading,siblings,
          landmark:el.closest('nav,main,aside,form,header,footer')?.tagName.toLowerCase()||''}}});
    }
  } finally { dom.window.close(); }
  return result;
}
