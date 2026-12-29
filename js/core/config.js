/**
 * Application Configuration, Navigation Tree & Role Permissions
 */

export const APP_META = {
  name: 'TapalSetu',
  guName: 'ટપાલસેતુ',
  version: '4.1.0-phase4-step1',
  phase: 4,
  dbVersion: 2,
  defaultSessionMinutes: 120
};

export const ROLES = {
  OFFICER: 'officer',
  REGISTRY_CLERK: 'registry_clerk',
  BRANCH_EMPLOYEE: 'branch_employee'
};

export const ALL_REGISTERS = [
  'dashboard',
  'inward',
  'worksheets',
  'outward',
  'pending',
  'master',
  'files',
  'tasks',
  'analytics',
  'print',
  'users',
  'settings',
  'backup'
];

export const DEFAULT_ROLE_PERMISSIONS = {
  [ROLES.OFFICER]: [...ALL_REGISTERS],
  [ROLES.REGISTRY_CLERK]: ['dashboard', 'inward', 'outward', 'pending', 'master', 'print', 'settings'],
  [ROLES.BRANCH_EMPLOYEE]: ['dashboard', 'inward', 'worksheets', 'pending', 'files', 'tasks', 'settings']
};

export const NAV_SECTIONS = [
  {
    id: 'core',
    labelKey: 'nav.section.core',
    items: [
      { id: 'dashboard', path: 'dashboard', icon: 'layout-dashboard', labelKey: 'nav.dashboard', phase: 1 }
    ]
  },
  {
    id: 'correspondence',
    labelKey: 'nav.section.correspondence',
    items: [
      { id: 'inward', path: 'inward', icon: 'inbox', labelKey: 'nav.inward', phase: 4, badgeKey: 'inward' },
      { id: 'worksheets', path: 'worksheets', icon: 'clipboard-list', labelKey: 'nav.worksheets', phase: 4, badgeKey: 'worksheets' },
      { id: 'outward', path: 'outward', icon: 'send', labelKey: 'nav.outward', phase: 4, badgeKey: 'outward' },
      { id: 'pending', path: 'pending', icon: 'clock', labelKey: 'nav.pending', phase: 4, badgeKey: 'pending' },
      { id: 'master', path: 'master', icon: 'book-open', labelKey: 'nav.master', phase: 2 },
      { id: 'files', path: 'files', icon: 'folder-kanban', labelKey: 'nav.files', phase: 4, badgeKey: 'files' }
    ]
  },
  {
    id: 'productivity',
    labelKey: 'nav.section.management',
    items: [
      { id: 'tasks', path: 'tasks', icon: 'check-square', labelKey: 'nav.tasks', phase: 4, badgeKey: 'tasks' },
      { id: 'analytics', path: 'analytics', icon: 'bar-chart-3', labelKey: 'nav.analytics', phase: 3 },
      { id: 'print', path: 'print', icon: 'printer', labelKey: 'nav.print', phase: 3 }
    ]
  },
  {
    id: 'admin',
    labelKey: 'nav.section.admin',
    items: [
      { id: 'users', path: 'users', icon: 'users', labelKey: 'nav.users', phase: 3 },
      { id: 'backup', path: 'backup', icon: 'database', labelKey: 'nav.backup', phase: 3 },
      { id: 'settings', path: 'settings', icon: 'settings', labelKey: 'nav.settings', phase: 1 }
    ]
  }
];

export const MOBILE_BOTTOM_NAV = [
  { id: 'dashboard', path: 'dashboard', icon: 'layout-dashboard', labelKey: 'nav.dashboard' },
  { id: 'inward', path: 'inward', icon: 'inbox', labelKey: 'nav.inward' },
  { id: 'pending', path: 'pending', icon: 'clock', labelKey: 'nav.pending' },
  { id: 'files', path: 'files', icon: 'folder-kanban', labelKey: 'nav.files' },
  { id: 'settings', path: 'settings', icon: 'settings', labelKey: 'nav.settings' }
];
