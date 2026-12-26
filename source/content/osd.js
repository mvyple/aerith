(async () => {
  if (window.location.pathname != '/') return;
  let storage = await getDataSourceForDomain(window.location);
  let slots = [
    'moveLeft', 'moveRight', 'softDrop', 'hardDrop',
    'rotateCW', 'rotateCCW', 'rotate180', 'hold'
  ].flatMap(key => [key, key + '_pressed']).concat('resize');
  let opts = await storage.get([
    'tetrioPlusEnabled', 'enableOSD', 'useOldOSDIcons',
    ...slots.map(slot => 'osdIcon_' + slot)
  ]);
  if (!opts.tetrioPlusEnabled || !opts.enableOSD) return;

  let script = document.createElement('script');
  script.src = browser.runtime.getURL("source/injected/osd.js");
  document.head.appendChild(script);

  let customIcons = {};
  for (let slot of slots) {
    let icon = opts['osdIcon_' + slot];
    if (/^data:image\/[\w.+-]+;base64,[A-Za-z0-9+/=]+$/.test(icon)) customIcons[slot] = icon;
  }

  window.addEventListener("getBaseIconURL", function dispatchConfig() {
    let iconSet = opts.useOldOSDIcons ? 'old' : 'new';
    window.dispatchEvent(new CustomEvent("baseIconURL", {
      detail: JSON.stringify({
        iconSet: iconSet,
        baseIconURL: browser.runtime.getURL(`resources/osd/${iconSet}/`),
        customIcons
      })
    }));
  }, false);
})().catch(console.error);
