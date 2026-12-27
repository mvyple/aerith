const Store = require('electron-store');
const profiles = require('./aerith-profiles.js');

let colors, image, shownImage;

function read(key) {
  return new Store({ name: 'tpkey-' + key, cwd: profiles.folderFor(key) }).get('value');
}

function luminance(hex) {
  let [r, g, b] = hex.match(/[0-9a-f]{2}/gi)
    .map(part => parseInt(part, 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

function contrast(a, b) {
  let [dark, light] = [luminance(a), luminance(b)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

const blackOrWhite = color => contrast(color, '#000000') > contrast(color, '#ffffff') ? '#000000' : '#ffffff';

function themeRules({ background, text, accent }) {
  let isLight = blackOrWhite(background) == '#000000';
  // never let the text blend in
  if (contrast(background, text) < 3) text = blackOrWhite(background);
  return `:root {
    color-scheme: ${isLight ? 'light' : 'dark'};
    --surface: ${background};
    --on-surface: ${text};
    --primary: ${accent};
    --on-primary: ${blackOrWhite(accent)};
  }`;
}

module.exports = function applyAppearance(theme = read('uiTheme'), background) {
  if (!colors) {
    colors = new CSSStyleSheet();
    image = new CSSStyleSheet();
    document.adoptedStyleSheets = [colors, image];
  }
  if (background === undefined && window == window.top) background = read('uiBackground');

  colors.replaceSync((theme ? themeRules(theme) : '') + (background ? `:root {
    --dim: ${theme?.dim ?? 60}%;
    --main-background: color-mix(in srgb, var(--surface-low) 60%, transparent);
  }` : ''));
  if (background == shownImage) return;
  shownImage = background;
  image.replaceSync(background ? `body {
    background:
      linear-gradient(color-mix(in srgb, var(--surface) var(--dim), transparent) 0 0),
      url("${background}") center / cover;
  }` : '');
};
