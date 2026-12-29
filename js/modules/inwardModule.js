/**
 * Phase 4 — Upgraded 5-Tab Role-Based Inward Register & Clerk -> Officer -> Branch Flow
 * Tabs:
 * 1. New Entry (Clerk / Officer) — inline quick registration + instant QR receipt
 * 2. With Officer (count badge) — Officer queue for forwarding to branches
 * 3. At Branch (count badge) — Branch inbox with 1-click Receive -> Worksheet flow
 * 4. Track — 4-stage visual stepper timeline with File No privacy & Copy Link
 * 5. All Entries — Full searchable/filterable historical inward DataTable
 */
import { dbService, STORES } from '../services/db.js';
import {
  CATEGORIES,
  PRIORITIES,
  RECEIVING_METHODS,
  canViewFileNumber,
  createInwardRecord,
  deleteInwardRecord,
  forwardInwardToBranch,
  getActiveStaffList,
  receiveAssignedInward,
  updateInwardProcessing,
  updateInwardRecord
} from '../services/correspondenceService.js';
import { previewNextNumber } from '../services/numberingService.js';
import { buildTrackingUrl } from '../services/qrService.js';
import {
  extractAndValidateCustomFields,
  formatCustomFieldValue,
  getCustomFieldsFor,
  renderDynamicCustomFieldsHtml
} from '../services/customFieldService.js';
import { state } from '../core/state.js';
import { ROLES } from '../core/config.js';
import { getLang, labelCategory, labelPriority, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, formatDateTime, toISODate } from '../utils/date.js';
import { iconSvg } from '../components/icons.js';
import { mountDataTable } from '../components/dataTable.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { renderField, validateForm } from '../components/formFields.js';
import { showToast } from '../components/toast.js';
import { emptyStateHtml, loadingStateHtml } from '../components/stateViews.js';
import { openCorrespondenceDetailModal } from './dashboard.js';
import { openReceiptModal } from './receiptModal.js';
import { openDisposalModal } from './disposalModal.js';
import { openWorksheetFormModal } from './worksheetModule.js';

function statusBadge(status) {
  if (status === 'disposed') return 'badge-success';
  if (status === 'registered') return 'badge-info';
  return 'badge-warning';
}

function priorityBadge(p) {
  if (p === 'urgent') return 'badge-danger';
  if (p === 'important') return 'badge-warning';
  return 'badge-neutral';
}

export async function openInwardFormModal(existing = null, { onSaved } = {}) {
  const isEdit = Boolean(existing);
  const [files, nextNo, customFields] = await Promise.all([
    dbService.getAll(STORES.FILES),
    isEdit ? Promise.resolve(existing.inwardNumber) : previewNextNumber('inward'),
    getCustomFieldsFor('inward')
  ]);

  const fileOptions = [
    { value: '', label: `— ${t('common.optional')} —` },
    ...files.map((f) => ({ value: f.id, label: `${f.fileNumber} — ${f.subject}` }))
  ];
  const today = toISODate(new Date());

  const body = `
    <form id="inward-form" class="form-grid" novalidate>
      ${renderField({ name: 'inwardNumber', label: t('inw.inwardNumber'), value: isEdit ? existing.inwardNumber : '', placeholder: nextNo, hint: isEdit ? '' : `${t('inw.autoNumberHint')} (${nextNo})` })}
      ${renderField({ name: 'inwardDate', label: t('inw.inwardDate'), type: 'date', value: isEdit ? existing.inwardDate : today, required: true })}
      ${renderField({ name: 'senderOutwardNumber', label: t('inw.senderOutwardNo'), value: isEdit ? (existing.senderOutwardNumber || '') : '', placeholder: 'e.g. GAD/2026/1042' })}
      ${renderField({ name: 'senderOutwardDate', label: t('inw.senderOutwardDate'), type: 'date', value: isEdit ? (existing.senderOutwardDate || '') : '' })}
      ${renderField({ name: 'senderName', label: t('inw.senderName'), value: isEdit ? existing.senderName : '', required: true, fullWidth: true })}
      ${renderField({ name: 'subject', label: t('field.subject'), value: isEdit ? existing.subject : '', required: true, fullWidth: true })}
      ${renderField({ name: 'receivingMethod', label: t('inw.receivingMethod'), type: 'select', value: isEdit ? existing.receivingMethod : 'Post', options: RECEIVING_METHODS, required: true })}
      ${renderField({ name: 'attachmentCount', label: t('inw.attachmentCount'), type: 'number', value: isEdit ? (existing.attachmentCount ?? 0) : 0, min: 0 })}
      ${renderField({ name: 'category', label: t('field.category'), type: 'select', value: isEdit ? existing.category : 'general', options: CATEGORIES.map((c) => ({ value: c, label: labelCategory(c) })), required: true })}
      ${renderField({ name: 'priority', label: t('field.priority'), type: 'select', value: isEdit ? existing.priority : 'normal', options: PRIORITIES.map((p) => ({ value: p, label: labelPriority(p) })), required: true })}
      ${renderField({ name: 'fileId', label: t('inw.linkedFile'), type: 'select', value: isEdit ? (existing.fileId || '') : '', options: fileOptions })}
      ${renderField({ name: 'fileNumber', label: t('field.fileNo'), value: isEdit ? (existing.fileNumber || '') : '', placeholder: 'e.g. EST/2026/014' })}
      ${renderField({ name: 'remarks', label: t('field.remarks'), type: 'textarea', value: isEdit ? (existing.remarks || '') : '', fullWidth: true })}
      ${renderDynamicCustomFieldsHtml(customFields, isEdit ? (existing.customFields || {}) : {}, { isEdit })}
      <div id="inward-form-error" class="form-error form-field full"></div>
    </form>
  `;

  const footer = `
    <button type="button" class="btn btn-secondary" data-close-inw>${escapeHtml(t('common.cancel'))}</button>
    <button type="submit" form="inward-form" class="btn btn-primary">${iconSvg('check', 16)} ${escapeHtml(t('common.save'))}</button>
  `;

  openModal({
    title: isEdit ? t('inw.editTitle') : t('inw.createTitle'),
    size: 'lg',
    body,
    footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-inw]').addEventListener('click', close);
      const form = dialog.querySelector('#inward-form');
      const errBox = dialog.querySelector('#inward-form-error');
      const fileSel = form.querySelector('[name="fileId"]');
      const fileNoInput = form.querySelector('[name="fileNumber"]');
      if (isEdit) form.querySelector('[name="inwardNumber"]').readOnly = true;

      fileSel.addEventListener('change', () => {
        const f = files.find((item) => item.id === fileSel.value);
        if (f) fileNoInput.value = f.fileNumber;
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.textContent = '';
        const check = validateForm(form, { inwardDate: { required: true }, senderName: { required: true }, subject: { required: true } });
        const cfCheck = extractAndValidateCustomFields(form, customFields, isEdit ? (existing.customFields || {}) : {});
        if (!check.valid || !cfCheck.valid) return;
        const submitPayload = { ...check.data, customFields: cfCheck.values };

        try {
          if (isEdit) {
            const updated = await updateInwardRecord(existing.id, submitPayload);
            showToast(t('common.updated'), { type: 'success' });
            close();
            if (typeof onSaved === 'function') onSaved(updated);
          } else {
            const created = await createInwardRecord(submitPayload);
            showToast(`${t('common.saved')} (${created.inwardNumber})`, { type: 'success' });
            close();
            if (typeof onSaved === 'function') onSaved(created);
            await openReceiptModal(created);
          }
        } catch (err) {
          errBox.textContent = err.message;
          showToast(err.message, { type: 'error' });
        }
      });
    }
  });
}

