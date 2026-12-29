/**
 * Phase 3 — Complete Task Manager Module
 */
import { dbService, STORES } from '../services/db.js';
import {
  REPEAT_FREQUENCIES, TASK_PRIORITIES, TASK_STATUSES,
  addTaskCategory, clearCompletedTasks, completeTask, createTask, deleteTask,
  deleteTaskCategory, disableTaskRecurring, exportTasksBackup, getTaskCategories,
  isTaskOverdue, listTasksCloudBackups, restoreTasksBackup, updateTask, uploadTasksCloudBackup
} from '../services/taskService.js';
import { state } from '../core/state.js';
import { getLang, labelPriority, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, formatDateTime, toISODate } from '../utils/date.js';
import { renderDonutChartSvg, renderHorizontalBarChart } from '../utils/charts.js';
import { iconSvg } from '../components/icons.js';
import { mountDataTable } from '../components/dataTable.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { renderField, validateForm } from '../components/formFields.js';
import { showToast } from '../components/toast.js';
import { loadingStateHtml } from '../components/stateViews.js';

function prioBadge(p) {
  if (p === 'urgent') return 'badge-danger';
  if (p === 'high') return 'badge-warning';
  if (p === 'medium') return 'badge-info';
  return 'badge-neutral';
}

export async function openTaskDetailModal(task, { onChanged } = {}) {
  if (!task) return;
  const lang = getLang();
  const overdue = isTaskOverdue(task);
  const body = `
    <div class="kv-grid">
      <div class="kv-item full"><span class="kv-label">${escapeHtml(t('tsk.fieldTitle'))}</span><span class="kv-value"><strong>${escapeHtml(task.title)}</strong></span></div>
      <div class="kv-item"><span class="kv-label">${escapeHtml(t('field.category'))}</span><span class="kv-value">${escapeHtml(task.category || 'Office Work')}</span></div>
      <div class="kv-item"><span class="kv-label">${escapeHtml(t('field.priority'))}</span><span class="kv-value"><span class="badge ${prioBadge(task.priority)}">${escapeHtml(labelPriority(task.priority))}</span></span></div>
      <div class="kv-item"><span class="kv-label">${escapeHtml(t('field.dueDate'))}</span><span class="kv-value tabular">${escapeHtml(formatDate(task.dueDate, lang))} ${escapeHtml(task.dueTime || '')} ${overdue ? `<span class="badge badge-danger">${escapeHtml(t('tsk.overdue'))}</span>` : ''}</span></div>
      <div class="kv-item"><span class="kv-label">${escapeHtml(t('field.status'))}</span><span class="kv-value"><span class="badge ${task.status === 'completed' ? 'badge-success' : 'badge-warning'}">${escapeHtml(labelStatus(task.status))}</span></span></div>
      <div class="kv-item"><span class="kv-label">${escapeHtml(t('field.assignee'))}</span><span class="kv-value">${escapeHtml(task.assignedUserName || '—')}</span></div>
      <div class="kv-item"><span class="kv-label">${escapeHtml(t('tsk.repeat'))}</span><span class="kv-value">${escapeHtml(t(`tsk.freq.${task.repeatFrequency || 'none'}`))}</span></div>
      <div class="kv-item"><span class="kv-label">${escapeHtml(t('tsk.createdAt'))}</span><span class="kv-value tabular">${escapeHtml(formatDateTime(task.createdAt, lang))}</span></div>
      ${task.reminderNote ? `<div class="kv-item full"><span class="kv-label">${escapeHtml(t('tsk.reminderNote'))}</span><span class="kv-value">${escapeHtml(task.reminderNote)}</span></div>` : ''}
      ${task.description ? `<div class="kv-item full"><span class="kv-label">${escapeHtml(t('tsk.description'))}</span><span class="kv-value">${escapeHtml(task.description)}</span></div>` : ''}
    </div>
  `;
  const canDisableRepeat = task.repeatFrequency && task.repeatFrequency !== 'none';
  const footer = `
    ${canDisableRepeat ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-tsk-stop-repeat">${escapeHtml(t('tsk.disableRepeat'))}</button>` : ''}
    ${task.status !== 'completed' ? `<button type="button" class="btn btn-primary btn-sm" id="btn-tsk-complete">${iconSvg('check', 14)} ${escapeHtml(t('tsk.markComplete'))}</button>` : ''}
    <button type="button" class="btn btn-secondary" data-close-tsk>${escapeHtml(t('common.close'))}</button>
  `;
  openModal({
    title: t('tsk.detailTitle'), size: 'md', body, footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-tsk]').addEventListener('click', close);
      dialog.querySelector('#btn-tsk-stop-repeat')?.addEventListener('click', async () => {
        await disableTaskRecurring(task.id); showToast(t('tsk.repeatDisabled'), { type: 'info' }); close();
        if (typeof onChanged === 'function') onChanged();
      });
      dialog.querySelector('#btn-tsk-complete')?.addEventListener('click', async () => {
        const res = await completeTask(task.id);
        showToast(res.nextTask ? `${t('tsk.completed')} (${t('tsk.nextCreated')}: ${res.nextTask.dueDate})` : t('tsk.completed'), { type: 'success' });
        close(); if (typeof onChanged === 'function') onChanged();
      });
    }
  });
}

export async function openTaskFormModal(existing = null, { onSaved } = {}) {
  const isEdit = Boolean(existing);
  const session = state.get('session');
  const [users, cats] = await Promise.all([dbService.getAll(STORES.USERS), getTaskCategories()]);
  const activeUsers = users.filter((u) => u.status !== 'disabled');
  const catOptions = cats.map((c) => ({ value: c.nameEn, label: getLang() === 'gu' ? (c.nameGu || c.nameEn) : c.nameEn }));

  const body = `
    <form id="task-form" class="form-grid" novalidate>
      ${renderField({ name: 'title', label: t('tsk.fieldTitle'), value: isEdit ? existing.title : '', required: true, fullWidth: true })}
      ${renderField({ name: 'description', label: t('tsk.description'), type: 'textarea', value: isEdit ? (existing.description || '') : '', fullWidth: true })}
      ${renderField({ name: 'category', label: t('field.category'), type: 'select', value: isEdit ? (existing.category || 'Office Work') : (catOptions[0]?.value || 'Office Work'), options: catOptions })}
      ${renderField({ name: 'priority', label: t('field.priority'), type: 'select', value: isEdit ? (existing.priority || 'medium') : 'medium', options: TASK_PRIORITIES.map((p) => ({ value: p, label: labelPriority(p) })) })}
      ${renderField({ name: 'dueDate', label: t('field.dueDate'), type: 'date', value: isEdit ? (existing.dueDate || '') : toISODate(new Date()) })}
      ${renderField({ name: 'dueTime', label: t('tsk.dueTime'), type: 'time', value: isEdit ? (existing.dueTime || '') : '17:00' })}
      ${renderField({ name: 'assignedUserId', label: t('field.assignee'), type: 'select', value: isEdit ? (existing.assignedUserId || '') : (session?.user?.id || ''), options: activeUsers.map((u) => ({ value: u.id, label: `${u.name} (${u.branch || u.role})` })) })}
      ${renderField({ name: 'repeatFrequency', label: t('tsk.repeat'), type: 'select', value: isEdit ? (existing.repeatFrequency || 'none') : 'none', options: REPEAT_FREQUENCIES.map((f) => ({ value: f, label: t(`tsk.freq.${f}`) })) })}
      ${renderField({ name: 'status', label: t('field.status'), type: 'select', value: isEdit ? (existing.status || 'pending') : 'pending', options: TASK_STATUSES.map((s) => ({ value: s, label: labelStatus(s) })) })}
      ${renderField({ name: 'reminderNote', label: t('tsk.reminderNote'), value: isEdit ? (existing.reminderNote || '') : '', placeholder: 'e.g. Call branch clerk 1 hour before deadline' })}
      <div id="task-form-error" class="form-error form-field full"></div>
    </form>
  `;
  const footer = `<button type="button" class="btn btn-secondary" data-close-tf>${escapeHtml(t('common.cancel'))}</button><button type="submit" form="task-form" class="btn btn-primary">${iconSvg('check', 16)} ${escapeHtml(t('common.save'))}</button>`;
  openModal({
    title: isEdit ? t('tsk.editTitle') : t('tsk.createTitle'), size: 'lg', body, footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-tf]').addEventListener('click', close);
      const form = dialog.querySelector('#task-form');
      const errBox = dialog.querySelector('#task-form-error');
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); errBox.textContent = '';
        const check = validateForm(form, { title: { required: true } });
        if (!check.valid) return;
        try {
          if (isEdit) { await updateTask(existing.id, check.data); showToast(t('common.updated'), { type: 'success' }); }
          else { await createTask(check.data); showToast(t('common.saved'), { type: 'success' }); }
          close(); if (typeof onSaved === 'function') onSaved();
        } catch (err) { errBox.textContent = err.message; showToast(err.message, { type: 'error' }); }
      });
    }
  });
}

function buildCalendarHtml(year, monthIdx, tasks, lang) {
  const firstDay = new Date(year, monthIdx, 1);
  const startDow = firstDay.getDay();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const todayIso = toISODate(new Date());
  const monthLabel = new Intl.DateTimeFormat(lang === 'gu' ? 'gu-IN' : 'en-IN', { month: 'long', year: 'numeric' }).format(firstDay);
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push('<div class="cal-cell cal-empty"></div>');
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayTasks = tasks.filter((tk) => tk.dueDate === iso);
    const pills = dayTasks.slice(0, 3).map((tk) => {
      const cls = tk.status === 'completed' ? 'done' : (isTaskOverdue(tk) ? 'overdue' : (tk.priority === 'urgent' ? 'urgent' : 'normal'));
      return `<button type="button" class="cal-task-pill ${cls}" data-cal-task-id="${escapeHtml(tk.id)}" title="${escapeHtml(tk.title)}">${escapeHtml(tk.title)}</button>`;
    }).join('');
    const extra = dayTasks.length > 3 ? `<div class="text-muted" style="font-size:0.68rem;">+${dayTasks.length - 3} more</div>` : '';
    cells.push(`<div class="cal-cell ${iso === todayIso ? 'cal-today' : ''}"><div class="cal-day-num">${day}</div><div class="cal-pills">${pills}${extra}</div></div>`);
  }
  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${escapeHtml(monthLabel)}</h3>
        <div style="display:flex; gap:0.4rem;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-cal-prev">←</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-cal-today">${escapeHtml(t('dash.filter.today'))}</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-cal-next">→</button>
        </div>
      </div>
      <div class="card-body" style="padding:0.75rem;">
        <div class="cal-grid-wrap">
          <div class="cal-grid cal-weekdays">${dayNames.map((d) => `<div class="cal-weekday">${d}</div>`).join('')}</div>
          <div class="cal-grid">${cells.join('')}</div>
        </div>
      </div>
    </div>
  `;
}

