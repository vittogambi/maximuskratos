/* Maximus Kratos — Minimal Safe Service Worker (mk-sw@2)
 * Privacy-by-design rules:
 * - NEVER caches authenticated HTML, /api/* responses, tokens, diagnostics, reflections, or personal data.
 * - Only caches public static PWA icons (/icons/*) for installable launcher reliability.
 * - Push & notificationclick handlers accept ONLY internal same-origin paths and never persist personal payloads.
 */
const CACHE_NAME = 'mk-static-icons-v3';
const STATIC_ASSETS = [
  '/offline.html',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {}),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('mk-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req)),
    );
    return;
  }
  if (req.mode === 'navigate' && !url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(req).catch(() => caches.match('/offline.html')),
    );
  }
});

function safeInternalPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/panel';
  try {
    const url = new URL(value, self.location.origin);
    if (url.origin !== self.location.origin) return '/panel';
    return `${url.pathname}${url.search}`;
  } catch {
    return '/panel';
  }
}

self.addEventListener('push', (event) => {
  let href = '/panel';
  try {
    const parsed = event.data ? event.data.json() : null;
    if (parsed && typeof parsed === 'object') href = safeInternalPath(parsed.href);
  } catch {
    href = '/panel';
  }
  event.waitUntil(
    self.registration.showNotification('Maximus Kratos', {
      body: 'Tienes una actualización en tu cuenta.',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { href },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawHref = event.notification?.data?.href;
  const target = typeof rawHref === 'string' && rawHref.startsWith('/') && !rawHref.startsWith('//') ? rawHref : '/panel';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
