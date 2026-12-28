// Runs on every page while "Always run" is on: names controls after load, then again when the page changes.
(() => {
  if (globalThis.handrailAuto) return;
  globalThis.handrailAuto = true;
  let ready = false, timer = 0, last = -2000, busy = false;

  async function pass() {
    if (busy || document.hidden) return;
    busy = true;
    try {
      handrail.refresh();
      if (handrail.unnamed()) {
        if (!ready) { handrail.hint((await chrome.storage.local.get('hint')).hint === true); handrailIcons.load(await chrome.runtime.sendMessage('weights')); ready = true; }
        handrail.run();
        const request = handrail.toLookAt();
        if (request) handrail.saw(await chrome.runtime.sendMessage(request));
      }
    } catch { watch.disconnect(); /* the extension was reloaded or turned off */ }
    busy = false;
    last = performance.now();
  }
  // Wait for the page to settle, and never run more than once every two seconds.
  function soon() {
    if (timer) return;
    timer = setTimeout(() => { timer = 0; pass(); }, Math.max(600, 2000 - (performance.now() - last)));
  }
  const watch = new MutationObserver(soon);
  watch.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'href', 'src', 'd', 'hidden', 'style', 'aria-expanded'] });
  document.addEventListener('visibilitychange', soon);
  chrome.storage.onChanged.addListener(changes => { if (changes.hint) handrail.hint(changes.hint.newValue === true); });
  // Stage 2 of the icon recognizer only sees what is on screen, so look again after scrolling.
  document.addEventListener('scroll', soon, { passive: true, capture: true });
  soon();
})();
