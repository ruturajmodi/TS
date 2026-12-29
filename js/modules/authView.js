/**
 * Authentication Screen (Demo Mode + Firebase Cloud Mode)
 */
import { state } from '../core/state.js';
import { getLang, t, toggleLanguage } from '../core/i18n.js';
import { checkFirebaseConfig, getDemoAccountHints, loginCloud, loginDemo } from '../services/authService.js';
import { escapeHtml } from '../utils/dom.js';
import { iconSvg } from '../components/icons.js';
import { renderField, validateForm } from '../components/formFields.js';
import { showToast } from '../components/toast.js';

export async function renderAuthView(rootEl, { expired = false, onAuthenticated } = {}) {
  let activeMode = 'demo';
  const firebaseStatus = await checkFirebaseConfig();

  function render() {
    const lang = getLang();
    const theme = state.get('theme');
    const demoHints = getDemoAccountHints();

    const cloudBlock = !firebaseStatus.configured
      ? `
        <div class="callout warning" style="margin-bottom: 1rem;">
          <span style="flex-shrink:0; margin-top:2px;">${iconSvg('alert-triangle', 18)}</span>
          <div>
            <div style="font-weight:700; margin-bottom:0.2rem;">${escapeHtml(t('auth.cloudUnconfiguredTitle'))}</div>
            <div class="text-secondary" style="font-size:0.82rem;">${escapeHtml(t('auth.cloudUnconfiguredDesc'))}</div>
          </div>
        </div>
      `
      : '';

    const demoChips = activeMode === 'demo'
      ? `
        <div class="demo-accounts-grid">
          <p class="form-hint" style="font-weight:600;">${escapeHtml(t('auth.quickDemoTitle'))}</p>
          ${demoHints.map((acc) => `
            <button type="button" class="demo-account-chip" data-fill-demo="${escapeHtml(acc.username)}">
              <div>
                <div style="font-weight:700; font-size:0.85rem;">${escapeHtml(lang === 'gu' ? acc.nameGu : acc.nameEn)}</div>
                <div class="form-hint">${escapeHtml(lang === 'gu' ? acc.descGu : acc.descEn)} · <span class="mono">${escapeHtml(acc.username)}</span></div>
              </div>
              <span class="badge badge-brand">${escapeHtml(t('auth.useAccount'))}</span>
            </button>
          `).join('')}
        </div>
      `
      : '';

    rootEl.innerHTML = `
      <div class="auth-page">
        <section class="auth-hero">
          <div class="auth-hero-top">
            <div class="auth-emblem-row">
              <img src="./assets/icons/icon.svg" alt="TapalSetu Emblem" />
              <div>
                <div style="font-size:1.3rem; font-weight:800; letter-spacing:-0.01em;">${escapeHtml(t('app.name'))}</div>
                <div style="font-size:0.82rem; color:#CBD5E1;">${escapeHtml(t('app.tagline'))}</div>
              </div>
            </div>

            <h1>${escapeHtml(t('auth.heroTitle'))}</h1>
            <p class="auth-hero-desc">${escapeHtml(t('auth.heroDesc'))}</p>

            <div class="auth-feature-list">
              <div class="auth-feature-item">
                <span class="auth-feature-icon">${iconSvg('inbox', 19)}</span>
                <div>
                  <div style="font-weight:700; font-size:0.9rem;">${escapeHtml(t('auth.feat1Title'))}</div>
                  <div style="font-size:0.81rem; color:#CBD5E1;">${escapeHtml(t('auth.feat1Desc'))}</div>
                </div>
              </div>
              <div class="auth-feature-item">
                <span class="auth-feature-icon">${iconSvg('shield-check', 19)}</span>
                <div>
                  <div style="font-weight:700; font-size:0.9rem;">${escapeHtml(t('auth.feat2Title'))}</div>
                  <div style="font-size:0.81rem; color:#CBD5E1;">${escapeHtml(t('auth.feat2Desc'))}</div>
                </div>
              </div>
              <div class="auth-feature-item">
                <span class="auth-feature-icon">${iconSvg('languages', 19)}</span>
                <div>
                  <div style="font-weight:700; font-size:0.9rem;">${escapeHtml(t('auth.feat3Title'))}</div>
                  <div style="font-size:0.81rem; color:#CBD5E1;">${escapeHtml(t('auth.feat3Desc'))}</div>
                </div>
              </div>
            </div>
          </div>

          <div class="auth-hero-footer">
            <span>TapalSetu v1.0 · Phase 1 Foundation</span>
            <span>GitHub Pages · Offline PWA · IndexedDB</span>
          </div>
        </section>

        <section class="auth-panel">
          <div class="auth-card">
            <div class="auth-card-top">
              <div>
                <h2 style="font-size:1.25rem;">${escapeHtml(t('auth.welcome'))}</h2>
                <p class="text-muted" style="font-size:0.82rem; margin-top:0.2rem;">${escapeHtml(t('auth.subtitle'))}</p>
              </div>
              <div style="display:flex; gap:0.35rem; flex-shrink:0;">
                <button type="button" class="btn btn-secondary btn-sm" id="auth-lang-btn">
                  ${escapeHtml(t('header.language'))}
                </button>
                <button type="button" class="btn-icon" id="auth-theme-btn" style="width:32px; height:32px;" aria-label="Toggle theme">
                  ${iconSvg(theme === 'dark' ? 'sun' : 'moon', 15)}
                </button>
              </div>
            </div>

            ${expired ? `
              <div class="callout warning" style="margin-bottom: 1rem;">
                <span>${iconSvg('clock', 17)}</span>
                <span>${escapeHtml(t('auth.sessionExpired'))}</span>
              </div>
            ` : ''}

            <div class="mode-tabs" role="tablist">
              <button type="button" role="tab" aria-selected="${activeMode === 'demo'}"
                class="mode-tab ${activeMode === 'demo' ? 'active' : ''}" data-mode="demo">
                ${iconSvg('flask', 15)} ${escapeHtml(t('mode.demo'))}
              </button>
              <button type="button" role="tab" aria-selected="${activeMode === 'cloud'}"
                class="mode-tab ${activeMode === 'cloud' ? 'active' : ''}" data-mode="cloud">
                ${iconSvg('cloud', 15)} ${escapeHtml(t('mode.cloud'))}
              </button>
            </div>

            <p class="form-hint" style="margin-bottom: 1rem;">
              ${escapeHtml(activeMode === 'demo' ? t('mode.demoDesc') : t('mode.cloudDesc'))}
            </p>

            ${activeMode === 'cloud' ? cloudBlock : ''}

            <form id="auth-login-form" class="form-grid" novalidate>
              ${renderField({
                name: 'identifier',
                label: activeMode === 'cloud' ? t('auth.email') : t('auth.username'),
                type: activeMode === 'cloud' ? 'email' : 'text',
                value: activeMode === 'demo' ? 'officer' : '',
                placeholder: activeMode === 'cloud' ? 'officer@office.gov.in' : 'officer / clerk / employee',
                required: true,
                fullWidth: true,
                autocomplete: 'username'
              })}
              ${renderField({
                name: 'password',
                label: t('auth.password'),
                type: 'password',
                value: activeMode === 'demo' ? 'demo123' : '',
                placeholder: '••••••••',
                required: true,
                fullWidth: true,
                autocomplete: 'current-password'
              })}
              <div id="auth-form-error" class="form-error form-field full"></div>
              <div class="form-field full">
                <button type="submit" class="btn btn-primary" id="auth-submit-btn" style="width:100%; min-height:42px;"
                  ${activeMode === 'cloud' && !firebaseStatus.configured ? 'disabled' : ''}>
                  ${iconSvg(activeMode === 'cloud' ? 'cloud' : 'shield-check', 17)}
                  <span>${escapeHtml(activeMode === 'cloud' ? t('auth.signInCloud') : t('auth.signInDemo'))}</span>
                </button>
              </div>
            </form>

            ${demoChips}
          </div>
        </section>
      </div>
    `;

    rootEl.querySelector('#auth-lang-btn')?.addEventListener('click', () => {
      toggleLanguage();
      render();
    });

    rootEl.querySelector('#auth-theme-btn')?.addEventListener('click', () => {
      state.set('theme', state.get('theme') === 'dark' ? 'light' : 'dark');
      render();
    });

    rootEl.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeMode = btn.dataset.mode;
        render();
      });
    });

    rootEl.querySelectorAll('[data-fill-demo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const form = rootEl.querySelector('#auth-login-form');
        form.querySelector('[name="identifier"]').value = btn.dataset.fillDemo;
        form.querySelector('[name="password"]').value = 'demo123';
        rootEl.querySelector('#auth-form-error').textContent = '';
      });
    });

    const form = rootEl.querySelector('#auth-login-form');
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = rootEl.querySelector('#auth-form-error');
      const submitBtn = rootEl.querySelector('#auth-submit-btn');
      errBox.textContent = '';

      const check = validateForm(form, {
        identifier: { email: activeMode === 'cloud' }
      });
      if (!check.valid) return;

      submitBtn.disabled = true;
      try {
        if (activeMode === 'cloud') {
          await loginCloud(check.data.identifier, check.data.password);
        } else {
          await loginDemo(check.data.identifier, check.data.password);
        }
        if (typeof onAuthenticated === 'function') onAuthenticated();
      } catch (err) {
        if (err.message === 'ACCOUNT_DISABLED') {
          errBox.textContent = t('auth.accountDisabled');
        } else if (err.message === 'FIREBASE_NOT_CONFIGURED') {
          errBox.textContent = t('auth.cloudUnconfiguredTitle');
        } else {
          errBox.textContent = t('auth.invalidCredentials');
        }
        showToast(errBox.textContent, { type: 'error' });
      } finally {
        if (submitBtn) submitBtn.disabled = activeMode === 'cloud' && !firebaseStatus.configured;
      }
    });
  }

  render();
}
