(() => {
  if (!browser.electron) return;

  let icon = path => `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${path}"/></svg>`;
  let bar = document.createElement('div');
  bar.className = 'titlebar';
  bar.innerHTML = `
    <button data-action="minimize" aria-label="Minimize">${icon('M2 6h8')}</button>
    <button data-action="maximize" aria-label="Maximize">
      ${icon('M3 2h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z')}
      ${icon('M2.5 4h4.500a1 1 0 0 1 1 1v4.500a1 1 0 0 1-1 1H2.500a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 1.500h5.500a1 1 0 0 1 1 1V8')}
    </button>
    <button data-action="close" aria-label="Close window">${icon('M2.500 2.500l7 7M9.500 2.500l-7 7')}</button>
  `;
  bar.addEventListener('click', evt => {
    let button = evt.target.closest('button');
    if (button) browser.aerith.controlWindow(button.dataset.action);
  });
  document.body.append(bar);

  function onResize() {
    let isMaximized = window.outerWidth >= screen.availWidth && window.outerHeight >= screen.availHeight;
    bar.classList.toggle('maximized', isMaximized);
  }
  window.addEventListener('resize', onResize);
  onResize();
})();
