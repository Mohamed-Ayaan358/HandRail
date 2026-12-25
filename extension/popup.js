const $ = id => document.getElementById(id);
const call = async (func, ...args) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args }))[0].result;
};
// After an update, Chrome keeps running the old version until HandRail is reloaded.
const outdated = !chrome.runtime.getManifest().background;
const RELOAD = 'HandRail was updated. Open chrome://extensions, press the reload arrow on HandRail, then try again.';

$('run').onclick = async () => {
  if (outdated) return void ($('status').textContent = RELOAD);
  $('status').textContent = 'Looking…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['icons.js', 'handrail.js'] });
    render(await call(data => { handrailIcons.load(data); handrail.refresh(); return handrail.run({ again: true }); }, await chrome.runtime.sendMessage('weights')));
  } catch (error) {
    // Expected on Chrome's own pages, so say so here instead of logging it as an error.
    const blocked = /cannot (access|be scripted)|chrome:|web store|gallery/i.test(error.message);
    $('status').textContent = blocked ? 'HandRail can’t run on this page. Chrome blocks extensions on its own pages and the Web Store. Open a normal website and try again.' : `Something went wrong: ${error.message}`;
    if (!blocked) console.error(error);
  }
};
$('undo').onclick = async () => {
  await call(() => handrail.undo());
  render({ unknown: 0, items: [] });
  $('status').textContent = 'All names removed.';
  $('run').focus();
};

function render({ unknown, items }) {
  items = items.filter(i => i.active);
  $('status').textContent = `${items.length} ${items.length === 1 ? 'name' : 'names'} added.` + (unknown ? ` ${unknown} left alone because the page doesn’t say what they do.` : '');
  $('undo').hidden = !items.length;
  $('list').replaceChildren(...items.map(({ id, name, why }) => {
    const row = document.createElement('li'), text = document.createElement('div'), reason = document.createElement('small');
    reason.textContent = `from ${why}`;
    text.append(name, reason);
    const button = (label, act) => { const b = document.createElement('button'); b.textContent = label; b.setAttribute('aria-label', `${label} ${name}`); b.onclick = act; return b; };
    row.append(text, button('Show', () => call(n => handrail.show(n), id)), button('Undo', async () => { await call(n => handrail.undo(n), id); row.remove(); $('status').textContent = `Removed ${name}.`; $('run').focus(); }));
    return row;
  }));
}

const SITES = { origins: ['http://*/*', 'https://*/*'] };
$('always').onchange = async () => {
  const on = $('always').checked;
  if (outdated) { $('always').checked = false; $('status').textContent = RELOAD; return; }
  // Chrome may close this popup while it asks; background.js finishes the job either way.
  const done = on ? await chrome.permissions.request(SITES) : await chrome.permissions.remove(SITES);
  $('always').checked = await chrome.permissions.contains(SITES);
  if (done) $('status').textContent = on ? 'On. Reload open pages to start.' : 'Off. Reload open pages to clear added names.';
};
(async () => {
  if (outdated) $('status').textContent = RELOAD;
  $('always').checked = await chrome.permissions.contains(SITES);
  const now = await call(() => globalThis.handrail?.state()).catch(() => null);
  if (now?.items.some(i => i.active)) render(now);
})();
