// every profile has its own folder, default uses the root one
const electron = require('electron');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const Store = require('electron-store');

const ROOT = 'aerith';
const DEFAULT_ID = 'default';

const SHARED_KEYS = [
  'tetrioPlusEnabled',
  'hideTetrioPlusOnStartup',
  'enableUpdateCheck',
  'openDevtoolsOnStart',
  'forceIPCFetch',
  'disableSuppressExitPrompt',
  'blockTitleChanges',
  'windowTitleStatus',
  'allowURLPackLoader',
  'whitelistedLoaderDomains',
  'bypassBootstrapper',
  'watermarkEnabled',
  'aerithFavorites',
  'aerithLooks'
];

function registry() {
  return new Store({
    name: 'profiles',
    cwd: ROOT,
    defaults: { active: DEFAULT_ID, profiles: [{ id: DEFAULT_ID, name: 'Default' }] }
  });
}

function folder(id) {
  return id == DEFAULT_ID ? ROOT : path.join(ROOT, 'profiles', id);
}

function fullPath(id) {
  return path.join(electron.app.getPath('userData'), folder(id));
}

function activeId() {
  let { active, profiles } = registry().store;
  return profiles.some(({ id }) => id == active) ? active : DEFAULT_ID;
}

function folderFor(key) {
  return SHARED_KEYS.includes(key) ? ROOT : folder(activeId());
}

function keys() {
  let dir = fullPath(activeId());
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map(file => /^tpkey-(.+)\.json$/.exec(file)?.[1])
    .filter(key => key && !SHARED_KEYS.includes(key));
}

function find(id) {
  let profile = registry().get('profiles').find(profile => profile.id == id);
  if (!profile) throw new Error('That profile doesn\'t exist');
  return profile;
}

function add(name, fill) {
  let id = crypto.randomBytes(6).toString('hex');
  try {
    fs.mkdirSync(fullPath(id), { recursive: true });
    new Store({ name: 'key-index', cwd: folder(id) }).set({ keys: fill(id) });
  } catch(ex) {
    fs.rmSync(fullPath(id), { recursive: true, force: true });
    throw ex;
  }
  let store = registry();
  store.set('profiles', [...store.get('profiles'), { id, name }]);
  return id;
}

module.exports = {
  SHARED_KEYS,
  folderFor,
  keys,
  list() {
    let active = activeId();
    return registry().get('profiles').map(({ id, name }) => (
      { id, name, active: id == active, isDefault: id == DEFAULT_ID }
    ));
  },
  activate(id) {
    registry().set('active', find(id).id);
  },
  create(name, values) {
    return add(name, id => {
      let entries = Object.entries(values).filter(([key, value]) => value != null && !SHARED_KEYS.includes(key));
      for (let [key, value] of entries)
        new Store({ name: 'tpkey-' + key, cwd: folder(id) }).set({ value });
      return entries.map(([key]) => key);
    });
  },
  copyCurrent(name) {
    return add(name, id => {
      let copied = keys();
      for (let key of copied) {
        let file = `tpkey-${key}.json`;
        fs.copyFileSync(path.join(fullPath(activeId()), file), path.join(fullPath(id), file));
      }
      return copied;
    });
  },
  rename(id, name) {
    find(id);
    let store = registry();
    store.set('profiles', store.get('profiles').map(profile => profile.id == id ? { id, name } : profile));
  },
  remove(id) {
    find(id);
    if (id == DEFAULT_ID || id == activeId()) throw new Error('That profile can\'t be deleted');
    let store = registry();
    store.set('profiles', store.get('profiles').filter(profile => profile.id != id));
    fs.rmSync(fullPath(id), { recursive: true, force: true });
  }
};
