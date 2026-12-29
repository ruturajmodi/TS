/**
 * Phase 2 — Complete Online File Register & Workspace Module
 * Features: Create/Edit Files, Link Inward/Outward/Worksheets without duplication,
 * Auto-Link Existing Records, File Timeline, Attachments, Notes/Remarks & Status Tracking.
 */
import { dbService, STORES } from '../services/db.js';
import {
  CATEGORIES,
  FILE_STATUSES,
  PRIORITIES,
  addFileAttachment,
  addFileNote,
  autoLinkExistingRecords,
  createOnlineFile,
  getFileBundle,
  linkRecordToFile,
  removeAttachment,
  unlinkRecordFromFile,
  updateOnlineFile
} from '../services/correspondenceService.js';
import { state } from '../core/state.js';
import { getLang, labelCategory, labelPriority, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, formatDateTime, toISODate } from '../utils/date.js';
import { iconSvg } from '../components/icons.js';
import { mountDataTable } from '../components/dataTable.js';
import { openModal } from '../components/modal.js';
import { renderField, validateForm } from '../components/formFields.js';
import { showToast } from '../components/toast.js';
import { emptyStateHtml, loadingStateHtml } from '../components/stateViews.js';
import { openCorrespondenceDetailModal } from './dashboard.js';

function fileStatusBadge(status) {
  if (status === 'open') return 'badge-info';
  if (status === 'pending') return 'badge-warning';
  if (status === 'closed') return 'badge-success';
  return 'badge-neutral';
}

