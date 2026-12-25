import { KEYS } from '../importers/generic-texture.js';
import { basename, extension } from './unpack.js';

const BY_LENGTH = Object.values(KEYS).sort((a, b) => b.filekey.length - a.filekey.length);

function rankKey(name) {
  if (/\bunranked\b/.test(name)) return 'rank_z';
  const match = /(?:^|[\s_-])(ss|[abcdsuxz])\s*([+-]?)(?:[\s_-]*rank)?$/.exec(name);
  if (!match) return null;
  const key = 'rank_' + match[1] + ({ '+': 'plus', '-': 'minus' }[match[2]] || '');
  return Object.values(KEYS).some(({ storagekey }) => storagekey == key) ? key : null;
}

function towerKey(name, image) {
  const match = /^(zenith[_-]?)?(base|expert|reversed)?[_-]?(duoleft|duoright)?(jp|en)?[_.-]?(2x)?(jp|en)?$/.exec(name);
  if (!match || !(match[1] || match[2] || match[3])) return null;
  const mode = match[2] && match[2] != 'base' ? '_' + match[2] : '';
  const side = match[3] ? '_' + match[3] : '';
  // 2x boards are 4096px
  const double = match[5] || mode == '_reversed' || image?.width >= 4096 ? '_2x' : '';
  return 'zenith' + mode + side + double;
}

export function textureKey(file) {
  const ext = extension(file.name);
  if (ext == 'fnt') return 'font_hun_fnt';
  if (!file.type.startsWith('image/')) return null;

  const name = basename(file.name).toLowerCase().trim();
  const tower = towerKey(name, file.image);
  if (tower) return tower;
  const plain = /^(board|queue|grid)[\s_-]*(jp|en)?$/.exec(name);
  if (plain) return plain[1];
  const known = BY_LENGTH.find(({ filekey }) => ('_' + name).includes(filekey));
  return known ? known.storagekey : rankKey(name);
}

const RANK_SIZE = 256;
export function textureData(file) {
  const { image } = file;
  if (!textureKey(file).startsWith('rank_') || (image.width == RANK_SIZE && image.height == RANK_SIZE))
    return file.data;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = RANK_SIZE;
  const scale = RANK_SIZE / Math.max(image.width, image.height);
  const [width, height] = [image.width * scale, image.height * scale];
  canvas.getContext('2d').drawImage(image, (RANK_SIZE - width) / 2, (RANK_SIZE - height) / 2, width, height);
  return canvas.toDataURL('image/png');
}
