// Service Worker: أوفلاين + إشعارات
const SHELL = 'noor-shell-v1';
const RUNTIME = 'noor-runtime-v1';
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './css/app.css', './css/mobile.css',
  './js/mobile.js', './js/core.js', './js/api.js', './js/data.js', './js/azkar-data.js', './js/player.js',
  './js/views/home.js', './js/views/quran.js', './js/views/prayer.js', './js/views/adhan.js',
  './js/views/ramadan.js', './js/views/azkar.js', './js/views/hadith.js', './js/views/calendar.js',
  './js/views/qibla.js', './js/views/settings.js',
  './icons/icon128.png', './icons/icon512.png',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => ![SHELL, RUNTIME].includes(k)).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // APIs والصور والخطوط: شبكة أولًا مع كاش احتياطي
  if (url.origin !== location.origin) {
    e.respondWith(fetch(e.request).then(res => {
      if (res.ok && !url.pathname.endsWith('.mp3')) {
        const copy = res.clone();
        caches.open(RUNTIME).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request)));
    return;
  }
  // ملفات التطبيق: كاش أولًا
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    const copy = res.clone();
    caches.open(SHELL).then(c => c.put(e.request, copy));
    return res;
  })));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = e.notification.data?.url || './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const client of list) {
      if ('focus' in client) { client.navigate(target).catch(() => {}); return client.focus(); }
    }
    return clients.openWindow(target);
  }));
});
