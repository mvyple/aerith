import '../shared/migrate.js';
import '../shared/tpse-sanitizer.js';
import * as sfx from '../importers/sfx/encodeFromFiles.js';
import { loaders, guessFormat } from '../importers/skin/automatic.js';
import { KEYS } from '../importers/generic-texture.js';
import unpack, { basename, extension, readText } from './unpack.js';
import { textureKey, textureData } from './textures.js';
import readTheme from './theme.js';

const SKIN_KEYS = ['skin', 'skinAnim', 'skinAnimMeta'];
const GHOST_KEYS = ['ghost', 'ghostAnim', 'ghostAnimMeta'];
const SFX_KEYS = ['customSounds', 'customSoundAtlas'];
const TEXTURE_KEYS = Object.values(KEYS).map(({ storagekey }) => storagekey);
const CONTENT_KEYS = [...SKIN_KEYS, ...GHOST_KEYS, ...SFX_KEYS, ...TEXTURE_KEYS];
export const THEME_KEY = 'aerithTheme';
export const INSTALLED_KEY = 'aerithInstalled';

const formatOf = entry => ({ tetrio: 'tetrioraster' }[entry.format] || entry.format);

const storage = browser.storage.local;

export async function getInstalled() {
  return (await storage.get(INSTALLED_KEY))[INSTALLED_KEY] || {};
}

export function isOutdated({ id, file }, library) {
  return library.some(item => item.id == id && item.file.url && item.file.url != file);
}

export class Staging {
  values = {};
  async get(keys) {
    return Object.fromEntries([keys].flat().map(key => [key, this.values[key]]));
  }
  async set(pairs) {
    Object.assign(this.values, pairs);
  }
  async remove(keys) {
    for (const key of [keys].flat()) delete this.values[key];
  }
}

async function stageTPSE(file, staging) {
  const pack = new Staging();
  await window.sanitizeAndLoadTPSE(JSON.parse(readText(file)), pack);
  // skip settings
  for (const key of CONTENT_KEYS)
    if (pack.values[key] != null) staging.values[key] = pack.values[key];
}

const isGhost = file => /ghost/i.test(basename(file.name));

async function stageSkin(files, format, staging) {
  const load = (loader, file) => loader.load([file], staging, { delay: 30, combine: true });
  const connected = /connected/.test(format || '') || files.some(file => /connected/i.test(file.name) && !/unconnected/i.test(file.name));

  if (files.length == 2 && files.filter(isGhost).length == 1 && files.every(file => file.image.width == file.image.height)) {
    const ghost = files.find(isGhost);
    const minos = files.find(file => file != ghost);
    await load(connected ? loaders.tetrio61connected : loaders.tetrio61, minos);
    await load(connected ? loaders.tetrio61connectedghost : loaders.tetrio61ghost, ghost);
    return;
  }

  const loader = loaders[format] || loaders[guessFormat(files)];
  if (!loader) throw new Error('Couldn\'t tell what kind of block skin that is');
  await loader.load(files, staging, { delay: 30, combine: true });
}

async function stageContent(entry, files, staging, log) {
  const packs = files.filter(file => extension(file.name) == 'tpse');
  for (const file of packs) await stageTPSE(file, staging);

  const audio = files.filter(file => file.type.startsWith('audio/'));
  if (audio.length) {
    log('This may take a while…');
    const { modified } = await sfx.load(audio, staging);
    if (!modified.length) throw new Error('None of those sounds have names the game knows');
  }

  const images = files.filter(file => file.type.startsWith('image/'));
  const fonts = files.filter(file => extension(file.name) == 'fnt');
  if (entry.type == 'font') {
    if (images.length != 1 || fonts.length != 1) throw new Error('A font needs one .png and one .fnt');
    await staging.set({ font_hun_png: images[0].data, font_hun_fnt: fonts[0].data });
    return;
  }

  const isMinos = entry.type == 'skin' && images.length && loaders[formatOf(entry)?.replace(/multi$/, '')];
  const textures = isMinos ? [] : [...images, ...fonts].filter(textureKey);
  if (textures.length) {
    for (const file of textures) await staging.set({ [textureKey(file)]: textureData(file) });
  } else if (images.length) {
    await stageSkin(images, formatOf(entry), staging);
  }
}

export async function prepare(entry, downloaded, log = () => {}) {
  log('Unpacking…');
  const files = await unpack(downloaded);
  const staging = new Staging();

  if (entry.type == 'theme') {
    const { css, js, assets } = readTheme(files);
    await staging.set({ [THEME_KEY]: { id: entry.id, name: entry.name, css, js, assets } });
  } else {
    await stageContent(entry, files, staging, log);
  }

  const { values } = staging;
  if (!Object.values(values).some(value => value != null))
    throw new Error('There\'s nothing in there that Aerith can install yet');

  if (values.skin) for (const key of [...SKIN_KEYS, ...GHOST_KEYS]) values[key] ??= null;

  const owned = new Set(Object.values(await getInstalled()).flatMap(({ keys }) => keys));
  const unowned = Object.keys(values).filter(key => !owned.has(key));
  const current = await storage.get(unowned);
  return {
    values,
    replacesOwn: unowned.some(key => current[key] != null),
    hasScript: !!values[THEME_KEY]?.js.length
  };
}

function settingsFor(values) {
  return {
    ...(values.customSounds && { sfxEnabled: true }),
    ...((values.skinAnim || values.ghostAnim) && { advancedSkinLoading: true })
  };
}

function release(installed, keys) {
  for (const [id, entry] of Object.entries(installed)) {
    entry.keys = entry.keys.filter(key => !keys.includes(key));
    if (!entry.keys.length) delete installed[id];
  }
}

export async function commit(entry, { values }) {
  const keys = Object.keys(values);
  const installed = await getInstalled();
  delete installed[entry.id];
  release(installed, keys);
  installed[entry.id] = {
    id: entry.id,
    name: entry.name,
    author: entry.author,
    type: entry.type,
    file: entry.file?.url || '',
    keys: keys.filter(key => values[key] != null)
  };

  const set = Object.fromEntries(Object.entries(values).filter(([, value]) => value != null));
  await storage.set({ ...set, ...settingsFor(values), [INSTALLED_KEY]: installed });
  await clear(keys.filter(key => values[key] == null));
  return installed;
}

export async function importPlusData(data) {
  const staging = new Staging();
  await staging.set(data);
  await window.migrate(staging);
  const { values } = staging;
  for (const key of ['version', 'tetrioPlusEnabled', INSTALLED_KEY, THEME_KEY]) delete values[key];
  if (values.skin) for (const key of [...SKIN_KEYS, ...GHOST_KEYS]) values[key] ??= null;

  const keys = Object.keys(values);
  const installed = await getInstalled();
  release(installed, keys);
  const set = Object.fromEntries(Object.entries(values).filter(([, value]) => value != null));
  await storage.set({ ...set, [INSTALLED_KEY]: installed });
  await clear(keys.filter(key => values[key] == null));
}

export async function uninstall(id) {
  const installed = await getInstalled();
  const { keys = [] } = installed[id] || {};
  delete installed[id];
  await storage.set({
    ...(keys.includes('customSounds') && { sfxEnabled: false }),
    [INSTALLED_KEY]: installed
  });
  await clear(keys);
  return installed;
}

async function clear(keys) {
  const current = await storage.get(keys);
  await storage.remove(keys.filter(key => current[key] !== undefined));
}
