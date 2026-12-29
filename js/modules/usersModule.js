/**
 * Phase 3 — Complete User Management & Register Permissions Module
 */
import { dbService, STORES } from '../services/db.js';
import { createUserAccount, deleteUserAccount, getAllUsersWithPermissions, resetUserPassword, updateUserAccount } from '../services/userService.js';
import { ALL_REGISTERS, DEFAULT_ROLE_PERMISSIONS, ROLES } from '../core/config.js';
import { state } from '../core/state.js';
import { getLang, labelRole, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate } from '../utils/date.js';
import { iconSvg } from '../components/icons.js';
import { mountDataTable } from '../components/dataTable.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { renderField, validateForm } from '../components/formFields.js';
import { showToast } from '../components/toast.js';
import { loadingStateHtml } from '../components/stateViews.js';

async function openUserFormModal(existing = null, { onSaved } = {}) {
  const isEdit = Boolean(existing);
  const currentRole = existing?.role || ROLES.BRANCH_EMPLOYEE;
  const currentAccessMode = existing?.accessMode || (currentRole === ROLES.OFFICER ? 'full' : 'selective');
  const currentRegs = new Set(existing?.registers || DEFAULT_ROLE_PERMISSIONS[currentRole]);
  const permsChecks = ALL_REGISTERS.map((reg) => `<label class="checkbox-row" style="min-height:28px;"><input type="checkbox" name="regPerm" value="${escapeHtml(reg)}" ${currentRegs.has(reg) ? 'checked' : ''} /><span style="font-size:0.84rem;">${escapeHtml(t(`nav.${reg}`, reg))}</span></label>`).join('');

  const body = `
    <form id="user-admin-form" class="form-grid" novalidate>
      ${renderField({ name: 'username', label: t('field.username'), value: isEdit ? existing.username : '', required: true, placeholder: 'e.g. rajesh_est' })}
      ${renderField({ name: 'email', label: t('auth.email'), type: 'email', value: isEdit ? (existing.email || '') : '', placeholder: 'name@office.gov.in' })}
      ${renderField({ name: 'name', label: `${t('profile.fullName')} (EN)`, value: isEdit ? existing.name : '', required: true })}
      ${renderField({ name: 'nameGu', label: `${t('profile.fullName')} (GU)`, value: isEdit ? (existing.nameGu || existing.name) : '' })}
      ${renderField({ name: 'branch', label: t('field.branch'), value: isEdit ? (existing.branch || '') : 'Establishment Branch', required: true })}
      ${renderField({ name: 'role', label: t('field.role'), type: 'select', value: currentRole, options: [{ value: ROLES.OFFICER, label: labelRole(ROLES.OFFICER) }, { value: ROLES.REGISTRY_CLERK, label: labelRole(ROLES.REGISTRY_CLERK) }, { value: ROLES.BRANCH_EMPLOYEE, label: labelRole(ROLES.BRANCH_EMPLOYEE) }] })}
      ${renderField({ name: 'status', label: t('field.status'), type: 'select', value: isEdit ? (existing.status || 'active') : 'active', options: [{ value: 'active', label: labelStatus('active') }, { value: 'disabled', label: labelStatus('disabled') }] })}
      ${!isEdit ? renderField({ name: 'password', label: t('auth.password'), type: 'password', value: '', required: true, placeholder: 'Min 4 characters' }) : ''}
      <div class="form-field full" style="border-top:1px solid var(--border-subtle); padding-top:0.85rem;">
        <label class="form-label">${escapeHtml(t('usr.registerAccess'))}</label>
        <div class="radio-card-group" style="margin-bottom:0.65rem;">
          <label class="radio-card ${currentAccessMode === 'full' ? 'active' : ''}" data-amode="full"><input type="radio" name="accessMode" value="full" ${currentAccessMode === 'full' ? 'checked' : ''} /><span>${escapeHtml(t('usr.fullAccess'))}</span></label>
          <label class="radio-card ${currentAccessMode === 'selective' ? 'active' : ''}" data-amode="selective"><input type="radio" name="accessMode" value="selective" ${currentAccessMode === 'selective' ? 'checked' : ''} /><span>${escapeHtml(t('usr.selectiveAccess'))}</span></label>
        </div>
        <div id="perm-grid" style="display:${currentAccessMode === 'full' ? 'none' : 'grid'}; grid-template-columns:repeat(auto-fill, minmax(170px, 1fr)); gap:0.25rem; padding:0.75rem; border:1px solid var(--border-subtle); border-radius:var(--radius-md); background:var(--bg-subtle);">${permsChecks}</div>
      </div>
      <div id="user-form-error" class="form-error form-field full"></div>
    </form>
  `;
  const footer = `<button type="button" class="btn btn-secondary" data-close-usr>${escapeHtml(t('common.cancel'))}</button><button type="submit" form="user-admin-form" class="btn btn-primary">${iconSvg('check', 16)} ${escapeHtml(t('common.save'))}</button>`;
  openModal({
    title: isEdit ? t('usr.editTitle') : t('usr.createTitle'), size: 'lg', body, footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-usr]').addEventListener('click', close);
      const form = dialog.querySelector('#user-admin-form'), errBox = dialog.querySelector('#user-form-error'), permGrid = dialog.querySelector('#perm-grid');
      if (isEdit) form.querySelector('[name="username"]').readOnly = true;
      form.querySelectorAll('input[name="accessMode"]').forEach((r) => r.addEventListener('change', () => {
        const isSel = r.value === 'selective' && r.checked; permGrid.style.display = isSel ? 'grid' : 'none';
        form.querySelectorAll('.radio-card').forEach((c) => c.classList.toggle('active', c.dataset.amode === (isSel ? 'selective' : 'full')));
      }));
      form.querySelector('[name="role"]')?.addEventListener('change', (e) => {
        const defaults = new Set(DEFAULT_ROLE_PERMISSIONS[e.target.value] || []);
        form.querySelectorAll('input[name="regPerm"]').forEach((cb) => { cb.checked = defaults.has(cb.value); });
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); errBox.textContent = '';
        const check = validateForm(form, { username: { required: true }, name: { required: true }, branch: { required: true }, password: { required: !isEdit } });
        if (!check.valid) return;
        const accessMode = form.querySelector('input[name="accessMode"]:checked')?.value || 'selective';
        const registers = Array.from(form.querySelectorAll('input[name="regPerm"]:checked')).map((c) => c.value);
        try {
          if (isEdit) { await updateUserAccount(existing.id, { ...check.data, accessMode, registers }); showToast(t('common.updated'), { type: 'success' }); }
          else { await createUserAccount({ ...check.data, accessMode, registers }); showToast(t('common.saved'), { type: 'success' }); }
          close(); if (typeof onSaved === 'function') onSaved();
        } catch (err) { errBox.textContent = err.message; showToast(err.message, { type: 'error' }); }
      });
    }
  });
}

