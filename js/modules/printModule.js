/**
 * Phase 4 — Official Gujarat Government Print & Export Manager
 * Features:
 * - Letterhead register print (combined No. & Date cells + circled Sr.No ① for Disposed/Filed)
 * - Official Gujarati & English Round PNG Office Seals (corner stamp + centered certificate seal)
 * - Auto-appended Register Certification Page (પાના નં. 1 થી N) with estimated page count
 * - 4-slot Header/Footer configurator (Header Left/Right, Footer Left/Right)
 * - Independent Report, Header/Footer & Certificate font sizes
 * - Drag-and-Drop Column Picker + live A4 iframe preview + UTF-8 BOM CSV export
 */
import { dbService, STORES } from '../services/db.js';
import { formatCustomFieldValue, getCustomFieldsFor } from '../services/customFieldService.js';
import { exportToCsv } from '../services/backupService.js';
import { state } from '../core/state.js';
import { getLang, labelCategory, labelPriority, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, isDateInRange } from '../utils/date.js';
import {
  DEFAULT_HF_CONFIG,
  buildLetterheadRegisterTableHtml,
  buildPrintableHtml,
  buildRegisterCertificateHtml,
  buildRegisterTableHtml,
  estimateRegisterPages,
  printHtmlDocument
} from '../utils/print.js';
import { getOfficialSealDataUri } from '../utils/sealHelper.js';
import { getOrderedVisibleColumns, openColumnPickerModal } from '../components/columnPicker.js';
import { iconSvg } from '../components/icons.js';
import { showToast } from '../components/toast.js';
import { loadingStateHtml } from '../components/stateViews.js';

const PRINT_PREFS_KEY = 'tapalsetu_print_prefs_v4';

function loadPrintPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PRINT_PREFS_KEY) || '{}');
  } catch {
    return {};
  }
}

function savePrintPrefs(obj) {
  try {
    localStorage.setItem(PRINT_PREFS_KEY, JSON.stringify(obj));
  } catch { /* ignore */ }
}

const HF_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'office', label: 'Office Name' },
  { value: 'register', label: 'Register / Report Name' },
  { value: 'page', label: 'Page X of Y' },
  { value: 'custom', label: 'Custom Text' }
];

