#!/usr/bin/env node
// builds app.asar and the release zip from a tetrio plus app.asar
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const [base, output] = process.argv.slice(2);
if (!base || !output) {
  console.error('usage: node scripts/build-aerith.mjs <TETR.IO PLUS app.asar> <output folder>');
  process.exit(1);
}
const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const { readFile, replaceFolder } = require('../source/electron/asar.js');
const JSZip = require('../source/lib/jszip.min.js');
const manifest = require('../desktop-manifest.js');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });

const archive = fs.readFileSync(base);
const files = {};
for (const file of git('ls-files', '-z', '--cached', '--others', '--exclude-standard').split('\0')) {
  const from = path.join(root, file);
  if (!file || !fs.existsSync(from) || fs.statSync(from).isDirectory()) continue;
  files[file] = fs.readFileSync(from);
}
for (const file of ['source/lib/tpsecore.wasm', 'source/lib/tpsecore.js'])
  files[file] = readFile(archive, 'tetrioplus/' + file);
files['resources/ci-commit'] = Buffer.from(git('rev-parse', '--short', 'HEAD'));

const zip = new JSZip();
for (const [file, data] of Object.entries(files)) zip.file('tetrioplus/' + file, data);
const desktop = JSON.parse(readFile(archive, 'package.json')).version.split('.')[0];

fs.mkdirSync(output, { recursive: true });
for (const [name, data] of [
  ['app.asar', replaceFolder(archive, 'tetrioplus', files)],
  [
    `aerith-v${manifest.aerith_version}-desktop-v${desktop}.zip`,
    await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  ]
]) {
  fs.writeFileSync(path.join(output, name), data);
  console.log(`built ${name} (${(data.length / 1e6).toFixed(1)}MB)`);
}
