/**
 * User Profile & Authenticated User Switcher Modals
 */
import { state } from '../core/state.js';
import { getLang, labelRole, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDateTime } from '../utils/date.js';
import { openModal } from './modal.js';
import { renderField, validateForm } from './formFields.js';
import { showToast } from './toast.js';
import { getDemoAccountHints, switchUser, updateCurrentUserProfile } from '../services/authService.js';

export function openUserProfileModal() {
  const session = state.get('session');
  if (!session) return;
  const lang = getLang();
  const user = session.user;

  const permBadges = (session.permissions || [])
    .map((p) => `<span class="badge badge-brand">${escapeHtml(t(`nav.${p}`, p))}</span>`)
    .join(' ');

  const body = `
    <div class="kv-grid" style="margin-bottom: 1.15rem; padding-bottom: 1rem; border-bottom: 1px solid var(--border-subtle);">
      <div class="kv-item">
        <span class="kv-label">${escapeHtml(t('profile.role'))}</span>
        <span class="kv-value"><span class="badge badge-info">${escapeHtml(labelRole(user.role))}</span></span>
      </div>
      <div class="kv-item">
        <span class="kv-label">${escapeHtml(t('profile.mode'))}</span>
        <span class="kv-value"><span class="badge ${session.mode === 'cloud' ? 'badge-success' : 'badge-warning'}">${escapeHtml(t(`mode.${session.mode}`))}</span></span>
      </div>
      <div class="kv-item">
        <span class="kv-label">${escapeHtml(t('field.username'))}</span>
        <span class="kv-value mono">${escapeHtml(user.username || user.email)}</span>
      </div>
      <div class="kv-item">
        <span class="kv-label">${escapeHtml(t('header.sessionExpires'))}</span>
        <span class="kv-value tabular">${escapeHtml(formatDateTime(session.expiresAt, lang))}</span>
      </div>
      <div class="kv-item full">
        <span class="kv-label">${escapeHtml(t('profile.permissions'))}</span>
        <div style="display:flex; flex-wrap:wrap; gap:0.35rem; margin-top:0.25rem;">${permBadges}</div>
      </div>
    </div>

    <form id="profile-edit-form" class="form-grid" novalidate>
      ${renderField({ name: 'name', label: `${t('profile.fullName')} (English)`, value: user.name, required: true })}
      ${renderField({ name: 'nameGu', label: `${t('profile.fullName')} (ગુજરાતી)`, value: user.nameGu || user.name, required: true })}
      ${renderField({ name: 'branch', label: t('profile.branch'), value: user.branch || '', required: true, fullWidth: true })}
    </form>
  `;

  const footer = `
    <button type="button" class="btn btn-secondary" data-close-modal>${escapeHtml(t('common.cancel'))}</button>
    <button type="submit" form="profile-edit-form" class="btn btn-primary">${escapeHtml(t('common.save'))}</button>
  `;

  openModal({
    title: t('profile.title'),
    body,
    footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-modal]').addEventListener('click', close);
      const form = dialog.querySelector('#profile-edit-form');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const check = validateForm(form);
        if (!check.valid) return;
        try {
          await updateCurrentUserProfile(check.data);
          showToast(t('profile.updated'), { type: 'success' });
          close();
        } catch (err) {
          showToast(err.message, { type: 'error' });
        }
      });
    }
  });
}

export function openSwitchUserModal(onSwitched) {
  const session = state.get('session');
  const currentMode = session?.mode || 'demo';
  const lang = getLang();

  const hints = currentMode === 'demo'
    ? `
      <div class="demo-accounts-grid" style="margin-top:0.9rem; padding-top:0.9rem;">
        <p class="form-hint" style="font-weight:600;">${escapeHtml(t('auth.quickDemoTitle'))}</p>
        ${getDemoAccountHints().map((acc) => `
          <button type="button" class="demo-account-chip" data-fill-user="${escapeHtml(acc.username)}">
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

  const body = `
    <p class="text-secondary" style="font-size:0.86rem; margin-bottom:1rem;">${escapeHtml(t('auth.switchUserHint'))}</p>
    <form id="switch-user-form" class="form-grid" novalidate>
      ${renderField({
        name: 'identifier',
        label: currentMode === 'cloud' ? t('auth.email') : t('auth.username'),
        type: currentMode === 'cloud' ? 'email' : 'text',
        required: true,
        fullWidth: true
      })}
      ${renderField({
        name: 'password',
        label: t('auth.password'),
        type: 'password',
        required: true,
        fullWidth: true
      })}
      <div id="switch-error" class="form-error form-field full"></div>
    </form>
    ${hints}
  `;

  const footer = `
    <button type="button" class="btn btn-secondary" data-close-modal>${escapeHtml(t('common.cancel'))}</button>
    <button type="submit" form="switch-user-form" class="btn btn-primary">${escapeHtml(t('auth.switchUser'))}</button>
  `;

  openModal({
    title: t('auth.switchUser'),
    size: 'sm',
    body,
    footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-modal]').addEventListener('click', close);
      const form = dialog.querySelector('#switch-user-form');
      const errBox = dialog.querySelector('#switch-error');

      dialog.querySelectorAll('[data-fill-user]').forEach((btn) => {
        btn.addEventListener('click', () => {
          form.querySelector('[name="identifier"]').value = btn.dataset.fillUser;
          form.querySelector('[name="password"]').value = 'demo123';
          errBox.textContent = '';
        });
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.textContent = '';
        const check = validateForm(form, {
          identifier: { email: currentMode === 'cloud' }
        });
        if (!check.valid) return;

        try {
          await switchUser({
            mode: currentMode,
            identifier: check.data.identifier,
            password: check.data.password
          });
          showToast(t('auth.switchUser'), { type: 'success' });
          close();
          if (typeof onSwitched === 'function') onSwitched();
        } catch (err) {
          errBox.textContent = err.message === 'ACCOUNT_DISABLED'
            ? t('auth.accountDisabled')
            : t('auth.invalidCredentials');
        }
      });
    }
  });
}
