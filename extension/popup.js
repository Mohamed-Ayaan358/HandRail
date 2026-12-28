const $ = id => document.getElementById(id);
const call = async (func, ...args) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args }))[0].result;
};
// After an update, Chrome keeps running the old version until HandRail is reloaded.
const outdated = !chrome.runtime.getManifest().background || !chrome.storage;
const RELOAD = 'HandRail was updated. Open chrome://extensions, press the reload arrow on HandRail, then try again.';

// Set once the button is pressed, so what the popup loads on opening can't replace a newer result.
let started = false;
$('run').onclick = async () => {
  started = true;
  if (outdated) return void ($('status').textContent = RELOAD);
  $('status').textContent = 'Looking…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['icons.js', 'handrail.js'] });
    let found = await call((data, hint) => { handrailIcons.load(data); handrail.hint(hint); handrail.refresh(); return handrail.run({ again: true }); }, await chrome.runtime.sendMessage('weights'), $('hint').checked);
    const request = await call(() => handrail.toLookAt());
    if (request) found = await call(answer => handrail.saw(answer), await chrome.runtime.sendMessage({ ...request, tab: { id: tab.id, windowId: tab.windowId } }));
    render(found);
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

function render({ unknown, items, away }) {
  items = items.filter(i => i.active);
  $('status').textContent = `${items.length} ${items.length === 1 ? 'name' : 'names'} added.` + (unknown ? ` ${unknown} left alone because there was no clear answer.` : '') + (away ? ' Some are not on screen yet. Scroll to them and run again to check their icons.' : '');
  $('undo').hidden = !items.length;
  $('list').replaceChildren(...items.map(({ id, name, why }) => {
    const row = document.createElement('li'), text = document.createElement('div'), reason = document.createElement('small');
    reason.textContent = `from ${why}`;
    text.append(name, reason);
    const button = (label, act) => { const b = document.createElement('button'); b.textContent = label; b.setAttribute('aria-label', `${label} ${name}`); b.onclick = act; return b; };
    row.append(text, button('Show', async () => {
      await call(n => handrail.show(n), id);
      // Closing the popup puts the person on the control, and a screen reader reads it out.
      window.close();
    }), button('Undo', async () => {
      await call(n => handrail.undo(n), id);
      // Keep the person's place in the list.
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      $('status').textContent = `Removed ${name}.`;
      $('undo').hidden = !next;
      (next?.querySelector('button:last-child') || $('run')).focus();
    }));
    return row;
  }));
}

const SITES = { origins: ['http://*/*', 'https://*/*'] };
// Chrome needs this wider permission before it lets stage 2 of the icon recognizer see the page without a click.
const ALL = { origins: ['<all_urls>'] };
$('always').onchange = async () => {
  const on = $('always').checked;
  if (outdated) { $('always').checked = false; $('status').textContent = RELOAD; return; }
  // Chrome may close this popup while it asks; background.js finishes the job either way.
  const done = on ? await chrome.permissions.request(ALL) : await chrome.permissions.remove({ origins: [...ALL.origins, ...SITES.origins] });
  $('always').checked = await chrome.permissions.contains(SITES);
  if (done) $('status').textContent = on ? 'On. Reload open pages to start.' : 'Off. Reload open pages to clear added names.';
};
$('hint').onchange = async () => {
  await chrome.storage.local.set({ hint: $('hint').checked });
  await call(on => globalThis.handrail?.hint?.(on), $('hint').checked).catch(() => {});
};
(async () => {
  $('hint').checked = (await chrome.storage?.local.get('hint'))?.hint === true;
  const key = (await chrome.commands?.getAll())?.find(c => c.name === '_execute_action')?.shortcut;
  $('keys').textContent = key ? `Open HandRail with ${key}. Change it at chrome://extensions/shortcuts.` : 'Set a keyboard shortcut at chrome://extensions/shortcuts.';
  if (outdated) $('status').textContent = RELOAD;
  $('always').checked = await chrome.permissions.contains(SITES);
  if (!started && $('always').checked && !await chrome.permissions.contains(ALL)) $('status').textContent = 'To let Always run recognize more icons, turn it off and on again.';
  const now = await call(() => globalThis.handrail?.state()).catch(() => null);
  if (!started && now?.items.some(i => i.active)) render(now);
})();
