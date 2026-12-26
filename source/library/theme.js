import { extension, readText } from './unpack.js';
import '../shared/document-rules.js';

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
      code: inlineAssets(window.applyDocumentRules(readText(file)), file.name, assets)
    })),
    js: scripts.map(file => ({ name: file.name, code: readText(file) })),
    assets: scripts.length ? assets : {}
  };
}
