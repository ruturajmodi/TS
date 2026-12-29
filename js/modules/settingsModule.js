/**
 * Phase 3 — Complete Settings Administration Module
 */
import { dbService, STORES } from '../services/db.js';
import { buildNumberString, getMaxExistingSequence, getNumberingConfig, saveNumberingConfig } from '../services/numberingService.js';
import { CUSTOM_FIELD_TYPES, getAllCustomFields, reorderCustomField, saveCustomField, toggleCustomFieldEnabled } from '../services/customFieldService.js';
import { ensureDemoSeeded } from '../services/seedService.js';
import { refreshNavCounts } from '../services/authService.js';
import { logActivity } from '../services/activityService.js';
import { state } from '../core/state.js';
import { ROLES } from '../core/config.js';
import { DICTIONARY, getLang, labelRole, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { hashPassword } from '../utils/crypto.js';
import { iconSvg } from '../components/icons.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { renderField, validateForm } from '../components/formFields.js';
import { showToast } from '../components/toast.js';
import { loadingStateHtml } from '../components/stateViews.js';
import { promptInstallOrShowGuide } from '../components/pwaManager.js';

const EDITABLE_LABEL_KEYS = [
  'nav.inward', 'nav.worksheets', 'nav.outward', 'nav.pending', 'nav.master', 'nav.files', 'nav.tasks',
  'inw.inwardNumber', 'inw.senderName', 'field.subject', 'field.category', 'field.priority', 'field.status',
  'field.fileNo', 'out.recipientName', 'out.dispatchMethod'
];

async function verifyOfficerPasswordModal(actionLabel) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => { if (settled) return; settled = true; resolve(val); };
    const session = state.get('session');
    openModal({
      title: `${t('set.authRequired')} — ${actionLabel}`, size: 'sm',
      body: `<p class="text-secondary" style="font-size:0.85rem; margin-bottom:0.85rem;">${escapeHtml(t('set.authPrompt'))}</p><form id="danger-auth-form" class="form-grid">${session?.mode === 'demo' ? renderField({ name: 'pwd', label: t('auth.password'), type: 'password', required: true, fullWidth: true }) : renderField({ name: 'confirmWord', label: 'Type DELETE to confirm', required: true, fullWidth: true, placeholder: 'DELETE' })}<div id="danger-auth-err" class="form-error form-field full"></div></form>`,
      footer: `<button type="button" class="btn btn-secondary" data-cancel-da>${escapeHtml(t('common.cancel'))}</button><button type="submit" form="danger-auth-form" class="btn btn-danger">${escapeHtml(t('common.confirm'))}</button>`,
      onClose: () => done(false),
      onMount: (dialog, close) => {
        dialog.querySelector('[data-cancel-da]').addEventListener('click', () => { close(); done(false); });
        dialog.querySelector('#danger-auth-form').addEventListener('submit', async (e) => {
          e.preventDefault(); const err = dialog.querySelector('#danger-auth-err'); err.textContent = '';
          if (session?.mode === 'demo') {
            const user = await dbService.get(STORES.USERS, session.user.id);
            const candidate = await hashPassword(e.target.pwd.value, user?.salt || 'demo');
            if (!user || candidate !== user.passwordHash) { err.textContent = t('auth.invalidCredentials'); return; }
          } else if (e.target.confirmWord.value.trim().toUpperCase() !== 'DELETE') { err.textContent = 'Please type DELETE exactly to proceed.'; return; }
          close(); done(true);
        });
      }
    });
  });
}

