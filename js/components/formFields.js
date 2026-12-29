/**
 * Reusable Form Field Builders & Client-Side Validation Engine
 */
import { escapeHtml } from '../utils/dom.js';
import { t } from '../core/i18n.js';

export function renderField({
  name,
  label,
  type = 'text',
  value = '',
  placeholder = '',
  required = false,
  options = [],
  hint = '',
  fullWidth = false,
  min = '',
  max = '',
  autocomplete = ''
}) {
  const id = `field_${name}`;
  const reqMark = required ? '<span class="req" aria-hidden="true">*</span>' : '';
  const attrs = [
    `id="${escapeHtml(id)}"`,
    `name="${escapeHtml(name)}"`,
    required ? 'required' : '',
    placeholder ? `placeholder="${escapeHtml(placeholder)}"` : '',
    min !== '' ? `min="${escapeHtml(min)}"` : '',
    max !== '' ? `max="${escapeHtml(max)}"` : '',
    autocomplete ? `autocomplete="${escapeHtml(autocomplete)}"` : ''
  ].filter(Boolean).join(' ');

  let control = '';
  if (type === 'select') {
    const opts = options.map((opt) => {
      const val = typeof opt === 'object' ? opt.value : opt;
      const lbl = typeof opt === 'object' ? opt.label : opt;
      const sel = String(val) === String(value) ? 'selected' : '';
      return `<option value="${escapeHtml(val)}" ${sel}>${escapeHtml(lbl)}</option>`;
    }).join('');
    control = `<select class="select" ${attrs}>${opts}</select>`;
  } else if (type === 'textarea') {
    control = `<textarea class="textarea" ${attrs}>${escapeHtml(value)}</textarea>`;
  } else {
    control = `<input class="input" type="${escapeHtml(type)}" value="${escapeHtml(value)}" ${attrs} />`;
  }

  return `
    <div class="form-field ${fullWidth ? 'full' : ''}">
      <label class="form-label" for="${escapeHtml(id)}">${escapeHtml(label)} ${reqMark}</label>
      ${control}
      ${hint ? `<span class="form-hint">${escapeHtml(hint)}</span>` : ''}
      <span class="form-error" data-error-for="${escapeHtml(name)}"></span>
    </div>
  `;
}

export function validateForm(formEl, rules = {}) {
  const errors = {};
  const data = {};

  const fields = formEl.querySelectorAll('input[name], select[name], textarea[name]');
  fields.forEach((field) => {
    const name = field.name;
    const val = field.type === 'checkbox' ? field.checked : field.value.trim();
    data[name] = val;

    const rule = rules[name] || {};
    let err = '';

    if ((field.required || rule.required) && (val === '' || val === false)) {
      err = rule.requiredMessage || t('common.required');
    } else if (!err && rule.email && val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      err = t('common.invalidEmail');
    } else if (!err && typeof rule.min === 'number' && Number(val) < rule.min) {
      err = rule.minMessage || `Minimum value is ${rule.min}`;
    } else if (!err && typeof rule.max === 'number' && Number(val) > rule.max) {
      err = rule.maxMessage || `Maximum value is ${rule.max}`;
    } else if (!err && typeof rule.custom === 'function') {
      err = rule.custom(val, data) || '';
    }

    field.classList.toggle('is-invalid', Boolean(err));
    const errEl = formEl.querySelector(`[data-error-for="${name}"]`);
    if (errEl) errEl.textContent = err;
    if (err) errors[name] = err;
  });

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data
  };
}
