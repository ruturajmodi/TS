/**
 * Acknowledgement Receipt Printing (with Full v1-40 Offline QR + PNG Round Office Seal)
 * & Privacy-Safe QR Tracking Lookup + Copy Tracking Link
 */
import { state } from '../core/state.js';
import { getLang, labelCategory, labelStatus, t } from '../core/i18n.js';
import { dbService, STORES } from '../services/db.js';
import { canViewFileNumber, lookupTrackingSafe } from '../services/correspondenceService.js';
import { generateTrackingCode } from '../services/numberingService.js';
import { buildTrackingUrl, renderQrSvg } from '../services/qrService.js';
import { getOfficialSealDataUri } from '../utils/sealHelper.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, formatDateTime } from '../utils/date.js';
import { printHtmlDocument } from '../utils/print.js';
import { iconSvg } from '../components/icons.js';
import { openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { openCorrespondenceDetailModal } from './dashboard.js';

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  return ok;
}

export async function openReceiptModal(inwardRecord) {
  if (!inwardRecord) return;
  const lang = getLang();
  const office = state.get('officeSettings') || {};
  const officeName = lang === 'gu'
    ? (office.officeNameGu || office.officeNameEn)
    : (office.officeNameEn || office.officeNameGu);

  let record = inwardRecord;
  if (!record.trackingCode && record.id) {
    const code = generateTrackingCode(record.inwardNumber);
    record = await dbService.update(STORES.INWARD, record.id, { trackingCode: code });
  }

  const trackingCode = record.trackingCode || generateTrackingCode(record.inwardNumber);
  const trackingUrl = buildTrackingUrl(trackingCode);
  const qrSvg = renderQrSvg(trackingUrl, { size: 146 });
  const sealDataUri = await getOfficialSealDataUri(lang, officeName);

  const receiptMarkup = `
    <div class="receipt-box">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:1rem; padding-bottom:0.85rem; margin-bottom:0.85rem; border-bottom:2px solid var(--brand-800);">
        <div>
          <div style="font-size:1.05rem; font-weight:800; color:var(--brand-800);">${escapeHtml(officeName)}</div>
          <div style="font-size:0.84rem; font-weight:700; margin-top:0.15rem;">${escapeHtml(t('track.receiptTitle'))}</div>
        </div>
        <div style="display:flex; align-items:center; gap:0.65rem;">
          <span class="badge badge-brand mono">${escapeHtml(record.inwardNumber)}</span>
          ${sealDataUri ? `<img src="${sealDataUri}" alt="Seal" style="width:48px; height:48px; object-fit:contain;" />` : ''}
        </div>
      </div>

      <div class="receipt-grid">
        <div>
          <div class="kv-row"><span class="kv-k">${escapeHtml(t('inw.inwardNumber'))}</span><span class="kv-v mono"><strong>${escapeHtml(record.inwardNumber)}</strong></span></div>
          <div class="kv-row"><span class="kv-k">${escapeHtml(t('inw.inwardDate'))}</span><span class="kv-v tabular">${escapeHtml(formatDate(record.inwardDate, lang))}</span></div>
          <div class="kv-row"><span class="kv-k">${escapeHtml(t('track.trackingCode'))}</span><span class="kv-v mono"><strong>${escapeHtml(trackingCode)}</strong></span></div>
          <div class="kv-row"><span class="kv-k">${escapeHtml(t('inw.senderName'))}</span><span class="kv-v">${escapeHtml(record.senderName)}</span></div>
          <div class="kv-row"><span class="kv-k">${escapeHtml(t('field.subject'))}</span><span class="kv-v">${escapeHtml(record.subject)}</span></div>
          <div class="kv-row"><span class="kv-k">${escapeHtml(t('field.category'))}</span><span class="kv-v">${escapeHtml(labelCategory(record.category))}</span></div>
          <div class="kv-row"><span class="kv-k">${escapeHtml(t('inw.receivingMethod'))}</span><span class="kv-v">${escapeHtml(record.receivingMethod || '—')} (${escapeHtml(String(record.attachmentCount || 0))} ${escapeHtml(t('field.attachments'))})</span></div>
        </div>

        <div class="qr-panel">
          <div style="display:inline-block;">${qrSvg}</div>
          <div class="mono" style="font-size:0.74rem; font-weight:700; margin-top:0.4rem;">${escapeHtml(trackingCode)}</div>
          <div class="text-muted" style="font-size:0.7rem; margin-top:0.2rem;">${escapeHtml(t('track.scanHint'))}</div>
        </div>
      </div>

      <div class="sig-row">
        <div>${escapeHtml(t('inw.registeredBy'))}: <strong>${escapeHtml(record.registeredByName || state.get('session')?.user?.name || 'Registry Desk')}</strong></div>
        <div>Signature / Seal: ______________________</div>
      </div>
    </div>
  `;

  openModal({
    title: `${t('track.receiptTitle')} · ${record.inwardNumber}`,
    size: 'lg',
    body: receiptMarkup,
    footer: `
      <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-track-url" style="margin-right:auto;">
        ${iconSvg('copy', 14)} ${escapeHtml(t('track.copyLink'))}
      </button>
      <button type="button" class="btn btn-secondary" data-close-receipt>${escapeHtml(t('common.close'))}</button>
      <button type="button" class="btn btn-primary" id="btn-print-receipt">
        ${iconSvg('printer', 16)} ${escapeHtml(t('track.printReceipt'))}
      </button>
    `,
    onMount: (dialog, close) => {
      dialog.querySelector('[data-close-receipt]').addEventListener('click', close);
      dialog.querySelector('#btn-copy-track-url').addEventListener('click', async () => {
        try {
          await copyTextToClipboard(trackingUrl);
          showToast(t('track.linkCopied'), { type: 'success' });
        } catch {
          showToast(trackingUrl, { type: 'info', duration: 6000 });
        }
      });
      dialog.querySelector('#btn-print-receipt').addEventListener('click', () => {
        printHtmlDocument({
          title: `${t('track.receiptTitle')} — ${record.inwardNumber}`,
          bodyHtml: receiptMarkup,
          orientation: 'portrait',
          showCornerSeal: false,
          sealDataUri
        });
      });
    }
  });
}