function openCustomFieldModal(existing = null, { onSaved } = {}) {
  const isEdit = Boolean(existing);
  const f = existing || { name: '', fieldType: 'text', options: [], appliesTo: 'both', defaultValue: '', placeholder: '', required: false, readOnly: false, searchable: true, filterable: false, showInView: true, showInEdit: true, showInRegister: false, showInReport: true, showInExport: true, enabled: true };
  const body = `
    <form id="custom-field-form" class="form-grid" novalidate>
      ${renderField({ name: 'name', label: t('set.cfName'), value: f.name, required: true })}
      ${renderField({ name: 'fieldType', label: t('set.cfType'), type: 'select', value: f.fieldType, options: CUSTOM_FIELD_TYPES })}
      ${renderField({ name: 'appliesTo', label: t('set.cfAppliesTo'), type: 'select', value: f.appliesTo, options: [{ value: 'both', label: 'Inward & Outward (Both)' }, { value: 'inward', label: 'Inward Only' }, { value: 'outward', label: 'Outward Only' }] })}
      ${renderField({ name: 'defaultValue', label: t('set.cfDefault'), value: f.defaultValue || '' })}
      ${renderField({ name: 'placeholder', label: t('set.cfPlaceholder'), value: f.placeholder || '' })}
      ${renderField({ name: 'options', label: t('set.cfOptions'), value: Array.isArray(f.options) ? f.options.join(', ') : '', placeholder: 'Option A, Option B, Option C', hint: 'Comma-separated (for Dropdown, Radio, Multi-select)' })}
      <div class="form-field full" style="display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:0.25rem; padding:0.7rem; border:1px solid var(--border-subtle); border-radius:var(--radius-md); background:var(--bg-subtle);">
        <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" name="required" ${f.required ? 'checked' : ''} /><span>Required</span></label>
        <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" name="readOnly" ${f.readOnly ? 'checked' : ''} /><span>Read-only</span></label>
        <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" name="searchable" ${f.searchable ? 'checked' : ''} /><span>Searchable</span></label>
        <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" name="filterable" ${f.filterable ? 'checked' : ''} /><span>Filterable</span></label>
        <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" name="showInView" ${f.showInView !== false ? 'checked' : ''} /><span>Show in View</span></label>
        <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" name="showInEdit" ${f.showInEdit !== false ? 'checked' : ''} /><span>Show in Edit</span></label>
        <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" name="showInRegister" ${f.showInRegister ? 'checked' : ''} /><span>Show in Register</span></label>
        <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" name="showInReport" ${f.showInReport !== false ? 'checked' : ''} /><span>Show in Report</span></label>
        <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" name="showInExport" ${f.showInExport !== false ? 'checked' : ''} /><span>Show in Export</span></label>
      </div>
      <div id="cf-err" class="form-error form-field full"></div>
    </form>
  `;
  openModal({
    title: isEdit ? 'Edit Custom Field' : 'Add Custom Field', size: 'lg', body,
    footer: `<button type="button" class="btn btn-secondary" data-close-cf>${escapeHtml(t('common.cancel'))}</button><button type="submit" form="custom-field-form" class="btn btn-primary">${escapeHtml(t('common.save'))}</button>`,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-cf]').addEventListener('click', close);
      dialog.querySelector('#custom-field-form').addEventListener('submit', async (e) => {
        e.preventDefault(); const check = validateForm(e.target, { name: { required: true } }); if (!check.valid) return;
        try { await saveCustomField(check.data, existing?.id || null); showToast(t('common.saved'), { type: 'success' }); close(); if (typeof onSaved === 'function') onSaved(); }
        catch (err) { dialog.querySelector('#cf-err').textContent = err.message; }
      });
    }
  });
}

