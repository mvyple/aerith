const pending = new Map();
let nextId = 0;

function ask(kind, text) {
  return new Promise(res => {
    pending.set(++nextId, res);
    window.top.postMessage({ dialog: { id: nextId, kind, text: String(text) } }, '*');
  });
}

module.exports = function setup() {
  window.alert = text => ask('alert', text);
  window.confirm = text => ask('confirm', text);
  window.addEventListener('message', ({ data }) => {
    if (!data?.dialogAnswer) return;
    let { id, value } = data.dialogAnswer;
    pending.get(id)?.(value);
    pending.delete(id);
  });

  if (window == window.top) return;
  window.addEventListener('DOMContentLoaded', () => {
    window.top.postMessage({ panelTitle: document.title }, '*');
    new ResizeObserver(() => {
      window.top.postMessage({ panelHeight: Math.ceil(document.body.getBoundingClientRect().height) }, '*');
    }).observe(document.body);
  });
  window.addEventListener('keydown', evt => {
    if (evt.key == 'Escape' && !evt.defaultPrevented)
      window.top.postMessage({ panelEscape: true }, '*');
  });
}
