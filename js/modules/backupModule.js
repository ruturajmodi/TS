/**
 * Phase 3 — Backup, Restore & Firebase Cloud Synchronization Module
 */
import { exportFullBackupJson, fetchCloudBackupList, restoreFullBackup, uploadFullCloudBackup, validateBackupObject } from '../services/backupService.js';
import { checkSyncReadiness, getConflicts, getPendingQueue, getSyncMeta, processSyncQueue, pullLatestFromCloud, resolveConflict } from '../services/syncService.js';
import { getLang, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDateTime } from '../utils/date.js';
import { iconSvg } from '../components/icons.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { loadingStateHtml } from '../components/stateViews.js';

function openRestorePreviewModal(parsedJson, { onRestored } = {}) {
  const check = validateBackupObject(parsedJson);
  if (!check.valid) { showToast(check.error, { type: 'error' }); return; }
  const storeListHtml = Object.entries(check.summary).map(([store, count]) => `<div style="display:flex; justify-content:space-between; padding:0.35rem 0.6rem; border:1px solid var(--border-subtle); border-radius:var(--radius-sm); background:var(--bg-subtle);"><span class="mono" style="font-size:0.78rem;">${escapeHtml(store)}</span><span class="badge badge-brand tabular">${count}</span></div>`).join('');
  const body = `
    <div class="callout info" style="margin-bottom:1rem;"><span>${iconSvg('database', 18)}</span><div><div><strong>Backup Date:</strong> ${escapeHtml(formatDateTime(check.exportedAt, getLang()))}</div><div><strong>Schema Version:</strong> v${check.schemaVersion} · <strong>Total Records:</strong> ${check.totalRecords}</div></div></div>
    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(160px, 1fr)); gap:0.4rem; margin-bottom:1rem;">${storeListHtml}</div>
    <div class="radio-card-group">
      <label class="radio-card active" data-rmode="merge"><input type="radio" name="restoreMode" value="merge" checked /><div><strong>Merge (Recommended)</strong><div class="text-muted" style="font-weight:400; font-size:0.78rem;">Adds new records and skips duplicates without wiping existing data.</div></div></label>
      <label class="radio-card" data-rmode="replace"><input type="radio" name="restoreMode" value="replace" /><div><strong>Full Restore</strong><div class="text-muted" style="font-weight:400; font-size:0.78rem;">Replaces all current local records with this backup snapshot.</div></div></label>
    </div>
  `;
  openModal({
    title: t('bkp.previewTitle'), size: 'lg', body,
    footer: `<button type="button" class="btn btn-secondary" data-cancel-rst>${escapeHtml(t('common.cancel'))}</button><button type="button" class="btn btn-primary" id="btn-confirm-restore">${iconSvg('upload', 15)} ${escapeHtml(t('bkp.applyRestore'))}</button>`,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-cancel-rst]').addEventListener('click', close);
      dialog.querySelectorAll('input[name="restoreMode"]').forEach((r) => r.addEventListener('change', () => dialog.querySelectorAll('.radio-card').forEach((c) => c.classList.toggle('active', c.dataset.rmode === r.value))));
      dialog.querySelector('#btn-confirm-restore').addEventListener('click', async () => {
        const mode = dialog.querySelector('input[name="restoreMode"]:checked')?.value || 'merge';
        if (mode === 'replace') {
          const ok = await confirmDialog({ title: 'Confirm Full Restore', message: 'Full Restore will overwrite all existing records in the current database. Continue?', confirmLabel: 'Overwrite & Restore', danger: true });
          if (!ok) return;
        }
        try {
          const res = await restoreFullBackup(parsedJson, { mode });
          showToast(`Restore complete: ${res.inserted} added, ${res.updated} updated, ${res.skippedDuplicates} duplicates skipped.`, { type: 'success' });
          close(); if (typeof onRestored === 'function') onRestored();
        } catch (err) { showToast(err.message, { type: 'error' }); }
      });
    }
  });
}