async function openUserSnapshotModal(user) {
  const [tasks, inward] = await Promise.all([dbService.getAll(STORES.TASKS), dbService.getAll(STORES.INWARD)]);
  const myTasks = tasks.filter((tk) => tk.assignedUserId === user.id);
  const myInward = inward.filter((r) => r.assignedTo === user.id);
  const pendingInw = myInward.filter((r) => r.status !== 'disposed').length;
  openModal({
    title: `${user.name} — ${t('usr.activitySnapshot')}`, size: 'md',
    body: `
      <div class="kv-grid" style="margin-bottom:1rem;">
        <div class="kv-item"><span class="kv-label">${escapeHtml(t('field.role'))}</span><span class="kv-value">${escapeHtml(labelRole(user.role))}</span></div>
        <div class="kv-item"><span class="kv-label">${escapeHtml(t('field.branch'))}</span><span class="kv-value">${escapeHtml(user.branch || '—')}</span></div>
        <div class="kv-item"><span class="kv-label">${escapeHtml(t('dash.kpi.pending'))}</span><span class="kv-value tabular"><strong>${pendingInw}</strong> / ${myInward.length}</span></div>
        <div class="kv-item"><span class="kv-label">${escapeHtml(t('nav.tasks'))}</span><span class="kv-value tabular"><strong>${myTasks.length}</strong> (${myTasks.filter((tk) => tk.status === 'completed').length} ${escapeHtml(t('status.completed'))})</span></div>
        <div class="kv-item full"><span class="kv-label">${escapeHtml(t('profile.permissions'))}</span><div style="display:flex; flex-wrap:wrap; gap:0.35rem; margin-top:0.25rem;">${(user.registers || []).map((r) => `<span class="badge badge-brand">${escapeHtml(t(`nav.${r}`, r))}</span>`).join('')}</div></div>
      </div>
      <h4 style="font-size:0.88rem; margin-bottom:0.5rem;">${escapeHtml(t('usr.userTasks'))}</h4>
      ${myTasks.length ? myTasks.map((tk) => `<div class="search-result-item" style="margin-bottom:0.4rem;"><div><div style="font-weight:600; font-size:0.85rem;">${escapeHtml(tk.title)}</div><div class="text-muted tabular" style="font-size:0.75rem;">${escapeHtml(formatDate(tk.dueDate, getLang()))}</div></div><span class="badge badge-info">${escapeHtml(labelStatus(tk.status))}</span></div>`).join('') : '<p class="text-muted" style="font-size:0.84rem;">No tasks assigned to this user.</p>'}
    `,
    footer: `<button type="button" class="btn btn-primary" data-close-snap>${escapeHtml(t('common.close'))}</button>`,
    onMount: (d, close) => d.querySelector('[data-close-snap]').addEventListener('click', close)
  });
}

