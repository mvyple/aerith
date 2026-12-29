(() => {
  const electron = typeof window != 'undefined' && window?.process?.versions?.electron;
  const node = typeof module != 'undefined' && module.exports;
  if (electron || node) {
    console.log("[TETR.IO PLUS] Running under electron - polyfilling browser");

    const { promisify } = require('util');
    const electron = require('electron');
    const path = require('path');
    const fs = require('fs');
    const os = require('os');

    // Only necessary in render process
    if (typeof window != 'undefined') {
      let appdir = electron.ipcRenderer.sendSync('tetrio-plus-cmd', 'get-cwd');
      electron.app = {
        getPath(path) {
          switch (path) {
            case 'userData': return appdir;
            default: throw new Error('unimplemented monkey patch');
          }
        }
      }
      // electron.ipcRenderer.on('tetrio-plus-channel-message', (...args) => {
      //   console.log('[TETR.IO PLUS] tetrio-plus-channel-message debug', ...args);
      // });
    }

    // provided by tetrio desktop
    const Store = require('electron-store');
    const profiles = require('./aerith-profiles.js');
    const keystoreFor = key => new Store({
      name: 'key-index',
      cwd: profiles.folderFor(key),
      defaults: { keys: [] }
    });

    // things changed manually doesnt count as library install or something
    function releaseFromLibrary(keys) {
      if (keys.includes('aerithInstalled')) return;
      let store = new Store({ name: 'tpkey-aerithInstalled', cwd: profiles.folderFor('aerithInstalled') });
      let installed = store.get('value') || {};
      let released = Object.entries(installed)
        .map(([id, entry]) => [id, { ...entry, keys: entry.keys.filter(key => !keys.includes(key)) }])
        .filter(([id, entry]) => entry.keys.length);
      if (JSON.stringify(released) != JSON.stringify(Object.entries(installed)))
        store.set({ value: Object.fromEntries(released) });
    }

    function createPort(nonce, name="") {
      const listeners = [];
      const port = {
        name,
        postMessage(...args) {
          electron.ipcRenderer.send('tetrio-plus-channel-message', nonce, ...args);
        },
        disconnect() {
          electron.ipcRenderer.send('tetrio-plus-close-channel', nonce);
        },
        onDisconnect: {
          addListener(listener) {
            let disconnected = false; // May fire multiple times, only want handler called once
            let wrappedlistener = (evt, msgnonce) => {
              // if (disconnected) return;
              disconnected = true;
              if (nonce != msgnonce) return;
              listener();
            };
            electron.ipcRenderer.on('tetrio-plus-close-channel', wrappedlistener);
            listeners.push(['tetrio-plus-close-channel', wrappedlistener]);
          }
        },
        onMessage: {
          addListener(listener) {
            // Jankyness warning: I don't know how firefox actually detects channel
            // closing, but assuming something is listening for messages on it
            // is probably close enough
            let wrappedlistener = (evt, msgnonce, ...args) => {
              if (nonce != msgnonce) return;
              listener(...args);
            };
            electron.ipcRenderer.on('tetrio-plus-channel-message', wrappedlistener);
            listeners.push(['tetrio-plus-channel-message', wrappedlistener]);
            electron.ipcRenderer.send('tetrio-plus-listening-on-channel', nonce);
          }
        }
      };
      port.onDisconnect.addListener(() => {
        setTimeout(() => {
          for (let [channel, handler] of listeners)
            electron.ipcRenderer.removeListener(channel, handler);
        });
      });
      if (window != window.top)
        window.addEventListener('pagehide', () => port.disconnect());
      return port;
    }

    const browser = {
      electron: true,
      aerith: {
        ...require('./aerith-net.js'),
        profiles,
        findUpdate: () => electron.ipcRenderer.invoke('aerith-find-update'),
        async onProblems(callback) {
          electron.ipcRenderer.on('aerith-problems', (evt, problems) => callback(problems));
          callback(await electron.ipcRenderer.invoke('aerith-get-problems'));
        },
        async installUpdate(onStatus) {
          let listener = (evt, status) => onStatus(status);
          electron.ipcRenderer.on('aerith-update-status', listener);
          try {
            await electron.ipcRenderer.invoke('aerith-install-update');
          } finally {
            electron.ipcRenderer.removeListener('aerith-update-status', listener);
          }
        },
        applyAppearance: require('./appearance.js'),
        controlWindow(action) {
          electron.ipcRenderer.send('aerith-control-window', action);
        },
        openUserFiles() {
          electron.ipcRenderer.send('tetrio-plus-cmd', 'open userfiles folder');
        },
        readUserFiles() {
          let dir = path.join(electron.app.getPath('userData'), 'aerith', 'userfiles');
          fs.mkdirSync(dir, { recursive: true });
          return fs.readdirSync(dir)
            .filter(name => /\.(css|js)$/i.test(name) && fs.statSync(path.join(dir, name)).isFile())
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
            .map(name => ({ name, code: fs.readFileSync(path.join(dir, name), 'utf8') }));
        },
        hasPlusData() {
          let dir = path.join(electron.app.getPath('userData'), 'tetrioplus');
          return fs.existsSync(dir) &&
            fs.readdirSync(dir).some(file => /^tpkey-(?!version|tetrioPlusEnabled)/.test(file));
        },
        async readPlusData() {
          let dir = path.join(electron.app.getPath('userData'), 'tetrioplus');
          if (!fs.existsSync(dir)) return null;
          let data = {};
          for (let file of fs.readdirSync(dir)) {
            let match = /^tpkey-(.+)\.json$/.exec(file);
            if (match) data[match[1]] = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')).value;
          }
          return data;
        }
      },
      management: {
        async uninstallSelf() {
          if (!await confirm(
            "Are you sure you want to uninstall Aerith? " +
            "The application will quit after uninstalling."
          )) throw new Error('Uninstall cancelled');
          electron.ipcRenderer.send('tetrio-plus-cmd', 'uninstall');
        }
      },
      runtime: {
        getURL(relative) {
          let absolute = 'tetrio-plus-internal://' + relative;
          return absolute;
        },
        getManifest() {
          return require('../../desktop-manifest.js');
        },
        async getBrowserInfo() {
          return {
            name: 'TETR.IO Desktop',
            vendor: 'osk',
            version: '¯\\_(ツ)_/¯',
            buildId: '¯\\_(ツ)_/¯'
          }
        },
        onConnect: {
          addListener(callback) {
            electron.ipcRenderer.on('tetrio-plus-create-channel', (evt, nonce, name) => {
              callback(createPort(nonce, name));
            });
          }
        },
        connect(param) {
          let name = param?.name;
          const nonce = Math.floor(Math.random() * 1e15);
          electron.ipcRenderer.send('tetrio-plus-create-channel', nonce, name);
          return createPort(nonce);
        }
      },
      theme: {
        async getCurrent() {
          return null;
        },
        onUpdated: {
          addListener() { /* /dev/null */},
          removeListener() { /* /dev/null */ }
        }
      },
      extension: {
        getURL(relative) {
          return browser.runtime.getURL(relative);
        }
      },
      windows: {
        create({ _type, url, width, height }) {
          console.log('Sent open request', url, width, height);
          require('electron').ipcRenderer.send(
            'tetrio-plus-cmd',
            'tetrio-plus-open-browser-window',
            { url, width, height }
          );
        },
        electronOnOpenPanel(callback) {
          electron.ipcRenderer.on('tetrio-plus-open-panel', (evt, panel) => callback(panel));
        }
      },
      tabs: {
        create({ url, active }) {
          browser.windows.create({ type: null, url, width: 1600, height: 800 });
        },
        openExternal(url) {
          console.log('Opening', url, 'externally');
          require('electron').shell.openExternal(url);
        },
        electronOnMainNavigate(callback) {
          require('electron').ipcRenderer.on('client-navigated', (event, url) => {
            callback(url);
          });
        },
        electronClearPack() {
          require('electron').ipcRenderer.send('tetrio-plus-cmd', 'reset location');
        },
        electronReloadGame() {
          require('electron').ipcRenderer.send('tetrio-plus-cmd', 'super force reload');
        }
      },
      storage: {
        local: {
          async get(keys) {
            if (typeof keys == 'string') keys = [keys];

            let values = {};
            for (let key of keys) {
              if (!(/^[A-Za-z0-9\-_]+$/.test(key)))
                throw new Error("Invalid key: " + key);
              values[key] = new Store({
                name: 'tpkey-' + key,
                cwd: profiles.folderFor(key)
              }).get('value');
            }

            // Prevent infinite loops in some users that don't expect
            // the promise to resolve syncronously
            await new Promise(r => setTimeout(r, 100));
            return values;
          },
          async set(vals) {
            releaseFromLibrary(Object.keys(vals));
            for (let [key, value] of Object.entries(vals)) {
              if (!(/^[A-Za-z0-9\-_]+$/.test(key)))
                throw new Error("Invalid key: " + key);

              let keystore = keystoreFor(key);
              let keys = keystore.get('keys');
              if (keys.indexOf(key) == -1)
                keys.push(key);
              keystore.set({ keys });

              new Store({
                name: 'tpkey-' + key,
                cwd: profiles.folderFor(key)
              }).set({ value: value ?? null });
            }
          },
          async remove(keys) {
            if (typeof keys == 'string') keys = [keys];
            releaseFromLibrary(keys);
            for (let key of keys) {
              if (!(/^[A-Za-z0-9\-_]+$/.test(key)))
                throw new Error("Invalid key: " + key);

              let keystore = keystoreFor(key);
              let keys = keystore.get('keys');
              if (keys.indexOf(key) !== -1)
                keys.splice(keys.indexOf(key), 1);
              keystore.set({ keys });

              let {path} = new Store({ name: 'tpkey-'+key, cwd: profiles.folderFor(key) });
              try {
                await promisify(fs.unlink)(path);
              } catch(ex) {
                console.warn("Failed to delete file: ", ex);
              }
            }
          },
          async clear() {
            let shared = keystoreFor(profiles.SHARED_KEYS[0]).get('keys')
              .filter(key => profiles.SHARED_KEYS.includes(key));
            await browser.storage.local.remove([...profiles.keys(), ...shared]);
          }
        }
      },
      permissions: {
        async request() {
          return true;
        }
      },
      downloads: {
        async download({ filename, url }) {
          let data = new Uint8Array(await fetch(url).then(res => res.arrayBuffer()));
          let segments = ['Downloads', ...filename.split('/')];
          for (let i = 1; i < segments.length; i++) {
            let dir = path.join(os.homedir(), ...segments.slice(0, i));
            if (!fs.existsSync(dir)) {
              console.log('mkdir', dir);
              fs.mkdirSync(dir);
            }
          }
          console.log('saving file to ', path.join(os.homedir(), ...segments));
          fs.writeFileSync(path.join(os.homedir(), ...segments), data);
        }
      }
    };

    if (typeof module != 'undefined' && module.exports)
      module.exports = browser;
    if (typeof window != 'undefined') {
      window.browser = browser;
      window.openInBrowser = href => {
        electron.shell.openExternal(href);
      }
      if (window.location.protocol == 'tetrio-plus-internal:') {
        require('./panel-dialogs.js')();
        browser.aerith.applyAppearance();
      }
      console.log("set up window", window);
    }
  }
})();