export async function renderPrintModule(container) {
  container.innerHTML = loadingStateHtml();
  const office = state.get('officeSettings') || {};
  const session = state.get('session');
  const saved = loadPrintPrefs();

  const cfg = {
    mode: 'register', // register | certificate
    target: saved.target || 'inward',
    from: '',
    to: '',
    orientation: saved.orientation || 'landscape',
    fontSize: Number(saved.fontSize) || 11,
    hfFontSize: Number(saved.hfFontSize) || 9,
    certFontSize: Number(saved.certFontSize) || 15,
    letterheadMode: saved.letterheadMode !== false,
    showCornerSeal: saved.showCornerSeal !== false,
    autoAppendCert: saved.autoAppendCert !== false,
    officeName: saved.officeName || (getLang() === 'gu' ? (office.officeNameGu || office.officeNameEn) : (office.officeNameEn || office.officeNameGu)),
    reportTitle: '',
    customHeader: saved.customHeader || '',
    hfConfig: { ...DEFAULT_HF_CONFIG, ...(saved.hfConfig || {}) },
    certOfficer: saved.certOfficer ?? (session?.user?.name || ''),
    certDesignation: saved.certDesignation || 'Competent Authority / Officer',
    certRefId: ''
  };

  async function loadAndRender() {
    const lang = getLang();
    const [inward, worksheets, outward, tasks, customFields, sealDataUri] = await Promise.all([
      dbService.getAll(STORES.INWARD),
      dbService.getAll(STORES.WORKSHEETS),
      dbService.getAll(STORES.OUTWARD),
      dbService.getAll(STORES.TASKS),
      getCustomFieldsFor('both', { flag: 'showInExport' }),
      getOfficialSealDataUri(lang, cfg.officeName)
    ]);

    const datasets = {
      inward: {
        title: t('nav.inward'),
        rows: inward.filter((r) => isDateInRange(r.inwardDate, cfg.from, cfg.to)),
        cols: [
          { key: 'inwardNumber', label: t('inw.inwardNumber') },
          { key: 'inwardDate', label: t('inw.inwardDate'), value: (r) => formatDate(r.inwardDate, lang) },
          { key: 'senderOutwardNumber', label: t('inw.senderOutwardNo') },
          { key: 'senderOutwardDate', label: t('inw.senderOutwardDate'), value: (r) => formatDate(r.senderOutwardDate, lang) },
          { key: 'senderName', label: t('inw.senderName') },
          { key: 'subject', label: t('field.subject') },
          { key: 'category', label: t('field.category'), value: (r) => labelCategory(r.category) },
          { key: 'receivingMethod', label: t('inw.receivingMethod') },
          { key: 'branch', label: t('field.branch') },
          { key: 'fileNumber', label: t('field.fileNo') },
          { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) },
          ...customFields.filter((f) => f.appliesTo === 'inward' || f.appliesTo === 'both').map((f) => ({
            key: `cf_${f.id}`,
            label: f.name,
            value: (r) => formatCustomFieldValue(f, r.customFields?.[f.id])
          }))
        ]
      },
      worksheets: {
        title: t('nav.worksheets'),
        rows: worksheets.filter((r) => isDateInRange(r.worksheetDate, cfg.from, cfg.to)),
        cols: [
          { key: 'worksheetNumber', label: t('wks.worksheetNumber') },
          { key: 'worksheetDate', label: t('wks.worksheetDate'), value: (r) => formatDate(r.worksheetDate, lang) },
          { key: 'branch', label: t('wks.branchTable') },
          { key: 'inwardNumber', label: t('wks.ourInwardNo') },
          { key: 'inwardDate', label: t('wks.ourInwardDate'), value: (r) => formatDate(r.inwardDate, lang) },
          { key: 'senderName', label: t('inw.senderName') },
          { key: 'subject', label: t('field.subject') },
          { key: 'fileNumber', label: t('field.fileNo') },
          { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) }
        ]
      },
      outward: {
        title: t('nav.outward'),
        rows: outward.filter((r) => isDateInRange(r.outwardDate, cfg.from, cfg.to)),
        cols: [
          { key: 'outwardNumber', label: t('out.outwardNumber') },
          { key: 'outwardDate', label: t('out.outwardDate'), value: (r) => formatDate(r.outwardDate, lang) },
          { key: 'recipientName', label: t('out.recipientName') },
          { key: 'subject', label: t('field.subject') },
          { key: 'dispatchMethod', label: t('out.dispatchMethod') },
          { key: 'relatedInwardNumber', label: t('out.relatedInwardNo') },
          { key: 'fileNumber', label: t('field.fileNo') },
          { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) },
          ...customFields.filter((f) => f.appliesTo === 'outward' || f.appliesTo === 'both').map((f) => ({
            key: `cf_${f.id}`,
            label: f.name,
            value: (r) => formatCustomFieldValue(f, r.customFields?.[f.id])
          }))
        ]
      },
      pending: {
        title: t('nav.pending'),
        rows: inward.filter((r) => r.status !== 'disposed' && isDateInRange(r.inwardDate, cfg.from, cfg.to)),
        cols: [
          { key: 'inwardNumber', label: t('inw.inwardNumber') },
          { key: 'inwardDate', label: t('inw.inwardDate'), value: (r) => formatDate(r.inwardDate, lang) },
          { key: 'senderName', label: t('inw.senderName') },
          { key: 'subject', label: t('field.subject') },
          { key: 'priority', label: t('field.priority'), value: (r) => labelPriority(r.priority) },
          { key: 'branch', label: t('field.branch') },
          { key: 'assignedName', label: t('field.assignee') },
          { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) }
        ]
      },
      master: {
        title: t('nav.master'),
        rows: [
          ...inward.filter((r) => isDateInRange(r.inwardDate, cfg.from, cfg.to)).map((r) => ({ ...r, _type: t('nav.inward'), _num: r.inwardNumber, _dt: r.inwardDate, _party: r.senderName })),
          ...worksheets.filter((r) => isDateInRange(r.worksheetDate, cfg.from, cfg.to)).map((r) => ({ ...r, _type: t('nav.worksheets'), _num: r.worksheetNumber, _dt: r.worksheetDate, _party: r.branch })),
          ...outward.filter((r) => isDateInRange(r.outwardDate, cfg.from, cfg.to)).map((r) => ({ ...r, _type: t('nav.outward'), _num: r.outwardNumber, _dt: r.outwardDate, _party: r.recipientName }))
        ],
        cols: [
          { key: '_type', label: t('field.type') },
          { key: '_num', label: t('field.number') },
          { key: '_dt', label: t('field.date'), value: (r) => formatDate(r._dt, lang) },
          { key: '_party', label: t('field.party') },
          { key: 'subject', label: t('field.subject') },
          { key: 'fileNumber', label: t('field.fileNo') },
          { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) }
        ]
      },
      tasks: {
        title: t('nav.tasks'),
        rows: tasks.filter((tk) => isDateInRange(tk.dueDate || tk.createdAt, cfg.from, cfg.to)),
        cols: [
          { key: 'title', label: t('tsk.fieldTitle') },
          { key: 'category', label: t('field.category') },
          { key: 'priority', label: t('field.priority'), value: (r) => labelPriority(r.priority) },
          { key: 'dueDate', label: t('field.dueDate'), value: (r) => formatDate(r.dueDate, lang) },
          { key: 'assignedUserName', label: t('field.assignee') },
          { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) }
        ]
      }
    };

    const ds = datasets[cfg.target] || datasets.inward;
    const activeCols = getOrderedVisibleColumns(`print_${cfg.target}`, ds.cols);
    const effectiveTitle = cfg.reportTitle.trim() || ds.title;
    const estPages = estimateRegisterPages(ds.rows.length, { orientation: cfg.orientation, fontSize: cfg.fontSize });

    const disposedCount = ds.rows.filter((r) => ['disposed', 'filed', 'completed', 'dispatched', 'closed'].includes(String(r.status || '').toLowerCase())).length;
    const summaryStats = [
      { label: t('common.records'), value: ds.rows.length },
      { label: labelStatus('disposed'), value: disposedCount },
      { label: labelStatus('pending'), value: Math.max(0, ds.rows.length - disposedCount) }
    ];

    const registerBodyHtml = cfg.letterheadMode
      ? buildLetterheadRegisterTableHtml({ columns: activeCols, rows: ds.rows, summaryStats })
      : buildRegisterTableHtml({ columns: activeCols, rows: ds.rows });

    const autoCertHtml = cfg.autoAppendCert
      ? buildRegisterCertificateHtml({
          totalPages: estPages,
          registerTitle: effectiveTitle,
          officeName: cfg.officeName,
          officerName: cfg.certOfficer || session?.user?.name || '',
          officerDesignation: cfg.certDesignation,
          sealDataUri,
          lang
        })
      : '';

    const refRec = inward.find((r) => r.id === cfg.certRefId) || inward[0];
    const singleCertHtml = refRec ? `
      <div class="cert-box">
        <div class="cert-heading">
          <h2>${escapeHtml(t('prt.certHeading'))}</h2>
          <p>${escapeHtml(cfg.officeName)}</p>
        </div>
        <p>
          ${lang === 'gu'
            ? `આથી પ્રમાણિત કરવામાં આવે છે કે આવક ક્રમાંક <strong><span class="mono">${escapeHtml(refRec.inwardNumber)}</span></strong> તારીખ <strong>${escapeHtml(formatDate(refRec.inwardDate, lang))}</strong>, મોકલનાર <strong>${escapeHtml(refRec.senderName)}</strong>, વિષય <em>"${escapeHtml(refRec.subject)}"</em> અત્રેની કચેરીમાં કેટેગરી <strong>${escapeHtml(labelCategory(refRec.category))}</strong> હેઠળ વિધિવત નોંધાયેલ છે.`
            : `This is to certify that official correspondence bearing Inward Reference <strong><span class="mono">${escapeHtml(refRec.inwardNumber)}</span></strong> dated <strong>${escapeHtml(formatDate(refRec.inwardDate, lang))}</strong>, received from <strong>${escapeHtml(refRec.senderName)}</strong> regarding <em>"${escapeHtml(refRec.subject)}"</em>, has been duly registered under category <strong>${escapeHtml(labelCategory(refRec.category))}</strong>.`}
        </p>
        <p>${escapeHtml(t('field.status'))}: <strong>${escapeHtml(labelStatus(refRec.status))}</strong>${refRec.fileNumber ? ` &nbsp;|&nbsp; ${escapeHtml(t('field.fileNo'))}: <span class="mono"><strong>${escapeHtml(refRec.fileNumber)}</strong></span>` : ''}</p>
        <div class="sig-row" style="margin-top:40px;">
          <div>
            <div>${escapeHtml(t('field.date'))}: <strong>${escapeHtml(formatDate(new Date().toISOString(), lang))}</strong></div>
            <div>${escapeHtml(cfg.officeName)}</div>
          </div>
          ${sealDataUri ? `<div style="width:120px; height:120px;"><img src="${sealDataUri}" alt="Official Seal" style="width:100%; height:100%; object-fit:contain;" /></div>` : ''}
          <div style="text-align:center;">
            <div style="border-top:1px solid #0F172A; padding-top:6px; min-width:190px;">
              <strong>${escapeHtml(cfg.certOfficer || 'Authorized Officer')}</strong><br />
              <span>${escapeHtml(cfg.certDesignation || '')}</span>
            </div>
          </div>
        </div>
      </div>
    ` : '<p>No inward records available to issue a certificate.</p>';

    const previewSrcDoc = cfg.mode === 'register'
      ? buildPrintableHtml({
          title: effectiveTitle,
          bodyHtml: registerBodyHtml,
          orientation: cfg.orientation,
          fontSize: cfg.fontSize,
          hfFontSize: cfg.hfFontSize,
          certFontSize: cfg.certFontSize,
          officeName: cfg.officeName,
          customHeader: cfg.customHeader,
          hfConfig: cfg.hfConfig,
          showCornerSeal: cfg.showCornerSeal,
          sealDataUri,
          certificateHtml: autoCertHtml,
          includeToolbar: false
        })
      : buildPrintableHtml({
          title: t('prt.certTitle'),
          bodyHtml: singleCertHtml,
          orientation: 'portrait',
          fontSize: 12,
          hfFontSize: cfg.hfFontSize,
          certFontSize: cfg.certFontSize,
          officeName: cfg.officeName,
          customHeader: cfg.customHeader,
          hfConfig: cfg.hfConfig,
          showCornerSeal: false,
          sealDataUri,
          includeToolbar: false
        });

    const renderHfSlot = (slotKey, label) => {
      const val = cfg.hfConfig[slotKey] || 'none';
      const customVal = cfg.hfConfig[`${slotKey}Custom`] || '';
      return `
        <div class="form-field">
          <label class="form-label" style="font-size:0.74rem;">${escapeHtml(label)}</label>
          <select class="select hf-slot-sel" data-hf-slot="${slotKey}" style="min-height:34px; font-size:0.82rem;">
            ${HF_OPTIONS.map((o) => `<option value="${o.value}" ${val === o.value ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
          </select>
          <input type="text" class="input hf-slot-custom" data-hf-custom="${slotKey}" value="${escapeHtml(customVal)}"
            placeholder="Custom text..." style="min-height:32px; font-size:0.8rem; display:${val === 'custom' ? 'block' : 'none'};" />
        </div>
      `;
    };

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(t('prt.title'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('prt.subtitle'))}</p>
        </div>
        <div class="page-actions">
          ${cfg.mode === 'register' ? `
            <button type="button" class="btn btn-secondary btn-sm" id="btn-prt-cols">
              ${iconSvg('columns', 15)} ${escapeHtml(t('ana.chooseColumns'))} (${activeCols.length})
            </button>
          ` : ''}
          <button type="button" class="btn btn-secondary btn-sm" id="btn-prt-csv" ${cfg.mode !== 'register' ? 'disabled' : ''}>
            ${iconSvg('file-spreadsheet', 15)} ${escapeHtml(t('ana.exportCsv'))}
          </button>
          <button type="button" class="btn btn-primary" id="btn-prt-launch">
            ${iconSvg('printer', 16)} ${escapeHtml(t('prt.printBtn'))}
          </button>
        </div>
      </div>

      <div class="tabs-bar" style="margin-bottom:1rem;">
        <button type="button" class="tab-pill ${cfg.mode === 'register' ? 'active' : ''}" data-pmode="register">${iconSvg('printer', 14)} ${escapeHtml(t('prt.tabRegister'))}</button>
        <button type="button" class="tab-pill ${cfg.mode === 'certificate' ? 'active' : ''}" data-pmode="certificate">${iconSvg('award', 14)} ${escapeHtml(t('prt.tabCert'))}</button>
      </div>

      <div class="print-layout">
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">${escapeHtml(t('prt.configuration'))}</h3>
            <span class="badge badge-brand tabular">PNG Seal · ${lang.toUpperCase()}</span>
          </div>
          <div class="card-body" style="display:grid; gap:0.75rem;">
            ${cfg.mode === 'register' ? `
              <div class="form-field">
                <label class="form-label">${escapeHtml(t('ana.dataset'))}</label>
                <select id="prt-target" class="select">
                  ${['inward', 'worksheets', 'outward', 'master', 'pending', 'tasks'].map((k) => `<option value="${k}" ${cfg.target === k ? 'selected' : ''}>${escapeHtml(t(`nav.${k}`))}</option>`).join('')}
                </select>
              </div>
              <div class="grid-2">
                <div class="form-field"><label class="form-label">${escapeHtml(t('dash.filter.from'))}</label><input type="date" id="prt-from" class="input" value="${escapeHtml(cfg.from)}" /></div>
                <div class="form-field"><label class="form-label">${escapeHtml(t('dash.filter.to'))}</label><input type="date" id="prt-to" class="input" value="${escapeHtml(cfg.to)}" /></div>
              </div>
              <div class="grid-2">
                <div class="form-field">
                  <label class="form-label">${escapeHtml(t('prt.orientation'))}</label>
                  <select id="prt-orient" class="select">
                    <option value="portrait" ${cfg.orientation === 'portrait' ? 'selected' : ''}>Portrait</option>
                    <option value="landscape" ${cfg.orientation === 'landscape' ? 'selected' : ''}>Landscape</option>
                  </select>
                </div>
                <div class="form-field">
                  <label class="form-label">${escapeHtml(t('prt.fontSize'))}</label>
                  <input type="number" id="prt-font" class="input" min="8" max="20" step="0.5" value="${cfg.fontSize}" />
                </div>
              </div>
              <div class="grid-2">
                <div class="form-field">
                  <label class="form-label">${escapeHtml(t('prt.hfFontSize'))}</label>
                  <input type="number" id="prt-hf-font" class="input" min="6" max="16" step="1" value="${cfg.hfFontSize}" />
                </div>
                <div class="form-field">
                  <label class="form-label">${escapeHtml(t('prt.certFontSize'))}</label>
                  <input type="number" id="prt-cert-font" class="input" min="10" max="28" step="1" value="${cfg.certFontSize}" />
                </div>
              </div>

              <div style="display:grid; gap:0.25rem; padding:0.65rem; border:1px solid var(--border-subtle); border-radius:var(--radius-md); background:var(--bg-subtle);">
                <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" id="prt-letterhead" ${cfg.letterheadMode ? 'checked' : ''} /><span style="font-size:0.83rem;"><strong>${escapeHtml(t('prt.letterheadMode'))}</strong></span></label>
                <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" id="prt-corner-seal" ${cfg.showCornerSeal ? 'checked' : ''} /><span style="font-size:0.83rem;">${escapeHtml(t('prt.cornerSeal'))}</span></label>
                <label class="checkbox-row" style="min-height:26px;"><input type="checkbox" id="prt-auto-cert" ${cfg.autoAppendCert ? 'checked' : ''} /><span style="font-size:0.83rem;">${escapeHtml(t('prt.autoCert'))} (1–${estPages})</span></label>
              </div>

              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.officeName'))}</label><input type="text" id="prt-office" class="input" value="${escapeHtml(cfg.officeName)}" /></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.registerTitle'))}</label><input type="text" id="prt-title" class="input" placeholder="${escapeHtml(ds.title)}" value="${escapeHtml(cfg.reportTitle)}" /></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.certOfficer'))}</label><input type="text" id="prt-cert-officer" class="input" value="${escapeHtml(cfg.certOfficer)}" /></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.certDesignation'))}</label><input type="text" id="prt-cert-desig" class="input" value="${escapeHtml(cfg.certDesignation)}" /></div>

              <div style="border-top:1px solid var(--border-subtle); padding-top:0.65rem;">
                <label class="form-label" style="margin-bottom:0.5rem;">${escapeHtml(t('prt.hfSlotsTitle'))}</label>
                <div class="grid-2" style="gap:0.55rem;">
                  ${renderHfSlot('headerLeft', 'Header Left')}
                  ${renderHfSlot('headerRight', 'Header Right')}
                  ${renderHfSlot('footerLeft', 'Footer Left')}
                  ${renderHfSlot('footerRight', 'Footer Right')}
                </div>
              </div>
            ` : `
              <div class="form-field"><label class="form-label">${escapeHtml(t('nav.inward'))}</label><select id="cert-ref" class="select">${inward.map((r) => `<option value="${escapeHtml(r.id)}" ${cfg.certRefId === r.id ? 'selected' : ''}>${escapeHtml(r.inwardNumber)} — ${escapeHtml(r.senderName)}</option>`).join('')}</select></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.officeName'))}</label><input type="text" id="cert-office" class="input" value="${escapeHtml(cfg.officeName)}" /></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.certOfficer'))}</label><input type="text" id="cert-officer" class="input" value="${escapeHtml(cfg.certOfficer)}" /></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.certDesignation'))}</label><input type="text" id="cert-desig" class="input" value="${escapeHtml(cfg.certDesignation)}" /></div>
              <div class="form-field"><label class="form-label">${escapeHtml(t('prt.certFontSize'))}</label><input type="number" id="cert-font-single" class="input" min="10" max="28" value="${cfg.certFontSize}" /></div>
            `}
            <button type="button" class="btn btn-primary btn-sm" id="btn-prt-refresh">${iconSvg('refresh', 14)} ${escapeHtml(t('prt.updatePreview'))}</button>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h3 class="card-title">${escapeHtml(t('prt.livePreview'))}</h3>
            <div style="display:flex; gap:0.4rem; align-items:center;">
              <span class="badge badge-neutral tabular">${cfg.mode === 'register' ? `${ds.rows.length} ${t('common.records')} · ~${estPages}p` : 'A4 Portrait'}</span>
              ${cfg.autoAppendCert && cfg.mode === 'register' ? `<span class="badge badge-success">+ Certificate</span>` : ''}
            </div>
          </div>
          <div class="card-body" style="padding:0.65rem; background:#E2E8F0;">
            <iframe id="print-preview-frame" title="Print Preview" class="print-preview-frame"></iframe>
          </div>
        </section>
      </div>
    `;

    const iframe = container.querySelector('#print-preview-frame');
    if (iframe) iframe.srcdoc = previewSrcDoc;

    container.querySelectorAll('[data-pmode]').forEach((b) => b.addEventListener('click', () => { cfg.mode = b.dataset.pmode; loadAndRender(); }));
    container.querySelector('#prt-target')?.addEventListener('change', (e) => { cfg.target = e.target.value; loadAndRender(); });

    container.querySelectorAll('.hf-slot-sel').forEach((sel) => {
      sel.addEventListener('change', () => {
        const slot = sel.dataset.hfSlot;
        const customInput = container.querySelector(`[data-hf-custom="${slot}"]`);
        if (customInput) customInput.style.display = sel.value === 'custom' ? 'block' : 'none';
      });
    });

    container.querySelector('#btn-prt-cols')?.addEventListener('click', () => {
      openColumnPickerModal({
        datasetKey: `print_${cfg.target}`,
        allCols: ds.cols,
        title: `${t('ana.chooseColumns')} — ${ds.title}`,
        onChange: () => loadAndRender()
      });
    });

    const syncInputs = () => {
      if (cfg.mode === 'register') {
        cfg.from = container.querySelector('#prt-from')?.value || '';
        cfg.to = container.querySelector('#prt-to')?.value || '';
        cfg.orientation = container.querySelector('#prt-orient')?.value || 'landscape';
        cfg.fontSize = Number(container.querySelector('#prt-font')?.value) || 11;
        cfg.hfFontSize = Number(container.querySelector('#prt-hf-font')?.value) || 9;
        cfg.certFontSize = Number(container.querySelector('#prt-cert-font')?.value) || 15;
        cfg.letterheadMode = Boolean(container.querySelector('#prt-letterhead')?.checked);
        cfg.showCornerSeal = Boolean(container.querySelector('#prt-corner-seal')?.checked);
        cfg.autoAppendCert = Boolean(container.querySelector('#prt-auto-cert')?.checked);
        cfg.officeName = container.querySelector('#prt-office')?.value || '';
        cfg.reportTitle = container.querySelector('#prt-title')?.value || '';
        cfg.certOfficer = container.querySelector('#prt-cert-officer')?.value || '';
        cfg.certDesignation = container.querySelector('#prt-cert-desig')?.value || '';
        ['headerLeft', 'headerRight', 'footerLeft', 'footerRight'].forEach((slot) => {
          cfg.hfConfig[slot] = container.querySelector(`[data-hf-slot="${slot}"]`)?.value || 'none';
          cfg.hfConfig[`${slot}Custom`] = container.querySelector(`[data-hf-custom="${slot}"]`)?.value || '';
        });
      } else {
        cfg.certRefId = container.querySelector('#cert-ref')?.value || '';
        cfg.officeName = container.querySelector('#cert-office')?.value || '';
        cfg.certOfficer = container.querySelector('#cert-officer')?.value || '';
        cfg.certDesignation = container.querySelector('#cert-desig')?.value || '';
        cfg.certFontSize = Number(container.querySelector('#cert-font-single')?.value) || 15;
      }
      savePrintPrefs(cfg);
    };

    container.querySelector('#btn-prt-refresh')?.addEventListener('click', () => {
      syncInputs();
      showToast(t('prt.previewUpdated'), { type: 'info' });
      loadAndRender();
    });

    container.querySelector('#btn-prt-csv')?.addEventListener('click', () => {
      exportToCsv({ filename: `TapalSetu_${cfg.target}`, columns: activeCols, rows: ds.rows });
      showToast('CSV exported (UTF-8 Gujarati safe).', { type: 'success' });
    });

    container.querySelector('#btn-prt-launch')?.addEventListener('click', async () => {
      syncInputs();
      const freshSeal = await getOfficialSealDataUri(lang, cfg.officeName);
      if (cfg.mode === 'register') {
        const freshTitle = cfg.reportTitle.trim() || ds.title;
        const freshBody = cfg.letterheadMode
          ? buildLetterheadRegisterTableHtml({ columns: activeCols, rows: ds.rows, summaryStats })
          : buildRegisterTableHtml({ columns: activeCols, rows: ds.rows });
        const freshEst = estimateRegisterPages(ds.rows.length, { orientation: cfg.orientation, fontSize: cfg.fontSize });
        const freshCert = cfg.autoAppendCert
          ? buildRegisterCertificateHtml({
              totalPages: freshEst,
              registerTitle: freshTitle,
              officeName: cfg.officeName,
              officerName: cfg.certOfficer || session?.user?.name || '',
              officerDesignation: cfg.certDesignation,
              sealDataUri: freshSeal,
              lang
            })
          : '';
        printHtmlDocument({
          title: freshTitle,
          bodyHtml: freshBody,
          orientation: cfg.orientation,
          fontSize: cfg.fontSize,
          hfFontSize: cfg.hfFontSize,
          certFontSize: cfg.certFontSize,
          officeName: cfg.officeName,
          customHeader: cfg.customHeader,
          hfConfig: cfg.hfConfig,
          showCornerSeal: cfg.showCornerSeal,
          sealDataUri: freshSeal,
          certificateHtml: freshCert
        });
      } else {
        printHtmlDocument({
          title: t('prt.certTitle'),
          bodyHtml: singleCertHtml,
          orientation: 'portrait',
          fontSize: 12,
          hfFontSize: cfg.hfFontSize,
          certFontSize: cfg.certFontSize,
          officeName: cfg.officeName,
          customHeader: cfg.customHeader,
          hfConfig: cfg.hfConfig,
          showCornerSeal: false,
          sealDataUri: freshSeal
        });
      }
    });
  }

  await loadAndRender();
}
