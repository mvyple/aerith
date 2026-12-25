// fetch gets blocked by cors
const https = require('https');
const crypto = require('crypto');

const INDEX_URL = 'https://wall.aerith.cc/skins';
const DOWNLOAD_COUNT_URL = 'https://wall.aerith.cc/skins/download';
const FILE_HOST = 'api.aerith.cc';
const MAX_FILE_BYTES = 40 * 1000 * 1000;
const MAX_INDEX_BYTES = 10 * 1000 * 1000;
const MAX_RELEASE_BYTES = 100 * 1000 * 1000;
const GITHUB_HOST = /^(github\.com|[\w-]+\.githubusercontent\.com)$/;
const TIMEOUT_MS = 30 * 1000;
const HEADERS = { 'User-Agent': 'AerithClient' };

function request(url, { method = 'GET', body, maxBytes, onProgress, redirects = 0 } = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method, headers: HEADERS }, res => {
      if (redirects > 0 && res.statusCode >= 300 && res.statusCode < 400) {
        res.resume();
        const next = new URL(res.headers.location, url);
        if (next.protocol != 'https:' || !GITHUB_HOST.test(next.hostname))
          reject(new Error('The download was sent somewhere unexpected'));
        else
          resolve(request(next.href, { maxBytes, onProgress, redirects: redirects - 1 }));
        return;
      }
      if (res.statusCode != 200) {
        res.resume();
        const error = new Error(`The server answered with an error (${res.statusCode})`);
        reject(Object.assign(error, { status: res.statusCode }));
        return;
      }
      const total = +res.headers['content-length'] || 0;
      const chunks = [];
      let received = 0;
      res.on('data', chunk => {
        received += chunk.length;
        if (received > maxBytes) {
          req.destroy(new Error('That file is too big'));
          return;
        }
        chunks.push(chunk);
        if (onProgress && total) onProgress(received / total);
      });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error('The server took too long to answer')));
    req.on('error', reject);
    req.end(body);
  });
}

module.exports = {
  async fetchIndex() {
    const index = JSON.parse((await request(INDEX_URL, { maxBytes: MAX_INDEX_BYTES })).toString('utf8'));
    if (!Array.isArray(index.items)) throw new Error('The library sent something unexpected');
    return index.items;
  },

  // file ids are the start of their sha256
  async fetchFile(url, onProgress) {
    const { protocol, hostname, pathname } = new URL(url);
    const match = /\/files\/skin-([0-9a-f]{31})\/download$/.exec(pathname);
    if (protocol != 'https:' || hostname != FILE_HOST || !match)
      throw new Error('That file isn\'t from the Aerith library');

    const bytes = await request(url, { maxBytes: MAX_FILE_BYTES, onProgress });
    const hash = crypto.createHash('sha256').update(bytes).digest('hex');
    if (!hash.startsWith(match[1]))
      throw new Error('The file doesn\'t match the one in the library, so it wasn\'t installed');
    return new Uint8Array(bytes);
  },

  async fetchRelease(repo) {
    try {
      const url = `https://api.github.com/repos/${repo}/releases/latest`;
      return JSON.parse((await request(url, { maxBytes: MAX_INDEX_BYTES })).toString('utf8'));
    } catch (ex) {
      if (ex.status == 404) return null;
      throw ex;
    }
  },

  async fetchReleaseFile(url, onProgress) {
    const { protocol, hostname } = new URL(url);
    if (protocol != 'https:' || !GITHUB_HOST.test(hostname)) throw new Error('That file isn\'t from GitHub');
    return await request(url, { maxBytes: MAX_RELEASE_BYTES, onProgress, redirects: 3 });
  },

  async countDownload(id) {
    const body = JSON.stringify({ id });
    const res = await request(DOWNLOAD_COUNT_URL, { method: 'POST', body, maxBytes: 10000 });
    return JSON.parse(res.toString('utf8')).downloads;
  }
};
