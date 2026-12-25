import '../shared/migrate.js';

export function unusedName(wanted) {
  const names = browser.aerith.profiles.list().map(({ name }) => name);
  let name = wanted;
  for (let number = 2; names.includes(name); number++) name = `${wanted} ${number}`;
  return name;
}

async function migrateCurrent() {
  const { local } = browser.storage;
  let { version } = await local.get('version');
  await window.migrate({
    get: async keys => keys == 'version' ? { version } : await local.get(keys),
    set: async pairs => {
      version = pairs.version ?? version;
      await local.set(pairs);
    },
    remove: keys => local.remove(keys)
  });
}

export async function switchTo(id) {
  browser.aerith.profiles.activate(id);
  await migrateCurrent();
}