export async function renderSettingsModule(container) {
  container.innerHTML = loadingStateHtml();
  let activeTab = 'general';

  async function loadAndRender() {
    const session = state.get('session');
    const isOfficer = session?.user?.role === ROLES.OFFICER;
    const office = state.get('officeSettings') || {};
    const dbInfo = dbService.getInfo();
    const tabs = [
      { id: 'general', label: t('set.tabGeneral'), icon: 'settings' },
      ...(isOfficer ? [{ id: 'numbering', label: t('set.tabNumbering'), icon: 'tag' }, { id: 'staff', label: t('set.tabStaff'), icon: 'users' }, { id: 'labels', label: t('set.tabLabels'), icon: 'languages' }, { id: 'custom', label: t('set.tabCustom'), icon: 'sliders' }] : []),
      { id: 'diagnostics', label: t('set.tabDiag'), icon: 'database' },
      ...(isOfficer ? [{ id: 'danger', label: t('set.tabDanger'), icon: 'alert-triangle' }] : [])
    ];
    if (!tabs.some((tb) => tb.id === activeTab)) activeTab = 'general';

    let contentHtml = '';
    if (activeTab === 'general') {
      contentHtml = `
        <div class="dashboard-grid">
          <section class="card">
            <div class="card-header"><h2 class="card-title">${escapeHtml(t('settings.officeSection'))}</h2></div>
            <div class="card-body">
              <form id="settings-general-form" class="form-grid" novalidate>
                ${renderField({ name: 'officeNameEn', label: t('settings.officeNameEn'), value: office.officeNameEn || '', required: true, fullWidth: true })}
                ${renderField({ name: 'officeNameGu', label: t('settings.officeNameGu'), value: office.officeNameGu || '', required: true, fullWidth: true })}
                ${renderField({ name: 'lang', label: t('settings.defaultLang'), type: 'select', value: getLang(), options: [{ value: 'en', label: 'English' }, { value: 'gu', label: 'ગુજરાતી (Gujarati)' }] })}
                ${renderField({ name: 'theme', label: t('settings.theme'), type: 'select', value: state.get('theme'), options: [{ value: 'light', label: t('header.themeLight') }, { value: 'dark', label: t('header.themeDark') }] })}
                ${renderField({ name: 'sessionTimeoutMinutes', label: t('settings.sessionTimeout'), type: 'number', value: office.sessionTimeoutMinutes || 120, min: 15, max: 720, required: true })}
                ${renderField({ name: 'officeId', label: 'Cloud Office ID (for Firestore)', value: office.officeId || '', placeholder: 'e.g. surat_collectorate_est' })}
                <div class="form-field full" style="display:flex; justify-content:flex-end;"><button type="submit" class="btn btn-primary">${escapeHtml(t('common.save'))}</button></div>
              </form>
            </div>
          </section>
          <div style="display:grid; gap:1rem; align-content:start;">
            <section class="card">
              <div class="card-header"><h2 class="card-title">${escapeHtml(t('set.appLockTitle'))}</h2></div>
              <div class="card-body">
                <p class="text-secondary" style="font-size:0.84rem; margin-bottom:0.85rem;">${escapeHtml(t('set.appLockDesc'))}</p>
                <form id="settings-lock-form" style="display:grid; gap:0.65rem;">
                  <label class="checkbox-row"><input type="checkbox" name="appLockEnabled" ${office.appLockEnabled ? 'checked' : ''} /><span>${escapeHtml(t('set.appLockEnable'))}</span></label>
                  <input type="password" inputmode="numeric" maxlength="8" name="newPin" class="input" placeholder="Enter 4–8 digit PIN (leave blank to keep current)" />
                  <div style="display:flex; gap:0.5rem;"><button type="submit" class="btn btn-primary btn-sm">${iconSvg('lock', 14)} ${escapeHtml(t('common.save'))}</button>${office.appLockEnabled ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-test-lock">${escapeHtml(t('lock.lockNow'))}</button>` : ''}</div>
                </form>
              </div>
            </section>
            <section class="card">
              <div class="card-header"><h2 class="card-title">${escapeHtml(t('pwa.installTitle'))}</h2></div>
              <div class="card-body"><p class="text-secondary" style="font-size:0.84rem; margin-bottom:0.75rem;">Install TapalSetu on Android or Desktop for instant launch and offline availability.</p><button type="button" class="btn btn-secondary btn-sm" id="btn-settings-pwa">${iconSvg('smartphone', 15)} ${escapeHtml(t('pwa.installBtn'))}</button></div>
            </section>
          </div>
        </div>
      `;
    } else if (activeTab === 'numbering') {
      const { config } = await getNumberingConfig();
      const [maxInw, maxWks, maxOut] = await Promise.all([getMaxExistingSequence('inward'), getMaxExistingSequence('worksheet'), getMaxExistingSequence('outward')]);
      const metaList = [{ key: 'inward', label: t('nav.inward'), max: maxInw }, { key: 'worksheet', label: t('nav.worksheets'), max: maxWks }, { key: 'outward', label: t('nav.outward'), max: maxOut }];
      contentHtml = `
        <form id="numbering-form" class="grid-3">
          ${metaList.map((m) => {
            const c = config[m.key];
            return `<section class="card"><div class="card-header"><h3 class="card-title">${escapeHtml(m.label)}</h3><span class="badge badge-brand mono">${escapeHtml(buildNumberString(c, c.nextSeq))}</span></div><div class="card-body" style="display:grid; gap:0.7rem;"><div class="form-field"><label class="form-label">Prefix</label><input class="input mono" name="${m.key}_prefix" value="${escapeHtml(c.prefix)}" required /></div><div class="form-field"><label class="form-label">Next Sequence (Max existing: ${m.max})</label><input class="input tabular" type="number" min="1" name="${m.key}_nextSeq" value="${c.nextSeq}" required /></div><label class="checkbox-row" style="min-height:26px;"><input type="checkbox" name="${m.key}_includeYear" ${c.includeYear ? 'checked' : ''} /><span>Include Year (YYYY)</span></label><label class="checkbox-row" style="min-height:26px;"><input type="checkbox" name="${m.key}_includeMonth" ${c.includeMonth ? 'checked' : ''} /><span>Include Month (MM)</span></label><button type="button" class="btn btn-secondary btn-sm" data-reset-seq="${m.key}" data-max-seq="${m.max}">Reset to 1 (Safeguarded)</button></div></section>`;
          }).join('')}
          <div style="grid-column:1 / -1; display:flex; justify-content:flex-end;"><button type="submit" class="btn btn-primary">${iconSvg('check', 16)} ${escapeHtml(t('common.save'))}</button></div>
        </form>
      `;
    } else if (activeTab === 'staff') {
      const users = await dbService.getAll(STORES.USERS);
      contentHtml = `<section class="card"><div class="card-header"><div><h2 class="card-title">${escapeHtml(t('set.tabStaff'))}</h2><p class="card-subtitle">Automatically synchronized with User Management.</p></div><span class="badge badge-neutral tabular">${users.length} staff</span></div><div class="table-wrap"><table class="data-table responsive-cards"><thead><tr><th>Name</th><th>Branch</th><th>Role</th><th>Status</th></tr></thead><tbody>${users.map((u) => `<tr><td data-label="Name"><strong>${escapeHtml(u.name)}</strong><div class="text-muted" style="font-size:0.75rem;">${escapeHtml(u.nameGu || '')} · <span class="mono">${escapeHtml(u.username)}</span></div></td><td data-label="Branch">${escapeHtml(u.branch || '—')}</td><td data-label="Role"><span class="badge badge-info">${escapeHtml(labelRole(u.role))}</span></td><td data-label="Status"><span class="badge ${u.status === 'disabled' ? 'badge-danger' : 'badge-success'}">${escapeHtml(labelStatus(u.status || 'active'))}</span></td></tr>`).join('')}</tbody></table></div></section>`;
    } else if (activeTab === 'labels') {
      const ov = state.get('labelOverrides') || { en: {}, gu: {} };
      contentHtml = `<section class="card"><div class="card-header"><div><h2 class="card-title">${escapeHtml(t('set.tabLabels'))}</h2><p class="card-subtitle">Customize standard English &amp; Gujarati labels across forms, registers, details, reports &amp; exports.</p></div><button type="button" class="btn btn-secondary btn-sm" id="btn-reset-labels">Reset Defaults</button></div><div class="card-body"><form id="labels-form" style="display:grid; gap:0.65rem;"><div class="table-wrap"><table class="data-table"><thead><tr><th>Key</th><th>English Label</th><th>ગુજરાતી લેબલ</th></tr></thead><tbody>${EDITABLE_LABEL_KEYS.map((k) => `<tr><td class="mono" style="font-size:0.76rem;">${escapeHtml(k)}</td><td><input class="input" style="min-height:34px;" name="en__${escapeHtml(k)}" value="${escapeHtml(ov.en?.[k] ?? DICTIONARY.en[k] ?? '')}" /></td><td><input class="input" style="min-height:34px;" name="gu__${escapeHtml(k)}" value="${escapeHtml(ov.gu?.[k] ?? DICTIONARY.gu[k] ?? '')}" /></td></tr>`).join('')}</tbody></table></div><div style="display:flex; justify-content:flex-end;"><button type="submit" class="btn btn-primary">${escapeHtml(t('common.save'))}</button></div></form></div></section>`;
    } else if (activeTab === 'custom') {
      const fields = await getAllCustomFields();
      contentHtml = `<section class="card"><div class="card-header"><div><h2 class="card-title">${escapeHtml(t('set.tabCustom'))}</h2><p class="card-subtitle">Create dynamic fields across Inward / Outward registers without code changes. Existing values are preserved even if renamed or disabled.</p></div><button type="button" class="btn btn-primary btn-sm" id="btn-add-cf">${iconSvg('plus', 14)} Add Custom Field</button></div><div class="table-wrap"><table class="data-table responsive-cards"><thead><tr><th>Order</th><th>Field Name</th><th>Type</th><th>Applies To</th><th>Visibility</th><th>Status</th><th>Actions</th></tr></thead><tbody>${fields.map((f, idx) => `<tr><td data-label="Order" class="tabular"><button type="button" class="btn btn-ghost btn-sm" data-cf-move="up" data-cf-id="${escapeHtml(f.id)}" ${idx === 0 ? 'disabled' : ''}>${iconSvg('arrow-up', 12)}</button><button type="button" class="btn btn-ghost btn-sm" data-cf-move="down" data-cf-id="${escapeHtml(f.id)}" ${idx === fields.length - 1 ? 'disabled' : ''}>${iconSvg('arrow-down', 12)}</button></td><td data-label="Name"><strong>${escapeHtml(f.name)}</strong>${f.required ? ' <span class="badge badge-danger">Req</span>' : ''}</td><td data-label="Type"><span class="badge badge-neutral mono">${escapeHtml(f.fieldType)}</span></td><td data-label="Applies">${escapeHtml(f.appliesTo)}</td><td data-label="Visibility" style="font-size:0.74rem;">${[f.showInView !== false ? 'View' : '', f.showInEdit !== false ? 'Edit' : '', f.showInRegister ? 'Reg' : '', f.showInReport !== false ? 'Rep' : '', f.showInExport !== false ? 'Exp' : ''].filter(Boolean).join(', ')}</td><td data-label="Status"><span class="badge ${f.enabled === false ? 'badge-danger' : 'badge-success'}">${f.enabled === false ? 'Disabled' : 'Active'}</span></td><td data-label="Actions" class="cell-actions"><button type="button" class="btn btn-ghost btn-sm" data-cf-edit="${escapeHtml(f.id)}">${iconSvg('edit', 14)}</button><button type="button" class="btn btn-secondary btn-sm" data-cf-toggle="${escapeHtml(f.id)}" data-cf-enabled="${f.enabled === false ? 'true' : 'false'}">${f.enabled === false ? 'Enable' : 'Disable'}</button></td></tr>`).join('') || '<tr><td colspan="7" class="text-muted" style="text-align:center; padding:1.5rem;">No custom fields defined yet.</td></tr>'}</tbody></table></div></section>`;
    } else if (activeTab === 'diagnostics') {
      const counts = {};
      for (const s of dbInfo.stores) counts[s] = await dbService.count(s);
      contentHtml = `<section class="card"><div class="card-header"><div><h2 class="card-title">${escapeHtml(t('settings.dbDiagTitle'))}</h2><p class="card-subtitle">${escapeHtml(t('settings.dbDiagSub'))}</p></div><button type="button" class="btn btn-secondary btn-sm" id="btn-run-selftest">${iconSvg('check-circle', 15)} ${escapeHtml(t('settings.runSelfTest'))}</button></div><div class="card-body"><div class="kv-grid" style="margin-bottom:1rem;"><div class="kv-item"><span class="kv-label">${escapeHtml(t('settings.activeNamespace'))}</span><span class="kv-value mono"><strong>${escapeHtml(dbInfo.dbName)}</strong></span></div><div class="kv-item"><span class="kv-label">${escapeHtml(t('settings.schemaVersion'))}</span><span class="kv-value tabular">v${dbInfo.version} (${dbInfo.stores.length} stores)</span></div></div><div id="selftest-output" style="margin-bottom:1rem;"></div><div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(160px, 1fr)); gap:0.5rem;">${dbInfo.stores.map((s) => `<div style="padding:0.55rem 0.7rem; border:1px solid var(--border-subtle); border-radius:var(--radius-sm); background:var(--bg-subtle); display:flex; justify-content:space-between; align-items:center;"><span class="mono" style="font-size:0.75rem;">${escapeHtml(s)}</span><span class="badge badge-brand tabular">${counts[s]}</span></div>`).join('')}</div></div></section>`;
    } else if (activeTab === 'danger') {
      contentHtml = `<section class="card" style="border-color:var(--danger-100);"><div class="card-header" style="background:var(--danger-50);"><div><h2 class="card-title text-danger">${escapeHtml(t('set.tabDanger'))}</h2><p class="card-subtitle">All destructive actions require Officer authentication and confirmation.</p></div></div><div class="card-body" style="display:grid; gap:0.75rem;"><div class="search-result-item"><div><strong>Delete All Worksheet Records</strong><div class="text-muted" style="font-size:0.8rem;">Clears only the Worksheet register store.</div></div><button type="button" class="btn btn-danger btn-sm" data-danger-action="worksheets">Delete Worksheets</button></div><div class="search-result-item"><div><strong>Delete All Outward Records</strong><div class="text-muted" style="font-size:0.8rem;">Clears only the Outward register store.</div></div><button type="button" class="btn btn-danger btn-sm" data-danger-action="outward">Delete Outward</button></div><div class="search-result-item"><div><strong>Delete Activity Logs</strong><div class="text-muted" style="font-size:0.8rem;">Clears the local audit trail history.</div></div><button type="button" class="btn btn-danger btn-sm" data-danger-action="logs">Delete Logs</button></div><div class="search-result-item"><div><strong>Factory Reset Database</strong><div class="text-muted" style="font-size:0.8rem;">Wipes all local stores. In Demo Mode, restores fresh sample records.</div></div><button type="button" class="btn btn-danger btn-sm" data-danger-action="factory">Factory Reset</button></div></div></section>`;
    }

    container.innerHTML = `<div class="page-header"><div><h1 class="page-title">${escapeHtml(t('settings.title'))}</h1><p class="page-subtitle">${escapeHtml(t('settings.subtitle'))}</p></div></div><div class="tabs-bar" style="margin-bottom:1.15rem;">${tabs.map((tb) => `<button type="button" class="tab-pill ${activeTab === tb.id ? 'active' : ''}" data-stab="${tb.id}">${iconSvg(tb.icon, 14)} ${escapeHtml(tb.label)}</button>`).join('')}</div>${contentHtml}`;

    container.querySelectorAll('[data-stab]').forEach((b) => b.addEventListener('click', () => { activeTab = b.dataset.stab; loadAndRender(); }));
    container.querySelector('#settings-general-form')?.addEventListener('submit', async (e) => {
      e.preventDefault(); const check = validateForm(e.target, { sessionTimeoutMinutes: { min: 15, max: 720 } }); if (!check.valid) return;
      const existing = await dbService.findOneByIndex(STORES.SETTINGS, 'key', 'officeProfile');
      const payload = { ...(existing?.value || {}), officeNameEn: check.data.officeNameEn, officeNameGu: check.data.officeNameGu, officeId: check.data.officeId, sessionTimeoutMinutes: Number(check.data.sessionTimeoutMinutes) || 120 };
      await dbService.put(STORES.SETTINGS, { id: existing?.id || 'set_office_profile', key: 'officeProfile', value: payload });
      state.setOfficeSettings(payload); state.set('lang', check.data.lang); state.set('theme', check.data.theme);
      await logActivity({ action: 'SETTINGS_UPDATED', entityType: 'settings', entityId: 'officeProfile', summary: `Updated general settings (${payload.officeNameEn})` });
      showToast(t('settings.saved'), { type: 'success' });
    });
    container.querySelector('#settings-lock-form')?.addEventListener('submit', async (e) => {
      e.preventDefault(); const enabled = e.target.appLockEnabled.checked, rawPin = e.target.newPin.value.trim();
      const existing = await dbService.findOneByIndex(STORES.SETTINGS, 'key', 'officeProfile');
      let pinHash = existing?.value?.appLockPinHash || '';
      if (rawPin) { if (!/^\d{4,8}$/.test(rawPin)) { showToast('PIN must be 4 to 8 digits.', { type: 'error' }); return; } pinHash = await hashPassword(rawPin, 'tapalsetu_applock'); }
      if (enabled && !pinHash) { showToast('Enter a 4–8 digit PIN to enable Application Lock.', { type: 'error' }); return; }
      const nextVal = { ...(existing?.value || state.get('officeSettings')), appLockEnabled: enabled, appLockPinHash: pinHash };
      await dbService.put(STORES.SETTINGS, { id: existing?.id || 'set_office_profile', key: 'officeProfile', value: nextVal });
      state.setOfficeSettings(nextVal); showToast(enabled ? 'Application Lock enabled.' : 'Application Lock disabled.', { type: 'success' }); loadAndRender();
    });
    container.querySelector('#btn-test-lock')?.addEventListener('click', () => state.set('appLocked', true));
    container.querySelector('#btn-settings-pwa')?.addEventListener('click', () => promptInstallOrShowGuide());
    container.querySelector('#numbering-form')?.addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target; const nextCfg = {};
      for (const tp of ['inward', 'worksheet', 'outward']) {
        nextCfg[tp] = { prefix: f[`${tp}_prefix`].value.trim().toUpperCase() || tp.slice(0, 3).toUpperCase(), nextSeq: Math.max(1, Number(f[`${tp}_nextSeq`].value) || 1), includeYear: Boolean(f[`${tp}_includeYear`].checked), includeMonth: Boolean(f[`${tp}_includeMonth`].checked) };
      }
      await saveNumberingConfig(nextCfg); await logActivity({ action: 'NUMBERING_UPDATED', entityType: 'settings', entityId: 'numbering', summary: 'Updated register numbering configuration.' });
      showToast('Numbering configuration saved.', { type: 'success' }); loadAndRender();
    });
    container.querySelectorAll('[data-reset-seq]').forEach((btn) => btn.addEventListener('click', async () => {
      const tp = btn.dataset.resetSeq, maxSeq = Number(btn.dataset.maxSeq) || 0;
      const ok = await confirmDialog({ title: `Reset ${tp} Sequence?`, message: `Existing records reach sequence #${maxSeq}. Auto-numbering still skips already-used numbers to prevent duplicates, or choose a fresh prefix/year. Reset next sequence to 1?`, confirmLabel: t('common.reset'), danger: true });
      if (!ok) return;
      await saveNumberingConfig({ [tp]: { nextSeq: 1 } }); showToast(`${tp} sequence reset to 1.`, { type: 'info' }); loadAndRender();
    }));
    container.querySelector('#labels-form')?.addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target, en = {}, gu = {};
      for (const k of EDITABLE_LABEL_KEYS) {
        const ev = f[`en__${k}`]?.value.trim(), gv = f[`gu__${k}`]?.value.trim();
        if (ev && ev !== DICTIONARY.en[k]) en[k] = ev;
        if (gv && gv !== DICTIONARY.gu[k]) gu[k] = gv;
      }
      const existing = await dbService.findOneByIndex(STORES.SETTINGS, 'key', 'labelOverrides');
      await dbService.put(STORES.SETTINGS, { id: existing?.id || 'set_label_overrides', key: 'labelOverrides', value: { en, gu } });
      state.setLabelOverrides({ en, gu }); showToast('Standard labels updated across app.', { type: 'success' });
    });
    container.querySelector('#btn-reset-labels')?.addEventListener('click', async () => {
      const existing = await dbService.findOneByIndex(STORES.SETTINGS, 'key', 'labelOverrides');
      if (existing) await dbService.remove(STORES.SETTINGS, existing.id);
      state.setLabelOverrides({ en: {}, gu: {} }); showToast('Labels restored to defaults.', { type: 'info' }); loadAndRender();
    });
    container.querySelector('#btn-add-cf')?.addEventListener('click', () => openCustomFieldModal(null, { onSaved: loadAndRender }));
    container.querySelectorAll('[data-cf-edit]').forEach((btn) => btn.addEventListener('click', async () => { const cf = await dbService.get(STORES.CUSTOM_FIELDS, btn.dataset.cfEdit); if (cf) openCustomFieldModal(cf, { onSaved: loadAndRender }); }));
    container.querySelectorAll('[data-cf-toggle]').forEach((btn) => btn.addEventListener('click', async () => { await toggleCustomFieldEnabled(btn.dataset.cfToggle, btn.dataset.cfEnabled === 'true'); showToast('Custom field status updated.', { type: 'info' }); loadAndRender(); }));
    container.querySelectorAll('[data-cf-move]').forEach((btn) => btn.addEventListener('click', async () => { await reorderCustomField(btn.dataset.cfId, btn.dataset.cfMove); loadAndRender(); }));
    container.querySelector('#btn-run-selftest')?.addEventListener('click', async () => {
      const res = await dbService.runSelfTest();
      container.querySelector('#selftest-output').innerHTML = `<div class="callout ${res.passed ? 'success' : 'warning'}"><span>${iconSvg(res.passed ? 'check-circle' : 'alert-triangle', 18)}</span><div><div style="font-weight:700;">${escapeHtml(res.passed ? t('settings.selfTestPass') : t('settings.selfTestFail'))}</div><div class="mono" style="font-size:0.76rem; margin-top:0.25rem;">${res.checks.map((c) => `${c.step}: ${c.ok ? 'PASS' : 'FAIL'}`).join(' · ')}</div></div></div>`;
    });
    container.querySelectorAll('[data-danger-action]').forEach((btn) => btn.addEventListener('click', async () => {
      const act = btn.dataset.dangerAction;
      if (!(await verifyOfficerPasswordModal(btn.textContent))) return;
      if (act === 'worksheets') { await dbService.clearStore(STORES.WORKSHEETS); showToast('All worksheet records deleted.', { type: 'success' }); }
      else if (act === 'outward') { await dbService.clearStore(STORES.OUTWARD); showToast('All outward records deleted.', { type: 'success' }); }
      else if (act === 'logs') { await dbService.clearStore(STORES.ACTIVITY_LOGS); showToast('Activity logs cleared.', { type: 'success' }); }
      else if (act === 'factory') { await dbService.clearAllStores(); if (state.get('session')?.mode === 'demo') await ensureDemoSeeded(true); showToast('Factory reset completed.', { type: 'success' }); }
      await refreshNavCounts(); loadAndRender();
    }));
  }
  await loadAndRender();
}
