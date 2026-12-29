/**
 * Phase 1 Module Registry:
 * - Dashboard (full Phase 1 live analytics & recent activity)
 * - Settings & Diagnostics (full Phase 1 persistence + IndexedDB CRUD self-test)
 * - Phase 2/3 Register Routes (transparent live IndexedDB explorer using reusable
 *   DataTable & Detail Modal so every navigation item works cleanly without fake actions)
 */
import { dbService, STORES } from '../services/db.js';
import { hasPermission } from '../services/authService.js';
import { logActivity } from '../services/activityService.js';
import { state } from '../core/state.js';
import { getLang, labelCategory, labelPriority, labelRole, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate } from '../utils/date.js';
import { iconSvg } from '../components/icons.js';
import { mountDataTable } from '../components/dataTable.js';
import { renderField, validateForm } from '../components/formFields.js';
import { showToast } from '../components/toast.js';
import { accessDeniedHtml, loadingStateHtml } from '../components/stateViews.js';
import { openCorrespondenceDetailModal, renderDashboard } from './dashboard.js';

async function renderSettingsView(container) {
  container.innerHTML = loadingStateHtml();
  const office = state.get('officeSettings');
  const dbInfo = dbService.getInfo();

  const counts = {};
  for (const storeName of dbInfo.stores) {
    counts[storeName] = await dbService.count(storeName);
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">${escapeHtml(t('settings.title'))}</h1>
        <p class="page-subtitle">${escapeHtml(t('settings.subtitle'))}</p>
      </div>
    </div>

    <div class="dashboard-grid">
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${escapeHtml(t('settings.officeSection'))}</h2>
          </div>
        </div>
        <div class="card-body">
          <form id="foundation-settings-form" class="form-grid" novalidate>
            ${renderField({
              name: 'officeNameEn',
              label: t('settings.officeNameEn'),
              value: office.officeNameEn || '',
              required: true,
              fullWidth: true
            })}
            ${renderField({
              name: 'officeNameGu',
              label: t('settings.officeNameGu'),
              value: office.officeNameGu || '',
              required: true,
              fullWidth: true
            })}
            ${renderField({
              name: 'lang',
              label: t('settings.defaultLang'),
              type: 'select',
              value: getLang(),
              options: [
                { value: 'en', label: 'English' },
                { value: 'gu', label: 'ગુજરાતી (Gujarati)' }
              ]
            })}
            ${renderField({
              name: 'theme',
              label: t('settings.theme'),
              type: 'select',
              value: state.get('theme'),
              options: [
                { value: 'light', label: t('header.themeLight') },
                { value: 'dark', label: t('header.themeDark') }
              ]
            })}
            ${renderField({
              name: 'sessionTimeoutMinutes',
              label: t('settings.sessionTimeout'),
              type: 'number',
              value: office.sessionTimeoutMinutes || 120,
              min: 15,
              max: 720,
              required: true
            })}
            <div class="form-field full" style="display:flex; justify-content:flex-end; margin-top:0.35rem;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t('common.save'))}</button>
            </div>
          </form>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${escapeHtml(t('settings.dbDiagTitle'))}</h2>
            <p class="card-subtitle">${escapeHtml(t('settings.dbDiagSub'))}</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-run-selftest">
            ${iconSvg('check-circle', 15)} ${escapeHtml(t('settings.runSelfTest'))}
          </button>
        </div>
        <div class="card-body">
          <div class="kv-grid" style="margin-bottom: 1rem;">
            <div class="kv-item">
              <span class="kv-label">${escapeHtml(t('settings.activeNamespace'))}</span>
              <span class="kv-value mono"><strong>${escapeHtml(dbInfo.dbName)}</strong></span>
            </div>
            <div class="kv-item">
              <span class="kv-label">${escapeHtml(t('settings.schemaVersion'))}</span>
              <span class="kv-value tabular">v${dbInfo.version} (${dbInfo.stores.length} stores)</span>
            </div>
          </div>

          <div id="selftest-output" style="margin-bottom: 1rem;"></div>

          <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap:0.5rem;">
            ${dbInfo.stores.map((s) => `
              <div style="padding:0.55rem 0.7rem; border:1px solid var(--border-subtle); border-radius:var(--radius-sm); background:var(--bg-subtle); display:flex; justify-content:space-between; align-items:center;">
                <span class="mono" style="font-size:0.75rem;">${escapeHtml(s)}</span>
                <span class="badge badge-brand tabular">${counts[s]}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </section>
    </div>
  `;

  const form = container.querySelector('#foundation-settings-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const check = validateForm(form, {
      sessionTimeoutMinutes: { min: 15, max: 720 }
    });
    if (!check.valid) return;

    const payload = {
      officeNameEn: check.data.officeNameEn,
      officeNameGu: check.data.officeNameGu,
      sessionTimeoutMinutes: Number(check.data.sessionTimeoutMinutes) || 120
    };

    try {
      const existing = await dbService.findOneByIndex(STORES.SETTINGS, 'key', 'officeProfile');
      await dbService.put(STORES.SETTINGS, {
        id: existing?.id || 'set_office_profile',
        key: 'officeProfile',
        value: payload
      });
      state.setOfficeSettings(payload);
      state.set('lang', check.data.lang);
      state.set('theme', check.data.theme);
      await logActivity({
        action: 'SETTINGS_UPDATED',
        entityType: 'settings',
        entityId: 'officeProfile',
        summary: `Updated office settings (${payload.officeNameEn})`
      });
      showToast(t('settings.saved'), { type: 'success' });
    } catch (err) {
      showToast(err.message, { type: 'error' });
    }
  });

  container.querySelector('#btn-run-selftest')?.addEventListener('click', async () => {
    const out = container.querySelector('#selftest-output');
    try {
      const res = await dbService.runSelfTest();
      out.innerHTML = `
        <div class="callout ${res.passed ? 'success' : 'warning'}">
          <span>${iconSvg(res.passed ? 'check-circle' : 'alert-triangle', 18)}</span>
          <div>
            <div style="font-weight:700;">${escapeHtml(res.passed ? t('settings.selfTestPass') : t('settings.selfTestFail'))}</div>
            <div class="mono" style="font-size:0.76rem; margin-top:0.25rem;">
              ${res.checks.map((c) => `${c.step}: ${c.ok ? 'PASS' : 'FAIL'}`).join(' · ')}
            </div>
          </div>
        </div>
      `;
      showToast(res.passed ? t('settings.selfTestPass') : t('settings.selfTestFail'), {
        type: res.passed ? 'success' : 'error'
      });
    } catch (err) {
      showToast(err.message, { type: 'error' });
    }
  });
}

