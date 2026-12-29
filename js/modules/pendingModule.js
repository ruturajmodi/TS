/**
 * Phase 2 — Dedicated Pending Correspondence Register
 * Shows all non-disposed inward correspondence with date/number sorting,
 * category & priority filters, branch/employee tracking & direct disposal trigger.
 */
import { dbService, STORES } from '../services/db.js';
import { CATEGORIES, PRIORITIES } from '../services/correspondenceService.js';
import { state } from '../core/state.js';
import { ROLES } from '../core/config.js';
import { getLang, labelCategory, labelPriority, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate } from '../utils/date.js';
import { iconSvg } from '../components/icons.js';
import { mountDataTable } from '../components/dataTable.js';
import { loadingStateHtml } from '../components/stateViews.js';
import { openCorrespondenceDetailModal } from './dashboard.js';
import { openForwardModal, openReceiveOrStatusModal } from './inwardModule.js';
import { openDisposalModal } from './disposalModal.js';

function priorityBadge(p) {
  if (p === 'urgent') return 'badge-danger';
  if (p === 'important') return 'badge-warning';
  return 'badge-neutral';
}

export async function renderPendingModule(container) {
  container.innerHTML = loadingStateHtml();
  let sortMode = 'inwardDate';

  async function loadAndRender() {
    const lang = getLang();
    const session = state.get('session');
    const role = session?.user?.role;
    const userId = session?.user?.id;
    const isOfficer = role === ROLES.OFFICER;

    const allInward = await dbService.getAll(STORES.INWARD);
    const pending = allInward.filter((r) => r.status !== 'disposed');

    const urgentCount = pending.filter((r) => r.priority === 'urgent').length;
    const rtiCourtCount = pending.filter((r) => r.category === 'rti' || r.category === 'court').length;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(t('pnd.title'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('pnd.subtitle'))}</p>
        </div>
        <div class="page-actions">
          <div class="segmented" role="group">
            <button type="button" class="segmented-btn ${sortMode === 'inwardDate' ? 'active' : ''}" data-sort-mode="inwardDate">
              ${escapeHtml(t('pnd.sortByDate'))}
            </button>
            <button type="button" class="segmented-btn ${sortMode === 'inwardNumber' ? 'active' : ''}" data-sort-mode="inwardNumber">
              ${escapeHtml(t('pnd.sortByNumber'))}
            </button>
          </div>
        </div>
      </div>

      <section class="kpi-grid" style="grid-template-columns: repeat(3, minmax(0, 1fr));">
        <article class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">${escapeHtml(t('dash.kpi.pending'))}</span><span class="kpi-icon amber">${iconSvg('clock', 18)}</span></div>
          <div class="kpi-value">${pending.length}</div>
        </article>
        <article class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">${escapeHtml(labelPriority('urgent'))}</span><span class="kpi-icon red">${iconSvg('alert-triangle', 18)}</span></div>
          <div class="kpi-value">${urgentCount}</div>
        </article>
        <article class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">RTI / ${escapeHtml(labelCategory('court'))}</span><span class="kpi-icon indigo">${iconSvg('shield-check', 18)}</span></div>
          <div class="kpi-value">${rtiCourtCount}</div>
        </article>
      </section>

      <section class="card">
        <div id="pending-table-host"></div>
      </section>
    `;

    container.querySelectorAll('[data-sort-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sortMode = btn.dataset.sortMode;
        loadAndRender();
      });
    });

    mountDataTable(container.querySelector('#pending-table-host'), {
      rows: pending,
      pageSize: 8,
      defaultSort: { key: sortMode, dir: 'desc' },
      searchFields: ['inwardNumber', 'subject', 'senderName', 'branch', 'assignedName', 'fileNumber'],
      filters: [
        {
          key: 'category',
          label: t('field.category'),
          allLabel: t('common.allCategories'),
          options: CATEGORIES.map((c) => ({ value: c, label: labelCategory(c) }))
        },
        {
          key: 'priority',
          label: t('field.priority'),
          allLabel: t('common.allPriorities'),
          options: PRIORITIES.map((p) => ({ value: p, label: labelPriority(p) }))
        }
      ],
      columns: [
        {
          key: 'inwardNumber',
          label: t('inw.inwardNumber'),
          sortable: true,
          render: (r) => `
            <div class="mono" style="font-weight:700;">${escapeHtml(r.inwardNumber)}</div>
            <div class="text-muted tabular" style="font-size:0.74rem;">${escapeHtml(formatDate(r.inwardDate, lang))}</div>
          `
        },
        {
          key: 'subject',
          label: t('field.subject'),
          render: (r) => `
            <div style="font-weight:600; max-width:300px;">${escapeHtml(r.subject)}</div>
            <div class="text-muted" style="font-size:0.77rem;">${escapeHtml(r.senderName)}</div>
          `
        },
        {
          key: 'category',
          label: t('field.category'),
          sortable: true,
          render: (r) => `
            <div>${escapeHtml(labelCategory(r.category))}</div>
            <span class="badge ${priorityBadge(r.priority)}" style="margin-top:0.2rem;">${escapeHtml(labelPriority(r.priority))}</span>
          `
        },
        {
          key: 'branch',
          label: t('field.branch'),
          render: (r) => `
            <div style="font-size:0.84rem; font-weight:600;">${escapeHtml(r.branch || 'Central Registry')}</div>
            <div class="text-muted" style="font-size:0.75rem;">${escapeHtml(r.assignedName || 'Awaiting Assignment')}</div>
          `
        },
        {
          key: 'status',
          label: t('field.status'),
          sortable: true,
          render: (r) => `<span class="badge badge-warning">${escapeHtml(labelStatus(r.status))}</span>`
        },
        {
          key: 'actions',
          label: t('field.actions'),
          isAction: true,
          render: (r) => {
            const isAssigned = r.assignedTo === userId;
            const canDispose = isOfficer || (role === ROLES.BRANCH_EMPLOYEE && isAssigned);
            const canReceive = r.status === 'forwarded' && (isOfficer || isAssigned);
            return `
              <div class="action-cluster">
                <button type="button" class="btn btn-secondary btn-sm" data-action="view" data-id="${escapeHtml(r.id)}">${iconSvg('eye', 14)}</button>
                ${isOfficer ? `<button type="button" class="btn btn-secondary btn-sm" data-action="forward" data-id="${escapeHtml(r.id)}">${iconSvg('forward', 14)}</button>` : ''}
                ${canReceive ? `<button type="button" class="btn btn-accent btn-sm" data-action="receive" data-id="${escapeHtml(r.id)}">${escapeHtml(t('inw.receiveBtn'))}</button>` : ''}
                ${canDispose ? `<button type="button" class="btn btn-primary btn-sm" data-action="dispose" data-id="${escapeHtml(r.id)}">${escapeHtml(t('pnd.initiateDisposal'))}</button>` : ''}
              </div>
            `;
          }
        }
      ],
      onRowAction: async (action, row) => {
        if (action === 'view') {
          openCorrespondenceDetailModal({ ...row, _kind: 'inward' });
        } else if (action === 'forward') {
          await openForwardModal(row, { onDone: loadAndRender });
        } else if (action === 'receive') {
          await openReceiveOrStatusModal(row, { onDone: loadAndRender });
        } else if (action === 'dispose') {
          await openDisposalModal(row, { onCompleted: loadAndRender });
        }
      }
    });
  }

  await loadAndRender();
}
