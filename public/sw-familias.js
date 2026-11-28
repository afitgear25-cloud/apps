// Service worker de la app de familias: guarda la app para que abra sin señal.
const CACHE = 'familias-v4';
// Safari no acepta respuestas que vienen de una redirección (por ejemplo "/" → "/familias.html"):
// en ese caso se devuelve una redirección limpia para que el navegador la siga.
const limpio = (res) => (res.redirected ? Response.redirect(res.url, 302) : res);

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.redirected) return limpio(res);
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./familias.html')))
  );
});

// Avisos (notificaciones) que manda el club.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Club', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Club', {
    body: d.body || '',
    icon: './icon-192.png',
    badge: './badge-96.png',
    tag: d.tag,
    renotify: !!d.tag,
    data: { url: d.url || './familias.html' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './familias.html';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      for (const v of ventanas) if ('focus' in v) { v.postMessage('actualizar'); return v.focus(); }
      return self.clients.openWindow(url);
    })
  );
});
