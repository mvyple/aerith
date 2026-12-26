// apse files, a zip of a whole profile
import '../lib/jszip.min.js';
import { Staging, prepare, isOutdated, THEME_KEY, INSTALLED_KEY } from './install.js';
import { unusedName } from './profiles.js';

const FORMAT = 1;
const MAX_CHARACTERS = 1024 ** 3;
// can break or lag the game
const PRIVATE_KEYS = [
  'enableCustomJs',
  'customJs',
  'winterCompatEnabled',
  'musicGraphNodeLimit',
  'musicGraphReportedEventRateLimit',
  'musicGraphHardEventRateLimit'
];

export async function exportSetup(name, isIncluded) {
  const keys = browser.aerith.profiles.keys().filter(isIncluded);
  const { [INSTALLED_KEY]: installed, ...content } = await browser.storage.local.get(keys);

  const zip = new JSZip();
  zip.file('setup.json', JSON.stringify({
    format: FORMAT,
    name,
    installed: Object.values(installed || {})
  }, null, 2));
  for (const [key, value] of Object.entries(content))
    if (value != null && !PRIVATE_KEYS.includes(key))
      zip.file(`data/${key}.json`, JSON.stringify(value));
  return await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

async function readZip(file) {
  let zip, manifest;
  try {
    zip = await JSZip.loadAsync(file);
    manifest = JSON.parse(await zip.file('setup.json').async('string'));
  } catch (ex) {
    console.error(ex);
    throw new Error('That isn\'t an Aerith setup file');
  }
  if (!(manifest.format <= FORMAT))
    throw new Error('That setup was made with a newer version of Aerith');

  const data = {};
  let characters = 0;
  for (const entry of Object.values(zip.files)) {
    const key = /^data\/([A-Za-z0-9\-_]+)\.json$/.exec(entry.name)?.[1];
    if (!key) continue;
    const json = await entry.async('string');
    characters += json.length;
    if (characters > MAX_CHARACTERS) throw new Error('That setup is too big');
    data[key] = JSON.parse(json);
  }
  return { manifest, data };
}

function readTheme({ id, name, css, js, assets }) {
  const sources = list => (Array.isArray(list) ? list : [])
    .filter(source => typeof source?.code == 'string')
    .map(({ name, code }) => ({ name: String(name), code }));
  return {
    id: /^[\w-]{1,64}$/.test(id) ? id : 'shared-theme',
    name: String(name || 'Shared theme').slice(0, 60),
    css: sources(css),
    js: sources(js),
    assets: Object.fromEntries(Object.entries(assets || {}).filter(([, url]) => /^data:/.test(url)))
  };
}

async function downloadTheme(id, library) {
  const item = library.find(item => item.id == id && item.type == 'theme');
  if (!item) return null;
  const bytes = await browser.aerith.fetchFile(item.file.url);
  const { values } = await prepare(item, [{ name: item.file.name, bytes }]);
  return { theme: values[THEME_KEY], file: item.file.url };
}

async function readSetup(file) {
  const { manifest, data } = await readZip(file);
  const problems = [];

  const staging = new Staging();
  await window.sanitizeAndLoadTPSE(data, staging);
  const { values } = staging;
  values.version = data.version;
  if (typeof data.customCss == 'string') {
    values.customCss = data.customCss;
    values.enableCustomCss = data.enableCustomCss === true;
  }

  let library = [];
  try {
    library = await browser.aerith.fetchIndex();
  } catch (ex) {
    console.error(ex);
    problems.push('The library couldn\'t be reached, so nothing was checked for updates.');
  }

  let isApproved = false;
  let themeFile = '';
  if (data[THEME_KEY]) {
    values[THEME_KEY] = readTheme(data[THEME_KEY]);
    try {
      const newest = await downloadTheme(values[THEME_KEY].id, library);
      if (newest) {
        values[THEME_KEY] = newest.theme;
        themeFile = newest.file;
        isApproved = true;
      }
    } catch (ex) {
      console.error(ex);
      problems.push('Its theme couldn\'t be downloaded from the library, so it\'s using the copy in the file.');
    }
  }

  const installed = {};
  for (const { id, name, author, type, file, keys } of Array.isArray(manifest.installed) ? manifest.installed : []) {
    const present = Array.isArray(keys) ? keys.filter(key => key != THEME_KEY && values[key] != null) : [];
    const item = library.find(item => item.id == id) || (!library.length && { id, name, author, type });
    if (!item || !present.length || !/^[\w-]{1,64}$/.test(id)) continue;
    installed[id] = {
      id,
      name: String(item.name),
      author: String(item.author),
      type: String(item.type),
      file: String(file),
      keys: present
    };
  }
  // has to be listed so it can be removed
  if (values[THEME_KEY]) {
    const { id, name } = values[THEME_KEY];
    const source = [...library, ...(manifest.installed || [])].find(item => item?.id == id);
    installed[id] = {
      id,
      name,
      author: String(source?.author || 'unknown'),
      type: 'theme',
      file: themeFile,
      keys: [THEME_KEY]
    };
  }
  values[INSTALLED_KEY] = installed;
  const outdated = Object.values(installed).filter(entry => isOutdated(entry, library)).map(({ name }) => name);
  if (outdated.length)
    problems.push(`There's a newer version in the library of: ${outdated.join(', ')}. You can update after switching.`);

  return {
    name: String(manifest.name || 'Shared setup').slice(0, 40),
    values,
    hasScript: !!values[THEME_KEY]?.js.length,
    isApproved,
    problems
  };
}

export const isSetup = file => /\.apse$/i.test(file.name);

export async function openSetup(file) {
  try {
    const { name: savedName, values, hasScript, isApproved, problems } = await readSetup(file);
    if (hasScript && !await confirm(
      (isApproved
        ? 'This setup\'s theme runs code. '
        : 'This setup\'s theme runs code, and it isn\'t from the library, so nobody has checked it. ') +
      'It can do anything in the game as you, including on your account, and possibly on your PC. ' +
      'Only continue if you trust its author.'
    )) return;
    const name = unusedName(savedName);
    const id = browser.aerith.profiles.create(name, values);
    const text = [`Added "${name}" as a new profile.`, ...problems, 'Switch to it now?'];
    if (await confirm(text.join('\n\n'))) window.top.postMessage({ switchProfile: id }, '*');
  } catch (ex) {
    console.error(ex);
    alert(ex.message || ex);
  }
}