export async function openFileFormModal(existing = null, { onSaved } = {}) {
  const isEdit = Boolean(existing);
  const session = state.get('session');
  const today = toISODate(new Date());

  const body = `
    <form id="online-file-form" class="form-grid" novalidate>
      ${renderField({
        name: 'fileNumber',
        label: t('fil.fileNumber'),
        value: isEdit ? existing.fileNumber : '',
        placeholder: 'e.g. EST/2026/025',
        required: true
      })}
      ${renderField({
        name: 'openingDate',
        label: t('fil.openingDate'),
        type: 'date',
        value: isEdit ? existing.openingDate : today,
        required: true
      })}
      ${renderField({
        name: 'subject',
        label: t('fil.fileSubject'),
        value: isEdit ? existing.subject : '',
        required: true,
        fullWidth: true
      })}
      ${renderField({
        name: 'category',
        label: t('field.category'),
        type: 'select',
        value: isEdit ? existing.category : 'general',
        options: CATEGORIES.map((c) => ({ value: c, label: labelCategory(c) })),
        required: true
      })}
      ${renderField({
        name: 'branch',
        label: t('field.branch'),
        value: isEdit ? existing.branch : (session?.user?.branch || ''),
        required: true
      })}
      ${renderField({
        name: 'responsibleOfficer',
        label: t('fil.responsibleOfficer'),
        value: isEdit ? existing.responsibleOfficer : (session?.user?.name || ''),
        required: true
      })}
      ${renderField({
        name: 'priority',
        label: t('field.priority'),
        type: 'select',
        value: isEdit ? existing.priority : 'normal',
        options: PRIORITIES.map((p) => ({ value: p, label: labelPriority(p) }))
      })}
      ${renderField({
        name: 'status',
        label: t('fil.updateStatus'),
        type: 'select',
        value: isEdit ? existing.status : 'open',
        options: FILE_STATUSES.map((s) => ({ value: s, label: labelStatus(s) }))
      })}
      ${renderField({
        name: 'remarks',
        label: t('field.remarks'),
        type: 'textarea',
        value: isEdit ? (existing.remarks || '') : '',
        fullWidth: true
      })}
      <div id="file-form-error" class="form-error form-field full"></div>
    </form>
  `;

  const footer = `
    <button type="button" class="btn btn-secondary" data-close-fil>${escapeHtml(t('common.cancel'))}</button>
    <button type="submit" form="online-file-form" class="btn btn-primary">${iconSvg('check', 16)} ${escapeHtml(t('common.save'))}</button>
  `;

  openModal({
    title: isEdit ? t('fil.editTitle') : t('fil.createTitle'),
    size: 'lg',
    body,
    footer,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-fil]').addEventListener('click', close);
      const form = dialog.querySelector('#online-file-form');
      const errBox = dialog.querySelector('#file-form-error');

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.textContent = '';
        const check = validateForm(form, {
          fileNumber: { required: true },
          subject: { required: true },
          branch: { required: true }
        });
        if (!check.valid) return;

        try {
          if (isEdit) {
            await updateOnlineFile(existing.id, check.data);
            showToast(t('common.updated'), { type: 'success' });
          } else {
            const created = await createOnlineFile(check.data);
            showToast(`${t('common.saved')} (${created.fileNumber})`, { type: 'success' });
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

async function openLinkRecordPickerModal(file, { onLinked } = {}) {
  const [allInward, allWorksheets, allOutward] = await Promise.all([
    dbService.getAll(STORES.INWARD),
    dbService.getAll(STORES.WORKSHEETS),
    dbService.getAll(STORES.OUTWARD)
  ]);

  const unlinked = [
    ...allInward.filter((r) => r.fileId !== file.id).map((r) => ({ entityType: 'inward', id: r.id, num: r.inwardNumber, sub: r.subject, date: r.inwardDate })),
    ...allWorksheets.filter((r) => r.fileId !== file.id).map((r) => ({ entityType: 'worksheets', id: r.id, num: r.worksheetNumber, sub: r.subject, date: r.worksheetDate })),
    ...allOutward.filter((r) => r.fileId !== file.id).map((r) => ({ entityType: 'outward', id: r.id, num: r.outwardNumber, sub: r.subject, date: r.outwardDate }))
  ];

  const body = unlinked.length
    ? `
      <div style="display:flex; flex-direction:column; gap:0.5rem; max-height:380px; overflow-y:auto;">
        ${unlinked.map((u) => `
          <div class="search-result-item">
            <div style="min-width:0; flex:1;">
              <div style="display:flex; gap:0.4rem; align-items:center;">
                <span class="badge badge-brand">${escapeHtml(t(`nav.${u.entityType}`, u.entityType))}</span>
                <span class="mono" style="font-weight:700; font-size:0.84rem;">${escapeHtml(u.num)}</span>
              </div>
              <div style="font-size:0.86rem; font-weight:600; margin-top:0.15rem;">${escapeHtml(u.sub)}</div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-link-type="${u.entityType}" data-link-id="${escapeHtml(u.id)}">
              ${iconSvg('link', 14)} ${escapeHtml(t('fil.linkExistingBtn'))}
            </button>
          </div>
        `).join('')}
      </div>
    `
    : emptyStateHtml({ icon: 'link', title: t('fil.autoLinkNone'), description: '' });

  openModal({
    title: `${t('fil.linkExistingBtn')} → ${file.fileNumber}`,
    size: 'md',
    body,
    onMount: (dialog, close) => {
      dialog.querySelectorAll('[data-link-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await linkRecordToFile(btn.dataset.linkType, btn.dataset.linkId, file.id);
            showToast(t('common.updated'), { type: 'success' });
            close();
            if (typeof onLinked === 'function') onLinked();
          } catch (err) {
            showToast(err.message, { type: 'error' });
          }
        });
      });
    }
  });
}

