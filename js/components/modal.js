/**
 * Reusable Accessible Modal & Confirmation Dialog System
 */
import { escapeHtml } from '../utils/dom.js';
import { iconSvg } from './icons.js';
import { t } from '../core/i18n.js';

let activeCleanup = null;

export function closeModal() {
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

export function openModal({ title = '', body = '', footer = '', size = 'md', onMount = null, onClose = null }) {
  closeModal();
  const root = document.getElementById('modal-root');
  if (!root) return null;

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-dialog modal-${size}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="modal-header">
        <h3 class="modal-title">${escapeHtml(title)}</h3>
        <button type="button" class="btn-icon modal-close-btn" aria-label="${escapeHtml(t('common.close'))}">
          ${iconSvg('x', 18)}
        </button>
      </div>
      <div class="modal-body"></div>
      ${footer ? `<div class="modal-footer"></div>` : ''}
    </div>
  `;

  const bodyEl = backdrop.querySelector('.modal-body');
  if (typeof body === 'string') {
    bodyEl.innerHTML = body;
  } else if (body instanceof HTMLElement) {
    bodyEl.appendChild(body);
  }

  const footerEl = backdrop.querySelector('.modal-footer');
  if (footerEl) {
    if (typeof footer === 'string') {
      footerEl.innerHTML = footer;
    } else if (footer instanceof HTMLElement) {
      footerEl.appendChild(footer);
    }
  }

  const handleClose = () => {
    closeModal();
    if (typeof onClose === 'function') onClose();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') handleClose();
  };

  backdrop.querySelector('.modal-close-btn').addEventListener('click', handleClose);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) handleClose();
  });
  document.addEventListener('keydown', onKeyDown);

  activeCleanup = () => {
    document.removeEventListener('keydown', onKeyDown);
  };

  root.appendChild(backdrop);
  if (typeof onMount === 'function') {
    onMount(backdrop.querySelector('.modal-dialog'), handleClose);
  }
  return { dialog: backdrop.querySelector('.modal-dialog'), close: handleClose };
}

export function confirmDialog({ title, message, confirmLabel, cancelLabel, danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      closeModal();
      resolve(val);
    };

    const footer = document.createElement('div');
    footer.style.display = 'flex';
    footer.style.gap = '0.5rem';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.textContent = cancelLabel || t('common.cancel');
    cancelBtn.addEventListener('click', () => finish(false));

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
    confirmBtn.textContent = confirmLabel || t('common.confirm');
    confirmBtn.addEventListener('click', () => finish(true));

    footer.append(cancelBtn, confirmBtn);

    openModal({
      title,
      size: 'sm',
      body: `<p class="text-secondary">${escapeHtml(message)}</p>`,
      footer,
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      }
    });
  });
}