function openResetPassModal(user) {
  const mode = state.get('session')?.mode || 'demo';
  openModal({
    title: `${t('usr.resetAuth')} — ${user.username}`, size: 'sm',
    body: mode === 'cloud'
      ? `<p class="text-secondary" style="font-size:0.86rem;">In Firebase Cloud Mode, password resets should be issued securely via Firebase Authentication's password reset email link for <strong>${escapeHtml(user.email || user.username)}</strong>.</p>`
      : `<form id="reset-pass-form" class="form-grid">${renderField({ name: 'newPass', label: t('usr.newPassword'), type: 'password', required: true, fullWidth: true, placeholder: 'Min 4 characters' })}<div id="reset-pass-err" class="form-error form-field full"></div></form>`,
    footer: mode === 'cloud' ? `<button type="button" class="btn btn-primary" data-close-rp>${escapeHtml(t('common.close'))}</button>` : `<button type="button" class="btn btn-secondary" data-close-rp>${escapeHtml(t('common.cancel'))}</button><button type="submit" form="reset-pass-form" class="btn btn-primary">${escapeHtml(t('common.confirm'))}</button>`,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-rp]').addEventListener('click', close);
      dialog.querySelector('#reset-pass-form')?.addEventListener('submit', async (e) => {
        e.preventDefault(); const err = dialog.querySelector('#reset-pass-err'); err.textContent = '';
        try { await resetUserPassword(user.id, e.target.newPass.value); showToast('Password updated securely.', { type: 'success' }); close(); }
        catch (ex) { err.textContent = ex.message; }
      });
    }
  });
}

