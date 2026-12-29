const CACHE_NAME = 'tapalsetu-shell-v3.0.0';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/apple-touch-icon.png',
  './css/auth.css',
  './css/base.css',
  './css/components.css',
  './css/layout.css',
  './css/tokens.css',
  './js/app.js',
  './js/components/appLockModal.js',
  './js/components/dataTable.js',
  './js/components/formFields.js',
  './js/components/icons.js',
  './js/components/modal.js',
  './js/components/pwaManager.js',
  './js/components/shell.js',
  './js/components/stateViews.js',
  './js/components/toast.js',
  './js/components/userProfileModal.js',
  './js/core/config.js',
  './js/core/eventBus.js',
  './js/core/i18n.js',
  './js/core/router.js',
  './js/core/state.js',
  './js/modules/analyticsModule.js',
  './js/modules/authView.js',
  './js/modules/backupModule.js',
  './js/modules/dashboard.js',
  './js/modules/disposalModal.js',
  './js/modules/filesModule.js',
  './js/modules/globalSearchModal.js',
  './js/modules/inwardModule.js',
  './js/modules/masterModule.js',
  './js/modules/moduleRegistry.js',
  './js/modules/outwardModule.js',
  './js/modules/pendingModule.js',
  './js/modules/printModule.js',
  './js/modules/receiptModal.js',
  './js/modules/settingsModule.js',
  './js/modules/tasksModule.js',
  './js/modules/usersModule.js',
  './js/modules/worksheetModule.js',
  './js/services/activityService.js',
  './js/services/authService.js',
  './js/services/backupService.js',
  './js/services/correspondenceService.js',
  './js/services/customFieldService.js',
  './js/services/db.js',
  './js/services/numberingService.js',
  './js/services/qrService.js',
  './js/services/schema.js',
  './js/services/seedService.js',
  './js/services/syncService.js',
  './js/services/taskService.js',
  './js/services/userService.js',
  './js/utils/charts.js',
  './js/utils/crypto.js',
  './js/utils/date.js',
  './js/utils/dom.js',
  './js/utils/print.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((r) => { const c = r.clone(); caches.open(CACHE_NAME).then((ca) => ca.put('./index.html', c)); return r; }).catch(() => caches.match('./index.html')));
    return;
  }
  event.respondWith(caches.match(request).then((cached) => {
    const p = fetch(request).then((r) => { if (r && r.status === 200) { const c = r.clone(); caches.open(CACHE_NAME).then((ca) => ca.put(request, c)); } return r; }).catch(() => cached);
    return cached || p;
  }));
});
self.addEventListener('message', (event) => { if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting(); });
