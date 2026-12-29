/**
 * Official Gujarat Government Register Print, Letterhead, PNG Round Seal & Auto-Certificate Engine
 * Features:
 * - Letterhead register format: combined No. & Date cells (Dt. DD-MM-YYYY) + circled Sr.No (①) for Filed/Disposed
 * - Official round PNG office seal (corner stamp on pages + centered seal on certificate)
 * - Auto-appended Gujarati/English Register Certification Page with estimated page range (પાના નં. 1 થી N)
 * - 4-slot @page Header/Footer configuration (Left/Right Header & Footer)
 * - Independent Report, Header/Footer & Certificate font sizes
 */
import { state } from '../core/state.js';
import { getLang } from '../core/i18n.js';
import { escapeHtml } from './dom.js';
import { formatDate, formatDateTime } from './date.js';

export const DEFAULT_HF_CONFIG = {
  headerLeft: 'none',
  headerRight: 'none',
  footerLeft: 'office',
  footerRight: 'page',
  headerLeftCustom: '',
  headerRightCustom: '',
  footerLeftCustom: '',
  footerRightCustom: ''
};

function escapeCssContent(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ');
}

function hfSlotToCssContent(slotVal, customVal, officeName, registerTitle) {
  if (slotVal === 'page') return '"Page " counter(page) " of " counter(pages)';
  if (slotVal === 'office') return `"${escapeCssContent(officeName)}"`;
  if (slotVal === 'register') return `"${escapeCssContent(registerTitle)}"`;
  if (slotVal === 'custom') return `"${escapeCssContent(customVal)}"`;
  return '""';
}

export function isDisposedStatus(status) {
  const s = String(status || '').toLowerCase();
  return s === 'disposed' || s === 'filed' || s === 'completed' || s === 'dispatched' || s === 'closed';
}

/**
 * Merges paired Number + Date columns for official Gujarat office letterhead layout
 */
export function mergeColumnsForLetterhead(columns = []) {
  const pairMap = {
    inwardNumber: 'inwardDate',
    worksheetNumber: 'worksheetDate',
    outwardNumber: 'outwardDate',
    senderOutwardNumber: 'senderOutwardDate',
    _num: '_dt'
  };
  const used = new Set();
  const merged = [];

  for (const col of columns) {
    if (used.has(col.key)) continue;
    const dateKey = pairMap[col.key];
    if (dateKey) {
      const dateCol = columns.find((c) => c.key === dateKey);
      used.add(col.key);
      if (dateCol) used.add(dateCol.key);
      merged.push({
        ...col,
        label: dateCol ? `${col.label} & Date` : col.label,
        _pairDateCol: dateCol || null
      });
    } else {
      merged.push(col);
    }
  }
  return merged;
}

export function buildRegisterTableHtml({ columns, rows }) {
  const ths = columns.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('');
  const trs = rows.map((row, idx) => {
    const tds = columns.map((c) => {
      const val = typeof c.value === 'function' ? c.value(row, idx) : (row[c.key] ?? '—');
      return `<td>${escapeHtml(val)}</td>`;
    }).join('');
    return `<tr>${tds}</tr>`;
  }).join('');
  return `<table><thead><tr>${ths}</tr></thead><tbody>${trs || `<tr><td colspan="${columns.length}" style="text-align:center;">No records</td></tr>`}</tbody></table>`;
}

/**
 * Official Letterhead Register Table:
 * - Combines paired No. & Date into single neat cells (No. + Dt. DD-MM-YYYY)
 * - Circles Sr.No (①) when record is Disposed/Filed/Completed vs plain Sr.No when Pending
 */
