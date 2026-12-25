// installs updates from github releases
const { app } = require('electron');
const fs = require('original-fs');
const path = require('path');
const crypto = require('crypto');
const JSZip = require('../lib/jszip.min.js');
const manifest = require('../../desktop-manifest.js');
const { fetchRelease, fetchReleaseFile } = require('./aerith-net.js');
const { replaceFolder } = require('./asar.js');

const REQUIRED_FILES = ['desktop-manifest.js', 'source/electron/electron-main.js', 'source/electron/preload.js'];

let update = null;

function isNewer(version, than) {
  let [a, b] = [version, than].map(version => version.split('.').map(Number));
  let index = a.findIndex((number, i) => number != b[i]);
  return index != -1 && a[index] > b[index];
}

async function findUpdate() {
  update = null;
  if (!manifest.aerith_repo) return null;
  let release = await fetchRelease(manifest.aerith_repo);
  let version = /^v(\d+\.\d+\.\d+)$/.exec(release?.tag_name)?.[1];
  if (!version || !isNewer(version, manifest.aerith_version)) return null;

  let desktop = require(path.join(app.getAppPath(), 'package.json')).version.split('.')[0];
  let file = release.assets.find(({ name }) => name.endsWith(`-desktop-v${desktop}.zip`));
  if (!file) return null;
  update = { version, notes: release.body || '', url: file.browser_download_url, digest: file.digest };
  return { version, notes: update.notes };
}

async function unpack(data) {
  let zip = await JSZip.loadAsync(data);
  let files = {};
  for (let entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    let name = /^tetrioplus\/(.+)$/.exec(entry.name)?.[1];
    if (!name || name.split('/').some(part => !part || part == '.' || part == '..'))
      throw new Error('The update has something unexpected in it');
    files[name] = await entry.async('nodebuffer');
  }
  if (!REQUIRED_FILES.every(name => files[name])) throw new Error('The update is incomplete');
  return files;
}

async function installUpdate(onStatus) {
  if (!update) throw new Error('There\'s no update to install');
  let asar = app.getAppPath();
  if (path.basename(asar) != 'app.asar') throw new Error('Aerith isn\'t running from an app.asar file');
  try {
    fs.accessSync(asar, fs.constants.W_OK);
  } catch(ex) {
    throw new Error('Aerith isn\'t allowed to change ' + asar);
  }

  onStatus('Downloading…');
  let data = await fetchReleaseFile(update.url, done => onStatus(`Downloading… ${Math.round(done * 100)}%`));
  let digest = 'sha256:' + crypto.createHash('sha256').update(data).digest('hex');
  if (digest != update.digest) throw new Error('The update didn\'t download correctly');

  onStatus('Installing…');
  let archive = replaceFolder(fs.readFileSync(asar), 'tetrioplus', await unpack(data));
  let temporary = asar + '.new';
  try {
    fs.writeFileSync(temporary, archive);
    fs.copyFileSync(temporary, asar);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
  app.relaunch();
  app.exit();
}

module.exports = { findUpdate, installUpdate };
