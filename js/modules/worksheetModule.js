/**
 * Phase 2 — Complete Worksheet Register Module
 * Preserves full relational linkage to original Inward records & Online Files.
 */
import { dbService, STORES } from '../services/db.js';
import {
  CATEGORIES,
  createWorksheetRecord,
  deleteWorksheetRecord,
  updateWorksheetRecord
} from '../services/correspondenceService.js';
import { previewNextNumber } from '../services/numberingService.js';
import { state } from '../core/state.js';
import { ROLES } from '../core/config.js';
import { getLang, labelCategory, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, toISODate } from '../utils/date.js';
import { printRegisterTable } from '../utils/print.js';
import { iconSvg } from '../components/icons.js';
import { mountDataTable } from '../components/dataTable.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { renderField, validateForm } from '../components/formFields.js';
import { showToast } from '../components/toast.js';
import { loadingStateHtml } from '../components/stateViews.js';
import { openCorrespondenceDetailModal } from './dashboard.js';

export async function openWorksheetFormModal(existing = null, { prefillInward = null, onSaved } = {}) {
  const isEdit = Boolean(existing);
  const session = state.get('session');
  const isOfficer = session?.user?.role === ROLES.OFFICER;

  const [inwardList, files, nextNo] = await Promise.all([
    dbService.getAll(STORES.INWARD),
    dbService.getAll(STORES.FILES),
    isEdit ? Promise.resolve(existing.worksheetNumber) : previewNextNumber('worksheet')
  ]);

  // Filter linkable inward records by branch/assignment authorization for branch employees
  const eligibleInward = inwardList.filter((r) => {
    if (isOfficer) return true;
    return !r.assignedTo || r.assignedTo === session?.user?.id;
  });

  const src = existing || prefillInward || {};
  const today = toISODate(new Date());

  const body = `
    ${!isEdit ? `<p class="form-hint" style="margin-bottom:0.85rem;">${escapeHtml(t('wks.smartFillHint'))}</p>` : ''}
    <form id="worksheet-form" class="form-grid" novalidate>
      ${renderField({
        name: 'worksheetNumber',
        label: t('wks.worksheetNumber'),
        value: isEdit ? existing.worksheetNumber : '',
        placeholder: nextNo,
        hint: isEdit ? '' : `${t('wks.worksheetNumber')}: ${nextNo}`
      })}
      ${renderField({
        name: 'worksheetDate',
        label: t('wks.worksheetDate'),
        type: 'date',
        value: isEdit ? existing.worksheetDate : today,
        required: true
      })}
      ${!isEdit ? renderField({
        name: 'inwardId',
        label: t('wks.linkInward'),
        type: 'select',
        value: prefillInward?.id || '',
        fullWidth: true,
        options: [
          { value: '', label: `— ${t('common.optional')} —` },
          ...eligibleInward.map((i) => ({
            value: i.id,
            label: `${i.inwardNumber} — ${i.subject} (${labelStatus(i.status)})`
          }))
        ]
      }) : ''}
      ${renderField({
        name: 'branch',
        label: t('wks.branchTable'),
        value: src.branch || session?.user?.branch || '',
        required: true
      })}
      ${renderField({
        name: 'status',
        label: t('field.status'),
        type: 'select',
        value: isEdit ? existing.status : 'in_progress',
        options: ['pending', 'in_progress', 'completed'].map((s) => ({ value: s, label: labelStatus(s) }))
      })}
      ${renderField({
        name: 'inwardNumber',
        label: t('wks.ourInwardNo'),
        value: src.inwardNumber || ''
      })}
      ${renderField({
        name: 'inwardDate',
        label: t('wks.ourInwardDate'),
        type: 'date',
        value: src.inwardDate || ''
      })}
      ${renderField({
        name: 'senderOutwardNumber',
        label: t('inw.senderOutwardNo'),
        value: src.senderOutwardNumber || ''
      })}
      ${renderField({
        name: 'senderOutwardDate',
        label: t('inw.senderOutwardDate'),
        type: 'date',
        value: src.senderOutwardDate || ''
      })}
      ${renderField({
        name: 'senderName',
        label: t('inw.senderName'),
        value: src.senderName || '',
        fullWidth: true
      })}
      ${renderField({
        name: 'subject',
        label: t('field.subject'),
        value: src.subject || '',
        required: true,
        fullWidth: true
      })}
      ${renderField({
        name: 'category',
        label: t('field.category'),
        type: 'select',
        value: src.category || 'general',
        options: CATEGORIES.map((c) => ({ value: c, label: labelCategory(c) }))
      })}
      ${renderField({
        name: 'fileId',
        label: t('inw.linkedFile'),
        type: 'select',
        value: src.fileId || '',
        options: [
          { value: '', label: `— ${t('common.optional')} —` },
          ...files.map((f) => ({ value: f.id, label: `${f.fileNumber} — ${f.subject}` }))
        ]
      })}
      ${renderField({
        name: 'fileNumber',
        label: t('field.fileNo'),
        value: src.fileNumber || '',
        fullWidth: true
      })}
      ${renderField({
        name: 'remarks',
        label: t('field.remarks'),
        type: 'textarea',
        value: isEdit ? (existing.remarks || '') : '',
        fullWidth: true
      })}
      <div id="wks-form-error" class="form-error form-field full"></div>
    </form>
  `;

  const footer = `
    <button type="button" class="btn btn-secondary" data-close-wks>${escapeHtml(t('common.cancel'))}</button>
    <button type="submit" form="worksheet-form" class="btn btn-primary">${iconSvg('check', 16)} ${escapeHtml(t('common.save'))}</button>
  `;

  openModal({
    title: isEdit ? t('wks.editTitle') : t('wks.createTitle'),
    size: 'lg',
    body,
    footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-wks]').addEventListener('click', close);
      const form = dialog.querySelector('#worksheet-form');
      const errBox = dialog.querySelector('#wks-form-error');
      const inwSel = form.querySelector('[name="inwardId"]');
      const fileSel = form.querySelector('[name="fileId"]');
      const fileNoInput = form.querySelector('[name="fileNumber"]');

      if (isEdit) {
        form.querySelector('[name="worksheetNumber"]').readOnly = true;
      }

      if (inwSel) {
        inwSel.addEventListener('change', () => {
          const rec = eligibleInward.find((i) => i.id === inwSel.value);
          if (!rec) return;
          form.querySelector('[name="inwardNumber"]').value = rec.inwardNumber || '';
          form.querySelector('[name="inwardDate"]').value = rec.inwardDate || '';
          form.querySelector('[name="senderOutwardNumber"]').value = rec.senderOutwardNumber || '';
          form.querySelector('[name="senderOutwardDate"]').value = rec.senderOutwardDate || '';
          form.querySelector('[name="senderName"]').value = rec.senderName || '';
          form.querySelector('[name="subject"]').value = rec.subject || '';
          form.querySelector('[name="category"]').value = rec.category || 'general';
          if (rec.branch) form.querySelector('[name="branch"]').value = rec.branch;
          if (rec.fileId) fileSel.value = rec.fileId;
          if (rec.fileNumber) fileNoInput.value = rec.fileNumber;
        });
      }

      fileSel.addEventListener('change', () => {
        const f = files.find((item) => item.id === fileSel.value);
        if (f) fileNoInput.value = f.fileNumber;
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.textContent = '';
        const check = validateForm(form, {
          worksheetDate: { required: true },
          branch: { required: true },
          subject: { required: true }
        });
        if (!check.valid) return;

        try {
          if (isEdit) {
            await updateWorksheetRecord(existing.id, check.data);
            showToast(t('common.updated'), { type: 'success' });
          } else {
            const created = await createWorksheetRecord(check.data);
            showToast(`${t('common.saved')} (${created.worksheetNumber})`, { type: 'success' });
          }
          close();
          if (typeof onSaved === 'function') onSaved();
        } catch (err) {
          errBox.textContent = err.message;
          showToast(err.message, { type: 'error' });
        }
      });
    }
  });
}