export async function openForwardModal(record, { onDone } = {}) {
  const staff = await getActiveStaffList();
  const branches = [...new Set(staff.map((s) => s.branch).filter(Boolean))];
  const lang = getLang();

  const body = `
    <div class="callout info" style="margin-bottom:1rem;">
      <span>${iconSvg('forward', 17)}</span>
      <div><strong class="mono">${escapeHtml(record.inwardNumber)}</strong> — ${escapeHtml(record.subject)}</div>
    </div>
    <form id="forward-form" class="form-grid" novalidate>
      ${renderField({
        name: 'assignedTo',
        label: t('inw.selectEmployee'),
        type: 'select',
        value: record.assignedTo || '',
        required: true,
        fullWidth: true,
        options: [
          { value: '', label: '— Select Employee —' },
          ...staff.map((u) => ({ value: u.id, label: `${lang === 'gu' ? (u.nameGu || u.name) : u.name} (${u.branch || u.role})` }))
        ]
      })}
      ${renderField({ name: 'branch', label: t('inw.selectBranch'), value: record.branch || branches[0] || '', required: true, fullWidth: true })}
      ${renderField({ name: 'instructions', label: t('inw.instructions'), type: 'textarea', value: record.forwardingInstructions || '', fullWidth: true })}
      <div id="forward-error" class="form-error form-field full"></div>
    </form>
  `;

  const footer = `
    <button type="button" class="btn btn-secondary" data-close-fwd>${escapeHtml(t('common.cancel'))}</button>
    <button type="submit" form="forward-form" class="btn btn-primary">${iconSvg('forward', 15)} ${escapeHtml(t('inw.forwardBtn'))}</button>
  `;

  openModal({
    title: t('inw.forwardTitle'),
    size: 'md',
    body,
    footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-fwd]').addEventListener('click', close);
      const form = dialog.querySelector('#forward-form');
      const empSel = form.querySelector('[name="assignedTo"]');
      const branchInput = form.querySelector('[name="branch"]');
      const errBox = dialog.querySelector('#forward-error');

      empSel.addEventListener('change', () => {
        const u = staff.find((s) => s.id === empSel.value);
        if (u?.branch) branchInput.value = u.branch;
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.textContent = '';
        const check = validateForm(form, { assignedTo: { required: true }, branch: { required: true } });
        if (!check.valid) return;
        try {
          await forwardInwardToBranch(record.id, check.data);
          showToast(t('inw.forwardedSuccess'), { type: 'success' });
          close();
          if (typeof onDone === 'function') onDone();
        } catch (err) {
          errBox.textContent = err.message;
          showToast(err.message, { type: 'error' });
        }
      });
    }
  });
}