function renderTrackingResultCard(res, lang, fullRecord = null) {
  if (!res) {
    return `<div class="callout warning">${iconSvg('alert-triangle', 17)}<span>${escapeHtml(t('track.notFound'))}</span></div>`;
  }

  const showFileNo = fullRecord && canViewFileNumber(fullRecord) && fullRecord.fileNumber;

  return `
    <div class="card" style="margin-top: 1rem;">
      <div class="card-header">
        <div>
          <div class="mono" style="font-weight:800; font-size:0.98rem;">${escapeHtml(res.inwardNumber)}</div>
          <div class="text-muted mono" style="font-size:0.76rem;">${escapeHtml(t('track.trackingCode'))}: ${escapeHtml(res.trackingCode)}</div>
        </div>
        <span class="badge ${res.status === 'disposed' ? 'badge-success' : 'badge-info'}">${escapeHtml(labelStatus(res.status))}</span>
      </div>
      <div class="card-body">
        <div class="callout info" style="margin-bottom: 1rem;">
          <span>${iconSvg('shield-check', 17)}</span>
          <span>${escapeHtml(t('track.publicNotice'))}</span>
        </div>

        <div class="kv-grid" style="margin-bottom: 1rem;">
          <div class="kv-item">
            <span class="kv-label">${escapeHtml(t('inw.inwardDate'))}</span>
            <span class="kv-value tabular">${escapeHtml(formatDate(res.inwardDate, lang))}</span>
          </div>
          <div class="kv-item">
            <span class="kv-label">${escapeHtml(t('field.category'))}</span>
            <span class="kv-value">${escapeHtml(labelCategory(res.category))}</span>
          </div>
          <div class="kv-item">
            <span class="kv-label">${escapeHtml(t('field.branch'))}</span>
            <span class="kv-value">${escapeHtml(res.currentBranch)}</span>
          </div>
          <div class="kv-item">
            <span class="kv-label">${escapeHtml(t('fil.lastUpdated'))}</span>
            <span class="kv-value tabular">${escapeHtml(formatDateTime(res.updatedAt, lang))}</span>
          </div>
          ${showFileNo ? `
            <div class="kv-item">
              <span class="kv-label">${escapeHtml(t('field.fileNo'))}</span>
              <span class="kv-value mono"><strong>${escapeHtml(fullRecord.fileNumber)}</strong></span>
            </div>
          ` : ''}
        </div>

        <h4 style="font-size:0.86rem; margin-bottom:0.65rem;">${escapeHtml(t('field.forwardingHistory'))}</h4>
        <div class="timeline">
          ${res.stages.map((s) => `
            <div class="timeline-item">
              <div style="display:flex; justify-content:space-between; gap:0.5rem; flex-wrap:wrap;">
                <strong style="font-size:0.84rem;">${escapeHtml(s.action)}</strong>
                <span class="text-muted tabular" style="font-size:0.74rem;">${escapeHtml(formatDateTime(s.timestamp, lang))}</span>
              </div>
              <div class="text-secondary" style="font-size:0.79rem;">${escapeHtml(s.stage)}</div>
            </div>
          `).join('')}
        </div>

        ${res.isAuthenticated && res.recordId ? `
          <div style="margin-top: 1rem; display:flex; justify-content:flex-end; gap:0.5rem;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-track-open-full" data-record-id="${escapeHtml(res.recordId)}">
              ${iconSvg('eye', 15)} ${escapeHtml(t('track.openFullRecord'))}
            </button>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

export function openQrTrackingModal(initialCode = '') {
  const lang = getLang();
  const isAuthenticated = Boolean(state.get('session'));

  const body = `
    <p class="text-secondary" style="font-size:0.86rem; margin-bottom:0.9rem;">${escapeHtml(t('track.subtitle'))}</p>
    <form id="qr-track-form" style="display:flex; gap:0.5rem; flex-wrap:wrap;">
      <input type="text" id="qr-track-input" class="input" style="flex:1 1 220px;"
        value="${escapeHtml(initialCode)}" placeholder="${escapeHtml(t('track.inputPlaceholder'))}" required />
      <button type="submit" class="btn btn-primary">${iconSvg('search', 16)} ${escapeHtml(t('track.lookup'))}</button>
    </form>
    <div id="qr-track-result"></div>
  `;

  openModal({
    title: t('track.title'),
    size: 'md',
    body,
    onMount: (dialog, close) => {
      const form = dialog.querySelector('#qr-track-form');
      const input = dialog.querySelector('#qr-track-input');
      const resultBox = dialog.querySelector('#qr-track-result');

      const performLookup = async (code) => {
        if (!code.trim()) return;
        const res = await lookupTrackingSafe(code, { isAuthenticated });
        const fullRec = (isAuthenticated && res?.recordId) ? await dbService.get(STORES.INWARD, res.recordId) : null;
        resultBox.innerHTML = renderTrackingResultCard(res, lang, fullRec);
        resultBox.querySelector('#btn-track-open-full')?.addEventListener('click', async (e) => {
          const rec = await dbService.get(STORES.INWARD, e.currentTarget.dataset.recordId);
          close();
          if (rec) openCorrespondenceDetailModal({ ...rec, _kind: 'inward' });
        });
      };

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        performLookup(input.value);
      });

      if (initialCode) performLookup(initialCode);
    }
  });
}