export function buildLetterheadRegisterTableHtml({ columns, rows, summaryStats = null }) {
  const hasStatus = columns.some((c) => c.key === 'status');
  const filteredCols = hasStatus ? columns.filter((c) => c.key !== 'status') : columns;
  const mergedCols = mergeColumnsForLetterhead(filteredCols);

  const summaryHtml = summaryStats ? `
    <div class="report-summary-box">
      ${summaryStats.map((s) => `<div class="summary-item"><span>${escapeHtml(s.label)}</span><strong>${escapeHtml(s.value)}</strong></div>`).join('')}
    </div>
  ` : '';

  const legendHtml = hasStatus
    ? `<p class="ws-status-legend">Sr.No in circle <span class="ws-srno-circle">1</span> = Disposed / Filed (નિકાલ થયેલ) &nbsp;|&nbsp; Plain Sr.No <strong>2</strong> = Pending (બાકી)</p>`
    : '';

  const ths = `<th>Sr.No</th>` + mergedCols.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('');
  const trs = rows.map((row, idx) => {
    const num = idx + 1;
    const srCell = isDisposedStatus(row.status)
      ? `<td style="text-align:center; width:44px;"><span class="ws-srno-circle">${num}</span></td>`
      : `<td style="text-align:center; width:44px;">${num}</td>`;

    const tds = mergedCols.map((c) => {
      if (c._pairDateCol) {
        const noVal = typeof c.value === 'function' ? c.value(row, idx) : (row[c.key] ?? '—');
        const dtVal = typeof c._pairDateCol.value === 'function' ? c._pairDateCol.value(row, idx) : (row[c._pairDateCol.key] ?? '');
        const dtPart = dtVal && dtVal !== '—' ? `<br/><span class="ws-print-date">Dt. ${escapeHtml(dtVal)}</span>` : '';
        return `<td><strong>${escapeHtml(noVal || '—')}</strong>${dtPart}</td>`;
      }
      const val = typeof c.value === 'function' ? c.value(row, idx) : (row[c.key] ?? '—');
      return `<td>${escapeHtml(val)}</td>`;
    }).join('');

    return `<tr>${srCell}${tds}</tr>`;
  }).join('');

  return `${summaryHtml}${legendHtml}<table class="ws-register-print-table"><thead><tr>${ths}</tr></thead><tbody>${trs || `<tr><td colspan="${mergedCols.length + 1}" style="text-align:center;">No records</td></tr>`}</tbody></table>`;
}

/**
 * Estimates printed A4 page count for auto-filling the Register Certification Page
 */
export function estimateRegisterPages(rowCount, { orientation = 'landscape', fontSize = 11 } = {}) {
  const count = Math.max(0, Number(rowCount) || 0);
  if (count === 0) return 1;
  const pageHeightMm = orientation === 'landscape' ? 210 : 297;
  const usableMm = pageHeightMm - 42; // margins + header/footer
  const rowMm = Math.max(6.8, (Number(fontSize) || 11) * 0.78);
  const firstPageRows = Math.max(4, Math.floor((usableMm - 34) / rowMm));
  const nextPageRows = Math.max(6, Math.floor((usableMm - 10) / rowMm));
  if (count <= firstPageRows) return 1;
  return 1 + Math.ceil((count - firstPageRows) / nextPageRows);
}

/**
 * Builds the Official Register Certification Page (Gujarati / English) with centered PNG Round Seal
 */
