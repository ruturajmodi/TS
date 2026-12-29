/**
 * Toast Notification Service
 */
import { escapeHtml } from '../utils/dom.js';
import { iconSvg } from './icons.js';

const ICON_BY_TYPE = {
  success: 'check-circle',
  error: 'alert-triangle',
  warning: 'alert-triangle',
  info: 'info'
};

export function showToast(message, { type = 'info', title = '', duration = 3600 } = {}) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `
    <span style="margin-top: 2px; flex-shrink: 0;">${iconSvg(ICON_BY_TYPE[type] || 'info', 18)}</span>
    <div class="toast-body">
      ${title ? `<div class="toast-title">${escapeHtml(title)}</div>` : ''}
      <div class="toast-msg">${escapeHtml(message)}</div>
    </div>
    <button type="button" class="btn btn-ghost btn-sm" aria-label="Dismiss" style="padding: 2px; min-height: 24px;">
      ${iconSvg('x', 15)}
    </button>
  `;

  const remove = () => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  };

  toast.querySelector('button').addEventListener('click', remove);
  root.appendChild(toast);

  if (duration > 0) {
    setTimeout(remove, duration);
  }
}
