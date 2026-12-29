/**
 * TapalSetu Main Application Entry Point (ES Module)
 */
import { state } from './core/state.js';
import { eventBus } from './core/eventBus.js';
import { router } from './core/router.js';
import { restoreSession } from './services/authService.js';
import { renderAppShell } from './components/shell.js';
import { renderAuthView } from './modules/authView.js';
import { renderActiveRoute } from './modules/moduleRegistry.js';
import { openQrTrackingModal, renderPublicTrackingView } from './modules/receiptModal.js';
import { openGlobalSearchModal } from './modules/globalSearchModal.js';
import { openFileWorkspaceModal } from './modules/filesModule.js';
import { showToast } from './components/toast.js';
import { t } from './core/i18n.js';

const appRoot = document.getElementById('app');
let shellCleanup = null;

function getTrackCodeFromHash() {
  const hash = window.location.hash || '';
  const qIdx = hash.indexOf('?');
  if (qIdx === -1) return '';
  const params = new URLSearchParams(hash.slice(qIdx + 1));
  return params.get('track') || '';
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
            showToast('A newer version of TapalSetu is ready. Refresh to update.', {
              type: 'info',
              duration: 7000
            });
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
    if (!state.get('session')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openGlobalSearchModal({
        onOpenFile: (fileId) => openFileWorkspaceModal(fileId)
      });
    }
  });
}

async function mountWorkspace() {
  if (typeof shellCleanup === 'function') {
    shellCleanup();
    shellCleanup = null;
  }

  const session = state.get('session');
  const trackCode = getTrackCodeFromHash();

  if (!session) {
    if (trackCode) {
      await renderPublicTrackingView(appRoot, trackCode, {
        onBackToLogin: () => mountWorkspace()
      });
      return;
    }
    await renderAuthView(appRoot, {
      onAuthenticated: () => {
        router.start();
        mountWorkspace();
      }
    });
    return;
  }

  const shell = renderAppShell(appRoot, {
    onAfterUserSwitch: () => mountWorkspace()
  });
  shellCleanup = shell.cleanup;

  if (shell.mainEl) {
    await renderActiveRoute(shell.mainEl, state.get('route'));
  }

  if (trackCode) {
    openQrTrackingModal(trackCode);
  }
}

async function bootstrap() {
  state.initThemeAndLang();
  registerServiceWorker();
  bindGlobalKeyboardShortcuts();

  eventBus.on('route:changed', () => {
    if (state.get('session')) mountWorkspace();
  });
  eventBus.on('state:lang', () => {
    if (state.get('session')) mountWorkspace();
  });
  eventBus.on('state:theme', () => {
    if (state.get('session')) mountWorkspace();
  });
  eventBus.on('state:sidebarCollapsed', () => {
    const shellEl = appRoot.querySelector('.app-shell');
    if (shellEl) shellEl.classList.toggle('sidebar-collapsed', state.get('sidebarCollapsed'));
  });
  eventBus.on('state:mobileDrawerOpen', () => {
    const shellEl = appRoot.querySelector('.app-shell');
    if (shellEl) shellEl.classList.toggle('mobile-drawer-open', state.get('mobileDrawerOpen'));
  });
  eventBus.on('state:officeSettings', () => {
    if (state.get('session')) mountWorkspace();
  });
  eventBus.on('state:navCounts', () => {
    // Update sidebar badges cleanly without disrupting open modals
    const counts = state.get('navCounts');
    appRoot.querySelectorAll('.nav-item[data-route]').forEach((item) => {
      const key = item.dataset.route;
      if (key in counts) {
        let badge = item.querySelector('.nav-badge');
        if (counts[key] > 0) {
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'nav-badge';
            item.appendChild(badge);
          }
          badge.textContent = String(counts[key]);
        } else if (badge) {
          badge.remove();
        }
      }
    });
  });
  eventBus.on('auth:loggedOut', async ({ expired } = {}) => {
    if (typeof shellCleanup === 'function') {
      shellCleanup();
      shellCleanup = null;
    }
    if (expired) {
      showToast(t('auth.sessionExpired'), { type: 'warning' });
    }
    await renderAuthView(appRoot, {
      expired: Boolean(expired),
      onAuthenticated: () => {
        router.start();
        mountWorkspace();
      }
    });
  });

  const restored = await restoreSession();
  if (restored && !restored.expired) {
    router.start();
    await mountWorkspace();
  } else {
    const trackCode = getTrackCodeFromHash();
    if (trackCode) {
      await renderPublicTrackingView(appRoot, trackCode, {
        onBackToLogin: () => mountWorkspace()
      });
    } else {
      await renderAuthView(appRoot, {
        expired: Boolean(restored?.expired),
        onAuthenticated: () => {
          router.start();
          mountWorkspace();
        }
      });
    }
  }
}

bootstrap().catch((err) => {
  console.error('[TapalSetu] Fatal boot error:', err);
  appRoot.innerHTML = `
    <div class="boot-screen">
      <div class="boot-card">
        <h2 class="text-danger">Startup Error</h2>
        <p class="boot-sub">${err.message}</p>
      </div>
    </div>
  `;
});
