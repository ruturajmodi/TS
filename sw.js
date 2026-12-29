const CACHE_NAME = 'tapalsetu-shell-v2.0.0';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './css/tokens.css',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './css/auth.css',
  './js/app.js',
  './js/core/config.js',
  './js/core/eventBus.js',
  './js/core/state.js',
  './js/core/router.js',
  './js/core/i18n.js',
  './js/utils/date.js',
  './js/utils/crypto.js',
  './js/utils/dom.js',
  './js/utils/print.js',
  './js/services/schema.js',
  './js/services/db.js',
  './js/services/seedService.js',
  './js/services/authService.js',
  './js/services/activityService.js',
  './js/services/numberingService.js',
  './js/services/qrService.js',
  './js/services/correspondenceService.js',
  './js/components/icons.js',
  './js/components/toast.js',
  './js/components/modal.js',
  './js/components/stateViews.js',
  './js/components/formFields.js',
  './js/components/dataTable.js',
  './js/components/shell.js',
  './js/components/userProfileModal.js',
  './js/modules/authView.js',
  './js/modules/dashboard.js',
  './js/modules/moduleRegistry.js',
  './js/modules/receiptModal.js',
  './js/modules/disposalModal.js',
  './js/modules/globalSearchModal.js',
  './js/modules/inwardModule.js',
  './js/modules/worksheetModule.js',
  './js/modules/outwardModule.js',
  './js/modules/pendingModule.js',
  './js/modules/masterModule.js',
  './js/modules/filesModule.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return networkRes;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
