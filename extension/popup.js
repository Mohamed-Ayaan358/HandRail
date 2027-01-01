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
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['icons.js', 'handrail.js', 'memory.js'] });
    let found = await call(async data => { handrailIcons.load(data); await handrailMemory.read(); handrail.refresh(); return handrail.run({ again: true }); }, await chrome.runtime.sendMessage('weights'));
    const request = await call(() => handrail.toLookAt());
    if (request) found = await call(answer => handrail.saw(answer), await chrome.runtime.sendMessage({ ...request, tab: { id: tab.id, windowId: tab.windowId } }));
    render(found);
    if ($('pictures').checked) await describe({ id: tab.id, windowId: tab.windowId });
    await save();
  } catch (error) {
    // Expected on Chrome's own pages, so say so here instead of logging it as an error.
    const blocked = /cannot (access|be scripted)|chrome:|web store|gallery/i.test(error.message);
    $('status').textContent = blocked ? 'HandRail can’t run on this page. Chrome blocks extensions on its own pages and the Web Store. Open a normal website and try again.' : `Something went wrong: ${error.message}`;
    if (!blocked) console.error(error);
  }
};
$('undo').onclick = async () => {
  turn++;
  await call(() => handrail.undo());
  render({ unknown: 0, items: [] });
  $('status').textContent = 'All names removed.';
  $('run').focus();
};

// What is saved for this site, and the switch for skipping it under "Always run".
const save = async () => { await call(() => handrailMemory.write()); await site(); };
async function site() {
  const here = await call(() => ({ origin: location.origin, host: location.hostname })).catch(() => null);
  if (!here?.host) return null;
  const { [`site ${here.origin}`]: kept = {} } = await chrome.storage.local.get(`site ${here.origin}`);
  $('skipper').hidden = !$('always').checked;
  $('skipname').textContent = `Skip ${here.host} when always running`;
  $('skip').checked = kept.skip === true;
  $('forget').hidden = !Object.keys(kept.names || {}).length && !Object.keys(kept.no || {}).length;
  return here;
}
$('skip').onchange = async () => {
  const here = await site(), skip = !$('skip').checked;
  await chrome.runtime.sendMessage({ origin: here.origin, save: { skip } });
  await site();
  $('status').textContent = skip ? `${here.host} will be skipped.` : `${here.host} will no longer be skipped.`;
  if (skip) { $('list').replaceChildren(); $('undo').hidden = true; }
};
$('forget').onclick = async () => {
  const here = await site();
  await chrome.runtime.sendMessage({ origin: here.origin, save: 'forget' });
  await call(() => globalThis.handrail?.recall({}));
  await site();
  $('status').textContent = `Forgot everything saved for ${here.host}.`;
  $('run').focus();
};

// Describe the pictures on screen one at a time. Closing the popup stops it and keeps what is done.
let turn = 0;
async function describe(tab) {
  const mine = ++turn, total = Math.min(10, await call(() => handrail.pictures()));
  if (total < 0) return void ($('status').textContent += ' Pictures are described only on English pages for now.');
  if (!total) return void ($('status').textContent += ' No pictures on screen need a description.');
  const model = await chrome.runtime.sendMessage('model');
  if (model !== 'ready') return void ($('status').textContent += ` ${PROBLEM[model]}`);
  $('status').textContent += ` Describing ${total} ${total === 1 ? 'picture' : 'pictures'}…`;
  let found, done = 0;
  for (let n = 0; n < total && mine === turn; n++) {
    const next = await call(() => handrail.nextPicture());
    if (!next) break;
    const picture = await chrome.runtime.sendMessage({ box: next.box, width: next.width, height: next.height, tab });
    if (!picture || !await call(() => handrail.still())) continue;
    const answer = await chrome.runtime.sendMessage({ picture, title: next.title, heading: next.heading, nearby: next.nearby });
    if (mine !== turn) return;
    if (answer.failed) { $('status').textContent = 'The local model stopped answering. Check that Ollama is still running.'; return; }
    found = await call(text => handrail.described(text), answer.text);
    await save();
    if (answer.text) done++;
  }
  if (mine !== turn) return;
  if (found) render(found);
  $('status').textContent += ` ${done} of ${total} ${total === 1 ? 'picture' : 'pictures'} described.`;
}
const PROBLEM = {
  'not running': 'Pictures were skipped because Ollama isn’t running on this computer.',
  'no model': 'Pictures were skipped because the model isn’t installed. Run: ollama pull qwen3-vl:2b-instruct',
  blocked: 'Pictures were skipped because Ollama doesn’t accept browser extensions yet. Start it with OLLAMA_ORIGINS=chrome-extension://*',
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
      await save();
      // Keep the person's place in the list.
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      $('status').textContent = `Removed ${name.replace(/\.$/, '')}.`;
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
  await site();
  if (done) $('status').textContent = on ? 'On. Reload open pages to start.' : 'Off. Reload open pages to clear added names.';
};
$('hint').onchange = async () => {
  await chrome.storage.local.set({ hint: $('hint').checked });
  await call(on => globalThis.handrail?.hint?.(on), $('hint').checked).catch(() => {});
};
const LOCAL = { origins: ['http://127.0.0.1/*'] };
$('pictures').onchange = async () => {
  if (outdated) { $('pictures').checked = false; $('status').textContent = RELOAD; return; }
  turn++;
  if ($('pictures').checked && !await chrome.permissions.request(LOCAL)) $('pictures').checked = false;
  const on = $('pictures').checked;
  await chrome.storage.local.set({ pictures: on });
  if (!on) return;
  const model = await chrome.runtime.sendMessage('model');
  $('status').textContent = model === 'ready' ? 'Ready. Press “Name unlabeled controls” to describe the pictures on screen too.' : PROBLEM[model].replace('Pictures were skipped because ', '').replace(/^./, c => c.toUpperCase());
};
(async () => {
  $('pictures').checked = (await chrome.storage?.local.get('pictures'))?.pictures === true && await chrome.permissions.contains(LOCAL);
  $('hint').checked = (await chrome.storage?.local.get('hint'))?.hint === true;
  const key = (await chrome.commands?.getAll())?.find(c => c.name === '_execute_action')?.shortcut;
  $('keys').textContent = key ? `Open HandRail with ${key}. Change it at chrome://extensions/shortcuts.` : 'Set a keyboard shortcut at chrome://extensions/shortcuts.';
  if (outdated) $('status').textContent = RELOAD;
  $('always').checked = await chrome.permissions.contains(SITES);
  if (!started && $('always').checked && !await chrome.permissions.contains(ALL)) $('status').textContent = 'To let Always run recognize more icons, turn it off and on again.';
  if (!outdated) await site();
  const now = await call(() => globalThis.handrail?.state()).catch(() => null);
  if (!started && now?.items.some(i => i.active)) render(now);
})();