export async function renderWorksheetModule(container) {
  container.innerHTML = loadingStateHtml();

  async function loadAndRender() {
    const lang = getLang();
    const session = state.get('session');
    const isOfficer = session?.user?.role === ROLES.OFFICER;
    const rows = await dbService.getAll(STORES.WORKSHEETS);

    const pendingCount = rows.filter((r) => r.status !== 'completed').length;
    const completedCount = rows.filter((r) => r.status === 'completed').length;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(t('wks.title'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('wks.subtitle'))}</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary" id="btn-print-wks">
            ${iconSvg('printer', 16)} ${escapeHtml(t('wks.printRegister'))}
          </button>
          <button type="button" class="btn btn-primary" id="btn-new-wks">
            ${iconSvg('plus', 16)} ${escapeHtml(t('wks.newBtn'))}
          </button>
        </div>
      </div>

      <section class="kpi-grid" style="grid-template-columns: repeat(3, minmax(0, 1fr));">
        <article class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">${escapeHtml(t('wks.title'))}</span><span class="kpi-icon indigo">${iconSvg('clipboard-list', 18)}</span></div>
          <div class="kpi-value">${rows.length}</div>
        </article>
        <article class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">${escapeHtml(labelStatus('pending'))}</span><span class="kpi-icon amber">${iconSvg('clock', 18)}</span></div>
          <div class="kpi-value">${pendingCount}</div>
        </article>
        <article class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">${escapeHtml(labelStatus('completed'))}</span><span class="kpi-icon green">${iconSvg('check-circle', 18)}</span></div>
          <div class="kpi-value">${completedCount}</div>
        </article>
      </section>

      <section class="card">
        <div id="wks-table-host"></div>
      </section>
    `;

    container.querySelector('#btn-new-wks')?.addEventListener('click', () => {
      openWorksheetFormModal(null, { onSaved: loadAndRender });
    });

    container.querySelector('#btn-print-wks')?.addEventListener('click', () => {
      printRegisterTable({
        title: t('wks.title'),
        rows,
        columns: [
          { label: '#', value: (_, i) => i + 1 },
          { label: t('wks.worksheetNumber'), key: 'worksheetNumber' },
          { label: t('wks.worksheetDate'), value: (r) => formatDate(r.worksheetDate, lang) },
          { label: t('wks.branchTable'), key: 'branch' },
          { label: t('wks.ourInwardNo'), key: 'inwardNumber' },
          { label: t('inw.senderName'), key: 'senderName' },
          { label: t('field.subject'), key: 'subject' },
          { label: t('field.fileNo'), key: 'fileNumber' },
          { label: t('field.status'), value: (r) => labelStatus(r.status) },
          { label: t('field.remarks'), key: 'remarks' }
        ]
      });
    });

    mountDataTable(container.querySelector('#wks-table-host'), {
      rows,
      pageSize: 8,
      defaultSort: { key: 'worksheetDate', dir: 'desc' },
      searchFields: ['worksheetNumber', 'branch', 'inwardNumber', 'senderName', 'subject', 'fileNumber', 'remarks'],
      filters: [
        {
          key: 'category',
          label: t('field.category'),
          allLabel: t('common.allCategories'),
          options: CATEGORIES.map((c) => ({ value: c, label: labelCategory(c) }))
        },
        {
          key: 'status',
          label: t('field.status'),
          allLabel: t('common.allStatuses'),
          options: ['pending', 'in_progress', 'completed'].map((s) => ({ value: s, label: labelStatus(s) }))
        }
      ],
      columns: [
        {
          key: 'worksheetNumber',
          label: t('wks.worksheetNumber'),
          sortable: true,
          render: (r) => `
            <div class="mono" style="font-weight:700;">${escapeHtml(r.worksheetNumber)}</div>
            <div class="text-muted tabular" style="font-size:0.74rem;">${escapeHtml(formatDate(r.worksheetDate, lang))}</div>
          `
        },
        {
          key: 'branch',
          label: t('wks.branchTable'),
          sortable: true,
          render: (r) => `
            <div>${escapeHtml(r.branch)}</div>
            ${r.inwardNumber ? `<div class="text-muted mono" style="font-size:0.74rem;">${escapeHtml(r.inwardNumber)}</div>` : ''}
          `
        },
        {
          key: 'subject',
          label: t('field.subject'),
          render: (r) => `
            <div style="font-weight:600; max-width:300px;">${escapeHtml(r.subject)}</div>
            <div class="text-muted" style="font-size:0.77rem;">${escapeHtml(r.senderName || '—')}${r.fileNumber ? ` · <span class="mono">${escapeHtml(r.fileNumber)}</span>` : ''}</div>
          `
        },
        {
          key: 'status',
          label: t('field.status'),
          sortable: true,
          render: (r) => `<span class="badge ${r.status === 'completed' ? 'badge-success' : 'badge-warning'}">${escapeHtml(labelStatus(r.status))}</span>`
        },
        {
          key: 'actions',
          label: t('field.actions'),
          isAction: true,
          render: (r) => `
            <div class="action-cluster">
              <button type="button" class="btn btn-secondary btn-sm" data-action="view" data-id="${escapeHtml(r.id)}">${iconSvg('eye', 14)}</button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-id="${escapeHtml(r.id)}">${iconSvg('edit', 14)}</button>
              ${isOfficer ? `<button type="button" class="btn btn-ghost btn-sm text-danger" data-action="delete" data-id="${escapeHtml(r.id)}">${iconSvg('trash', 14)}</button>` : ''}
            </div>
          `
        }
      ],
      onRowAction: async (action, row) => {
        if (action === 'view') {
          openCorrespondenceDetailModal({ ...row, _kind: 'worksheets' });
        } else if (action === 'edit') {
          await openWorksheetFormModal(row, { onSaved: loadAndRender });
        } else if (action === 'delete') {
          const ok = await confirmDialog({
            title: t('common.deleteConfirmTitle'),
            message: `${t('common.deleteConfirmMsg')} (${row.worksheetNumber})`,
            confirmLabel: t('common.delete'),
            danger: true
          });
          if (!ok) return;
          try {
            await deleteWorksheetRecord(row.id);
            showToast(t('common.deleted'), { type: 'success' });
            loadAndRender();
          } catch (err) {
            showToast(err.message, { type: 'error' });
          }
        }
      }
    });
  }

  await loadAndRender();
}
