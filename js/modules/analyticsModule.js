/**
 * Phase 3 — Analytics & Custom Report Builder Module
 */
import { dbService, STORES } from '../services/db.js';
import { CATEGORIES } from '../services/correspondenceService.js';
import { getCustomFieldsFor, formatCustomFieldValue } from '../services/customFieldService.js';
import { isTaskOverdue } from '../services/taskService.js';
import { exportToCsv } from '../services/backupService.js';
import { getLang, labelCategory, labelPriority, labelStatus, t } from '../core/i18n.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, isDateInRange } from '../utils/date.js';
import { printRegisterTable, buildRegisterCertificateHtml, estimateRegisterPages } from '../utils/print.js';
import { getOfficialSealDataUri } from '../utils/sealHelper.js';
import { getOrderedVisibleColumns, openColumnPickerModal } from '../components/columnPicker.js';
import { renderColumnChartSvg, renderDonutChartSvg, renderHorizontalBarChart } from '../utils/charts.js';
import { iconSvg } from '../components/icons.js';
import { showToast } from '../components/toast.js';
import { loadingStateHtml } from '../components/stateViews.js';

export async function renderAnalyticsModule(container) {
  container.innerHTML = loadingStateHtml();
  const stateLocal = { tab: 'correspondence', from: '', to: '', category: '', status: '', branch: '', reportDataset: 'inward', selectedColKeys: null };

  async function loadAndRender() {
    const lang = getLang();
    const [allInward, allOutward, allWorksheets, allTasks, customFields] = await Promise.all([
      dbService.getAll(STORES.INWARD), dbService.getAll(STORES.OUTWARD), dbService.getAll(STORES.WORKSHEETS),
      dbService.getAll(STORES.TASKS), getCustomFieldsFor('both', { flag: 'showInReport' })
    ]);
    const matchCorr = (r, dateKey) => {
      if (!isDateInRange(r[dateKey], stateLocal.from, stateLocal.to)) return false;
      if (stateLocal.category && r.category !== stateLocal.category) return false;
      if (stateLocal.status && r.status !== stateLocal.status) return false;
      if (stateLocal.branch && String(r.branch || '').toLowerCase() !== stateLocal.branch.toLowerCase()) return false;
      return true;
    };
    const inward = allInward.filter((r) => matchCorr(r, 'inwardDate'));
    const outward = allOutward.filter((r) => isDateInRange(r.outwardDate, stateLocal.from, stateLocal.to) && (!stateLocal.status || r.status === stateLocal.status));
    const worksheets = allWorksheets.filter((r) => matchCorr(r, 'worksheetDate'));
    const pending = inward.filter((r) => r.status !== 'disposed');
    const disposed = inward.filter((r) => r.status === 'disposed');
    const branches = [...new Set([...allInward.map((r) => r.branch), ...allWorksheets.map((r) => r.branch)].filter(Boolean))];
    const allStatuses = ['registered', 'forwarded', 'received', 'in_process', 'disposed', 'dispatched', 'pending', 'in_progress', 'completed'];

    const catItems = CATEGORIES.map((c) => ({ label: labelCategory(c), value: inward.filter((r) => r.category === c).length }));
    const branchItems = branches.map((b) => ({ label: b, value: inward.filter((r) => r.branch === b).length })).sort((a, b) => b.value - a.value);
    const statusItems = ['registered', 'forwarded', 'received', 'in_process', 'disposed'].map((s) => ({
      label: labelStatus(s), value: inward.filter((r) => r.status === s).length,
      color: s === 'disposed' ? 'var(--success-700)' : (s === 'registered' ? 'var(--info-700)' : 'var(--accent-500)')
    }));

    const monthBuckets = new Map();
    const bump = (dateStr, key) => {
      if (!dateStr || dateStr.length < 7) return;
      const ym = dateStr.slice(0, 7);
      if (!monthBuckets.has(ym)) monthBuckets.set(ym, { label: ym, shortLabel: ym.slice(5), value: 0, secondary: 0 });
      monthBuckets.get(ym)[key] += 1;
    };
    inward.forEach((r) => bump(r.inwardDate, 'value'));
    outward.forEach((r) => bump(r.outwardDate, 'secondary'));
    const monthlyData = Array.from(monthBuckets.values()).sort((a, b) => a.label.localeCompare(b.label)).slice(-8);

    const tasks = allTasks.filter((tk) => isDateInRange(tk.dueDate || tk.createdAt, stateLocal.from, stateLocal.to) && (!stateLocal.status || tk.status === stateLocal.status));
    const tTotal = tasks.length, tCompleted = tasks.filter((tk) => tk.status === 'completed').length, tPending = tTotal - tCompleted;
    const tOverdue = tasks.filter(isTaskOverdue).length, tHigh = tasks.filter((tk) => tk.priority === 'high' || tk.priority === 'urgent').length;
    const tPct = tTotal ? Math.round((tCompleted / tTotal) * 100) : 0;
    const taskCatItems = [...new Set(tasks.map((tk) => tk.category || 'Office Work'))].map((cn) => {
      const subset = tasks.filter((tk) => (tk.category || 'Office Work') === cn);
      return { label: cn, value: subset.length, subLabel: `${subset.filter((tk) => tk.status === 'completed').length} done` };
    });
    const userTaskItems = [...new Set(tasks.map((tk) => tk.assignedUserName || 'Unassigned'))].map((un) => ({
      label: un, value: tasks.filter((tk) => (tk.assignedUserName || 'Unassigned') === un).length
    })).sort((a, b) => b.value - a.value);

    const DATASET_MAP = {
      inward: { rows: inward, cols: [
        { key: 'inwardNumber', label: t('inw.inwardNumber') }, { key: 'inwardDate', label: t('inw.inwardDate'), value: (r) => formatDate(r.inwardDate, lang) },
        { key: 'senderName', label: t('inw.senderName') }, { key: 'subject', label: t('field.subject') },
        { key: 'category', label: t('field.category'), value: (r) => labelCategory(r.category) }, { key: 'priority', label: t('field.priority'), value: (r) => labelPriority(r.priority) },
        { key: 'branch', label: t('field.branch') }, { key: 'fileNumber', label: t('field.fileNo') }, { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) },
        ...customFields.filter((f) => f.appliesTo === 'inward' || f.appliesTo === 'both').map((f) => ({ key: `cf_${f.id}`, label: f.name, value: (r) => formatCustomFieldValue(f, r.customFields?.[f.id]) }))
      ]},
      outward: { rows: outward, cols: [
        { key: 'outwardNumber', label: t('out.outwardNumber') }, { key: 'outwardDate', label: t('out.outwardDate'), value: (r) => formatDate(r.outwardDate, lang) },
        { key: 'recipientName', label: t('out.recipientName') }, { key: 'subject', label: t('field.subject') },
        { key: 'dispatchMethod', label: t('out.dispatchMethod') }, { key: 'relatedInwardNumber', label: t('out.relatedInwardNo') },
        { key: 'fileNumber', label: t('field.fileNo') }, { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) },
        ...customFields.filter((f) => f.appliesTo === 'outward' || f.appliesTo === 'both').map((f) => ({ key: `cf_${f.id}`, label: f.name, value: (r) => formatCustomFieldValue(f, r.customFields?.[f.id]) }))
      ]},
      worksheets: { rows: worksheets, cols: [
        { key: 'worksheetNumber', label: t('wks.worksheetNumber') }, { key: 'worksheetDate', label: t('wks.worksheetDate'), value: (r) => formatDate(r.worksheetDate, lang) },
        { key: 'branch', label: t('wks.branchTable') }, { key: 'inwardNumber', label: t('wks.ourInwardNo') },
        { key: 'senderName', label: t('inw.senderName') }, { key: 'subject', label: t('field.subject') },
        { key: 'fileNumber', label: t('field.fileNo') }, { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) }
      ]},
      tasks: { rows: tasks, cols: [
        { key: 'title', label: t('tsk.fieldTitle') }, { key: 'category', label: t('field.category') },
        { key: 'priority', label: t('field.priority'), value: (r) => labelPriority(r.priority) },
        { key: 'dueDate', label: t('field.dueDate'), value: (r) => formatDate(r.dueDate, lang) },
        { key: 'assignedUserName', label: t('field.assignee') }, { key: 'status', label: t('field.status'), value: (r) => labelStatus(r.status) }
      ]}
    };
    const activeDs = DATASET_MAP[stateLocal.reportDataset] || DATASET_MAP.inward;
    if (!stateLocal.selectedColKeys || !stateLocal.selectedColKeys.every((k) => activeDs.cols.some((c) => c.key === k))) stateLocal.selectedColKeys = activeDs.cols.map((c) => c.key);
    const orderedCols = stateLocal.selectedColKeys.map((k) => activeDs.cols.find((c) => c.key === k)).filter(Boolean);

    let bodyHtml = '';
    if (stateLocal.tab === 'correspondence') {
      bodyHtml = `
        <section class="kpi-grid">
          <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('dash.kpi.inward'))}</span><span class="kpi-icon blue">${iconSvg('inbox', 18)}</span></div><div class="kpi-value">${inward.length}</div></article>
          <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('dash.kpi.outward'))}</span><span class="kpi-icon green">${iconSvg('send', 18)}</span></div><div class="kpi-value">${outward.length}</div></article>
          <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('dash.kpi.pending'))}</span><span class="kpi-icon amber">${iconSvg('clock', 18)}</span></div><div class="kpi-value">${pending.length}</div></article>
          <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(labelStatus('disposed'))}</span><span class="kpi-icon indigo">${iconSvg('check-circle', 18)}</span></div><div class="kpi-value">${disposed.length}</div></article>
        </section>
        <div class="dashboard-grid">
          <section class="card"><div class="card-header"><h3 class="card-title">${escapeHtml(t('ana.monthlyStats'))}</h3><span class="text-muted" style="font-size:0.78rem;">■ Inward &nbsp; <span style="color:#D97706;">■</span> Outward</span></div><div class="card-body">${renderColumnChartSvg(monthlyData)}</div></section>
          <section class="card"><div class="card-header"><h3 class="card-title">${escapeHtml(t('ana.processingStatus'))}</h3></div><div class="card-body">${renderHorizontalBarChart(statusItems)}</div></section>
        </div>
        <div class="dashboard-grid">
          <section class="card"><div class="card-header"><h3 class="card-title">${escapeHtml(t('dash.categoryStats'))}</h3></div><div class="card-body">${renderHorizontalBarChart(catItems)}</div></section>
          <section class="card"><div class="card-header"><h3 class="card-title">${escapeHtml(t('ana.branchStats'))}</h3></div><div class="card-body">${renderHorizontalBarChart(branchItems, { colorVar: 'var(--accent-600)' })}</div></section>
        </div>
      `;
    } else if (stateLocal.tab === 'tasks') {
      bodyHtml = `
        <section class="kpi-grid">
          <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('tsk.kpi.total'))}</span></div><div class="kpi-value">${tTotal}</div></article>
          <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('status.completed'))}</span></div><div class="kpi-value">${tCompleted}</div></article>
          <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('tsk.overdue'))}</span></div><div class="kpi-value">${tOverdue}</div></article>
          <article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${escapeHtml(t('ana.highPriority'))}</span></div><div class="kpi-value">${tHigh}</div></article>
        </section>
        <div class="dashboard-grid">
          <section class="card"><div class="card-header"><h3 class="card-title">${escapeHtml(t('tsk.completionRate'))}</h3></div><div class="card-body" style="display:flex; align-items:center; justify-content:space-around; flex-wrap:wrap; gap:1rem;">${renderDonutChartSvg(tPct, { label: t('status.completed') })}<div style="display:grid; gap:0.4rem; font-size:0.88rem;"><div>${escapeHtml(t('status.completed'))}: <strong>${tCompleted}</strong></div><div>${escapeHtml(t('status.pending'))}: <strong>${tPending}</strong></div><div>${escapeHtml(t('tsk.overdue'))}: <strong class="text-danger">${tOverdue}</strong></div></div></div></section>
          <section class="card"><div class="card-header"><h3 class="card-title">${escapeHtml(t('ana.userAssignment'))}</h3></div><div class="card-body">${renderHorizontalBarChart(userTaskItems)}</div></section>
        </div>
        <section class="card"><div class="card-header"><h3 class="card-title">${escapeHtml(t('ana.categoryCompletion'))}</h3></div><div class="card-body">${renderHorizontalBarChart(taskCatItems, { colorVar: 'var(--success-700)' })}</div></section>
      `;
    } else {
      const colListHtml = activeDs.cols.map((col) => {
        const checked = stateLocal.selectedColKeys.includes(col.key);
        const orderIdx = stateLocal.selectedColKeys.indexOf(col.key);
        return `<div class="reorder-row"><label class="checkbox-row" style="flex:1; min-height:28px;"><input type="checkbox" class="rep-col-check" value="${escapeHtml(col.key)}" ${checked ? 'checked' : ''} /><span>${escapeHtml(col.label)}</span></label>${checked ? `<div style="display:flex; gap:0.25rem;"><button type="button" class="btn btn-ghost btn-sm" data-col-move="up" data-col-key="${escapeHtml(col.key)}" ${orderIdx <= 0 ? 'disabled' : ''}>${iconSvg('arrow-up', 13)}</button><button type="button" class="btn btn-ghost btn-sm" data-col-move="down" data-col-key="${escapeHtml(col.key)}" ${orderIdx === stateLocal.selectedColKeys.length - 1 ? 'disabled' : ''}>${iconSvg('arrow-down', 13)}</button></div>` : ''}</div>`;
      }).join('');
      bodyHtml = `
        <div class="dashboard-grid">
          <section class="card">
            <div class="card-header"><h3 class="card-title">${escapeHtml(t('ana.chooseColumns'))}</h3><button type="button" class="btn btn-secondary btn-sm" id="btn-ana-drag-cols">${iconSvg('columns', 14)} Drag &amp; Drop</button></div>
            <div class="card-body">
              <div class="form-field" style="margin-bottom:0.85rem;">
                <label class="form-label">${escapeHtml(t('ana.dataset'))}</label>
                <select id="rep-dataset" class="select">
                  <option value="inward" ${stateLocal.reportDataset === 'inward' ? 'selected' : ''}>${escapeHtml(t('nav.inward'))} (${inward.length})</option>
                  <option value="outward" ${stateLocal.reportDataset === 'outward' ? 'selected' : ''}>${escapeHtml(t('nav.outward'))} (${outward.length})</option>
                  <option value="worksheets" ${stateLocal.reportDataset === 'worksheets' ? 'selected' : ''}>${escapeHtml(t('nav.worksheets'))} (${worksheets.length})</option>
                  <option value="tasks" ${stateLocal.reportDataset === 'tasks' ? 'selected' : ''}>${escapeHtml(t('nav.tasks'))} (${tasks.length})</option>
                </select>
              </div>
              <div style="display:grid; gap:0.35rem;">${colListHtml}</div>
            </div>
          </section>
          <section class="card">
            <div class="card-header"><h3 class="card-title">${escapeHtml(t('ana.generateExport'))}</h3></div>
            <div class="card-body" style="display:grid; gap:0.75rem;">
              <p class="text-secondary" style="font-size:0.86rem;"><strong>${activeDs.rows.length}</strong> ${escapeHtml(t('common.records'))} · <strong>${orderedCols.length}</strong> columns selected.</p>
              <div style="display:flex; flex-wrap:wrap; gap:0.5rem;">
                <button type="button" class="btn btn-primary" id="btn-rep-pdf-portrait">${iconSvg('printer', 15)} ${escapeHtml(t('ana.pdfPortrait'))}</button>
                <button type="button" class="btn btn-primary" id="btn-rep-pdf-landscape">${iconSvg('printer', 15)} ${escapeHtml(t('ana.pdfLandscape'))}</button>
                <button type="button" class="btn btn-secondary" id="btn-rep-csv">${iconSvg('file-spreadsheet', 15)} ${escapeHtml(t('ana.exportCsv'))}</button>
              </div>
              <div class="table-wrap" style="border:1px solid var(--border-subtle); border-radius:var(--radius-md); max-height:300px; overflow:auto;">
                <table class="data-table">
                  <thead><tr>${orderedCols.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('')}</tr></thead>
                  <tbody>${activeDs.rows.slice(0, 10).map((r) => `<tr>${orderedCols.map((c) => `<td>${escapeHtml(typeof c.value === 'function' ? c.value(r) : (r[c.key] ?? '—'))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${orderedCols.length}" class="text-muted">No matching records</td></tr>`}</tbody>
                </table>
              </div>
              <span class="form-hint">Preview displays up to 10 rows. Export / Print includes all ${activeDs.rows.length} filtered rows.</span>
            </div>
          </section>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="page-header"><div><h1 class="page-title">${escapeHtml(t('ana.title'))}</h1><p class="page-subtitle">${escapeHtml(t('ana.subtitle'))}</p></div></div>
      <section class="card" style="margin-bottom:1.15rem;">
        <div class="card-body" style="padding:0.85rem 1rem; display:flex; flex-wrap:wrap; gap:0.65rem; align-items:end;">
          <div class="form-field" style="min-width:135px;"><label class="form-label">${escapeHtml(t('dash.filter.from'))}</label><input type="date" id="ana-from" class="input" value="${escapeHtml(stateLocal.from)}" /></div>
          <div class="form-field" style="min-width:135px;"><label class="form-label">${escapeHtml(t('dash.filter.to'))}</label><input type="date" id="ana-to" class="input" value="${escapeHtml(stateLocal.to)}" /></div>
          <div class="form-field" style="min-width:140px;"><label class="form-label">${escapeHtml(t('field.category'))}</label><select id="ana-cat" class="select"><option value="">${escapeHtml(t('common.allCategories'))}</option>${CATEGORIES.map((c) => `<option value="${c}" ${stateLocal.category === c ? 'selected' : ''}>${escapeHtml(labelCategory(c))}</option>`).join('')}</select></div>
          <div class="form-field" style="min-width:140px;"><label class="form-label">${escapeHtml(t('field.status'))}</label><select id="ana-status" class="select"><option value="">${escapeHtml(t('common.allStatuses'))}</option>${allStatuses.map((s) => `<option value="${s}" ${stateLocal.status === s ? 'selected' : ''}>${escapeHtml(labelStatus(s))}</option>`).join('')}</select></div>
          <div class="form-field" style="min-width:145px;"><label class="form-label">${escapeHtml(t('field.branch'))}</label><select id="ana-branch" class="select"><option value="">${escapeHtml(t('common.all'))}</option>${branches.map((b) => `<option value="${escapeHtml(b)}" ${stateLocal.branch === b ? 'selected' : ''}>${escapeHtml(b)}</option>`).join('')}</select></div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-ana-apply">${escapeHtml(t('common.confirm'))}</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-ana-reset">${escapeHtml(t('common.reset'))}</button>
        </div>
      </section>
      <div class="tabs-bar" style="margin-bottom:1rem;">
        <button type="button" class="tab-pill ${stateLocal.tab === 'correspondence' ? 'active' : ''}" data-atab="correspondence">${escapeHtml(t('ana.tabCorr'))}</button>
        <button type="button" class="tab-pill ${stateLocal.tab === 'tasks' ? 'active' : ''}" data-atab="tasks">${escapeHtml(t('ana.tabTasks'))}</button>
        <button type="button" class="tab-pill ${stateLocal.tab === 'report' ? 'active' : ''}" data-atab="report">${iconSvg('file-spreadsheet', 14)} ${escapeHtml(t('ana.tabReport'))}</button>
      </div>
      ${bodyHtml}
    `;

    container.querySelectorAll('[data-atab]').forEach((btn) => btn.addEventListener('click', () => { stateLocal.tab = btn.dataset.atab; loadAndRender(); }));
    container.querySelector('#btn-ana-apply')?.addEventListener('click', () => {
      stateLocal.from = container.querySelector('#ana-from').value; stateLocal.to = container.querySelector('#ana-to').value;
      stateLocal.category = container.querySelector('#ana-cat').value; stateLocal.status = container.querySelector('#ana-status').value;
      stateLocal.branch = container.querySelector('#ana-branch').value; loadAndRender();
    });
    container.querySelector('#btn-ana-reset')?.addEventListener('click', () => {
      stateLocal.from = ''; stateLocal.to = ''; stateLocal.category = ''; stateLocal.branch = ''; stateLocal.status = ''; loadAndRender();
    });
    container.querySelector('#rep-dataset')?.addEventListener('change', (e) => { stateLocal.reportDataset = e.target.value; stateLocal.selectedColKeys = null; loadAndRender(); });
    container.querySelectorAll('.rep-col-check').forEach((cb) => cb.addEventListener('change', () => {
      if (cb.checked && !stateLocal.selectedColKeys.includes(cb.value)) stateLocal.selectedColKeys.push(cb.value);
      else if (!cb.checked && stateLocal.selectedColKeys.length > 1) stateLocal.selectedColKeys = stateLocal.selectedColKeys.filter((k) => k !== cb.value);
      loadAndRender();
    }));
    container.querySelectorAll('[data-col-move]').forEach((btn) => btn.addEventListener('click', () => {
      const idx = stateLocal.selectedColKeys.indexOf(btn.dataset.colKey);
      const swap = btn.dataset.colMove === 'up' ? idx - 1 : idx + 1;
      if (idx === -1 || swap < 0 || swap >= stateLocal.selectedColKeys.length) return;
      const tmp = stateLocal.selectedColKeys[idx]; stateLocal.selectedColKeys[idx] = stateLocal.selectedColKeys[swap]; stateLocal.selectedColKeys[swap] = tmp;
      loadAndRender();
    }));
    container.querySelector('#btn-ana-drag-cols')?.addEventListener('click', () => {
      openColumnPickerModal({
        datasetKey: `report_${stateLocal.reportDataset}`,
        allCols: activeDs.cols,
        onChange: (st) => {
          stateLocal.selectedColKeys = st.order.filter((k) => st.visible.includes(k));
          loadAndRender();
        }
      });
    });
    const printAnalyticsReport = async (orientation) => {
      const sealUri = await getOfficialSealDataUri(lang);
      const rTitle = `${t('ana.title')} — ${t(`nav.${stateLocal.reportDataset}`, stateLocal.reportDataset)}`;
      const estPages = estimateRegisterPages(activeDs.rows.length, { orientation, fontSize: 11 });
      const certHtml = buildRegisterCertificateHtml({ totalPages: estPages, registerTitle: rTitle, sealDataUri: sealUri, lang });
      printRegisterTable({ title: rTitle, columns: orderedCols, rows: activeDs.rows, orientation, letterheadMode: true, showCornerSeal: true, sealDataUri: sealUri, certificateHtml: certHtml });
    };
    container.querySelector('#btn-rep-pdf-portrait')?.addEventListener('click', () => printAnalyticsReport('portrait'));
    container.querySelector('#btn-rep-pdf-landscape')?.addEventListener('click', () => printAnalyticsReport('landscape'));
    container.querySelector('#btn-rep-csv')?.addEventListener('click', () => { exportToCsv({ filename: `TapalSetu_${stateLocal.reportDataset}_Report`, columns: orderedCols, rows: activeDs.rows }); showToast('CSV downloaded (UTF-8 Gujarati compatible).', { type: 'success' }); });
  }
  await loadAndRender();
}