export async function renderBackupModule(container) {
  container.innerHTML = loadingStateHtml();
  async function loadAndRender() {
    const lang = getLang();
    const [readiness, syncMeta, queue, conflicts] = await Promise.all([checkSyncReadiness(), getSyncMeta(), getPendingQueue(), getConflicts()]);
    const reasonText = readiness.reason === 'FIREBASE_NOT_CONFIGURED' ? t('auth.cloudUnconfiguredDesc')
      : readiness.reason === 'DEMO_MODE_ISOLATED' ? 'You are in Demo Mode. Cloud sync & cloud backups are disabled in Demo Mode so sample data never mixes with real Firebase data.'
      : readiness.reason === 'OFFLINE' ? 'Device is currently offline. Local backups work offline, and cloud changes are queued until connectivity returns.'
      : 'Firebase Cloud Synchronization is configured and ready.';
    container.innerHTML = `
      <div class="page-header"><div><h1 class="page-title">${escapeHtml(t('bkp.title'))}</h1><p class="page-subtitle">${escapeHtml(t('bkp.subtitle'))}</p></div></div>
      <div class="dashboard-grid" style="margin-bottom:1.15rem;">
        <section class="card"><div class="card-header"><h2 class="card-title">${escapeHtml(t('bkp.localTitle'))}</h2></div><div class="card-body" style="display:grid; gap:0.85rem;"><p class="text-secondary" style="font-size:0.86rem;">${escapeHtml(t('bkp.localDesc'))}</p><div style="display:flex; flex-wrap:wrap; gap:0.6rem;"><button type="button" class="btn btn-primary" id="btn-export-full">${iconSvg('download', 16)} ${escapeHtml(t('bkp.exportJson'))}</button><label class="btn btn-secondary" style="cursor:pointer;">${iconSvg('upload', 16)} ${escapeHtml(t('bkp.importJson'))}<input type="file" id="inp-import-full" accept=".json,application/json" style="display:none;" /></label></div></div></section>
        <section class="card">
          <div class="card-header"><h2 class="card-title">${escapeHtml(t('bkp.cloudTitle'))}</h2><span class="badge ${readiness.ready ? 'badge-success' : 'badge-warning'}">${readiness.ready ? 'Cloud Ready' : escapeHtml(readiness.reason)}</span></div>
          <div class="card-body" style="display:grid; gap:0.75rem;">
            <div class="callout ${readiness.ready ? 'success' : 'warning'}"><span>${iconSvg(readiness.ready ? 'cloud' : 'alert-triangle', 18)}</span><span style="font-size:0.83rem;">${escapeHtml(reasonText)}</span></div>
            <div class="kv-grid"><div class="kv-item"><span class="kv-label">${escapeHtml(t('bkp.lastSync'))}</span><span class="kv-value tabular">${syncMeta.lastSyncAt ? escapeHtml(formatDateTime(syncMeta.lastSyncAt, lang)) : 'Never synced'}</span></div><div class="kv-item"><span class="kv-label">${escapeHtml(t('bkp.queuedChanges'))}</span><span class="kv-value tabular"><strong>${queue.length}</strong> pending</span></div></div>
            ${syncMeta.lastError ? `<div class="form-error">${escapeHtml(syncMeta.lastError)}</div>` : ''}
            <div style="display:flex; flex-wrap:wrap; gap:0.5rem;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-sync-now" ${!readiness.ready ? 'disabled' : ''}>${iconSvg('refresh', 14)} ${escapeHtml(t('bkp.syncNow'))}</button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-pull-cloud" ${!readiness.ready ? 'disabled' : ''}>${iconSvg('download', 14)} Pull Latest</button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-cloud-backup-up" ${!readiness.ready ? 'disabled' : ''}>${iconSvg('upload', 14)} ${escapeHtml(t('bkp.uploadCloud'))}</button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-cloud-backup-list" ${!readiness.ready ? 'disabled' : ''}>${iconSvg('cloud', 14)} ${escapeHtml(t('bkp.restoreCloud'))}</button>
            </div>
            <div id="cloud-snaps-host"></div>
          </div>
        </section>
      </div>
      ${conflicts.length ? `<section class="card" style="margin-bottom:1.15rem; border-color:var(--warning-100);"><div class="card-header" style="background:var(--warning-50);"><h3 class="card-title">Sync Conflicts Detected (${conflicts.length})</h3></div><div class="card-body" style="display:grid; gap:0.5rem;">${conflicts.map((c) => `<div class="search-result-item"><div><strong class="mono">${escapeHtml(c.storeName)} / ${escapeHtml(c.recordId)}</strong><div class="text-muted" style="font-size:0.77rem;">Detected: ${escapeHtml(formatDateTime(c.detectedAt, lang))}</div></div><div class="action-cluster"><button type="button" class="btn btn-secondary btn-sm" data-cnf-res="use_cloud" data-cnf-id="${escapeHtml(c.id)}">Use Cloud Version</button><button type="button" class="btn btn-primary btn-sm" data-cnf-res="keep_local" data-cnf-id="${escapeHtml(c.id)}">Keep Local</button></div></div>`).join('')}</div></section>` : ''}
      <section class="card"><div class="card-header"><h3 class="card-title">${escapeHtml(t('bkp.queueTitle'))} (${queue.length})</h3></div><div class="card-body">${queue.length ? queue.map((q) => `<div class="search-result-item" style="margin-bottom:0.4rem;"><div><span class="badge badge-brand mono">${escapeHtml(q.operation)}</span> <strong class="mono">${escapeHtml(q.storeName)} / ${escapeHtml(q.recordId)}</strong>${q.lastError ? `<div class="form-error">${escapeHtml(q.lastError)}</div>` : ''}</div><span class="badge ${q.status === 'failed' ? 'badge-danger' : (q.status === 'conflict' ? 'badge-warning' : 'badge-info')}">${escapeHtml(q.status)}</span></div>`).join('') : '<p class="text-muted" style="font-size:0.85rem;">Offline sync queue is empty.</p>'}</div></section>
    `;
    container.querySelector('#btn-export-full')?.addEventListener('click', async () => { await exportFullBackupJson(); showToast(t('bkp.exportedSuccess'), { type: 'success' }); });
    container.querySelector('#inp-import-full')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try { openRestorePreviewModal(JSON.parse(await file.text()), { onRestored: loadAndRender }); }
      catch (err) { showToast(`Invalid JSON file: ${err.message}`, { type: 'error' }); } finally { e.target.value = ''; }
    });
    container.querySelector('#btn-sync-now')?.addEventListener('click', async () => { const res = await processSyncQueue(); showToast(`Sync finished: ${res.synced} synced, ${res.conflicts} conflicts, ${res.failed} failed.`, { type: res.failed ? 'warning' : 'success' }); loadAndRender(); });
    container.querySelector('#btn-pull-cloud')?.addEventListener('click', async () => { try { const res = await pullLatestFromCloud(); showToast(`Pulled ${res.pulled} record(s), ${res.conflicts} conflict(s) flagged.`, { type: 'success' }); loadAndRender(); } catch (err) { showToast(err.message, { type: 'error' }); } });
    container.querySelector('#btn-cloud-backup-up')?.addEventListener('click', async () => { try { const res = await uploadFullCloudBackup(); showToast(`Cloud backup uploaded: ${res.id}`, { type: 'success' }); loadAndRender(); } catch (err) { showToast(err.message, { type: 'error' }); } });
    container.querySelector('#btn-cloud-backup-list')?.addEventListener('click', async () => {
      const host = container.querySelector('#cloud-snaps-host');
      try {
        const snaps = await fetchCloudBackupList('full');
        if (!snaps.length) { host.innerHTML = '<p class="form-hint">No cloud backups stored yet.</p>'; return; }
        host.innerHTML = snaps.map((s) => `<div class="search-result-item" style="margin-top:0.4rem;"><div><strong class="mono">${escapeHtml(s.id)}</strong><div class="text-muted" style="font-size:0.75rem;">${escapeHtml(formatDateTime(s.createdAt, lang))} · ${escapeHtml(s.createdBy || '')}</div></div><button type="button" class="btn btn-primary btn-sm" data-open-csnap="${escapeHtml(s.id)}">Preview &amp; Restore</button></div>`).join('');
        host.querySelectorAll('[data-open-csnap]').forEach((b) => b.addEventListener('click', () => {
          const snap = snaps.find((x) => x.id === b.dataset.openCsnap); if (!snap) return;
          try { openRestorePreviewModal(JSON.parse(snap.payloadJson), { onRestored: loadAndRender }); } catch (err) { showToast(`Corrupted cloud backup: ${err.message}`, { type: 'error' }); }
        }));
      } catch (err) { showToast(err.message, { type: 'error' }); }
    });
    container.querySelectorAll('[data-cnf-res]').forEach((btn) => btn.addEventListener('click', async () => {
      try { await resolveConflict(btn.dataset.cnfId, btn.dataset.cnfRes); showToast('Conflict resolved.', { type: 'success' }); loadAndRender(); }
      catch (err) { showToast(err.message, { type: 'error' }); }
    }));
  }
  await loadAndRender();
}
