/**
 * Complete TapalSetu Module Registry (Phases 1, 2 & 3 — 100% Live Modules)
 */
import { hasPermission } from '../services/authService.js';
import { accessDeniedHtml } from '../components/stateViews.js';
import { renderDashboard } from './dashboard.js';
import { renderInwardModule } from './inwardModule.js';
import { renderWorksheetModule } from './worksheetModule.js';
import { renderOutwardModule } from './outwardModule.js';
import { renderPendingModule } from './pendingModule.js';
import { renderMasterModule } from './masterModule.js';
import { renderFilesModule } from './filesModule.js';
import { renderTasksModule } from './tasksModule.js';
import { renderAnalyticsModule } from './analyticsModule.js';
import { renderPrintModule } from './printModule.js';
import { renderUsersModule } from './usersModule.js';
import { renderBackupModule } from './backupModule.js';
import { renderSettingsModule } from './settingsModule.js';

export async function renderActiveRoute(container, route) {
  if (!hasPermission(route)) { container.innerHTML = accessDeniedHtml(); return; }
  switch (route) {
    case 'dashboard': await renderDashboard(container); return;
    case 'inward': await renderInwardModule(container); return;
    case 'worksheets': await renderWorksheetModule(container); return;
    case 'outward': await renderOutwardModule(container); return;
    case 'pending': await renderPendingModule(container); return;
    case 'master': await renderMasterModule(container); return;
    case 'files': await renderFilesModule(container); return;
    case 'tasks': await renderTasksModule(container); return;
    case 'analytics': await renderAnalyticsModule(container); return;
    case 'print': await renderPrintModule(container); return;
    case 'users': await renderUsersModule(container); return;
    case 'backup': await renderBackupModule(container); return;
    case 'settings': await renderSettingsModule(container); return;
    default: await renderDashboard(container);
  }
}
