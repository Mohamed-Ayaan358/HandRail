import test from 'node:test';
import assert from 'node:assert/strict';
import { extract } from '../extract.mjs';
test('masks names without changing naturally named controls',()=>{
 const rows=extract('<button aria-label="Close" class="lucide-x"></button><button>Save</button><img alt="Dog" src="/dog.png">','https://example.org');
 assert.equal(rows.length,2);assert.equal(rows[0].reference,'Close');assert.ok(!rows[0].input.html.includes('aria-label'));assert.ok(!rows[1].input.html.includes('alt='));
});
test('skips hidden, inert, title fallback and associated label controls',()=>{
 const rows=extract('<div hidden><button aria-label="A"></button></div><div inert><button aria-label="B"></button></div><button aria-label="C" title="C"></button><label for="x">Name</label><input id="x" aria-label="Name">','https://example.org');
 assert.equal(rows.length,0);
});
test('masks descendant and referenced names, strips scripts, handlers and URL queries',()=>{
 const rows=extract('<button onclick="evil()"><svg aria-label="Search"></svg><script>SECRET</script></button><span id="lbl">Next</span><a href="/next?token=SECRET#x" aria-labelledby="lbl"></a>','https://example.org');
 assert.equal(rows.length,2);assert.ok(rows.every(r=>!r.input.html.includes('SECRET')&&!r.input.html.includes('aria-label')));
});
test('deduplicates identical controls and restores names for later computation',()=>{
 const rows=extract('<button class="x" aria-label="Close"></button><button class="x" aria-label="Close"></button>','https://example.org');
 assert.equal(rows.length,1);
});
test('keeps external origin and resolves relative paths without URL credentials or tokens',()=>{
 const rows=extract('<a href="https://user:pass@instagram.com/nasa/?token=SECRET#x" aria-label="NASA Instagram"></a><a href="/search?q=SECRET" aria-label="Search"></a>','https://nasa.gov/');
 assert.match(rows[0].input.html,/https:\/\/instagram.com\/nasa\//);
 assert.match(rows[1].input.html,/https:\/\/nasa.gov\/search/);
 assert.ok(rows.every(r=>!r.input.html.includes('SECRET')&&!r.input.html.includes('user:pass')));
});
test('preserves short SVG geometry and control state, but drops unsafe schemes and handlers',()=>{
 const [row]=extract('<button aria-label="Close" aria-expanded="true" onclick="SECRET()"><svg viewBox="0 0 24 24"><path d="M1 1L9 9"></path></svg><img src="data:image/png;base64,SECRET"></button>','https://example.org/');
 assert.match(row.input.html,/d="M1 1L9 9"/);assert.match(row.input.html,/viewBox="0 0 24 24"/);
 assert.match(row.input.html,/aria-expanded="true"/);assert.ok(!row.input.html.includes('SECRET'));
});
test('uses a nearby preceding heading, not an unrelated first main heading',()=>{
 const rows=extract('<main><h1>Unrelated lead story</h1><article><h2>Actual story</h2><a aria-label="Open article" href="/story"></a></article><article><a aria-label="Other story" href="/other"></a></article></main>','https://example.org/');
 assert.equal(rows[0].input.context.preceding_heading,'Actual story');
 assert.equal(rows[1].input.context.preceding_heading,'');
});
test('skips oversized markup rather than emitting an incomplete element',()=>{
 const rows=extract(`<button aria-label="Close"><svg><path d="${'M1 1 '.repeat(3000)}"></path></svg></button>`,'https://example.org/');
 assert.equal(rows.length,0);
});
