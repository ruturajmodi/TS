/**
 * Dynamic Custom Fields Engine (13 types, immutable ID value storage)
 */
import { dbService, STORES } from './db.js';
import { escapeHtml } from '../utils/dom.js';
import { logActivity } from './activityService.js';

export const CUSTOM_FIELD_TYPES = [
  { value: 'text', label: 'Text' },
  { value: 'textarea', label: 'Textarea' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'time', label: 'Time' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'radio', label: 'Radio' },
  { value: 'email', label: 'Email' },
  { value: 'mobile', label: 'Mobile' },
  { value: 'url', label: 'URL' },
  { value: 'file_number', label: 'File Number' },
  { value: 'multi_select', label: 'Multi-select' }
];

export async function getAllCustomFields() {
  const list = await dbService.getAll(STORES.CUSTOM_FIELDS);
  return list.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
}

export async function getCustomFieldsFor(scope, { includeDisabled = false, flag = null } = {}) {
  const list = await getAllCustomFields();
  return list.filter((f) => {
    if (!includeDisabled && f.enabled === false) return false;
    if (f.appliesTo !== 'both' && f.appliesTo !== scope) return false;
    if (flag && f[flag] === false) return false;
    return true;
  });
}

export async function saveCustomField(payload, existingId = null) {
  const all = await getAllCustomFields();
  const optionsArr = Array.isArray(payload.options)
    ? payload.options
    : String(payload.options || '').split(',').map((s) => s.trim()).filter(Boolean);

  const data = {
    name: String(payload.name || '').trim(),
    fieldType: payload.fieldType || 'text',
    options: optionsArr,
    appliesTo: payload.appliesTo || 'both',
    defaultValue: String(payload.defaultValue ?? '').trim(),
    placeholder: String(payload.placeholder ?? '').trim(),
    required: Boolean(payload.required),
    readOnly: Boolean(payload.readOnly),
    searchable: Boolean(payload.searchable),
    filterable: Boolean(payload.filterable),
    showInView: payload.showInView !== false,
    showInEdit: payload.showInEdit !== false,
    showInRegister: Boolean(payload.showInRegister),
    showInReport: payload.showInReport !== false,
    showInExport: payload.showInExport !== false,
    enabled: payload.enabled !== false,
    order: Number(payload.order) || (existingId ? undefined : all.length + 1)
  };

  if (existingId) {
    const existing = await dbService.get(STORES.CUSTOM_FIELDS, existingId);
    const updated = await dbService.update(STORES.CUSTOM_FIELDS, existingId, { ...data, order: data.order ?? existing?.order ?? 1 });
    await logActivity({ action: 'CUSTOM_FIELD_UPDATED', entityType: 'customFields', entityId: existingId, summary: `Updated custom field "${updated.name}"` });
    return updated;
  }

  const created = await dbService.create(STORES.CUSTOM_FIELDS, { ...data, order: data.order || all.length + 1 });
  await logActivity({ action: 'CUSTOM_FIELD_CREATED', entityType: 'customFields', entityId: created.id, summary: `Created custom field "${created.name}" (${created.fieldType})` });
  return created;
}

export async function toggleCustomFieldEnabled(id, enabled) {
  return dbService.update(STORES.CUSTOM_FIELDS, id, { enabled: Boolean(enabled) });
}

export async function reorderCustomField(id, direction) {
  const list = await getAllCustomFields();
  const idx = list.findIndex((f) => f.id === id);
  if (idx === -1) return false;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= list.length) return false;
  const temp = list[idx]; list[idx] = list[swapIdx]; list[swapIdx] = temp;
  for (let i = 0; i < list.length; i++) await dbService.update(STORES.CUSTOM_FIELDS, list[i].id, { order: i + 1 });
  return true;
}