async function renderRegisterExplorer(container, route) {
  container.innerHTML = loadingStateHtml();
  const lang = getLang();

  const CONFIG_MAP = {
    inward: { phase: 2, store: STORES.INWARD, load: () => dbService.getAll(STORES.INWARD) },
    worksheets: { phase: 2, store: STORES.WORKSHEETS, load: () => dbService.getAll(STORES.WORKSHEETS) },
    outward: { phase: 2, store: STORES.OUTWARD, load: () => dbService.getAll(STORES.OUTWARD) },
    pending: {
      phase: 2,
      store: STORES.INWARD,
      load: async () => (await dbService.getAll(STORES.INWARD)).filter((r) => r.status !== 'disposed')
    },
    master: {
      phase: 2,
      store: 'inward + worksheets + outward',
      load: async () => {
        const [i, w, o] = await Promise.all([
          dbService.getAll(STORES.INWARD),
          dbService.getAll(STORES.WORKSHEETS),
          dbService.getAll(STORES.OUTWARD)
        ]);
        return [
          ...i.map((r) => ({ ...r, _kind: 'inward', _number: r.inwardNumber, _date: r.inwardDate, _party: r.senderName })),
          ...w.map((r) => ({ ...r, _kind: 'worksheets', _number: r.worksheetNumber, _date: r.worksheetDate, _party: r.branch })),
          ...o.map((r) => ({ ...r, _kind: 'outward', _number: r.outwardNumber, _date: r.outwardDate, _party: r.recipientName }))
        ];
      }
    },
    files: { phase: 2, store: STORES.FILES, load: () => dbService.getAll(STORES.FILES) },
    tasks: { phase: 3, store: STORES.TASKS, load: () => dbService.getAll(STORES.TASKS) },
    users: { phase: 3, store: STORES.USERS, load: () => dbService.getAll(STORES.USERS) },
    analytics: { phase: 3, store: STORES.ACTIVITY_LOGS, load: () => dbService.getAll(STORES.ACTIVITY_LOGS) },
    print: { phase: 3, store: STORES.INWARD, load: () => dbService.getAll(STORES.INWARD) },
    backup: { phase: 3, store: STORES.ACTIVITY_LOGS, load: () => dbService.getAll(STORES.ACTIVITY_LOGS) }
  };

  const cfg = CONFIG_MAP[route] || CONFIG_MAP.inward;
  const rows = await cfg.load();

  // Build normalized table columns per route
  let columns;
  if (route === 'users') {
    columns = [
      { key: 'username', label: t('field.username'), sortable: true, render: (r) => `<span class="mono"><strong>${escapeHtml(r.username)}</strong></span>` },
      { key: 'name', label: t('profile.fullName'), sortable: true, render: (r) => escapeHtml(lang === 'gu' ? (r.nameGu || r.name) : r.name) },
      { key: 'branch', label: t('field.branch'), render: (r) => escapeHtml(r.branch || '—') },
      { key: 'role', label: t('field.role'), render: (r) => `<span class="badge badge-info">${escapeHtml(labelRole(r.role))}</span>` },
      { key: 'status', label: t('field.status'), render: (r) => `<span class="badge ${r.status === 'active' ? 'badge-success' : 'badge-danger'}">${escapeHtml(labelStatus(r.status || 'active'))}</span>` }
    ];
  } else if (route === 'tasks') {
    columns = [
      { key: 'title', label: t('field.subject'), sortable: true, render: (r) => `<strong>${escapeHtml(r.title)}</strong>` },
      { key: 'assignedUserName', label: t('field.assignee'), render: (r) => escapeHtml(r.assignedUserName || '—') },
      { key: 'dueDate', label: t('field.dueDate'), sortable: true, render: (r) => `<span class="tabular">${escapeHtml(formatDate(r.dueDate, lang))}</span>` },
      { key: 'priority', label: t('field.priority'), render: (r) => `<span class="badge badge-warning">${escapeHtml(labelPriority(r.priority))}</span>` },
      { key: 'status', label: t('field.status'), render: (r) => `<span class="badge badge-info">${escapeHtml(labelStatus(r.status))}</span>` },
      { key: 'actions', label: t('field.actions'), isAction: true, render: (r) => `<button type="button" class="btn btn-secondary btn-sm" data-action="view" data-id="${escapeHtml(r.id)}">${iconSvg('eye', 14)} ${escapeHtml(t('common.view'))}</button>` }
    ];
  } else if (route === 'analytics' || route === 'backup') {
    columns = [
      { key: 'createdAt', label: t('field.date'), sortable: true, render: (r) => `<span class="tabular">${escapeHtml(formatDate(r.createdAt, lang))}</span>` },
      { key: 'action', label: t('field.type'), render: (r) => `<span class="badge badge-brand mono">${escapeHtml(r.action)}</span>` },
      { key: 'summary', label: t('field.subject'), render: (r) => escapeHtml(r.summary || r.entityType) },
      { key: 'actorName', label: t('field.assignee'), render: (r) => escapeHtml(r.actorName || 'System') }
    ];
  } else {
    columns = [
      {
        key: '_num',
        label: t('field.number'),
        sortable: true,
        render: (r) => `<span class="mono" style="font-weight:700;">${escapeHtml(r._number || r.inwardNumber || r.outwardNumber || r.worksheetNumber || r.fileNumber || r.id)}</span>`
      },
      {
        key: '_dt',
        label: t('field.date'),
        sortable: true,
        render: (r) => `<span class="tabular">${escapeHtml(formatDate(r._date || r.inwardDate || r.outwardDate || r.worksheetDate || r.openingDate || r.createdAt, lang))}</span>`
      },
      {
        key: 'subject',
        label: t('field.subject'),
        render: (r) => `
          <div style="font-weight:600; max-width:340px;">${escapeHtml(r.subject || '—')}</div>
          <div class="text-muted" style="font-size:0.78rem;">${escapeHtml(r._party || r.senderName || r.recipientName || r.branch || '')}</div>
        `
      },
      {
        key: 'category',
        label: t('field.category'),
        render: (r) => escapeHtml(r.category ? labelCategory(r.category) : '—')
      },
      {
        key: 'status',
        label: t('field.status'),
        sortable: true,
        render: (r) => `<span class="badge badge-info">${escapeHtml(labelStatus(r.status || 'open'))}</span>`
      },
      {
        key: 'actions',
        label: t('field.actions'),
        isAction: true,
        render: (r) => `<button type="button" class="btn btn-secondary btn-sm" data-action="view" data-id="${escapeHtml(r.id)}">${iconSvg('eye', 14)} ${escapeHtml(t('common.view'))}</button>`
      }
    ];
  }

  const normalizedRows = rows.map((r) => ({
    ...r,
    _num: r._number || r.inwardNumber || r.outwardNumber || r.worksheetNumber || r.fileNumber || r.username || r.id,
    _dt: r._date || r.inwardDate || r.outwardDate || r.worksheetDate || r.openingDate || r.dueDate || r.createdAt || ''
  }));

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">${escapeHtml(t(`nav.${route}`, route))}</h1>
        <p class="page-subtitle">${escapeHtml(t('explorer.dbStore'))}: <span class="mono">${escapeHtml(cfg.store)}</span> · <strong>${rows.length}</strong> ${escapeHtml(t('common.records'))}</p>
      </div>
      <span class="badge badge-brand">Phase ${cfg.phase}</span>
    </div>

    <div class="callout info" style="margin-bottom: 1.15rem;">
      <span style="flex-shrink:0; margin-top:2px;">${iconSvg('info', 18)}</span>
      <span>${escapeHtml(cfg.phase === 2 ? t('explorer.phase2Notice') : t('explorer.phase3Notice'))}</span>
    </div>

    <section class="card">
      <div id="explorer-table-host"></div>
    </section>
  `;

  mountDataTable(container.querySelector('#explorer-table-host'), {
    rows: normalizedRows,
    columns,
    pageSize: 8,
    defaultSort: { key: '_dt', dir: 'desc' },
    searchFields: ['_num', 'subject', 'title', 'senderName', 'recipientName', 'branch', 'fileNumber', 'username', 'name', 'summary'],
    onRowAction: (action, row) => {
      if (action === 'view') openCorrespondenceDetailModal(row);
    }
  });
}

export async function renderActiveRoute(container, route) {
  if (!hasPermission(route)) {
    container.innerHTML = accessDeniedHtml();
    return;
  }

  if (route === 'dashboard') {
    await renderDashboard(container);
    return;
  }

  if (route === 'settings') {
    await renderSettingsView(container);
    return;
  }

  await renderRegisterExplorer(container, route);
}
