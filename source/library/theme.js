import { extension, readText } from './unpack.js';

const GAME_URL = new URL('https://tetr.io/');

function skipToken(css, i) {
  if (css.startsWith('/*', i)) {
    let end = css.indexOf('*/', i + 2);
    return end == -1 ? css.length : end + 2;
  }
  let quote = css[i];
  if (quote == '"' || quote == "'") {
    i++;
    while (i < css.length && css[i] != quote) i += css[i] == '\\' ? 2 : 1;
  }
  return i + 1;
}

function matchesGame(condition) {
  let functions = /(url-prefix|url|domain|regexp)\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi;
  for (let [_, type, dquoted, squoted, unquoted] of condition.matchAll(functions)) {
    let value = dquoted ?? squoted ?? unquoted;
    switch (type.toLowerCase()) {
      case 'url': if (GAME_URL.href == value) return true; break;
      case 'url-prefix': if (GAME_URL.href.startsWith(value)) return true; break;
      case 'domain': if (GAME_URL.hostname == value) return true; break;
      case 'regexp':
        if (new RegExp(`^(?:${value.replace(/\\\\/g, '\\')})$`).test(GAME_URL.href)) return true;
        break;
    }
  }
  return false;
}

function applyDocumentRules(css) {
  let out = '';
  let last = 0;
  let i = 0;
  while (i < css.length) {
    let rule = css[i] == '@' && /^@(?:-moz-)?document\b/i.exec(css.slice(i, i + 16));
    if (!rule) {
      i = skipToken(css, i);
      continue;
    }
    let open = i;
    while (open < css.length && css[open] != '{') open = skipToken(css, open);
    let close = open;
    for (let depth = 0; close < css.length; close = skipToken(css, close)) {
      if (css[close] == '{') depth++;
      if (css[close] == '}' && --depth == 0) break;
    }
    if (close >= css.length) break;
    let condition = css.slice(i + rule[0].length, open);
    out += css.slice(last, i) + (matchesGame(condition) ? css.slice(open + 1, close) : '');
    i = last = close + 1;
  }
  return out + css.slice(last);
}

function resolvePath(from, relative) {
  let path = from.split('/').slice(0, -1);
  for (let part of relative.split(/[?#]/)[0].split('/')) {
    if (part == '..') path.pop();
    else if (part != '.') path.push(part);
  }
  return path.join('/');
}

function inlineAssets(css, cssName, assets) {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (match, _quote, target) => {
    if (/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(target)) return match;
    let data = assets[resolvePath(cssName, target)];
    return data ? `url("${data}")` : match;
  });
}

export default function readTheme(files) {
  let sorted = files.slice().sort((a, b) => a.name < b.name ? -1 : 1);
  let styles = sorted.filter(file => extension(file.name) == 'css');
  let scripts = sorted.filter(file => extension(file.name) == 'js');
  if (!styles.length && !scripts.length)
    throw new Error('No .css or .js files in that theme');

  let assets = {};
  for (let file of files)
    if (!styles.includes(file) && !scripts.includes(file)) assets[file.name] = file.data;

  return {
    css: styles.map(file => ({
      name: file.name,
      code: inlineAssets(applyDocumentRules(readText(file)), file.name, assets)
    })),
    js: scripts.map(file => ({ name: file.name, code: readText(file) })),
    assets: scripts.length ? assets : {}
  };
}
