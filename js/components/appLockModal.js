/**
 * Application Lock Screen Overlay (PIN hashed via Web Crypto SHA-256)
 */
import { state } from '../core/state.js';
import { t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { hashPassword } from '../utils/crypto.js';
import { iconSvg } from './icons.js';
import { showToast } from './toast.js';

export function showAppLockOverlay({ onUnlocked } = {}) {
  if (document.getElementById('app-lock-overlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'app-lock-overlay';
  overlay.className = 'app-lock-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `
    <div class="app-lock-card">
      <div class="state-icon" style="margin:0 auto 0.75rem; background:var(--brand-50); color:var(--brand-800); border-color:var(--brand-100);">${iconSvg('lock', 26)}</div>
      <h2 style="font-size:1.2rem; margin-bottom:0.25rem;">${escapeHtml(t('lock.title'))}</h2>
      <p class="text-muted" style="font-size:0.84rem; margin-bottom:1.15rem;">${escapeHtml(t('lock.subtitle'))}</p>
      <form id="app-lock-form" style="display:flex; flex-direction:column; gap:0.75rem;">
        <input type="password" inputmode="numeric" maxlength="8" id="app-lock-pin" class="input" style="text-align:center; font-size:1.35rem; letter-spacing:0.35em;" placeholder="••••" required autofocus />
        <div id="app-lock-error" class="form-error" style="text-align:center;"></div>
        <button type="submit" class="btn btn-primary" style="width:100%;">${iconSvg('key', 16)} ${escapeHtml(t('lock.unlockBtn'))}</button>
      </form>
    </div>
  `;
  document.body.appendChild(overlay);
  const pinInput = overlay.querySelector('#app-lock-pin');
  const errEl = overlay.querySelector('#app-lock-error');
  setTimeout(() => pinInput?.focus(), 60);
  overlay.querySelector('#app-lock-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.textContent = '';
    const expected = state.get('officeSettings')?.appLockPinHash;
    const candidate = await hashPassword(pinInput.value.trim(), 'tapalsetu_applock');
    if (expected && candidate !== expected) { errEl.textContent = t('lock.wrongPin'); pinInput.value = ''; pinInput.focus(); return; }
    state.set('appLocked', false);
    overlay.remove();
    showToast(t('lock.unlocked'), { type: 'success' });
    if (typeof onUnlocked === 'function') onUnlocked();
  });
}
