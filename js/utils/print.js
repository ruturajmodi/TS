/**
 * Clean Official Print Helper for Registers & Acknowledgement Receipts
 * Renders Gujarati + English cleanly with A4 page sizing, repeated headers & zero UI chrome.
 */
import { state } from '../core/state.js';
import { getLang } from '../core/i18n.js';
import { escapeHtml } from './dom.js';
import { formatDateTime } from './date.js';

export function printHtmlDocument({ title, bodyHtml, orientation = 'portrait' }) {
  const win = window.open('', '_blank', 'width=960,height=740');
  if (!win) {
    window.print();
    return false;
  }

  const lang = getLang();
  const office = state.get('officeSettings') || {};
  const officeTitle = lang === 'gu'
    ? (office.officeNameGu || office.officeNameEn || 'TapalSetu')
    : (office.officeNameEn || office.officeNameGu || 'TapalSetu');

  const html = `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} — TapalSetu</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Gujarati:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 ${orientation}; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Plus Jakarta Sans', 'Noto Sans Gujarati', 'Shruti', sans-serif;
      font-size: 11.5px;
      line-height: 1.5;
      color: #0F172A;
      background: #FFFFFF;
    }
    .print-header {
      border-bottom: 2px solid #1B365D;
      padding-bottom: 8px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
    }
    .print-office { font-size: 15px; font-weight: 700; color: #1B365D; }
    .print-title { font-size: 13px; font-weight: 700; margin-top: 2px; }
    .print-meta { font-size: 10px; color: #475569; text-align: right; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td {
      border: 1px solid #CBD5E1;
      padding: 6px 7px;
      text-align: left;
      vertical-align: top;
      word-break: break-word;
    }
    th { background: #F1F5F9; font-weight: 700; font-size: 10.5px; }
    .receipt-box {
      border: 1.5px solid #1B365D;
      border-radius: 8px;
      padding: 18px 20px;
      max-width: 680px;
      margin: 0 auto;
    }
    .receipt-grid {
      display: grid;
      grid-template-columns: 1fr 164px;
      gap: 18px;
      align-items: start;
    }
    .kv-row { display: flex; gap: 8px; padding: 5px 0; border-bottom: 1px dashed #E2E8F0; }
    .kv-k { width: 155px; font-weight: 700; color: #334155; flex-shrink: 0; }
    .kv-v { flex: 1; }
    .qr-panel { text-align: center; padding: 10px; border: 1px solid #CBD5E1; border-radius: 8px; }
    .sig-row {
      margin-top: 28px;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #334155;
    }
    .mono { font-family: monospace; }
    .no-print { text-align: right; margin-bottom: 10px; }
    @media print {
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()" style="padding:7px 14px; background:#1B365D; color:#fff; border:none; border-radius:6px; font-weight:600; cursor:pointer;">Print / Save PDF</button>
  </div>
  <div class="print-header">
    <div>
      <div class="print-office">${escapeHtml(officeTitle)}</div>
      <div class="print-title">${escapeHtml(title)}</div>
    </div>
    <div class="print-meta">
      <div>TapalSetu · ટપાલસેતુ</div>
      <div>${escapeHtml(formatDateTime(new Date().toISOString(), lang))}</div>
    </div>
  </div>
  ${bodyHtml}
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  setTimeout(() => {
    try { win.focus(); } catch { /* ignore */ }
  }, 250);
  return true;
}

export function printRegisterTable({ title, columns, rows, orientation = 'landscape' }) {
  const ths = columns.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('');
  const trs = rows.map((row, idx) => {
    const tds = columns.map((c) => {
      const val = typeof c.value === 'function' ? c.value(row, idx) : (row[c.key] ?? '—');
      return `<td>${escapeHtml(val)}</td>`;
    }).join('');
    return `<tr>${tds}</tr>`;
  }).join('');

  const bodyHtml = `
    <table>
      <thead><tr>${ths}</tr></thead>
      <tbody>${trs || `<tr><td colspan="${columns.length}" style="text-align:center;">No records</td></tr>`}</tbody>
    </table>
  `;
  return printHtmlDocument({ title, bodyHtml, orientation });
}
