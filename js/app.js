/**
 * TapalSetu Main Application Entry Point (ES Module — Final Phase 3 Build)
 */
import { state } from './core/state.js';
import { eventBus } from './core/eventBus.js';
import { router } from './core/router.js';
import { restoreSession } from './services/authService.js';
import { refreshSyncBadge } from './services/syncService.js';
import { renderAppShell } from './components/shell.js';
import { showAppLockOverlay } from './components/appLockModal.js';
import { initPwaAndNetworkWatchers } from './components/pwaManager.js';
import { renderAuthView } from './modules/authView.js';
import { renderActiveRoute } from './modules/moduleRegistry.js';
import { openQrTrackingModal, renderPublicTrackingView } from './modules/receiptModal.js';
import { openGlobalSearchModal } from './modules/globalSearchModal.js';
import { openFileWorkspaceModal } from './modules/filesModule.js';
import { showToast } from './components/toast.js';
import { t } from './core/i18n.js';
import { escapeHtml } from './utils/dom.js';

const appRoot = document.getElementById('app');
let shellCleanup = null;

function getTrackCodeFromHash() {
  const hash = window.location.hash || '';
  const qIdx = hash.indexOf('?');
  if (qIdx === -1) return '';
  return new URLSearchParams(hash.slice(qIdx + 1)).get('track') || '';
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showToast('A newer version of TapalSetu is ready. Refresh to update.', { type: 'info', duration: 8000 });
          }
        });
      });
    } catch (err) {
      console.warn('[PWA] Service Worker registration skipped:', err.message);
    }
  });
}

function bindGlobalKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (!state.get('session') || state.get('appLocked')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openGlobalSearchModal({ onOpenFile: (fileId) => openFileWorkspaceModal(fileId) });
    }
  });
}

async function mountWorkspace() {
  if (typeof shellCleanup === 'function') { shellCleanup(); shellCleanup = null; }
  const session = state.get('session');
  const trackCode = getTrackCodeFromHash();
  if (!session) {
    if (trackCode) { await renderPublicTrackingView(appRoot, trackCode, { onBackToLogin: () => mountWorkspace() }); window.__TAPALSETU_BOOTED__ = true; return; }
    await renderAuthView(appRoot, { onAuthenticated: () => { refreshSyncBadge(); router.start(); mountWorkspace(); } });
    window.__TAPALSETU_BOOTED__ = true;
    return;
  }
  const shell = renderAppShell(appRoot, { onAfterUserSwitch: () => mountWorkspace() });
  shellCleanup = shell.cleanup;
  window.__TAPALSETU_BOOTED__ = true;
  if (shell.mainEl) await renderActiveRoute(shell.mainEl, state.get('route'));
  if (trackCode) openQrTrackingModal(trackCode);
  if (state.get('appLocked')) showAppLockOverlay();
}

async function bootstrap() {
  state.initThemeAndLang();
  registerServiceWorker();
  initPwaAndNetworkWatchers();
  bindGlobalKeyboardShortcuts();

  eventBus.on('route:changed', () => { if (state.get('session')) mountWorkspace(); });
  eventBus.on('state:lang', () => { if (state.get('session')) mountWorkspace(); });
  eventBus.on('state:theme', () => { if (state.get('session')) mountWorkspace(); });
  eventBus.on('state:sidebarCollapsed', () => { const el = appRoot.querySelector('.app-shell'); if (el) el.classList.toggle('sidebar-collapsed', state.get('sidebarCollapsed')); });
  eventBus.on('state:mobileDrawerOpen', () => { const el = appRoot.querySelector('.app-shell'); if (el) el.classList.toggle('mobile-drawer-open', state.get('mobileDrawerOpen')); });
  eventBus.on('state:officeSettings', () => { if (state.get('session')) mountWorkspace(); });
  eventBus.on('state:labelOverrides', () => { if (state.get('session')) mountWorkspace(); });
  eventBus.on('state:isOnline', () => { if (state.get('session')) mountWorkspace(); });
  eventBus.on('state:pendingSyncCount', () => {
    const counts = state.get('pendingSyncCount');
    const pill = appRoot.querySelector('.mode-pill');
    if (pill && state.get('isOnline')) {
      pill.innerHTML = `<span class="mode-dot"></span> ${escapeHtml(t(`mode.${state.get('session')?.mode || 'demo'}`))}${counts > 0 ? ` · ${counts}Q` : ''}`;
    }
  });
  eventBus.on('state:appLocked', ({ value }) => { if (value && state.get('session')) showAppLockOverlay(); });
  eventBus.on('state:navCounts', () => {
    const counts = state.get('navCounts');
    appRoot.querySelectorAll('.nav-item[data-route]').forEach((item) => {
      const key = item.dataset.route;
      if (key in counts) {
        let badge = item.querySelector('.nav-badge');
        if (counts[key] > 0) {
          if (!badge) { badge = document.createElement('span'); badge.className = 'nav-badge'; item.appendChild(badge); }
          badge.textContent = String(counts[key]);
        } else if (badge) badge.remove();
      }
    });
  });
  eventBus.on('auth:loggedOut', async ({ expired } = {}) => {
    if (typeof shellCleanup === 'function') { shellCleanup(); shellCleanup = null; }
    if (expired) showToast(t('auth.sessionExpired'), { type: 'warning' });
    await renderAuthView(appRoot, { expired: Boolean(expired), onAuthenticated: () => { refreshSyncBadge(); router.start(); mountWorkspace(); } });
  });

  const restored = await restoreSession();
  if (restored && !restored.expired) {
    await refreshSyncBadge();
    if (state.get('officeSettings')?.appLockEnabled && state.get('officeSettings')?.appLockPinHash) state.set('appLocked', true);
    router.start();
    await mountWorkspace();
  } else {
    const trackCode = getTrackCodeFromHash();
    if (trackCode) await renderPublicTrackingView(appRoot, trackCode, { onBackToLogin: () => mountWorkspace() });
    else await renderAuthView(appRoot, { expired: Boolean(restored?.expired), onAuthenticated: () => { refreshSyncBadge(); router.start(); mountWorkspace(); } });
    window.__TAPALSETU_BOOTED__ = true;
  }
}

bootstrap().catch((err) => {
  window.__TAPALSETU_BOOTED__ = true;
  console.error('[TapalSetu] Fatal boot error:', err);
  appRoot.innerHTML = `<div class="boot-screen"><div class="boot-card"><h2 class="text-danger">Startup Error</h2><p class="boot-sub">${escapeHtml(err.message)}</p></div></div>`;
});
