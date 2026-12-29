/**
 * Demo Mode Seed Service
 * Populates realistic bilingual Gujarat government-office sample records
 * strictly into TapalSetu_Demo_DB (never mixed with real cloud/user DBs).
 */
import { dbService, STORES } from './db.js';
import { DEFAULT_ROLE_PERMISSIONS, ROLES } from '../core/config.js';
import { hashPassword } from '../utils/crypto.js';
import { daysAgoISO, toISODate } from '../utils/date.js';

export async function ensureDemoSeeded(forceReset = false) {
  if (dbService.namespace !== 'demo') {
    throw new Error('SeedService guard: refusing to seed non-demo database.');
  }

  if (forceReset) {
    await dbService.clearAllStores();
  }

  const existingUsers = await dbService.count(STORES.USERS);
  if (existingUsers > 0 && !forceReset) {
    return false;
  }

  const today = toISODate(new Date());

  // 1. Sample Demo Users (Password for all demo accounts: demo123)
  const users = [
    {
      id: 'usr_demo_officer',
      username: 'officer',
      email: 'officer@tapalsetu.demo',
      name: 'Rajeshkumar Patel',
      nameGu: 'રાજેશકુમાર પટેલ',
      branch: 'Establishment Branch / મહેકમ શાખા',
      role: ROLES.OFFICER,
      status: 'active',
      salt: 'demo_salt_off',
      passwordHash: await hashPassword('demo123', 'demo_salt_off')
    },
    {
      id: 'usr_demo_clerk',
      username: 'clerk',
      email: 'clerk@tapalsetu.demo',
      name: 'Meenaben Desai',
      nameGu: 'મીનાબેન દેસાઈ',
      branch: 'Central Registry / રજીસ્ટ્રી શાખા',
      role: ROLES.REGISTRY_CLERK,
      status: 'active',
      salt: 'demo_salt_clk',
      passwordHash: await hashPassword('demo123', 'demo_salt_clk')
    },
    {
      id: 'usr_demo_employee',
      username: 'employee',
      email: 'employee@tapalsetu.demo',
      name: 'Kiranbhai Solanki',
      nameGu: 'કિરણભાઈ સોલંકી',
      branch: 'Establishment Branch / મહેકમ શાખા',
      role: ROLES.BRANCH_EMPLOYEE,
      status: 'active',
      salt: 'demo_salt_emp',
      passwordHash: await hashPassword('demo123', 'demo_salt_emp')
    }
  ];

  // 2. Register Permissions
  const permissions = users.map((u) => ({
    id: `prm_${u.id}`,
    userId: u.id,
    accessMode: u.role === ROLES.OFFICER ? 'full' : 'selective',
    registers: DEFAULT_ROLE_PERMISSIONS[u.role]
  }));

  // 3. Categories
  const categories = [
    { id: 'cat_general', code: 'general', nameEn: 'General', nameGu: 'સામાન્ય', scope: 'correspondence' },
    { id: 'cat_rti', code: 'rti', nameEn: 'RTI', nameGu: 'માહિતી અધિકાર (RTI)', scope: 'correspondence' },
    { id: 'cat_mp_mla', code: 'mp_mla', nameEn: 'MP/MLA', nameGu: 'સાંસદ / ધારાસભ્ય', scope: 'correspondence' },
    { id: 'cat_resolution', code: 'resolution', nameEn: 'Resolution / Circular', nameGu: 'ઠરાવ / પરિપત્ર', scope: 'correspondence' },
    { id: 'cat_court', code: 'court', nameEn: 'Court Matter', nameGu: 'કોર્ટ મેટર', scope: 'correspondence' },
    { id: 'cat_government', code: 'government', nameEn: 'Government', nameGu: 'સરકારી', scope: 'correspondence' },
    { id: 'cat_task_office_work', code: 'task_office_work', nameEn: 'Office Work', nameGu: 'કચેરી કામગીરી', scope: 'task' },
    { id: 'cat_task_file', code: 'task_file', nameEn: 'File', nameGu: 'ફાઈલ', scope: 'task' },
    { id: 'cat_task_meeting', code: 'task_meeting', nameEn: 'Meeting', nameGu: 'મીટિંગ', scope: 'task' },
    { id: 'cat_task_reminder', code: 'task_reminder', nameEn: 'Reminder', nameGu: 'રિમાઇન્ડર', scope: 'task' },
    { id: 'cat_task_personal', code: 'task_personal', nameEn: 'Personal', nameGu: 'અંગત', scope: 'task' },
    { id: 'cat_task_other', code: 'task_other', nameEn: 'Other', nameGu: 'અન્ય', scope: 'task' }
  ];

  // 4. Online Files
  const files = [
    {
      id: 'fil_001',
      fileNumber: 'EST/2026/014',
      category: 'government',
      subject: 'Annual Sanctioned Strength & Roster Verification 2026-27 (મંજૂર મહેકમ ચકાસણી)',
      branch: 'Establishment Branch',
      openingDate: daysAgoISO(24),
      responsibleOfficer: 'Rajeshkumar Patel',
      priority: 'important',
      status: 'open',
      remarks: 'Compiled quarterly establishment review submitted to GAD.'
    },
    {
      id: 'fil_002',
      fileNumber: 'RTI/2026/089',
      category: 'rti',
      subject: 'RTI First Appeal — Service Book & Seniority List Information',
      branch: 'Establishment Branch',
      openingDate: daysAgoISO(12),
      responsibleOfficer: 'Rajeshkumar Patel',
      priority: 'urgent',
      status: 'pending',
      remarks: 'Statutory 30-day deadline tracked.'
    },
    {
      id: 'fil_003',
      fileNumber: 'CRT/2026/022',
      category: 'court',
      subject: 'SCA High Court Affidavit — Pay Fixation Representation',
      branch: 'Legal & Establishment',
      openingDate: daysAgoISO(18),
      responsibleOfficer: 'Rajeshkumar Patel',
      priority: 'urgent',
      status: 'open',
      remarks: 'Para-wise remarks sent to Government Pleader office.'
    },
    {
      id: 'fil_004',
      fileNumber: 'GR/2026/051',
      category: 'resolution',
      subject: 'HRA & Dearness Allowance Circular Implementation (GCSR 2002)',
      branch: 'Accounts & Establishment',
      openingDate: daysAgoISO(8),
      responsibleOfficer: 'Rajeshkumar Patel',
      priority: 'normal',
      status: 'open',
      remarks: 'Circulated to all subordinate taluka offices.'
    },
    {
      id: 'fil_005',
      fileNumber: 'GEN/2026/104',
      category: 'general',
      subject: 'Office Furniture & IT Hardware Annual Maintenance Contract',
      branch: 'General Registry',
      openingDate: daysAgoISO(35),
      responsibleOfficer: 'Meenaben Desai',
      priority: 'normal',
      status: 'closed',
      remarks: 'Renewal order issued and file closed.'
    }
  ];

  // 5. Inward Records
  const inward = [
    {
      id: 'inw_001',
      inwardNumber: 'INW/2026/0101',
      trackingCode: 'TS-INW20260101-DM01',
      inwardDate: today,
      senderOutwardNumber: 'GAD/EST/2026/4412',
      senderOutwardDate: daysAgoISO(1),
      senderName: 'General Administration Dept., Gandhinagar',
      receivingMethod: 'Email',
      attachmentCount: 3,
      subject: 'Quarterly Vacancy & Recruitment Progress Return (ત્રિમાસિક ખાલી જગ્યા પત્રક)',
      category: 'government',
      priority: 'important',
      status: 'forwarded',
      branch: 'Establishment Branch',
      assignedTo: 'usr_demo_employee',
      assignedName: 'Kiranbhai Solanki',
      fileId: 'fil_001',
      fileNumber: 'EST/2026/014',
      remarks: 'Submit consolidated report within 5 working days.'
    },
    {
      id: 'inw_002',
      inwardNumber: 'INW/2026/0102',
      trackingCode: 'TS-INW20260102-DM02',
      inwardDate: today,
      senderOutwardNumber: 'RTI-APP-2026-88',
      senderOutwardDate: daysAgoISO(2),
      senderName: 'Shri Rameshchandra Joshi (Applicant)',
      receivingMethod: 'Speed Post',
      attachmentCount: 2,
      subject: 'RTI Application seeking Class-III Seniority List copy',
      category: 'rti',
      priority: 'urgent',
      status: 'received',
      branch: 'Establishment Branch',
      assignedTo: 'usr_demo_employee',
      assignedName: 'Kiranbhai Solanki',
      fileId: 'fil_002',
      fileNumber: 'RTI/2026/089',
      remarks: 'Verify IPO fee receipt and prepare reply under Sec 7(1).'
    },
    {
      id: 'inw_003',
      inwardNumber: 'INW/2026/0103',
      trackingCode: 'TS-INW20260103-DM03',
      inwardDate: daysAgoISO(1),
      senderOutwardNumber: 'MLA/SRT/2026/19',
      senderOutwardDate: daysAgoISO(2),
      senderName: 'Office of Hon. MLA, Surat East',
      receivingMethod: 'By hand',
      attachmentCount: 1,
      subject: 'Reference regarding compassionate appointment representation',
      category: 'mp_mla',
      priority: 'urgent',
      status: 'in_process',
      branch: 'Establishment Branch',
      assignedTo: 'usr_demo_employee',
      assignedName: 'Kiranbhai Solanki',
      fileId: 'fil_001',
      fileNumber: 'EST/2026/014',
      remarks: 'Draft interim acknowledgement immediately.'
    },
    {
      id: 'inw_004',
      inwardNumber: 'INW/2026/0104',
      trackingCode: 'TS-INW20260104-DM04',
      inwardDate: daysAgoISO(2),
      senderOutwardNumber: 'HC-GP/2026/903',
      senderOutwardDate: daysAgoISO(4),
      senderName: 'Office of Government Pleader, Gujarat High Court',
      receivingMethod: 'Email',
      attachmentCount: 5,
      subject: 'Urgent para-wise remarks for SCA No. 14210/2026',
      category: 'court',
      priority: 'urgent',
      status: 'in_process',
      branch: 'Legal & Establishment',
      assignedTo: 'usr_demo_employee',
      assignedName: 'Kiranbhai Solanki',
      fileId: 'fil_003',
      fileNumber: 'CRT/2026/022',
      remarks: 'Next hearing scheduled in 10 days.'
    },
    {
      id: 'inw_005',
      inwardNumber: 'INW/2026/0105',
      trackingCode: 'TS-INW20260105-DM05',
      inwardDate: daysAgoISO(3),
      senderOutwardNumber: 'FD/GR/2026/118',
      senderOutwardDate: daysAgoISO(5),
      senderName: 'Finance Department, Sachivalaya',
      receivingMethod: 'Post',
      attachmentCount: 4,
      subject: 'Revised HRA & Transport Allowance Notification Circular (ભાડા ભથ્થા પરિપત્ર)',
      category: 'resolution',
      priority: 'important',
      status: 'disposed',
      branch: 'Accounts & Establishment',
      assignedTo: 'usr_demo_employee',
      assignedName: 'Kiranbhai Solanki',
      fileId: 'fil_004',
      fileNumber: 'GR/2026/051',
      remarks: 'Circulated to all branches via Outward OUT/2026/0062.'
    },
    {
      id: 'inw_006',
      inwardNumber: 'INW/2026/0106',
      trackingCode: 'TS-INW20260106-DM06',
      inwardDate: daysAgoISO(5),
      senderOutwardNumber: 'REV/DC/2026/775',
      senderOutwardDate: daysAgoISO(7),
      senderName: 'Revenue Department, Gandhinagar',
      receivingMethod: 'Speed Post',
      attachmentCount: 2,
      subject: 'Instructions for Annual Confidential Report (PAR) online entry',
      category: 'government',
      priority: 'normal',
      status: 'disposed',
      branch: 'Establishment Branch',
      assignedTo: 'usr_demo_employee',
      assignedName: 'Kiranbhai Solanki',
      fileId: 'fil_001',
      fileNumber: 'EST/2026/014',
      remarks: 'Compliance report submitted.'
    },
    {
      id: 'inw_007',
      inwardNumber: 'INW/2026/0107',
      trackingCode: 'TS-INW20260107-DM07',
      inwardDate: daysAgoISO(6),
      senderOutwardNumber: 'TAL/KAT/2026/312',
      senderOutwardDate: daysAgoISO(8),
      senderName: 'Mamlatdar Office, Katargam',
      receivingMethod: 'Courier',
      attachmentCount: 6,
      subject: 'Service Book verification bundle for Class-III staff transfers',
      category: 'general',
      priority: 'normal',
      status: 'registered',
      branch: 'Central Registry',
      assignedTo: 'usr_demo_officer',
      assignedName: 'Rajeshkumar Patel',
      fileId: '',
      fileNumber: '',
      remarks: 'Pending officer branch marking.'
    },
    {
      id: 'inw_008',
      inwardNumber: 'INW/2026/0108',
      trackingCode: 'TS-INW20260108-DM08',
      inwardDate: daysAgoISO(11),
      senderOutwardNumber: 'RTI/FA/2026/34',
      senderOutwardDate: daysAgoISO(13),
      senderName: 'Appellate Authority, Collectorate',
      receivingMethod: 'By hand',
      attachmentCount: 1,
      subject: 'Notice of hearing for RTI First Appeal No. 34/2026',
      category: 'rti',
      priority: 'important',
      status: 'disposed',
      branch: 'Establishment Branch',
      assignedTo: 'usr_demo_employee',
      assignedName: 'Kiranbhai Solanki',
      fileId: 'fil_002',
      fileNumber: 'RTI/2026/089',
      remarks: 'Hearing attended and reply dispatched.'
    },
    {
      id: 'inw_009',
      inwardNumber: 'INW/2026/0109',
      trackingCode: 'TS-INW20260109-DM09',
      inwardDate: daysAgoISO(16),
      senderOutwardNumber: 'NIC/GUJ/2026/204',
      senderOutwardDate: daysAgoISO(18),
      senderName: 'National Informatics Centre, Surat',
      receivingMethod: 'Email',
      attachmentCount: 1,
      subject: 'e-Sarkar & Digital Signature Certificate (DSC) renewal notice',
      category: 'general',
      priority: 'normal',
      status: 'disposed',
      branch: 'General Registry',
      assignedTo: 'usr_demo_clerk',
      assignedName: 'Meenaben Desai',
      fileId: 'fil_005',
      fileNumber: 'GEN/2026/104',
      remarks: 'DSC renewed for Registry and Establishment branches.'
    },
    {
      id: 'inw_010',
      inwardNumber: 'INW/2026/0110',
      trackingCode: 'TS-INW20260110-DM10',
      inwardDate: daysAgoISO(22),
      senderOutwardNumber: 'GAD/CIR/2026/89',
      senderOutwardDate: daysAgoISO(24),
      senderName: 'General Administration Dept., Gandhinagar',
      receivingMethod: 'Post',
      attachmentCount: 2,
      subject: 'Circular on Swachhata & Record Room Digitization Campaign',
      category: 'resolution',
      priority: 'normal',
      status: 'disposed',
      branch: 'General Registry',
      assignedTo: 'usr_demo_clerk',
      assignedName: 'Meenaben Desai',
      fileId: 'fil_004',
      fileNumber: 'GR/2026/051',
      remarks: 'Action plan filed.'
    }
  ];

  // 6. Worksheets
  const worksheets = [
    {
      id: 'wks_001',
      worksheetNumber: 'WKS/EST/2026/041',
      worksheetDate: today,
      branch: 'Establishment Branch',
      inwardId: 'inw_002',
      inwardNumber: 'INW/2026/0102',
      trackingCode: 'TS-INW20260102-DM02',
      inwardDate: today,
      senderOutwardNumber: 'RTI-APP-2026-88',
      senderOutwardDate: daysAgoISO(2),
      senderName: 'Shri Rameshchandra Joshi',
      subject: 'RTI Application seeking Class-III Seniority List copy',
      category: 'rti',
      status: 'pending',
      fileId: 'fil_002',
      fileNumber: 'RTI/2026/089',
      remarks: 'Drafting response annexure.'
    },
    {
      id: 'wks_002',
      worksheetNumber: 'WKS/EST/2026/040',
      worksheetDate: daysAgoISO(1),
      branch: 'Establishment Branch',
      inwardId: 'inw_003',
      inwardNumber: 'INW/2026/0103',
      trackingCode: 'TS-INW20260103-DM03',
      inwardDate: daysAgoISO(1),
      senderOutwardNumber: 'MLA/SRT/2026/19',
      senderOutwardDate: daysAgoISO(2),
      senderName: 'Office of Hon. MLA, Surat East',
      subject: 'Reference regarding compassionate appointment representation',
      category: 'mp_mla',
      status: 'in_progress',
      fileId: 'fil_001',
      fileNumber: 'EST/2026/014',
      remarks: 'Checking roster eligibility criteria.'
    },
    {
      id: 'wks_003',
      worksheetNumber: 'WKS/LEG/2026/018',
      worksheetDate: daysAgoISO(2),
      branch: 'Legal & Establishment',
      inwardId: 'inw_004',
      inwardNumber: 'INW/2026/0104',
      trackingCode: 'TS-INW20260104-DM04',
      inwardDate: daysAgoISO(2),
      senderOutwardNumber: 'HC-GP/2026/903',
      senderOutwardDate: daysAgoISO(4),
      senderName: 'Office of Government Pleader, Gujarat High Court',
      subject: 'Urgent para-wise remarks for SCA No. 14210/2026',
      category: 'court',
      status: 'in_progress',
      fileId: 'fil_003',
      fileNumber: 'CRT/2026/022',
      remarks: 'Draft affidavit sent for officer approval.'
    },
    {
      id: 'wks_004',
      worksheetNumber: 'WKS/ACC/2026/029',
      worksheetDate: daysAgoISO(3),
      branch: 'Accounts & Establishment',
      inwardId: 'inw_005',
      inwardNumber: 'INW/2026/0105',
      trackingCode: 'TS-INW20260105-DM05',
      inwardDate: daysAgoISO(3),
      senderOutwardNumber: 'FD/GR/2026/118',
      senderOutwardDate: daysAgoISO(5),
      senderName: 'Finance Department, Sachivalaya',
      subject: 'Revised HRA & Transport Allowance Notification Circular',
      category: 'resolution',
      status: 'completed',
      fileId: 'fil_004',
      fileNumber: 'GR/2026/051',
      remarks: 'Disposed and circulated.'
    }
  ];

  // 7. Outward Records
  const outward = [
    {
      id: 'out_001',
      outwardNumber: 'OUT/2026/0064',
      outwardDate: today,
      recipientName: 'All Taluka Mamlatdar Offices, Surat District',
      subject: 'Circulation of Revised HRA Notification (GCSR 2002)',
      dispatchMethod: 'E-Sarkar',
      relatedInwardId: 'inw_005',
      relatedInwardNumber: 'INW/2026/0105',
      fileId: 'fil_004',
      fileNumber: 'GR/2026/051',
      attachmentCount: 2,
      status: 'dispatched',
      remarks: 'Uploaded on e-Sarkar portal.'
    },
    {
      id: 'out_002',
      outwardNumber: 'OUT/2026/0063',
      outwardDate: daysAgoISO(2),
      recipientName: 'Revenue Department, Sachivalaya, Gandhinagar',
      subject: 'Compliance Report — Online PAR Entry Completion',
      dispatchMethod: 'Email',
      relatedInwardId: 'inw_006',
      relatedInwardNumber: 'INW/2026/0106',
      fileId: 'fil_001',
      fileNumber: 'EST/2026/014',
      attachmentCount: 1,
      status: 'dispatched',
      remarks: 'Sent via official NIC email.'
    },
    {
      id: 'out_003',
      outwardNumber: 'OUT/2026/0062',
      outwardDate: daysAgoISO(8),
      recipientName: 'Appellate Authority & Applicant, RTI Appeal 34/2026',
      subject: 'Certified Seniority Extract under RTI Act 2005',
      dispatchMethod: 'RPAD',
      relatedInwardId: 'inw_008',
      relatedInwardNumber: 'INW/2026/0108',
      fileId: 'fil_002',
      fileNumber: 'RTI/2026/089',
      attachmentCount: 4,
      status: 'dispatched',
      remarks: 'RPAD tracking receipt attached to file.'
    },
    {
      id: 'out_004',
      outwardNumber: 'OUT/2026/0061',
      outwardDate: daysAgoISO(14),
      recipientName: 'NIC District Centre, Surat',
      subject: 'DSC Renewal Confirmation & Authorized Signatory List',
      dispatchMethod: 'By hand',
      relatedInwardId: 'inw_009',
      relatedInwardNumber: 'INW/2026/0109',
      fileId: 'fil_005',
      fileNumber: 'GEN/2026/104',
      attachmentCount: 1,
      status: 'dispatched',
      remarks: 'Delivered with acknowledgement.'
    }
  ];

  // 8. Tasks
  const tasks = [
    {
      id: 'tsk_001',
      title: 'Prepare RTI Section 7(1) reply for INW/2026/0102',
      description: 'Verify Class-III seniority list pages and obtain PIO signature.',
      category: 'File',
      priority: 'urgent',
      dueDate: daysAgoISO(-3),
      dueTime: '17:00',
      assignedUserId: 'usr_demo_employee',
      assignedUserName: 'Kiranbhai Solanki',
      repeatFrequency: 'none',
      status: 'in_progress'
    },
    {
      id: 'tsk_002',
      title: 'Submit High Court para-wise remarks to GP Office',
      description: 'Finalize affidavit draft in file CRT/2026/022.',
      category: 'Office Work',
      priority: 'urgent',
      dueDate: today,
      dueTime: '16:00',
      assignedUserId: 'usr_demo_officer',
      assignedUserName: 'Rajeshkumar Patel',
      repeatFrequency: 'none',
      status: 'pending'
    },
    {
      id: 'tsk_003',
      title: 'Weekly Pending Correspondence Review Meeting',
      description: 'Review all pending RTI, Court, and MP/MLA references with branch heads.',
      category: 'Meeting',
      priority: 'high',
      dueDate: daysAgoISO(-1),
      dueTime: '11:30',
      assignedUserId: 'usr_demo_officer',
      assignedUserName: 'Rajeshkumar Patel',
      repeatFrequency: 'weekly',
      status: 'pending'
    },
    {
      id: 'tsk_004',
      title: 'Verify Service Books received from Katargam Mamlatdar Office',
      description: 'Cross-check pay fixation entries against GCSR 2002.',
      category: 'Office Work',
      priority: 'medium',
      dueDate: daysAgoISO(-5),
      dueTime: '15:00',
      assignedUserId: 'usr_demo_employee',
      assignedUserName: 'Kiranbhai Solanki',
      repeatFrequency: 'none',
      status: 'pending'
    },
    {
      id: 'tsk_005',
      title: 'Dispatch HRA Circular via e-Sarkar',
      description: 'Ensure acknowledgement from all talukas.',
      category: 'Office Work',
      priority: 'medium',
      dueDate: daysAgoISO(1),
      dueTime: '18:00',
      assignedUserId: 'usr_demo_clerk',
      assignedUserName: 'Meenaben Desai',
      repeatFrequency: 'none',
      status: 'completed'
    }
  ];

  // 9. Forwarding History
  const forwardingHistory = [
    {
      id: 'fwd_001',
      inwardId: 'inw_001',
      action: 'Registered',
      fromUser: 'Meenaben Desai (Registry Clerk)',
      toStage: 'Officer Review',
      branch: 'Central Registry',
      remarks: 'Received via official GAD email and entered into Inward Register.',
      createdAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString()
    },
    {
      id: 'fwd_002',
      inwardId: 'inw_001',
      action: 'Forwarded to Branch',
      fromUser: 'Rajeshkumar Patel (Officer)',
      toStage: 'Branch Employee',
      branch: 'Establishment Branch',
      remarks: 'Marked to Kiranbhai Solanki for compiling quarterly vacancy return.',
      createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString()
    },
    {
      id: 'fwd_003',
      inwardId: 'inw_002',
      action: 'Registered & Marked Urgent',
      fromUser: 'Meenaben Desai (Registry Clerk)',
      toStage: 'Officer Review',
      branch: 'Central Registry',
      remarks: 'RTI Speed Post received with ₹20 IPO.',
      createdAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString()
    },
    {
      id: 'fwd_004',
      inwardId: 'inw_002',
      action: 'Received by Branch',
      fromUser: 'Kiranbhai Solanki (Branch Employee)',
      toStage: 'Worksheet Created',
      branch: 'Establishment Branch',
      remarks: 'Linked to File RTI/2026/089 and Worksheet WKS/EST/2026/041.',
      createdAt: new Date(Date.now() - 1 * 3600 * 1000).toISOString()
    }
  ];

  // 10. Custom Fields (sample schema definition ready for Phase 3 engine)
  const customFields = [
    {
      id: 'cfd_001',
      name: 'e-Sarkar Diary No.',
      fieldType: 'text',
      appliesTo: 'both',
      placeholder: 'e.g. ESK-2026-00912',
      required: false,
      searchable: true,
      showInView: true,
      order: 1
    }
  ];

  // 11. Settings
  const settings = [
    {
      id: 'set_office_profile',
      key: 'officeProfile',
      value: {
        officeNameEn: 'Establishment Branch, Collectorate Office',
        officeNameGu: 'મહેકમ શાખા, કલેક્ટર કચેરી',
        sessionTimeoutMinutes: 120
      }
    },
    {
      id: 'set_numbering',
      key: 'numbering',
      value: {
        inward: { prefix: 'INW', includeYear: true, includeMonth: false, nextSeq: 111 },
        worksheet: { prefix: 'WKS', includeYear: true, includeMonth: false, nextSeq: 42 },
        outward: { prefix: 'OUT', includeYear: true, includeMonth: false, nextSeq: 65 }
      }
    }
  ];

  // 12. Initial Activity Log
  const activityLogs = [
    {
      id: 'act_001',
      action: 'DEMO_INITIALIZED',
      entityType: 'system',
      entityId: 'demo',
      summary: 'Initialized isolated TapalSetu Demo database with realistic sample correspondence.',
      actorId: 'system',
      actorName: 'TapalSetu System',
      actorRole: 'system'
    }
  ];

  await dbService.bulkPut(STORES.USERS, users);
  await dbService.bulkPut(STORES.REGISTER_PERMISSIONS, permissions);
  await dbService.bulkPut(STORES.CATEGORIES, categories);
  await dbService.bulkPut(STORES.FILES, files);
  await dbService.bulkPut(STORES.INWARD, inward);
  await dbService.bulkPut(STORES.WORKSHEETS, worksheets);
  await dbService.bulkPut(STORES.OUTWARD, outward);
  await dbService.bulkPut(STORES.TASKS, tasks);
  await dbService.bulkPut(STORES.FORWARDING_HISTORY, forwardingHistory);
  await dbService.bulkPut(STORES.CUSTOM_FIELDS, customFields);
  await dbService.bulkPut(STORES.SETTINGS, settings);
  await dbService.bulkPut(STORES.ACTIVITY_LOGS, activityLogs);

  return true;
}
