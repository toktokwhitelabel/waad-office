// sw.js — service worker لمكتب وعد
// بيخلي التطبيق يفتح من الشاشة الرئيسية ويشتغل (بشكل محدود) لو النت قطع.
// البيانات نفسها (Firestore) بتحتاج نت — اللي بيشتغل أوفلاين هو هيكل التطبيق وآخر نسخة اتعرضت.

const VERSION = 'waad-office-v5';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './brand.css',
  './app.js',
  './quote.js',
  './quote.css',
  './theme-navy.css',
  './data.js',
  './workfeed.js',
  './office3d.js',
  './office3d-code.js',
  './google-auth.js',
  './firebase-config.js',
  './manifest.webmanifest',
  './data/workfeed.json',
  './assets/logo-waad.svg',
  './assets/waad-lockup-light.svg',
  './assets/waad-lockup-dark.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) =>
      Promise.all(SHELL.map((url) => cache.add(url).catch(() => null)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function put(request, response) {
  if (!response || !response.ok) return;
  const copy = response.clone();
  caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => null);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => { put(request, response); return response; })
        .catch(() => caches.match('./index.html', { ignoreSearch: true })
          .then((cached) => cached || caches.match('./', { ignoreSearch: true }))
          .then((cached) => cached || new Response('مكتب وعد محتاج نت أول مرة عشان يفتح.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })))
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      const network = fetch(request)
        .then((response) => { put(request, response); return response; })
        .catch(() => cached);
      return cached || network;
    })
  );
});
