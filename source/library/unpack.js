import '../lib/jszip.min.js';
import { populateImage } from '../shared/filehelper.js';

const MIMES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  fnt: 'application/octet-stream',
  css: 'text/css',
  js: 'text/javascript',
  json: 'application/json',
  tpse: 'application/json',
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2'
};
const MAX_UNPACKED_BYTES = 200 * 1000 * 1000;

export const extension = name => /\.([^./]+)$/.exec(name)?.[1].toLowerCase() || '';
export const basename = name => name.split('/').pop().replace(/\.[^.]+$/, '');

function toDataURL(bytes, type) {
  return new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload = () => res(reader.result);
    reader.onerror = () => rej(new Error('Failed to read a file'));
    reader.readAsDataURL(new Blob([bytes], { type }));
  });
}

async function makeFile(name, bytes) {
  const type = MIMES[extension(name)] || 'application/octet-stream';
  const file = { name, type, bytes, buffer: bytes.slice().buffer, data: await toDataURL(bytes, type) };
  return await populateImage(file);
}

export const readText = file => new TextDecoder().decode(file.bytes);

export default async function unpack(files) {
  return (await Promise.all(files.map(unpackOne))).flat();
}

async function unpackOne({ name, bytes }) {
  if (extension(name) != 'zip') return [await makeFile(name, bytes)];

  const zip = await JSZip.loadAsync(bytes);
  const entries = Object.values(zip.files).filter(entry =>
    !entry.dir && !/(^|\/)(__MACOSX\/|\.)/.test(entry.name)
  );
  const files = [];
  let total = 0;
  for (const entry of entries) {
    const content = await entry.async('uint8array');
    total += content.length;
    if (total > MAX_UNPACKED_BYTES) throw new Error('That zip is too big once unpacked');
    files.push(await makeFile(entry.name, content));
  }
  return files;
}