export async function renderPublicTrackingView(rootEl, trackingCode, { onBackToLogin }) {
  const lang = getLang();
  let res = null;
  try {
    await dbService.open('demo');
    res = await lookupTrackingSafe(trackingCode, { isAuthenticated: false });
  } catch {
    res = null;
  } finally {
    dbService.close();
  }

  rootEl.innerHTML = `
    <div class="boot-screen" style="align-content:center;">
      <div style="width:100%; max-width:580px;">
        <div class="card">
          <div class="card-header">
            <div style="display:flex; align-items:center; gap:0.65rem;">
              <img src="./assets/icons/icon.svg" alt="TapalSetu" width="34" height="34" />
              <div>
                <h2 class="card-title">${escapeHtml(t('track.title'))}</h2>
                <p class="card-subtitle">${escapeHtml(t('app.name'))}</p>
              </div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-public-back-login">
              ${escapeHtml(t('auth.welcome'))}
            </button>
          </div>
          <div class="card-body">
            <form id="public-track-form" style="display:flex; gap:0.5rem; flex-wrap:wrap;">
              <input type="text" id="public-track-input" class="input" style="flex:1 1 220px;"
                value="${escapeHtml(trackingCode)}" placeholder="${escapeHtml(t('track.inputPlaceholder'))}" required />
              <button type="submit" class="btn btn-primary">${escapeHtml(t('track.lookup'))}</button>
            </form>
            <div id="public-track-output">${renderTrackingResultCard(res, lang)}</div>
          </div>
        </div>
      </div>
    </div>
  `;

  rootEl.querySelector('#btn-public-back-login')?.addEventListener('click', () => {
    window.location.hash = '#/dashboard';
    if (typeof onBackToLogin === 'function') onBackToLogin();
  });

  rootEl.querySelector('#public-track-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = rootEl.querySelector('#public-track-input').value.trim();
    if (!q) return;
    let out = null;
    try {
      await dbService.open('demo');
      out = await lookupTrackingSafe(q, { isAuthenticated: false });
    } finally {
      dbService.close();
    }
    rootEl.querySelector('#public-track-output').innerHTML = renderTrackingResultCard(out, lang);
  });
}
