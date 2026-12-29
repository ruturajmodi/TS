/**
 * PWA Install Prompt Manager & Offline Connectivity Monitor
 */
import { state } from '../core/state.js';
import { t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { openModal } from './modal.js';
import { showToast } from './toast.js';
import { iconSvg } from './icons.js';
import { processSyncQueue, refreshSyncBadge } from '../services/syncService.js';

let _deferredPrompt = null;

export function initPwaAndNetworkWatchers() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); _deferredPrompt = e; state.set('installPromptAvailable', true); });
  window.addEventListener('appinstalled', () => { _deferredPrompt = null; state.set('installPromptAvailable', false); showToast(t('pwa.installed'), { type: 'success' }); });
  window.addEventListener('online', async () => {
    state.set('isOnline', true); showToast(t('pwa.backOnline'), { type: 'info' }); await refreshSyncBadge();
    if (state.get('session')?.mode === 'cloud') {
      const res = await processSyncQueue();
      if (res.synced > 0) showToast(`${res.synced} offline change(s) synchronized.`, { type: 'success' });
    }
  });
  window.addEventListener('offline', () => { state.set('isOnline', false); state.set('syncStatus', 'offline'); showToast(t('pwa.wentOffline'), { type: 'warning' }); });
}

export async function promptInstallOrShowGuide() {
  if (_deferredPrompt) {
    _deferredPrompt.prompt();
    const { outcome } = await _deferredPrompt.userChoice;
    if (outcome === 'accepted') { _deferredPrompt = null; state.set('installPromptAvailable', false); }
    return;
  }
  openModal({
    title: t('pwa.installTitle'), size: 'md',
    body: `<div style="display:grid; gap:0.85rem; font-size:0.88rem;">
      <div class="callout info"><span>${iconSvg('smartphone', 18)}</span><div><strong>Android (Chrome / Edge)</strong><div class="text-secondary" style="margin-top:0.2rem;">Tap the browser menu (⋮) → select <em>"Add to Home screen"</em> or <em>"Install app"</em>.</div></div></div>
      <div class="callout"><span>${iconSvg('layers', 18)}</span><div><strong>Windows / Desktop (Chrome / Edge)</strong><div class="text-secondary" style="margin-top:0.2rem;">Click the Install icon inside the browser address bar → click <em>"Install TapalSetu"</em>.</div></div></div>
      <div class="callout"><span>${iconSvg('wifi-off', 18)}</span><div><strong>Offline Operation</strong><div class="text-secondary" style="margin-top:0.2rem;">Once installed, the app shell and all locally saved IndexedDB records remain available offline. Cloud edits are queued until connectivity returns.</div></div></div>
    </div>`,
    footer: `<button type="button" class="btn btn-primary" data-close-pwa>${escapeHtml(t('common.close'))}</button>`,
    onMount: (dialog, close) => dialog.querySelector('[data-close-pwa]').addEventListener('click', close)
  });
}
