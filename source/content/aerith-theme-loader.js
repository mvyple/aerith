(async () => {
  if (window.location.origin != 'https://tetr.io') return;
  let { tetrioPlusEnabled, aerithTheme } = await browser.storage.local.get([
    'tetrioPlusEnabled',
    'aerithTheme'
  ]);
  if (!tetrioPlusEnabled || !aerithTheme) return;

  for (let { code } of aerithTheme.css) {
    let style = document.createElement('style');
    style.textContent = code;
    document.head.appendChild(style);
  }

  if (!aerithTheme.js.length) return;
  window.aerithTheme = { name: aerithTheme.name, assets: aerithTheme.assets };
  for (let { name, code } of aerithTheme.js) {
    let script = document.createElement('script');
    script.textContent = code + '\n//# sourceURL=aerith-theme/' + encodeURI(name);
    document.head.appendChild(script);
    script.remove();
  }
})().catch(ex => console.error('Failed to load theme', ex));
