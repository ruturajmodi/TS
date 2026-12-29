/**
 * Lightweight Zero-Dependency SVG Charts (Offline-Ready, Theme-Aware)
 */
import { escapeHtml } from './dom.js';

export function renderHorizontalBarChart(items = [], { emptyText = 'No data', colorVar = 'var(--brand-700)' } = {}) {
  if (!items.length) return `<p class="text-muted" style="font-size:0.85rem; text-align:center; padding:1rem 0;">${escapeHtml(emptyText)}</p>`;
  const maxVal = Math.max(1, ...items.map((i) => Number(i.value) || 0));
  const total = items.reduce((s, i) => s + (Number(i.value) || 0), 0);
  return `<div class="stat-bars">${items.map((item) => {
    const val = Number(item.value) || 0;
    const pct = Math.round((val / maxVal) * 100);
    const share = total ? Math.round((val / total) * 100) : 0;
    return `<div class="stat-bar-row"><div class="stat-bar-meta"><span style="font-weight:600;">${escapeHtml(item.label)}</span><span class="tabular text-secondary"><strong>${val}</strong>${item.subLabel ? ` · ${escapeHtml(item.subLabel)}` : ` (${share}%)`}</span></div><div class="stat-bar-track"><div class="stat-bar-fill" style="width:${pct}%; background:${item.color || colorVar};"></div></div></div>`;
  }).join('')}</div>`;
}

export function renderColumnChartSvg(items = [], { height = 210, barColor = '#2F5D9F', accentColor = '#D97706' } = {}) {
  if (!items.length) return `<p class="text-muted" style="font-size:0.85rem; text-align:center; padding:1.5rem 0;">No data</p>`;
  const width = Math.max(360, items.length * 64);
  const padL = 36, padR = 16, padT = 18, padB = 34;
  const chartW = width - padL - padR, chartH = height - padT - padB;
  const maxVal = Math.max(1, ...items.map((i) => Math.max(Number(i.value) || 0, Number(i.secondary) || 0)));
  const slotW = chartW / items.length;
  const hasSecondary = items.some((i) => i.secondary !== undefined);
  let gridLines = '';
  for (let s = 0; s <= 4; s++) {
    const y = padT + chartH - (s / 4) * chartH;
    gridLines += `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="var(--border-subtle)" stroke-dasharray="3,3" /><text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-muted)">${Math.round((s / 4) * maxVal)}</text>`;
  }
  const bars = items.map((item, idx) => {
    const cx = padL + idx * slotW + slotW / 2;
    const v1 = Number(item.value) || 0, h1 = (v1 / maxVal) * chartH, y1 = padT + chartH - h1;
    if (hasSecondary) {
      const v2 = Number(item.secondary) || 0, h2 = (v2 / maxVal) * chartH, y2 = padT + chartH - h2;
      const bw = Math.min(18, slotW * 0.32);
      return `<rect x="${cx - bw - 1}" y="${y1}" width="${bw}" height="${Math.max(1, h1)}" rx="3" fill="${barColor}"><title>${escapeHtml(item.label)}: ${v1}</title></rect><rect x="${cx + 1}" y="${y2}" width="${bw}" height="${Math.max(1, h2)}" rx="3" fill="${accentColor}"><title>${escapeHtml(item.label)}: ${v2}</title></rect><text x="${cx}" y="${height - 12}" text-anchor="middle" font-size="10" fill="var(--text-secondary)">${escapeHtml(item.shortLabel || item.label)}</text>`;
    }
    const bw = Math.min(28, slotW * 0.56);
    return `<rect x="${cx - bw / 2}" y="${y1}" width="${bw}" height="${Math.max(1, h1)}" rx="4" fill="${barColor}"><title>${escapeHtml(item.label)}: ${v1}</title></rect><text x="${cx}" y="${Math.max(12, y1 - 4)}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--text-primary)">${v1}</text><text x="${cx}" y="${height - 12}" text-anchor="middle" font-size="10" fill="var(--text-secondary)">${escapeHtml(item.shortLabel || item.label)}</text>`;
  }).join('');
  return `<div style="width:100%; overflow-x:auto;"><svg viewBox="0 0 ${width} ${height}" width="100%" style="min-width:320px; height:auto; display:block;" role="img">${gridLines}${bars}</svg></div>`;
}

export function renderDonutChartSvg(percentage = 0, { size = 128, stroke = 14, color = '#047857', label = '' } = {}) {
  const pct = Math.max(0, Math.min(100, Number(percentage) || 0));
  const r = (size - stroke) / 2, circ = 2 * Math.PI * r, dash = (pct / 100) * circ;
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${pct}%"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--border-subtle)" stroke-width="${stroke}" /><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${dash} ${circ}" transform="rotate(-90 ${size / 2} ${size / 2})" /><text x="50%" y="50%" dy="${label ? '-0.1em' : '0.35em'}" text-anchor="middle" font-size="22" font-weight="800" fill="var(--text-primary)">${pct}%</text>${label ? `<text x="50%" y="50%" dy="1.3em" text-anchor="middle" font-size="10" fill="var(--text-muted)">${escapeHtml(label)}</text>` : ''}</svg>`;
}
