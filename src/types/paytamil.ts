export type NavModule =
  | 'dashboard'
  | 'employees'
  | 'attendance'
  | 'payroll'
  | 'income'
  | 'expenditure'
  | 'advances'
  | 'reports'
  | 'settings';

export type PaymentMethod = 'Cash' | 'UPI' | 'Bank Transfer';

export type SettlementStatus = 'Paid' | 'Partial' | 'Pending';

export type IncomeCategoryGroup = 'Product Income' | 'Service Income';
export type ExpenseCategoryGroup = 'Supplier Purchase' | 'Operating Expense';
export type CategoryGroup = IncomeCategoryGroup | ExpenseCategoryGroup;

export interface Category {
  id: string;
  name: string;
  module: 'income' | 'expense';
  group: CategoryGroup;
  isActive: boolean;
  isDefault: boolean;
}

export type CustomerSegment = 'Retail' | 'Wholesale' | 'Corporate';

export interface Customer {
  id: string;
  type: 'customer';
  name: string;
  phone: string;
  email: string;
  gstin: string;
  address: string;
  customerSegment?: CustomerSegment;
  notes?: string;
  isWalkIn?: boolean;
}

export interface Supplier {
  id: string;
  type: 'supplier';
  name: string;
  phone: string;
  email: string;
  gstin: string;
  address: string;
  supplyCategory?: string;
  paymentTerms?: string;
  notes?: string;
  isWalkIn?: boolean;
}

export type Party = Customer | Supplier;

export interface CustomerCreatePayload {
  name: string;
  phone: string;
  email?: string;
  gstin: string;
  address?: string;
  customerSegment?: CustomerSegment;
  notes?: string;
}

export interface SupplierCreatePayload {
  name: string;
  phone: string;
  email?: string;
  gstin: string;
  address?: string;
  supplyCategory?: string;
  paymentTerms?: string;
  notes?: string;
}

export interface SettlementRecord {
  id: string;
  date: string; // YYYY-MM-DD
  type: 'payment' | 'advance_adjustment';
  method?: PaymentMethod;
  advanceId?: string;
  amount: number;
  referenceNumber?: string;
  note?: string;
}

export interface IncomeTransaction {
  id: string;
  date: string;
  customerId: string;
  customerName: string;
  categoryId: string;
  categoryName: string;
  categoryGroup: IncomeCategoryGroup;
  description: string;
  amount: number;
  settlements: SettlementRecord[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseTransaction {
  id: string;
  date: string;
  supplierId: string;
  supplierName: string;
  categoryId: string;
  categoryName: string;
  categoryGroup: ExpenseCategoryGroup;
  description: string;
  amount: number;
  settlements: SettlementRecord[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdvanceRefund {
  id: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  referenceNumber?: string;
  note?: string;
}

export interface PartyAdvance {
  id: string;
  type: 'customer' | 'supplier';
  date: string;
  partyId: string;
  partyName: string;
  amount: number;
  method: PaymentMethod;
  referenceNumber?: string;
  note?: string;
  refunds: AdvanceRefund[];
  createdAt: string;
}

export interface LoanRepayment {
  id: string;
  date: string;
  amount: number;
  source: 'Direct Repayment' | 'Payroll Deduction';
  payrollId?: string;
  method?: PaymentMethod;
  note?: string;
}

export interface EmployeeLoan {
  id: string;
  date: string;
  employeeId: string;
  employeeName: string;
  loanType: 'Salary Advance' | 'Staff Loan';
  amount: number;
  method: PaymentMethod;
  monthlyDeduction: number;
  note?: string;
  repayments: LoanRepayment[];
  createdAt: string;
}

export interface Employee {
  id: string;
  name: string;
  phone: string;
  email: string;
  designation: string;
  department: string;
  joiningDate: string;
  basicSalary: number;
  allowances: number;
  bankAccount: string;
  status: 'Active' | 'Inactive';
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Half-day' | 'Leave';

export interface AttendanceRecord {
  id: string; // `${employeeId}_${date}`
  employeeId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  note?: string;
}

export interface SalaryPaymentRecord {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  method: PaymentMethod;
  referenceNumber?: string;
  note?: string;
}

export interface PayrollRecord {
  id: string;
  month: string; // YYYY-MM
  employeeId: string;
  employeeName: string;
  designation: string;
  department: string;
  workingDays: number;
  presentDays: number;
  halfDays: number;
  leaveDays: number;
  absentDays: number;
  basicSalary: number;
  allowances: number;
  attendanceDeduction: number;
  otherDeductions: number;
  loanDeduction: number;
  loanId?: string;
  loanDeductionApplied?: boolean;
  netSalary: number;
  payments: SalaryPaymentRecord[];
}

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  module: NavModule;
  timestamp: string;
  read: boolean;
}

export interface BusinessSettings {
  businessName: string;
  gstin: string;
  address: string;
  phone: string;
  email: string;
  ownerName: string;
  ownerRole: string;
  ownerEmail: string;
  currencySymbol: '₹';
  currencyCode: 'INR';
  dateFormat: 'DD MMM YYYY' | 'DD/MM/YYYY';
  defaultPaymentMethod: PaymentMethod;
  financialYear: string;
  workingDaysPerMonth: number;
}

export interface AppState {
  categories: Category[];
  customers: Customer[];
  suppliers: Supplier[];
  incomes: IncomeTransaction[];
  expenses: ExpenseTransaction[];
  advances: PartyAdvance[];
  employeeLoans: EmployeeLoan[];
  employees: Employee[];
  attendance: AttendanceRecord[];
  payroll: PayrollRecord[];
  notifications: AppNotification[];
  settings: BusinessSettings;
  counters: {
    income: number;
    expense: number;
    cadv: number;
    sadv: number;
    loan: number;
    emp: number;
    pay: number;
    customer: number;
    supplier: number;
  };
}

export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Bank Transfer'];