export async function renderTasksModule(container) {
  container.innerHTML = loadingStateHtml();
  let activeTab = 'my';
  let calYear = new Date().getFullYear(), calMonth = new Date().getMonth();

  async function loadAndRender() {
    const lang = getLang();
    const myId = state.get('session')?.user?.id || '';
    const [allTasks, cats] = await Promise.all([dbService.getAll(STORES.TASKS), getTaskCategories()]);
    const total = allTasks.length;
    const completed = allTasks.filter((tk) => tk.status === 'completed').length;
    const pending = total - completed;
    const overdueCount = allTasks.filter(isTaskOverdue).length;
    const completionPct = total ? Math.round((completed / total) * 100) : 0;
    const prioCounts = TASK_PRIORITIES.map((p) => ({
      label: labelPriority(p),
      value: allTasks.filter((tk) => tk.priority === p).length,
      color: p === 'urgent' ? 'var(--danger-600)' : (p === 'high' ? 'var(--accent-500)' : 'var(--brand-700)')
    }));
    const displayed = activeTab === 'my' ? allTasks.filter((tk) => tk.assignedUserId === myId) : allTasks;

    let tabContent = '';
    if (activeTab === 'my' || activeTab === 'all') {
      tabContent = `
        <div class="dashboard-grid" style="margin-bottom:1.15rem;">
          <section class="card"><div class="card-header"><h3 class="card-title">${escapeHtml(t('tsk.priorityAnalysis'))}</h3></div><div class="card-body">${renderHorizontalBarChart(prioCounts)}</div></section>
          <section class="card"><div class="card-header"><h3 class="card-title">${escapeHtml(t('tsk.completionRate'))}</h3></div><div class="card-body" style="display:flex; align-items:center; justify-content:space-around; flex-wrap:wrap; gap:1rem;">${renderDonutChartSvg(completionPct, { label: t('status.completed') })}<div style="display:grid; gap:0.45rem; font-size:0.86rem;"><div><strong>${completed}</strong> / ${total} ${escapeHtml(t('status.completed'))}</div><div><strong>${pending}</strong> ${escapeHtml(t('status.pending'))}</div><div class="${overdueCount ? 'text-danger' : 'text-muted'}"><strong>${overdueCount}</strong> ${escapeHtml(t('tsk.overdue'))}</div></div></div></section>
        </div>
        <section class="card"><div id="tasks-table-host"></div></section>
      `;
    } else if (activeTab === 'calendar') {
      tabContent = buildCalendarHtml(calYear, calMonth, allTasks, lang);
    } else {
      tabContent = `
        <div class="dashboard-grid">
          <section class="card">
            <div class="card-header"><h3 class="card-title">${escapeHtml(t('tsk.manageCategories'))}</h3></div>
            <div class="card-body">
              <form id="task-cat-form" style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom:1rem;">
                <input type="text" name="nameEn" class="input" style="flex:1 1 150px;" placeholder="Category (English)" required />
                <input type="text" name="nameGu" class="input" style="flex:1 1 150px;" placeholder="ગુજરાતી નામ (વૈકલ્પિક)" />
                <button type="submit" class="btn btn-primary btn-sm">${iconSvg('plus', 14)} ${escapeHtml(t('common.add'))}</button>
              </form>
              <div style="display:grid; gap:0.45rem;">
                ${cats.map((c) => `<div class="search-result-item"><div><strong>${escapeHtml(c.nameEn)}</strong>${c.nameGu && c.nameGu !== c.nameEn ? `<span class="text-muted"> · ${escapeHtml(c.nameGu)}</span>` : ''}</div><button type="button" class="btn btn-ghost btn-sm text-danger" data-del-tcat="${escapeHtml(c.id)}">${iconSvg('trash', 14)}</button></div>`).join('')}
              </div>
            </div>
          </section>
          <section class="card">
            <div class="card-header"><div><h3 class="card-title">${escapeHtml(t('tsk.backupTitle'))}</h3><p class="card-subtitle">${escapeHtml(t('tsk.backupSub'))}</p></div></div>
            <div class="card-body" style="display:grid; gap:0.85rem;">
              <div style="display:flex; flex-wrap:wrap; gap:0.5rem;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-tsk-export">${iconSvg('download', 15)} ${escapeHtml(t('tsk.downloadBackup'))}</button>
                <label class="btn btn-secondary btn-sm" style="cursor:pointer;">${iconSvg('upload', 15)} ${escapeHtml(t('tsk.restoreBackup'))}<input type="file" id="inp-tsk-restore" accept=".json,application/json" style="display:none;" /></label>
              </div>
              <div style="padding-top:0.75rem; border-top:1px solid var(--border-subtle); display:flex; flex-wrap:wrap; gap:0.5rem;">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-tsk-cloud-up">${iconSvg('cloud', 15)} ${escapeHtml(t('tsk.cloudBackup'))}</button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-tsk-cloud-down">${iconSvg('download', 15)} ${escapeHtml(t('tsk.cloudRestore'))}</button>
              </div>
              <div id="tsk-cloud-status" class="form-hint"></div>
              <div style="padding-top:0.75rem; border-top:1px solid var(--border-subtle);">
                <button type="button" class="btn btn-danger btn-sm" id="btn-tsk-clear-done">${iconSvg('trash', 14)} ${escapeHtml(t('tsk.clearCompleted'))} (${completed})</button>
              </div>
            </div>
          </section>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="page-header">
        <div><h1 class="page-title">${escapeHtml(t('tsk.title'))}</h1><p class="page-subtitle">${escapeHtml(t('tsk.subtitle'))}</p></div>
        <div class="page-actions"><button type="button" class="btn btn-primary" id="btn-new-task">${iconSvg('plus', 16)} ${escapeHtml(t('tsk.newBtn'))}</button></div>
      </div>
      <section class="kpi-grid">
        <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('tsk.kpi.total'))}</span><span class="kpi-icon indigo">${iconSvg('check-square', 18)}</span></div><div class="kpi-value">${total}</div></article>
        <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('status.pending'))}</span><span class="kpi-icon amber">${iconSvg('clock', 18)}</span></div><div class="kpi-value">${pending}</div></article>
        <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('tsk.overdue'))}</span><span class="kpi-icon red">${iconSvg('alert-triangle', 18)}</span></div><div class="kpi-value">${overdueCount}</div></article>
        <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('tsk.completionRate'))}</span><span class="kpi-icon green">${iconSvg('check-circle', 18)}</span></div><div class="kpi-value">${completionPct}%</div></article>
      </section>
      <div class="tabs-bar" style="margin-bottom:1rem;">
        <button type="button" class="tab-pill ${activeTab === 'my' ? 'active' : ''}" data-ttab="my">${escapeHtml(t('tsk.tabMy'))}</button>
        <button type="button" class="tab-pill ${activeTab === 'all' ? 'active' : ''}" data-ttab="all">${escapeHtml(t('tsk.tabAll'))}</button>
        <button type="button" class="tab-pill ${activeTab === 'calendar' ? 'active' : ''}" data-ttab="calendar">${iconSvg('calendar', 14)} ${escapeHtml(t('tsk.tabCalendar'))}</button>
        <button type="button" class="tab-pill ${activeTab === 'manage' ? 'active' : ''}" data-ttab="manage">${iconSvg('sliders', 14)} ${escapeHtml(t('tsk.tabManage'))}</button>
      </div>
      ${tabContent}
    `;

    container.querySelector('#btn-new-task')?.addEventListener('click', () => openTaskFormModal(null, { onSaved: loadAndRender }));
    container.querySelectorAll('[data-ttab]').forEach((btn) => btn.addEventListener('click', () => { activeTab = btn.dataset.ttab; loadAndRender(); }));

    if (activeTab === 'my' || activeTab === 'all') {
      const catNames = [...new Set([...cats.map((c) => c.nameEn), ...allTasks.map((tk) => tk.category).filter(Boolean)])];
      mountDataTable(container.querySelector('#tasks-table-host'), {
        rows: displayed.map((tk) => ({ ...tk, _overdueTag: isTaskOverdue(tk) ? 'overdue' : 'ok' })),
        pageSize: 8, defaultSort: { key: 'dueDate', dir: 'asc' },
        searchFields: ['title', 'description', 'category', 'assignedUserName', 'reminderNote'],
        filters: [
          { key: 'category', label: t('field.category'), allLabel: t('common.allCategories'), options: catNames.map((n) => ({ value: n, label: n })) },
          { key: 'priority', label: t('field.priority'), allLabel: t('common.allPriorities'), options: TASK_PRIORITIES.map((p) => ({ value: p, label: labelPriority(p) })) },
          { key: 'status', label: t('field.status'), allLabel: t('common.allStatuses'), options: TASK_STATUSES.map((s) => ({ value: s, label: labelStatus(s) })) },
          { key: '_overdueTag', label: t('tsk.overdue'), allLabel: t('common.all'), options: [{ value: 'overdue', label: t('tsk.overdue') }] }
        ],
        columns: [
          { key: 'title', label: t('tsk.fieldTitle'), sortable: true, render: (tk) => `<div style="font-weight:700; ${tk.status === 'completed' ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(tk.title)}</div><div class="text-muted" style="font-size:0.76rem;">${escapeHtml(tk.category || 'Office Work')}${tk.repeatFrequency && tk.repeatFrequency !== 'none' ? ` · <span class="badge badge-brand">${escapeHtml(t(`tsk.freq.${tk.repeatFrequency}`))}</span>` : ''}</div>` },
          { key: 'assignedUserName', label: t('field.assignee'), render: (tk) => escapeHtml(tk.assignedUserName || '—') },
          { key: 'dueDate', label: t('field.dueDate'), sortable: true, render: (tk) => `<div class="tabular">${escapeHtml(formatDate(tk.dueDate, lang))}</div>${isTaskOverdue(tk) ? `<span class="badge badge-danger">${escapeHtml(t('tsk.overdue'))}</span>` : `<span class="text-muted" style="font-size:0.73rem;">${escapeHtml(tk.dueTime || '')}</span>`}` },
          { key: 'priority', label: t('field.priority'), sortable: true, render: (tk) => `<span class="badge ${prioBadge(tk.priority)}">${escapeHtml(labelPriority(tk.priority))}</span>` },
          { key: 'status', label: t('field.status'), sortable: true, render: (tk) => `<span class="badge ${tk.status === 'completed' ? 'badge-success' : 'badge-warning'}">${escapeHtml(labelStatus(tk.status))}</span>` },
          { key: 'actions', label: t('field.actions'), isAction: true, render: (tk) => `<div class="action-cluster">${tk.status !== 'completed' ? `<button type="button" class="btn btn-primary btn-sm" data-action="complete" data-id="${escapeHtml(tk.id)}" title="${escapeHtml(t('tsk.markComplete'))}">${iconSvg('check', 14)}</button>` : ''}<button type="button" class="btn btn-secondary btn-sm" data-action="view" data-id="${escapeHtml(tk.id)}">${iconSvg('eye', 14)}</button><button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-id="${escapeHtml(tk.id)}">${iconSvg('edit', 14)}</button><button type="button" class="btn btn-ghost btn-sm text-danger" data-action="delete" data-id="${escapeHtml(tk.id)}">${iconSvg('trash', 14)}</button></div>` }
        ],
        onRowAction: async (action, row) => {
          if (action === 'complete') { const res = await completeTask(row.id); showToast(res.nextTask ? `${t('tsk.completed')} (+${res.nextTask.dueDate})` : t('tsk.completed'), { type: 'success' }); loadAndRender(); }
          else if (action === 'view') await openTaskDetailModal(row, { onChanged: loadAndRender });
          else if (action === 'edit') await openTaskFormModal(row, { onSaved: loadAndRender });
          else if (action === 'delete') {
            const ok = await confirmDialog({ title: t('common.deleteConfirmTitle'), message: `${t('common.deleteConfirmMsg')} (${row.title})`, confirmLabel: t('common.delete'), danger: true });
            if (!ok) return;
            await deleteTask(row.id); showToast(t('common.deleted'), { type: 'success' }); loadAndRender();
          }
        }
      });
    } else if (activeTab === 'calendar') {
      container.querySelector('#btn-cal-prev')?.addEventListener('click', () => { calMonth -= 1; if (calMonth < 0) { calMonth = 11; calYear -= 1; } loadAndRender(); });
      container.querySelector('#btn-cal-next')?.addEventListener('click', () => { calMonth += 1; if (calMonth > 11) { calMonth = 0; calYear += 1; } loadAndRender(); });
      container.querySelector('#btn-cal-today')?.addEventListener('click', () => { const now = new Date(); calYear = now.getFullYear(); calMonth = now.getMonth(); loadAndRender(); });
      container.querySelectorAll('[data-cal-task-id]').forEach((btn) => btn.addEventListener('click', async () => {
        const found = allTasks.find((tk) => tk.id === btn.dataset.calTaskId);
        if (found) await openTaskDetailModal(found, { onChanged: loadAndRender });
      }));
    } else {
      container.querySelector('#task-cat-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await addTaskCategory(e.target.nameEn.value, e.target.nameGu.value); showToast(t('common.saved'), { type: 'success' }); loadAndRender(); }
        catch (err) { showToast(err.message, { type: 'error' }); }
      });
      container.querySelectorAll('[data-del-tcat]').forEach((btn) => btn.addEventListener('click', async () => {
        await deleteTaskCategory(btn.dataset.delTcat); showToast(t('common.deleted'), { type: 'info' }); loadAndRender();
      }));
      container.querySelector('#btn-tsk-export')?.addEventListener('click', async () => { await exportTasksBackup(); showToast(t('bkp.exportedSuccess'), { type: 'success' }); });
      container.querySelector('#inp-tsk-restore')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0]; if (!file) return;
        try {
          const data = JSON.parse(await file.text());
          const ok = await confirmDialog({ title: t('tsk.restoreBackup'), message: `Merge ${data.tasks?.length || 0} task(s) from this backup into your workspace? Duplicate IDs will be skipped.`, confirmLabel: t('common.confirm') });
          if (!ok) return;
          const res = await restoreTasksBackup(data, { mode: 'merge' });
          showToast(`Tasks restored: ${res.added} added, ${res.skipped} skipped.`, { type: 'success' }); loadAndRender();
        } catch (err) { showToast(err.message, { type: 'error' }); } finally { e.target.value = ''; }
      });
      const statusEl = container.querySelector('#tsk-cloud-status');
      container.querySelector('#btn-tsk-cloud-up')?.addEventListener('click', async () => {
        try { const res = await uploadTasksCloudBackup(); statusEl.textContent = `Uploaded cloud task snapshot: ${res.id}`; showToast('Task cloud backup uploaded.', { type: 'success' }); }
        catch (err) { statusEl.textContent = err.message === 'FIREBASE_NOT_CONFIGURED' || err.message === 'DEMO_MODE_ISOLATED' ? t('auth.cloudUnconfiguredTitle') : err.message; showToast(statusEl.textContent, { type: 'warning' }); }
      });
      container.querySelector('#btn-tsk-cloud-down')?.addEventListener('click', async () => {
        try {
          const snaps = await listTasksCloudBackups();
          if (!snaps.length) { statusEl.textContent = 'No cloud task backups found yet.'; return; }
          const latest = snaps[0]; const parsed = JSON.parse(latest.payloadJson);
          const ok = await confirmDialog({ title: t('tsk.cloudRestore'), message: `Merge tasks from cloud snapshot (${formatDateTime(latest.createdAt, lang)})?`, confirmLabel: t('common.confirm') });
          if (!ok) return;
          const res = await restoreTasksBackup(parsed, { mode: 'merge' });
          showToast(`Restored ${res.added} task(s) from cloud.`, { type: 'success' }); loadAndRender();
        } catch (err) { statusEl.textContent = err.message === 'FIREBASE_NOT_CONFIGURED' || err.message === 'DEMO_MODE_ISOLATED' ? t('auth.cloudUnconfiguredTitle') : err.message; showToast(statusEl.textContent, { type: 'warning' }); }
      });
      container.querySelector('#btn-tsk-clear-done')?.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: t('tsk.clearCompleted'), message: `Permanently clear ${completed} completed task(s)?`, confirmLabel: t('common.delete'), danger: true });
        if (!ok) return;
        const n = await clearCompletedTasks(); showToast(`Cleared ${n} completed task(s).`, { type: 'success' }); loadAndRender();
      });
    }
  }
  await loadAndRender();
}
