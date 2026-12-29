/**
 * Responsive Application Shell
 * Desktop: Expandable/collapsible sidebar + sticky top header + workspace
 * Mobile: Compact top header + slide-over navigation drawer + bottom nav
 */
import { state } from '../core/state.js';
import { MOBILE_BOTTOM_NAV, NAV_SECTIONS } from '../core/config.js';
import { getLang, labelRole, t, toggleLanguage } from '../core/i18n.js';
import { router } from '../core/router.js';
import { hasPermission, logout } from '../services/authService.js';
import { escapeHtml, getInitials } from '../utils/dom.js';
import { iconSvg } from './icons.js';
import { confirmDialog } from './modal.js';
import { showToast } from './toast.js';
import { openSwitchUserModal, openUserProfileModal } from './userProfileModal.js';
import { openGlobalSearchModal } from '../modules/globalSearchModal.js';
import { openQrTrackingModal } from '../modules/receiptModal.js';
import { openFileWorkspaceModal } from '../modules/filesModule.js';
import { promptInstallOrShowGuide } from './pwaManager.js';

export function renderAppShell(rootEl, { onAfterUserSwitch } = {}) {
  const session = state.get('session');
  const lang = getLang();
  const theme = state.get('theme');
  const collapsed = state.get('sidebarCollapsed');
  const drawerOpen = state.get('mobileDrawerOpen');
  const activeRoute = state.get('route');
  const counts = state.get('navCounts');
  const office = state.get('officeSettings');

  const officeName = lang === 'gu'
    ? (office.officeNameGu || office.officeNameEn)
    : (office.officeNameEn || office.officeNameGu);

  const displayName = lang === 'gu'
    ? (session?.user?.nameGu || session?.user?.name || '')
    : (session?.user?.name || '');

  const navHtml = NAV_SECTIONS.map((section) => {
    const visibleItems = section.items.filter((item) => hasPermission(item.id));
    if (!visibleItems.length) return '';
    const itemsHtml = visibleItems.map((item) => {
      const isActive = activeRoute === item.id;
      const badgeVal = item.badgeKey ? counts[item.badgeKey] : null;
      return `
        <a href="#/${item.path}" class="nav-item ${isActive ? 'active' : ''}" data-route="${item.id}" title="${escapeHtml(t(item.labelKey))}">
          <span class="nav-icon">${iconSvg(item.icon, 18)}</span>
          <span class="nav-label">${escapeHtml(t(item.labelKey))}</span>
          ${badgeVal ? `<span class="nav-badge">${badgeVal}</span>` : ''}
        </a>
      `;
    }).join('');
    return `
      <div class="nav-section-label">${escapeHtml(t(section.labelKey))}</div>
      ${itemsHtml}
    `;
  }).join('');

  const bottomNavHtml = MOBILE_BOTTOM_NAV
    .filter((item) => hasPermission(item.id))
    .map((item) => `
      <a href="#/${item.path}" class="bottom-nav-item ${activeRoute === item.id ? 'active' : ''}" data-route="${item.id}">
        ${iconSvg(item.icon, 20)}
        <span>${escapeHtml(t(item.labelKey))}</span>
      </a>
    `).join('');

  rootEl.innerHTML = `
    <div class="app-shell ${collapsed ? 'sidebar-collapsed' : ''} ${drawerOpen ? 'mobile-drawer-open' : ''}">
      <div class="sidebar-backdrop" data-close-drawer></div>

      <aside class="sidebar" aria-label="Main Navigation">
        <div class="sidebar-brand">
          <div class="brand-mark">
            <img src="./assets/icons/icon.svg" alt="TapalSetu" />
            <div class="brand-text">
              <span class="brand-name">${escapeHtml(t('app.name'))}</span>
              <span class="brand-sub">${escapeHtml(t('app.phaseBadge'))}</span>
            </div>
          </div>
          <button type="button" class="sidebar-collapse-btn" id="btn-toggle-sidebar"
            title="${escapeHtml(collapsed ? t('nav.expand') : t('nav.collapse'))}"
            aria-label="${escapeHtml(collapsed ? t('nav.expand') : t('nav.collapse'))}">
            ${iconSvg('panel-left', 16)}
          </button>
        </div>

        <nav class="sidebar-nav">${navHtml}</nav>

        <div class="sidebar-footer">
          <button type="button" class="sidebar-user-btn" id="btn-sidebar-profile">
            <span class="avatar-circle">${escapeHtml(getInitials(session?.user?.name))}</span>
            <span class="sidebar-footer-info">
              <span class="sidebar-user-name">${escapeHtml(displayName)}</span>
              <span class="sidebar-user-role">${escapeHtml(labelRole(session?.user?.role))}</span>
            </span>
          </button>
        </div>
      </aside>

      <div class="main-column">
        <header class="topbar">
          <div class="topbar-left">
            <button type="button" class="mobile-menu-btn" id="btn-mobile-menu" aria-label="${escapeHtml(t('nav.menu'))}">
              ${iconSvg('menu', 20)}
            </button>
            <div class="topbar-office">
              <span class="topbar-office-name">${escapeHtml(officeName)}</span>
              <span class="topbar-breadcrumb">
                <span>${escapeHtml(t(`nav.${activeRoute}`, activeRoute))}</span>
                <span class="hide-mobile">·</span>
                <span class="hide-mobile">${escapeHtml(session?.user?.branch || '')}</span>
              </span>
            </div>
          </div>

          <div class="topbar-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-global-search" title="Ctrl+K">
              ${iconSvg('search', 15)}
              <span class="hide-mobile">${escapeHtml(t('search.globalBtn'))}</span>
            </button>

            <button type="button" class="btn btn-secondary btn-sm" id="btn-qr-track" title="${escapeHtml(t('track.title'))}">
              ${iconSvg('qr-code', 15)}
              <span class="hide-mobile">${escapeHtml(t('track.btn'))}</span>
            </button>
            <span class="mode-pill ${state.get('isOnline') ? (session?.mode === 'cloud' ? 'cloud' : 'demo') : 'offline'} hide-mobile" title="Network &amp; Workspace Status">
              <span class="mode-dot"></span>
              ${escapeHtml(state.get('isOnline') ? t(`mode.${session?.mode || 'demo'}`) : 'Offline')}
              ${state.get('pendingSyncCount') > 0 ? ` · ${state.get('pendingSyncCount')}Q` : ''}
            </span>

            <button type="button" class="btn btn-secondary btn-sm" id="btn-toggle-lang" title="Switch Language">
              ${iconSvg('languages', 15)}
              <span>${escapeHtml(t('header.language'))}</span>
            </button>

            <button type="button" class="btn-icon" id="btn-toggle-theme"
              title="${escapeHtml(theme === 'dark' ? t('header.themeLight') : t('header.themeDark'))}"
              aria-label="${escapeHtml(theme === 'dark' ? t('header.themeLight') : t('header.themeDark'))}">
              ${iconSvg(theme === 'dark' ? 'sun' : 'moon', 17)}
            </button>

            <div class="dropdown" id="user-dropdown">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-user-menu" aria-haspopup="true" aria-expanded="false">
                <span class="avatar-circle" style="width:24px; height:24px; font-size:0.68rem;">${escapeHtml(getInitials(session?.user?.name))}</span>
                <span class="hide-mobile" style="max-width:120px; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(displayName)}</span>
              </button>
              <div class="dropdown-menu" role="menu">
                <div class="dropdown-header">
                  <div style="font-weight:700; font-size:0.86rem;">${escapeHtml(displayName)}</div>
                  <div class="text-muted" style="font-size:0.75rem;">${escapeHtml(labelRole(session?.user?.role))}</div>
                </div>
                <button type="button" class="dropdown-item" id="menu-profile">
                  ${iconSvg('user', 15)} ${escapeHtml(t('header.profile'))}
                </button>
                <button type="button" class="dropdown-item" id="menu-switch-user">
                  ${iconSvg('repeat', 15)} ${escapeHtml(t('auth.switchUser'))}
                </button>
                <button type="button" class="dropdown-item" id="menu-install-pwa">
                  ${iconSvg('smartphone', 15)} ${escapeHtml(t('pwa.installBtn'))}
                </button>
                ${office.appLockEnabled ? `
                  <button type="button" class="dropdown-item" id="menu-lock-app">
                    ${iconSvg('lock', 15)} ${escapeHtml(t('lock.lockNow'))}
                  </button>
                ` : ''}
                <div class="dropdown-divider"></div>
                <button type="button" class="dropdown-item danger" id="menu-logout">
                  ${iconSvg('log-out', 15)} ${escapeHtml(t('auth.logout'))}
                </button>
              </div>
            </div>
          </div>
        </header>

        <main id="workspace-main" class="main-content" tabindex="-1"></main>
      </div>

      <nav class="mobile-bottom-nav" aria-label="Quick Mobile Navigation">
        ${bottomNavHtml}
      </nav>
    </div>
  `;

  // Wire Shell Events
  rootEl.querySelector('#btn-toggle-sidebar')?.addEventListener('click', () => {
    state.set('sidebarCollapsed', !state.get('sidebarCollapsed'));
  });

  rootEl.querySelector('#btn-mobile-menu')?.addEventListener('click', () => {
    state.set('mobileDrawerOpen', !state.get('mobileDrawerOpen'));
  });

  rootEl.querySelector('[data-close-drawer]')?.addEventListener('click', () => {
    state.set('mobileDrawerOpen', false);
  });

  rootEl.querySelectorAll('[data-route]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      router.navigate(link.dataset.route);
    });
  });

  rootEl.querySelector('#btn-global-search')?.addEventListener('click', () => {
    openGlobalSearchModal({
      onOpenFile: (fileId) => openFileWorkspaceModal(fileId)
    });
  });

  rootEl.querySelector('#btn-qr-track')?.addEventListener('click', () => {
    openQrTrackingModal('');
  });

  rootEl.querySelector('#btn-toggle-lang')?.addEventListener('click', () => {
    toggleLanguage();
  });

  rootEl.querySelector('#btn-toggle-theme')?.addEventListener('click', () => {
    state.set('theme', state.get('theme') === 'dark' ? 'light' : 'dark');
  });

  rootEl.querySelector('#btn-sidebar-profile')?.addEventListener('click', () => {
    openUserProfileModal();
  });

  // Dropdown toggle
  const dropdown = rootEl.querySelector('#user-dropdown');
  const menuBtn = rootEl.querySelector('#btn-user-menu');
  menuBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = dropdown.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(isOpen));
  });

  const closeDropdown = (e) => {
    if (dropdown && !dropdown.contains(e.target)) {
      dropdown.classList.remove('open');
      menuBtn?.setAttribute('aria-expanded', 'false');
    }
  };
  document.addEventListener('click', closeDropdown, { once: false });

  rootEl.querySelector('#menu-profile')?.addEventListener('click', () => {
    dropdown.classList.remove('open');
    openUserProfileModal();
  });

  rootEl.querySelector('#menu-switch-user')?.addEventListener('click', () => {
    dropdown.classList.remove('open');
    openSwitchUserModal(onAfterUserSwitch);
  });
  rootEl.querySelector('#menu-install-pwa')?.addEventListener('click', () => {
    dropdown.classList.remove('open');
    promptInstallOrShowGuide();
  });
  rootEl.querySelector('#menu-lock-app')?.addEventListener('click', () => {
    dropdown.classList.remove('open');
    state.set('appLocked', true);
  });

  rootEl.querySelector('#menu-logout')?.addEventListener('click', async () => {
    dropdown.classList.remove('open');
    const ok = await confirmDialog({
      title: t('auth.logoutConfirmTitle'),
      message: t('auth.logoutConfirmMsg'),
      confirmLabel: t('auth.logout'),
      danger: true
    });
    if (ok) {
      await logout();
      showToast(t('auth.loggedOut'), { type: 'info' });
    }
  });

  return {
    mainEl: rootEl.querySelector('#workspace-main'),
    cleanup: () => {
      document.removeEventListener('click', closeDropdown);
    }
  };
}
