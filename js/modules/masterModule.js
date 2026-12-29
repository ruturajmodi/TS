/**
 * Phase 2 — Unified Master Register (Zero Duplication)
 * Dynamically projects Inward, Worksheet & Outward stores into a unified
 * historical view with record-type tabs, customizable columns, view, edit & authorized delete.
 */
import { dbService, STORES } from '../services/db.js';
import {
  CATEGORIES,
  deleteInwardRecord,
  deleteOutwardRecord,
  deleteWorksheetRecord
} from '../services/correspondenceService.js';
import { state } from '../core/state.js';
import { ROLES } from '../core/config.js';
import { getLang, labelCategory, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate } from '../utils/date.js';
import { iconSvg } from '../components/icons.js';
import { mountDataTable } from '../components/dataTable.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { loadingStateHtml } from '../components/stateViews.js';
import { openCorrespondenceDetailModal } from './dashboard.js';
import { openInwardFormModal } from './inwardModule.js';
import { openWorksheetFormModal } from './worksheetModule.js';
import { openOutwardFormModal } from './outwardModule.js';

const MASTER_COLS_KEY = 'tapalsetu_master_cols_v1';
const DEFAULT_VISIBLE_COLS = ['_number', '_date', '_kind', 'subject', '_party', 'category', 'fileNumber', 'status'];

function loadVisibleCols() {
  try {
    const saved = JSON.parse(localStorage.getItem(MASTER_COLS_KEY) || 'null');
    if (Array.isArray(saved) && saved.length >= 2) return saved;
  } catch { /* ignore */ }
  return [...DEFAULT_VISIBLE_COLS];
}

function saveVisibleCols(cols) {
  try {
    localStorage.setItem(MASTER_COLS_KEY, JSON.stringify(cols));
  } catch { /* ignore */ }
}

