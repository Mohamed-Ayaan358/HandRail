// "Always run" is on exactly while the extension holds permission for all sites.
const SITES = { origins: ['http://*/*', 'https://*/*'] };
const SCRIPT = { id: 'auto', matches: SITES.origins, js: ['icons.js', 'handrail.js', 'auto.js'], runAt: 'document_idle' };

async function sync() {
  const on = await chrome.permissions.contains(SITES), registered = (await chrome.scripting.getRegisteredContentScripts({ ids: ['auto'] })).length > 0;
  if (on && !registered) await chrome.scripting.registerContentScripts([SCRIPT]);
  if (!on && registered) await chrome.scripting.unregisterContentScripts({ ids: ['auto'] });
}
// One at a time, so two events can't register the script twice.
let queue = Promise.resolve();
const update = () => { queue = queue.then(sync).catch(console.error); };
chrome.permissions.onAdded.addListener(update);
chrome.permissions.onRemoved.addListener(update);
chrome.runtime.onInstalled.addListener(update);
chrome.runtime.onStartup.addListener(update);

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message !== 'weights') return;
  weights().then(reply);
  return true;
});
async function weights() {
  const bytes = new Uint8Array(await (await fetch('icons.bin')).arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}
