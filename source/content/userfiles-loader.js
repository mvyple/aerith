(async () => {
  if (window.location.origin != 'https://tetr.io') return;
  let res = await browser.storage.local.get([
    'tetrioPlusEnabled',
    'enableCustomCss',
    'enableCustomJs',
    'customJs'
  ]);
  if (!res.tetrioPlusEnabled) return;

  let files = browser.aerith.readUserFiles();
  if (res.customJs) files.unshift({ name: 'custom.js', code: res.customJs });
  for (let { name, code } of files) {
    let isCss = /\.css$/i.test(name);
    if (!(isCss ? res.enableCustomCss : res.enableCustomJs)) continue;
    let element = document.createElement(isCss ? 'style' : 'script');
    element.textContent = isCss
      ? window.applyDocumentRules(code)
      : code + '\n//# sourceURL=userfiles/' + encodeURI(name);
    document.head.appendChild(element);
  }
})().catch(ex => console.error('Failed to load custom JS or userfiles', ex));
