import {
  AppNotification,
  AppState,
  AttendanceRecord,
  AttendanceStatus,
  BusinessSettings,
  Category,
  Customer,
  Employee,
  EmployeeLoan,
  ExpenseTransaction,
  IncomeTransaction,
  PartyAdvance,
  PayrollRecord,
  Supplier,
} from '../types/paytamil';
import { formatDateISO } from '../utils/accounting';

function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return formatDateISO(d);
}

function monthDayISO(monthsAgo: number, day: number): string {
  const d = new Date();
  const target = new Date(d.getFullYear(), d.getMonth() - monthsAgo, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const safeDay = Math.min(day, maxDay);
  return formatDateISO(new Date(target.getFullYear(), target.getMonth(), safeDay));
}

export const INITIAL_SETTINGS: BusinessSettings = {
  businessName: 'Sri Murugan Traders',
  gstin: '33AAHFS4829K1Z4',
  address: '42 Raja Mill Road, Pollachi, Coimbatore, Tamil Nadu 642001',
  phone: '+91 98422 61480',
  email: 'accounts@srimurugantraders.in',
  ownerName: 'Muruganandam S.',
  ownerRole: 'Managing Proprietor',
  ownerEmail: 'murugan@srimurugantraders.in',
  currencySymbol: '₹',
  currencyCode: 'INR',
  dateFormat: 'DD MMM YYYY',
  defaultPaymentMethod: 'UPI',
  financialYear: 'FY 2026–2027',
  workingDaysPerMonth: 26,
};

export const INITIAL_CATEGORIES: Category[] = [
  // Income: Product Income
  {
    id: 'cat-inc-prod',
    name: 'Product Sales',
    module: 'income',
    group: 'Product Income',
    isActive: true,
    isDefault: true,
  },
  {
    id: 'cat-inc-retail',
    name: 'Retail Sales',
    module: 'income',
    group: 'Product Income',
    isActive: true,
    isDefault: true,
  },
  {
    id: 'cat-inc-wholesale',
    name: 'Wholesale Sales',
    module: 'income',
    group: 'Product Income',
    isActive: true,
    isDefault: true,
  },
  // Income: Service Income
  {
    id: 'cat-inc-service',
    name: 'Service Charges',
    module: 'income',
    group: 'Service Income',
    isActive: true,
    isDefault: true,
  },
  {
    id: 'cat-inc-labour',
    name: 'Labour Charges',
    module: 'income',
    group: 'Service Income',
    isActive: true,
    isDefault: true,
  },
  {
    id: 'cat-inc-consult',
    name: 'Consulting',
    module: 'income',
    group: 'Service Income',
    isActive: true,
    isDefault: true,
  },

  // Expenditure: Supplier Purchase
  {
    id: 'cat-exp-inv',
    name: 'Inventory Purchase',
    module: 'expense',
    group: 'Supplier Purchase',
    isActive: true,
    isDefault: true,
  },
  {
    id: 'cat-exp-raw',
    name: 'Raw Materials',
    module: 'expense',
    group: 'Supplier Purchase',
    isActive: true,
    isDefault: true,
  },
  {
    id: 'cat-exp-pack',
    name: 'Packaging Supplies',
    module: 'expense',
    group: 'Supplier Purchase',
    isActive: true,
    isDefault: true,
  },
  // Expenditure: Operating Expense
  {
    id: 'cat-exp-rent',
    name: 'Rent & Utilities',
    module: 'expense',
    group: 'Operating Expense',
    isActive: true,
    isDefault: true,
  },
  {
    id: 'cat-exp-trans',
    name: 'Transport & Freight',
    module: 'expense',
    group: 'Operating Expense',
    isActive: true,
    isDefault: true,
  },
  {
    id: 'cat-exp-office',
    name: 'Office & Maintenance',
    module: 'expense',
    group: 'Operating Expense',
    isActive: true,
    isDefault: true,
  },
];

export const INITIAL_CUSTOMERS: Customer[] = [
  {
    id: 'cust-annapoorna',
    type: 'customer',
    name: 'Annapoorna Provision Stores',
    phone: '+91 98421 44210',
    email: 'billing@annapoornastores.in',
    gstin: '33AABCA8821D1Z9',
    address: 'Cross Cut Road, Coimbatore',
    customerSegment: 'Wholesale',
  },
  {
    id: 'cust-karpagam',
    type: 'customer',
    name: 'Karpagam Super Market',
    phone: '+91 94430 78123',
    email: 'accounts@karpagammart.in',
    gstin: '33AAACK2190M1Z2',
    address: 'RS Puram, Coimbatore',
    customerSegment: 'Retail',
  },
  {
    id: 'cust-balaji',
    type: 'customer',
    name: 'Balaji Traders Madurai',
    phone: '+91 97890 11234',
    email: 'balajitraders.mdu@gmail.com',
    gstin: '33AABCB9182K1Z7',
    address: 'East Masi Street, Madurai',
    customerSegment: 'Wholesale',
  },
  {
    id: 'cust-kovai',
    type: 'customer',
    name: 'Kovai Agro Supplies',
    phone: '+91 98940 55671',
    email: 'procurement@kovaiagro.in',
    gstin: '33AAECK4512P1Z1',
    address: 'Udumalpet Road, Pollachi',
    customerSegment: 'Corporate',
  },
  {
    id: 'cust-meenakshi',
    type: 'customer',
    name: 'Meenakshi Enterprises',
    phone: '+91 94421 30098',
    email: 'finance@meenakshient.in',
    gstin: '33AADCM7732N1Z4',
    address: 'Palani Main Road, Tiruppur',
    customerSegment: 'Wholesale',
  },
];

export const INITIAL_SUPPLIERS: Supplier[] = [
  {
    id: 'sup-walkin',
    type: 'supplier',
    name: 'General Cash Vendor',
    phone: '',
    email: '',
    gstin: '',
    address: 'Local Market',
    supplyCategory: 'Miscellaneous',
    paymentTerms: 'Immediate Cash',
    isWalkIn: true,
  },
  {
    id: 'sup-erode',
    type: 'supplier',
    name: 'Erode Rice & Dal Mills',
    phone: '+91 94433 61209',
    email: 'dispatch@erodemills.in',
    gstin: '33AAAFE4401G1Z5',
    address: 'Bhavani Main Road, Erode',
    supplyCategory: 'Grains & Pulses',
    paymentTerms: 'Net 7 Days',
  },
  {
    id: 'sup-kongu',
    type: 'supplier',
    name: 'Kongu Oil Extraction Co.',
    phone: '+91 98425 90312',
    email: 'sales@konguoils.in',
    gstin: '33AAACK8192L1Z8',
    address: 'Kangayam Road, Tiruppur',
    supplyCategory: 'Edible Oils',
    paymentTerms: 'Net 15 Days',
  },
  {
    id: 'sup-velan',
    type: 'supplier',
    name: 'Sri Velan Packaging Works',
    phone: '+91 97882 40918',
    email: 'orders@velanpack.in',
    gstin: '33AABCV6120R1Z3',
    address: 'SIDCO Industrial Estate, Coimbatore',
    supplyCategory: 'Packaging',
    paymentTerms: 'Net 10 Days',
  },
  {
    id: 'sup-tneb',
    type: 'supplier',
    name: 'Pollachi Commercial Properties',
    phone: '+91 98430 12004',
    email: 'estate@pollachicomm.in',
    gstin: '',
    address: 'Raja Mill Road, Pollachi',
    supplyCategory: 'Facility & Lease',
    paymentTerms: 'Monthly',
  },
  {
    id: 'sup-transport',
    type: 'supplier',
    name: 'Cauvery Fleet Logistics',
    phone: '+91 99441 72011',
    email: 'billing@cauveryfleet.in',
    gstin: '33AAACC3910H1Z6',
    address: 'Avinashi Road, Coimbatore',
    supplyCategory: 'Transport & Freight',
    paymentTerms: 'On Delivery',
  },
];

export const INITIAL_EMPLOYEES: Employee[] = [
  {
    id: 'EMP-001',
    name: 'Karthikeyan R.',
    phone: '+91 98422 10411',
    email: 'karthik.r@srimurugantraders.in',
    designation: 'Accounts & Billing Lead',
    department: 'Accounts',
    joiningDate: '2022-04-10',
    basicSalary: 28000,
    allowances: 4500,
    bankAccount: 'KVB ****4821',
    status: 'Active',
  },
  {
    id: 'EMP-002',
    name: 'Senthil Kumar P.',
    phone: '+91 94432 88210',
    email: 'senthil.p@srimurugantraders.in',
    designation: 'Godown Supervisor',
    department: 'Operations',
    joiningDate: '2021-08-15',
    basicSalary: 22000,
    allowances: 3000,
    bankAccount: 'KVB ****9104',
    status: 'Active',
  },
  {
    id: 'EMP-003',
    name: 'Priya Dharshini M.',
    phone: '+91 97894 55109',
    email: 'priya.m@srimurugantraders.in',
    designation: 'Sales Coordinator',
    department: 'Sales',
    joiningDate: '2023-02-01',
    basicSalary: 19500,
    allowances: 2500,
    bankAccount: 'TMB ****3319',
    status: 'Active',
  },
  {
    id: 'EMP-004',
    name: 'Aravindh Natarajan',
    phone: '+91 98945 77120',
    email: 'aravindh.n@srimurugantraders.in',
    designation: 'Delivery & Fleet Executive',
    department: 'Logistics',
    joiningDate: '2023-06-20',
    basicSalary: 17000,
    allowances: 2800,
    bankAccount: 'IOB ****7201',
    status: 'Active',
  },
  {
    id: 'EMP-005',
    name: 'Lakshmi Narayanan V.',
    phone: '+91 94861 23904',
    email: 'lakshmi.v@srimurugantraders.in',
    designation: 'Counter Billing Associate',
    department: 'Sales',
    joiningDate: '2024-01-12',
    basicSalary: 15500,
    allowances: 1500,
    bankAccount: 'SBI ****1944',
    status: 'Active',
  },
  {
    id: 'EMP-006',
    name: 'Manikandan K.',
    phone: '+91 96290 44182',
    email: 'manikandan.k@srimurugantraders.in',
    designation: 'Warehouse Assistant',
    department: 'Operations',
    joiningDate: '2024-05-05',
    basicSalary: 13500,
    allowances: 1200,
    bankAccount: 'KVB ****6012',
    status: 'Active',
  },
];

export function createInitialAppState(): AppState {
  const now = new Date();
  const currentYM = formatDateISO(now).slice(0, 7);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevYM = formatDateISO(prevMonthDate).slice(0, 7);

  // Customer & Supplier Advances
  const advances: PartyAdvance[] = [
    {
      id: 'CADV-2026-001',
      type: 'customer',
      date: daysAgoISO(12),
      partyId: 'cust-annapoorna',
      partyName: 'Annapoorna Provision Stores',
      amount: 35000,
      method: 'Bank Transfer',
      referenceNumber: 'NEFT/KVB2610984',
      note: 'Festival bulk rice booking advance',
      refunds: [],
      createdAt: new Date(now.getTime() - 12 * 86400000).toISOString(),
    },
    {
      id: 'CADV-2026-002',
      type: 'customer',
      date: daysAgoISO(5),
      partyId: 'cust-balaji',
      partyName: 'Balaji Traders Madurai',
      amount: 20000,
      method: 'UPI',
      referenceNumber: 'UPI/2688104512',
      note: 'Standing deposit for monthly turmeric lot',
      refunds: [],
      createdAt: new Date(now.getTime() - 5 * 86400000).toISOString(),
    },
    {
      id: 'SADV-2026-001',
      type: 'supplier',
      date: daysAgoISO(14),
      partyId: 'sup-erode',
      partyName: 'Erode Rice & Dal Mills',
      amount: 40000,
      method: 'Bank Transfer',
      referenceNumber: 'RTGS/KVB2644109',
      note: 'Prepaid procurement deposit for Ponni paddy batch',
      refunds: [],
      createdAt: new Date(now.getTime() - 14 * 86400000).toISOString(),
    },
    {
      id: 'SADV-2026-002',
      type: 'supplier',
      date: daysAgoISO(4),
      partyId: 'sup-kongu',
      partyName: 'Kongu Oil Extraction Co.',
      amount: 15000,
      method: 'UPI',
      referenceNumber: 'UPI/2690127781',
      note: 'Tin booking advance for cold-pressed oil',
      refunds: [],
      createdAt: new Date(now.getTime() - 4 * 86400000).toISOString(),
    },
  ];

  // Income Transactions (includes Paid, Partial, Pending, and Advance Adjustment)
  const incomes: IncomeTransaction[] = [
    {
      id: 'INC-2026-001',
      date: daysAgoISO(0),
      customerId: 'cust-annapoorna',
      customerName: 'Annapoorna Provision Stores',
      categoryId: 'cat-inc-wholesale',
      categoryName: 'Wholesale Sales',
      categoryGroup: 'Product Income',
      description: 'Ponni rice & toor dal wholesale lot (40 bags)',
      amount: 68500,
      settlements: [
        {
          id: 'SET-I-001',
          date: daysAgoISO(10),
          type: 'advance_adjustment',
          advanceId: 'CADV-2026-001',
          amount: 15000,
          note: 'Adjusted from festival booking advance',
        },
        {
          id: 'SET-I-002',
          date: daysAgoISO(0),
          type: 'payment',
          method: 'Bank Transfer',
          amount: 33500,
          referenceNumber: 'NEFT/KVB2699104',
          note: 'Part settlement on delivery',
        },
      ],
      notes: 'Balance ₹20,000 due within 7 days.',
      createdAt: new Date(now.getTime() - 3 * 3600000).toISOString(),
      updatedAt: new Date(now.getTime() - 2 * 3600000).toISOString(),
    },
    {
      id: 'INC-2026-002',
      date: daysAgoISO(0),
      customerId: 'cust-walkin',
      customerName: 'Walk-in / General',
      categoryId: 'cat-inc-retail',
      categoryName: 'Retail Sales',
      categoryGroup: 'Product Income',
      description: 'Morning retail counter cash & UPI billing batch',
      amount: 14200,
      settlements: [
        {
          id: 'SET-I-003',
          date: daysAgoISO(0),
          type: 'payment',
          method: 'Cash',
          amount: 8400,
          note: 'Counter drawer cash',
        },
        {
          id: 'SET-I-004',
          date: daysAgoISO(0),
          type: 'payment',
          method: 'UPI',
          amount: 5800,
          referenceNumber: 'UPI/2644109821',
          note: 'Counter QR receipts',
        },
      ],
      notes: 'Day counter verified.',
      createdAt: new Date(now.getTime() - 5 * 3600000).toISOString(),
      updatedAt: new Date(now.getTime() - 5 * 3600000).toISOString(),
    },
    {
      id: 'INC-2026-003',
      date: daysAgoISO(2),
      customerId: 'cust-karpagam',
      customerName: 'Karpagam Super Market',
      categoryId: 'cat-inc-prod',
      categoryName: 'Product Sales',
      categoryGroup: 'Product Income',
      description: 'Cold-pressed groundnut & gingelly oil tins (30 cans)',
      amount: 54000,
      settlements: [
        {
          id: 'SET-I-005',
          date: daysAgoISO(2),
          type: 'payment',
          method: 'UPI',
          amount: 54000,
          referenceNumber: 'UPI/2681290044',
          note: 'Full UPI settlement on receipt',
        },
      ],
      notes: 'Invoice #SMT/26-27/418',
      createdAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
    },
    {
      id: 'INC-2026-004',
      date: daysAgoISO(4),
      customerId: 'cust-kovai',
      customerName: 'Kovai Agro Supplies',
      categoryId: 'cat-inc-service',
      categoryName: 'Service Charges',
      categoryGroup: 'Service Income',
      description: 'Bulk grain sorting, grading & moisture testing',
      amount: 22500,
      settlements: [
        {
          id: 'SET-I-006',
          date: daysAgoISO(3),
          type: 'payment',
          method: 'Bank Transfer',
          amount: 12500,
          referenceNumber: 'IMPS/26771204',
          note: 'First installment received',
        },
      ],
      notes: 'Remaining ₹10,000 scheduled next week.',
      createdAt: new Date(now.getTime() - 4 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
    },
    {
      id: 'INC-2026-005',
      date: daysAgoISO(6),
      customerId: 'cust-meenakshi',
      customerName: 'Meenakshi Enterprises',
      categoryId: 'cat-inc-wholesale',
      categoryName: 'Wholesale Sales',
      categoryGroup: 'Product Income',
      description: 'Dry coconut, copra & jaggery wholesale consignment',
      amount: 46000,
      settlements: [],
      notes: '15-day credit terms approved by proprietor.',
      createdAt: new Date(now.getTime() - 6 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 6 * 86400000).toISOString(),
    },
    {
      id: 'INC-2026-006',
      date: daysAgoISO(9),
      customerId: 'cust-balaji',
      customerName: 'Balaji Traders Madurai',
      categoryId: 'cat-inc-labour',
      categoryName: 'Labour Charges',
      categoryGroup: 'Service Income',
      description: 'Loading, gunny bagging & palletizing service',
      amount: 18500,
      settlements: [
        {
          id: 'SET-I-007',
          date: daysAgoISO(9),
          type: 'payment',
          method: 'Bank Transfer',
          amount: 18500,
          referenceNumber: 'NEFT/KVB2655401',
          note: 'Settled in full',
        },
      ],
      notes: '',
      createdAt: new Date(now.getTime() - 9 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 9 * 86400000).toISOString(),
    },
    {
      id: 'INC-2026-007',
      date: monthDayISO(1, 18),
      customerId: 'cust-annapoorna',
      customerName: 'Annapoorna Provision Stores',
      categoryId: 'cat-inc-wholesale',
      categoryName: 'Wholesale Sales',
      categoryGroup: 'Product Income',
      description: 'Monthly grocery & spices wholesale replenishment',
      amount: 92000,
      settlements: [
        {
          id: 'SET-I-008',
          date: monthDayISO(1, 18),
          type: 'payment',
          method: 'Bank Transfer',
          amount: 92000,
          referenceNumber: 'RTGS/KVB2611902',
        },
      ],
      notes: '',
      createdAt: new Date(now.getTime() - 28 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 28 * 86400000).toISOString(),
    },
    {
      id: 'INC-2026-008',
      date: monthDayISO(1, 10),
      customerId: 'cust-kovai',
      customerName: 'Kovai Agro Supplies',
      categoryId: 'cat-inc-consult',
      categoryName: 'Consulting',
      categoryGroup: 'Service Income',
      description: 'Seasonal mandi procurement advisory & quality audit',
      amount: 34000,
      settlements: [
        {
          id: 'SET-I-009',
          date: monthDayISO(1, 12),
          type: 'payment',
          method: 'UPI',
          amount: 34000,
          referenceNumber: 'UPI/2610491200',
        },
      ],
      notes: '',
      createdAt: new Date(now.getTime() - 36 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 34 * 86400000).toISOString(),
    },
    {
      id: 'INC-2026-009',
      date: monthDayISO(2, 22),
      customerId: 'cust-karpagam',
      customerName: 'Karpagam Super Market',
      categoryId: 'cat-inc-prod',
      categoryName: 'Product Sales',
      categoryGroup: 'Product Income',
      description: 'Festival dry fruits & oil bulk order',
      amount: 118000,
      settlements: [
        {
          id: 'SET-I-010',
          date: monthDayISO(2, 22),
          type: 'payment',
          method: 'Bank Transfer',
          amount: 118000,
          referenceNumber: 'NEFT/KVB2608914',
        },
      ],
      notes: '',
      createdAt: new Date(now.getTime() - 56 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 56 * 86400000).toISOString(),
    },
    {
      id: 'INC-2026-010',
      date: monthDayISO(3, 15),
      customerId: 'cust-balaji',
      customerName: 'Balaji Traders Madurai',
      categoryId: 'cat-inc-wholesale',
      categoryName: 'Wholesale Sales',
      categoryGroup: 'Product Income',
      description: 'Turmeric & millet wholesale dispatch (65 bags)',
      amount: 105000,
      settlements: [
        {
          id: 'SET-I-011',
          date: monthDayISO(3, 17),
          type: 'payment',
          method: 'Bank Transfer',
          amount: 105000,
          referenceNumber: 'RTGS/KVB2604128',
        },
      ],
      notes: '',
      createdAt: new Date(now.getTime() - 88 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 86 * 86400000).toISOString(),
    },
  ];

  // Expense Transactions
  const expenses: ExpenseTransaction[] = [
    {
      id: 'EXP-2026-001',
      date: daysAgoISO(0),
      supplierId: 'sup-erode',
      supplierName: 'Erode Rice & Dal Mills',
      categoryId: 'cat-exp-inv',
      categoryName: 'Inventory Purchase',
      categoryGroup: 'Supplier Purchase',
      description: 'Ponni boiled rice stock replenishment (60 bags)',
      amount: 58000,
      settlements: [
        {
          id: 'SET-E-001',
          date: daysAgoISO(0),
          type: 'advance_adjustment',
          advanceId: 'SADV-2026-001',
          amount: 18000,
          note: 'Adjusted from paddy procurement advance',
        },
        {
          id: 'SET-E-002',
          date: daysAgoISO(0),
          type: 'payment',
          method: 'Bank Transfer',
          amount: 25000,
          referenceNumber: 'NEFT/KVB2699208',
          note: 'Part transfer on stock arrival',
        },
      ],
      notes: 'Remaining ₹15,000 payable after weighbridge audit.',
      createdAt: new Date(now.getTime() - 4 * 3600000).toISOString(),
      updatedAt: new Date(now.getTime() - 4 * 3600000).toISOString(),
    },
    {
      id: 'EXP-2026-002',
      date: daysAgoISO(1),
      supplierId: 'sup-tneb',
      supplierName: 'Pollachi Commercial Properties',
      categoryId: 'cat-exp-rent',
      categoryName: 'Rent & Utilities',
      categoryGroup: 'Operating Expense',
      description: 'Main godown & shopfront monthly lease + EB bill',
      amount: 24500,
      settlements: [
        {
          id: 'SET-E-003',
          date: daysAgoISO(1),
          type: 'payment',
          method: 'Bank Transfer',
          amount: 24500,
          referenceNumber: 'NEFT/KVB2697401',
        },
      ],
      notes: 'Monthly rent cleared on schedule.',
      createdAt: new Date(now.getTime() - 1 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 1 * 86400000).toISOString(),
    },
    {
      id: 'EXP-2026-003',
      date: daysAgoISO(3),
      supplierId: 'sup-velan',
      supplierName: 'Sri Velan Packaging Works',
      categoryId: 'cat-exp-pack',
      categoryName: 'Packaging Supplies',
      categoryGroup: 'Supplier Purchase',
      description: '25kg HDPE woven sacks & printed carton boxes',
      amount: 16800,
      settlements: [],
      notes: 'Credit bill due in 10 days.',
      createdAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
    },
    {
      id: 'EXP-2026-004',
      date: daysAgoISO(5),
      supplierId: 'sup-transport',
      supplierName: 'Cauvery Fleet Logistics',
      categoryId: 'cat-exp-trans',
      categoryName: 'Transport & Freight',
      categoryGroup: 'Operating Expense',
      description: 'Pollachi–Madurai & Coimbatore lorry freight charges',
      amount: 11200,
      settlements: [
        {
          id: 'SET-E-004',
          date: daysAgoISO(5),
          type: 'payment',
          method: 'UPI',
          amount: 11200,
          referenceNumber: 'UPI/2685001928',
        },
      ],
      notes: '',
      createdAt: new Date(now.getTime() - 5 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 5 * 86400000).toISOString(),
    },
    {
      id: 'EXP-2026-005',
      date: daysAgoISO(8),
      supplierId: 'sup-walkin',
      supplierName: 'General Cash Vendor',
      categoryId: 'cat-exp-office',
      categoryName: 'Office & Maintenance',
      categoryGroup: 'Operating Expense',
      description: 'Weighing scale calibration & printer thermal rolls',
      amount: 3400,
      settlements: [
        {
          id: 'SET-E-005',
          date: daysAgoISO(8),
          type: 'payment',
          method: 'Cash',
          amount: 3400,
        },
      ],
      notes: 'Petty cash voucher #PC-88.',
      createdAt: new Date(now.getTime() - 8 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 8 * 86400000).toISOString(),
    },
    {
      id: 'EXP-2026-006',
      date: monthDayISO(1, 14),
      supplierId: 'sup-kongu',
      supplierName: 'Kongu Oil Extraction Co.',
      categoryId: 'cat-exp-raw',
      categoryName: 'Raw Materials',
      categoryGroup: 'Supplier Purchase',
      description: 'Refined & cold-pressed oil bulk stock (45 tins)',
      amount: 64000,
      settlements: [
        {
          id: 'SET-E-006',
          date: monthDayISO(1, 15),
          type: 'payment',
          method: 'Bank Transfer',
          amount: 64000,
          referenceNumber: 'RTGS/KVB2633890',
        },
      ],
      notes: '',
      createdAt: new Date(now.getTime() - 32 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 31 * 86400000).toISOString(),
    },
    {
      id: 'EXP-2026-007',
      date: monthDayISO(2, 19),
      supplierId: 'sup-erode',
      supplierName: 'Erode Rice & Dal Mills',
      categoryId: 'cat-exp-inv',
      categoryName: 'Inventory Purchase',
      categoryGroup: 'Supplier Purchase',
      description: 'Festival grain & pulse wholesale stock lot',
      amount: 72000,
      settlements: [
        {
          id: 'SET-E-007',
          date: monthDayISO(2, 20),
          type: 'payment',
          method: 'Bank Transfer',
          amount: 72000,
          referenceNumber: 'NEFT/KVB2618204',
        },
      ],
      notes: '',
      createdAt: new Date(now.getTime() - 58 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 57 * 86400000).toISOString(),
    },
    {
      id: 'EXP-2026-008',
      date: monthDayISO(3, 12),
      supplierId: 'sup-transport',
      supplierName: 'Cauvery Fleet Logistics',
      categoryId: 'cat-exp-trans',
      categoryName: 'Transport & Freight',
      categoryGroup: 'Operating Expense',
      description: 'Regional dispatch fleet contract',
      amount: 19500,
      settlements: [
        {
          id: 'SET-E-008',
          date: monthDayISO(3, 12),
          type: 'payment',
          method: 'UPI',
          amount: 19500,
          referenceNumber: 'UPI/2609184421',
        },
      ],
      notes: '',
      createdAt: new Date(now.getTime() - 90 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 90 * 86400000).toISOString(),
    },
  ];

  // Employee Advances & Loans
  const employeeLoans: EmployeeLoan[] = [
    {
      id: 'LOAN-2026-001',
      date: monthDayISO(1, 5),
      employeeId: 'EMP-002',
      employeeName: 'Senthil Kumar P.',
      loanType: 'Staff Loan',
      amount: 15000,
      method: 'Bank Transfer',
      monthlyDeduction: 3000,
      note: 'Family medical assistance — 5 monthly installments',
      repayments: [
        {
          id: 'LREP-001',
          date: monthDayISO(1, 30),
          amount: 3000,
          source: 'Payroll Deduction',
          payrollId: 'PAY-2026-002',
          note: 'Previous month salary deduction',
        },
      ],
      createdAt: new Date(now.getTime() - 38 * 86400000).toISOString(),
    },
    {
      id: 'LOAN-2026-002',
      date: daysAgoISO(7),
      employeeId: 'EMP-004',
      employeeName: 'Aravindh Natarajan',
      loanType: 'Salary Advance',
      amount: 5000,
      method: 'UPI',
      monthlyDeduction: 2500,
      note: 'Mid-month personal advance',
      repayments: [],
      createdAt: new Date(now.getTime() - 7 * 86400000).toISOString(),
    },
  ];

  // Attendance records for current month up to today (excluding Sundays)
  const attendance: AttendanceRecord[] = [];
  const daysElapsedThisMonth = now.getDate();
  for (let day = 1; day <= daysElapsedThisMonth; day++) {
    const dt = new Date(now.getFullYear(), now.getMonth(), day);
    if (dt.getDay() === 0) continue; // Sunday holiday
    const iso = formatDateISO(dt);
    INITIAL_EMPLOYEES.forEach((emp, empIdx) => {
      // Skip leaving today partially unmarked? No, mark up to yesterday so today can be tested or marked fast,
      // and mark most of today except 2 so user sees live marking or mark all cleanly:
      // Let's mark days 1..(today-1) completely, and mark today for first 4 employees so today is ready for quick action too!
      if (day === daysElapsedThisMonth && empIdx >= 4) return;
      let status: AttendanceStatus = 'Present';
      if ((day + empIdx) % 19 === 0) status = 'Absent';
      else if ((day + empIdx) % 13 === 0) status = 'Half-day';
      else if ((day + empIdx) % 17 === 0) status = 'Leave';
      attendance.push({
        id: `${emp.id}_${iso}`,
        employeeId: emp.id,
        date: iso,
        status,
      });
    });
  }

  // Payroll: Previous month (all Paid) + Current month (1 Paid, 1 Partial, 4 Pending synced to attendance)
  const computeAttCounts = (empId: string, ym: string) => {
    let presentDays = 0;
    let halfDays = 0;
    let leaveDays = 0;
    let absentDays = 0;
    attendance.forEach((a) => {
      if (a.employeeId === empId && a.date.startsWith(ym)) {
        if (a.status === 'Present') presentDays++;
        else if (a.status === 'Half-day') halfDays++;
        else if (a.status === 'Leave') leaveDays++;
        else if (a.status === 'Absent') absentDays++;
      }
    });
    return { presentDays, halfDays, leaveDays, absentDays };
  };

  const payroll: PayrollRecord[] = [
    // Previous Month Paid Records
    ...INITIAL_EMPLOYEES.map((emp, idx) => {
      const loanDed = emp.id === 'EMP-002' ? 3000 : 0;
      const net = emp.basicSalary + emp.allowances - loanDed;
      const id = `PAY-${prevYM.replace('-', '')}-${String(idx + 1).padStart(2, '0')}`;
      return {
        id,
        month: prevYM,
        employeeId: emp.id,
        employeeName: emp.name,
        designation: emp.designation,
        department: emp.department,
        workingDays: 26,
        presentDays: 25,
        halfDays: 0,
        leaveDays: 1,
        absentDays: 0,
        basicSalary: emp.basicSalary,
        allowances: emp.allowances,
        attendanceDeduction: 0,
        otherDeductions: 0,
        loanDeduction: loanDed,
        loanId: emp.id === 'EMP-002' ? 'LOAN-2026-001' : undefined,
        loanDeductionApplied: loanDed > 0,
        netSalary: net,
        payments: [
          {
            id: `SPAY-PREV-${idx + 1}`,
            date: monthDayISO(1, 30),
            amount: net,
            method: 'Bank Transfer' as const,
            referenceNumber: `SAL/${prevYM.replace('-', '')}/${idx + 1}`,
            note: 'Monthly salary settlement',
          },
        ],
      };
    }),
    // Current Month: EMP-001 Paid, EMP-003 Partial, others Pending (synced to current month attendance)
    ...INITIAL_EMPLOYEES.map((emp, idx) => {
      const att = computeAttCounts(emp.id, currentYM);
      const perDay = emp.basicSalary / 26;
      const attDed = Math.round((att.absentDays + att.halfDays * 0.5) * perDay);
      const loanId =
        emp.id === 'EMP-002'
          ? 'LOAN-2026-001'
          : emp.id === 'EMP-004'
          ? 'LOAN-2026-002'
          : undefined;
      const loanDed = emp.id === 'EMP-002' ? 3000 : emp.id === 'EMP-004' ? 2500 : 0;
      const net = Math.max(0, emp.basicSalary + emp.allowances - attDed - loanDed);
      const id = `PAY-${currentYM.replace('-', '')}-${String(idx + 1).padStart(2, '0')}`;

      const payments =
        emp.id === 'EMP-001'
          ? [
              {
                id: `SPAY-CUR-1`,
                date: daysAgoISO(1),
                amount: net,
                method: 'Bank Transfer' as const,
                referenceNumber: `NEFT/SAL${currentYM.replace('-', '')}/01`,
                note: 'Full salary transferred',
              },
            ]
          : emp.id === 'EMP-003'
          ? [
              {
                id: `SPAY-CUR-3`,
                date: daysAgoISO(2),
                amount: Math.min(10000, net),
                method: 'UPI' as const,
                referenceNumber: `UPI/2689102241`,
                note: 'Part salary paid on request',
              },
            ]
          : [];

      return {
        id,
        month: currentYM,
        employeeId: emp.id,
        employeeName: emp.name,
        designation: emp.designation,
        department: emp.department,
        workingDays: 26,
        presentDays: att.presentDays,
        halfDays: att.halfDays,
        leaveDays: att.leaveDays,
        absentDays: att.absentDays,
        basicSalary: emp.basicSalary,
        allowances: emp.allowances,
        attendanceDeduction: attDed,
        otherDeductions: 0,
        loanDeduction: loanDed,
        loanId,
        loanDeductionApplied: false,
        netSalary: net,
        payments,
      };
    }),
  ];

  const notifications: AppNotification[] = [
    {
      id: 'notif-1',
      title: '6 salaries pending for current month',
      detail: 'Review attendance deductions and process monthly payroll.',
      module: 'payroll',
      timestamp: new Date(now.getTime() - 45 * 60000).toISOString(),
      read: false,
    },
    {
      id: 'notif-2',
      title: 'Meenakshi Enterprises invoice overdue',
      detail: 'INC-2026-005 (₹46,000) awaiting payment.',
      module: 'income',
      timestamp: new Date(now.getTime() - 3 * 3600000).toISOString(),
      read: false,
    },
    {
      id: 'notif-3',
      title: 'Customer advance balance available',
      detail: 'Annapoorna Provision Stores has ₹20,000 unapplied advance.',
      module: 'advances',
      timestamp: new Date(now.getTime() - 6 * 3600000).toISOString(),
      read: true,
    },
  ];

  return {
    categories: INITIAL_CATEGORIES,
    customers: INITIAL_CUSTOMERS,
    suppliers: INITIAL_SUPPLIERS,
    incomes,
    expenses,
    advances,
    employeeLoans,
    employees: INITIAL_EMPLOYEES,
    attendance,
    payroll,
    notifications,
    settings: INITIAL_SETTINGS,
    counters: {
      income: 11,
      expense: 9,
      cadv: 3,
      sadv: 3,
      loan: 3,
      emp: 7,
      pay: 13,
      customer: 6,
      supplier: 6,
    },
  };
}
