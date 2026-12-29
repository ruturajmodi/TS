/**
 * Phase 1 Live Dashboard Module
 * Computes all KPIs, category statistics, and recent correspondence directly
 * from the active isolated IndexedDB database (zero hardcoded metrics).
 */
import { dbService, STORES } from '../services/db.js';
import { ensureDemoSeeded } from '../services/seedService.js';
import { hasPermission, refreshNavCounts } from '../services/authService.js';
import { state } from '../core/state.js';
import { router } from '../core/router.js';
import { getLang, labelCategory, labelPriority, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, formatDateTime, getPresetRange, isDateInRange } from '../utils/date.js';
import { formatCustomFieldValue, getCustomFieldsFor } from '../services/customFieldService.js';
import { isTaskOverdue } from '../services/taskService.js';
import { iconSvg } from '../components/icons.js';
import { mountDataTable } from '../components/dataTable.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { loadingStateHtml } from '../components/stateViews.js';

function statusBadgeClass(status) {
  switch (status) {
    case 'disposed':
    case 'dispatched':
    case 'completed':
    case 'closed':
      return 'badge-success';
    case 'urgent':
      return 'badge-danger';
    case 'registered':
    case 'open':
      return 'badge-info';
    case 'forwarded':
    case 'received':
    case 'in_process':
    case 'in_progress':
    case 'pending':
      return 'badge-warning';
    default:
      return 'badge-neutral';
  }
}

function priorityBadgeClass(priority) {
  if (priority === 'urgent') return 'badge-danger';
  if (priority === 'important' || priority === 'high') return 'badge-warning';
  return 'badge-neutral';
}

