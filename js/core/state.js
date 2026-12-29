/**
 * Centralized Application State Store
 */
import { eventBus } from './eventBus.js';

const PREFS_KEY = 'tapalsetu_ui_prefs_v1';

function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
  } catch {
    return {};
  }
}

function savePrefs(partial) {
  try {
    const current = loadPrefs();
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...current, ...partial }));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

const initialPrefs = loadPrefs();

const _state = {
  lang: initialPrefs.lang === 'gu' ? 'gu' : 'en',
  theme: initialPrefs.theme === 'dark' ? 'dark' : 'light',
  sidebarCollapsed: Boolean(initialPrefs.sidebarCollapsed),
  mobileDrawerOpen: false,
  route: 'dashboard',
  session: null,        // { mode: 'demo'|'cloud', user, accountNamespace, expiresAt, issuedAt }
  officeSettings: {
    officeNameEn: 'Establishment Branch, Collectorate Office',
    officeNameGu: 'મહેકમ શાખા, કલેક્ટર કચેરી',
    sessionTimeoutMinutes: 120
  },
  navCounts: {
    inward: 0,
    worksheets: 0,
    outward: 0,
    pending: 0,
    files: 0,
    tasks: 0
  }
};

export const state = {
  get(key) {
    return key ? _state[key] : { ..._state };
  },

  set(key, value) {
    const prev = _state[key];
    _state[key] = value;

    if (key === 'lang') {
      document.documentElement.lang = value;
      savePrefs({ lang: value });
    } else if (key === 'theme') {
      document.documentElement.setAttribute('data-theme', value);
      savePrefs({ theme: value });
    } else if (key === 'sidebarCollapsed') {
      savePrefs({ sidebarCollapsed: Boolean(value) });
    }

    eventBus.emit(`state:${key}`, { value, prev });
    eventBus.emit('state:change', { key, value, prev });
  },

  setOfficeSettings(settings) {
    _state.officeSettings = { ..._state.officeSettings, ...settings };
    eventBus.emit('state:officeSettings', _state.officeSettings);
  },

  setNavCounts(counts) {
    _state.navCounts = { ..._state.navCounts, ...counts };
    eventBus.emit('state:navCounts', _state.navCounts);
  },

  initThemeAndLang() {
    document.documentElement.setAttribute('data-theme', _state.theme);
    document.documentElement.lang = _state.lang;
  }
};
