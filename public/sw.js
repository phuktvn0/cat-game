const VERSION = 'v1';
const PREFIX = 'cat-logistics-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Chỉ ghi lại khi nội dung đổi (so ETag). Lỗi cache không được làm hỏng lượt tải.
async function keep(cache, request, copy) {
  try {
    const tag = copy.headers.get('etag');
    const old = tag && await cache.match(request);
    if (old && old.headers.get('etag') === tag) {
      if (copy.body) copy.body.cancel();
      return;
    }
    await cache.put(request, copy);
  } catch (_) {}
}

async function fromNetwork(event, cache, request) {
  const response = await fetch(request);
  if (response.status === 200 && response.type === 'basic') {
    event.waitUntil(keep(cache, request, response.clone()));
  }
  return response;
}

// Trang và mã: mạng trước để luôn chạy bản mới; mất mạng mới dùng bản đã lưu.
async function networkFirst(event, request) {
  const cache = await caches.open(CACHE).catch(() => null);
  if (!cache) return fetch(request);
  try {
    return await fromNetwork(event, cache, request);
  } catch (error) {
    const fallback = await cache.match(request.mode === 'navigate' ? '/' : request).catch(() => null);
    if (fallback) return fallback;
    throw error;
  }
}

// Ảnh, âm thanh, phông: trả ngay bản đã lưu rồi làm mới ngầm, nên tệp đổi trên máy chủ
// sẽ hiện ở lần mở sau mà không cần đổi VERSION.
async function staleWhileRevalidate(event, request) {
  const cache = await caches.open(CACHE).catch(() => null);
  if (!cache) return fetch(request);
  const hit = await cache.match(request).catch(() => null);
  const fresh = fromNetwork(event, cache, request);
  if (!hit) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return hit;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Range')) return;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;
  const url = new URL(request.url);
  const path = url.pathname;
  if (url.origin !== self.location.origin || path.startsWith('/api/') || path === '/ads.txt') return;
  if (request.mode === 'navigate' || /\.(html|js|css|json|webmanifest)$/i.test(path)) {
    event.respondWith(networkFirst(event, request));
  } else if (/\.(webp|png|jpe?g|gif|svg|ico|mp3|ogg|woff2?)$/i.test(path)) {
    event.respondWith(staleWhileRevalidate(event, request));
  }
});