export async function openCorrespondenceDetailModal(record) {
  const lang = getLang();
  const isInward = record._kind === 'inward' || Boolean(record.inwardNumber);
  const isOutward = record._kind === 'outward' || Boolean(record.outwardNumber);
  const cfScope = isInward ? 'inward' : (isOutward ? 'outward' : null);
  let customFieldsHtml = '';
  if (cfScope) {
    const cfDefs = await getCustomFieldsFor(cfScope, { includeDisabled: true, flag: 'showInView' });
    const cfVals = record.customFields || {};
    const visibleCf = cfDefs.filter((f) => f.enabled !== false || (cfVals[f.id] !== undefined && cfVals[f.id] !== ''));
    if (visibleCf.length) {
      customFieldsHtml = visibleCf.map((f) => `<div class="kv-item"><span class="kv-label">${escapeHtml(f.name)}${f.enabled === false ? ' (Disabled)' : ''}</span><span class="kv-value">${escapeHtml(formatCustomFieldValue(f, cfVals[f.id]))}</span></div>`).join('');
    }
  }
  let history = [];
  if (isInward && record.id) {
    history = await dbService.queryByIndex(STORES.FORWARDING_HISTORY, 'inwardId', record.id);
    history.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  }

  const historyHtml = history.length
    ? `
      <div style="margin-top: 1.25rem; padding-top: 1rem; border-top: 1px solid var(--border-subtle);">
        <h4 style="font-size: 0.9rem; margin-bottom: 0.75rem;">${escapeHtml(t('field.forwardingHistory'))}</h4>
        <div class="timeline">
          ${history.map((h) => `
            <div class="timeline-item">
              <div style="display:flex; justify-content:space-between; gap:0.5rem; flex-wrap:wrap;">
                <strong style="font-size:0.85rem;">${escapeHtml(h.action)} → ${escapeHtml(h.toStage)}</strong>
                <span class="text-muted tabular" style="font-size:0.75rem;">${escapeHtml(formatDateTime(h.createdAt, lang))}</span>
              </div>
              <div class="text-secondary" style="font-size:0.8rem;">${escapeHtml(h.fromUser)} · ${escapeHtml(h.branch || '')}</div>
              ${h.remarks ? `<div class="text-muted" style="font-size:0.8rem; margin-top:0.2rem;">${escapeHtml(h.remarks)}</div>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `
    : '';

  const body = `
    <div class="kv-grid">
      <div class="kv-item">
        <span class="kv-label">${escapeHtml(t('field.number'))}</span>
        <span class="kv-value mono"><strong>${escapeHtml(record.inwardNumber || record.outwardNumber || record.worksheetNumber || record.fileNumber || record.id)}</strong></span>
      </div>
      <div class="kv-item">
        <span class="kv-label">${escapeHtml(t('field.date'))}</span>
        <span class="kv-value tabular">${escapeHtml(formatDate(record.inwardDate || record.outwardDate || record.worksheetDate || record.openingDate || record.createdAt, lang))}</span>
      </div>
      <div class="kv-item full">
        <span class="kv-label">${escapeHtml(t('field.subject'))}</span>
        <span class="kv-value">${escapeHtml(record.subject || record.title || '—')}</span>
      </div>
      <div class="kv-item">
        <span class="kv-label">${escapeHtml(t('field.party'))}</span>
        <span class="kv-value">${escapeHtml(record.senderName || record.recipientName || record.responsibleOfficer || record.assignedUserName || '—')}</span>
      </div>
      <div class="kv-item">
        <span class="kv-label">${escapeHtml(t('field.status'))}</span>
        <span class="kv-value"><span class="badge ${statusBadgeClass(record.status)}">${escapeHtml(labelStatus(record.status))}</span></span>
      </div>
      ${record.category ? `
        <div class="kv-item">
          <span class="kv-label">${escapeHtml(t('field.category'))}</span>
          <span class="kv-value">${escapeHtml(labelCategory(record.category))}</span>
        </div>
      ` : ''}
      ${record.priority ? `
        <div class="kv-item">
          <span class="kv-label">${escapeHtml(t('field.priority'))}</span>
          <span class="kv-value"><span class="badge ${priorityBadgeClass(record.priority)}">${escapeHtml(labelPriority(record.priority))}</span></span>
        </div>
      ` : ''}
      ${record.branch ? `
        <div class="kv-item">
          <span class="kv-label">${escapeHtml(t('field.branch'))}</span>
          <span class="kv-value">${escapeHtml(record.branch)}</span>
        </div>
      ` : ''}
      ${record.fileNumber ? `
        <div class="kv-item">
          <span class="kv-label">${escapeHtml(t('field.fileNo'))}</span>
          <span class="kv-value mono">${escapeHtml(record.fileNumber)}</span>
        </div>
      ` : ''}
      ${(record.receivingMethod || record.dispatchMethod) ? `
        <div class="kv-item">
          <span class="kv-label">${escapeHtml(t('field.method'))}</span>
          <span class="kv-value">${escapeHtml(record.receivingMethod || record.dispatchMethod)}</span>
        </div>
      ` : ''}
      ${record.remarks || record.description ? `
        <div class="kv-item full">
          <span class="kv-label">${escapeHtml(t('field.remarks'))}</span>
          <span class="kv-value">${escapeHtml(record.remarks || record.description)}</span>
        </div>
      ` : ''}
      ${customFieldsHtml}
    </div>
    ${historyHtml}
  `;

  openModal({
    title: t('field.recordDetails'),
    size: 'lg',
    body,
    footer: `<button type="button" class="btn btn-primary" data-close-detail>${escapeHtml(t('common.close'))}</button>`,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-detail]').addEventListener('click', close);
    }
  });
}

