/**
 * Clean Official Print Helper for Registers, Reports, Receipts & Certificates
 */
import { state } from '../core/state.js';
import { getLang } from '../core/i18n.js';
import { escapeHtml } from './dom.js';
import { formatDateTime } from './date.js';

function escapeCssContent(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ');
}

export function buildPrintableHtml({
  title,
  bodyHtml,
  orientation = 'portrait',
  fontSize = 11.5,
  officeName = '',
  customHeader = '',
  customFooter = '',
  showPageNumbers = true,
  includeToolbar = true
}) {
  const lang = getLang();
  const office = state.get('officeSettings') || {};
  const officeTitle = officeName || (lang === 'gu'
    ? (office.officeNameGu || office.officeNameEn || 'TapalSetu')
    : (office.officeNameEn || office.officeNameGu || 'TapalSetu'));

  const pageNumberRule = showPageNumbers
    ? '@bottom-right { content: "Page " counter(page) " / " counter(pages); font-size: 9px; color: #475569; }'
    : '';
  const footerRule = customFooter
    ? `@bottom-left { content: "${escapeCssContent(customFooter)}"; font-size: 9px; color: #475569; }`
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
      margin: 12mm 11mm 14mm 11mm;
      ${pageNumberRule}
      ${footerRule}
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: ${includeToolbar ? '14px' : '0'};
      font-family: 'Plus Jakarta Sans', 'Noto Sans Gujarati', 'Shruti', sans-serif;
      font-size: ${Math.max(8, Math.min(18, Number(fontSize) || 11.5))}px;
      line-height: 1.5;
      color: #0F172A;
      background: #FFFFFF;
    }
    .print-header { border-bottom: 2px solid #1B365D; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
    .print-office { font-size: 1.28em; font-weight: 700; color: #1B365D; }
    .print-custom-header { font-size: 0.92em; color: #334155; margin-top: 2px; }
    .print-title { font-size: 1.12em; font-weight: 700; margin-top: 3px; }
    .print-meta { font-size: 0.85em; color: #475569; text-align: right; white-space: nowrap; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; table-layout: auto; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td { border: 1px solid #CBD5E1; padding: 5px 6px; text-align: left; vertical-align: top; word-break: break-word; }
    th { background: #F1F5F9; font-weight: 700; font-size: 0.92em; }
    .print-footer-bar { margin-top: 14px; padding-top: 6px; border-top: 1px solid #CBD5E1; display: flex; justify-content: space-between; font-size: 0.85em; color: #475569; }
    .receipt-box { border: 1.5px solid #1B365D; border-radius: 8px; padding: 18px 20px; max-width: 680px; margin: 0 auto; }
    .receipt-grid { display: grid; grid-template-columns: 1fr 164px; gap: 18px; align-items: start; }
    .cert-box { border: 3px double #1B365D; border-radius: 6px; padding: 28px 32px; max-width: 720px; margin: 8px auto; line-height: 1.75; }
    .cert-heading { text-align: center; margin-bottom: 18px; }
    .cert-heading h2 { margin: 0; font-size: 1.45em; color: #1B365D; letter-spacing: 0.04em; text-transform: uppercase; }
    .cert-heading p { margin: 4px 0 0; color: #475569; }
    .kv-row { display: flex; gap: 8px; padding: 5px 0; border-bottom: 1px dashed #E2E8F0; }
    .kv-k { width: 155px; font-weight: 700; color: #334155; flex-shrink: 0; }
    .kv-v { flex: 1; }
    .qr-panel { text-align: center; padding: 10px; border: 1px solid #CBD5E1; border-radius: 8px; }
    .sig-row { margin-top: 34px; display: flex; justify-content: space-between; font-size: 0.95em; color: #1E293B; }
    .mono { font-family: monospace; }
    .no-print { text-align: right; margin-bottom: 10px; }
    @media print { body { padding: 0; } .no-print { display: none; } }
  </style>
</head>
<body>
  ${includeToolbar ? `<div class="no-print"><button onclick="window.print()" style="padding:7px 14px; background:#1B365D; color:#fff; border:none; border-radius:6px; font-weight:600; cursor:pointer;">Print / Save PDF</button></div>` : ''}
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
  ${(customFooter || showPageNumbers) ? `
    <div class="print-footer-bar">
      <span>${escapeHtml(customFooter || officeTitle)}</span>
      <span>${showPageNumbers ? 'A4 · ' + escapeHtml(orientation.toUpperCase()) : ''}</span>
    </div>
  ` : ''}
</body>
</html>`;
}

export function printHtmlDocument(options) {
  const win = window.open('', '_blank', 'width=1024,height=760');
  if (!win) { window.print(); return false; }
  const html = buildPrintableHtml({ ...options, includeToolbar: true });
  win.document.open();
  win.document.write(html);
  win.document.close();
  setTimeout(() => { try { win.focus(); } catch { /* ignore */ } }, 250);
  return true;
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

export function printRegisterTable({ title, columns, rows, orientation = 'landscape', fontSize = 11, officeName = '', customHeader = '', customFooter = '', showPageNumbers = true }) {
  return printHtmlDocument({ title, bodyHtml: buildRegisterTableHtml({ columns, rows }), orientation, fontSize, officeName, customHeader, customFooter, showPageNumbers });
}
