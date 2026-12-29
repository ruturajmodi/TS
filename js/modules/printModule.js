/**
 * Phase 3 — Official Print & Export Manager
 */
import { dbService, STORES } from '../services/db.js';
import { formatCustomFieldValue, getCustomFieldsFor } from '../services/customFieldService.js';
import { exportToCsv } from '../services/backupService.js';
import { state } from '../core/state.js';
import { getLang, labelCategory, labelPriority, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, isDateInRange } from '../utils/date.js';
import { buildPrintableHtml, buildRegisterTableHtml, printHtmlDocument } from '../utils/print.js';
import { iconSvg } from '../components/icons.js';
import { showToast } from '../components/toast.js';
import { loadingStateHtml } from '../components/stateViews.js';

export async function renderPrintModule(container) {
  container.innerHTML = loadingStateHtml();
  const office = state.get('officeSettings') || {};
  const session = state.get('session');
  const cfg = {
    mode: 'register', target: 'inward', from: '', to: '', orientation: 'landscape', fontSize: 10.5,
    officeName: getLang() === 'gu' ? (office.officeNameGu || office.officeNameEn) : (office.officeNameEn || office.officeNameGu),
    reportTitle: '', customHeader: '', customFooter: 'Official Register — TapalSetu', showPageNumbers: true,
    selectedCols: null, certOfficer: session?.user?.name || '', certDesignation: 'Competent Authority / Officer', certRefId: ''
  };

  async function loadAndRender() {
    const lang = getLang();
    const [inward, worksheets, outward, tasks, customFields] = await Promise.all([
      dbService.getAll(STORES.INWARD), dbService.getAll(STORES.WORKSHEETS), dbService.getAll(STORES.OUTWARD),
      dbService.getAll(STORES.TASKS), getCustomFieldsFor('both', { flag: 'showInExport' })
    ]);
    const datasets = {
      inward: { title: t('nav.inward'), rows: inward.filter((r) => isDateInRange(r.inwardDate, cfg.from, cfg.to)), cols: [
        { key: 'inwardNumber', label: t('inw.inwardNumber') }, { key: 'inwardDate', label: t('inw.inwardDate'), value: (r) => formatDate(r.inwardDate, lang) },
        { key: 'senderName', label: t('inw.senderName') }, { key: 'subject', label: t('field.subject') },
        { key: 'category', label: t('field.category'), value: (r) => labelCategory(r.category) }, { key: 'receivingMethod', label: t('inw.receivingMethod') },
        { key: 'branch', label: t('field.branch') }, { key: 'fileNumber', label: t('field.fileNo') }, { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) },
        ...customFields.filter((f) => f.appliesTo === 'inward' || f.appliesTo === 'both').map((f) => ({ key: `cf_${f.id}`, label: f.name, value: (r) => formatCustomFieldValue(f, r.customFields?.[f.id]) }))
      ]},
      worksheets: { title: t('nav.worksheets'), rows: worksheets.filter((r) => isDateInRange(r.worksheetDate, cfg.from, cfg.to)), cols: [
        { key: 'worksheetNumber', label: t('wks.worksheetNumber') }, { key: 'worksheetDate', label: t('wks.worksheetDate'), value: (r) => formatDate(r.worksheetDate, lang) },
        { key: 'branch', label: t('wks.branchTable') }, { key: 'inwardNumber', label: t('wks.ourInwardNo') },
        { key: 'senderName', label: t('inw.senderName') }, { key: 'subject', label: t('field.subject') },
        { key: 'fileNumber', label: t('field.fileNo') }, { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) }
      ]},
      outward: { title: t('nav.outward'), rows: outward.filter((r) => isDateInRange(r.outwardDate, cfg.from, cfg.to)), cols: [
        { key: 'outwardNumber', label: t('out.outwardNumber') }, { key: 'outwardDate', label: t('out.outwardDate'), value: (r) => formatDate(r.outwardDate, lang) },
        { key: 'recipientName', label: t('out.recipientName') }, { key: 'subject', label: t('field.subject') },
        { key: 'dispatchMethod', label: t('out.dispatchMethod') }, { key: 'relatedInwardNumber', label: t('out.relatedInwardNo') },
        { key: 'fileNumber', label: t('field.fileNo') }, { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) }
      ]},
      pending: { title: t('nav.pending'), rows: inward.filter((r) => r.status !== 'disposed' && isDateInRange(r.inwardDate, cfg.from, cfg.to)), cols: [
        { key: 'inwardNumber', label: t('inw.inwardNumber') }, { key: 'inwardDate', label: t('inw.inwardDate'), value: (r) => formatDate(r.inwardDate, lang) },
        { key: 'senderName', label: t('inw.senderName') }, { key: 'subject', label: t('field.subject') },
        { key: 'priority', label: t('field.priority'), value: (r) => labelPriority(r.priority) }, { key: 'branch', label: t('field.branch') },
        { key: 'assignedName', label: t('field.assignee') }, { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) }
      ]},
      master: { title: t('nav.master'), rows: [
        ...inward.filter((r) => isDateInRange(r.inwardDate, cfg.from, cfg.to)).map((r) => ({ ...r, _type: t('nav.inward'), _num: r.inwardNumber, _dt: r.inwardDate, _party: r.senderName })),
        ...worksheets.filter((r) => isDateInRange(r.worksheetDate, cfg.from, cfg.to)).map((r) => ({ ...r, _type: t('nav.worksheets'), _num: r.worksheetNumber, _dt: r.worksheetDate, _party: r.branch })),
        ...outward.filter((r) => isDateInRange(r.outwardDate, cfg.from, cfg.to)).map((r) => ({ ...r, _type: t('nav.outward'), _num: r.outwardNumber, _dt: r.outwardDate, _party: r.recipientName }))
      ], cols: [
        { key: '_type', label: t('field.type') }, { key: '_num', label: t('field.number') }, { key: '_dt', label: t('field.date'), value: (r) => formatDate(r._dt, lang) },
        { key: '_party', label: t('field.party') }, { key: 'subject', label: t('field.subject') }, { key: 'fileNumber', label: t('field.fileNo') }, { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) }
      ]},
      tasks: { title: t('nav.tasks'), rows: tasks.filter((tk) => isDateInRange(tk.dueDate || tk.createdAt, cfg.from, cfg.to)), cols: [
        { key: 'title', label: t('tsk.fieldTitle') }, { key: 'category', label: t('field.category') }, { key: 'priority', label: t('field.priority'), value: (r) => labelPriority(r.priority) },
        { key: 'dueDate', label: t('field.dueDate'), value: (r) => formatDate(r.dueDate, lang) }, { key: 'assignedUserName', label: t('field.assignee') }, { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) }
      ]}
    };
    const ds = datasets[cfg.target] || datasets.inward;
    if (!cfg.selectedCols || !cfg.selectedCols.every((k) => ds.cols.some((c) => c.key === k))) cfg.selectedCols = ds.cols.map((c) => c.key);
    const activeCols = cfg.selectedCols.map((k) => ds.cols.find((c) => c.key === k)).filter(Boolean);
    const effectiveTitle = cfg.reportTitle.trim() || ds.title;
    const refRec = inward.find((r) => r.id === cfg.certRefId) || inward[0];
    const certBodyHtml = refRec ? `
      <div class="cert-box">
        <div class="cert-heading"><h2>${escapeHtml(t('prt.certHeading'))}</h2><p>${escapeHtml(cfg.officeName)}</p></div>
        <p>This is to certify that the official correspondence bearing Inward Reference <strong><span class="mono">${escapeHtml(refRec.inwardNumber)}</span></strong> dated <strong>${escapeHtml(formatDate(refRec.inwardDate, lang))}</strong>, received from <strong>${escapeHtml(refRec.senderName)}</strong> regarding <em>"${escapeHtml(refRec.subject)}"</em>, has been duly registered in the official correspondence system of this office under category <strong>${escapeHtml(labelCategory(refRec.category))}</strong>.</p>
        <p>Current Office Status: <strong>${escapeHtml(labelStatus(refRec.status))}</strong>${refRec.fileNumber ? ` &nbsp;|&nbsp; File Ref: <span class="mono"><strong>${escapeHtml(refRec.fileNumber)}</strong></span>` : ''}</p>
        <div class="sig-row" style="margin-top:52px;"><div><div>Date: <strong>${escapeHtml(formatDate(new Date().toISOString(), lang))}</strong></div><div>Place: ${escapeHtml(cfg.officeName)}</div></div><div style="text-align:center;"><div style="border-top:1px solid #0F172A; padding-top:6px; min-width:210px;"><strong>${escapeHtml(cfg.certOfficer || 'Authorized Officer')}</strong><br /><span>${escapeHtml(cfg.certDesignation || '')}</span></div></div></div>
      </div>
    ` : '<p>No inward records available to issue a certificate.</p>';

    const previewSrcDoc = cfg.mode === 'register'
      ? buildPrintableHtml({ title: effectiveTitle, bodyHtml: buildRegisterTableHtml({ columns: activeCols, rows: ds.rows }), orientation: cfg.orientation, fontSize: cfg.fontSize, officeName: cfg.officeName, customHeader: cfg.customHeader, customFooter: cfg.customFooter, showPageNumbers: cfg.showPageNumbers, includeToolbar: false })
      : buildPrintableHtml({ title: t('prt.certTitle'), bodyHtml: certBodyHtml, orientation: 'portrait', fontSize: 12.5, officeName: cfg.officeName, customHeader: cfg.customHeader, customFooter: cfg.customFooter, showPageNumbers: false, includeToolbar: false });

    container.innerHTML = `
      <div class="page-header">
        <div><h1 class="page-title">${escapeHtml(t('prt.title'))}</h1><p class="page-subtitle">${escapeHtml(t('prt.subtitle'))}</p></div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary" id="btn-prt-csv" ${cfg.mode !== 'register' ? 'disabled' : ''}>${iconSvg('file-spreadsheet', 15)} ${escapeHtml(t('ana.exportCsv'))}</button>
          <button type="button" class="btn btn-primary" id="btn-prt-launch">${iconSvg('printer', 16)} ${escapeHtml(t('prt.printBtn'))}</button>
        </div>
      </div>
      <div class="tabs-bar" style="margin-bottom:1rem;">
        <button type="button" class="tab-pill ${cfg.mode === 'register' ? 'active' : ''}" data-pmode="register">${iconSvg('printer', 14)} ${escapeHtml(t('prt.tabRegister'))}</button>
        <button type="button" class="tab-pill ${cfg.mode === 'certificate' ? 'active' : ''}" data-pmode="certificate">${iconSvg('award', 14)} ${escapeHtml(t('prt.tabCert'))}</button>
      </div>
      <div class="print-layout">
        <section class="card">
          <div class="card-header"><h3 class="card-title">${escapeHtml(t('prt.configuration'))}</h3></div>
          <div class="card-body" style="display:grid; gap:0.75rem;">
            ${cfg.mode === 'register' ? `
              <div class="form-field"><label class="form-label">${escapeHtml(t('ana.dataset'))}</label><select id="prt-target" class="select">${['inward', 'worksheets', 'outward', 'master', 'pending', 'tasks'].map((k) => `<option value="${k}" ${cfg.target === k ? 'selected' : ''}>${escapeHtml(t(`nav.${k}`))}</option>`).join('')}</select></div>
              <div class="grid-2"><div class="form-field"><label class="form-label">${escapeHtml(t('dash.filter.from'))}</label><input type="date" id="prt-from" class="input" value="${escapeHtml(cfg.from)}" /></div><div class="form-field"><label class="form-label">${escapeHtml(t('dash.filter.to'))}</label><input type="date" id="prt-to" class="input" value="${escapeHtml(cfg.to)}" /></div></div>
              <div class="grid-2"><div class="form-field"><label class="form-label">${escapeHtml(t('prt.orientation'))}</label><select id="prt-orient" class="select"><option value="portrait" ${cfg.orientation === 'portrait' ? 'selected' : ''}>Portrait</option><option value="landscape" ${cfg.orientation === 'landscape' ? 'selected' : ''}>Landscape</option></select></div><div class="form-field"><label class="form-label">${escapeHtml(t('prt.fontSize'))}</label><input type="number" id="prt-font" class="input" min="8" max="15" step="0.5" value="${cfg.fontSize}" /></div></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.officeName'))}</label><input type="text" id="prt-office" class="input" value="${escapeHtml(cfg.officeName)}" /></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.registerTitle'))}</label><input type="text" id="prt-title" class="input" placeholder="${escapeHtml(ds.title)}" value="${escapeHtml(cfg.reportTitle)}" /></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.customHeader'))}</label><input type="text" id="prt-header" class="input" value="${escapeHtml(cfg.customHeader)}" /></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.customFooter'))}</label><input type="text" id="prt-footer" class="input" value="${escapeHtml(cfg.customFooter)}" /></div>
              <label class="checkbox-row"><input type="checkbox" id="prt-pagenums" ${cfg.showPageNumbers ? 'checked' : ''} /><span>${escapeHtml(t('prt.pageNumbers'))}</span></label>
              <div style="border-top:1px solid var(--border-subtle); padding-top:0.65rem;"><label class="form-label" style="margin-bottom:0.4rem;">${escapeHtml(t('ana.chooseColumns'))}</label><div style="display:grid; gap:0.25rem; max-height:220px; overflow-y:auto;">${ds.cols.map((c) => {
                const checked = cfg.selectedCols.includes(c.key), idx = cfg.selectedCols.indexOf(c.key);
                return `<div class="reorder-row"><label class="checkbox-row" style="flex:1; min-height:26px;"><input type="checkbox" class="prt-col-cb" value="${escapeHtml(c.key)}" ${checked ? 'checked' : ''} /><span style="font-size:0.82rem;">${escapeHtml(c.label)}</span></label>${checked ? `<button type="button" class="btn btn-ghost btn-sm" data-pmove="up" data-pkey="${escapeHtml(c.key)}" ${idx <= 0 ? 'disabled' : ''}>${iconSvg('arrow-up', 12)}</button><button type="button" class="btn btn-ghost btn-sm" data-pmove="down" data-pkey="${escapeHtml(c.key)}" ${idx === cfg.selectedCols.length - 1 ? 'disabled' : ''}>${iconSvg('arrow-down', 12)}</button>` : ''}</div>`;
              }).join('')}</div></div>
            ` : `
              <div class="form-field"><label class="form-label">${escapeHtml(t('nav.inward'))}</label><select id="cert-ref" class="select">${inward.map((r) => `<option value="${escapeHtml(r.id)}" ${cfg.certRefId === r.id ? 'selected' : ''}>${escapeHtml(r.inwardNumber)} — ${escapeHtml(r.senderName)}</option>`).join('')}</select></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.officeName'))}</label><input type="text" id="cert-office" class="input" value="${escapeHtml(cfg.officeName)}" /></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.certOfficer'))}</label><input type="text" id="cert-officer" class="input" value="${escapeHtml(cfg.certOfficer)}" /></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.certDesignation'))}</label><input type="text" id="cert-desig" class="input" value="${escapeHtml(cfg.certDesignation)}" /></div>
            `}
            <button type="button" class="btn btn-secondary btn-sm" id="btn-prt-refresh">${iconSvg('refresh', 14)} ${escapeHtml(t('prt.updatePreview'))}</button>
          </div>
        </section>
        <section class="card">
          <div class="card-header"><h3 class="card-title">${escapeHtml(t('prt.livePreview'))}</h3><span class="badge badge-neutral tabular">${cfg.mode === 'register' ? `${ds.rows.length} ${t('common.records')}` : 'A4 Portrait'}</span></div>
          <div class="card-body" style="padding:0.65rem; background:#E2E8F0;"><iframe id="print-preview-frame" title="Print Preview" class="print-preview-frame"></iframe></div>
        </section>
      </div>
    `;
    const iframe = container.querySelector('#print-preview-frame');
    if (iframe) iframe.srcdoc = previewSrcDoc;
    container.querySelectorAll('[data-pmode]').forEach((b) => b.addEventListener('click', () => { cfg.mode = b.dataset.pmode; loadAndRender(); }));
    container.querySelector('#prt-target')?.addEventListener('change', (e) => { cfg.target = e.target.value; cfg.selectedCols = null; loadAndRender(); });
    container.querySelectorAll('.prt-col-cb').forEach((cb) => cb.addEventListener('change', () => {
      if (cb.checked && !cfg.selectedCols.includes(cb.value)) cfg.selectedCols.push(cb.value);
      else if (!cb.checked && cfg.selectedCols.length > 1) cfg.selectedCols = cfg.selectedCols.filter((k) => k !== cb.value);
      loadAndRender();
    }));
    container.querySelectorAll('[data-pmove]').forEach((btn) => btn.addEventListener('click', () => {
      const idx = cfg.selectedCols.indexOf(btn.dataset.pkey), swap = btn.dataset.pmove === 'up' ? idx - 1 : idx + 1;
      if (idx === -1 || swap < 0 || swap >= cfg.selectedCols.length) return;
      const tmp = cfg.selectedCols[idx]; cfg.selectedCols[idx] = cfg.selectedCols[swap]; cfg.selectedCols[swap] = tmp; loadAndRender();
    }));
    const syncInputs = () => {
      if (cfg.mode === 'register') {
        cfg.from = container.querySelector('#prt-from')?.value || ''; cfg.to = container.querySelector('#prt-to')?.value || '';
        cfg.orientation = container.querySelector('#prt-orient')?.value || 'landscape'; cfg.fontSize = Number(container.querySelector('#prt-font')?.value) || 10.5;
        cfg.officeName = container.querySelector('#prt-office')?.value || ''; cfg.reportTitle = container.querySelector('#prt-title')?.value || '';
        cfg.customHeader = container.querySelector('#prt-header')?.value || ''; cfg.customFooter = container.querySelector('#prt-footer')?.value || '';
        cfg.showPageNumbers = Boolean(container.querySelector('#prt-pagenums')?.checked);
      } else {
        cfg.certRefId = container.querySelector('#cert-ref')?.value || ''; cfg.officeName = container.querySelector('#cert-office')?.value || '';
        cfg.certOfficer = container.querySelector('#cert-officer')?.value || ''; cfg.certDesignation = container.querySelector('#cert-desig')?.value || '';
      }
    };
    container.querySelector('#btn-prt-refresh')?.addEventListener('click', () => { syncInputs(); loadAndRender(); });
    container.querySelector('#btn-prt-csv')?.addEventListener('click', () => { exportToCsv({ filename: `TapalSetu_${cfg.target}`, columns: activeCols, rows: ds.rows }); showToast('CSV exported.', { type: 'success' }); });
    container.querySelector('#btn-prt-launch')?.addEventListener('click', () => {
      syncInputs();
      if (cfg.mode === 'register') {
        printHtmlDocument({ title: cfg.reportTitle.trim() || ds.title, bodyHtml: buildRegisterTableHtml({ columns: activeCols, rows: ds.rows }), orientation: cfg.orientation, fontSize: cfg.fontSize, officeName: cfg.officeName, customHeader: cfg.customHeader, customFooter: cfg.customFooter, showPageNumbers: cfg.showPageNumbers });
      } else {
        printHtmlDocument({ title: t('prt.certTitle'), bodyHtml: certBodyHtml, orientation: 'portrait', fontSize: 12.5, officeName: cfg.officeName, customHeader: cfg.customHeader, customFooter: cfg.customFooter, showPageNumbers: false });
      }
    });
  }
  await loadAndRender();
}
