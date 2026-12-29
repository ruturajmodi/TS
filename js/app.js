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
import { showToast } from './components/toast.js';
import { t } from './core/i18n.js';

const appRoot = document.getElementById('app');
let shellCleanup = null;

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

async function mountWorkspace() {
  if (typeof shellCleanup === 'function') {
    shellCleanup();
    shellCleanup = null;
  }

  const session = state.get('session');
  if (!session) {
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
}

async function bootstrap() {
  state.initThemeAndLang();
  registerServiceWorker();

  // Re-render workspace cleanly when reactive app state updates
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
    if (state.get('session')) mountWorkspace();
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

  // Attempt session restoration
  const restored = await restoreSession();
  if (restored && !restored.expired) {
    router.start();
    await mountWorkspace();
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