export async function openReceiveOrStatusModal(record, { onDone } = {}) {
  const isForwarded = record.status === 'forwarded';
  const body = `
    <div class="callout info" style="margin-bottom:1rem;">
      <span>${iconSvg('inbox', 17)}</span>
      <div><strong class="mono">${escapeHtml(record.inwardNumber)}</strong> — ${escapeHtml(record.subject)}</div>
    </div>
    <form id="receive-form" class="form-grid" novalidate>
      ${!isForwarded ? renderField({
        name: 'status',
        label: t('field.status'),
        type: 'select',
        value: record.status === 'received' ? 'in_process' : record.status,
        options: [{ value: 'received', label: labelStatus('received') }, { value: 'in_process', label: labelStatus('in_process') }],
        fullWidth: true
      }) : ''}
      ${renderField({ name: 'remarks', label: t('field.remarks'), type: 'textarea', value: '', fullWidth: true })}
      <div id="receive-error" class="form-error form-field full"></div>
    </form>
  `;

  const footer = `
    <button type="button" class="btn btn-secondary" data-close-rcv>${escapeHtml(t('common.cancel'))}</button>
    <button type="submit" form="receive-form" class="btn btn-primary">${iconSvg('check', 15)} ${escapeHtml(isForwarded ? t('inw.receiveBtn') : t('common.save'))}</button>
  `;

  openModal({
    title: isForwarded ? t('inw.receiveTitle') : t('inw.workflowStage'),
    size: 'sm',
    body,
    footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-rcv]').addEventListener('click', close);
      const form = dialog.querySelector('#receive-form');
      const errBox = dialog.querySelector('#receive-error');

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.textContent = '';
        const check = validateForm(form);
        try {
          if (isForwarded) {
            await receiveAssignedInward(record.id, { remarks: check.data.remarks });
            showToast(t('inw.receivedSuccess'), { type: 'success' });
          } else {
            await updateInwardProcessing(record.id, { status: check.data.status, remarks: check.data.remarks });
            showToast(t('common.updated'), { type: 'success' });
          }
          close();
          if (typeof onDone === 'function') onDone();
        } catch (err) {
          errBox.textContent = err.message;
          showToast(err.message, { type: 'error' });
        }
      });
    }
  });
}

