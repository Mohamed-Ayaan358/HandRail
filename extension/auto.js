// Runs on every page while "Always run" is on: names controls after load, then again when the page changes.
(() => {
  if (globalThis.handrailAuto) return;
  globalThis.handrailAuto = true;
  let ready = false, timer = 0, last = -2000, busy = false, skip = true;

  async function pass() {
    if (busy || skip || document.hidden) return;
    busy = true;
    try {
      handrail.refresh();
      if (handrail.unnamed()) {
        if (!ready) { handrailIcons.load(await chrome.runtime.sendMessage('weights')); ready = true; }
        // The person may have skipped this site meanwhile.
        if (!skip) handrail.run();
        const request = !skip && handrail.toLookAt();
        if (request) { const answer = await chrome.runtime.sendMessage(request); if (!skip) handrail.saw(answer); }
      } else handrail.recallPictures();
      await handrailMemory.write();
    } catch { watch.disconnect(); /* the extension was reloaded or turned off */ }
    busy = false;
    last = performance.now();
  }
  // Wait for the page to settle, and never run more than once every two seconds.
  function soon() {
    if (timer || skip) return;
    timer = setTimeout(() => { timer = 0; pass(); }, Math.max(600, 2000 - (performance.now() - last)));
  }
  const watch = new MutationObserver(soon);
  watch.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'href', 'src', 'd', 'hidden', 'style', 'aria-expanded'] });
  document.addEventListener('visibilitychange', soon);
  // Stage 2 of the icon recognizer only sees what is on screen, so look again after scrolling.
  document.addEventListener('scroll', soon, { passive: true, capture: true });
  const settings = async () => {
    const before = skip;
    skip = (await handrailMemory.read()).skip;
    if (skip && !before) handrail.undo();
    if (!skip && before) { handrail.allow(); soon(); }
  };
  chrome.storage.onChanged.addListener(changes => { if (changes.hint || changes.pictures || changes[handrailMemory.key]) settings().catch(() => {}); });
  settings().catch(() => {});
})();
