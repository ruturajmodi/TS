/**
 * Complete Correspondence Disposal Workflow Modal
 * 1. Prompts for Office/Branch File Number + whether New Outward is required.
 * 2. If NO -> completes direct disposal & records history.
 * 3. If YES -> reveals auto-populated Outward registration fields & executes atomically.
 */
import { dbService, STORES } from '../services/db.js';
import { DISPATCH_METHODS, disposeInwardRecord } from '../services/correspondenceService.js';
import { previewNextNumber } from '../services/numberingService.js';
import { t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { toISODate } from '../utils/date.js';
import { openModal } from '../components/modal.js';
import { renderField, validateForm } from '../components/formFields.js';
import { showToast } from '../components/toast.js';
import { iconSvg } from '../components/icons.js';

export async function openDisposalModal(inwardRecord, { onCompleted } = {}) {
  if (!inwardRecord) return;

  const [files, nextOutNo] = await Promise.all([
    dbService.getAll(STORES.FILES),
    previewNextNumber('outward')
  ]);

  const fileOptions = [
    { value: '', label: `— ${t('common.optional')} —` },
    ...files.map((f) => ({ value: f.id, label: `${f.fileNumber} — ${f.subject}` }))
  ];

  const today = toISODate(new Date());

  const body = `
    <div class="callout info" style="margin-bottom: 1rem;">
      <span>${iconSvg('file-check', 18)}</span>
      <div>
        <div class="mono" style="font-weight:800;">${escapeHtml(inwardRecord.inwardNumber)}</div>
        <div style="font-size:0.84rem; margin-top:0.1rem;">${escapeHtml(inwardRecord.subject)}</div>
        <div class="text-muted" style="font-size:0.77rem;">${escapeHtml(inwardRecord.senderName)}</div>
      </div>
    </div>

    <p class="text-secondary" style="font-size:0.85rem; margin-bottom:1rem;">${escapeHtml(t('disp.step1Hint'))}</p>

    <form id="disposal-form" class="form-grid" novalidate>
      ${renderField({
        name: 'fileId',
        label: t('inw.linkedFile'),
        type: 'select',
        value: inwardRecord.fileId || '',
        options: fileOptions
      })}
      ${renderField({
        name: 'fileNumber',
        label: t('disp.fileNumber'),
        value: inwardRecord.fileNumber || '',
        placeholder: 'e.g. EST/2026/014',
        required: true
      })}

      <div class="form-field full">
        <label class="form-label">${escapeHtml(t('disp.outwardRequired'))} <span class="req">*</span></label>
        <div class="radio-card-group">
          <label class="radio-card active" data-out-choice="no">
            <input type="radio" name="outwardRequired" value="no" checked />
            <span>${escapeHtml(t('disp.noOutward'))}</span>
          </label>
          <label class="radio-card" data-out-choice="yes">
            <input type="radio" name="outwardRequired" value="yes" />
            <span>${escapeHtml(t('disp.yesOutward'))}</span>
          </label>
        </div>
      </div>

      ${renderField({
        name: 'disposalRemarks',
        label: t('disp.remarks'),
        type: 'textarea',
        value: '',
        fullWidth: true
      })}

      <div id="disposal-outward-panel" class="form-field full" style="display:none; padding:1rem; border:1px solid var(--border-strong); border-radius:var(--radius-md); background:var(--bg-subtle);">
        <h4 style="font-size:0.9rem; margin-bottom:0.85rem; color:var(--brand-800);">
          ${escapeHtml(t('disp.outwardSection'))}
        </h4>
        <div class="form-grid">
          ${renderField({
            name: 'outwardNumber',
            label: t('out.outwardNumber'),
            value: '',
            placeholder: nextOutNo,
            hint: `${t('out.outwardNumber')}: ${nextOutNo}`
          })}
          ${renderField({
            name: 'outwardDate',
            label: t('out.outwardDate'),
            type: 'date',
            value: today
          })}
          ${renderField({
            name: 'recipientName',
            label: t('out.recipientName'),
            value: inwardRecord.senderName || '',
            fullWidth: true
          })}
          ${renderField({
            name: 'outwardSubject',
            label: t('field.subject'),
            value: `Reply: ${inwardRecord.subject || ''}`,
            fullWidth: true
          })}
          ${renderField({
            name: 'dispatchMethod',
            label: t('out.dispatchMethod'),
            type: 'select',
            value: 'Speed Post',
            options: DISPATCH_METHODS
          })}
          ${renderField({
            name: 'attachmentCount',
            label: t('inw.attachmentCount'),
            type: 'number',
            value: 0,
            min: 0
          })}
          ${renderField({
            name: 'outwardRemarks',
            label: t('field.remarks'),
            value: `Disposed against ${inwardRecord.inwardNumber}`,
            fullWidth: true
          })}
        </div>
      </div>

      <div id="disposal-error" class="form-error form-field full"></div>
    </form>
  `;

  const footer = `
    <button type="button" class="btn btn-secondary" data-close-disp>${escapeHtml(t('common.cancel'))}</button>
    <button type="submit" form="disposal-form" id="btn-submit-disposal" class="btn btn-primary">
      ${iconSvg('check-circle', 16)} <span id="disp-btn-label">${escapeHtml(t('disp.completeBtn'))}</span>
    </button>
  `;

  openModal({
    title: t('disp.title'),
    size: 'lg',
    body,
    footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-disp]').addEventListener('click', close);
      const form = dialog.querySelector('#disposal-form');
      const fileSelect = form.querySelector('[name="fileId"]');
      const fileNoInput = form.querySelector('[name="fileNumber"]');
      const outwardPanel = dialog.querySelector('#disposal-outward-panel');
      const submitLabel = dialog.querySelector('#disp-btn-label');
      const errBox = dialog.querySelector('#disposal-error');

      // Sync File dropdown -> File number text input
      fileSelect.addEventListener('change', () => {
        const found = files.find((f) => f.id === fileSelect.value);
        if (found) fileNoInput.value = found.fileNumber;
      });

      // Toggle Outward panel cleanly
      form.querySelectorAll('input[name="outwardRequired"]').forEach((radio) => {
        radio.addEventListener('change', () => {
          const isYes = radio.value === 'yes' && radio.checked;
          outwardPanel.style.display = isYes ? 'block' : 'none';
          submitLabel.textContent = isYes ? t('disp.registerAndDisposeBtn') : t('disp.completeBtn');
          form.querySelectorAll('.radio-card').forEach((c) => {
            c.classList.toggle('active', c.dataset.outChoice === (isYes ? 'yes' : 'no'));
          });
        });
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.textContent = '';
        const outwardRequired = form.querySelector('input[name="outwardRequired"]:checked')?.value === 'yes';

        const rules = {
          fileNumber: { required: true }
        };
        if (outwardRequired) {
          rules.recipientName = { required: true };
          rules.outwardSubject = { required: true };
        }

        const check = validateForm(form, rules);
        if (!check.valid) return;

        const submitBtn = dialog.querySelector('#btn-submit-disposal');
        submitBtn.disabled = true;

        try {
          await disposeInwardRecord(inwardRecord.id, {
            fileId: check.data.fileId,
            fileNumber: check.data.fileNumber,
            outwardRequired,
            disposalRemarks: check.data.disposalRemarks,
            outwardPayload: outwardRequired
              ? {
                  outwardNumber: check.data.outwardNumber,
                  outwardDate: check.data.outwardDate || today,
                  recipientName: check.data.recipientName,
                  subject: check.data.outwardSubject,
                  dispatchMethod: check.data.dispatchMethod,
                  attachmentCount: Number(check.data.attachmentCount) || 0,
                  remarks: check.data.outwardRemarks
                }
              : null
          });

          showToast(outwardRequired ? t('disp.successWithOutward') : t('disp.successDirect'), { type: 'success' });
          close();
          if (typeof onCompleted === 'function') onCompleted();
        } catch (err) {
          errBox.textContent = err.message;
          showToast(err.message, { type: 'error' });
        } finally {
          submitBtn.disabled = false;
        }
      });
    }
  });
}