export function buildRegisterCertificateHtml({
  totalPages = 1,
  registerTitle = 'Register',
  officeName = '',
  officerName = '',
  officerDesignation = '',
  sealDataUri = '',
  lang = getLang()
}) {
  const isGu = lang === 'gu';
  const office = officeName || (isGu ? 'કચેરી' : 'Office');
  const place = office.includes(',') ? office.split(',').pop().trim() : office;
  const todayFormatted = formatDate(new Date().toISOString(), lang);
  const sealTag = sealDataUri ? `<div class="ws-cert-seal-circle"><img src="${sealDataUri}" alt="Official Office Seal" /></div>` : '';

  if (isGu) {
    return `
      <div class="ws-cert-page">
        <div class="ws-cert-title-box">પ્રમાણપત્ર ( રજીસ્ટર નં. ________ )</div>
        <p class="ws-cert-body">
          આથી પ્રમાણપત્ર આપવામાં આવે છે કે સદરહુ રજીસ્ટર (<strong>${escapeHtml(registerTitle)}</strong>) ના પાના નં. <strong>1</strong> થી
          પાના નં. <strong>${totalPages}</strong> આપવામાં આવેલ છે અને દરેક પાના પર કચેરીના રાઉન્ડ સીલ મારી પ્રમાણિત કરવામાં
          આવેલ છે.
        </p>
        <div class="ws-cert-fields">
          <div class="ws-cert-col">
            <div class="ws-cert-date-place">
              <span>તારીખ&nbsp;: <span class="ws-cert-underline">${escapeHtml(todayFormatted)}</span></span>
              <span>સ્થળ&nbsp;: <span class="ws-cert-underline">${escapeHtml(place)}</span></span>
            </div>
          </div>
          <div class="ws-cert-seal">${sealTag}</div>
          <div class="ws-cert-col ws-cert-signee-col">
            <div class="ws-cert-signee-name">${escapeHtml(officerName || 'અધિકૃત અધિકારી')}</div>
            <div class="ws-cert-signee-rule"></div>
            ${officerDesignation ? `<div class="ws-cert-signee-desig">${escapeHtml(officerDesignation)}</div>` : ''}
            <div class="ws-cert-signee-office">${escapeHtml(office)}</div>
          </div>
        </div>
        <div class="ws-cert-note"><strong>નોંધ :</strong> આ પ્રમાણપત્ર TapalSetu સિસ્ટમ દ્વારા ઓટો-જનરેટ થયેલ હોવાથી ફિઝિકલ સહી (હસ્તાક્ષર) ની જરૂર નથી.</div>
      </div>
    `;
  }

  return `
    <div class="ws-cert-page">
      <div class="ws-cert-title-box">CERTIFICATE ( Register No. ________ )</div>
      <p class="ws-cert-body">
        This is to certify that this official register (<strong>${escapeHtml(registerTitle)}</strong>) contains
        Page No. <strong>1</strong> to Page No. <strong>${totalPages}</strong>, and every page has been duly
        verified and authenticated with the official round seal of this office.
      </p>
      <div class="ws-cert-fields">
        <div class="ws-cert-col">
          <div class="ws-cert-date-place">
            <span>Date&nbsp;: <span class="ws-cert-underline">${escapeHtml(todayFormatted)}</span></span>
            <span>Place&nbsp;: <span class="ws-cert-underline">${escapeHtml(place)}</span></span>
          </div>
        </div>
        <div class="ws-cert-seal">${sealTag}</div>
        <div class="ws-cert-col ws-cert-signee-col">
          <div class="ws-cert-signee-name">${escapeHtml(officerName || 'Authorized Officer')}</div>
          <div class="ws-cert-signee-rule"></div>
          ${officerDesignation ? `<div class="ws-cert-signee-desig">${escapeHtml(officerDesignation)}</div>` : ''}
          <div class="ws-cert-signee-office">${escapeHtml(office)}</div>
        </div>
      </div>
      <div class="ws-cert-note"><strong>Note:</strong> This certificate is auto-generated by TapalSetu and does not require a physical signature.</div>
    </div>
  `;
}