function buildTrackStepperHtml(record, history, lang) {
  const stepOrder = ['registered', 'forwarded', 'received', 'disposed'];
  const effectiveIdx = record.status === 'disposed' ? 3
    : (record.status === 'received' || record.status === 'in_process' ? 2
      : (record.status === 'forwarded' ? 1 : 0));

  const stageMeta = [
    { key: 'registered', title: t('inw.stageRegistered'), desc: `${record.registeredByName || 'Registry Clerk'} · ${formatDate(record.inwardDate, lang)}` },
    { key: 'forwarded', title: t('inw.stageForwarded'), desc: record.assignedName ? `${record.branch || ''} → ${record.assignedName}` : 'Pending Officer Marking' },
    { key: 'received', title: t('inw.stageBranch'), desc: record.worksheetNumber ? `Worksheet ${record.worksheetNumber}` : (record.receivedByName ? `Received by ${record.receivedByName}` : 'Awaiting Branch Receipt') },
    { key: 'disposed', title: t('inw.stageDisposed'), desc: record.status === 'disposed' ? (canViewFileNumber(record) && record.fileNumber ? `File ${record.fileNumber}` : 'Disposed / Filed') : 'Pending Disposal' }
  ];

  const showFileNo = canViewFileNumber(record) && record.fileNumber;
  const trackUrl = record.trackingCode ? buildTrackingUrl(record.trackingCode) : '';

  return `
    <div class="card" style="margin-top:1rem;">
      <div class="card-header">
        <div>
          <span class="mono" style="font-weight:800; font-size:1rem;">${escapeHtml(record.inwardNumber)}</span>
          ${record.trackingCode ? `<span class="badge badge-neutral mono" style="margin-left:0.4rem;">${escapeHtml(record.trackingCode)}</span>` : ''}
          <div style="font-size:0.86rem; font-weight:600; margin-top:0.2rem;">${escapeHtml(record.subject)}</div>
        </div>
        <div class="action-cluster">
          <span class="badge ${statusBadge(record.status)}">${escapeHtml(labelStatus(record.status))}</span>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-tr-receipt">${iconSvg('qr-code', 14)} ${escapeHtml(t('track.reprintReceipt'))}</button>
          ${trackUrl ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-tr-copy" data-url="${escapeHtml(trackUrl)}">${iconSvg('copy', 14)} ${escapeHtml(t('track.copyLink'))}</button>` : ''}
        </div>
      </div>
      <div class="card-body">
        <div class="stepper-grid" style="margin-bottom:1.15rem;">
          ${stageMeta.map((st, idx) => {
            const cls = idx < effectiveIdx ? 'done' : (idx === effectiveIdx ? 'current' : 'pending');
            return `
              <div class="stepper-card ${cls}">
                <div class="stepper-dot">${idx <= effectiveIdx ? '✓' : (idx + 1)}</div>
                <div>
                  <div style="font-weight:700; font-size:0.84rem;">${escapeHtml(st.title)}</div>
                  <div class="text-muted" style="font-size:0.75rem;">${escapeHtml(st.desc)}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="kv-grid" style="margin-bottom:1rem;">
          <div class="kv-item"><span class="kv-label">${escapeHtml(t('inw.senderName'))}</span><span class="kv-value">${escapeHtml(record.senderName)}</span></div>
          <div class="kv-item"><span class="kv-label">${escapeHtml(t('field.branch'))}</span><span class="kv-value">${escapeHtml(record.branch || '—')} (${escapeHtml(record.assignedName || 'Unassigned')})</span></div>
          ${showFileNo ? `<div class="kv-item"><span class="kv-label">${escapeHtml(t('field.fileNo'))}</span><span class="kv-value mono"><strong>${escapeHtml(record.fileNumber)}</strong></span></div>` : ''}
          ${record.worksheetNumber ? `<div class="kv-item"><span class="kv-label">${escapeHtml(t('wks.worksheetNumber'))}</span><span class="kv-value mono">${escapeHtml(record.worksheetNumber)}</span></div>` : ''}
        </div>

        ${history.length ? `
          <h4 style="font-size:0.86rem; margin-bottom:0.65rem;">${escapeHtml(t('field.forwardingHistory'))}</h4>
          <div class="timeline">
            ${history.map((h) => `
              <div class="timeline-item">
                <div style="display:flex; justify-content:space-between; gap:0.5rem; flex-wrap:wrap;">
                  <strong style="font-size:0.84rem;">${escapeHtml(h.action)} → ${escapeHtml(h.toStage)}</strong>
                  <span class="text-muted tabular" style="font-size:0.74rem;">${escapeHtml(formatDateTime(h.createdAt, lang))}</span>
                </div>
                <div class="text-secondary" style="font-size:0.79rem;">${escapeHtml(h.fromUser)} · ${escapeHtml(h.branch || '')}</div>
                ${h.remarks ? `<div class="text-muted" style="font-size:0.78rem; margin-top:0.15rem;">${escapeHtml(h.remarks)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

export async function renderInwardModule(container) {
  container.innerHTML = loadingStateHtml();
  const initRole = state.get('session')?.user?.role;
  let activeTab = initRole === ROLES.REGISTRY_CLERK ? 'register'
    : (initRole === ROLES.BRANCH_EMPLOYEE ? 'branch' : 'all');
  let trackQuery = '';

  async function loadAndRender() {
    const lang = getLang();
    const session = state.get('session');
    const role = session?.user?.role;
    const userId = session?.user?.id;
    const isOfficer = role === ROLES.OFFICER;
    const canRegister = isOfficer || role === ROLES.REGISTRY_CLERK;

    const [rawRecords, regCustomFields, searchableCustomFields, formCustomFields, files, nextNo] = await Promise.all([
      dbService.getAll(STORES.INWARD),
      getCustomFieldsFor('inward', { flag: 'showInRegister' }),
      getCustomFieldsFor('inward', { flag: 'searchable' }),
      getCustomFieldsFor('inward'),
      dbService.getAll(STORES.FILES),
      previewNextNumber('inward')
    ]);

    const allRecords = rawRecords.map((r) => ({
      ...r,
      _cfSearch: searchableCustomFields.map((f) => formatCustomFieldValue(f, r.customFields?.[f.id])).join(' ')
    }));

    const officerQueue = allRecords.filter((r) => r.status === 'registered');
    const branchInbox = allRecords.filter((r) => {
      if (r.status === 'disposed' || r.status === 'registered') return false;
      return isOfficer ? true : r.assignedTo === userId;
    });

    // Role-aware tab set
    const tabs = [];
    if (canRegister) tabs.push({ id: 'register', label: t('inw.tabRegister'), icon: 'plus', count: null });
    if (isOfficer) tabs.push({ id: 'officer', label: t('inw.tabOfficer'), icon: 'forward', count: officerQueue.length });
    if (isOfficer || role === ROLES.BRANCH_EMPLOYEE) tabs.push({ id: 'branch', label: t('inw.tabBranch'), icon: 'inbox', count: branchInbox.length });
    tabs.push({ id: 'track', label: t('inw.tabTrack'), icon: 'search', count: null });
    tabs.push({ id: 'all', label: t('inw.tabAll'), icon: 'book-open', count: allRecords.length });

    if (!tabs.some((tb) => tb.id === activeTab)) activeTab = tabs[0].id;

    const totalCount = allRecords.length;
    const disposedCount = allRecords.filter((r) => r.status === 'disposed').length;
    const inFlowCount = allRecords.filter((r) => ['forwarded', 'received', 'in_process'].includes(r.status)).length;
    const today = toISODate(new Date());

    let tabBody = '';

    if (activeTab === 'register') {
      const fileOptions = [
        { value: '', label: `— ${t('common.optional')} —` },
        ...files.map((f) => ({ value: f.id, label: `${f.fileNumber} — ${f.subject}` }))
      ];
      tabBody = `
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">${escapeHtml(t('inw.createTitle'))}</h2>
              <p class="card-subtitle">${escapeHtml(t('inw.autoNumberHint'))} <span class="mono"><strong>${escapeHtml(nextNo)}</strong></span></p>
            </div>
          </div>
          <div class="card-body">
            <form id="inline-inward-form" class="form-grid" novalidate>
              ${renderField({ name: 'inwardNumber', label: t('inw.inwardNumber'), value: '', placeholder: nextNo })}
              ${renderField({ name: 'inwardDate', label: t('inw.inwardDate'), type: 'date', value: today, required: true })}
              ${renderField({ name: 'senderOutwardNumber', label: t('inw.senderOutwardNo'), placeholder: 'e.g. GAD/2026/1042' })}
              ${renderField({ name: 'senderOutwardDate', label: t('inw.senderOutwardDate'), type: 'date' })}
              ${renderField({ name: 'senderName', label: t('inw.senderName'), required: true, fullWidth: true })}
              ${renderField({ name: 'subject', label: t('field.subject'), required: true, fullWidth: true })}
              ${renderField({ name: 'receivingMethod', label: t('inw.receivingMethod'), type: 'select', value: 'Post', options: RECEIVING_METHODS, required: true })}
              ${renderField({ name: 'attachmentCount', label: t('inw.attachmentCount'), type: 'number', value: 0, min: 0 })}
              ${renderField({ name: 'category', label: t('field.category'), type: 'select', value: 'general', options: CATEGORIES.map((c) => ({ value: c, label: labelCategory(c) })), required: true })}
              ${renderField({ name: 'priority', label: t('field.priority'), type: 'select', value: 'normal', options: PRIORITIES.map((p) => ({ value: p, label: labelPriority(p) })), required: true })}
              ${renderField({ name: 'fileId', label: t('inw.linkedFile'), type: 'select', value: '', options: fileOptions })}
              ${renderField({ name: 'fileNumber', label: t('field.fileNo'), placeholder: 'e.g. EST/2026/014' })}
              ${renderField({ name: 'remarks', label: t('field.remarks'), type: 'textarea', fullWidth: true })}
              ${renderDynamicCustomFieldsHtml(formCustomFields, {}, { isEdit: false })}
              <div id="inline-inw-error" class="form-error form-field full"></div>
              <div class="form-field full" style="display:flex; justify-content:flex-end; gap:0.5rem;">
                <button type="reset" class="btn btn-secondary">${escapeHtml(t('common.reset'))}</button>
                <button type="submit" class="btn btn-primary">${iconSvg('check', 16)} ${escapeHtml(t('inw.registerAndReceipt'))}</button>
              </div>
            </form>
          </div>
        </section>
      `;
    } else if (activeTab === 'officer') {
      tabBody = `
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">${escapeHtml(t('inw.tabOfficer'))}</h2>
              <p class="card-subtitle">${escapeHtml(t('inw.officerQueueHint'))}</p>
            </div>
            <span class="badge badge-info tabular">${officerQueue.length} ${escapeHtml(t('common.records'))}</span>
          </div>
          <div id="inw-officer-host"></div>
        </section>
      `;
    } else if (activeTab === 'branch') {
      tabBody = `
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">${escapeHtml(t('inw.tabBranch'))}</h2>
              <p class="card-subtitle">${escapeHtml(t('inw.branchInboxHint'))}</p>
            </div>
            <span class="badge badge-warning tabular">${branchInbox.length} ${escapeHtml(t('common.records'))}</span>
          </div>
          <div id="inw-branch-host"></div>
        </section>
      `;
    } else if (activeTab === 'track') {
      tabBody = `
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">${escapeHtml(t('inw.tabTrack'))}</h2>
              <p class="card-subtitle">${escapeHtml(t('track.subtitle'))}</p>
            </div>
          </div>
          <div class="card-body">
            <form id="inw-track-form" style="display:flex; gap:0.5rem; flex-wrap:wrap; max-width:560px;">
              <input type="text" id="inw-track-input" list="inw-track-datalist" class="input" style="flex:1 1 240px;"
                value="${escapeHtml(trackQuery)}" placeholder="${escapeHtml(t('track.inputPlaceholder'))}" required />
              <datalist id="inw-track-datalist">
                ${allRecords.map((r) => `<option value="${escapeHtml(r.inwardNumber)}">${escapeHtml(r.subject)}</option>`).join('')}
              </datalist>
              <button type="submit" class="btn btn-primary">${iconSvg('search', 16)} ${escapeHtml(t('track.lookup'))}</button>
            </form>
            <div id="inw-track-result"></div>
          </div>
        </section>
      `;
    } else {
      tabBody = `<section class="card"><div id="inward-table-host"></div></section>`;
    }

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(t('inw.title'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('inw.subtitle'))}</p>
        </div>
        <div class="page-actions">
          ${canRegister && activeTab !== 'register' ? `
            <button type="button" class="btn btn-primary" id="btn-new-inward">
              ${iconSvg('plus', 16)} ${escapeHtml(t('inw.newBtn'))}
            </button>
          ` : ''}
        </div>
      </div>

      <section class="kpi-grid">
        <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('dash.kpi.inward'))}</span><span class="kpi-icon blue">${iconSvg('inbox', 18)}</span></div><div class="kpi-value">${totalCount}</div></article>
        <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('inw.tabOfficer'))}</span><span class="kpi-icon indigo">${iconSvg('forward', 18)}</span></div><div class="kpi-value">${officerQueue.length}</div></article>
        <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(labelStatus('in_process'))}</span><span class="kpi-icon amber">${iconSvg('clock', 18)}</span></div><div class="kpi-value">${inFlowCount}</div></article>
        <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(labelStatus('disposed'))}</span><span class="kpi-icon green">${iconSvg('check-circle', 18)}</span></div><div class="kpi-value">${disposedCount}</div></article>
      </section>

      <div class="tabs-bar" style="margin-bottom:1rem;">
        ${tabs.map((tb) => `
          <button type="button" class="tab-pill ${activeTab === tb.id ? 'active' : ''}" data-inw-tab="${tb.id}">
            ${iconSvg(tb.icon, 14)} ${escapeHtml(tb.label)}
            ${tb.count !== null ? `<span class="badge badge-neutral tabular">${tb.count}</span>` : ''}
          </button>
        `).join('')}
      </div>

      ${tabBody}
    `;

    container.querySelectorAll('[data-inw-tab]').forEach((b) => {
      b.addEventListener('click', () => { activeTab = b.dataset.inwTab; loadAndRender(); });
    });

    container.querySelector('#btn-new-inward')?.addEventListener('click', () => {
      openInwardFormModal(null, { onSaved: loadAndRender });
    });

    // ---- Tab 1: Inline New Entry (Clerk) ----
    if (activeTab === 'register') {
      const form = container.querySelector('#inline-inward-form');
      const errBox = container.querySelector('#inline-inw-error');
      const fileSel = form.querySelector('[name="fileId"]');
      const fileNoInput = form.querySelector('[name="fileNumber"]');
      fileSel?.addEventListener('change', () => {
        const f = files.find((item) => item.id === fileSel.value);
        if (f) fileNoInput.value = f.fileNumber;
      });
      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.textContent = '';
        const check = validateForm(form, { inwardDate: { required: true }, senderName: { required: true }, subject: { required: true } });
        const cfCheck = extractAndValidateCustomFields(form, formCustomFields, {});
        if (!check.valid || !cfCheck.valid) return;
        try {
          const created = await createInwardRecord({ ...check.data, customFields: cfCheck.values });
          showToast(`${t('common.saved')} (${created.inwardNumber})`, { type: 'success' });
          await loadAndRender();
          await openReceiptModal(created);
        } catch (err) {
          errBox.textContent = err.message;
          showToast(err.message, { type: 'error' });
        }
      });
    }

    // ---- Tab 2: Officer Queue ----
    else if (activeTab === 'officer') {
      const host = container.querySelector('#inw-officer-host');
      if (!officerQueue.length) {
        host.innerHTML = emptyStateHtml({ icon: 'check-circle', title: t('inw.officerEmpty'), description: '' });
      } else {
        mountDataTable(host, {
          rows: officerQueue,
          pageSize: 8,
          defaultSort: { key: 'inwardDate', dir: 'desc' },
          searchFields: ['inwardNumber', 'senderName', 'subject', 'category'],
          columns: [
            { key: 'inwardNumber', label: t('inw.inwardNumber'), sortable: true, render: (r) => `<div class="mono" style="font-weight:700;">${escapeHtml(r.inwardNumber)}</div><div class="text-muted tabular" style="font-size:0.74rem;">${escapeHtml(formatDate(r.inwardDate, lang))}</div>` },
            { key: 'subject', label: t('field.subject'), render: (r) => `<div style="font-weight:600;">${escapeHtml(r.subject)}</div><div class="text-muted" style="font-size:0.77rem;">${escapeHtml(r.senderName)}</div>` },
            { key: 'category', label: t('field.category'), render: (r) => `<div>${escapeHtml(labelCategory(r.category))}</div><span class="badge ${priorityBadge(r.priority)}">${escapeHtml(labelPriority(r.priority))}</span>` },
            {
              key: 'actions',
              label: t('field.actions'),
              isAction: true,
              render: (r) => `
                <div class="action-cluster">
                  <button type="button" class="btn btn-secondary btn-sm" data-action="view" data-id="${escapeHtml(r.id)}">${iconSvg('eye', 14)}</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-action="receipt" data-id="${escapeHtml(r.id)}">${iconSvg('qr-code', 14)}</button>
                  <button type="button" class="btn btn-primary btn-sm" data-action="forward" data-id="${escapeHtml(r.id)}">${iconSvg('forward', 14)} ${escapeHtml(t('inw.forwardBtn'))}</button>
                </div>
              `
            }
          ],
          onRowAction: async (action, row) => {
            if (action === 'view') openCorrespondenceDetailModal({ ...row, _kind: 'inward' });
            else if (action === 'receipt') await openReceiptModal(row);
            else if (action === 'forward') await openForwardModal(row, { onDone: loadAndRender });
          }
        });
      }
    }

    // ---- Tab 3: Branch Inbox (1-Click Receive -> Prefilled Worksheet) ----
    else if (activeTab === 'branch') {
      const host = container.querySelector('#inw-branch-host');
      if (!branchInbox.length) {
        host.innerHTML = emptyStateHtml({ icon: 'inbox', title: t('inw.branchEmpty'), description: '' });
      } else {
        mountDataTable(host, {
          rows: branchInbox,
          pageSize: 8,
          defaultSort: { key: 'inwardDate', dir: 'desc' },
          searchFields: ['inwardNumber', 'senderName', 'subject', 'branch', 'assignedName'],
          columns: [
            { key: 'inwardNumber', label: t('inw.inwardNumber'), sortable: true, render: (r) => `<div class="mono" style="font-weight:700;">${escapeHtml(r.inwardNumber)}</div><div class="text-muted tabular" style="font-size:0.74rem;">${escapeHtml(formatDate(r.inwardDate, lang))}</div>` },
            { key: 'subject', label: t('field.subject'), render: (r) => `<div style="font-weight:600;">${escapeHtml(r.subject)}</div><div class="text-muted" style="font-size:0.77rem;">${escapeHtml(r.senderName)}${r.forwardingInstructions ? ` · <em>"${escapeHtml(r.forwardingInstructions)}"</em>` : ''}</div>` },
            { key: 'branch', label: t('field.branch'), render: (r) => `<div style="font-size:0.83rem;">${escapeHtml(r.branch || '—')}</div><div class="text-muted" style="font-size:0.74rem;">${escapeHtml(r.assignedName || '—')}</div>` },
            { key: 'status', label: t('field.status'), render: (r) => `<span class="badge ${statusBadge(r.status)}">${escapeHtml(labelStatus(r.status))}</span>` },
            {
              key: 'actions',
              label: t('field.actions'),
              isAction: true,
              render: (r) => `
                <div class="action-cluster">
                  <button type="button" class="btn btn-secondary btn-sm" data-action="view" data-id="${escapeHtml(r.id)}">${iconSvg('eye', 14)}</button>
                  ${r.status === 'forwarded' ? `<button type="button" class="btn btn-accent btn-sm" data-action="receive_wks" data-id="${escapeHtml(r.id)}">${iconSvg('check', 14)} ${escapeHtml(t('inw.receiveToWorksheet'))}</button>` : `<button type="button" class="btn btn-secondary btn-sm" data-action="worksheet" data-id="${escapeHtml(r.id)}">${iconSvg('clipboard-list', 14)} ${escapeHtml(t('inw.createWorksheetBtn'))}</button>`}
                  <button type="button" class="btn btn-primary btn-sm" data-action="dispose" data-id="${escapeHtml(r.id)}">${escapeHtml(t('inw.disposeBtn'))}</button>
                </div>
              `
            }
          ],
          onRowAction: async (action, row) => {
            if (action === 'view') {
              openCorrespondenceDetailModal({ ...row, _kind: 'inward' });
            } else if (action === 'receive_wks') {
              try {
                const receivedRec = await receiveAssignedInward(row.id, { remarks: 'Received at Branch desk & opened Worksheet form.' });
                showToast(t('inw.receivedSuccess'), { type: 'success' });
                await openWorksheetFormModal(null, { prefillInward: receivedRec, onSaved: loadAndRender });
                loadAndRender();
              } catch (err) {
                showToast(err.message, { type: 'error' });
              }
            } else if (action === 'worksheet') {
              await openWorksheetFormModal(null, { prefillInward: row, onSaved: loadAndRender });
            } else if (action === 'dispose') {
              await openDisposalModal(row, { onCompleted: loadAndRender });
            }
          }
        });
      }
    }

    // ---- Tab 4: Track Timeline ----
    else if (activeTab === 'track') {
      const form = container.querySelector('#inw-track-form');
      const input = container.querySelector('#inw-track-input');
      const resBox = container.querySelector('#inw-track-result');

      const runTrack = async (q) => {
        const clean = String(q || '').trim().toLowerCase();
        if (!clean) return;
        trackQuery = q.trim();
        const found = allRecords.find(
          (r) => r.inwardNumber.toLowerCase() === clean || (r.trackingCode && r.trackingCode.toLowerCase() === clean)
        );
        if (!found) {
          resBox.innerHTML = `<div class="callout warning" style="margin-top:1rem;">${iconSvg('alert-triangle', 17)}<span>${escapeHtml(t('track.notFound'))}</span></div>`;
          return;
        }
        const history = await dbService.queryByIndex(STORES.FORWARDING_HISTORY, 'inwardId', found.id);
        history.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
        resBox.innerHTML = buildTrackStepperHtml(found, history, lang);
        resBox.querySelector('#btn-tr-receipt')?.addEventListener('click', () => openReceiptModal(found));
        resBox.querySelector('#btn-tr-copy')?.addEventListener('click', async (e) => {
          const url = e.currentTarget.dataset.url;
          try { await navigator.clipboard.writeText(url); showToast(t('track.linkCopied'), { type: 'success' }); }
          catch { showToast(url, { type: 'info' }); }
        });
      };

      form?.addEventListener('submit', (e) => { e.preventDefault(); runTrack(input.value); });
      if (trackQuery) await runTrack(trackQuery);
    }

    // ---- Tab 5: All Entries ----
    else {
      mountDataTable(container.querySelector('#inward-table-host'), {
        rows: allRecords,
        pageSize: 8,
        defaultSort: { key: 'inwardDate', dir: 'desc' },
        searchFields: ['inwardNumber', 'trackingCode', 'senderOutwardNumber', 'senderName', 'subject', 'fileNumber', 'branch', 'assignedName', '_cfSearch'],
        filters: [
          { key: 'category', label: t('field.category'), allLabel: t('common.allCategories'), options: CATEGORIES.map((c) => ({ value: c, label: labelCategory(c) })) },
          { key: 'priority', label: t('field.priority'), allLabel: t('common.allPriorities'), options: PRIORITIES.map((p) => ({ value: p, label: labelPriority(p) })) },
          { key: 'status', label: t('field.status'), allLabel: t('common.allStatuses'), options: ['registered', 'forwarded', 'received', 'in_process', 'disposed'].map((s) => ({ value: s, label: labelStatus(s) })) }
        ],
        columns: [
          { key: 'inwardNumber', label: t('inw.inwardNumber'), sortable: true, render: (r) => `<div class="mono" style="font-weight:700;">${escapeHtml(r.inwardNumber)}</div><div class="text-muted tabular" style="font-size:0.74rem;">${escapeHtml(formatDate(r.inwardDate, lang))}</div>` },
          { key: 'subject', label: t('field.subject'), render: (r) => `<div style="font-weight:600; max-width:300px;">${escapeHtml(r.subject)}</div><div class="text-muted" style="font-size:0.77rem;">${escapeHtml(r.senderName)}${canViewFileNumber(r) && r.fileNumber ? ` · <span class="mono">${escapeHtml(r.fileNumber)}</span>` : ''}</div>` },
          { key: 'category', label: t('field.category'), sortable: true, render: (r) => `<div>${escapeHtml(labelCategory(r.category))}</div><span class="badge ${priorityBadge(r.priority)}" style="margin-top:0.2rem;">${escapeHtml(labelPriority(r.priority))}</span>` },
          { key: 'branch', label: t('field.branch'), render: (r) => `<div style="font-size:0.83rem;">${escapeHtml(r.branch || '—')}</div><div class="text-muted" style="font-size:0.74rem;">${escapeHtml(r.assignedName || 'Unassigned')}</div>` },
          { key: 'status', label: t('field.status'), sortable: true, render: (r) => `<span class="badge ${statusBadge(r.status)}">${escapeHtml(labelStatus(r.status))}</span>` },
          ...regCustomFields.map((f) => ({ key: `cf_${f.id}`, label: f.name, render: (r) => escapeHtml(formatCustomFieldValue(f, r.customFields?.[f.id])) })),
          {
            key: 'actions',
            label: t('field.actions'),
            isAction: true,
            render: (r) => {
              const isAssignedToMe = r.assignedTo === userId;
              const canEdit = isOfficer || (role === ROLES.REGISTRY_CLERK && r.status === 'registered') || (role === ROLES.BRANCH_EMPLOYEE && isAssignedToMe);
              const canForward = isOfficer && r.status !== 'disposed';
              const canReceive = r.status === 'forwarded' && (isAssignedToMe || isOfficer);
              const canWorksheet = r.status !== 'disposed' && (isOfficer || (role === ROLES.BRANCH_EMPLOYEE && isAssignedToMe && ['received', 'in_process'].includes(r.status)));
              const canDispose = r.status !== 'disposed' && (isOfficer || (role === ROLES.BRANCH_EMPLOYEE && isAssignedToMe));

              return `
                <div class="action-cluster">
                  <button type="button" class="btn btn-secondary btn-sm" data-action="view" data-id="${escapeHtml(r.id)}" title="${escapeHtml(t('common.view'))}">${iconSvg('eye', 14)}</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-action="receipt" data-id="${escapeHtml(r.id)}" title="${escapeHtml(t('track.reprintReceipt'))}">${iconSvg('qr-code', 14)}</button>
                  ${canForward ? `<button type="button" class="btn btn-secondary btn-sm" data-action="forward" data-id="${escapeHtml(r.id)}" title="${escapeHtml(t('inw.forwardBtn'))}">${iconSvg('forward', 14)} ${escapeHtml(t('inw.forwardBtn'))}</button>` : ''}
                  ${canReceive ? `<button type="button" class="btn btn-accent btn-sm" data-action="receive" data-id="${escapeHtml(r.id)}">${iconSvg('check', 14)} ${escapeHtml(t('inw.receiveBtn'))}</button>` : ''}
                  ${canWorksheet ? `<button type="button" class="btn btn-secondary btn-sm" data-action="worksheet" data-id="${escapeHtml(r.id)}" title="${escapeHtml(t('inw.createWorksheetBtn'))}">${iconSvg('clipboard-list', 14)}</button>` : ''}
                  ${canDispose ? `<button type="button" class="btn btn-primary btn-sm" data-action="dispose" data-id="${escapeHtml(r.id)}">${escapeHtml(t('inw.disposeBtn'))}</button>` : ''}
                  ${canEdit ? `<button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-id="${escapeHtml(r.id)}" title="${escapeHtml(t('common.edit'))}">${iconSvg('edit', 14)}</button>` : ''}
                  ${isOfficer ? `<button type="button" class="btn btn-ghost btn-sm text-danger" data-action="delete" data-id="${escapeHtml(r.id)}" title="${escapeHtml(t('common.delete'))}">${iconSvg('trash', 14)}</button>` : ''}
                </div>
              `;
            }
          }
        ],
        onRowAction: async (action, row) => {
          if (action === 'view') openCorrespondenceDetailModal({ ...row, _kind: 'inward' });
          else if (action === 'receipt') await openReceiptModal(row);
          else if (action === 'edit') await openInwardFormModal(row, { onSaved: loadAndRender });
          else if (action === 'forward') await openForwardModal(row, { onDone: loadAndRender });
          else if (action === 'receive') await openReceiveOrStatusModal(row, { onDone: loadAndRender });
          else if (action === 'worksheet') await openWorksheetFormModal(null, { prefillInward: row, onSaved: loadAndRender });
          else if (action === 'dispose') await openDisposalModal(row, { onCompleted: loadAndRender });
          else if (action === 'delete') {
            const ok = await confirmDialog({ title: t('common.deleteConfirmTitle'), message: `${t('common.deleteConfirmMsg')} (${row.inwardNumber})`, confirmLabel: t('common.delete'), danger: true });
            if (!ok) return;
            try { await deleteInwardRecord(row.id); showToast(t('common.deleted'), { type: 'success' }); loadAndRender(); }
            catch (err) { showToast(err.message, { type: 'error' }); }
          }
        }
      });
    }
  }

  await loadAndRender();
}
