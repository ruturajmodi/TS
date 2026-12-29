/**
 * Phase 2 — Complete Outward Register Module
 * Features automatic outward numbering, Smart Fill from Pending Inward,
 * file linking, editing, search/filters, and official print register.
 */
import { dbService, STORES } from '../services/db.js';
import {
  DISPATCH_METHODS,
  createOutwardRecord,
  deleteOutwardRecord,
  updateOutwardRecord
} from '../services/correspondenceService.js';
import { previewNextNumber } from '../services/numberingService.js';
import { extractAndValidateCustomFields, formatCustomFieldValue, getCustomFieldsFor, renderDynamicCustomFieldsHtml } from '../services/customFieldService.js';
import { state } from '../core/state.js';
import { ROLES } from '../core/config.js';
import { getLang, labelStatus, t } from '../core/i18n.js';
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

export async function openOutwardFormModal(existing = null, { onSaved } = {}) {
  const isEdit = Boolean(existing);
  const [inwardList, files, nextNo, customFields] = await Promise.all([
    dbService.getAll(STORES.INWARD),
    dbService.getAll(STORES.FILES),
    isEdit ? Promise.resolve(existing.outwardNumber) : previewNextNumber('outward'),
    getCustomFieldsFor('outward')
  ]);

  const pendingInward = inwardList.filter((r) => r.status !== 'disposed');
  const today = toISODate(new Date());

  const body = `
    <form id="outward-form" class="form-grid" novalidate>
      ${!isEdit ? renderField({
        name: 'relatedInwardId',
        label: t('out.smartFillInward'),
        type: 'select',
        value: '',
        fullWidth: true,
        options: [
          { value: '', label: `— ${t('common.optional')} —` },
          ...pendingInward.map((i) => ({
            value: i.id,
            label: `${i.inwardNumber} — ${i.senderName} (${i.subject})`
          }))
        ]
      }) : ''}
      ${renderField({
        name: 'outwardNumber',
        label: t('out.outwardNumber'),
        value: isEdit ? existing.outwardNumber : '',
        placeholder: nextNo,
        hint: isEdit ? '' : `${t('out.outwardNumber')}: ${nextNo}`
      })}
      ${renderField({
        name: 'outwardDate',
        label: t('out.outwardDate'),
        type: 'date',
        value: isEdit ? existing.outwardDate : today,
        required: true
      })}
      ${renderField({
        name: 'recipientName',
        label: t('out.recipientName'),
        value: isEdit ? existing.recipientName : '',
        required: true,
        fullWidth: true
      })}
      ${renderField({
        name: 'subject',
        label: t('field.subject'),
        value: isEdit ? existing.subject : '',
        required: true,
        fullWidth: true
      })}
      ${renderField({
        name: 'dispatchMethod',
        label: t('out.dispatchMethod'),
        type: 'select',
        value: isEdit ? existing.dispatchMethod : 'Speed Post',
        options: DISPATCH_METHODS,
        required: true
      })}
      ${renderField({
        name: 'attachmentCount',
        label: t('inw.attachmentCount'),
        type: 'number',
        value: isEdit ? (existing.attachmentCount ?? 0) : 0,
        min: 0
      })}
      ${renderField({
        name: 'relatedInwardNumber',
        label: t('out.relatedInwardNo'),
        value: isEdit ? (existing.relatedInwardNumber || '') : '',
        placeholder: 'e.g. INW/2026/0102'
      })}
      ${renderField({
        name: 'fileId',
        label: t('inw.linkedFile'),
        type: 'select',
        value: isEdit ? (existing.fileId || '') : '',
        options: [
          { value: '', label: `— ${t('common.optional')} —` },
          ...files.map((f) => ({ value: f.id, label: `${f.fileNumber} — ${f.subject}` }))
        ]
      })}
      ${renderField({
        name: 'fileNumber',
        label: t('field.fileNo'),
        value: isEdit ? (existing.fileNumber || '') : '',
        fullWidth: true
      })}
      ${renderField({
        name: 'remarks',
        label: t('field.remarks'),
        type: 'textarea',
        value: isEdit ? (existing.remarks || '') : '',
        fullWidth: true
      })}
      ${renderDynamicCustomFieldsHtml(customFields, isEdit ? (existing.customFields || {}) : {}, { isEdit })}
      <div id="out-form-error" class="form-error form-field full"></div>
    </form>
  `;

  const footer = `
    <button type="button" class="btn btn-secondary" data-close-out>${escapeHtml(t('common.cancel'))}</button>
    <button type="submit" form="outward-form" class="btn btn-primary">${iconSvg('send', 15)} ${escapeHtml(t('common.save'))}</button>
  `;

  openModal({
    title: isEdit ? t('out.editTitle') : t('out.createTitle'),
    size: 'lg',
    body,
    footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-out]').addEventListener('click', close);
      const form = dialog.querySelector('#outward-form');
      const errBox = dialog.querySelector('#out-form-error');
      const smartSel = form.querySelector('[name="relatedInwardId"]');
      const fileSel = form.querySelector('[name="fileId"]');
      const fileNoInput = form.querySelector('[name="fileNumber"]');

      if (isEdit) {
        form.querySelector('[name="outwardNumber"]').readOnly = true;
      }

      if (smartSel) {
        smartSel.addEventListener('change', () => {
          const rec = pendingInward.find((i) => i.id === smartSel.value);
          if (!rec) return;
          form.querySelector('[name="recipientName"]').value = rec.senderName || '';
          form.querySelector('[name="subject"]').value = `Reply: ${rec.subject || ''}`;
          form.querySelector('[name="relatedInwardNumber"]').value = rec.inwardNumber || '';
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
          outwardDate: { required: true },
          recipientName: { required: true },
          subject: { required: true }
        });
        const cfCheck = extractAndValidateCustomFields(form, customFields, isEdit ? (existing.customFields || {}) : {});
        if (!check.valid || !cfCheck.valid) return;
        const submitPayload = { ...check.data, customFields: cfCheck.values };

        try {
          if (isEdit) {
            await updateOutwardRecord(existing.id, submitPayload);
            showToast(t('common.updated'), { type: 'success' });
          } else {
            const created = await createOutwardRecord(submitPayload);
            showToast(`${t('common.saved')} (${created.outwardNumber})`, { type: 'success' });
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

export async function renderOutwardModule(container) {
  container.innerHTML = loadingStateHtml();

  async function loadAndRender() {
    const lang = getLang();
    const session = state.get('session');
    const isOfficer = session?.user?.role === ROLES.OFFICER;
    const [rawRows, regCustomFields, searchableCustomFields] = await Promise.all([
      dbService.getAll(STORES.OUTWARD),
      getCustomFieldsFor('outward', { flag: 'showInRegister' }),
      getCustomFieldsFor('outward', { flag: 'searchable' })
    ]);
    const rows = rawRows.map((r) => ({
      ...r,
      _cfSearch: searchableCustomFields.map((f) => formatCustomFieldValue(f, r.customFields?.[f.id])).join(' ')
    }));

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(t('out.title'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('out.subtitle'))}</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary" id="btn-print-out">
            ${iconSvg('printer', 16)} ${escapeHtml(t('out.printRegister'))}
          </button>
          <button type="button" class="btn btn-primary" id="btn-new-out">
            ${iconSvg('plus', 16)} ${escapeHtml(t('out.newBtn'))}
          </button>
        </div>
      </div>

      <section class="card">
        <div id="out-table-host"></div>
      </section>
    `;

    container.querySelector('#btn-new-out')?.addEventListener('click', () => {
      openOutwardFormModal(null, { onSaved: loadAndRender });
    });

    container.querySelector('#btn-print-out')?.addEventListener('click', () => {
      printRegisterTable({
        title: t('out.title'),
        rows,
        columns: [
          { label: '#', value: (_, i) => i + 1 },
          { label: t('out.outwardNumber'), key: 'outwardNumber' },
          { label: t('out.outwardDate'), value: (r) => formatDate(r.outwardDate, lang) },
          { label: t('out.recipientName'), key: 'recipientName' },
          { label: t('field.subject'), key: 'subject' },
          { label: t('out.dispatchMethod'), key: 'dispatchMethod' },
          { label: t('out.relatedInwardNo'), key: 'relatedInwardNumber' },
          { label: t('field.fileNo'), key: 'fileNumber' },
          { label: t('field.remarks'), key: 'remarks' }
        ]
      });
    });

    mountDataTable(container.querySelector('#out-table-host'), {
      rows,
      pageSize: 8,
      defaultSort: { key: 'outwardDate', dir: 'desc' },
      searchFields: ['outwardNumber', 'recipientName', 'subject', 'relatedInwardNumber', 'fileNumber', 'dispatchMethod', 'remarks', '_cfSearch'],
      filters: [
        {
          key: 'dispatchMethod',
          label: t('out.dispatchMethod'),
          allLabel: t('out.dispatchMethod'),
          options: DISPATCH_METHODS.map((m) => ({ value: m, label: m }))
        }
      ],
      columns: [
        {
          key: 'outwardNumber',
          label: t('out.outwardNumber'),
          sortable: true,
          render: (r) => `
            <div class="mono" style="font-weight:700;">${escapeHtml(r.outwardNumber)}</div>
            <div class="text-muted tabular" style="font-size:0.74rem;">${escapeHtml(formatDate(r.outwardDate, lang))}</div>
          `
        },
        {
          key: 'subject',
          label: t('field.subject'),
          render: (r) => `
            <div style="font-weight:600; max-width:320px;">${escapeHtml(r.subject)}</div>
            <div class="text-muted" style="font-size:0.77rem;">${escapeHtml(r.recipientName)}</div>
          `
        },
        {
          key: 'dispatchMethod',
          label: t('out.dispatchMethod'),
          sortable: true,
          render: (r) => `
            <span class="badge badge-neutral">${escapeHtml(r.dispatchMethod)}</span>
            ${r.relatedInwardNumber ? `<div class="text-muted mono" style="font-size:0.73rem; margin-top:0.2rem;">← ${escapeHtml(r.relatedInwardNumber)}</div>` : ''}
          `
        },
        {
          key: 'fileNumber',
          label: t('field.fileNo'),
          render: (r) => `<span class="mono">${escapeHtml(r.fileNumber || '—')}</span>`
        },
        {
          key: 'status',
          label: t('field.status'),
          render: (r) => `<span class="badge badge-success">${escapeHtml(labelStatus(r.status || 'dispatched'))}</span>`
        },
        ...regCustomFields.map((f) => ({
          key: `cf_${f.id}`,
          label: f.name,
          render: (r) => escapeHtml(formatCustomFieldValue(f, r.customFields?.[f.id]))
        })),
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
          openCorrespondenceDetailModal({ ...row, _kind: 'outward' });
        } else if (action === 'edit') {
          await openOutwardFormModal(row, { onSaved: loadAndRender });
        } else if (action === 'delete') {
          const ok = await confirmDialog({
            title: t('common.deleteConfirmTitle'),
            message: `${t('common.deleteConfirmMsg')} (${row.outwardNumber})`,
            confirmLabel: t('common.delete'),
            danger: true
          });
          if (!ok) return;
          try {
            await deleteOutwardRecord(row.id);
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