export function buildPrintableHtml({
  title,
  bodyHtml,
  orientation = 'portrait',
  fontSize = 11.5,
  hfFontSize = 9,
  certFontSize = 15,
  officeName = '',
  customHeader = '',
  customFooter = '',
  hfConfig = null,
  showPageNumbers = true,
  showCornerSeal = false,
  sealDataUri = '',
  certificateHtml = '',
  includeToolbar = true
}) {
  const lang = getLang();
  const office = state.get('officeSettings') || {};
  const officeTitle = officeName || (lang === 'gu'
    ? (office.officeNameGu || office.officeNameEn || 'TapalSetu')
    : (office.officeNameEn || office.officeNameGu || 'TapalSetu'));

  const hf = hfConfig ? { ...DEFAULT_HF_CONFIG, ...hfConfig } : {
    headerLeft: 'none',
    headerRight: 'none',
    footerLeft: customFooter ? 'custom' : 'office',
    footerRight: showPageNumbers ? 'page' : 'none',
    headerLeftCustom: '',
    headerRightCustom: '',
    footerLeftCustom: customFooter || '',
    footerRightCustom: ''
  };

  const hfPx = Math.max(6, Math.min(16, Number(hfFontSize) || 9));
  const cPx = Math.max(10, Math.min(28, Number(certFontSize) || 15));
  const rPx = Math.max(8, Math.min(20, Number(fontSize) || 11.5));

  const topLeft = hfSlotToCssContent(hf.headerLeft, hf.headerLeftCustom, officeTitle, title);
  const topRight = hfSlotToCssContent(hf.headerRight, hf.headerRightCustom, officeTitle, title);
  const botLeft = hfSlotToCssContent(hf.footerLeft, hf.footerLeftCustom, officeTitle, title);
  const botRight = hfSlotToCssContent(hf.footerRight, hf.footerRightCustom, officeTitle, title);

  const cornerSealHtml = showCornerSeal && sealDataUri
    ? `<div class="ws-page-seal"><img src="${sealDataUri}" alt="Office Seal" /></div>`
    : '';

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} — TapalSetu</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Gujarati:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 ${orientation === 'landscape' ? 'landscape' : 'portrait'};
      margin: ${showCornerSeal ? '20mm 11mm 16mm 11mm' : '14mm 11mm 15mm 11mm'};
      @top-left { content: ${topLeft}; font-size: ${hfPx}px; color: #334155; }
      @top-right { content: ${topRight}; font-size: ${hfPx}px; color: #334155; }
      @bottom-left { content: ${botLeft}; font-size: ${hfPx}px; color: #475569; }
      @bottom-right { content: ${botRight}; font-size: ${hfPx}px; color: #475569; }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: ${includeToolbar ? '14px' : '10px'};
      font-family: 'Plus Jakarta Sans', 'Noto Sans Gujarati', 'Shruti', sans-serif;
      font-size: ${rPx}px;
      line-height: 1.5;
      color: #0F172A;
      background: #FFFFFF;
    }
    .ws-page-seal {
      position: fixed;
      top: 4mm;
      right: 5mm;
      width: 62px;
      height: 62px;
      z-index: 999;
      opacity: 0.94;
      pointer-events: none;
    }
    .ws-page-seal img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .print-header {
      border-bottom: 2px solid #1B365D;
      padding-bottom: 8px;
      padding-right: ${showCornerSeal ? '74px' : '0'};
      margin-bottom: 12px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
    }
    .print-office { font-size: 1.32em; font-weight: 700; color: #1B365D; }
    .print-custom-header { font-size: 0.92em; color: #334155; margin-top: 2px; }
    .print-title { font-size: 1.12em; font-weight: 700; margin-top: 3px; }
    .print-meta { font-size: 0.85em; color: #475569; text-align: right; white-space: nowrap; }
    .report-summary-box {
      display: flex;
      justify-content: space-between;
      border: 1px solid #334155;
      padding: 7px 8px;
      margin-bottom: 10px;
      background: #F8FAFC;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .summary-item { text-align: center; flex: 1; border-right: 1px solid #CBD5E1; padding: 0 6px; }
    .summary-item:last-child { border-right: none; }
    .summary-item span { font-size: 0.85em; color: #475569; }
    .summary-item strong { display: block; font-size: 1.15em; color: #0F172A; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; table-layout: auto; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td {
      border: 1px solid #334155;
      padding: 5px 6px;
      text-align: left;
      vertical-align: top;
      word-break: break-word;
    }
    th {
      background: #F1F5F9;
      font-weight: 700;
      font-size: 0.94em;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .ws-print-date { color: #334155; font-size: 0.9em; }
    .ws-srno-circle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 21px;
      height: 21px;
      padding: 0 4px;
      border: 1.5px solid #0F172A;
      border-radius: 50%;
      font-weight: 700;
      font-size: 0.92em;
    }
    .ws-status-legend { font-size: 0.88em; color: #334155; text-align: right; margin: 4px 0 6px; }
    .print-footer-bar {
      margin-top: 12px;
      padding-top: 6px;
      border-top: 1px solid #CBD5E1;
      display: flex;
      justify-content: space-between;
      font-size: ${hfPx}px;
      color: #475569;
    }
    /* Official Auto-Certificate Page */
    .ws-cert-page {
      page-break-before: always;
      margin-top: 24px;
      padding: 28px 34px;
      border: 3px double #1B365D;
      border-radius: 4px;
      font-size: ${cPx}px;
      background: #FFFFFF;
    }
    .ws-cert-title-box {
      text-align: center;
      background: #E2E8F0;
      border: 1px solid #94A3B8;
      border-radius: 10px;
      padding: 12px 24px;
      font-size: 1.5em;
      font-weight: 800;
      color: #0F172A;
      max-width: 540px;
      margin: 0 auto 26px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .ws-cert-body { font-size: 1.12em; line-height: 2.0; margin-bottom: 34px; }
    .ws-cert-fields {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 20px;
      margin-bottom: 28px;
    }
    .ws-cert-date-place { display: flex; flex-direction: column; gap: 14px; font-size: 1.05em; }
    .ws-cert-underline { border-bottom: 1px solid #0F172A; padding: 0 6px 2px; display: inline-block; min-width: 110px; }
    .ws-cert-seal-circle { width: 150px; height: 150px; margin: 0 auto; }
    .ws-cert-seal-circle img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .ws-cert-signee-col { text-align: center; }
    .ws-cert-signee-name { font-size: 1.12em; font-weight: 700; margin-bottom: 6px; }
    .ws-cert-signee-rule { border-top: 1px solid #0F172A; width: 84%; margin: 6px auto; }
    .ws-cert-signee-desig { font-size: 0.96em; color: #334155; font-weight: 600; }
    .ws-cert-signee-office { font-size: 0.95em; color: #334155; margin-top: 2px; }
    .ws-cert-note {
      border: 1px solid #CBD5E1;
      background: #F8FAFC;
      border-radius: 8px;
      padding: 11px 16px;
      font-size: 0.92em;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    /* Receipts & Single Certificates */
    .receipt-box { border: 1.5px solid #1B365D; border-radius: 8px; padding: 18px 20px; max-width: 680px; margin: 0 auto; }
    .receipt-grid { display: grid; grid-template-columns: 1fr 164px; gap: 18px; align-items: start; }
    .cert-box { border: 3px double #1B365D; border-radius: 6px; padding: 28px 32px; max-width: 720px; margin: 8px auto; line-height: 1.75; font-size: ${cPx}px; }
    .cert-heading { text-align: center; margin-bottom: 18px; }
    .cert-heading h2 { margin: 0; font-size: 1.45em; color: #1B365D; letter-spacing: 0.04em; text-transform: uppercase; }
    .cert-heading p { margin: 4px 0 0; color: #475569; }
    .kv-row { display: flex; gap: 8px; padding: 5px 0; border-bottom: 1px dashed #E2E8F0; }
    .kv-k { width: 155px; font-weight: 700; color: #334155; flex-shrink: 0; }
    .kv-v { flex: 1; }
    .qr-panel { text-align: center; padding: 10px; border: 1px solid #CBD5E1; border-radius: 8px; }
    .sig-row { margin-top: 34px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; font-size: 0.95em; color: #1E293B; }
    .mono { font-family: monospace; }
    .no-print { text-align: right; margin-bottom: 10px; }
    @media print {
      body { padding: 0; }
      .no-print { display: none; }
      .print-footer-bar { display: none; }
    }
  </style>
</head>
<body>
  ${cornerSealHtml}
  ${includeToolbar ? `<div class="no-print"><button onclick="window.print()" style="padding:7px 14px; background:#1B365D; color:#fff; border:none; border-radius:6px; font-weight:600; cursor:pointer;">🖨️ Print / Save PDF</button></div>` : ''}
  <div class="print-header">
    <div>
      <div class="print-office">${escapeHtml(officeTitle)}</div>
      ${customHeader ? `<div class="print-custom-header">${escapeHtml(customHeader)}</div>` : ''}
      <div class="print-title">${escapeHtml(title)}</div>
    </div>
    <div class="print-meta">
      <div>TapalSetu · ટપાલસેતુ</div>
      <div>${escapeHtml(formatDateTime(new Date().toISOString(), lang))}</div>
    </div>
  </div>
  ${bodyHtml}
  ${certificateHtml || ''}
  <div class="print-footer-bar">
    <span>${escapeHtml(hf.footerLeft === 'custom' ? hf.footerLeftCustom : (hf.footerLeft === 'register' ? title : (hf.footerLeft === 'office' ? officeTitle : '')))}</span>
    <span>A4 · ${escapeHtml(orientation.toUpperCase())}</span>
  </div>
</body>
</html>`;
}

export function printHtmlDocument(options) {
  const win = window.open('', '_blank', 'width=1060,height=780');
  if (!win) { window.print(); return false; }
  const html = buildPrintableHtml({ ...options, includeToolbar: true });
  win.document.open();
  win.document.write(html);
  win.document.close();
  setTimeout(() => { try { win.focus(); } catch { /* ignore */ } }, 280);
  return true;
}

export function printRegisterTable({
  title,
  columns,
  rows,
  orientation = 'landscape',
  fontSize = 11,
  hfFontSize = 9,
  certFontSize = 15,
  officeName = '',
  customHeader = '',
  customFooter = '',
  hfConfig = null,
  showPageNumbers = true,
  letterheadMode = false,
  summaryStats = null,
  showCornerSeal = false,
  sealDataUri = '',
  certificateHtml = ''
}) {
  const bodyHtml = letterheadMode
    ? buildLetterheadRegisterTableHtml({ columns, rows, summaryStats })
    : buildRegisterTableHtml({ columns, rows });
  return printHtmlDocument({
    title,
    bodyHtml,
    orientation,
    fontSize,
    hfFontSize,
    certFontSize,
    officeName,
    customHeader,
    customFooter,
    hfConfig,
    showPageNumbers,
    showCornerSeal,
    sealDataUri,
    certificateHtml
  });
}