export async function openFileWorkspaceModal(fileId, { onUpdated } = {}) {
  let activeTab = 'papers';

  async function renderWorkspace() {
    const lang = getLang();
    const bundle = await getFileBundle(fileId);
    const { file, inward, outward, worksheets, attachments, timeline, totalPapers, pendingCount } = bundle;

    const renderPaperList = (kind, items) => {
      if (!items.length) return `<p class="text-muted" style="font-size:0.83rem; padding:0.5rem 0;">No linked ${kind} records.</p>`;
      return items.map((r) => `
        <div class="search-result-item" style="margin-bottom:0.45rem;">
          <div style="min-width:0; flex:1;">
            <div style="display:flex; gap:0.4rem; align-items:center; flex-wrap:wrap;">
              <span class="mono" style="font-weight:700; font-size:0.84rem;">${escapeHtml(r.inwardNumber || r.outwardNumber || r.worksheetNumber)}</span>
              <span class="text-muted tabular" style="font-size:0.75rem;">${escapeHtml(formatDate(r.inwardDate || r.outwardDate || r.worksheetDate, lang))}</span>
              <span class="badge badge-info">${escapeHtml(labelStatus(r.status))}</span>
            </div>
            <div style="font-size:0.86rem; font-weight:600; margin-top:0.15rem;">${escapeHtml(r.subject)}</div>
          </div>
          <div class="action-cluster">
            <button type="button" class="btn btn-secondary btn-sm" data-paper-view="${kind}" data-paper-id="${escapeHtml(r.id)}">${iconSvg('eye', 14)}</button>
            <button type="button" class="btn btn-ghost btn-sm text-danger" data-paper-unlink="${kind}" data-paper-id="${escapeHtml(r.id)}">${escapeHtml(t('fil.unlinkBtn'))}</button>
          </div>
        </div>
      `).join('');
    };

    let tabBody = '';
    if (activeTab === 'papers') {
      tabBody = `
        <div style="display:flex; justify-content:flex-end; gap:0.5rem; margin-bottom:0.85rem; flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-ws-autolink">${iconSvg('sparkles', 14)} ${escapeHtml(t('fil.autoLinkBtn'))}</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-ws-link">${iconSvg('link', 14)} ${escapeHtml(t('fil.linkExistingBtn'))}</button>
        </div>
        <h4 style="font-size:0.85rem; margin-bottom:0.45rem;">${escapeHtml(t('nav.inward'))} (${inward.length})</h4>
        ${renderPaperList('inward', inward)}
        <h4 style="font-size:0.85rem; margin:0.9rem 0 0.45rem;">${escapeHtml(t('nav.worksheets'))} (${worksheets.length})</h4>
        ${renderPaperList('worksheets', worksheets)}
        <h4 style="font-size:0.85rem; margin:0.9rem 0 0.45rem;">${escapeHtml(t('nav.outward'))} (${outward.length})</h4>
        ${renderPaperList('outward', outward)}
      `;
    } else if (activeTab === 'timeline') {
      tabBody = `
        <div class="timeline">
          ${timeline.map((ev) => `
            <div class="timeline-item">
              <div style="display:flex; justify-content:space-between; gap:0.5rem; flex-wrap:wrap;">
                <strong style="font-size:0.85rem;">${escapeHtml(ev.title)}</strong>
                <span class="text-muted tabular" style="font-size:0.75rem;">${escapeHtml(formatDate(ev.date, lang))}</span>
              </div>
              <div class="text-secondary" style="font-size:0.82rem;">${escapeHtml(ev.subtitle)}</div>
              ${ev.remarks ? `<div class="text-muted" style="font-size:0.78rem; margin-top:0.15rem;">${escapeHtml(ev.remarks)}</div>` : ''}
            </div>
          `).join('')}
        </div>
      `;
    } else if (activeTab === 'notes') {
      const notes = Array.isArray(file.notes) ? [...file.notes].reverse() : [];
      tabBody = `
        <form id="file-note-form" style="display:flex; gap:0.5rem; margin-bottom:1rem; flex-wrap:wrap;">
          <input type="text" name="noteText" class="input" style="flex:1 1 240px;" placeholder="${escapeHtml(t('fil.addNotePlaceholder'))}" required />
          <button type="submit" class="btn btn-primary btn-sm">${iconSvg('plus', 14)} ${escapeHtml(t('fil.addNoteBtn'))}</button>
        </form>
        ${notes.length ? notes.map((n) => `
          <div class="callout" style="margin-bottom:0.55rem; flex-direction:column; gap:0.2rem;">
            <div style="display:flex; justify-content:space-between; width:100%; font-size:0.78rem;">
              <strong>${escapeHtml(n.author)}</strong>
              <span class="text-muted tabular">${escapeHtml(formatDateTime(n.createdAt, lang))}</span>
            </div>
            <div style="font-size:0.86rem;">${escapeHtml(n.text)}</div>
          </div>
        `).join('') : emptyStateHtml({ icon: 'book-open', title: 'No file notes yet', description: '' })}
      `;
    } else if (activeTab === 'attachments') {
      tabBody = `
        <form id="file-att-form" class="form-grid" style="margin-bottom:1rem; padding:0.85rem; border:1px solid var(--border-subtle); border-radius:var(--radius-md); background:var(--bg-subtle);">
          <div class="form-field">
            <label class="form-label" for="att-file-picker">Select File or Enter Name</label>
            <input type="file" id="att-file-picker" class="input" style="padding:0.35rem;" />
          </div>
          <div class="form-field">
            <label class="form-label" for="att-name-input">Document Title <span class="req">*</span></label>
            <input type="text" id="att-name-input" name="fileName" class="input" placeholder="e.g. Signed_Affidavit_Scan.pdf" required />
          </div>
          <div class="form-field full" style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-primary btn-sm">${iconSvg('paperclip', 14)} ${escapeHtml(t('fil.addAttachmentBtn'))}</button>
          </div>
        </form>
        ${attachments.length ? attachments.map((a) => `
          <div class="search-result-item" style="margin-bottom:0.45rem;">
            <div style="display:flex; align-items:center; gap:0.6rem;">
              <span>${iconSvg('paperclip', 16)}</span>
              <div>
                <div style="font-weight:600; font-size:0.86rem;">${escapeHtml(a.fileName)}</div>
                <div class="text-muted" style="font-size:0.75rem;">${escapeHtml(a.uploadedBy || '')} · ${escapeHtml(formatDateTime(a.createdAt, lang))}</div>
              </div>
            </div>
            <button type="button" class="btn btn-ghost btn-sm text-danger" data-del-att="${escapeHtml(a.id)}">${iconSvg('trash', 14)}</button>
          </div>
        `).join('') : emptyStateHtml({ icon: 'paperclip', title: 'No attachments recorded', description: '' })}
      `;
    }

    const body = `
      <div class="kv-grid" style="margin-bottom:1rem; padding-bottom:0.9rem; border-bottom:1px solid var(--border-subtle);">
        <div class="kv-item">
          <span class="kv-label">${escapeHtml(t('fil.fileNumber'))}</span>
          <span class="kv-value mono"><strong>${escapeHtml(file.fileNumber)}</strong></span>
        </div>
        <div class="kv-item">
          <span class="kv-label">${escapeHtml(t('fil.updateStatus'))}</span>
          <div style="display:flex; gap:0.4rem; align-items:center;">
            <select id="ws-status-select" class="select" style="min-height:32px; padding:0.2rem 0.5rem; width:auto;">
              ${FILE_STATUSES.map((s) => `<option value="${s}" ${file.status === s ? 'selected' : ''}>${escapeHtml(labelStatus(s))}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="kv-item full">
          <span class="kv-label">${escapeHtml(t('fil.fileSubject'))}</span>
          <span class="kv-value"><strong>${escapeHtml(file.subject)}</strong></span>
        </div>
        <div class="kv-item">
          <span class="kv-label">${escapeHtml(t('field.branch'))} / ${escapeHtml(t('fil.responsibleOfficer'))}</span>
          <span class="kv-value">${escapeHtml(file.branch)} · ${escapeHtml(file.responsibleOfficer)}</span>
        </div>
        <div class="kv-item">
          <span class="kv-label">${escapeHtml(t('fil.totalPapers'))} / ${escapeHtml(t('fil.pendingPapers'))}</span>
          <span class="kv-value tabular"><strong>${totalPapers}</strong> ${escapeHtml(t('fil.totalPapers'))} · <span class="badge ${pendingCount ? 'badge-warning' : 'badge-success'}">${pendingCount} ${escapeHtml(t('fil.pendingPapers'))}</span></span>
        </div>
      </div>

      <div class="tabs-bar" style="margin-bottom: 1rem;">
        <button type="button" class="tab-pill ${activeTab === 'papers' ? 'active' : ''}" data-ftab="papers">${escapeHtml(t('fil.tabPapers'))} (${totalPapers})</button>
        <button type="button" class="tab-pill ${activeTab === 'timeline' ? 'active' : ''}" data-ftab="timeline">${escapeHtml(t('fil.tabTimeline'))} (${timeline.length})</button>
        <button type="button" class="tab-pill ${activeTab === 'notes' ? 'active' : ''}" data-ftab="notes">${escapeHtml(t('fil.tabNotes'))} (${(file.notes || []).length})</button>
        <button type="button" class="tab-pill ${activeTab === 'attachments' ? 'active' : ''}" data-ftab="attachments">${escapeHtml(t('fil.tabAttachments'))} (${attachments.length})</button>
      </div>

      <div id="file-ws-body">${tabBody}</div>
    `;

    openModal({
      title: `${t('nav.files')} · ${file.fileNumber}`,
      size: 'lg',
      body,
      onMount: (dialog) => {
        dialog.querySelectorAll('[data-ftab]').forEach((btn) => {
          btn.addEventListener('click', () => {
            activeTab = btn.dataset.ftab;
            renderWorkspace();
          });
        });

        dialog.querySelector('#ws-status-select')?.addEventListener('change', async (e) => {
          await updateOnlineFile(file.id, { status: e.target.value });
          showToast(t('common.updated'), { type: 'success' });
          if (typeof onUpdated === 'function') onUpdated();
          renderWorkspace();
        });

        dialog.querySelector('#btn-ws-link')?.addEventListener('click', () => {
          openLinkRecordPickerModal(file, {
            onLinked: () => {
              if (typeof onUpdated === 'function') onUpdated();
              renderWorkspace();
            }
          });
        });

        dialog.querySelector('#btn-ws-autolink')?.addEventListener('click', async () => {
          const count = await autoLinkExistingRecords(file.id);
          showToast(count > 0 ? `${t('fil.autoLinkDone')} ${count}` : t('fil.autoLinkNone'), { type: count > 0 ? 'success' : 'info' });
          if (typeof onUpdated === 'function') onUpdated();
          renderWorkspace();
        });

        dialog.querySelectorAll('[data-paper-view]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const kind = btn.dataset.paperView;
            const id = btn.dataset.paperId;
            const store = kind === 'inward' ? STORES.INWARD : (kind === 'outward' ? STORES.OUTWARD : STORES.WORKSHEETS);
            const rec = await dbService.get(store, id);
            if (rec) openCorrespondenceDetailModal({ ...rec, _kind: kind });
          });
        });

        dialog.querySelectorAll('[data-paper-unlink]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            await unlinkRecordFromFile(btn.dataset.paperUnlink, btn.dataset.paperId);
            showToast(t('common.updated'), { type: 'info' });
            if (typeof onUpdated === 'function') onUpdated();
            renderWorkspace();
          });
        });

        dialog.querySelector('#file-note-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const val = e.target.noteText.value.trim();
          if (!val) return;
          await addFileNote(file.id, val);
          showToast(t('common.saved'), { type: 'success' });
          renderWorkspace();
        });

        const picker = dialog.querySelector('#att-file-picker');
        const nameInput = dialog.querySelector('#att-name-input');
        picker?.addEventListener('change', () => {
          if (picker.files?.[0] && nameInput && !nameInput.value.trim()) {
            nameInput.value = picker.files[0].name;
          }
        });

        dialog.querySelector('#file-att-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const fObj = picker?.files?.[0];
          const fname = nameInput.value.trim();
          if (!fname) return;
          await addFileAttachment(file.id, {
            fileName: fname,
            fileType: fObj?.type || 'document',
            fileSize: fObj?.size || 0
          });
          showToast(t('common.saved'), { type: 'success' });
          renderWorkspace();
        });

        dialog.querySelectorAll('[data-del-att]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            await removeAttachment(btn.dataset.delAtt);
            showToast(t('common.deleted'), { type: 'info' });
            renderWorkspace();
          });
        });
      }
    });
  }

  await renderWorkspace();
}

export async function renderFilesModule(container) {
  container.innerHTML = loadingStateHtml();

  async function loadAndRender() {
    const lang = getLang();
    const [files, inward, outward, worksheets] = await Promise.all([
      dbService.getAll(STORES.FILES),
      dbService.getAll(STORES.INWARD),
      dbService.getAll(STORES.OUTWARD),
      dbService.getAll(STORES.WORKSHEETS)
    ]);

    const enriched = files.map((f) => {
      const fNum = f.fileNumber.toLowerCase();
      const isMatch = (r) => r.fileId === f.id || (r.fileNumber && r.fileNumber.toLowerCase() === fNum);
      const linkedInw = inward.filter(isMatch);
      const linkedOut = outward.filter(isMatch);
      const linkedWks = worksheets.filter(isMatch);
      return {
        ...f,
        _totalPapers: linkedInw.length + linkedOut.length + linkedWks.length,
        _pendingCount: linkedInw.filter((r) => r.status !== 'disposed').length
      };
    });

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(t('fil.title'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('fil.subtitle'))}</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary" id="btn-autolink-all">
            ${iconSvg('sparkles', 16)} ${escapeHtml(t('fil.autoLinkBtn'))}
          </button>
          <button type="button" class="btn btn-primary" id="btn-new-file">
            ${iconSvg('plus', 16)} ${escapeHtml(t('fil.newBtn'))}
          </button>
        </div>
      </div>

      <section class="card">
        <div id="files-table-host"></div>
      </section>
    `;

    container.querySelector('#btn-new-file')?.addEventListener('click', () => {
      openFileFormModal(null, { onSaved: loadAndRender });
    });

    container.querySelector('#btn-autolink-all')?.addEventListener('click', async () => {
      const count = await autoLinkExistingRecords(null);
      showToast(count > 0 ? `${t('fil.autoLinkDone')} ${count}` : t('fil.autoLinkNone'), {
        type: count > 0 ? 'success' : 'info'
      });
      loadAndRender();
    });

    mountDataTable(container.querySelector('#files-table-host'), {
      rows: enriched,
      pageSize: 8,
      defaultSort: { key: 'updatedAt', dir: 'desc' },
      searchFields: ['fileNumber', 'subject', 'branch', 'responsibleOfficer', 'remarks'],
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
          options: FILE_STATUSES.map((s) => ({ value: s, label: labelStatus(s) }))
        }
      ],
      columns: [
        {
          key: 'fileNumber',
          label: t('fil.fileNumber'),
          sortable: true,
          render: (f) => `
            <div class="mono" style="font-weight:700;">${escapeHtml(f.fileNumber)}</div>
            <div class="text-muted tabular" style="font-size:0.74rem;">${escapeHtml(formatDate(f.openingDate, lang))}</div>
          `
        },
        {
          key: 'subject',
          label: t('fil.fileSubject'),
          render: (f) => `
            <div style="font-weight:600; max-width:300px;">${escapeHtml(f.subject)}</div>
            <div class="text-muted" style="font-size:0.77rem;">${escapeHtml(f.branch)} · ${escapeHtml(f.responsibleOfficer)}</div>
          `
        },
        {
          key: '_totalPapers',
          label: t('fil.totalPapers'),
          sortable: true,
          render: (f) => `
            <span class="badge badge-neutral tabular">${f._totalPapers} ${escapeHtml(t('fil.totalPapers'))}</span>
            ${f._pendingCount > 0 ? `<span class="badge badge-warning tabular" style="margin-left:0.25rem;">${f._pendingCount} ${escapeHtml(t('fil.pendingPapers'))}</span>` : ''}
          `
        },
        {
          key: 'status',
          label: t('field.status'),
          sortable: true,
          render: (f) => `<span class="badge ${fileStatusBadge(f.status)}">${escapeHtml(labelStatus(f.status))}</span>`
        },
        {
          key: 'updatedAt',
          label: t('fil.lastUpdated'),
          sortable: true,
          render: (f) => `<span class="tabular text-muted" style="font-size:0.8rem;">${escapeHtml(formatDate(f.updatedAt, lang))}</span>`
        },
        {
          key: 'actions',
          label: t('field.actions'),
          isAction: true,
          render: (f) => `
            <div class="action-cluster">
              <button type="button" class="btn btn-primary btn-sm" data-action="open" data-id="${escapeHtml(f.id)}">${iconSvg('folder-kanban', 14)} ${escapeHtml(t('fil.openWorkspace'))}</button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-id="${escapeHtml(f.id)}">${iconSvg('edit', 14)}</button>
            </div>
          `
        }
      ],
      onRowAction: async (action, row) => {
        if (action === 'open') {
          await openFileWorkspaceModal(row.id, { onUpdated: loadAndRender });
        } else if (action === 'edit') {
          await openFileFormModal(row, { onSaved: loadAndRender });
        }
      }
    });
  }

  await loadAndRender();
}
