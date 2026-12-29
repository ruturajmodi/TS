/**
 * Complete Bilingual Translation Engine (English & Gujarati)
 */
import { state } from './state.js';

export const DICTIONARY = {
  en: {
    'app.name': 'TapalSetu',
    'app.tagline': 'Government Office Correspondence & Task Management',
    'app.phaseBadge': 'Phase 1 · Foundation',

    // Modes & Auth
    'mode.demo': 'Demo Mode',
    'mode.cloud': 'Cloud Mode',
    'mode.demoDesc': 'Isolated local sandbox with realistic sample office records',
    'mode.cloudDesc': 'Firebase Authentication & security-rule enforced office sync',
    'auth.welcome': 'Sign in to TapalSetu',
    'auth.subtitle': 'Manage official inward/outward registers, files, and workflows securely.',
    'auth.heroTitle': 'Modern Correspondence Governance for Public Offices',
    'auth.heroDesc': 'Unified inward register, officer forwarding, branch worksheets, outward dispatch, online files, and task accountability — offline-first and bilingual.',
    'auth.feat1Title': 'Complete Correspondence Lifecycle',
    'auth.feat1Desc': 'Registry Clerk → Officer → Branch Employee → Worksheet → Outward Disposal with full audit trails.',
    'auth.feat2Title': 'Isolated Local IndexedDB + Cloud Ready',
    'auth.feat2Desc': 'Strict per-account data isolation between Demo sandbox and Firebase Cloud accounts.',
    'auth.feat3Title': 'Gujarati & English Native Experience',
    'auth.feat3Desc': 'Instant bilingual switching across navigation, tables, registers, and official records.',
    'auth.username': 'Username or Email',
    'auth.email': 'Official Email Address',
    'auth.password': 'Password',
    'auth.signInDemo': 'Sign In to Demo Workspace',
    'auth.signInCloud': 'Sign In with Firebase Cloud',
    'auth.quickDemoTitle': 'Sample Demo Accounts (Password: demo123)',
    'auth.useAccount': 'Fill',
    'auth.invalidCredentials': 'Invalid username/email or password.',
    'auth.accountDisabled': 'This account is currently disabled.',
    'auth.sessionExpired': 'Your session has expired. Please sign in again.',
    'auth.loggedOut': 'You have been signed out securely.',
    'auth.cloudUnconfiguredTitle': 'Firebase Cloud Not Configured Yet',
    'auth.cloudUnconfiguredDesc': 'To enable Cloud Mode, copy firebase/firebase-config.example.js to firebase/firebase-config.js with your Firebase project keys. Demo Mode works immediately without Firebase.',
    'auth.switchUser': 'Switch User',
    'auth.switchUserHint': 'Authenticate with credentials to switch active user account.',
    'auth.logout': 'Sign Out',
    'auth.logoutConfirmTitle': 'Sign out of TapalSetu?',
    'auth.logoutConfirmMsg': 'Your local records remain safely stored in IndexedDB. Unsaved form edits will be discarded.',

    // Roles
    'role.officer': 'Officer / Admin',
    'role.registry_clerk': 'Registry Clerk',
    'role.branch_employee': 'Branch Employee',

    // Navigation
    'nav.section.core': 'Overview',
    'nav.section.correspondence': 'Correspondence & Files',
    'nav.section.management': 'Tasks & Reporting',
    'nav.section.admin': 'Administration',
    'nav.dashboard': 'Dashboard',
    'nav.inward': 'Inward Register',
    'nav.worksheets': 'Worksheet Register',
    'nav.outward': 'Outward Register',
    'nav.pending': 'Pending Register',
    'nav.master': 'Master Register',
    'nav.files': 'Online Files',
    'nav.tasks': 'Task Manager',
    'nav.analytics': 'Analytics & Reports',
    'nav.print': 'Print & Export',
    'nav.users': 'User Management',
    'nav.backup': 'Backup & Restore',
    'nav.settings': 'Settings',
    'nav.collapse': 'Collapse sidebar',
    'nav.expand': 'Expand sidebar',
    'nav.menu': 'Menu',

    // Header & User
    'header.profile': 'My Profile',
    'header.language': 'ગુજરાતી',
    'header.themeDark': 'Dark Theme',
    'header.themeLight': 'Light Theme',
    'header.sessionExpires': 'Session valid until',

    // Dashboard
    'dash.title': 'Office Dashboard',
    'dash.subtitle': 'Live metrics computed directly from your isolated IndexedDB workspace.',
    'dash.kpi.inward': 'Total Inward',
    'dash.kpi.outward': 'Total Outward',
    'dash.kpi.pending': 'Pending Correspondence',
    'dash.kpi.files': 'Online Files',
    'dash.kpi.inwardSub': 'Registered incoming tapal',
    'dash.kpi.outwardSub': 'Dispatched official letters',
    'dash.kpi.pendingSub': 'Awaiting branch disposal',
    'dash.kpi.filesSub': 'Active & open office files',
    'dash.filter.all': 'All Dates',
    'dash.filter.today': 'Today',
    'dash.filter.7d': 'Last 7 Days',
    'dash.filter.30d': 'Last 30 Days',
    'dash.filter.custom': 'Custom',
    'dash.filter.from': 'From',
    'dash.filter.to': 'To',
    'dash.categoryStats': 'Category-wise Correspondence',
    'dash.categorySub': 'Distribution across registered inward records',
    'dash.quickShortcuts': 'Quick Shortcuts',
    'dash.quickShortcutsSub': 'Jump directly to key registers & foundation tools',
    'dash.recentTitle': 'Recent Correspondence',
    'dash.recentSub': 'Latest inward & outward activity stored in database',
    'dash.resetDemo': 'Reset Demo Data',
    'dash.resetDemoConfirm': 'Restore the demo database to its fresh sample dataset? Any changes made in Demo Mode will be reset.',
    'dash.demoResetSuccess': 'Demo sample dataset restored successfully.',

    // Common & Table
    'common.search': 'Search by number, subject, sender, file...',
    'common.allCategories': 'All Categories',
    'common.allStatuses': 'All Statuses',
    'common.allPriorities': 'All Priorities',
    'common.view': 'View',
    'common.close': 'Close',
    'common.cancel': 'Cancel',
    'common.confirm': 'Confirm',
    'common.save': 'Save Changes',
    'common.reset': 'Reset',
    'common.loading': 'Loading records...',
    'common.emptyTitle': 'No matching records found',
    'common.emptyDesc': 'Try clearing search filters or selecting a wider date range.',
    'common.showing': 'Showing',
    'common.of': 'of',
    'common.records': 'records',
    'common.prev': 'Previous',
    'common.next': 'Next',
    'common.required': 'This field is required.',
    'common.invalidEmail': 'Please enter a valid email address.',
    'common.accessDeniedTitle': 'Access Restricted',
    'common.accessDeniedDesc': 'Your current role does not have permission to access this register.',

    // Columns & Record Fields
    'field.number': 'Register No.',
    'field.date': 'Date',
    'field.type': 'Type',
    'field.subject': 'Subject',
    'field.party': 'Sender / Recipient',
    'field.category': 'Category',
    'field.priority': 'Priority',
    'field.status': 'Status',
    'field.branch': 'Branch',
    'field.fileNo': 'File No.',
    'field.method': 'Method',
    'field.attachments': 'Attachments',
    'field.remarks': 'Remarks',
    'field.actions': 'Actions',
    'field.assignee': 'Assigned To',
    'field.dueDate': 'Due Date',
    'field.username': 'Username',
    'field.role': 'Role',
    'field.forwardingHistory': 'Forwarding History',
    'field.recordDetails': 'Record Details',

    // Categories, Priorities, Statuses
    'cat.general': 'General',
    'cat.rti': 'RTI',
    'cat.mp_mla': 'MP/MLA',
    'cat.resolution': 'Resolution / Circular',
    'cat.court': 'Court Matter',
    'cat.government': 'Government',

    'prio.normal': 'Normal',
    'prio.important': 'Important',
    'prio.urgent': 'Urgent',
    'prio.low': 'Low',
    'prio.medium': 'Medium',
    'prio.high': 'High',

    'status.registered': 'Registered',
    'status.forwarded': 'Forwarded',
    'status.received': 'Received',
    'status.in_process': 'In Process',
    'status.disposed': 'Disposed',
    'status.dispatched': 'Dispatched',
    'status.pending': 'Pending',
    'status.in_progress': 'In Progress',
    'status.completed': 'Completed',
    'status.open': 'Open',
    'status.closed': 'Closed',
    'status.archived': 'Archived',
    'status.active': 'Active',
    'status.disabled': 'Disabled',

    // Settings & Diagnostics (Phase 1 Functional)
    'settings.title': 'Foundation Settings & Diagnostics',
    'settings.subtitle': 'Configure office identity, appearance, session policy, and verify IndexedDB health.',
    'settings.officeSection': 'Office Profile & Localization',
    'settings.officeNameEn': 'Office Name (English)',
    'settings.officeNameGu': 'Office Name (Gujarati)',
    'settings.defaultLang': 'Interface Language',
    'settings.theme': 'Color Theme',
    'settings.sessionTimeout': 'Session Expiry (Minutes)',
    'settings.saved': 'Settings saved to local database.',
    'settings.dbDiagTitle': 'IndexedDB Architecture & Self-Test',
    'settings.dbDiagSub': 'Verify database versioning, 13-store schema, isolation, and CRUD persistence.',
    'settings.runSelfTest': 'Run Live CRUD Self-Test',
    'settings.selfTestPass': 'All database checks passed (Create, Read, Update, Delete & Timestamps verified).',
    'settings.selfTestFail': 'Database self-test encountered an error.',
    'settings.activeNamespace': 'Active Isolated DB',
    'settings.schemaVersion': 'Schema Version',
    'settings.totalStores': 'Initialized Object Stores',

    // Phase 1 Module Explorer Banner
    'explorer.phase2Notice': 'Phase 1 Live Database Explorer — Showing real records from IndexedDB. Full creation, forwarding, worksheet, outward & disposal workflows activate in Phase 2.',
    'explorer.phase3Notice': 'Phase 1 Live Database Explorer — Showing real foundation records from IndexedDB. Full administration, reporting, print & cloud sync workflows activate in Phase 3.',
    'explorer.dbStore': 'IndexedDB Store',

    // Profile Modal
    'profile.title': 'User Profile & Session',
    'profile.fullName': 'Full Name',
    'profile.branch': 'Branch / Section',
    'profile.role': 'Assigned Role',
    'profile.mode': 'Workspace Mode',
    'profile.permissions': 'Authorized Registers',
    'profile.updated': 'Profile details updated.'
  },

  gu: {
    'app.name': 'ટપાલસેતુ',
    'app.tagline': 'સરકારી કચેરી ટપાલ વ્યવસ્થાપન અને કામગીરી પ્રણાલી',
    'app.phaseBadge': 'તબક્કો ૧ · ફાઉન્ડેશન',

    // Modes & Auth
    'mode.demo': 'ડેમો મોડ',
    'mode.cloud': 'ક્લાઉડ મોડ',
    'mode.demoDesc': 'નમૂનારૂપ કચેરી રેકોર્ડ્સ સાથે અલગ લોકલ સેન્ડબોક્સ',
    'mode.cloudDesc': 'Firebase પ્રમાણીકરણ અને સુરક્ષા નિયમો આધારિત કચેરી સિંક',
    'auth.welcome': 'ટપાલસેતુમાં લોગિન કરો',
    'auth.subtitle': 'સરકારી આવક-જાવક રજીસ્ટર, ફાઈલો અને કામગીરી સુરક્ષિત રીતે સંચાલિત કરો.',
    'auth.heroTitle': 'સરકારી કચેરીઓ માટે આધુનિક ટપાલ વ્યવસ્થાપન',
    'auth.heroDesc': 'આવક રજીસ્ટર, અધિકારી માર્કિંગ, શાખા વર્કશીટ, જાવક રવાનગી, ઓનલાઈન ફાઈલો અને ટાસ્ક ટ્રેકિંગ — ઓફલાઈન અને દ્વિભાષી પ્રણાલી.',
    'auth.feat1Title': 'સંપૂર્ણ ટપાલ કાર્યપ્રણાલી',
    'auth.feat1Desc': 'નોંધણી કારકુન → અધિકારી → શાખા કર્મચારી → વર્કશીટ → જાવક/નિકાલ સંપૂર્ણ ઇતિહાસ સાથે.',
    'auth.feat2Title': 'અલગ લોકલ IndexedDB + ક્લાઉડ તૈયાર',
    'auth.feat2Desc': 'ડેમો ડેટા અને વાસ્તવિક ક્લાઉડ ખાતાના ડેટા વચ્ચે સંપૂર્ણ અલગતા (Isolation).',
    'auth.feat3Title': 'ગુજરાતી અને અંગ્રેજી સંપૂર્ણ સપોર્ટ',
    'auth.feat3Desc': 'નેવિગેશન, રજીસ્ટર, કોષ્ટકો અને સત્તાવાર વિગતોમાં ત્વરિત ભાષા બદલવાની સુવિધા.',
    'auth.username': 'યુઝરનેમ અથવા ઇમેઇલ',
    'auth.email': 'સત્તાવાર ઇમેઇલ સરનામું',
    'auth.password': 'પાસવર્ડ',
    'auth.signInDemo': 'ડેમો વર્કસ્પેસમાં પ્રવેશ કરો',
    'auth.signInCloud': 'Firebase ક્લાઉડથી લોગિન કરો',
    'auth.quickDemoTitle': 'નમૂના ડેમો ખાતાઓ (પાસવર્ડ: demo123)',
    'auth.useAccount': 'ભરો',
    'auth.invalidCredentials': 'અમાન્ય યુઝરનેમ/ઇમેઇલ અથવા પાસવર્ડ.',
    'auth.accountDisabled': 'આ ખાતું હાલમાં નિષ્ક્રિય (Disabled) છે.',
    'auth.sessionExpired': 'તમારું સેશન સમાપ્ત થયું છે. કૃપા કરીને ફરી લોગિન કરો.',
    'auth.loggedOut': 'તમે સુરક્ષિત રીતે લોગઆઉટ થયા છો.',
    'auth.cloudUnconfiguredTitle': 'Firebase ક્લાઉડ હજુ કોન્ફિગર કરેલ નથી',
    'auth.cloudUnconfiguredDesc': 'ક્લાઉડ મોડ ચાલુ કરવા માટે firebase/firebase-config.example.js ને firebase/firebase-config.js તરીકે કોપી કરી તમારી Firebase વિગતો ઉમેરો. ડેમો મોડ તરત જ વાપરી શકાય છે.',
    'auth.switchUser': 'યુઝર બદલો',
    'auth.switchUserHint': 'સક્રિય યુઝર બદલવા માટે પાસવર્ડ સાથે પ્રમાણીકરણ કરો.',
    'auth.logout': 'લોગઆઉટ',
    'auth.logoutConfirmTitle': 'ટપાલસેતુમાંથી લોગઆઉટ થવું છે?',
    'auth.logoutConfirmMsg': 'તમારા લોકલ રેકોર્ડ્સ IndexedDB માં સુરક્ષિત રહેશે. સેવ ન કરેલા ફેરફારો રદ થશે.',

    // Roles
    'role.officer': 'અધિકારી / એડમિન',
    'role.registry_clerk': 'નોંધણી કારકુન',
    'role.branch_employee': 'શાખા કર્મચારી',

    // Navigation
    'nav.section.core': 'સારાંશ',
    'nav.section.correspondence': 'ટપાલ અને ફાઈલો',
    'nav.section.management': 'ટાસ્ક અને રિપોર્ટ્સ',
    'nav.section.admin': 'વહીવટ અને સેટિંગ્સ',
    'nav.dashboard': 'ડેશબોર્ડ',
    'nav.inward': 'આવક રજીસ્ટર',
    'nav.worksheets': 'વર્કશીટ રજીસ્ટર',
    'nav.outward': 'જાવક રજીસ્ટર',
    'nav.pending': 'પડતર ટપાલ',
    'nav.master': 'માસ્ટર રજીસ્ટર',
    'nav.files': 'ઓનલાઈન ફાઈલો',
    'nav.tasks': 'ટાસ્ક મેનેજર',
    'nav.analytics': 'વિશ્લેષણ અને રિપોર્ટ્સ',
    'nav.print': 'પ્રિન્ટ અને એક્સપોર્ટ',
    'nav.users': 'યુઝર મેનેજમેન્ટ',
    'nav.backup': 'બેકઅપ અને રિસ્ટોર',
    'nav.settings': 'સેટિંગ્સ',
    'nav.collapse': 'સાઇડબાર સંકોચો',
    'nav.expand': 'સાઇડબાર વિસ્તૃત કરો',
    'nav.menu': 'મેનુ',

    // Header & User
    'header.profile': 'મારી પ્રોફાઈલ',
    'header.language': 'English',
    'header.themeDark': 'ડાર્ક થીમ',
    'header.themeLight': 'લાઇટ થીમ',
    'header.sessionExpires': 'સેશન માન્ય સમય',

    // Dashboard
    'dash.title': 'કચેરી ડેશબોર્ડ',
    'dash.subtitle': 'તમારા અલગ IndexedDB ડેટાબેઝમાંથી સીધી ગણતરી કરાયેલ જીવંત આંકડાકીય માહિતી.',
    'dash.kpi.inward': 'કુલ આવક ટપાલ',
    'dash.kpi.outward': 'કુલ જાવક ટપાલ',
    'dash.kpi.pending': 'પડતર ટપાલ',
    'dash.kpi.files': 'ઓનલાઈન ફાઈલો',
    'dash.kpi.inwardSub': 'નોંધાયેલ આવક પત્રવ્યવહાર',
    'dash.kpi.outwardSub': 'રવાના કરાયેલ સત્તાવાર પત્રો',
    'dash.kpi.pendingSub': 'શાખા કક્ષાએ નિકાલ બાકી',
    'dash.kpi.filesSub': 'સક્રિય અને ખુલ્લી કચેરી ફાઈલો',
    'dash.filter.all': 'બધી તારીખ',
    'dash.filter.today': 'આજે',
    'dash.filter.7d': 'છેલ્લા ૭ દિવસ',
    'dash.filter.30d': 'છેલ્લા ૩૦ દિવસ',
    'dash.filter.custom': 'કસ્ટમ',
    'dash.filter.from': 'તારીખથી',
    'dash.filter.to': 'તારીખ સુધી',
    'dash.categoryStats': 'કેટેગરી મુજબ ટપાલ વિગત',
    'dash.categorySub': 'નોંધાયેલ આવક ટપાલનું વર્ગીકરણ',
    'dash.quickShortcuts': 'ઝડપી શોર્ટકટ્સ',
    'dash.quickShortcutsSub': 'મુખ્ય રજીસ્ટર અને ફાઉન્ડેશન સાધનો પર સીધા જાઓ',
    'dash.recentTitle': 'તાજેતરની ટપાલ નોંધણી',
    'dash.recentSub': 'ડેટાબેઝમાં સંગ્રહિત તાજેતરના આવક અને જાવક રેકોર્ડ્સ',
    'dash.resetDemo': 'ડેમો ડેટા રીસેટ કરો',
    'dash.resetDemoConfirm': 'શું તમે ડેમો ડેટાબેઝને મૂળ નમૂના રેકોર્ડ્સ પર રીસેટ કરવા માંગો છો? ડેમો મોડમાં કરેલા ફેરફારો ભૂંસાઈ જશે.',
    'dash.demoResetSuccess': 'ડેમો નમૂના ડેટા સફળતાપૂર્વક પુનઃસ્થાપિત થયો.',

    // Common & Table
    'common.search': 'નંબર, વિષય, મોકલનાર અથવા ફાઈલથી શોધો...',
    'common.allCategories': 'બધી કેટેગરી',
    'common.allStatuses': 'બધી સ્થિતિ',
    'common.allPriorities': 'બધી અગ્રતા',
    'common.view': 'જુઓ',
    'common.close': 'બંધ કરો',
    'common.cancel': 'રદ કરો',
    'common.confirm': 'ખાતરી કરો',
    'common.save': 'ફેરફારો સેવ કરો',
    'common.reset': 'રીસેટ',
    'common.loading': 'રેકોર્ડ્સ લોડ થઈ રહ્યા છે...',
    'common.emptyTitle': 'કોઈ અનુરૂપ રેકોર્ડ મળ્યો નથી',
    'common.emptyDesc': 'શોધ ફિલ્ટર સાફ કરો અથવા અન્ય તારીખ પસંદ કરો.',
    'common.showing': 'દર્શાવેલ',
    'common.of': 'માંથી',
    'common.records': 'રેકોર્ડ્સ',
    'common.prev': 'પાછલું',
    'common.next': 'આગલું',
    'common.required': 'આ વિગત ભરવી ફરજિયાત છે.',
    'common.invalidEmail': 'કૃપા કરીને માન્ય ઇમેઇલ સરનામું દાખલ કરો.',
    'common.accessDeniedTitle': 'પ્રવેશ પ્રતિબંધિત',
    'common.accessDeniedDesc': 'તમારી વર્તમાન ભૂમિકાને આ રજીસ્ટર જોવાની પરવાનગી નથી.',

    // Columns & Record Fields
    'field.number': 'રજીસ્ટર નં.',
    'field.date': 'તારીખ',
    'field.type': 'પ્રકાર',
    'field.subject': 'વિષય',
    'field.party': 'મોકલનાર / મેળવનાર',
    'field.category': 'કેટેગરી',
    'field.priority': 'અગ્રતા',
    'field.status': 'સ્થિતિ',
    'field.branch': 'શાખા',
    'field.fileNo': 'ફાઈલ નં.',
    'field.method': 'પદ્ધતિ',
    'field.attachments': 'બિડાણ',
    'field.remarks': 'નોંધ / શેરો',
    'field.actions': 'ક્રિયા',
    'field.assignee': 'જવાબદાર કર્મચારી',
    'field.dueDate': 'નિયત તારીખ',
    'field.username': 'યુઝરનેમ',
    'field.role': 'ભૂમિકા',
    'field.forwardingHistory': 'ફોરવર્ડિંગ ઇતિહાસ',
    'field.recordDetails': 'રેકોર્ડની સંપૂર્ણ વિગત',

    // Categories, Priorities, Statuses
    'cat.general': 'સામાન્ય',
    'cat.rti': 'માહિતી અધિકાર (RTI)',
    'cat.mp_mla': 'સાંસદ / ધારાસભ્ય',
    'cat.resolution': 'ઠરાવ / પરિપત્ર',
    'cat.court': 'કોર્ટ મેટર',
    'cat.government': 'સરકારી',

    'prio.normal': 'સામાન્ય',
    'prio.important': 'અગત્યનું',
    'prio.urgent': 'તાત્કાલિક',
    'prio.low': 'ઓછી',
    'prio.medium': 'મધ્યમ',
    'prio.high': 'ઉચ્ચ',

    'status.registered': 'નોંધાયેલ',
    'status.forwarded': 'ફોરવર્ડ કરેલ',
    'status.received': 'મળેલ',
    'status.in_process': 'પ્રક્રિયામાં',
    'status.disposed': 'નિકાલ કરેલ',
    'status.dispatched': 'રવાના કરેલ',
    'status.pending': 'પડતર',
    'status.in_progress': 'ચાલુ',
    'status.completed': 'પૂર્ણ',
    'status.open': 'ખુલ્લી',
    'status.closed': 'બંધ',
    'status.archived': 'આર્કાઇવ',
    'status.active': 'સક્રિય',
    'status.disabled': 'નિષ્ક્રિય',

    // Settings & Diagnostics
    'settings.title': 'ફાઉન્ડેશન સેટિંગ્સ અને ડાયગ્નોસ્ટિક્સ',
    'settings.subtitle': 'કચેરીની ઓળખ, ભાષા, થીમ, સેશન નીતિ અને IndexedDB સ્થિતિ તપાસો.',
    'settings.officeSection': 'કચેરી વિગત અને ભાષા સેટિંગ્સ',
    'settings.officeNameEn': 'કચેરીનું નામ (અંગ્રેજી)',
    'settings.officeNameGu': 'કચેરીનું નામ (ગુજરાતી)',
    'settings.defaultLang': 'એપ્લિકેશનની ભાષા',
    'settings.theme': 'રંગ થીમ',
    'settings.sessionTimeout': 'સેશન સમયમર્યાદા (મિનિટ)',
    'settings.saved': 'સેટિંગ્સ લોકલ ડેટાબેઝમાં સેવ થઈ ગયા છે.',
    'settings.dbDiagTitle': 'IndexedDB આર્કિટેક્ચર અને સેલ્ફ-ટેસ્ટ',
    'settings.dbDiagSub': 'ડેટાબેઝ વર્ઝનિંગ, ૧૩-સ્ટોર સ્કીમા, ડેટા આઇસોલેશન અને CRUD તપાસ.',
    'settings.runSelfTest': 'લાઇવ CRUD સેલ્ફ-ટેસ્ટ ચલાવો',
    'settings.selfTestPass': 'તમામ ડેટાબેઝ પરીક્ષણો સફળ (Create, Read, Update, Delete અને Timestamps ચકાસાયેલ).',
    'settings.selfTestFail': 'ડેટાબેઝ સેલ્ફ-ટેસ્ટમાં ભૂલ આવી.',
    'settings.activeNamespace': 'સક્રિય અલગ ડેટાબેઝ',
    'settings.schemaVersion': 'સ્કીમા વર્ઝન',
    'settings.totalStores': 'તૈયાર ઓબ્જેક્ટ સ્ટોર્સ',

    // Phase 1 Explorer Banner
    'explorer.phase2Notice': 'તબક્કો ૧ લાઇવ ડેટાબેઝ એક્સપ્લોરર — IndexedDB માંથી વાસ્તવિક રેકોર્ડ્સ દર્શાવે છે. નવી નોંધણી, ફોરવર્ડિંગ, વર્કશીટ, જાવક અને નિકાલ કાર્યપ્રણાલી તબક્કો ૨ માં સક્રિય થશે.',
    'explorer.phase3Notice': 'તબક્કો ૧ લાઇવ ડેટાબેઝ એક્સપ્લોરર — IndexedDB માંથી વાસ્તવિક ફાઉન્ડેશન રેકોર્ડ્સ દર્શાવે છે. સંપૂર્ણ વહીવટ, રિપોર્ટ્સ, પ્રિન્ટ અને ક્લાઉડ સિંક તબક્કો ૩ માં સક્રિય થશે.',
    'explorer.dbStore': 'IndexedDB સ્ટોર',

    // Profile Modal
    'profile.title': 'યુઝર પ્રોફાઈલ અને સેશન',
    'profile.fullName': 'પૂરું નામ',
    'profile.branch': 'શાખા / વિભાગ',
    'profile.role': 'સોંપાયેલ ભૂમિકા',
    'profile.mode': 'વર્કસ્પેસ મોડ',
    'profile.permissions': 'અધિકૃત રજીસ્ટર',
    'profile.updated': 'પ્રોફાઈલ વિગતો અપડેટ થઈ ગઈ છે.'
  }
};

export function t(key, fallback = '') {
  const lang = state.get('lang') || 'en';
  return DICTIONARY[lang]?.[key] ?? DICTIONARY.en[key] ?? fallback || key;
}

export function getLang() {
  return state.get('lang') || 'en';
}

export function toggleLanguage() {
  const next = getLang() === 'en' ? 'gu' : 'en';
  state.set('lang', next);
  return next;
}

export function labelCategory(code) {
  return t(`cat.${code}`, code || '—');
}

export function labelPriority(code) {
  return t(`prio.${code}`, code || '—');
}

export function labelStatus(code) {
  return t(`status.${code}`, code || '—');
}

export function labelRole(code) {
  return t(`role.${code}`, code || '—');
}