export function renderDynamicCustomFieldsHtml(fields = [], values = {}, { isEdit = false } = {}) {
  const visible = fields.filter((f) => f.enabled !== false && (!isEdit || f.showInEdit !== false));
  if (!visible.length) return '';

  const controls = visible.map((f) => {
    const inputName = `cf__${f.id}`;
    const rawVal = values && values[f.id] !== undefined ? values[f.id] : (f.defaultValue ?? '');
    const roAttr = f.readOnly ? 'readonly disabled' : '';
    const reqAttr = f.required && !f.readOnly ? 'required' : '';
    const reqMark = f.required ? '<span class="req">*</span>' : '';
    const ph = f.placeholder ? `placeholder="${escapeHtml(f.placeholder)}"` : '';
    const opts = Array.isArray(f.options) ? f.options : [];
    const full = f.fieldType === 'textarea' || f.fieldType === 'multi_select' || f.fieldType === 'radio';

    let html = '';
    switch (f.fieldType) {
      case 'textarea': html = `<textarea class="textarea" name="${escapeHtml(inputName)}" ${ph} ${reqAttr} ${roAttr}>${escapeHtml(rawVal)}</textarea>`; break;
      case 'dropdown': html = `<select class="select" name="${escapeHtml(inputName)}" ${reqAttr} ${roAttr}><option value="">— Select —</option>${opts.map((o) => `<option value="${escapeHtml(o)}" ${String(rawVal) === String(o) ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}</select>`; break;
      case 'checkbox': { const checked = rawVal === true || rawVal === 'true' || rawVal === 'Yes'; html = `<label class="checkbox-row"><input type="checkbox" name="${escapeHtml(inputName)}" ${checked ? 'checked' : ''} ${roAttr} /><span>${escapeHtml(f.placeholder || 'Yes')}</span></label>`; break; }
      case 'radio': html = `<div style="display:flex; flex-wrap:wrap; gap:0.75rem; padding-top:0.25rem;">${opts.map((o) => `<label class="checkbox-row"><input type="radio" name="${escapeHtml(inputName)}" value="${escapeHtml(o)}" ${String(rawVal) === String(o) ? 'checked' : ''} ${roAttr} /><span>${escapeHtml(o)}</span></label>`).join('')}</div>`; break;
      case 'multi_select': { const arr = Array.isArray(rawVal) ? rawVal.map(String) : String(rawVal || '').split(',').map((s) => s.trim()).filter(Boolean); html = `<div style="display:flex; flex-wrap:wrap; gap:0.65rem; padding:0.4rem; border:1px solid var(--border-subtle); border-radius:var(--radius-md); background:var(--bg-subtle);">${opts.map((o) => `<label class="checkbox-row" style="min-height:28px;"><input type="checkbox" data-cf-multi="${escapeHtml(f.id)}" value="${escapeHtml(o)}" ${arr.includes(String(o)) ? 'checked' : ''} ${roAttr} /><span>${escapeHtml(o)}</span></label>`).join('')}</div>`; break; }
      case 'number': html = `<input class="input" type="number" name="${escapeHtml(inputName)}" value="${escapeHtml(rawVal)}" ${ph} ${reqAttr} ${roAttr} />`; break;
      case 'date': html = `<input class="input" type="date" name="${escapeHtml(inputName)}" value="${escapeHtml(rawVal)}" ${reqAttr} ${roAttr} />`; break;
      case 'time': html = `<input class="input" type="time" name="${escapeHtml(inputName)}" value="${escapeHtml(rawVal)}" ${reqAttr} ${roAttr} />`; break;
      case 'email': html = `<input class="input" type="email" name="${escapeHtml(inputName)}" value="${escapeHtml(rawVal)}" ${ph} ${reqAttr} ${roAttr} />`; break;
      case 'mobile': html = `<input class="input" type="tel" name="${escapeHtml(inputName)}" value="${escapeHtml(rawVal)}" ${ph} ${reqAttr} ${roAttr} />`; break;
      case 'url': html = `<input class="input" type="url" name="${escapeHtml(inputName)}" value="${escapeHtml(rawVal)}" ${ph} ${reqAttr} ${roAttr} />`; break;
      case 'file_number':
      case 'text':
      default: html = `<input class="input ${f.fieldType === 'file_number' ? 'mono' : ''}" type="text" name="${escapeHtml(inputName)}" value="${escapeHtml(rawVal)}" ${ph} ${reqAttr} ${roAttr} />`; break;
    }

    return `<div class="form-field ${full ? 'full' : ''}"><label class="form-label">${escapeHtml(f.name)} ${reqMark}</label>${html}<span class="form-error" data-cf-error="${escapeHtml(f.id)}"></span></div>`;
  }).join('');

  return `<div class="form-field full" style="margin-top:0.4rem; padding-top:0.85rem; border-top:1px solid var(--border-subtle);"><div style="font-size:0.82rem; font-weight:700; color:var(--text-secondary); margin-bottom:0.65rem;">Additional Custom Fields</div><div class="form-grid">${controls}</div></div>`;
}

export function extractAndValidateCustomFields(formEl, fields = [], existingValues = {}) {
  const result = { ...(existingValues || {}) };
  let valid = true;
  for (const f of fields) {
    if (f.enabled === false) continue;
    const errEl = formEl.querySelector(`[data-cf-error="${f.id}"]`);
    if (errEl) errEl.textContent = '';
    let val;
    if (f.fieldType === 'multi_select') val = Array.from(formEl.querySelectorAll(`[data-cf-multi="${f.id}"]:checked`)).map((el) => el.value);
    else if (f.fieldType === 'checkbox') { const cb = formEl.querySelector(`[name="cf__${f.id}"]`); val = cb ? cb.checked : Boolean(result[f.id]); }
    else if (f.fieldType === 'radio') { const rd = formEl.querySelector(`input[name="cf__${f.id}"]:checked`); val = rd ? rd.value : ''; }
    else { const input = formEl.querySelector(`[name="cf__${f.id}"]`); if (!input) continue; val = input.value.trim(); }

    const isEmpty = val === '' || val === null || val === undefined || (Array.isArray(val) && val.length === 0) || (f.fieldType === 'checkbox' && val === false);
    if (f.required && !f.readOnly && isEmpty) { valid = false; if (errEl) errEl.textContent = 'This field is required.'; }
    else if (f.fieldType === 'email' && val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) { valid = false; if (errEl) errEl.textContent = 'Enter a valid email address.'; }
    else if (f.fieldType === 'mobile' && val && !/^[0-9+\-\s]{7,15}$/.test(val)) { valid = false; if (errEl) errEl.textContent = 'Enter a valid mobile number.'; }
    else if (f.fieldType === 'url' && val && !/^https?:\/\/.+/i.test(val)) { valid = false; if (errEl) errEl.textContent = 'URL must start with http:// or https://'; }
    result[f.id] = val;
  }
  return { valid, values: result };
}

export function formatCustomFieldValue(field, val) {
  if (val === undefined || val === null || val === '') return '—';
  if (field.fieldType === 'checkbox') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) return val.length ? val.join(', ') : '—';
  return String(val);
}
