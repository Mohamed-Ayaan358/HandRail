// Reads what HandRail saved for this site, and passes new things to background.js to save. Nothing is saved in private windows.
globalThis.handrailMemory = {
  key: `site ${location.origin}`,
  async read() {
    const { [this.key]: site = {}, pictures, hint } = await chrome.storage.local.get([this.key, 'pictures', 'hint']), day = Math.floor(Date.now() / 864e5);
    const names = Object.fromEntries(Object.entries(site.names || {}).filter(([, v]) => day - v[1] < 30).map(([k, v]) => [k, v[0]]));
    const no = Object.fromEntries(Object.entries(site.no || {}).filter(([, v]) => day - v < 30));
    handrail.hint(hint === true);
    handrail.recall({ names, no }, pictures === true);
    return { skip: site.skip === true, saved: Object.keys(names).length + Object.keys(no).length };
  },
  async write() {
    const save = handrail.toSave();
    if (save && location.origin !== 'null' && !chrome.extension.inIncognitoContext) await chrome.runtime.sendMessage({ origin: location.origin, save });
  },
};
