(() => {
  let isReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (window.name || isReduced) return;

  let { body } = document;
  body.classList.add('opening');
  if (navigator.hardwareConcurrency > 4) body.classList.add('can-blur');
  let logo = new Image();
  logo.src = 'aerith-logo.png';
  logo.className = 'splash';
  body.append(logo);

  let start = performance.now();
  let timeout = setTimeout(reveal, 3000);
  function reveal() {
    requestAnimationFrame(() => {
      body.classList.replace('opening', 'opened');
      setTimeout(() => {
        logo.remove();
        body.classList.remove('opened', 'can-blur');
      }, 400);
    });
  }
  window.finishSplash = () => {
    clearTimeout(timeout);
    timeout = setTimeout(reveal, Math.max(150, 500 - (performance.now() - start)));
  };
})();
