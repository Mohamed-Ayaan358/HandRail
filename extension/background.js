importScripts('icons.js');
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
  if (message === 'weights') weights().then(reply);
  else if (message.boxes) look(message, message.tab || sender.tab).catch(() => []).then(icons => reply({ request: message.request, icons }));
  else return;
  return true;
});
async function weights() {
  const bytes = new Uint8Array(await (await fetch('icons-stage1.bin')).arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}

// Stage 2 of the icon recognizer: take a picture of the visible page, cut out each control, and look at its icon.
// The picture stays in memory only and is dropped straight after.
let turn = Promise.resolve();
function look(request, tab) {
  const work = turn.then(() => lookNow(request, tab));
  // Chrome allows two pictures a second.
  turn = work.catch(() => {}).then(() => new Promise(done => setTimeout(done, 550)));
  return work;
}
let loaded;
async function lookNow({ boxes, width, height }, { id, windowId }) {
  const front = async () => (await chrome.tabs.get(id)).active;
  loaded ||= fetch('icons-stage2.bin').then(r => r.arrayBuffer()).then(handrailIcons.loadScreen);
  await loaded;
  if (!await front()) return [];
  const picture = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
  // The person may have switched tabs meanwhile.
  if (!await front()) return [];
  const image = await createImageBitmap(await (await fetch(picture)).blob()), scale = image.width / width;
  // A picture shaped differently from the page (such as in DevTools' phone view) would be cut in the wrong places.
  if (Math.abs(image.height / scale - height) > 3) return [];
  const icons = boxes.map(b => {
    const [x, y, w, h] = [b.x, b.y, b.w, b.h].map(v => Math.round(v * scale));
    if (w < 8 || h < 8 || Math.max(w, h) > 400) return null;
    const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    g.drawImage(image, -x, -y);
    return handrailIcons.recognizeScreen(g.getImageData(0, 0, w, h));
  });
  image.close();
  return icons;
}