export async function renderUsersModule(container) {
  container.innerHTML = loadingStateHtml();
  async function loadAndRender() {
    const lang = getLang();
    const users = await getAllUsersWithPermissions();
    const activeCount = users.filter((u) => u.status !== 'disabled').length;
    const officerCount = users.filter((u) => u.role === ROLES.OFFICER && u.status !== 'disabled').length;
    container.innerHTML = `
      <div class="page-header"><div><h1 class="page-title">${escapeHtml(t('usr.title'))}</h1><p class="page-subtitle">${escapeHtml(t('usr.subtitle'))}</p></div><div class="page-actions"><button type="button" class="btn btn-primary" id="btn-new-user">${iconSvg('plus', 16)} ${escapeHtml(t('usr.newBtn'))}</button></div></div>
      <section class="kpi-grid" style="grid-template-columns: repeat(3, minmax(0, 1fr));">
        <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('usr.totalUsers'))}</span><span class="kpi-icon indigo">${iconSvg('users', 18)}</span></div><div class="kpi-value">${users.length}</div></article>
        <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(labelStatus('active'))}</span><span class="kpi-icon green">${iconSvg('check-circle', 18)}</span></div><div class="kpi-value">${activeCount}</div></article>
        <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(labelRole('officer'))}</span><span class="kpi-icon amber">${iconSvg('shield-check', 18)}</span></div><div class="kpi-value">${officerCount}</div></article>
      </section>
      <section class="card"><div id="users-table-host"></div></section>
    `;
    container.querySelector('#btn-new-user')?.addEventListener('click', () => openUserFormModal(null, { onSaved: loadAndRender }));
    mountDataTable(container.querySelector('#users-table-host'), {
      rows: users, pageSize: 10, searchFields: ['username', 'name', 'nameGu', 'email', 'branch', 'role'],
      filters: [
        { key: 'role', label: t('field.role'), allLabel: t('common.all'), options: Object.values(ROLES).map((r) => ({ value: r, label: labelRole(r) })) },
        { key: 'status', label: t('field.status'), allLabel: t('common.allStatuses'), options: [{ value: 'active', label: labelStatus('active') }, { value: 'disabled', label: labelStatus('disabled') }] }
      ],
      columns: [
        { key: 'username', label: t('field.username'), sortable: true, render: (u) => `<span class="mono"><strong>${escapeHtml(u.username)}</strong></span>` },
        { key: 'name', label: t('profile.fullName'), sortable: true, render: (u) => `<div><strong>${escapeHtml(lang === 'gu' ? (u.nameGu || u.name) : u.name)}</strong></div><div class="text-muted" style="font-size:0.75rem;">${escapeHtml(u.email || '')}</div>` },
        { key: 'branch', label: t('field.branch'), render: (u) => escapeHtml(u.branch || '—') },
        { key: 'role', label: t('field.role'), sortable: true, render: (u) => `<span class="badge badge-info">${escapeHtml(labelRole(u.role))}</span>` },
        { key: 'accessMode', label: t('usr.registerAccess'), render: (u) => `<span class="badge badge-neutral">${u.accessMode === 'full' ? escapeHtml(t('usr.fullAccess')) : `${(u.registers || []).length} registers`}</span>` },
        { key: 'status', label: t('field.status'), render: (u) => `<span class="badge ${u.status === 'disabled' ? 'badge-danger' : 'badge-success'}">${escapeHtml(labelStatus(u.status || 'active'))}</span>` },
        { key: 'actions', label: t('field.actions'), isAction: true, render: (u) => `<div class="action-cluster"><button type="button" class="btn btn-secondary btn-sm" data-action="snapshot" data-id="${escapeHtml(u.id)}" title="${escapeHtml(t('usr.activitySnapshot'))}">${iconSvg('eye', 14)}</button><button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-id="${escapeHtml(u.id)}">${iconSvg('edit', 14)}</button><button type="button" class="btn btn-ghost btn-sm" data-action="resetpass" data-id="${escapeHtml(u.id)}" title="${escapeHtml(t('usr.resetAuth'))}">${iconSvg('key', 14)}</button><button type="button" class="btn btn-ghost btn-sm text-danger" data-action="delete" data-id="${escapeHtml(u.id)}">${iconSvg('trash', 14)}</button></div>` }
      ],
      onRowAction: async (action, row) => {
        if (action === 'snapshot') await openUserSnapshotModal(row);
        else if (action === 'edit') await openUserFormModal(row, { onSaved: loadAndRender });
        else if (action === 'resetpass') openResetPassModal(row);
        else if (action === 'delete') {
          const ok = await confirmDialog({ title: t('common.deleteConfirmTitle'), message: `${t('common.deleteConfirmMsg')} (${row.username})`, confirmLabel: t('common.delete'), danger: true });
          if (!ok) return;
          try { await deleteUserAccount(row.id); showToast(t('common.deleted'), { type: 'success' }); loadAndRender(); }
          catch (err) { showToast(err.message, { type: 'error' }); }
        }
      }
    });
  }
  await loadAndRender();
}