export async function renderDashboard(container) {
  container.innerHTML = loadingStateHtml();

  const filterState = {
    preset: 'all',
    from: '',
    to: ''
  };

  async function loadAndRender() {
    const lang = getLang();
    const session = state.get('session');
    const [allInward, allOutward, allFiles, allCategories, allTasks] = await Promise.all([
      dbService.getAll(STORES.INWARD),
      dbService.getAll(STORES.OUTWARD),
      dbService.getAll(STORES.FILES),
      dbService.getAll(STORES.CATEGORIES),
      dbService.getAll(STORES.TASKS)
    ]);
    const taskPending = allTasks.filter((tk) => tk.status !== 'completed').length;
    const taskOverdue = allTasks.filter(isTaskOverdue).length;
    const taskDonePct = allTasks.length ? Math.round(((allTasks.length - taskPending) / allTasks.length) * 100) : 0;
    const recentTasks = [...allTasks].sort((a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'))).slice(0, 4);

    const inward = allInward.filter((r) => isDateInRange(r.inwardDate, filterState.from, filterState.to));
    const outward = allOutward.filter((r) => isDateInRange(r.outwardDate, filterState.from, filterState.to));
    const files = allFiles.filter((f) => isDateInRange(f.openingDate, filterState.from, filterState.to));
    const pendingInward = inward.filter((r) => r.status !== 'disposed');
    const urgentPending = pendingInward.filter((r) => r.priority === 'urgent').length;

    // Category-wise breakdown computed dynamically from filtered inward records
    const corrCats = allCategories.filter((c) => !c.scope || c.scope === 'correspondence');
    const catList = corrCats.length
      ? corrCats
      : ['general', 'rti', 'mp_mla', 'resolution', 'court', 'government'].map((code) => ({ code }));

    const catCounts = catList.map((cat) => {
      const count = inward.filter((r) => r.category === cat.code).length;
      return {
        code: cat.code,
        label: lang === 'gu' ? (cat.nameGu || labelCategory(cat.code)) : (cat.nameEn || labelCategory(cat.code)),
        count
      };
    }).sort((a, b) => b.count - a.count);

    const maxCat = Math.max(1, ...catCounts.map((c) => c.count));

    // Unified recent correspondence rows (real records from inward + outward)
    const recentRows = [
      ...inward.map((r) => ({
        ...r,
        _kind: 'inward',
        _typeLabel: t('nav.inward'),
        _number: r.inwardNumber,
        _date: r.inwardDate,
        _party: r.senderName
      })),
      ...outward.map((r) => ({
        ...r,
        _kind: 'outward',
        _typeLabel: t('nav.outward'),
        _number: r.outwardNumber,
        _date: r.outwardDate,
        _party: r.recipientName,
        category: r.category || 'general',
        priority: r.priority || 'normal'
      }))
    ].sort((a, b) => String(b._date).localeCompare(String(a._date)));

    const shortcuts = [
      { id: 'inward', icon: 'inbox', title: t('nav.inward'), desc: `${allInward.length} ${t('common.records')}` },
      { id: 'pending', icon: 'clock', title: t('nav.pending'), desc: `${allInward.filter((r) => r.status !== 'disposed').length} ${t('common.records')}` },
      { id: 'files', icon: 'folder-kanban', title: t('nav.files'), desc: `${allFiles.length} ${t('common.records')}` },
      { id: 'settings', icon: 'settings', title: t('nav.settings'), desc: t('settings.dbDiagTitle') }
    ].filter((s) => hasPermission(s.id));

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(t('dash.title'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('dash.subtitle'))}</p>
        </div>

        <div class="page-actions">
          <div class="segmented" role="group" aria-label="Date range">
            ${['all', 'today', '7d', '30d', 'custom'].map((p) => `
              <button type="button" class="segmented-btn ${filterState.preset === p ? 'active' : ''}" data-preset="${p}">
                ${escapeHtml(t(`dash.filter.${p}`))}
              </button>
            `).join('')}
          </div>

          ${session?.mode === 'demo' ? `
            <button type="button" class="btn btn-secondary btn-sm" id="btn-reset-demo">
              ${iconSvg('refresh', 15)} ${escapeHtml(t('dash.resetDemo'))}
            </button>
          ` : ''}
        </div>
      </div>

      ${filterState.preset === 'custom' ? `
        <div class="card" style="margin-bottom: 1.15rem;">
          <div class="card-body" style="padding: 0.85rem 1.1rem; display:flex; flex-wrap:wrap; align-items:end; gap:0.75rem;">
            <div class="form-field" style="min-width:160px;">
              <label class="form-label" for="dash-from">${escapeHtml(t('dash.filter.from'))}</label>
              <input type="date" id="dash-from" class="input" value="${escapeHtml(filterState.from)}" />
            </div>
            <div class="form-field" style="min-width:160px;">
              <label class="form-label" for="dash-to">${escapeHtml(t('dash.filter.to'))}</label>
              <input type="date" id="dash-to" class="input" value="${escapeHtml(filterState.to)}" />
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-apply-custom-date">${escapeHtml(t('common.confirm'))}</button>
          </div>
        </div>
      ` : ''}

      <section class="kpi-grid" aria-label="Key Metrics">
        <article class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">${escapeHtml(t('dash.kpi.inward'))}</span>
            <span class="kpi-icon blue">${iconSvg('inbox', 19)}</span>
          </div>
          <div class="kpi-value">${inward.length}</div>
          <div class="kpi-meta">
            <span>${escapeHtml(t('dash.kpi.inwardSub'))}</span>
          </div>
        </article>

        <article class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">${escapeHtml(t('dash.kpi.outward'))}</span>
            <span class="kpi-icon green">${iconSvg('send', 19)}</span>
          </div>
          <div class="kpi-value">${outward.length}</div>
          <div class="kpi-meta">
            <span>${escapeHtml(t('dash.kpi.outwardSub'))}</span>
          </div>
        </article>

        <article class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">${escapeHtml(t('dash.kpi.pending'))}</span>
            <span class="kpi-icon amber">${iconSvg('clock', 19)}</span>
          </div>
          <div class="kpi-value">${pendingInward.length}</div>
          <div class="kpi-meta">
            <span>${escapeHtml(t('dash.kpi.pendingSub'))}</span>
            ${urgentPending > 0 ? `<span class="badge badge-danger">${urgentPending} ${escapeHtml(labelPriority('urgent'))}</span>` : ''}
          </div>
        </article>

        <article class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">${escapeHtml(t('dash.kpi.files'))}</span>
            <span class="kpi-icon indigo">${iconSvg('folder-kanban', 19)}</span>
          </div>
          <div class="kpi-value">${files.length}</div>
          <div class="kpi-meta">
            <span>${escapeHtml(t('dash.kpi.filesSub'))}</span>
          </div>
        </article>
      </section>

      <section class="dashboard-grid">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">${escapeHtml(t('dash.categoryStats'))}</h2>
              <p class="card-subtitle">${escapeHtml(t('dash.categorySub'))}</p>
            </div>
            <span class="badge badge-neutral tabular">${inward.length} ${escapeHtml(t('common.records'))}</span>
          </div>
          <div class="card-body">
            <div class="stat-bars">
              ${catCounts.map((c) => {
                const pct = inward.length ? Math.round((c.count / maxCat) * 100) : 0;
                const share = inward.length ? Math.round((c.count / inward.length) * 100) : 0;
                return `
                  <div class="stat-bar-row">
                    <div class="stat-bar-meta">
                      <span style="font-weight:600;">${escapeHtml(c.label)}</span>
                      <span class="tabular text-secondary"><strong>${c.count}</strong> (${share}%)</span>
                    </div>
                    <div class="stat-bar-track">
                      <div class="stat-bar-fill" style="width:${pct}%;"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">${escapeHtml(t('dash.quickShortcuts'))}</h2>
              <p class="card-subtitle">${escapeHtml(t('dash.quickShortcutsSub'))}</p>
            </div>
          </div>
          <div class="card-body">
            <div class="shortcuts-grid">
              ${shortcuts.map((s) => `
                <button type="button" class="shortcut-card" data-jump-route="${s.id}">
                  <span class="kpi-icon indigo" style="width:36px; height:36px;">${iconSvg(s.icon, 18)}</span>
                  <div style="min-width:0;">
                    <div class="shortcut-title truncate">${escapeHtml(s.title)}</div>
                    <div class="shortcut-desc truncate">${escapeHtml(s.desc)}</div>
                  </div>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      </section>

      ${hasPermission('tasks') ? `<section class="card" style="margin-bottom:1.25rem;"><div class="card-header"><div><h2 class="card-title">${escapeHtml(t('dash.recentTasks'))}</h2><p class="card-subtitle tabular">${taskDonePct}% ${escapeHtml(t('status.completed'))} · ${taskPending} ${escapeHtml(t('status.pending'))}${taskOverdue ? ` · <span class="text-danger">${taskOverdue} ${escapeHtml(t('tsk.overdue'))}</span>` : ''}</p></div><button type="button" class="btn btn-secondary btn-sm" data-jump-route="tasks">${escapeHtml(t('dash.viewAllTasks'))}</button></div><div class="card-body" style="display:grid; gap:0.5rem;">${recentTasks.length ? recentTasks.map((tk) => `<div class="search-result-item"><div><div style="font-weight:600; font-size:0.86rem; ${tk.status === 'completed' ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(tk.title)}</div><div class="text-muted tabular" style="font-size:0.75rem;">${escapeHtml(formatDate(tk.dueDate, lang))} · ${escapeHtml(tk.assignedUserName || '')}</div></div><span class="badge ${isTaskOverdue(tk) ? 'badge-danger' : (tk.status === 'completed' ? 'badge-success' : 'badge-warning')}">${escapeHtml(isTaskOverdue(tk) ? t('tsk.overdue') : labelStatus(tk.status))}</span></div>`).join('') : '<p class="text-muted" style="font-size:0.85rem;">No tasks scheduled yet.</p>'}</div></section>` : ''}

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${escapeHtml(t('dash.recentTitle'))}</h2>
            <p class="card-subtitle">${escapeHtml(t('dash.recentSub'))}</p>
          </div>
        </div>
        <div id="dash-recent-table"></div>
      </section>
    `;

    // Bind Date Presets
    container.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.preset;
        filterState.preset = preset;
        if (preset !== 'custom') {
          const range = getPresetRange(preset);
          filterState.from = range.from;
          filterState.to = range.to;
        }
        loadAndRender();
      });
    });

    container.querySelector('#btn-apply-custom-date')?.addEventListener('click', () => {
      filterState.from = container.querySelector('#dash-from').value;
      filterState.to = container.querySelector('#dash-to').value;
      loadAndRender();
    });

    // Bind Shortcuts
    container.querySelectorAll('[data-jump-route]').forEach((btn) => {
      btn.addEventListener('click', () => router.navigate(btn.dataset.jumpRoute));
    });

    // Bind Demo Reset
    container.querySelector('#btn-reset-demo')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: t('dash.resetDemo'),
        message: t('dash.resetDemoConfirm'),
        confirmLabel: t('common.reset'),
        danger: true
      });
      if (!ok) return;
      await ensureDemoSeeded(true);
      await refreshNavCounts();
      showToast(t('dash.demoResetSuccess'), { type: 'success' });
      loadAndRender();
    });

    // Mount Recent Correspondence Reusable DataTable
    const tableHost = container.querySelector('#dash-recent-table');
    mountDataTable(tableHost, {
      rows: recentRows,
      pageSize: 6,
      searchFields: ['_number', 'subject', '_party', 'fileNumber', 'branch'],
      defaultSort: { key: '_date', dir: 'desc' },
      filters: [
        {
          key: '_kind',
          label: t('field.type'),
          allLabel: t('field.type'),
          options: [
            { value: 'inward', label: t('nav.inward') },
            { value: 'outward', label: t('nav.outward') }
          ]
        },
        {
          key: 'status',
          label: t('field.status'),
          allLabel: t('common.allStatuses'),
          options: [
            { value: 'registered', label: labelStatus('registered') },
            { value: 'forwarded', label: labelStatus('forwarded') },
            { value: 'received', label: labelStatus('received') },
            { value: 'in_process', label: labelStatus('in_process') },
            { value: 'disposed', label: labelStatus('disposed') },
            { value: 'dispatched', label: labelStatus('dispatched') }
          ]
        }
      ],
      columns: [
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
          render: (r) => `<span class="badge ${r._kind === 'inward' ? 'badge-info' : 'badge-success'}">${escapeHtml(r._typeLabel)}</span>`
        },
        {
          key: 'subject',
          label: t('field.subject'),
          render: (r) => `
            <div style="font-weight:600; max-width:340px;">${escapeHtml(r.subject)}</div>
            <div class="text-muted" style="font-size:0.78rem;">${escapeHtml(r._party)}</div>
          `
        },
        {
          key: 'status',
          label: t('field.status'),
          sortable: true,
          render: (r) => `<span class="badge ${statusBadgeClass(r.status)}">${escapeHtml(labelStatus(r.status))}</span>`
        },
        {
          key: 'actions',
          label: t('field.actions'),
          isAction: true,
          render: (r) => `<button type="button" class="btn btn-secondary btn-sm" data-action="view" data-id="${escapeHtml(r.id)}">${iconSvg('eye', 14)} ${escapeHtml(t('common.view'))}</button>`
        }
      ],
      onRowAction: (action, row) => {
        if (action === 'view') openCorrespondenceDetailModal(row);
      }
    });
  }

  await loadAndRender();
}
