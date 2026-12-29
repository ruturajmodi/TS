/**
 * Reusable Loading, Empty, Error & Access Denied State Components
 */
import { escapeHtml } from '../utils/dom.js';
import { iconSvg } from './icons.js';
import { t } from '../core/i18n.js';

export function loadingStateHtml(label = t('common.loading')) {
  return `
    <div class="state-box" role="status">
      <div class="spinner" aria-hidden="true"></div>
      <p class="state-desc">${escapeHtml(label)}</p>
    </div>
  `;
}

export function emptyStateHtml({ icon = 'inbox', title = t('common.emptyTitle'), description = t('common.emptyDesc') } = {}) {
  return `
    <div class="state-box">
      <div class="state-icon">${iconSvg(icon, 24)}</div>
      <h4 class="state-title">${escapeHtml(title)}</h4>
      <p class="state-desc">${escapeHtml(description)}</p>
    </div>
  `;
}

export function accessDeniedHtml() {
  return `
    <div class="card">
      <div class="state-box">
        <div class="state-icon" style="color: var(--danger-700); background: var(--danger-50); border-color: var(--danger-100);">
          ${iconSvg('lock', 24)}
        </div>
        <h3 class="state-title">${escapeHtml(t('common.accessDeniedTitle'))}</h3>
        <p class="state-desc">${escapeHtml(t('common.accessDeniedDesc'))}</p>
      </div>
    </div>
  `;
}
