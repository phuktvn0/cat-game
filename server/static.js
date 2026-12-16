const fs = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const zlib = require('node:zlib');

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);
const types = new Map(Object.entries({
  '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json'
}));
const versioned = new Set(['.js', '.css', '.json', '.webmanifest', '.txt']);
const media = new Set(['.webp', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.woff', '.woff2', '.mp3', '.ogg']);

function setHeaders(res, file) {
  const ext = path.extname(file).toLowerCase();
  if (types.has(ext)) {
    res.vary('Accept-Encoding');
    res.set('Content-Type', types.get(ext) + '; charset=utf-8');
  }
  let policy = 'no-cache';
  if (media.has(ext)) policy = 'public, max-age=86400';
  if (versioned.has(ext) && Object.hasOwn(res.req.query, 'v')) {
    policy = 'public, max-age=31536000, immutable';
  }
  res.set('Cache-Control', policy);
}

const cache = new Map();
const pending = new Map();
let bytes = 0;

// Share in-flight work and evict completed buffers in insertion order.
function compressed(file, key, encoding) {
  if (cache.has(key)) return cache.get(key);
  if (pending.has(key)) return pending.get(key);
  const job = fs.readFile(file).then(data => encoding === 'br'
    ? brotli(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
    : gzip(data, { level: 6 })
  ).then(data => {
    cache.set(key, data);
    bytes += data.length;
    while (bytes > 64 * 1024 * 1024) {
      const oldest = cache.keys().next().value;
      bytes -= cache.get(oldest).length;
      cache.delete(oldest);
    }
    return data;
  }).finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

// Only serve files whose real location stays inside the real public root, so a
// symlinked deploy path still works while a link pointing outside is refused.
const realRoots = new Map();
async function safeFile(root, file) {
  if (!file.startsWith(root + path.sep)) return false;
  try {
    if (!realRoots.has(root)) realRoots.set(root, await fs.realpath(root));
    return (await fs.realpath(file)).startsWith(realRoots.get(root) + path.sep);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

function staticCompression(root) {
  return async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    let url;
    try {
      url = decodeURIComponent(req.path);
    } catch {
      return next();
    }
    if (url.includes('\0') || url.split('/').some(part => part.startsWith('.'))) return res.sendStatus(404);
    const file = path.resolve(root, '.' + (url.endsWith('/') ? url + 'index.html' : url));
    try {
      const safe = await safeFile(root, file);
      if (safe === null) return next();
      if (!safe) return res.sendStatus(404);
      const ext = path.extname(file).toLowerCase();
      if (!types.has(ext) || req.headers.range !== undefined || !req.headers['accept-encoding']) return next();
      const encoding = req.acceptsEncodings('br') || req.acceptsEncodings('gzip');
      if (!encoding) return next();
      const stat = await fs.stat(file);
      if (!stat.isFile() || stat.size > 16 * 1024 * 1024) return next();
      const tag = 'W/"' + stat.size + '-' + stat.mtimeMs + '-' + encoding + '"';
      setHeaders(res, file);
      res.set('ETag', tag);
      if (req.fresh) return res.status(304).end();
      const data = await compressed(file, file + ':' + tag, encoding);
      res.set('Content-Encoding', encoding);
      res.set('Content-Length', String(data.length));
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch (error) {
      next(error);
    }
  };
}

module.exports = { staticCompression, setHeaders, safeFile };