export async function renderMasterModule(container) {
  container.innerHTML = loadingStateHtml();
  let activeTab = 'all';
  let visibleCols = loadVisibleCols();

  async function loadAndRender() {
    const lang = getLang();
    const session = state.get('session');
    const isOfficer = session?.user?.role === ROLES.OFFICER;

    const [inward, worksheets, outward] = await Promise.all([
      dbService.getAll(STORES.INWARD),
      dbService.getAll(STORES.WORKSHEETS),
      dbService.getAll(STORES.OUTWARD)
    ]);

    // Project live records into unified Master Register without duplicating storage
    const allUnified = [
      ...inward.map((r) => ({
        ...r,
        _kind: 'inward',
        _typeLabel: t('nav.inward'),
        _number: r.inwardNumber,
        _date: r.inwardDate,
        _party: r.senderName,
        _uid: `inward:${r.id}`
      })),
      ...worksheets.map((r) => ({
        ...r,
        _kind: 'worksheets',
        _typeLabel: t('nav.worksheets'),
        _number: r.worksheetNumber,
        _date: r.worksheetDate,
        _party: r.branch || r.senderName || '—',
        _uid: `worksheets:${r.id}`
      })),
      ...outward.map((r) => ({
        ...r,
        _kind: 'outward',
        _typeLabel: t('nav.outward'),
        _number: r.outwardNumber,
        _date: r.outwardDate,
        _party: r.recipientName,
        category: r.category || 'general',
        _uid: `outward:${r.id}`
      }))
    ];

    const filteredRows = activeTab === 'all'
      ? allUnified
      : allUnified.filter((r) => r._kind === activeTab);

    const ALL_COL_DEFS = [
      {
        key: '_number',
        label: t('field.number'),
        sortable: true,
        render: (r) => `<span class="mono" style="font-weight:700;">${escapeHtml(r._number)}</span>`
      },
      {
        key: '_date',
        label: t('field.date'),
        sortable: true,
        render: (r) => `<span class="tabular">${escapeHtml(formatDate(r._date, lang))}</span>`
      },
      {
        key: '_kind',
        label: t('field.type'),
        sortable: true,
        render: (r) => {
          const cls = r._kind === 'inward' ? 'badge-info' : (r._kind === 'outward' ? 'badge-success' : 'badge-brand');
          return `<span class="badge ${cls}">${escapeHtml(r._typeLabel)}</span>`;
        }
      },
      {
        key: 'subject',
        label: t('field.subject'),
        render: (r) => `<div style="font-weight:600; max-width:290px;">${escapeHtml(r.subject)}</div>`
      },
      {
        key: '_party',
        label: t('field.party'),
        render: (r) => escapeHtml(r._party || '—')
      },
      {
        key: 'category',
        label: t('field.category'),
        sortable: true,
        render: (r) => escapeHtml(labelCategory(r.category))
      },
      {
        key: 'fileNumber',
        label: t('field.fileNo'),
        sortable: true,
        render: (r) => `<span class="mono">${escapeHtml(r.fileNumber || '—')}</span>`
      },
      {
        key: 'branch',
        label: t('field.branch'),
        render: (r) => escapeHtml(r.branch || '—')
      },
      {
        key: 'status',
        label: t('field.status'),
        sortable: true,
        render: (r) => `<span class="badge badge-neutral">${escapeHtml(labelStatus(r.status))}</span>`
      }
    ];

    const activeColumns = [
      ...ALL_COL_DEFS.filter((c) => visibleCols.includes(c.key)),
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
    ];

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(t('mst.title'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('mst.subtitle'))}</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-master-cols">
            ${iconSvg('columns', 15)} ${escapeHtml(t('mst.columnsBtn'))}
          </button>
        </div>
      </div>

      <div class="tabs-bar" role="tablist" style="margin-bottom: 1rem;">
        <button type="button" class="tab-pill ${activeTab === 'all' ? 'active' : ''}" data-mtab="all">
          ${escapeHtml(t('common.all'))} <span class="badge badge-neutral">${allUnified.length}</span>
        </button>
        <button type="button" class="tab-pill ${activeTab === 'inward' ? 'active' : ''}" data-mtab="inward">
          ${escapeHtml(t('nav.inward'))} <span class="badge badge-info">${inward.length}</span>
        </button>
        <button type="button" class="tab-pill ${activeTab === 'worksheets' ? 'active' : ''}" data-mtab="worksheets">
          ${escapeHtml(t('nav.worksheets'))} <span class="badge badge-brand">${worksheets.length}</span>
        </button>
        <button type="button" class="tab-pill ${activeTab === 'outward' ? 'active' : ''}" data-mtab="outward">
          ${escapeHtml(t('nav.outward'))} <span class="badge badge-success">${outward.length}</span>
        </button>
      </div>

      <section class="card">
        <div id="master-table-host"></div>
      </section>
    `;

    container.querySelectorAll('[data-mtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.mtab;
        loadAndRender();
      });
    });

    container.querySelector('#btn-master-cols')?.addEventListener('click', () => {
      const colChecks = ALL_COL_DEFS.map((c) => `
        <label class="checkbox-row">
          <input type="checkbox" name="mcol" value="${escapeHtml(c.key)}" ${visibleCols.includes(c.key) ? 'checked' : ''} />
          <span>${escapeHtml(c.label)}</span>
        </label>
      `).join('');

      openModal({
        title: t('mst.customizeCols'),
        size: 'sm',
        body: `<form id="master-col-form" style="display:grid; gap:0.35rem;">${colChecks}</form>`,
        footer: `
          <button type="button" class="btn btn-secondary" data-close-cols>${escapeHtml(t('common.cancel'))}</button>
          <button type="submit" form="master-col-form" class="btn btn-primary">${escapeHtml(t('common.save'))}</button>
        `,
        onMount: (dialog, close) => {
          dialog.querySelector('[data-close-cols]').addEventListener('click', close);
          dialog.querySelector('#master-col-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const chosen = Array.from(dialog.querySelectorAll('input[name="mcol"]:checked')).map((i) => i.value);
            if (chosen.length >= 2) {
              visibleCols = chosen;
              saveVisibleCols(chosen);
              close();
              loadAndRender();
            }
          });
        }
      });
    });

    mountDataTable(container.querySelector('#master-table-host'), {
      rows: filteredRows,
      pageSize: 10,
      defaultSort: { key: '_date', dir: 'desc' },
      searchFields: ['_number', 'subject', '_party', 'fileNumber', 'branch', 'remarks'],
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
          options: ['registered', 'forwarded', 'received', 'in_process', 'disposed', 'pending', 'in_progress', 'completed', 'dispatched']
            .map((s) => ({ value: s, label: labelStatus(s) }))
        }
      ],
      columns: activeColumns,
      onRowAction: async (action, row) => {
        if (action === 'view') {
          openCorrespondenceDetailModal(row);
        } else if (action === 'edit') {
          if (row._kind === 'inward') await openInwardFormModal(row, { onSaved: loadAndRender });
          else if (row._kind === 'worksheets') await openWorksheetFormModal(row, { onSaved: loadAndRender });
          else if (row._kind === 'outward') await openOutwardFormModal(row, { onSaved: loadAndRender });
        } else if (action === 'delete') {
          const ok = await confirmDialog({
            title: t('common.deleteConfirmTitle'),
            message: `${t('common.deleteConfirmMsg')} (${row._number})`,
            confirmLabel: t('common.delete'),
            danger: true
          });
          if (!ok) return;
          try {
            if (row._kind === 'inward') await deleteInwardRecord(row.id);
            else if (row._kind === 'worksheets') await deleteWorksheetRecord(row.id);
            else if (row._kind === 'outward') await deleteOutwardRecord(row.id);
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
