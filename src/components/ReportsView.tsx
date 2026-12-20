import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Layers,
  Printer,
  RotateCcw,
  Search,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppState,
  AttendanceStatus,
  ExpenseCategoryGroup,
  IncomeCategoryGroup,
  SettlementStatus,
} from '../types/paytamil';
import {
  downloadCSV,
  formatCompactINR,
  formatDateISO,
  formatIndianDate,
  formatINR,
  formatMonthLabel,
  getAdvanceAppliedAmount,
  getAdvanceAvailableAmount,
  getAdvanceRefundedAmount,
  getExpenseBalance,
  getExpensePaid,
  getExpenseStatus,
  getIncomeBalance,
  getIncomeReceived,
  getIncomeStatus,
  getLoanOutstandingAmount,
  getLoanRepaidAmount,
  getPayrollBalance,
  getPayrollPaid,
  getPayrollStatus,
  getTodayISO,
} from '../utils/accounting';
import { StatusText } from './StatusText';
import { TextAutocomplete } from './TextAutocomplete';
import {
  FILTER_AUTOCOMPLETE_CLASS,
  FilterDateRange,
  FilterMeta,
  FilterSearch,
  FilterSelect,
  FilterToolbar,
} from './FilterToolbar';

type ReportCategory =
  | 'all'
  | 'financial'
  | 'payroll'
  | 'employee'
  | 'customer'
  | 'supplier'
  | 'advances';

type ReportId =
  | 'income_summary'
  | 'expense_summary'
  | 'profit_loss'
  | 'payroll_summary'
  | 'employee_salary_details'
  | 'payroll_payment_status'
  | 'employee_directory'
  | 'attendance_summary'
  | 'employee_attendance'
  | 'customer_outstanding'
  | 'customer_payments'
  | 'supplier_outstanding'
  | 'supplier_payments'
  | 'employee_loans'
  | 'customer_advances'
  | 'supplier_advances'
  | 'advance_settlements';

type DatePreset = 'all' | 'month' | '3m' | 'fy' | 'custom';

interface ReportDefinition {
  id: ReportId;
  category: Exclude<ReportCategory, 'all'>;
  categoryLabel: string;
  title: string;
  description: string;
  supportsDateRange: boolean;
  dateHint?: string;
}

const REPORT_GROUPS: { id: Exclude<ReportCategory, 'all'>; label: string }[] = [
  { id: 'financial', label: 'Financial Reports' },
  { id: 'payroll', label: 'Payroll Reports' },
  { id: 'employee', label: 'Employee Reports' },
  { id: 'customer', label: 'Customer Reports' },
  { id: 'supplier', label: 'Supplier Reports' },
  { id: 'advances', label: 'Advances & Loans' },
];

const REPORT_CATALOG: ReportDefinition[] = [
  // Financial Reports
  {
    id: 'income_summary',
    category: 'financial',
    categoryLabel: 'Financial Reports',
    title: 'Income Summary',
    description: 'Product & service revenue, receipts, and open customer dues.',
    supportsDateRange: true,
  },
  {
    id: 'expense_summary',
    category: 'financial',
    categoryLabel: 'Financial Reports',
    title: 'Expenditure Summary',
    description: 'Supplier purchases, operating costs, payments, and dues.',
    supportsDateRange: true,
  },
  {
    id: 'profit_loss',
    category: 'financial',
    categoryLabel: 'Financial Reports',
    title: 'Profit & Loss',
    description: 'Earned income minus business expenses and paid staff payroll.',
    supportsDateRange: true,
  },

  // Payroll Reports
  {
    id: 'payroll_summary',
    category: 'payroll',
    categoryLabel: 'Payroll Reports',
    title: 'Monthly Payroll Summary',
    description: 'Month-by-month gross pay, deductions, net salary, and payouts.',
    supportsDateRange: true,
  },
  {
    id: 'employee_salary_details',
    category: 'payroll',
    categoryLabel: 'Payroll Reports',
    title: 'Employee Salary Details',
    description: 'Staff-wise basic, allowances, attendance/loan deductions & net pay.',
    supportsDateRange: true,
  },
  {
    id: 'payroll_payment_status',
    category: 'payroll',
    categoryLabel: 'Payroll Reports',
    title: 'Payroll Payment Status',
    description: 'Disbursement progress, payment modes, and pending salary dues.',
    supportsDateRange: true,
  },

  // Employee Reports
  {
    id: 'employee_directory',
    category: 'employee',
    categoryLabel: 'Employee Reports',
    title: 'Employee Directory',
    description: 'Staff roster, departments, pay structure, and active loan balances.',
    supportsDateRange: false,
    dateHint: 'Current staff roster snapshot (filters by status & department)',
  },
  {
    id: 'attendance_summary',
    category: 'employee',
    categoryLabel: 'Employee Reports',
    title: 'Attendance Summary',
    description: 'Staff-wise present, half-day, leave, absent counts & attendance rate.',
    supportsDateRange: true,
  },
  {
    id: 'employee_attendance',
    category: 'employee',
    categoryLabel: 'Employee Reports',
    title: 'Employee-wise Attendance',
    description: 'Daily attendance register filtered by employee, status & date.',
    supportsDateRange: true,
  },

  // Customer Reports
  {
    id: 'customer_outstanding',
    category: 'customer',
    categoryLabel: 'Customer Reports',
    title: 'Customer Outstanding Balances',
    description: 'Open receivables, unused advance credits, and net customer position.',
    supportsDateRange: true,
  },
  {
    id: 'customer_payments',
    category: 'customer',
    categoryLabel: 'Customer Reports',
    title: 'Customer Payment History',
    description: 'Invoice receipts, advance adjustments, and advance deposits/refunds.',
    supportsDateRange: true,
  },

  // Supplier Reports
  {
    id: 'supplier_outstanding',
    category: 'supplier',
    categoryLabel: 'Supplier Reports',
    title: 'Supplier Outstanding Balances',
    description: 'Open supplier bills, prepaid advances, and net payable position.',
    supportsDateRange: true,
  },
  {
    id: 'supplier_payments',
    category: 'supplier',
    categoryLabel: 'Supplier Reports',
    title: 'Supplier Payment History',
    description: 'Bill payments, advance adjustments, and prepaid deposits/refunds.',
    supportsDateRange: true,
  },

  // Advances & Loans Reports
  {
    id: 'employee_loans',
    category: 'advances',
    categoryLabel: 'Advances & Loans',
    title: 'Employee Loan Balances',
    description: 'Salary advances, staff loans, monthly deductions & balances.',
    supportsDateRange: true,
  },
  {
    id: 'customer_advances',
    category: 'advances',
    categoryLabel: 'Advances & Loans',
    title: 'Customer Advances',
    description: 'Advance deposits held as liabilities until applied to invoices.',
    supportsDateRange: true,
  },
  {
    id: 'supplier_advances',
    category: 'advances',
    categoryLabel: 'Advances & Loans',
    title: 'Supplier Advances',
    description: 'Prepaid supplier advances held as assets until applied to bills.',
    supportsDateRange: true,
  },
  {
    id: 'advance_settlements',
    category: 'advances',
    categoryLabel: 'Advances & Loans',
    title: 'Settlement History',
    description: 'Chronological log of advance adjustments, refunds & loan repayments.',
    supportsDateRange: true,
  },
];

function roundPaise(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;
}

function formatReportINR(val: number): string {
  const r = roundPaise(val);
  const hasPaise = Math.abs(Math.round(r * 100) % 100) > 0;
  return formatINR(r, hasPaise);
}

function resolveDatePresetBounds(preset: Exclude<DatePreset, 'custom'>): {
  start: string;
  end: string;
} {
  const now = new Date();
  const todayISO = formatDateISO(now);

  if (preset === 'all') return { start: '', end: '' };
  if (preset === 'month') {
    return {
      start: formatDateISO(new Date(now.getFullYear(), now.getMonth(), 1)),
      end: formatDateISO(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
    };
  }
  if (preset === '3m') {
    return {
      start: formatDateISO(new Date(now.getFullYear(), now.getMonth() - 2, 1)),
      end: todayISO,
    };
  }
  const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    start: formatDateISO(new Date(fyStartYear, 3, 1)),
    end: formatDateISO(new Date(fyStartYear + 1, 2, 31)),
  };
}

interface KpiCardData {
  label: string;
  value: string;
  subLeft: string;
  subRight: string;
  tone: 'navy' | 'green' | 'blue' | 'amber' | 'red';
}

function toneClasses(tone: KpiCardData['tone']) {
  switch (tone) {
    case 'green':
      return {
        value: 'text-[#16A34A]',
        iconBg: 'bg-[#ECFDF5] text-[#16A34A]',
        accent: 'text-[#16A34A]',
      };
    case 'blue':
      return {
        value: 'text-[#2563EB]',
        iconBg: 'bg-[#EFF6FF] text-[#2563EB]',
        accent: 'text-[#2563EB]',
      };
    case 'amber':
      return {
        value: 'text-[#D97706]',
        iconBg: 'bg-[#FFFBEB] text-[#D97706]',
        accent: 'text-[#D97706]',
      };
    case 'red':
      return {
        value: 'text-[#DC2626]',
        iconBg: 'bg-[#FEF2F2] text-[#DC2626]',
        accent: 'text-[#DC2626]',
      };
    default:
      return {
        value: 'text-[#172033]',
        iconBg: 'bg-[#EEF2FF] text-[#172554]',
        accent: 'text-[#172554]',
      };
  }
}

export function ReportsView({ state }: { state: AppState }) {
  // Report Selection
  const [reportSearch, setReportSearch] = useState('');
  const [activeReportId, setActiveReportId] = useState<ReportId>('income_summary');

  // Shared Date Range & Report Filters
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');

  // Context Filters
  const [customerFilter, setCustomerFilter] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [incomeGroupFilter, setIncomeGroupFilter] = useState<'All' | IncomeCategoryGroup>('All');
  const [expenseGroupFilter, setExpenseGroupFilter] = useState<'All' | ExpenseCategoryGroup>('All');
  const [settlementStatusFilter, setSettlementStatusFilter] = useState<'All' | SettlementStatus>('All');
  const [empStatusFilter, setEmpStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<'All' | AttendanceStatus>('All');
  const [balanceViewFilter, setBalanceViewFilter] = useState<'All' | 'Due Only' | 'With Advance'>('All');
  const [loanTypeFilter, setLoanTypeFilter] = useState<'All' | 'Salary Advance' | 'Staff Loan'>('All');
  const [advanceStatusFilter, setAdvanceStatusFilter] = useState<'All' | 'Open' | 'Partial' | 'Settled'>('All');
  const [settlementKindFilter, setSettlementKindFilter] = useState<
    'All' | 'Advance Applied' | 'Advance Refund' | 'Loan Repayment'
  >('All');
  const [settlementPartyTypeFilter, setSettlementPartyTypeFilter] = useState<
    'All' | 'Customer' | 'Supplier' | 'Employee'
  >('All');
  const [settlementPartyFilter, setSettlementPartyFilter] = useState('');
  const [paymentEntryFilter, setPaymentEntryFilter] = useState<
    'All' | 'Direct' | 'Advance Adjustment' | 'Advance Deposit' | 'Advance Refund'
  >('All');

  const activeReport = useMemo(
    () => REPORT_CATALOG.find((r) => r.id === activeReportId) ?? REPORT_CATALOG[0],
    [activeReportId]
  );

  const groupedCatalog = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return REPORT_GROUPS.map((group) => ({
      ...group,
      items: REPORT_CATALOG.filter((r) => {
        if (r.category !== group.id) return false;
        if (q) {
          return (
            r.title.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q) ||
            r.categoryLabel.toLowerCase().includes(q)
          );
        }
        return true;
      }),
    })).filter((g) => g.items.length > 0);
  }, [reportSearch]);

  const normalizedRange = useMemo(() => {
    if (!startDate || !endDate) return { start: startDate, end: endDate };
    return startDate <= endDate
      ? { start: startDate, end: endDate }
      : { start: endDate, end: startDate };
  }, [startDate, endDate]);

  const activeRangeLabel = useMemo(() => {
    if (!activeReport.supportsDateRange) return 'Current Roster Snapshot';
    if (datePreset === 'month') return 'This Month';
    if (datePreset === '3m') return 'Last 3 Months';
    if (datePreset === 'fy') return 'Financial Year';
    if (normalizedRange.start || normalizedRange.end) {
      const s = normalizedRange.start
        ? formatIndianDate(normalizedRange.start, state.settings.dateFormat)
        : 'Start';
      const e = normalizedRange.end
        ? formatIndianDate(normalizedRange.end, state.settings.dateFormat)
        : 'Today';
      return `${s} – ${e}`;
    }
    return 'All Time';
  }, [activeReport.supportsDateRange, datePreset, normalizedRange, state.settings.dateFormat]);

  const applyDatePreset = (preset: Exclude<DatePreset, 'custom'>) => {
    const bounds = resolveDatePresetBounds(preset);
    setDatePreset(preset);
    setStartDate(bounds.start);
    setEndDate(bounds.end);
  };

  // Lookup Maps & Autocomplete Options
  const employeeById = useMemo(
    () => new Map(state.employees.map((e) => [e.id, e])),
    [state.employees]
  );

  const customerOptions = useMemo(() => {
    const set = new Set<string>();
    state.customers.forEach(
      (c) => !c.isWalkIn && c.id !== 'cust-walkin' && c.name.trim() && set.add(c.name.trim())
    );
    state.incomes.forEach(
      (t) => t.customerId !== 'cust-walkin' && t.customerName.trim() && set.add(t.customerName.trim())
    );
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.customers, state.incomes]);

  const supplierOptions = useMemo(() => {
    const set = new Set<string>();
    state.suppliers.forEach((s) => s.name.trim() && set.add(s.name.trim()));
    state.expenses.forEach((t) => t.supplierName.trim() && set.add(t.supplierName.trim()));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.suppliers, state.expenses]);

  const employeeOptions = useMemo(() => {
    const set = new Set<string>();
    state.employees.forEach((e) => e.name.trim() && set.add(e.name.trim()));
    state.payroll.forEach((p) => p.employeeName.trim() && set.add(p.employeeName.trim()));
    state.employeeLoans.forEach((l) => l.employeeName.trim() && set.add(l.employeeName.trim()));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.employees, state.payroll, state.employeeLoans]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    state.employees.forEach((e) => e.department.trim() && set.add(e.department.trim()));
    state.payroll.forEach((p) => p.department.trim() && set.add(p.department.trim()));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.employees, state.payroll]);

  // Helper flags for which filter controls belong to the active report
  const showCustomerFilter =
    activeReportId === 'income_summary' ||
    activeReportId === 'customer_outstanding' ||
    activeReportId === 'customer_payments' ||
    activeReportId === 'customer_advances';

  const showSupplierFilter =
    activeReportId === 'expense_summary' ||
    activeReportId === 'supplier_outstanding' ||
    activeReportId === 'supplier_payments' ||
    activeReportId === 'supplier_advances';

  const showEmployeeFilter =
    activeReportId === 'payroll_summary' ||
    activeReportId === 'employee_salary_details' ||
    activeReportId === 'payroll_payment_status' ||
    activeReportId === 'employee_directory' ||
    activeReportId === 'attendance_summary' ||
    activeReportId === 'employee_attendance' ||
    activeReportId === 'employee_loans';

  const allPartyAndStaffOptions = useMemo(() => {
    const set = new Set<string>([...customerOptions, ...supplierOptions, ...employeeOptions]);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [customerOptions, supplierOptions, employeeOptions]);

  const showDepartmentFilter =
    activeReportId === 'payroll_summary' ||
    activeReportId === 'employee_salary_details' ||
    activeReportId === 'payroll_payment_status' ||
    activeReportId === 'employee_directory' ||
    activeReportId === 'attendance_summary' ||
    activeReportId === 'employee_attendance' ||
    activeReportId === 'employee_loans';

  const showSettlementStatusFilter =
    activeReportId === 'income_summary' ||
    activeReportId === 'expense_summary' ||
    activeReportId === 'payroll_summary' ||
    activeReportId === 'employee_salary_details' ||
    activeReportId === 'payroll_payment_status';

  const resetActiveFilters = () => {
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
    setSearch('');
    setCustomerFilter('');
    setSupplierFilter('');
    setEmployeeFilter('');
    setDepartmentFilter('');
    setIncomeGroupFilter('All');
    setExpenseGroupFilter('All');
    setSettlementStatusFilter('All');
    setEmpStatusFilter('All');
    setAttendanceStatusFilter('All');
    setBalanceViewFilter('All');
    setLoanTypeFilter('All');
    setAdvanceStatusFilter('All');
    setSettlementKindFilter('All');
    setSettlementPartyTypeFilter('All');
    setSettlementPartyFilter('');
    setPaymentEntryFilter('All');
  };

  // ==================== REPORT COMPUTATIONS ====================

  // 1. Income Summary Rows
  const incomeRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const custQ = customerFilter.trim().toLowerCase();
    const { start, end } = normalizedRange;
    return state.incomes
      .filter((t) => {
        if (start && t.date < start) return false;
        if (end && t.date > end) return false;
        if (incomeGroupFilter !== 'All' && t.categoryGroup !== incomeGroupFilter) return false;
        if (settlementStatusFilter !== 'All' && getIncomeStatus(t) !== settlementStatusFilter) {
          return false;
        }
        if (custQ && !t.customerName.toLowerCase().includes(custQ)) return false;
        if (q) {
          const hit =
            t.id.toLowerCase().includes(q) ||
            t.customerName.toLowerCase().includes(q) ||
            t.categoryName.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q) ||
            t.notes.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  }, [
    state.incomes,
    normalizedRange,
    incomeGroupFilter,
    settlementStatusFilter,
    customerFilter,
    search,
  ]);

  const incomeTotals = useMemo(() => {
    let total = 0;
    let received = 0;
    let balance = 0;
    let product = 0;
    let service = 0;
    incomeRows.forEach((t) => {
      total += t.amount;
      received += getIncomeReceived(t);
      balance += getIncomeBalance(t);
      if (t.categoryGroup === 'Product Income') product += t.amount;
      else service += t.amount;
    });
    return {
      total: roundPaise(total),
      received: roundPaise(received),
      balance: roundPaise(balance),
      product: roundPaise(product),
      service: roundPaise(service),
    };
  }, [incomeRows]);

  // 2. Expenditure Summary Rows
  const expenseRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const supQ = supplierFilter.trim().toLowerCase();
    const { start, end } = normalizedRange;
    return state.expenses
      .filter((t) => {
        if (start && t.date < start) return false;
        if (end && t.date > end) return false;
        if (expenseGroupFilter !== 'All' && t.categoryGroup !== expenseGroupFilter) return false;
        if (settlementStatusFilter !== 'All' && getExpenseStatus(t) !== settlementStatusFilter) {
          return false;
        }
        if (supQ && !t.supplierName.toLowerCase().includes(supQ)) return false;
        if (q) {
          const hit =
            t.id.toLowerCase().includes(q) ||
            t.supplierName.toLowerCase().includes(q) ||
            t.categoryName.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q) ||
            t.notes.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  }, [
    state.expenses,
    normalizedRange,
    expenseGroupFilter,
    settlementStatusFilter,
    supplierFilter,
    search,
  ]);

  const expenseTotals = useMemo(() => {
    let total = 0;
    let paid = 0;
    let balance = 0;
    let supplierPurchase = 0;
    let operatingExpense = 0;
    expenseRows.forEach((t) => {
      total += t.amount;
      paid += getExpensePaid(t);
      balance += getExpenseBalance(t);
      if (t.categoryGroup === 'Supplier Purchase') supplierPurchase += t.amount;
      else operatingExpense += t.amount;
    });
    return {
      total: roundPaise(total),
      paid: roundPaise(paid),
      balance: roundPaise(balance),
      supplierPurchase: roundPaise(supplierPurchase),
      operatingExpense: roundPaise(operatingExpense),
    };
  }, [expenseRows]);

  // 3. Profit & Loss Data (Strictly uses scoped incomes, scoped expenses, and scoped paid payroll)
  const profitLossData = useMemo(() => {
    const { start, end } = normalizedRange;
    const startYM = start ? start.slice(0, 7) : '';
    const endYM = end ? end.slice(0, 7) : '';
    const q = search.trim().toLowerCase();

    const pIncomes = state.incomes.filter((t) => {
      if (start && t.date < start) return false;
      if (end && t.date > end) return false;
      if (q && !t.categoryName.toLowerCase().includes(q) && !t.categoryGroup.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const pExpenses = state.expenses.filter((t) => {
      if (start && t.date < start) return false;
      if (end && t.date > end) return false;
      if (q && !t.categoryName.toLowerCase().includes(q) && !t.categoryGroup.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const pPayroll = state.payroll.filter((p) => {
      if (startYM && p.month < startYM) return false;
      if (endYM && p.month > endYM) return false;
      if (q && !'staff payroll salaries'.includes(q) && !p.department.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    // Category aggregation
    const incMap = new Map<string, { group: IncomeCategoryGroup; category: string; count: number; amount: number }>();
    let productIncome = 0;
    let serviceIncome = 0;
    pIncomes.forEach((t) => {
      if (t.categoryGroup === 'Product Income') productIncome += t.amount;
      else serviceIncome += t.amount;
      const key = `${t.categoryGroup}::${t.categoryName}`;
      const prev = incMap.get(key) ?? {
        group: t.categoryGroup,
        category: t.categoryName,
        count: 0,
        amount: 0,
      };
      prev.count += 1;
      prev.amount = roundPaise(prev.amount + t.amount);
      incMap.set(key, prev);
    });

    const expMap = new Map<string, { group: ExpenseCategoryGroup; category: string; count: number; amount: number }>();
    let supplierPurchase = 0;
    let operatingExpense = 0;
    pExpenses.forEach((t) => {
      if (t.categoryGroup === 'Supplier Purchase') supplierPurchase += t.amount;
      else operatingExpense += t.amount;
      const key = `${t.categoryGroup}::${t.categoryName}`;
      const prev = expMap.get(key) ?? {
        group: t.categoryGroup,
        category: t.categoryName,
        count: 0,
        amount: 0,
      };
      prev.count += 1;
      prev.amount = roundPaise(prev.amount + t.amount);
      expMap.set(key, prev);
    });

    const earnedIncome = roundPaise(productIncome + serviceIncome);
    const totalExpenses = roundPaise(supplierPurchase + operatingExpense);
    const grossSurplus = roundPaise(earnedIncome - totalExpenses);
    const paidPayroll = roundPaise(pPayroll.reduce((s, p) => s + getPayrollPaid(p), 0));
    const unpaidPayrollMemo = roundPaise(pPayroll.reduce((s, p) => s + getPayrollBalance(p), 0));
    const netSurplus = roundPaise(earnedIncome - totalExpenses - paidPayroll);
    const marginPct = earnedIncome > 0 ? roundPaise((netSurplus / earnedIncome) * 100) : 0;

    return {
      incomeBreakdown: Array.from(incMap.values()).sort(
        (a, b) => a.group.localeCompare(b.group) || b.amount - a.amount
      ),
      expenseBreakdown: Array.from(expMap.values()).sort(
        (a, b) => a.group.localeCompare(b.group) || b.amount - a.amount
      ),
      productIncome: roundPaise(productIncome),
      serviceIncome: roundPaise(serviceIncome),
      earnedIncome,
      supplierPurchase: roundPaise(supplierPurchase),
      operatingExpense: roundPaise(operatingExpense),
      totalExpenses,
      grossSurplus,
      paidPayroll,
      payrollCount: pPayroll.length,
      unpaidPayrollMemo,
      netSurplus,
      marginPct,
    };
  }, [state.incomes, state.expenses, state.payroll, normalizedRange, search]);

  // 4. Payroll Scoped Rows (shared by Monthly Payroll Summary, Salary Details, Payroll Payment Status)
  const payrollRows = useMemo(() => {
    const { start, end } = normalizedRange;
    const startYM = start ? start.slice(0, 7) : '';
    const endYM = end ? end.slice(0, 7) : '';
    const empQ = employeeFilter.trim().toLowerCase();
    const deptQ = departmentFilter.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    return state.payroll
      .filter((p) => {
        if (startYM && p.month < startYM) return false;
        if (endYM && p.month > endYM) return false;
        if (empQ && !p.employeeName.toLowerCase().includes(empQ)) return false;
        if (deptQ && !p.department.toLowerCase().includes(deptQ)) return false;
        if (settlementStatusFilter !== 'All' && getPayrollStatus(p) !== settlementStatusFilter) {
          return false;
        }
        if (q) {
          const hit =
            p.id.toLowerCase().includes(q) ||
            p.employeeName.toLowerCase().includes(q) ||
            p.department.toLowerCase().includes(q) ||
            p.designation.toLowerCase().includes(q) ||
            formatMonthLabel(p.month).toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.month.localeCompare(a.month) || a.employeeId.localeCompare(b.employeeId));
  }, [
    state.payroll,
    normalizedRange,
    employeeFilter,
    departmentFilter,
    settlementStatusFilter,
    search,
  ]);

  const payrollTotals = useMemo(() => {
    let gross = 0;
    let attOtherDed = 0;
    let loanDed = 0;
    let netSalary = 0;
    let paid = 0;
    let balance = 0;
    let paidEntries = 0;
    payrollRows.forEach((p) => {
      gross += p.basicSalary + p.allowances;
      attOtherDed += p.attendanceDeduction + p.otherDeductions;
      loanDed += p.loanDeduction;
      netSalary += p.netSalary;
      paid += getPayrollPaid(p);
      balance += getPayrollBalance(p);
      if (getPayrollStatus(p) === 'Paid') paidEntries++;
    });
    return {
      gross: roundPaise(gross),
      attOtherDed: roundPaise(attOtherDed),
      loanDed: roundPaise(loanDed),
      netSalary: roundPaise(netSalary),
      paid: roundPaise(paid),
      balance: roundPaise(balance),
      paidEntries,
    };
  }, [payrollRows]);

  const monthlyPayrollSummaryRows = useMemo(() => {
    const map = new Map<
      string,
      {
        month: string;
        employees: number;
        gross: number;
        attOtherDed: number;
        loanDed: number;
        netSalary: number;
        paid: number;
        balance: number;
        paidCount: number;
      }
    >();
    payrollRows.forEach((p) => {
      const prev = map.get(p.month) ?? {
        month: p.month,
        employees: 0,
        gross: 0,
        attOtherDed: 0,
        loanDed: 0,
        netSalary: 0,
        paid: 0,
        balance: 0,
        paidCount: 0,
      };
      prev.employees += 1;
      prev.gross = roundPaise(prev.gross + p.basicSalary + p.allowances);
      prev.attOtherDed = roundPaise(
        prev.attOtherDed + p.attendanceDeduction + p.otherDeductions
      );
      prev.loanDed = roundPaise(prev.loanDed + p.loanDeduction);
      prev.netSalary = roundPaise(prev.netSalary + p.netSalary);
      prev.paid = roundPaise(prev.paid + getPayrollPaid(p));
      prev.balance = roundPaise(prev.balance + getPayrollBalance(p));
      if (getPayrollStatus(p) === 'Paid') prev.paidCount += 1;
      map.set(p.month, prev);
    });
    return Array.from(map.values()).sort((a, b) => b.month.localeCompare(a.month));
  }, [payrollRows]);

  // 5. Employee Directory Rows
  const employeeDirectoryRows = useMemo(() => {
    const empQ = employeeFilter.trim().toLowerCase();
    const deptQ = departmentFilter.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    return state.employees
      .filter((e) => {
        if (empStatusFilter !== 'All' && e.status !== empStatusFilter) return false;
        if (empQ && !e.name.toLowerCase().includes(empQ)) return false;
        if (deptQ && !e.department.toLowerCase().includes(deptQ)) return false;
        if (q) {
          const hit =
            e.id.toLowerCase().includes(q) ||
            e.name.toLowerCase().includes(q) ||
            e.designation.toLowerCase().includes(q) ||
            e.department.toLowerCase().includes(q) ||
            e.phone.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .map((e) => {
        const gross = roundPaise(e.basicSalary + e.allowances);
        const loanBal = roundPaise(
          state.employeeLoans
            .filter((l) => l.employeeId === e.id)
            .reduce((s, l) => s + getLoanOutstandingAmount(l), 0)
        );
        return { emp: e, gross, loanBal };
      })
      .sort((a, b) => a.emp.id.localeCompare(b.emp.id));
  }, [state.employees, state.employeeLoans, empStatusFilter, employeeFilter, departmentFilter, search]);

  // 6. Attendance Rows (Employee-wise log + Aggregated summary)
  const attendanceDetailRows = useMemo(() => {
    const { start, end } = normalizedRange;
    const empQ = employeeFilter.trim().toLowerCase();
    const deptQ = departmentFilter.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    return state.attendance
      .map((rec) => ({
        rec,
        emp: employeeById.get(rec.employeeId),
      }))
      .filter(({ rec, emp }) => {
        if (!emp) return false;
        if (start && rec.date < start) return false;
        if (end && rec.date > end) return false;
        if (attendanceStatusFilter !== 'All' && rec.status !== attendanceStatusFilter) return false;
        if (empQ && !emp.name.toLowerCase().includes(empQ)) return false;
        if (deptQ && !emp.department.toLowerCase().includes(deptQ)) return false;
        if (q) {
          const hit =
            emp.id.toLowerCase().includes(q) ||
            emp.name.toLowerCase().includes(q) ||
            emp.department.toLowerCase().includes(q) ||
            rec.status.toLowerCase().includes(q) ||
            (rec.note ?? '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.rec.date.localeCompare(a.rec.date) || a.emp!.id.localeCompare(b.emp!.id));
  }, [
    state.attendance,
    employeeById,
    normalizedRange,
    attendanceStatusFilter,
    employeeFilter,
    departmentFilter,
    search,
  ]);

  const attendanceSummaryRows = useMemo(() => {
    const { start, end } = normalizedRange;
    const empQ = employeeFilter.trim().toLowerCase();
    const deptQ = departmentFilter.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    return state.employees
      .filter((emp) => {
        if (empQ && !emp.name.toLowerCase().includes(empQ)) return false;
        if (deptQ && !emp.department.toLowerCase().includes(deptQ)) return false;
        if (q) {
          const hit =
            emp.id.toLowerCase().includes(q) ||
            emp.name.toLowerCase().includes(q) ||
            emp.department.toLowerCase().includes(q) ||
            emp.designation.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .map((emp) => {
        let present = 0;
        let halfDay = 0;
        let leave = 0;
        let absent = 0;
        state.attendance.forEach((rec) => {
          if (rec.employeeId !== emp.id) return;
          if (start && rec.date < start) return;
          if (end && rec.date > end) return;
          if (rec.status === 'Present') present++;
          else if (rec.status === 'Half-day') halfDay++;
          else if (rec.status === 'Leave') leave++;
          else if (rec.status === 'Absent') absent++;
        });
        const recorded = present + halfDay + leave + absent;
        const paidDays = roundPaise(present + halfDay * 0.5 + leave);
        const unpaidUnits = roundPaise(absent + halfDay * 0.5);
        const attendanceRate =
          recorded > 0 ? roundPaise(((present + halfDay * 0.5) / recorded) * 100) : 0;
        return {
          emp,
          present,
          halfDay,
          leave,
          absent,
          recorded,
          paidDays,
          unpaidUnits,
          attendanceRate,
        };
      })
      .filter((r) => r.recorded > 0 || (!start && !end && r.emp.status === 'Active'))
      .sort((a, b) => a.emp.id.localeCompare(b.emp.id));
  }, [state.employees, state.attendance, normalizedRange, employeeFilter, departmentFilter, search]);

  // 7. Customer Outstanding Balances
  const customerOutstandingRows = useMemo(() => {
    const { start, end } = normalizedRange;
    const custQ = customerFilter.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    return state.customers
      .map((c) => {
        const txs = state.incomes.filter(
          (t) =>
            t.customerId === c.id &&
            (!start || t.date >= start) &&
            (!end || t.date <= end)
        );
        const advs = state.advances.filter(
          (a) =>
            a.type === 'customer' &&
            a.partyId === c.id &&
            (!start || a.date >= start) &&
            (!end || a.date <= end)
        );
        const invoiced = roundPaise(txs.reduce((s, t) => s + t.amount, 0));
        const settled = roundPaise(txs.reduce((s, t) => s + getIncomeReceived(t), 0));
        const due = roundPaise(txs.reduce((s, t) => s + getIncomeBalance(t), 0));
        const openInvoices = txs.filter((t) => getIncomeBalance(t) > 0).length;
        const unusedAdvance = roundPaise(
          advs.reduce(
            (s, a) => s + getAdvanceAvailableAmount(a, state.incomes, state.expenses),
            0
          )
        );
        const netPosition = roundPaise(due - unusedAdvance);
        return {
          customer: c,
          invoiceCount: txs.length,
          openInvoices,
          invoiced,
          settled,
          due,
          unusedAdvance,
          netPosition,
        };
      })
      .filter((r) => {
        if (r.customer.isWalkIn && r.invoiceCount === 0 && r.unusedAdvance === 0) return false;
        if (balanceViewFilter === 'Due Only' && r.due <= 0) return false;
        if (balanceViewFilter === 'With Advance' && r.unusedAdvance <= 0) return false;
        if (custQ && !r.customer.name.toLowerCase().includes(custQ)) return false;
        if (q) {
          const hit =
            r.customer.id.toLowerCase().includes(q) ||
            r.customer.name.toLowerCase().includes(q) ||
            r.customer.phone.toLowerCase().includes(q) ||
            r.customer.gstin.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.due - a.due || b.invoiced - a.invoiced);
  }, [
    state.customers,
    state.incomes,
    state.expenses,
    state.advances,
    normalizedRange,
    balanceViewFilter,
    customerFilter,
    search,
  ]);

  // 8. Customer Payment History
  const customerPaymentRows = useMemo(() => {
    const { start, end } = normalizedRange;
    const custQ = customerFilter.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    const rows: {
      id: string;
      date: string;
      customerName: string;
      refId: string;
      entryType: 'Direct Receipt' | 'Advance Adjustment' | 'Advance Deposit' | 'Advance Refund';
      method: string;
      detail: string;
      amount: number;
      cashImpact: number;
    }[] = [];

    state.incomes.forEach((tx) => {
      tx.settlements.forEach((s) => {
        if (start && s.date < start) return;
        if (end && s.date > end) return;
        const isAdj = s.type === 'advance_adjustment';
        rows.push({
          id: `${tx.id}-${s.id}`,
          date: s.date,
          customerName: tx.customerName,
          refId: tx.id,
          entryType: isAdj ? 'Advance Adjustment' : 'Direct Receipt',
          method: isAdj ? 'Advance Credit' : s.method ?? 'Cash',
          detail: isAdj
            ? `Adjusted from ${s.advanceId ?? 'Advance'} · ${tx.description}`
            : `${s.referenceNumber ? `Ref ${s.referenceNumber} · ` : ''}${tx.description}`,
          amount: roundPaise(s.amount),
          cashImpact: isAdj ? 0 : roundPaise(s.amount),
        });
      });
    });

    state.advances
      .filter((a) => a.type === 'customer')
      .forEach((adv) => {
        if ((!start || adv.date >= start) && (!end || adv.date <= end)) {
          rows.push({
            id: `${adv.id}-dep`,
            date: adv.date,
            customerName: adv.partyName,
            refId: adv.id,
            entryType: 'Advance Deposit',
            method: adv.method,
            detail: `${adv.referenceNumber ? `Ref ${adv.referenceNumber} · ` : ''}${
              adv.note || 'Customer advance received'
            }`,
            amount: roundPaise(adv.amount),
            cashImpact: roundPaise(adv.amount),
          });
        }
        adv.refunds.forEach((rf) => {
          if (start && rf.date < start) return;
          if (end && rf.date > end) return;
          rows.push({
            id: `${adv.id}-${rf.id}`,
            date: rf.date,
            customerName: adv.partyName,
            refId: adv.id,
            entryType: 'Advance Refund',
            method: rf.method,
            detail: rf.note || 'Unused customer advance refunded',
            amount: roundPaise(rf.amount),
            cashImpact: roundPaise(-rf.amount),
          });
        });
      });

    return rows
      .filter((r) => {
        if (paymentEntryFilter === 'Direct' && r.entryType !== 'Direct Receipt') return false;
        if (
          paymentEntryFilter !== 'All' &&
          paymentEntryFilter !== 'Direct' &&
          r.entryType !== paymentEntryFilter
        ) {
          return false;
        }
        if (custQ && !r.customerName.toLowerCase().includes(custQ)) return false;
        if (q) {
          const hit =
            r.refId.toLowerCase().includes(q) ||
            r.customerName.toLowerCase().includes(q) ||
            r.entryType.toLowerCase().includes(q) ||
            r.detail.toLowerCase().includes(q) ||
            r.method.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  }, [state.incomes, state.advances, normalizedRange, paymentEntryFilter, customerFilter, search]);

  // 9. Supplier Outstanding Balances
  const supplierOutstandingRows = useMemo(() => {
    const { start, end } = normalizedRange;
    const supQ = supplierFilter.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    return state.suppliers
      .map((s) => {
        const txs = state.expenses.filter(
          (t) =>
            t.supplierId === s.id &&
            (!start || t.date >= start) &&
            (!end || t.date <= end)
        );
        const advs = state.advances.filter(
          (a) =>
            a.type === 'supplier' &&
            a.partyId === s.id &&
            (!start || a.date >= start) &&
            (!end || a.date <= end)
        );
        const billed = roundPaise(txs.reduce((sum, t) => sum + t.amount, 0));
        const paid = roundPaise(txs.reduce((sum, t) => sum + getExpensePaid(t), 0));
        const due = roundPaise(txs.reduce((sum, t) => sum + getExpenseBalance(t), 0));
        const openBills = txs.filter((t) => getExpenseBalance(t) > 0).length;
        const unusedAdvance = roundPaise(
          advs.reduce(
            (sum, a) => sum + getAdvanceAvailableAmount(a, state.incomes, state.expenses),
            0
          )
        );
        const netPayable = roundPaise(due - unusedAdvance);
        return {
          supplier: s,
          billCount: txs.length,
          openBills,
          billed,
          paid,
          due,
          unusedAdvance,
          netPayable,
        };
      })
      .filter((r) => {
        if (r.supplier.isWalkIn && r.billCount === 0 && r.unusedAdvance === 0) return false;
        if (balanceViewFilter === 'Due Only' && r.due <= 0) return false;
        if (balanceViewFilter === 'With Advance' && r.unusedAdvance <= 0) return false;
        if (supQ && !r.supplier.name.toLowerCase().includes(supQ)) return false;
        if (q) {
          const hit =
            r.supplier.id.toLowerCase().includes(q) ||
            r.supplier.name.toLowerCase().includes(q) ||
            r.supplier.phone.toLowerCase().includes(q) ||
            r.supplier.gstin.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.due - a.due || b.billed - a.billed);
  }, [
    state.suppliers,
    state.expenses,
    state.incomes,
    state.advances,
    normalizedRange,
    balanceViewFilter,
    supplierFilter,
    search,
  ]);

  // 10. Supplier Payment History
  const supplierPaymentRows = useMemo(() => {
    const { start, end } = normalizedRange;
    const supQ = supplierFilter.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    const rows: {
      id: string;
      date: string;
      supplierName: string;
      refId: string;
      entryType: 'Direct Payment' | 'Advance Adjustment' | 'Prepaid Advance' | 'Advance Refund';
      method: string;
      detail: string;
      amount: number;
      cashOutflow: number;
    }[] = [];

    state.expenses.forEach((tx) => {
      tx.settlements.forEach((s) => {
        if (start && s.date < start) return;
        if (end && s.date > end) return;
        const isAdj = s.type === 'advance_adjustment';
        rows.push({
          id: `${tx.id}-${s.id}`,
          date: s.date,
          supplierName: tx.supplierName,
          refId: tx.id,
          entryType: isAdj ? 'Advance Adjustment' : 'Direct Payment',
          method: isAdj ? 'Prepaid Credit' : s.method ?? 'Cash',
          detail: isAdj
            ? `Adjusted from ${s.advanceId ?? 'Advance'} · ${tx.description}`
            : `${s.referenceNumber ? `Ref ${s.referenceNumber} · ` : ''}${tx.description}`,
          amount: roundPaise(s.amount),
          cashOutflow: isAdj ? 0 : roundPaise(s.amount),
        });
      });
    });

    state.advances
      .filter((a) => a.type === 'supplier')
      .forEach((adv) => {
        if ((!start || adv.date >= start) && (!end || adv.date <= end)) {
          rows.push({
            id: `${adv.id}-dep`,
            date: adv.date,
            supplierName: adv.partyName,
            refId: adv.id,
            entryType: 'Prepaid Advance',
            method: adv.method,
            detail: `${adv.referenceNumber ? `Ref ${adv.referenceNumber} · ` : ''}${
              adv.note || 'Supplier prepaid advance'
            }`,
            amount: roundPaise(adv.amount),
            cashOutflow: roundPaise(adv.amount),
          });
        }
        adv.refunds.forEach((rf) => {
          if (start && rf.date < start) return;
          if (end && rf.date > end) return;
          rows.push({
            id: `${adv.id}-${rf.id}`,
            date: rf.date,
            supplierName: adv.partyName,
            refId: adv.id,
            entryType: 'Advance Refund',
            method: rf.method,
            detail: rf.note || 'Unused supplier advance refunded',
            amount: roundPaise(rf.amount),
            cashOutflow: roundPaise(-rf.amount),
          });
        });
      });

    return rows
      .filter((r) => {
        if (paymentEntryFilter === 'Direct' && r.entryType !== 'Direct Payment') return false;
        if (
          paymentEntryFilter === 'Advance Deposit' &&
          r.entryType !== 'Prepaid Advance'
        ) {
          return false;
        }
        if (
          (paymentEntryFilter === 'Advance Adjustment' ||
            paymentEntryFilter === 'Advance Refund') &&
          r.entryType !== paymentEntryFilter
        ) {
          return false;
        }
        if (supQ && !r.supplierName.toLowerCase().includes(supQ)) return false;
        if (q) {
          const hit =
            r.refId.toLowerCase().includes(q) ||
            r.supplierName.toLowerCase().includes(q) ||
            r.entryType.toLowerCase().includes(q) ||
            r.detail.toLowerCase().includes(q) ||
            r.method.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  }, [state.expenses, state.advances, normalizedRange, paymentEntryFilter, supplierFilter, search]);

  // 11. Employee Loan Balances
  const employeeLoanRows = useMemo(() => {
    const { start, end } = normalizedRange;
    const empQ = employeeFilter.trim().toLowerCase();
    const deptQ = departmentFilter.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    return state.employeeLoans
      .map((l) => {
        const emp = employeeById.get(l.employeeId);
        const repaid = getLoanRepaidAmount(l);
        const outstanding = getLoanOutstandingAmount(l);
        const status: 'Open' | 'Partial' | 'Settled' =
          outstanding <= 0 ? 'Settled' : repaid > 0 ? 'Partial' : 'Open';
        return {
          loan: l,
          department: emp?.department ?? '—',
          repaid,
          outstanding,
          status,
        };
      })
      .filter(({ loan, department, status }) => {
        if (start && loan.date < start) return false;
        if (end && loan.date > end) return false;
        if (loanTypeFilter !== 'All' && loan.loanType !== loanTypeFilter) return false;
        if (advanceStatusFilter !== 'All' && status !== advanceStatusFilter) return false;
        if (empQ && !loan.employeeName.toLowerCase().includes(empQ)) return false;
        if (deptQ && !department.toLowerCase().includes(deptQ)) return false;
        if (q) {
          const hit =
            loan.id.toLowerCase().includes(q) ||
            loan.employeeName.toLowerCase().includes(q) ||
            loan.loanType.toLowerCase().includes(q) ||
            department.toLowerCase().includes(q) ||
            (loan.note ?? '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.loan.date.localeCompare(a.loan.date) || b.loan.id.localeCompare(a.loan.id));
  }, [
    state.employeeLoans,
    employeeById,
    normalizedRange,
    loanTypeFilter,
    advanceStatusFilter,
    employeeFilter,
    departmentFilter,
    search,
  ]);

  // 12. Customer Advances & Supplier Advances
  const buildPartyAdvanceRows = (partyType: 'customer' | 'supplier', partyFilterText: string) => {
    const { start, end } = normalizedRange;
    const partyQ = partyFilterText.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    return state.advances
      .filter((a) => a.type === partyType)
      .map((adv) => {
        const applied = getAdvanceAppliedAmount(adv, state.incomes, state.expenses);
        const refunded = getAdvanceRefundedAmount(adv);
        const available = getAdvanceAvailableAmount(adv, state.incomes, state.expenses);
        const status: 'Open' | 'Partial' | 'Settled' =
          available <= 0 ? 'Settled' : applied > 0 || refunded > 0 ? 'Partial' : 'Open';
        return { adv, applied, refunded, available, status };
      })
      .filter(({ adv, status }) => {
        if (start && adv.date < start) return false;
        if (end && adv.date > end) return false;
        if (advanceStatusFilter !== 'All' && status !== advanceStatusFilter) return false;
        if (partyQ && !adv.partyName.toLowerCase().includes(partyQ)) return false;
        if (q) {
          const hit =
            adv.id.toLowerCase().includes(q) ||
            adv.partyName.toLowerCase().includes(q) ||
            (adv.referenceNumber ?? '').toLowerCase().includes(q) ||
            (adv.note ?? '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.adv.date.localeCompare(a.adv.date) || b.adv.id.localeCompare(a.adv.id));
  };

  const customerAdvanceRows = useMemo(
    () => buildPartyAdvanceRows('customer', customerFilter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.advances, state.incomes, state.expenses, normalizedRange, advanceStatusFilter, customerFilter, search]
  );

  const supplierAdvanceRows = useMemo(
    () => buildPartyAdvanceRows('supplier', supplierFilter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.advances, state.incomes, state.expenses, normalizedRange, advanceStatusFilter, supplierFilter, search]
  );

  // 13. Advances & Loans Settlement History
  const settlementHistoryRows = useMemo(() => {
    const { start, end } = normalizedRange;
    const partyQ = settlementPartyFilter.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    const rows: {
      id: string;
      date: string;
      category: 'Advance Applied' | 'Advance Refund' | 'Loan Repayment';
      partyKind: 'Customer' | 'Supplier' | 'Employee';
      partyName: string;
      sourceId: string;
      targetRef: string;
      methodOrSource: string;
      note: string;
      amount: number;
    }[] = [];

    const advMap = new Map(state.advances.map((a) => [a.id, a]));

    state.incomes.forEach((tx) => {
      tx.settlements.forEach((s) => {
        if (s.type !== 'advance_adjustment' || !s.advanceId) return;
        const adv = advMap.get(s.advanceId);
        rows.push({
          id: `app-${tx.id}-${s.id}`,
          date: s.date,
          category: 'Advance Applied',
          partyKind: 'Customer',
          partyName: adv?.partyName ?? tx.customerName,
          sourceId: s.advanceId,
          targetRef: tx.id,
          methodOrSource: 'Invoice Adjustment',
          note: tx.description,
          amount: roundPaise(s.amount),
        });
      });
    });

    state.expenses.forEach((tx) => {
      tx.settlements.forEach((s) => {
        if (s.type !== 'advance_adjustment' || !s.advanceId) return;
        const adv = advMap.get(s.advanceId);
        rows.push({
          id: `app-${tx.id}-${s.id}`,
          date: s.date,
          category: 'Advance Applied',
          partyKind: 'Supplier',
          partyName: adv?.partyName ?? tx.supplierName,
          sourceId: s.advanceId,
          targetRef: tx.id,
          methodOrSource: 'Bill Adjustment',
          note: tx.description,
          amount: roundPaise(s.amount),
        });
      });
    });

    state.advances.forEach((adv) => {
      adv.refunds.forEach((rf) => {
        rows.push({
          id: `ref-${adv.id}-${rf.id}`,
          date: rf.date,
          category: 'Advance Refund',
          partyKind: adv.type === 'customer' ? 'Customer' : 'Supplier',
          partyName: adv.partyName,
          sourceId: adv.id,
          targetRef: rf.referenceNumber || 'Refund',
          methodOrSource: rf.method,
          note: rf.note || 'Unused advance refunded',
          amount: roundPaise(rf.amount),
        });
      });
    });

    state.employeeLoans.forEach((loan) => {
      loan.repayments.forEach((rep) => {
        rows.push({
          id: `loan-${loan.id}-${rep.id}`,
          date: rep.date,
          category: 'Loan Repayment',
          partyKind: 'Employee',
          partyName: loan.employeeName,
          sourceId: loan.id,
          targetRef: rep.payrollId || 'Direct',
          methodOrSource: rep.source === 'Payroll Deduction' ? 'Payroll Deduction' : rep.method ?? 'Direct',
          note: rep.note || loan.loanType,
          amount: roundPaise(rep.amount),
        });
      });
    });

    return rows
      .filter((r) => {
        if (start && r.date < start) return false;
        if (end && r.date > end) return false;
        if (settlementKindFilter !== 'All' && r.category !== settlementKindFilter) return false;
        if (settlementPartyTypeFilter !== 'All' && r.partyKind !== settlementPartyTypeFilter) {
          return false;
        }
        if (partyQ && !r.partyName.toLowerCase().includes(partyQ)) return false;
        if (q) {
          const hit =
            r.sourceId.toLowerCase().includes(q) ||
            r.targetRef.toLowerCase().includes(q) ||
            r.partyName.toLowerCase().includes(q) ||
            r.category.toLowerCase().includes(q) ||
            r.note.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  }, [
    state.advances,
    state.incomes,
    state.expenses,
    state.employeeLoans,
    normalizedRange,
    settlementKindFilter,
    settlementPartyTypeFilter,
    settlementPartyFilter,
    search,
  ]);

  // ==================== APPLIED FILTER SUMMARY & KPI CARDS ====================
  const appliedFiltersSummary = useMemo(() => {
    const parts: string[] = [];
    if (search.trim()) parts.push(`Search: "${search.trim()}"`);
    if (showCustomerFilter && customerFilter.trim()) parts.push(`Customer: ${customerFilter.trim()}`);
    if (showSupplierFilter && supplierFilter.trim()) parts.push(`Supplier: ${supplierFilter.trim()}`);
    if (showEmployeeFilter && employeeFilter.trim()) parts.push(`Employee: ${employeeFilter.trim()}`);
    if (showDepartmentFilter && departmentFilter.trim()) {
      parts.push(`Department: ${departmentFilter.trim()}`);
    }
    if (activeReportId === 'income_summary' && incomeGroupFilter !== 'All') {
      parts.push(`Classification: ${incomeGroupFilter}`);
    }
    if (activeReportId === 'expense_summary' && expenseGroupFilter !== 'All') {
      parts.push(`Classification: ${expenseGroupFilter}`);
    }
    if (showSettlementStatusFilter && settlementStatusFilter !== 'All') {
      parts.push(`Status: ${settlementStatusFilter}`);
    }
    if (activeReportId === 'employee_directory' && empStatusFilter !== 'All') {
      parts.push(`Status: ${empStatusFilter}`);
    }
    if (activeReportId === 'employee_attendance' && attendanceStatusFilter !== 'All') {
      parts.push(`Attendance: ${attendanceStatusFilter}`);
    }
    if (
      (activeReportId === 'customer_outstanding' || activeReportId === 'supplier_outstanding') &&
      balanceViewFilter !== 'All'
    ) {
      parts.push(`Balance Scope: ${balanceViewFilter}`);
    }
    if (activeReportId === 'employee_loans' && loanTypeFilter !== 'All') {
      parts.push(`Loan Type: ${loanTypeFilter}`);
    }
    if (
      (activeReportId === 'employee_loans' ||
        activeReportId === 'customer_advances' ||
        activeReportId === 'supplier_advances') &&
      advanceStatusFilter !== 'All'
    ) {
      parts.push(`Status: ${advanceStatusFilter}`);
    }
    if (activeReportId === 'advance_settlements' && settlementKindFilter !== 'All') {
      parts.push(`Type: ${settlementKindFilter}`);
    }
    if (activeReportId === 'advance_settlements' && settlementPartyTypeFilter !== 'All') {
      parts.push(`Party Type: ${settlementPartyTypeFilter}`);
    }
    if (activeReportId === 'advance_settlements' && settlementPartyFilter.trim()) {
      parts.push(`Party/Staff: ${settlementPartyFilter.trim()}`);
    }
    if (
      (activeReportId === 'customer_payments' || activeReportId === 'supplier_payments') &&
      paymentEntryFilter !== 'All'
    ) {
      parts.push(`Entry: ${paymentEntryFilter}`);
    }
    return parts;
  }, [
    search,
    showCustomerFilter,
    customerFilter,
    showSupplierFilter,
    supplierFilter,
    showEmployeeFilter,
    employeeFilter,
    showDepartmentFilter,
    departmentFilter,
    activeReportId,
    incomeGroupFilter,
    expenseGroupFilter,
    showSettlementStatusFilter,
    settlementStatusFilter,
    empStatusFilter,
    attendanceStatusFilter,
    balanceViewFilter,
    loanTypeFilter,
    advanceStatusFilter,
    settlementKindFilter,
    settlementPartyTypeFilter,
    settlementPartyFilter,
    paymentEntryFilter,
  ]);

  const activeFilterCount =
    appliedFiltersSummary.length +
    (activeReport.supportsDateRange && (startDate || endDate || datePreset !== 'all') ? 1 : 0);

  const kpiCards = useMemo<KpiCardData[]>(() => {
    switch (activeReportId) {
      case 'income_summary':
        return [
          {
            label: 'Total Income',
            value: formatReportINR(incomeTotals.total),
            subLeft: `${incomeRows.length} invoices`,
            subRight: activeRangeLabel,
            tone: 'navy',
          },
          {
            label: 'Product Income',
            value: formatReportINR(incomeTotals.product),
            subLeft: 'Goods & inventory',
            subRight:
              incomeTotals.total > 0
                ? `${Math.round((incomeTotals.product / incomeTotals.total) * 100)}% share`
                : '0% share',
            tone: 'blue',
          },
          {
            label: 'Service Income',
            value: formatReportINR(incomeTotals.service),
            subLeft: 'Contracts & labor',
            subRight:
              incomeTotals.total > 0
                ? `${Math.round((incomeTotals.service / incomeTotals.total) * 100)}% share`
                : '0% share',
            tone: 'green',
          },
          {
            label: 'Outstanding Dues',
            value: formatReportINR(incomeTotals.balance),
            subLeft: `Received ${formatCompactINR(incomeTotals.received)}`,
            subRight: 'Customer receivables',
            tone: 'amber',
          },
        ];

      case 'expense_summary':
        return [
          {
            label: 'Total Expenditure',
            value: formatReportINR(expenseTotals.total),
            subLeft: `${expenseRows.length} bills`,
            subRight: activeRangeLabel,
            tone: 'navy',
          },
          {
            label: 'Supplier Purchases',
            value: formatReportINR(expenseTotals.supplierPurchase),
            subLeft: 'Stock & materials',
            subRight:
              expenseTotals.total > 0
                ? `${Math.round((expenseTotals.supplierPurchase / expenseTotals.total) * 100)}% share`
                : '0% share',
            tone: 'blue',
          },
          {
            label: 'Operating Expenses',
            value: formatReportINR(expenseTotals.operatingExpense),
            subLeft: 'Rent, power & admin',
            subRight:
              expenseTotals.total > 0
                ? `${Math.round((expenseTotals.operatingExpense / expenseTotals.total) * 100)}% share`
                : '0% share',
            tone: 'green',
          },
          {
            label: 'Payables Due',
            value: formatReportINR(expenseTotals.balance),
            subLeft: `Paid ${formatCompactINR(expenseTotals.paid)}`,
            subRight: 'Supplier balances',
            tone: 'red',
          },
        ];

      case 'profit_loss':
        return [
          {
            label: 'Earned Income',
            value: formatReportINR(profitLossData.earnedIncome),
            subLeft: `Product ${formatCompactINR(profitLossData.productIncome)}`,
            subRight: `Service ${formatCompactINR(profitLossData.serviceIncome)}`,
            tone: 'green',
          },
          {
            label: 'Business Expenses',
            value: formatReportINR(profitLossData.totalExpenses),
            subLeft: `Purchases ${formatCompactINR(profitLossData.supplierPurchase)}`,
            subRight: `OpEx ${formatCompactINR(profitLossData.operatingExpense)}`,
            tone: 'navy',
          },
          {
            label: 'Paid Staff Payroll',
            value: formatReportINR(profitLossData.paidPayroll),
            subLeft: `${profitLossData.payrollCount} payroll runs`,
            subRight: `Unpaid ${formatCompactINR(profitLossData.unpaidPayrollMemo)}`,
            tone: 'amber',
          },
          {
            label: 'Net Business Surplus',
            value: formatReportINR(profitLossData.netSurplus),
            subLeft: `${profitLossData.marginPct}% net margin`,
            subRight: profitLossData.netSurplus >= 0 ? 'Surplus' : 'Deficit',
            tone: profitLossData.netSurplus >= 0 ? 'blue' : 'red',
          },
        ];

      case 'payroll_summary':
      case 'employee_salary_details':
      case 'payroll_payment_status':
        return [
          {
            label: 'Total Net Payroll',
            value: formatReportINR(payrollTotals.netSalary),
            subLeft: `${payrollRows.length} entries`,
            subRight: `Gross ${formatCompactINR(payrollTotals.gross)}`,
            tone: 'navy',
          },
          {
            label: 'Salaries Paid',
            value: formatReportINR(payrollTotals.paid),
            subLeft: `${payrollTotals.paidEntries} fully settled`,
            subRight:
              payrollTotals.netSalary > 0
                ? `${Math.round((payrollTotals.paid / payrollTotals.netSalary) * 100)}% disbursed`
                : '0% disbursed',
            tone: 'green',
          },
          {
            label: 'Pending Salary Dues',
            value: formatReportINR(payrollTotals.balance),
            subLeft: `${payrollRows.length - payrollTotals.paidEntries} pending/partial`,
            subRight: 'Payable balance',
            tone: 'amber',
          },
          {
            label: 'Loan & Att. Deductions',
            value: formatReportINR(roundPaise(payrollTotals.loanDed + payrollTotals.attOtherDed)),
            subLeft: `Loans ${formatCompactINR(payrollTotals.loanDed)}`,
            subRight: `Att/Other ${formatCompactINR(payrollTotals.attOtherDed)}`,
            tone: 'blue',
          },
        ];

      case 'employee_directory': {
        const activeCount = employeeDirectoryRows.filter((r) => r.emp.status === 'Active').length;
        const inactiveCount = employeeDirectoryRows.length - activeCount;
        const totalMonthlyGross = roundPaise(
          employeeDirectoryRows.reduce((s, r) => s + r.gross, 0)
        );
        const totalLoans = roundPaise(
          employeeDirectoryRows.reduce((s, r) => s + r.loanBal, 0)
        );
        return [
          {
            label: 'Listed Staff',
            value: String(employeeDirectoryRows.length),
            subLeft: `${activeCount} active`,
            subRight: `${inactiveCount} inactive`,
            tone: 'navy',
          },
          {
            label: 'Monthly Payroll Base',
            value: formatReportINR(totalMonthlyGross),
            subLeft: 'Basic + allowances',
            subRight: 'Per month',
            tone: 'blue',
          },
          {
            label: 'Active Loan Exposure',
            value: formatReportINR(totalLoans),
            subLeft: `${employeeDirectoryRows.filter((r) => r.loanBal > 0).length} staff with loans`,
            subRight: 'Payroll recoverable',
            tone: 'amber',
          },
          {
            label: 'Departments Covered',
            value: String(new Set(employeeDirectoryRows.map((r) => r.emp.department)).size),
            subLeft: 'Organisational units',
            subRight: activeRangeLabel,
            tone: 'green',
          },
        ];
      }

      case 'attendance_summary': {
        const totPresent = attendanceSummaryRows.reduce((s, r) => s + r.present, 0);
        const totHalf = attendanceSummaryRows.reduce((s, r) => s + r.halfDay, 0);
        const totLeave = attendanceSummaryRows.reduce((s, r) => s + r.leave, 0);
        const totAbsent = attendanceSummaryRows.reduce((s, r) => s + r.absent, 0);
        const totRec = totPresent + totHalf + totLeave + totAbsent;
        const avgRate =
          totRec > 0 ? roundPaise(((totPresent + totHalf * 0.5) / totRec) * 100) : 0;
        return [
          {
            label: 'Staff Evaluated',
            value: String(attendanceSummaryRows.length),
            subLeft: `${totRec} total logs`,
            subRight: activeRangeLabel,
            tone: 'navy',
          },
          {
            label: 'Attendance Rate',
            value: `${avgRate}%`,
            subLeft: `${totPresent} present`,
            subRight: `${totHalf} half-days`,
            tone: 'green',
          },
          {
            label: 'Paid Leaves',
            value: String(totLeave),
            subLeft: 'No salary deduction',
            subRight: 'Approved leave',
            tone: 'blue',
          },
          {
            label: 'Absent Days',
            value: String(totAbsent),
            subLeft: `${roundPaise(totAbsent + totHalf * 0.5)} unpaid units`,
            subRight: 'Impacts payroll',
            tone: 'amber',
          },
        ];
      }

      case 'employee_attendance': {
        const p = attendanceDetailRows.filter((r) => r.rec.status === 'Present').length;
        const h = attendanceDetailRows.filter((r) => r.rec.status === 'Half-day').length;
        const l = attendanceDetailRows.filter((r) => r.rec.status === 'Leave').length;
        const a = attendanceDetailRows.filter((r) => r.rec.status === 'Absent').length;
        return [
          {
            label: 'Attendance Logs',
            value: String(attendanceDetailRows.length),
            subLeft: activeRangeLabel,
            subRight: `${new Set(attendanceDetailRows.map((r) => r.rec.employeeId)).size} staff`,
            tone: 'navy',
          },
          {
            label: 'Present Logs',
            value: String(p),
            subLeft: `${h} half-day logs`,
            subRight: 'Full attendance',
            tone: 'green',
          },
          {
            label: 'Leave Logs',
            value: String(l),
            subLeft: 'Paid leave days',
            subRight: 'Zero deduction',
            tone: 'blue',
          },
          {
            label: 'Absent Logs',
            value: String(a),
            subLeft: `${roundPaise(a + h * 0.5)} unpaid units`,
            subRight: 'Deductible days',
            tone: 'red',
          },
        ];
      }

      case 'customer_outstanding': {
        const totInv = roundPaise(customerOutstandingRows.reduce((s, r) => s + r.invoiced, 0));
        const totDue = roundPaise(customerOutstandingRows.reduce((s, r) => s + r.due, 0));
        const totAdv = roundPaise(
          customerOutstandingRows.reduce((s, r) => s + r.unusedAdvance, 0)
        );
        const net = roundPaise(totDue - totAdv);
        return [
          {
            label: 'Total Receivables Due',
            value: formatReportINR(totDue),
            subLeft: `${customerOutstandingRows.filter((r) => r.due > 0).length} customers due`,
            subRight: `Billed ${formatCompactINR(totInv)}`,
            tone: 'amber',
          },
          {
            label: 'Unused Customer Advances',
            value: formatReportINR(totAdv),
            subLeft: 'Liability until applied',
            subRight: `${customerOutstandingRows.filter((r) => r.unusedAdvance > 0).length} with credit`,
            tone: 'blue',
          },
          {
            label: 'Net Receivable Position',
            value: formatReportINR(net),
            subLeft: 'Receivables less advances',
            subRight: net >= 0 ? 'Net collectible' : 'Net advance held',
            tone: net >= 0 ? 'green' : 'navy',
          },
          {
            label: 'Customers Listed',
            value: String(customerOutstandingRows.length),
            subLeft: activeRangeLabel,
            subRight: 'Verified ledgers',
            tone: 'navy',
          },
        ];
      }

      case 'customer_payments': {
        const direct = roundPaise(
          customerPaymentRows
            .filter((r) => r.entryType === 'Direct Receipt')
            .reduce((s, r) => s + r.amount, 0)
        );
        const adj = roundPaise(
          customerPaymentRows
            .filter((r) => r.entryType === 'Advance Adjustment')
            .reduce((s, r) => s + r.amount, 0)
        );
        const advNet = roundPaise(
          customerPaymentRows
            .filter((r) => r.entryType === 'Advance Deposit' || r.entryType === 'Advance Refund')
            .reduce((s, r) => s + r.cashImpact, 0)
        );
        const cashCollected = roundPaise(direct + advNet);
        return [
          {
            label: 'Direct Invoice Receipts',
            value: formatReportINR(direct),
            subLeft: 'Cash / UPI / Bank',
            subRight: `${customerPaymentRows.filter((r) => r.entryType === 'Direct Receipt').length} receipts`,
            tone: 'green',
          },
          {
            label: 'Advance Adjustments',
            value: formatReportINR(adj),
            subLeft: 'Applied to invoices',
            subRight: 'Non-cash credit',
            tone: 'blue',
          },
          {
            label: 'Net Advance Cashflow',
            value: formatReportINR(advNet),
            subLeft: 'Deposits less refunds',
            subRight: 'Unapplied funds',
            tone: 'amber',
          },
          {
            label: 'Net Cash Collected',
            value: formatReportINR(cashCollected),
            subLeft: `${customerPaymentRows.length} total entries`,
            subRight: 'Excludes double-count',
            tone: 'navy',
          },
        ];
      }

      case 'supplier_outstanding': {
        const totBilled = roundPaise(supplierOutstandingRows.reduce((s, r) => s + r.billed, 0));
        const totDue = roundPaise(supplierOutstandingRows.reduce((s, r) => s + r.due, 0));
        const totAdv = roundPaise(
          supplierOutstandingRows.reduce((s, r) => s + r.unusedAdvance, 0)
        );
        const net = roundPaise(totDue - totAdv);
        return [
          {
            label: 'Total Payables Due',
            value: formatReportINR(totDue),
            subLeft: `${supplierOutstandingRows.filter((r) => r.due > 0).length} suppliers due`,
            subRight: `Billed ${formatCompactINR(totBilled)}`,
            tone: 'red',
          },
          {
            label: 'Supplier Prepaid Advances',
            value: formatReportINR(totAdv),
            subLeft: 'Prepaid asset',
            subRight: `${supplierOutstandingRows.filter((r) => r.unusedAdvance > 0).length} with credit`,
            tone: 'green',
          },
          {
            label: 'Net Payable Position',
            value: formatReportINR(net),
            subLeft: 'Payables less prepaids',
            subRight: net >= 0 ? 'Net payable' : 'Net prepaid',
            tone: 'amber',
          },
          {
            label: 'Suppliers Listed',
            value: String(supplierOutstandingRows.length),
            subLeft: activeRangeLabel,
            subRight: 'Verified ledgers',
            tone: 'navy',
          },
        ];
      }

      case 'supplier_payments': {
        const direct = roundPaise(
          supplierPaymentRows
            .filter((r) => r.entryType === 'Direct Payment')
            .reduce((s, r) => s + r.amount, 0)
        );
        const adj = roundPaise(
          supplierPaymentRows
            .filter((r) => r.entryType === 'Advance Adjustment')
            .reduce((s, r) => s + r.amount, 0)
        );
        const advNet = roundPaise(
          supplierPaymentRows
            .filter((r) => r.entryType === 'Prepaid Advance' || r.entryType === 'Advance Refund')
            .reduce((s, r) => s + r.cashOutflow, 0)
        );
        const cashOut = roundPaise(direct + advNet);
        return [
          {
            label: 'Direct Bill Payments',
            value: formatReportINR(direct),
            subLeft: 'Cash / UPI / Bank',
            subRight: `${supplierPaymentRows.filter((r) => r.entryType === 'Direct Payment').length} payouts`,
            tone: 'navy',
          },
          {
            label: 'Advance Adjustments',
            value: formatReportINR(adj),
            subLeft: 'Applied to supplier bills',
            subRight: 'Prepaid utilization',
            tone: 'green',
          },
          {
            label: 'Net Prepaid Cashflow',
            value: formatReportINR(advNet),
            subLeft: 'Advances less refunds',
            subRight: 'Supplier deposits',
            tone: 'amber',
          },
          {
            label: 'Net Cash Disbursed',
            value: formatReportINR(cashOut),
            subLeft: `${supplierPaymentRows.length} total entries`,
            subRight: 'Excludes double-count',
            tone: 'red',
          },
        ];
      }

      case 'employee_loans': {
        const issued = roundPaise(employeeLoanRows.reduce((s, r) => s + r.loan.amount, 0));
        const repaid = roundPaise(employeeLoanRows.reduce((s, r) => s + r.repaid, 0));
        const out = roundPaise(employeeLoanRows.reduce((s, r) => s + r.outstanding, 0));
        const monthly = roundPaise(
          employeeLoanRows
            .filter((r) => r.outstanding > 0)
            .reduce((s, r) => s + Math.min(r.loan.monthlyDeduction, r.outstanding), 0)
        );
        return [
          {
            label: 'Outstanding Loan Balance',
            value: formatReportINR(out),
            subLeft: `${employeeLoanRows.filter((r) => r.outstanding > 0).length} active loans`,
            subRight: 'Staff receivable',
            tone: 'amber',
          },
          {
            label: 'Total Issued',
            value: formatReportINR(issued),
            subLeft: `${employeeLoanRows.length} records`,
            subRight: activeRangeLabel,
            tone: 'navy',
          },
          {
            label: 'Total Repaid',
            value: formatReportINR(repaid),
            subLeft: 'Payroll & direct',
            subRight: issued > 0 ? `${Math.round((repaid / issued) * 100)}% recovered` : '0%',
            tone: 'green',
          },
          {
            label: 'Monthly Payroll Recovery',
            value: formatReportINR(monthly),
            subLeft: 'Scheduled next cycle',
            subRight: 'Active loans only',
            tone: 'blue',
          },
        ];
      }

      case 'customer_advances': {
        const total = roundPaise(customerAdvanceRows.reduce((s, r) => s + r.adv.amount, 0));
        const applied = roundPaise(customerAdvanceRows.reduce((s, r) => s + r.applied, 0));
        const refunded = roundPaise(customerAdvanceRows.reduce((s, r) => s + r.refunded, 0));
        const avail = roundPaise(customerAdvanceRows.reduce((s, r) => s + r.available, 0));
        return [
          {
            label: 'Available Liability Balance',
            value: formatReportINR(avail),
            subLeft: `${customerAdvanceRows.filter((r) => r.available > 0).length} open advances`,
            subRight: 'Liability until applied',
            tone: 'blue',
          },
          {
            label: 'Total Advance Deposits',
            value: formatReportINR(total),
            subLeft: `${customerAdvanceRows.length} records`,
            subRight: activeRangeLabel,
            tone: 'navy',
          },
          {
            label: 'Applied to Invoices',
            value: formatReportINR(applied),
            subLeft: total > 0 ? `${Math.round((applied / total) * 100)}% utilized` : '0%',
            subRight: 'Settled against bills',
            tone: 'green',
          },
          {
            label: 'Refunded to Customers',
            value: formatReportINR(refunded),
            subLeft: 'Returned deposits',
            subRight: 'Direct payouts',
            tone: 'amber',
          },
        ];
      }

      case 'supplier_advances': {
        const total = roundPaise(supplierAdvanceRows.reduce((s, r) => s + r.adv.amount, 0));
        const applied = roundPaise(supplierAdvanceRows.reduce((s, r) => s + r.applied, 0));
        const refunded = roundPaise(supplierAdvanceRows.reduce((s, r) => s + r.refunded, 0));
        const avail = roundPaise(supplierAdvanceRows.reduce((s, r) => s + r.available, 0));
        return [
          {
            label: 'Available Prepaid Asset',
            value: formatReportINR(avail),
            subLeft: `${supplierAdvanceRows.filter((r) => r.available > 0).length} open prepaids`,
            subRight: 'Prepaid asset',
            tone: 'green',
          },
          {
            label: 'Total Paid in Advance',
            value: formatReportINR(total),
            subLeft: `${supplierAdvanceRows.length} records`,
            subRight: activeRangeLabel,
            tone: 'navy',
          },
          {
            label: 'Applied to Supplier Bills',
            value: formatReportINR(applied),
            subLeft: total > 0 ? `${Math.round((applied / total) * 100)}% utilized` : '0%',
            subRight: 'Adjusted vs purchases',
            tone: 'blue',
          },
          {
            label: 'Refunded by Suppliers',
            value: formatReportINR(refunded),
            subLeft: 'Returned prepaids',
            subRight: 'Direct receipts',
            tone: 'amber',
          },
        ];
      }

      case 'advance_settlements': {
        const appliedTot = roundPaise(
          settlementHistoryRows
            .filter((r) => r.category === 'Advance Applied')
            .reduce((s, r) => s + r.amount, 0)
        );
        const refundTot = roundPaise(
          settlementHistoryRows
            .filter((r) => r.category === 'Advance Refund')
            .reduce((s, r) => s + r.amount, 0)
        );
        const loanRepTot = roundPaise(
          settlementHistoryRows
            .filter((r) => r.category === 'Loan Repayment')
            .reduce((s, r) => s + r.amount, 0)
        );
        const totalSettled = roundPaise(appliedTot + refundTot + loanRepTot);
        return [
          {
            label: 'Total Settlement Volume',
            value: formatReportINR(totalSettled),
            subLeft: `${settlementHistoryRows.length} settlement events`,
            subRight: activeRangeLabel,
            tone: 'navy',
          },
          {
            label: 'Advances Applied',
            value: formatReportINR(appliedTot),
            subLeft: 'Invoices & bills adjusted',
            subRight: 'Party adjustments',
            tone: 'blue',
          },
          {
            label: 'Advance Refunds',
            value: formatReportINR(refundTot),
            subLeft: 'Customer & supplier refunds',
            subRight: 'Cash/bank refunds',
            tone: 'amber',
          },
          {
            label: 'Loan Repayments',
            value: formatReportINR(loanRepTot),
            subLeft: 'Payroll & direct recovery',
            subRight: 'Employee loans',
            tone: 'green',
          },
        ];
      }
    }
  }, [
    activeReportId,
    activeRangeLabel,
    incomeRows,
    incomeTotals,
    expenseRows,
    expenseTotals,
    profitLossData,
    payrollRows,
    payrollTotals,
    employeeDirectoryRows,
    attendanceSummaryRows,
    attendanceDetailRows,
    customerOutstandingRows,
    customerPaymentRows,
    supplierOutstandingRows,
    supplierPaymentRows,
    employeeLoanRows,
    customerAdvanceRows,
    supplierAdvanceRows,
    settlementHistoryRows,
  ]);

  // ==================== CSV EXPORT (EXACT MATCH WITH PREVIEW) ====================
  const activeRowCount = useMemo(() => {
    switch (activeReportId) {
      case 'income_summary':
        return incomeRows.length;
      case 'expense_summary':
        return expenseRows.length;
      case 'profit_loss':
        return 1; // Always exportable statement
      case 'payroll_summary':
        return monthlyPayrollSummaryRows.length;
      case 'employee_salary_details':
      case 'payroll_payment_status':
        return payrollRows.length;
      case 'employee_directory':
        return employeeDirectoryRows.length;
      case 'attendance_summary':
        return attendanceSummaryRows.length;
      case 'employee_attendance':
        return attendanceDetailRows.length;
      case 'customer_outstanding':
        return customerOutstandingRows.length;
      case 'customer_payments':
        return customerPaymentRows.length;
      case 'supplier_outstanding':
        return supplierOutstandingRows.length;
      case 'supplier_payments':
        return supplierPaymentRows.length;
      case 'employee_loans':
        return employeeLoanRows.length;
      case 'customer_advances':
        return customerAdvanceRows.length;
      case 'supplier_advances':
        return supplierAdvanceRows.length;
      case 'advance_settlements':
        return settlementHistoryRows.length;
    }
  }, [
    activeReportId,
    incomeRows.length,
    expenseRows.length,
    monthlyPayrollSummaryRows.length,
    payrollRows.length,
    employeeDirectoryRows.length,
    attendanceSummaryRows.length,
    attendanceDetailRows.length,
    customerOutstandingRows.length,
    customerPaymentRows.length,
    supplierOutstandingRows.length,
    supplierPaymentRows.length,
    employeeLoanRows.length,
    customerAdvanceRows.length,
    supplierAdvanceRows.length,
    settlementHistoryRows.length,
  ]);

  const handleExportCSV = () => {
    const today = getTodayISO();
    const slug = activeReportId.replace(/_/g, '-');
    const filename = `paytamil-${slug}-${today}.csv`;

    switch (activeReportId) {
      case 'income_summary':
        downloadCSV(
          filename,
          [
            'Reference',
            'Date',
            'Customer',
            'Classification',
            'Category',
            'Description',
            'Amount (INR)',
            'Received (INR)',
            'Balance Due (INR)',
            'Status',
          ],
          [
            ...incomeRows.map((t) => [
              t.id,
              t.date,
              t.customerName,
              t.categoryGroup,
              t.categoryName,
              t.description,
              roundPaise(t.amount),
              roundPaise(getIncomeReceived(t)),
              roundPaise(getIncomeBalance(t)),
              getIncomeStatus(t),
            ]),
            [
              'TOTAL',
              '',
              `${incomeRows.length} invoices`,
              '',
              '',
              '',
              incomeTotals.total,
              incomeTotals.received,
              incomeTotals.balance,
              '',
            ],
          ]
        );
        return;

      case 'expense_summary':
        downloadCSV(
          filename,
          [
            'Reference',
            'Date',
            'Supplier',
            'Classification',
            'Category',
            'Description',
            'Amount (INR)',
            'Paid (INR)',
            'Balance Due (INR)',
            'Status',
          ],
          [
            ...expenseRows.map((t) => [
              t.id,
              t.date,
              t.supplierName,
              t.categoryGroup,
              t.categoryName,
              t.description,
              roundPaise(t.amount),
              roundPaise(getExpensePaid(t)),
              roundPaise(getExpenseBalance(t)),
              getExpenseStatus(t),
            ]),
            [
              'TOTAL',
              '',
              `${expenseRows.length} bills`,
              '',
              '',
              '',
              expenseTotals.total,
              expenseTotals.paid,
              expenseTotals.balance,
              '',
            ],
          ]
        );
        return;

      case 'profit_loss': {
        const rows: (string | number)[][] = [];
        profitLossData.incomeBreakdown.forEach((b) =>
          rows.push(['Earned Income', b.group, b.category, b.count, b.amount])
        );
        rows.push(['Subtotal', 'Income', 'Product Income', '', profitLossData.productIncome]);
        rows.push(['Subtotal', 'Income', 'Service Income', '', profitLossData.serviceIncome]);
        rows.push(['Total Income', '', 'Total Earned Income', '', profitLossData.earnedIncome]);
        profitLossData.expenseBreakdown.forEach((b) =>
          rows.push(['Business Expense', b.group, b.category, b.count, b.amount])
        );
        rows.push(['Subtotal', 'Expense', 'Supplier Purchases', '', profitLossData.supplierPurchase]);
        rows.push(['Subtotal', 'Expense', 'Operating Expenses', '', profitLossData.operatingExpense]);
        rows.push(['Total Expenses', '', 'Total Business Expenses', '', profitLossData.totalExpenses]);
        rows.push(['Surplus', '', 'Gross Surplus (Before Payroll)', '', profitLossData.grossSurplus]);
        rows.push([
          'Payroll',
          'Staff Cost',
          'Paid Staff Payroll',
          profitLossData.payrollCount,
          profitLossData.paidPayroll,
        ]);
        rows.push(['Net Result', '', 'Net Business Surplus', '', profitLossData.netSurplus]);
        rows.push([
          'Memo',
          'Unpaid Liability',
          'Unpaid Generated Payroll (Not in Cash Surplus)',
          '',
          profitLossData.unpaidPayrollMemo,
        ]);
        downloadCSV(
          filename,
          ['Section', 'Classification', 'Line Item', 'Count', 'Amount (INR)'],
          rows
        );
        return;
      }

      case 'payroll_summary':
        downloadCSV(
          filename,
          [
            'Month',
            'Staff Count',
            'Gross Salary (INR)',
            'Att./Other Ded. (INR)',
            'Loan Ded. (INR)',
            'Net Payable (INR)',
            'Paid (INR)',
            'Pending Balance (INR)',
            'Settled Staff',
          ],
          [
            ...monthlyPayrollSummaryRows.map((m) => [
              formatMonthLabel(m.month),
              m.employees,
              m.gross,
              m.attOtherDed,
              m.loanDed,
              m.netSalary,
              m.paid,
              m.balance,
              `${m.paidCount}/${m.employees}`,
            ]),
            [
              'TOTAL',
              payrollRows.length,
              payrollTotals.gross,
              payrollTotals.attOtherDed,
              payrollTotals.loanDed,
              payrollTotals.netSalary,
              payrollTotals.paid,
              payrollTotals.balance,
              `${payrollTotals.paidEntries}/${payrollRows.length}`,
            ],
          ]
        );
        return;

      case 'employee_salary_details':
        downloadCSV(
          filename,
          [
            'Payroll ID',
            'Month',
            'Employee ID',
            'Employee Name',
            'Department',
            'Present',
            'Half-Day',
            'Leave',
            'Absent',
            'Basic Salary (INR)',
            'Allowances (INR)',
            'Gross Salary (INR)',
            'Att. Deduction (INR)',
            'Other Deduction (INR)',
            'Loan Deduction (INR)',
            'Net Salary (INR)',
            'Paid (INR)',
            'Balance (INR)',
            'Status',
          ],
          [
            ...payrollRows.map((p) => [
              p.id,
              p.month,
              p.employeeId,
              p.employeeName,
              p.department,
              p.presentDays,
              p.halfDays,
              p.leaveDays,
              p.absentDays,
              roundPaise(p.basicSalary),
              roundPaise(p.allowances),
              roundPaise(p.basicSalary + p.allowances),
              roundPaise(p.attendanceDeduction),
              roundPaise(p.otherDeductions),
              roundPaise(p.loanDeduction),
              roundPaise(p.netSalary),
              roundPaise(getPayrollPaid(p)),
              roundPaise(getPayrollBalance(p)),
              getPayrollStatus(p),
            ]),
            [
              'TOTAL',
              '',
              '',
              `${payrollRows.length} records`,
              '',
              '',
              '',
              '',
              '',
              roundPaise(payrollRows.reduce((s, p) => s + p.basicSalary, 0)),
              roundPaise(payrollRows.reduce((s, p) => s + p.allowances, 0)),
              payrollTotals.gross,
              roundPaise(payrollRows.reduce((s, p) => s + p.attendanceDeduction, 0)),
              roundPaise(payrollRows.reduce((s, p) => s + p.otherDeductions, 0)),
              payrollTotals.loanDed,
              payrollTotals.netSalary,
              payrollTotals.paid,
              payrollTotals.balance,
              '',
            ],
          ]
        );
        return;

      case 'payroll_payment_status':
        downloadCSV(
          filename,
          [
            'Payroll ID',
            'Month',
            'Employee',
            'Department',
            'Net Salary (INR)',
            'Paid Amount (INR)',
            'Pending Balance (INR)',
            'Payments Count',
            'Latest Payment Method',
            'Latest Reference',
            'Status',
          ],
          [
            ...payrollRows.map((p) => {
              const latest = p.payments[p.payments.length - 1];
              return [
                p.id,
                formatMonthLabel(p.month),
                p.employeeName,
                p.department,
                roundPaise(p.netSalary),
                roundPaise(getPayrollPaid(p)),
                roundPaise(getPayrollBalance(p)),
                p.payments.length,
                latest?.method ?? '—',
                latest?.referenceNumber ?? '—',
                getPayrollStatus(p),
              ];
            }),
            [
              'TOTAL',
              '',
              `${payrollRows.length} entries`,
              '',
              payrollTotals.netSalary,
              payrollTotals.paid,
              payrollTotals.balance,
              '',
              '',
              '',
              '',
            ],
          ]
        );
        return;

      case 'employee_directory':
        downloadCSV(
          filename,
          [
            'Employee ID',
            'Name',
            'Department',
            'Designation',
            'Joining Date',
            'Phone',
            'Basic Salary (INR)',
            'Allowances (INR)',
            'Monthly Gross (INR)',
            'Active Loan Balance (INR)',
            'Status',
          ],
          [
            ...employeeDirectoryRows.map(({ emp, gross, loanBal }) => [
              emp.id,
              emp.name,
              emp.department,
              emp.designation,
              emp.joiningDate,
              emp.phone,
              roundPaise(emp.basicSalary),
              roundPaise(emp.allowances),
              gross,
              loanBal,
              emp.status,
            ]),
            [
              'TOTAL',
              `${employeeDirectoryRows.length} staff`,
              '',
              '',
              '',
              '',
              roundPaise(employeeDirectoryRows.reduce((s, r) => s + r.emp.basicSalary, 0)),
              roundPaise(employeeDirectoryRows.reduce((s, r) => s + r.emp.allowances, 0)),
              roundPaise(employeeDirectoryRows.reduce((s, r) => s + r.gross, 0)),
              roundPaise(employeeDirectoryRows.reduce((s, r) => s + r.loanBal, 0)),
              '',
            ],
          ]
        );
        return;

      case 'attendance_summary':
        downloadCSV(
          filename,
          [
            'Employee ID',
            'Employee Name',
            'Department',
            'Present',
            'Half-Day',
            'Leave (Paid)',
            'Absent',
            'Recorded Days',
            'Paid Days',
            'Unpaid Units',
            'Attendance Rate (%)',
          ],
          [
            ...attendanceSummaryRows.map((r) => [
              r.emp.id,
              r.emp.name,
              r.emp.department,
              r.present,
              r.halfDay,
              r.leave,
              r.absent,
              r.recorded,
              r.paidDays,
              r.unpaidUnits,
              r.attendanceRate,
            ]),
            [
              'TOTAL',
              `${attendanceSummaryRows.length} staff`,
              '',
              attendanceSummaryRows.reduce((s, r) => s + r.present, 0),
              attendanceSummaryRows.reduce((s, r) => s + r.halfDay, 0),
              attendanceSummaryRows.reduce((s, r) => s + r.leave, 0),
              attendanceSummaryRows.reduce((s, r) => s + r.absent, 0),
              attendanceSummaryRows.reduce((s, r) => s + r.recorded, 0),
              roundPaise(attendanceSummaryRows.reduce((s, r) => s + r.paidDays, 0)),
              roundPaise(attendanceSummaryRows.reduce((s, r) => s + r.unpaidUnits, 0)),
              '',
            ],
          ]
        );
        return;

      case 'employee_attendance':
        downloadCSV(
          filename,
          ['Date', 'Employee ID', 'Employee Name', 'Department', 'Designation', 'Status', 'Note'],
          attendanceDetailRows.map(({ rec, emp }) => [
            rec.date,
            emp!.id,
            emp!.name,
            emp!.department,
            emp!.designation,
            rec.status,
            rec.note ?? '',
          ])
        );
        return;

      case 'customer_outstanding':
        downloadCSV(
          filename,
          [
            'Customer ID',
            'Customer Name',
            'Phone',
            'Invoices',
            'Open Invoices',
            'Total Billed (INR)',
            'Settled (INR)',
            'Receivables Due (INR)',
            'Unused Advance (INR)',
            'Net Position (INR)',
          ],
          [
            ...customerOutstandingRows.map((r) => [
              r.customer.id,
              r.customer.name,
              r.customer.phone || '—',
              r.invoiceCount,
              r.openInvoices,
              r.invoiced,
              r.settled,
              r.due,
              r.unusedAdvance,
              r.netPosition,
            ]),
            [
              'TOTAL',
              `${customerOutstandingRows.length} customers`,
              '',
              customerOutstandingRows.reduce((s, r) => s + r.invoiceCount, 0),
              customerOutstandingRows.reduce((s, r) => s + r.openInvoices, 0),
              roundPaise(customerOutstandingRows.reduce((s, r) => s + r.invoiced, 0)),
              roundPaise(customerOutstandingRows.reduce((s, r) => s + r.settled, 0)),
              roundPaise(customerOutstandingRows.reduce((s, r) => s + r.due, 0)),
              roundPaise(customerOutstandingRows.reduce((s, r) => s + r.unusedAdvance, 0)),
              roundPaise(customerOutstandingRows.reduce((s, r) => s + r.netPosition, 0)),
            ],
          ]
        );
        return;

      case 'customer_payments':
        downloadCSV(
          filename,
          ['Date', 'Customer', 'Reference ID', 'Entry Type', 'Method', 'Details', 'Amount (INR)', 'Cash Impact (INR)'],
          [
            ...customerPaymentRows.map((r) => [
              r.date,
              r.customerName,
              r.refId,
              r.entryType,
              r.method,
              r.detail,
              r.amount,
              r.cashImpact,
            ]),
            [
              'TOTAL',
              `${customerPaymentRows.length} entries`,
              '',
              '',
              '',
              'Cash impact excludes non-cash advance adjustments',
              roundPaise(customerPaymentRows.reduce((s, r) => s + r.amount, 0)),
              roundPaise(customerPaymentRows.reduce((s, r) => s + r.cashImpact, 0)),
            ],
          ]
        );
        return;

      case 'supplier_outstanding':
        downloadCSV(
          filename,
          [
            'Supplier ID',
            'Supplier Name',
            'Phone',
            'Bills',
            'Open Bills',
            'Total Billed (INR)',
            'Paid (INR)',
            'Payables Due (INR)',
            'Prepaid Advance (INR)',
            'Net Payable (INR)',
          ],
          [
            ...supplierOutstandingRows.map((r) => [
              r.supplier.id,
              r.supplier.name,
              r.supplier.phone || '—',
              r.billCount,
              r.openBills,
              r.billed,
              r.paid,
              r.due,
              r.unusedAdvance,
              r.netPayable,
            ]),
            [
              'TOTAL',
              `${supplierOutstandingRows.length} suppliers`,
              '',
              supplierOutstandingRows.reduce((s, r) => s + r.billCount, 0),
              supplierOutstandingRows.reduce((s, r) => s + r.openBills, 0),
              roundPaise(supplierOutstandingRows.reduce((s, r) => s + r.billed, 0)),
              roundPaise(supplierOutstandingRows.reduce((s, r) => s + r.paid, 0)),
              roundPaise(supplierOutstandingRows.reduce((s, r) => s + r.due, 0)),
              roundPaise(supplierOutstandingRows.reduce((s, r) => s + r.unusedAdvance, 0)),
              roundPaise(supplierOutstandingRows.reduce((s, r) => s + r.netPayable, 0)),
            ],
          ]
        );
        return;

      case 'supplier_payments':
        downloadCSV(
          filename,
          ['Date', 'Supplier', 'Reference ID', 'Entry Type', 'Method', 'Details', 'Amount (INR)', 'Cash Outflow (INR)'],
          [
            ...supplierPaymentRows.map((r) => [
              r.date,
              r.supplierName,
              r.refId,
              r.entryType,
              r.method,
              r.detail,
              r.amount,
              r.cashOutflow,
            ]),
            [
              'TOTAL',
              `${supplierPaymentRows.length} entries`,
              '',
              '',
              '',
              'Cash outflow excludes non-cash advance adjustments',
              roundPaise(supplierPaymentRows.reduce((s, r) => s + r.amount, 0)),
              roundPaise(supplierPaymentRows.reduce((s, r) => s + r.cashOutflow, 0)),
            ],
          ]
        );
        return;

      case 'employee_loans':
        downloadCSV(
          filename,
          [
            'Loan ID',
            'Date',
            'Employee',
            'Department',
            'Loan Type',
            'Method',
            'Issued (INR)',
            'Monthly Deduction (INR)',
            'Repaid (INR)',
            'Outstanding (INR)',
            'Status',
          ],
          [
            ...employeeLoanRows.map((r) => [
              r.loan.id,
              r.loan.date,
              r.loan.employeeName,
              r.department,
              r.loan.loanType,
              r.loan.method,
              roundPaise(r.loan.amount),
              roundPaise(r.loan.monthlyDeduction),
              r.repaid,
              r.outstanding,
              r.status,
            ]),
            [
              'TOTAL',
              '',
              `${employeeLoanRows.length} records`,
              '',
              '',
              '',
              roundPaise(employeeLoanRows.reduce((s, r) => s + r.loan.amount, 0)),
              roundPaise(employeeLoanRows.reduce((s, r) => s + r.loan.monthlyDeduction, 0)),
              roundPaise(employeeLoanRows.reduce((s, r) => s + r.repaid, 0)),
              roundPaise(employeeLoanRows.reduce((s, r) => s + r.outstanding, 0)),
              '',
            ],
          ]
        );
        return;

      case 'customer_advances':
        downloadCSV(
          filename,
          [
            'Advance ID',
            'Date',
            'Customer',
            'Method',
            'Reference',
            'Deposit Amount (INR)',
            'Applied (INR)',
            'Refunded (INR)',
            'Available Liability (INR)',
            'Status',
          ],
          [
            ...customerAdvanceRows.map((r) => [
              r.adv.id,
              r.adv.date,
              r.adv.partyName,
              r.adv.method,
              r.adv.referenceNumber ?? '',
              roundPaise(r.adv.amount),
              r.applied,
              r.refunded,
              r.available,
              r.status,
            ]),
            [
              'TOTAL',
              '',
              `${customerAdvanceRows.length} advances`,
              '',
              '',
              roundPaise(customerAdvanceRows.reduce((s, r) => s + r.adv.amount, 0)),
              roundPaise(customerAdvanceRows.reduce((s, r) => s + r.applied, 0)),
              roundPaise(customerAdvanceRows.reduce((s, r) => s + r.refunded, 0)),
              roundPaise(customerAdvanceRows.reduce((s, r) => s + r.available, 0)),
              '',
            ],
          ]
        );
        return;

      case 'supplier_advances':
        downloadCSV(
          filename,
          [
            'Advance ID',
            'Date',
            'Supplier',
            'Method',
            'Reference',
            'Prepaid Amount (INR)',
            'Applied (INR)',
            'Refunded (INR)',
            'Available Prepaid Asset (INR)',
            'Status',
          ],
          [
            ...supplierAdvanceRows.map((r) => [
              r.adv.id,
              r.adv.date,
              r.adv.partyName,
              r.adv.method,
              r.adv.referenceNumber ?? '',
              roundPaise(r.adv.amount),
              r.applied,
              r.refunded,
              r.available,
              r.status,
            ]),
            [
              'TOTAL',
              '',
              `${supplierAdvanceRows.length} advances`,
              '',
              '',
              roundPaise(supplierAdvanceRows.reduce((s, r) => s + r.adv.amount, 0)),
              roundPaise(supplierAdvanceRows.reduce((s, r) => s + r.applied, 0)),
              roundPaise(supplierAdvanceRows.reduce((s, r) => s + r.refunded, 0)),
              roundPaise(supplierAdvanceRows.reduce((s, r) => s + r.available, 0)),
              '',
            ],
          ]
        );
        return;

      case 'advance_settlements':
        downloadCSV(
          filename,
          [
            'Date',
            'Settlement Type',
            'Party Type',
            'Party / Employee',
            'Source ID',
            'Applied To / Ref',
            'Method / Source',
            'Notes',
            'Amount (INR)',
          ],
          [
            ...settlementHistoryRows.map((r) => [
              r.date,
              r.category,
              r.partyKind,
              r.partyName,
              r.sourceId,
              r.targetRef,
              r.methodOrSource,
              r.note,
              r.amount,
            ]),
            [
              'TOTAL',
              `${settlementHistoryRows.length} events`,
              '',
              '',
              '',
              '',
              '',
              '',
              roundPaise(settlementHistoryRows.reduce((s, r) => s + r.amount, 0)),
            ],
          ]
        );
        return;
    }
  };

  const renderEmptyRow = (colSpan: number, message: string) => (
    <tr>
      <td colSpan={colSpan} className="py-10 px-4 text-center">
        <div className="max-w-sm mx-auto space-y-2">
          <div className="w-9 h-9 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] mx-auto flex items-center justify-center text-[#94A3B8]">
            <FileSpreadsheet className="w-4.5 h-4.5" />
          </div>
          <p className="text-[12.5px] font-medium text-[#64748B]">{message}</p>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetActiveFilters}
              className="mt-1 h-8 px-3 text-[12px] font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-[6px] inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      </td>
    </tr>
  );

  const renderKpiIcon = (idx: number) => {
    if (idx === 0) return <IndianRupee className="w-4 h-4" />;
    if (idx === 1) return <TrendingUp className="w-4 h-4" />;
    if (idx === 2) return <Layers className="w-4 h-4" />;
    return <Wallet className="w-4 h-4" />;
  };

  return (
    <div className="space-y-4">
      {/* ==================== HEADER STRIP ==================== */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 no-print">
        <div className="space-y-0.5">
          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#172033]">
            Reports
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#64748B]">
            <span>{activeReport.categoryLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-[#2563EB]">{activeReport.title}</span>
            <span aria-hidden="true">·</span>
            <span className="font-num">{activeRangeLabel}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetActiveFilters}
              className="h-9 px-3 text-[12px] font-medium text-[#64748B] hover:text-[#172033] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-[7px] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters ({activeFilterCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3.5 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5 text-[#64748B]" />
            <span>Print / PDF</span>
          </button>
          <button
            type="button"
            disabled={activeRowCount === 0}
            onClick={handleExportCSV}
            className="h-9 px-3.5 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed rounded-[7px] shadow-[0_1px_2px_rgba(37,99,235,0.2)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {/* ==================== MAIN TWO-COLUMN LAYOUT ==================== */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* ==================== LEFT REPORT NAVIGATION PANEL ==================== */}
        <aside
          aria-label="Report directory"
          className="w-full lg:w-[252px] xl:w-[264px] shrink-0 lg:sticky lg:top-[76px] no-print"
        >
          <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-3 lg:max-h-[calc(100vh-96px)] lg:overflow-y-auto">
            <div className="relative mb-2.5">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                placeholder="Search reports..."
                aria-label="Search report directory"
                className="w-full h-8 pl-8 pr-7 text-[12px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10"
              />
              {reportSearch && (
                <button
                  type="button"
                  onClick={() => setReportSearch('')}
                  aria-label="Clear report search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#172033]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {groupedCatalog.length === 0 ? (
              <div className="py-6 px-2 text-center text-[12px] text-[#64748B]">
                <p>No reports match &ldquo;{reportSearch}&rdquo;.</p>
                <button
                  type="button"
                  onClick={() => setReportSearch('')}
                  className="mt-1.5 text-[#2563EB] font-medium hover:underline"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <nav aria-label="Report categories">
                {groupedCatalog.map((group, groupIdx) => (
                  <div
                    key={group.id}
                    className={
                      groupIdx > 0 ? 'mt-3 pt-3 border-t border-[#E2E8F0]' : 'pt-0.5'
                    }
                  >
                    <div className="px-2.5 pb-1.5 text-[12px] font-semibold text-[#64748B]">
                      {group.label}
                    </div>
                    <ul className="space-y-0.5">
                      {group.items.map((rep) => {
                        const isSelected = rep.id === activeReportId;
                        return (
                          <li key={rep.id}>
                            <button
                              type="button"
                              aria-current={isSelected ? 'page' : undefined}
                              onClick={() => setActiveReportId(rep.id)}
                              className={`w-full text-left px-3 py-2 rounded-[7px] text-[13px] leading-snug transition-colors ${
                                isSelected
                                  ? 'bg-[#2563EB] text-white font-medium shadow-[0_1px_2px_rgba(37,99,235,0.2)]'
                                  : 'text-[#172033] hover:bg-[#F1F5F9]'
                              }`}
                            >
                              {rep.title}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </nav>
            )}
          </div>
        </aside>

        {/* ==================== RIGHT REPORT CONTENT & PREVIEW ==================== */}
        <div className="flex-1 min-w-0 w-full space-y-4">
          {/* ==================== REPORT FILTERS TOOLBAR ==================== */}
          <FilterToolbar ariaLabel="Report filters" className="no-print">
        {activeReport.supportsDateRange ? (
          <>
            <FilterSelect<DatePreset>
              value={datePreset}
              onChange={(val) => {
                if (val === 'custom') setDatePreset('custom');
                else applyDatePreset(val);
              }}
              ariaLabel="Date range preset"
              isActive={datePreset !== 'all'}
              options={[
                { value: 'all', label: 'All Time' },
                { value: 'month', label: 'This Month' },
                { value: '3m', label: 'Last 3M' },
                { value: 'fy', label: 'FY' },
                { value: 'custom', label: 'Custom Range' },
              ]}
            />
            <FilterDateRange
              startDate={startDate}
              endDate={endDate}
              onStartChange={(val) => {
                setStartDate(val);
                setDatePreset('custom');
              }}
              onEndChange={(val) => {
                setEndDate(val);
                setDatePreset('custom');
              }}
            />
          </>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-[12px] text-[#64748B] px-1 shrink-0">
            <Clock className="w-3.5 h-3.5 text-[#64748B]" />
            <span>{activeReport.dateHint}</span>
          </div>
        )}

        <FilterSearch
          value={search}
          onChange={setSearch}
          placeholder="Search report rows..."
          ariaLabel="Search report data"
        />

        {showCustomerFilter && (
          <div className="relative w-full sm:w-44 shrink-0">
            <TextAutocomplete
              value={customerFilter}
              options={customerOptions}
              onChange={setCustomerFilter}
              allowCreate={false}
              placeholder="Filter customer..."
              emptyLabel="No matching customers"
              className={FILTER_AUTOCOMPLETE_CLASS}
            />
            {customerFilter && (
              <button
                type="button"
                onClick={() => setCustomerFilter('')}
                aria-label="Clear customer filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] z-10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {showSupplierFilter && (
          <div className="relative w-full sm:w-44 shrink-0">
            <TextAutocomplete
              value={supplierFilter}
              options={supplierOptions}
              onChange={setSupplierFilter}
              allowCreate={false}
              placeholder="Filter supplier..."
              emptyLabel="No matching suppliers"
              className={FILTER_AUTOCOMPLETE_CLASS}
            />
            {supplierFilter && (
              <button
                type="button"
                onClick={() => setSupplierFilter('')}
                aria-label="Clear supplier filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] z-10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {showEmployeeFilter && (
          <div className="relative w-full sm:w-44 shrink-0">
            <TextAutocomplete
              value={employeeFilter}
              options={employeeOptions}
              onChange={setEmployeeFilter}
              allowCreate={false}
              placeholder="Filter employee..."
              emptyLabel="No matching employees"
              className={FILTER_AUTOCOMPLETE_CLASS}
            />
            {employeeFilter && (
              <button
                type="button"
                onClick={() => setEmployeeFilter('')}
                aria-label="Clear employee filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] z-10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {showDepartmentFilter && (
          <div className="relative w-full sm:w-44 shrink-0">
            <TextAutocomplete
              value={departmentFilter}
              options={departmentOptions}
              onChange={setDepartmentFilter}
              allowCreate={false}
              placeholder="Filter department..."
              emptyLabel="No matching departments"
              className={FILTER_AUTOCOMPLETE_CLASS}
            />
            {departmentFilter && (
              <button
                type="button"
                onClick={() => setDepartmentFilter('')}
                aria-label="Clear department filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] z-10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {activeReportId === 'advance_settlements' && (
          <div className="relative w-full sm:w-48 shrink-0">
            <TextAutocomplete
              value={settlementPartyFilter}
              options={allPartyAndStaffOptions}
              onChange={setSettlementPartyFilter}
              allowCreate={false}
              placeholder="Filter party / employee..."
              emptyLabel="No matching party or employee"
              className={FILTER_AUTOCOMPLETE_CLASS}
            />
            {settlementPartyFilter && (
              <button
                type="button"
                onClick={() => setSettlementPartyFilter('')}
                aria-label="Clear party filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] z-10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {activeReportId === 'income_summary' && (
          <FilterSelect<'All' | IncomeCategoryGroup>
            value={incomeGroupFilter}
            onChange={setIncomeGroupFilter}
            ariaLabel="Income classification filter"
            isActive={incomeGroupFilter !== 'All'}
            options={[
              { value: 'All', label: 'All Classifications' },
              { value: 'Product Income', label: 'Product Income' },
              { value: 'Service Income', label: 'Service Income' },
            ]}
          />
        )}

        {activeReportId === 'expense_summary' && (
          <FilterSelect<'All' | ExpenseCategoryGroup>
            value={expenseGroupFilter}
            onChange={setExpenseGroupFilter}
            ariaLabel="Expense classification filter"
            isActive={expenseGroupFilter !== 'All'}
            options={[
              { value: 'All', label: 'All Classifications' },
              { value: 'Supplier Purchase', label: 'Supplier Purchase' },
              { value: 'Operating Expense', label: 'Operating Expense' },
            ]}
          />
        )}

        {showSettlementStatusFilter && (
          <FilterSelect<'All' | SettlementStatus>
            value={settlementStatusFilter}
            onChange={setSettlementStatusFilter}
            ariaLabel="Settlement status filter"
            isActive={settlementStatusFilter !== 'All'}
            options={[
              { value: 'All', label: 'All Statuses' },
              { value: 'Paid', label: 'Paid' },
              { value: 'Partial', label: 'Partial' },
              { value: 'Pending', label: 'Pending' },
            ]}
          />
        )}

        {activeReportId === 'employee_directory' && (
          <FilterSelect<'All' | 'Active' | 'Inactive'>
            value={empStatusFilter}
            onChange={setEmpStatusFilter}
            ariaLabel="Employee status filter"
            isActive={empStatusFilter !== 'All'}
            options={[
              { value: 'All', label: 'All Staff' },
              { value: 'Active', label: 'Active' },
              { value: 'Inactive', label: 'Inactive' },
            ]}
          />
        )}

        {activeReportId === 'employee_attendance' && (
          <FilterSelect<'All' | AttendanceStatus>
            value={attendanceStatusFilter}
            onChange={setAttendanceStatusFilter}
            ariaLabel="Attendance status filter"
            isActive={attendanceStatusFilter !== 'All'}
            options={[
              { value: 'All', label: 'All Attendance' },
              { value: 'Present', label: 'Present' },
              { value: 'Half-day', label: 'Half-day' },
              { value: 'Leave', label: 'Leave' },
              { value: 'Absent', label: 'Absent' },
            ]}
          />
        )}

        {(activeReportId === 'customer_outstanding' ||
          activeReportId === 'supplier_outstanding') && (
          <FilterSelect<'All' | 'Due Only' | 'With Advance'>
            value={balanceViewFilter}
            onChange={setBalanceViewFilter}
            ariaLabel="Balance view filter"
            isActive={balanceViewFilter !== 'All'}
            options={[
              { value: 'All', label: 'All Accounts' },
              { value: 'Due Only', label: 'Due Only' },
              { value: 'With Advance', label: 'With Advance' },
            ]}
          />
        )}

        {activeReportId === 'employee_loans' && (
          <FilterSelect<'All' | 'Salary Advance' | 'Staff Loan'>
            value={loanTypeFilter}
            onChange={setLoanTypeFilter}
            ariaLabel="Loan type filter"
            isActive={loanTypeFilter !== 'All'}
            options={[
              { value: 'All', label: 'All Loan Types' },
              { value: 'Salary Advance', label: 'Salary Advance' },
              { value: 'Staff Loan', label: 'Staff Loan' },
            ]}
          />
        )}

        {(activeReportId === 'employee_loans' ||
          activeReportId === 'customer_advances' ||
          activeReportId === 'supplier_advances') && (
          <FilterSelect<'All' | 'Open' | 'Partial' | 'Settled'>
            value={advanceStatusFilter}
            onChange={setAdvanceStatusFilter}
            ariaLabel="Advance balance status filter"
            isActive={advanceStatusFilter !== 'All'}
            options={[
              { value: 'All', label: 'All Balances' },
              { value: 'Open', label: 'Open' },
              { value: 'Partial', label: 'Partial' },
              { value: 'Settled', label: 'Settled' },
            ]}
          />
        )}

        {(activeReportId === 'customer_payments' ||
          activeReportId === 'supplier_payments') && (
          <FilterSelect<
            'All' | 'Direct' | 'Advance Adjustment' | 'Advance Deposit' | 'Advance Refund'
          >
            value={paymentEntryFilter}
            onChange={setPaymentEntryFilter}
            ariaLabel="Payment entry filter"
            isActive={paymentEntryFilter !== 'All'}
            options={[
              { value: 'All', label: 'All Entries' },
              {
                value: 'Direct',
                label:
                  activeReportId === 'customer_payments'
                    ? 'Direct Receipt'
                    : 'Direct Payment',
              },
              { value: 'Advance Adjustment', label: 'Advance Adjustment' },
              {
                value: 'Advance Deposit',
                label:
                  activeReportId === 'customer_payments'
                    ? 'Advance Deposit'
                    : 'Prepaid Advance',
              },
              { value: 'Advance Refund', label: 'Advance Refund' },
            ]}
          />
        )}

        {activeReportId === 'advance_settlements' && (
          <>
            <FilterSelect<'All' | 'Customer' | 'Supplier' | 'Employee'>
              value={settlementPartyTypeFilter}
              onChange={setSettlementPartyTypeFilter}
              ariaLabel="Settlement party type filter"
              isActive={settlementPartyTypeFilter !== 'All'}
              options={[
                { value: 'All', label: 'All Parties' },
                { value: 'Customer', label: 'Customers' },
                { value: 'Supplier', label: 'Suppliers' },
                { value: 'Employee', label: 'Employees' },
              ]}
            />
            <FilterSelect<
              'All' | 'Advance Applied' | 'Advance Refund' | 'Loan Repayment'
            >
              value={settlementKindFilter}
              onChange={setSettlementKindFilter}
              ariaLabel="Settlement type filter"
              isActive={settlementKindFilter !== 'All'}
              options={[
                { value: 'All', label: 'All Settlement Types' },
                { value: 'Advance Applied', label: 'Advance Applied' },
                { value: 'Advance Refund', label: 'Advance Refund' },
                { value: 'Loan Repayment', label: 'Loan Repayment' },
              ]}
            />
          </>
        )}

        <FilterMeta
          label={`${activeRowCount} ${activeRowCount === 1 ? 'row' : 'rows'}`}
          onReset={activeFilterCount > 0 ? resetActiveFilters : undefined}
        />
      </FilterToolbar>

      {/* ==================== 4 REPORT SUMMARY KPI CARDS ==================== */}
      <section
        aria-label="Report summary metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 no-print"
      >
        {kpiCards.map((card, idx) => {
          const cls = toneClasses(card.tone);
          return (
            <div
              key={card.label}
              className="bg-white rounded-[10px] border border-[#E2E8F0] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12.5px] font-medium text-[#64748B]">
                  {card.label}
                </span>
                <span
                  className={`w-8 h-8 rounded-[7px] flex items-center justify-center shrink-0 ${cls.iconBg}`}
                >
                  {renderKpiIcon(idx)}
                </span>
              </div>
              <div
                className={`text-[24px] font-semibold font-num tracking-[-0.02em] mt-2.5 ${cls.value}`}
              >
                {card.value}
              </div>
              <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
                <span className="text-[#64748B] font-num truncate">{card.subLeft}</span>
                <span className={`font-medium whitespace-nowrap ${cls.accent}`}>
                  {card.subRight}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* ==================== PRINT-READY REPORT PREVIEW SHEET ==================== */}
      <section
        aria-label="Report preview"
        className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden print-full"
      >
        {/* Statement Header (Print/PDF only so table starts directly on screen) */}
        <div className="hidden print:flex px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC]/70 flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11.5px] text-[#64748B]">
              <Building2 className="w-3.5 h-3.5 text-[#172554]" />
              <span className="font-semibold text-[#172033]">
                {state.settings.businessName}
              </span>
              {state.settings.gstin && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-num">GSTIN {state.settings.gstin}</span>
                </>
              )}
            </div>
            <h3 className="text-[16px] font-semibold text-[#172033]">
              {activeReport.title}
            </h3>
          </div>

          <div className="sm:text-right space-y-1 text-[11.5px] text-[#64748B]">
            <div>
              Period:{' '}
              <span className="font-medium font-num text-[#172033]">{activeRangeLabel}</span>
            </div>
            <div>
              Generated:{' '}
              <span className="font-num text-[#172033]">
                {formatIndianDate(getTodayISO(), state.settings.dateFormat)}
              </span>
            </div>
            <div>
              Filters:{' '}
              <span className="text-[#172033]">
                {appliedFiltersSummary.length > 0
                  ? appliedFiltersSummary.join(' · ')
                  : 'None (All Matching)'}
              </span>
            </div>
          </div>
        </div>

        {/* Print-Only Compact KPI Row so Print/PDF includes exact headline totals */}
        <div className="hidden print:grid grid-cols-4 gap-3 px-5 py-3 border-b border-[#E2E8F0] bg-white">
          {kpiCards.map((card) => (
            <div key={card.label} className="border border-[#E2E8F0] rounded-[6px] p-2.5">
              <div className="text-[10px] text-[#64748B]">{card.label}</div>
              <div className="text-[14px] font-semibold font-num text-[#172033] mt-0.5">
                {card.value}
              </div>
            </div>
          ))}
        </div>

        {/* ==================== REPORT BODY TABLES ==================== */}

        {/* 1. INCOME SUMMARY */}
        {activeReportId === 'income_summary' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Ref</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Classification</th>
                  <th className="py-2.5 px-3">Category &amp; Description</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-3 text-right">Received</th>
                  <th className="py-2.5 px-3 text-right">Pending</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {incomeRows.length === 0
                  ? renderEmptyRow(9, 'No income records match the selected filters')
                  : incomeRows.map((t) => {
                      const rec = getIncomeReceived(t);
                      const bal = getIncomeBalance(t);
                      return (
                        <tr key={t.id} className="hover:bg-[#F8FAFC]/80">
                          <td className="py-2.5 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                            {t.id}
                          </td>
                          <td className="py-2.5 px-3 font-num text-[#64748B] whitespace-nowrap">
                            {formatIndianDate(t.date, state.settings.dateFormat)}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#172033]">
                            {t.customerName || <span className="text-[#94A3B8]">—</span>}
                          </td>
                          <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">
                            {t.categoryGroup}
                          </td>
                          <td className="py-2.5 px-3 text-[#172033] max-w-[260px]">
                            <div className="font-medium truncate">{t.categoryName}</div>
                            <div className="text-[11px] text-[#64748B] truncate">
                              {t.description}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-num font-semibold text-[#172033] whitespace-nowrap">
                            {formatReportINR(t.amount)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#16A34A] whitespace-nowrap">
                            {formatReportINR(rec)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#D97706] whitespace-nowrap">
                            {bal > 0 ? formatReportINR(bal) : '—'}
                          </td>
                          <td className="py-2.5 px-4">
                            <StatusText status={getIncomeStatus(t)} />
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
              {incomeRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={5} className="py-3 px-4 text-[#172033]">
                      Total ({incomeRows.length} income entries)
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#172033]">
                      {formatReportINR(incomeTotals.total)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {formatReportINR(incomeTotals.received)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {formatReportINR(incomeTotals.balance)}
                    </td>
                    <td className="py-3 px-4" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 2. EXPENDITURE SUMMARY */}
        {activeReportId === 'expense_summary' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Ref</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Supplier</th>
                  <th className="py-2.5 px-3">Classification</th>
                  <th className="py-2.5 px-3">Category &amp; Description</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Pending</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {expenseRows.length === 0
                  ? renderEmptyRow(9, 'No expenditure records match the selected filters')
                  : expenseRows.map((t) => {
                      const paid = getExpensePaid(t);
                      const bal = getExpenseBalance(t);
                      return (
                        <tr key={t.id} className="hover:bg-[#F8FAFC]/80">
                          <td className="py-2.5 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                            {t.id}
                          </td>
                          <td className="py-2.5 px-3 font-num text-[#64748B] whitespace-nowrap">
                            {formatIndianDate(t.date, state.settings.dateFormat)}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#172033]">
                            {t.supplierName}
                          </td>
                          <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">
                            {t.categoryGroup}
                          </td>
                          <td className="py-2.5 px-3 text-[#172033] max-w-[260px]">
                            <div className="font-medium truncate">{t.categoryName}</div>
                            <div className="text-[11px] text-[#64748B] truncate">
                              {t.description}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-num font-semibold text-[#172033] whitespace-nowrap">
                            {formatReportINR(t.amount)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#16A34A] whitespace-nowrap">
                            {formatReportINR(paid)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#DC2626] whitespace-nowrap">
                            {bal > 0 ? formatReportINR(bal) : '—'}
                          </td>
                          <td className="py-2.5 px-4">
                            <StatusText status={getExpenseStatus(t)} />
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
              {expenseRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={5} className="py-3 px-4 text-[#172033]">
                      Total ({expenseRows.length} expenditure bills)
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#172033]">
                      {formatReportINR(expenseTotals.total)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {formatReportINR(expenseTotals.paid)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#DC2626]">
                      {formatReportINR(expenseTotals.balance)}
                    </td>
                    <td className="py-3 px-4" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 3. PROFIT & LOSS STATEMENT */}
        {activeReportId === 'profit_loss' && (
          <div className="p-5 space-y-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                    <th className="py-2.5 px-4">Statement Line Item</th>
                    <th className="py-2.5 px-3">Classification</th>
                    <th className="py-2.5 px-3 text-right">Records</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                  <tr className="bg-[#ECFDF5]/40">
                    <td colSpan={4} className="py-2 px-4 text-[11.5px] font-semibold text-[#16A34A]">
                      A. Earned Income (Invoiced Revenue)
                    </td>
                  </tr>
                  {profitLossData.incomeBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-3 px-4 text-[#64748B]">
                        No earned income recorded in this period.
                      </td>
                    </tr>
                  ) : (
                    profitLossData.incomeBreakdown.map((item) => (
                      <tr key={`${item.group}-${item.category}`}>
                        <td className="py-2.5 px-4 pl-7 text-[#172033]">{item.category}</td>
                        <td className="py-2.5 px-3 text-[#64748B]">{item.group}</td>
                        <td className="py-2.5 px-3 text-right font-num text-[#64748B]">
                          {item.count}
                        </td>
                        <td className="py-2.5 px-4 text-right font-num text-[#172033]">
                          {formatReportINR(item.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                  <tr className="bg-[#F8FAFC] font-semibold">
                    <td colSpan={3} className="py-2.5 px-4 text-[#172033]">
                      Total Earned Income (Product {formatReportINR(profitLossData.productIncome)} +
                      Service {formatReportINR(profitLossData.serviceIncome)})
                    </td>
                    <td className="py-2.5 px-4 text-right font-num text-[#16A34A]">
                      {formatReportINR(profitLossData.earnedIncome)}
                    </td>
                  </tr>

                  <tr className="bg-[#FEF2F2]/40">
                    <td colSpan={4} className="py-2 px-4 text-[11.5px] font-semibold text-[#DC2626]">
                      B. Business Expenditure (Purchases &amp; Operating Costs)
                    </td>
                  </tr>
                  {profitLossData.expenseBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-3 px-4 text-[#64748B]">
                        No business expenses recorded in this period.
                      </td>
                    </tr>
                  ) : (
                    profitLossData.expenseBreakdown.map((item) => (
                      <tr key={`${item.group}-${item.category}`}>
                        <td className="py-2.5 px-4 pl-7 text-[#172033]">{item.category}</td>
                        <td className="py-2.5 px-3 text-[#64748B]">{item.group}</td>
                        <td className="py-2.5 px-3 text-right font-num text-[#64748B]">
                          {item.count}
                        </td>
                        <td className="py-2.5 px-4 text-right font-num text-[#172033]">
                          {formatReportINR(item.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                  <tr className="bg-[#F8FAFC] font-semibold">
                    <td colSpan={3} className="py-2.5 px-4 text-[#172033]">
                      Total Business Expenses (Purchases{' '}
                      {formatReportINR(profitLossData.supplierPurchase)} + OpEx{' '}
                      {formatReportINR(profitLossData.operatingExpense)})
                    </td>
                    <td className="py-2.5 px-4 text-right font-num text-[#DC2626]">
                      {formatReportINR(profitLossData.totalExpenses)}
                    </td>
                  </tr>

                  <tr>
                    <td colSpan={3} className="py-2.5 px-4 font-semibold text-[#172033]">
                      C. Gross Operating Surplus (A − B)
                    </td>
                    <td className="py-2.5 px-4 text-right font-num font-semibold text-[#172033]">
                      {formatReportINR(profitLossData.grossSurplus)}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2.5 px-4 text-[#172033]">
                      D. Less: Paid Staff Payroll Disbursed
                    </td>
                    <td className="py-2.5 px-3 text-[#64748B]">Payroll Disbursement</td>
                    <td className="py-2.5 px-3 text-right font-num text-[#64748B]">
                      {profitLossData.payrollCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-num text-[#D97706]">
                      {formatReportINR(profitLossData.paidPayroll)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[14px] font-semibold">
                    <td colSpan={3} className="py-3.5 px-4 text-[#172033]">
                      Net Business Surplus (C − D)
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-num ${
                        profitLossData.netSurplus >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {formatReportINR(profitLossData.netSurplus)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#64748B]">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#2563EB] shrink-0" />
                <span>
                  Accounting Note: Unused customer &amp; supplier advances and employee loan
                  disbursements/repayments are excluded from P&amp;L to prevent double-counting.
                </span>
              </div>
              <span className="font-num font-medium text-[#172033]">
                Unpaid Payroll Memo: {formatReportINR(profitLossData.unpaidPayrollMemo)}
              </span>
            </div>
          </div>
        )}

        {/* 4. MONTHLY PAYROLL SUMMARY */}
        {activeReportId === 'payroll_summary' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Payroll Month</th>
                  <th className="py-2.5 px-3 text-right">Staff</th>
                  <th className="py-2.5 px-3 text-right">Gross Salary</th>
                  <th className="py-2.5 px-3 text-right">Att./Other Ded.</th>
                  <th className="py-2.5 px-3 text-right">Loan Ded.</th>
                  <th className="py-2.5 px-3 text-right">Net Payable</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Pending</th>
                  <th className="py-2.5 px-4 text-right">Settled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {monthlyPayrollSummaryRows.length === 0
                  ? renderEmptyRow(9, 'No payroll runs match the selected filters')
                  : monthlyPayrollSummaryRows.map((m) => (
                      <tr key={m.month} className="hover:bg-[#F8FAFC]/80">
                        <td className="py-2.5 px-4 font-semibold text-[#172033] whitespace-nowrap">
                          {formatMonthLabel(m.month)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#64748B]">
                          {m.employees}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#172033]">
                          {formatReportINR(m.gross)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#64748B]">
                          {formatReportINR(m.attOtherDed)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#D97706]">
                          {formatReportINR(m.loanDed)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-semibold text-[#172033]">
                          {formatReportINR(m.netSalary)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#16A34A]">
                          {formatReportINR(m.paid)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#D97706]">
                          {m.balance > 0 ? formatReportINR(m.balance) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-num text-[#172033]">
                          {m.paidCount} / {m.employees}
                        </td>
                      </tr>
                    ))}
              </tbody>
              {monthlyPayrollSummaryRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td className="py-3 px-4 text-[#172033]">
                      Total ({monthlyPayrollSummaryRows.length} months)
                    </td>
                    <td className="py-3 px-3 text-right font-num">{payrollRows.length}</td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(payrollTotals.gross)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#64748B]">
                      {formatReportINR(payrollTotals.attOtherDed)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {formatReportINR(payrollTotals.loanDed)}
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(payrollTotals.netSalary)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {formatReportINR(payrollTotals.paid)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {formatReportINR(payrollTotals.balance)}
                    </td>
                    <td className="py-3 px-4 text-right font-num">
                      {payrollTotals.paidEntries} / {payrollRows.length}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 5. EMPLOYEE SALARY DETAILS */}
        {activeReportId === 'employee_salary_details' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Payroll ID</th>
                  <th className="py-2.5 px-3">Month</th>
                  <th className="py-2.5 px-3">Employee &amp; Dept</th>
                  <th className="py-2.5 px-3 text-right">Basic + Allow.</th>
                  <th className="py-2.5 px-3 text-right">Gross</th>
                  <th className="py-2.5 px-3 text-right">Att./Other Ded.</th>
                  <th className="py-2.5 px-3 text-right">Loan Ded.</th>
                  <th className="py-2.5 px-3 text-right">Net Salary</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {payrollRows.length === 0
                  ? renderEmptyRow(11, 'No salary records match the selected filters')
                  : payrollRows.map((p) => {
                      const paid = getPayrollPaid(p);
                      const bal = getPayrollBalance(p);
                      return (
                        <tr key={p.id} className="hover:bg-[#F8FAFC]/80">
                          <td className="py-2.5 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                            {p.id}
                          </td>
                          <td className="py-2.5 px-3 font-num text-[#64748B] whitespace-nowrap">
                            {formatMonthLabel(p.month)}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-[#172033]">{p.employeeName}</div>
                            <div className="text-[11px] text-[#64748B]">
                              {p.department} · P{p.presentDays}/H{p.halfDays}/L{p.leaveDays}/A
                              {p.absentDays}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#64748B] whitespace-nowrap">
                            {formatReportINR(p.basicSalary)} + {formatReportINR(p.allowances)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#172033] whitespace-nowrap">
                            {formatReportINR(p.basicSalary + p.allowances)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#64748B] whitespace-nowrap">
                            {formatReportINR(p.attendanceDeduction + p.otherDeductions)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#D97706] whitespace-nowrap">
                            {formatReportINR(p.loanDeduction)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num font-semibold text-[#172033] whitespace-nowrap">
                            {formatReportINR(p.netSalary)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#16A34A] whitespace-nowrap">
                            {formatReportINR(paid)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#D97706] whitespace-nowrap">
                            {bal > 0 ? formatReportINR(bal) : '—'}
                          </td>
                          <td className="py-2.5 px-4">
                            <StatusText status={getPayrollStatus(p)} />
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
              {payrollRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={4} className="py-3 px-4 text-[#172033]">
                      Total ({payrollRows.length} salary records)
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(payrollTotals.gross)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#64748B]">
                      {formatReportINR(payrollTotals.attOtherDed)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {formatReportINR(payrollTotals.loanDed)}
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(payrollTotals.netSalary)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {formatReportINR(payrollTotals.paid)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {formatReportINR(payrollTotals.balance)}
                    </td>
                    <td className="py-3 px-4" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 6. PAYROLL PAYMENT STATUS */}
        {activeReportId === 'payroll_payment_status' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Payroll ID</th>
                  <th className="py-2.5 px-3">Month</th>
                  <th className="py-2.5 px-3">Employee</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3 text-right">Net Salary</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Pending Due</th>
                  <th className="py-2.5 px-3">Disbursement Mode &amp; Ref</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {payrollRows.length === 0
                  ? renderEmptyRow(9, 'No payroll disbursements match the selected filters')
                  : payrollRows.map((p) => {
                      const paid = getPayrollPaid(p);
                      const bal = getPayrollBalance(p);
                      const latest = p.payments[p.payments.length - 1];
                      return (
                        <tr key={p.id} className="hover:bg-[#F8FAFC]/80">
                          <td className="py-2.5 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                            {p.id}
                          </td>
                          <td className="py-2.5 px-3 font-num text-[#64748B] whitespace-nowrap">
                            {formatMonthLabel(p.month)}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#172033]">
                            {p.employeeName}
                          </td>
                          <td className="py-2.5 px-3 text-[#64748B]">{p.department}</td>
                          <td className="py-2.5 px-3 text-right font-num font-medium text-[#172033]">
                            {formatReportINR(p.netSalary)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#16A34A]">
                            {formatReportINR(paid)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[#D97706]">
                            {bal > 0 ? formatReportINR(bal) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-[#64748B]">
                            {latest ? (
                              <span>
                                {latest.method}
                                {latest.referenceNumber ? ` · ${latest.referenceNumber}` : ''}
                                {p.payments.length > 1
                                  ? ` (${p.payments.length} payouts)`
                                  : ''}
                              </span>
                            ) : (
                              <span>Not yet disbursed</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <StatusText status={getPayrollStatus(p)} />
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
              {payrollRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={4} className="py-3 px-4 text-[#172033]">
                      Total ({payrollRows.length} payroll entries)
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(payrollTotals.netSalary)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {formatReportINR(payrollTotals.paid)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {formatReportINR(payrollTotals.balance)}
                    </td>
                    <td colSpan={2} className="py-3 px-4" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 7. EMPLOYEE DIRECTORY */}
        {activeReportId === 'employee_directory' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Emp ID</th>
                  <th className="py-2.5 px-3">Name &amp; Contact</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Designation</th>
                  <th className="py-2.5 px-3">Joined</th>
                  <th className="py-2.5 px-3 text-right">Basic</th>
                  <th className="py-2.5 px-3 text-right">Allowances</th>
                  <th className="py-2.5 px-3 text-right">Monthly Gross</th>
                  <th className="py-2.5 px-3 text-right">Loan Balance</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {employeeDirectoryRows.length === 0
                  ? renderEmptyRow(10, 'No employees match the selected filters')
                  : employeeDirectoryRows.map(({ emp, gross, loanBal }) => (
                      <tr key={emp.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="py-2.5 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                          {emp.id}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-[#172033]">{emp.name}</div>
                          <div className="text-[11px] font-num text-[#64748B]">{emp.phone}</div>
                        </td>
                        <td className="py-2.5 px-3 text-[#172033]">{emp.department}</td>
                        <td className="py-2.5 px-3 text-[#64748B]">{emp.designation}</td>
                        <td className="py-2.5 px-3 font-num text-[#64748B] whitespace-nowrap">
                          {formatIndianDate(emp.joiningDate, state.settings.dateFormat)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#172033]">
                          {formatReportINR(emp.basicSalary)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#64748B]">
                          {formatReportINR(emp.allowances)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-semibold text-[#172033]">
                          {formatReportINR(gross)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#D97706]">
                          {loanBal > 0 ? formatReportINR(loanBal) : '—'}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${
                              emp.status === 'Active' ? 'text-[#16A34A]' : 'text-[#64748B]'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{emp.status}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
              </tbody>
              {employeeDirectoryRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={5} className="py-3 px-4 text-[#172033]">
                      Total ({employeeDirectoryRows.length} employees)
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(
                        employeeDirectoryRows.reduce((s, r) => s + r.emp.basicSalary, 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#64748B]">
                      {formatReportINR(
                        employeeDirectoryRows.reduce((s, r) => s + r.emp.allowances, 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(employeeDirectoryRows.reduce((s, r) => s + r.gross, 0))}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {formatReportINR(employeeDirectoryRows.reduce((s, r) => s + r.loanBal, 0))}
                    </td>
                    <td className="py-3 px-4" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 8. ATTENDANCE SUMMARY */}
        {activeReportId === 'attendance_summary' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Emp ID</th>
                  <th className="py-2.5 px-3">Employee Name</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3 text-right">Present</th>
                  <th className="py-2.5 px-3 text-right">Half-Day</th>
                  <th className="py-2.5 px-3 text-right">Leave (Paid)</th>
                  <th className="py-2.5 px-3 text-right">Absent</th>
                  <th className="py-2.5 px-3 text-right">Recorded</th>
                  <th className="py-2.5 px-3 text-right">Unpaid Units</th>
                  <th className="py-2.5 px-4 text-right">Attendance %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {attendanceSummaryRows.length === 0
                  ? renderEmptyRow(10, 'No attendance summaries match the selected filters')
                  : attendanceSummaryRows.map((r) => (
                      <tr key={r.emp.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="py-2.5 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                          {r.emp.id}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#172033]">
                          {r.emp.name}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B]">{r.emp.department}</td>
                        <td className="py-2.5 px-3 text-right font-num text-[#16A34A]">
                          {r.present}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#D97706]">
                          {r.halfDay}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#2563EB]">
                          {r.leave}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#DC2626]">
                          {r.absent}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#172033]">
                          {r.recorded}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#D97706]">
                          {r.unpaidUnits > 0 ? r.unpaidUnits : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-num font-semibold text-[#172033]">
                          {r.attendanceRate}%
                        </td>
                      </tr>
                    ))}
              </tbody>
              {attendanceSummaryRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={3} className="py-3 px-4 text-[#172033]">
                      Total ({attendanceSummaryRows.length} employees)
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {attendanceSummaryRows.reduce((s, r) => s + r.present, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {attendanceSummaryRows.reduce((s, r) => s + r.halfDay, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#2563EB]">
                      {attendanceSummaryRows.reduce((s, r) => s + r.leave, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#DC2626]">
                      {attendanceSummaryRows.reduce((s, r) => s + r.absent, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {attendanceSummaryRows.reduce((s, r) => s + r.recorded, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {roundPaise(attendanceSummaryRows.reduce((s, r) => s + r.unpaidUnits, 0))}
                    </td>
                    <td className="py-3 px-4" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 9. EMPLOYEE-WISE ATTENDANCE */}
        {activeReportId === 'employee_attendance' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-3">Emp ID</th>
                  <th className="py-2.5 px-3">Employee Name</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Designation</th>
                  <th className="py-2.5 px-3">Attendance Status</th>
                  <th className="py-2.5 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {attendanceDetailRows.length === 0
                  ? renderEmptyRow(7, 'No attendance logs match the selected filters')
                  : attendanceDetailRows.map(({ rec, emp }) => {
                      const statusColor =
                        rec.status === 'Present'
                          ? 'text-[#16A34A]'
                          : rec.status === 'Half-day'
                          ? 'text-[#D97706]'
                          : rec.status === 'Leave'
                          ? 'text-[#2563EB]'
                          : 'text-[#DC2626]';
                      return (
                        <tr key={rec.id} className="hover:bg-[#F8FAFC]/80">
                          <td className="py-2.5 px-4 font-num text-[#64748B] whitespace-nowrap">
                            {formatIndianDate(rec.date, state.settings.dateFormat)}
                          </td>
                          <td className="py-2.5 px-3 font-num font-medium text-[#2563EB] whitespace-nowrap">
                            {emp!.id}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#172033]">
                            {emp!.name}
                          </td>
                          <td className="py-2.5 px-3 text-[#64748B]">{emp!.department}</td>
                          <td className="py-2.5 px-3 text-[#64748B]">{emp!.designation}</td>
                          <td className={`py-2.5 px-3 font-medium ${statusColor}`}>
                            {rec.status}
                          </td>
                          <td className="py-2.5 px-4 text-[#64748B]">
                            {rec.note || '—'}
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
        )}

        {/* 10. CUSTOMER OUTSTANDING BALANCES */}
        {activeReportId === 'customer_outstanding' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Customer ID</th>
                  <th className="py-2.5 px-3">Customer Name</th>
                  <th className="py-2.5 px-3 text-right">Invoices</th>
                  <th className="py-2.5 px-3 text-right">Open</th>
                  <th className="py-2.5 px-3 text-right">Total Billed</th>
                  <th className="py-2.5 px-3 text-right">Settled</th>
                  <th className="py-2.5 px-3 text-right">Receivable Due</th>
                  <th className="py-2.5 px-3 text-right">Unused Advance</th>
                  <th className="py-2.5 px-4 text-right">Net Position</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {customerOutstandingRows.length === 0
                  ? renderEmptyRow(9, 'No customer balances match the selected filters')
                  : customerOutstandingRows.map((r) => (
                      <tr key={r.customer.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="py-2.5 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                          {r.customer.id}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-[#172033]">{r.customer.name}</div>
                          {r.customer.phone && (
                            <div className="text-[11px] font-num text-[#64748B]">
                              {r.customer.phone}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#64748B]">
                          {r.invoiceCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#64748B]">
                          {r.openInvoices}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#172033]">
                          {formatReportINR(r.invoiced)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#16A34A]">
                          {formatReportINR(r.settled)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-semibold text-[#D97706]">
                          {r.due > 0 ? formatReportINR(r.due) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#2563EB]">
                          {r.unusedAdvance > 0 ? formatReportINR(r.unusedAdvance) : '—'}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-num font-semibold ${
                            r.netPosition > 0
                              ? 'text-[#172033]'
                              : r.netPosition < 0
                              ? 'text-[#2563EB]'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {formatReportINR(r.netPosition)}
                        </td>
                      </tr>
                    ))}
              </tbody>
              {customerOutstandingRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={2} className="py-3 px-4 text-[#172033]">
                      Total ({customerOutstandingRows.length} customers)
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {customerOutstandingRows.reduce((s, r) => s + r.invoiceCount, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {customerOutstandingRows.reduce((s, r) => s + r.openInvoices, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(
                        customerOutstandingRows.reduce((s, r) => s + r.invoiced, 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {formatReportINR(
                        customerOutstandingRows.reduce((s, r) => s + r.settled, 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {formatReportINR(customerOutstandingRows.reduce((s, r) => s + r.due, 0))}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#2563EB]">
                      {formatReportINR(
                        customerOutstandingRows.reduce((s, r) => s + r.unusedAdvance, 0)
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-num">
                      {formatReportINR(
                        customerOutstandingRows.reduce((s, r) => s + r.netPosition, 0)
                      )}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 11. CUSTOMER PAYMENT HISTORY */}
        {activeReportId === 'customer_payments' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Ref ID</th>
                  <th className="py-2.5 px-3">Entry Type</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Details</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Cash Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {customerPaymentRows.length === 0
                  ? renderEmptyRow(8, 'No customer payment events match the selected filters')
                  : customerPaymentRows.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="py-2.5 px-4 font-num text-[#64748B] whitespace-nowrap">
                          {formatIndianDate(r.date, state.settings.dateFormat)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#172033]">
                          {r.customerName || <span className="text-[#94A3B8]">—</span>}
                        </td>
                        <td className="py-2.5 px-3 font-num text-[#2563EB] whitespace-nowrap">
                          {r.refId}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              r.entryType === 'Direct Receipt'
                                ? 'text-[#16A34A]'
                                : r.entryType === 'Advance Adjustment'
                                ? 'text-[#2563EB]'
                                : r.entryType === 'Advance Deposit'
                                ? 'text-[#172554]'
                                : 'text-[#D97706]'
                            }`}
                          >
                            {r.entryType}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">
                          {r.method}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B] max-w-[260px] truncate">
                          {r.detail}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-medium text-[#172033] whitespace-nowrap">
                          {formatReportINR(r.amount)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-num font-medium whitespace-nowrap ${
                            r.cashImpact > 0
                              ? 'text-[#16A34A]'
                              : r.cashImpact < 0
                              ? 'text-[#DC2626]'
                              : 'text-[#94A3B8]'
                          }`}
                        >
                          {r.cashImpact === 0 ? 'Non-cash' : formatReportINR(r.cashImpact)}
                        </td>
                      </tr>
                    ))}
              </tbody>
              {customerPaymentRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={6} className="py-3 px-4 text-[#172033]">
                      Total Net Cash Collected ({customerPaymentRows.length} entries; advance
                      adjustments excluded from cash impact)
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#64748B]">
                      {formatReportINR(
                        customerPaymentRows.reduce((s, r) => s + r.amount, 0)
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-num text-[#16A34A]">
                      {formatReportINR(
                        customerPaymentRows.reduce((s, r) => s + r.cashImpact, 0)
                      )}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 12. SUPPLIER OUTSTANDING BALANCES */}
        {activeReportId === 'supplier_outstanding' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Supplier ID</th>
                  <th className="py-2.5 px-3">Supplier Name</th>
                  <th className="py-2.5 px-3 text-right">Bills</th>
                  <th className="py-2.5 px-3 text-right">Open</th>
                  <th className="py-2.5 px-3 text-right">Total Billed</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Payable Due</th>
                  <th className="py-2.5 px-3 text-right">Prepaid Advance</th>
                  <th className="py-2.5 px-4 text-right">Net Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {supplierOutstandingRows.length === 0
                  ? renderEmptyRow(9, 'No supplier balances match the selected filters')
                  : supplierOutstandingRows.map((r) => (
                      <tr key={r.supplier.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="py-2.5 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                          {r.supplier.id}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-[#172033]">{r.supplier.name}</div>
                          {r.supplier.phone && (
                            <div className="text-[11px] font-num text-[#64748B]">
                              {r.supplier.phone}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#64748B]">
                          {r.billCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#64748B]">
                          {r.openBills}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#172033]">
                          {formatReportINR(r.billed)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#16A34A]">
                          {formatReportINR(r.paid)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-semibold text-[#DC2626]">
                          {r.due > 0 ? formatReportINR(r.due) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#16A34A]">
                          {r.unusedAdvance > 0 ? formatReportINR(r.unusedAdvance) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-num font-semibold text-[#172033]">
                          {formatReportINR(r.netPayable)}
                        </td>
                      </tr>
                    ))}
              </tbody>
              {supplierOutstandingRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={2} className="py-3 px-4 text-[#172033]">
                      Total ({supplierOutstandingRows.length} suppliers)
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {supplierOutstandingRows.reduce((s, r) => s + r.billCount, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {supplierOutstandingRows.reduce((s, r) => s + r.openBills, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(
                        supplierOutstandingRows.reduce((s, r) => s + r.billed, 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {formatReportINR(
                        supplierOutstandingRows.reduce((s, r) => s + r.paid, 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#DC2626]">
                      {formatReportINR(supplierOutstandingRows.reduce((s, r) => s + r.due, 0))}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {formatReportINR(
                        supplierOutstandingRows.reduce((s, r) => s + r.unusedAdvance, 0)
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-num">
                      {formatReportINR(
                        supplierOutstandingRows.reduce((s, r) => s + r.netPayable, 0)
                      )}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 13. SUPPLIER PAYMENT HISTORY */}
        {activeReportId === 'supplier_payments' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-3">Supplier</th>
                  <th className="py-2.5 px-3">Ref ID</th>
                  <th className="py-2.5 px-3">Entry Type</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Details</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Cash Outflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {supplierPaymentRows.length === 0
                  ? renderEmptyRow(8, 'No supplier payment events match the selected filters')
                  : supplierPaymentRows.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="py-2.5 px-4 font-num text-[#64748B] whitespace-nowrap">
                          {formatIndianDate(r.date, state.settings.dateFormat)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#172033]">
                          {r.supplierName}
                        </td>
                        <td className="py-2.5 px-3 font-num text-[#2563EB] whitespace-nowrap">
                          {r.refId}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              r.entryType === 'Direct Payment'
                                ? 'text-[#172033]'
                                : r.entryType === 'Advance Adjustment'
                                ? 'text-[#16A34A]'
                                : r.entryType === 'Prepaid Advance'
                                ? 'text-[#2563EB]'
                                : 'text-[#D97706]'
                            }`}
                          >
                            {r.entryType}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">
                          {r.method}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B] max-w-[260px] truncate">
                          {r.detail}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-medium text-[#172033] whitespace-nowrap">
                          {formatReportINR(r.amount)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-num font-medium whitespace-nowrap ${
                            r.cashOutflow > 0
                              ? 'text-[#DC2626]'
                              : r.cashOutflow < 0
                              ? 'text-[#16A34A]'
                              : 'text-[#94A3B8]'
                          }`}
                        >
                          {r.cashOutflow === 0 ? 'Non-cash' : formatReportINR(r.cashOutflow)}
                        </td>
                      </tr>
                    ))}
              </tbody>
              {supplierPaymentRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={6} className="py-3 px-4 text-[#172033]">
                      Total Net Cash Disbursed ({supplierPaymentRows.length} entries; advance
                      adjustments excluded from cash outflow)
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#64748B]">
                      {formatReportINR(
                        supplierPaymentRows.reduce((s, r) => s + r.amount, 0)
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-num text-[#DC2626]">
                      {formatReportINR(
                        supplierPaymentRows.reduce((s, r) => s + r.cashOutflow, 0)
                      )}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 14. EMPLOYEE LOAN BALANCES */}
        {activeReportId === 'employee_loans' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Loan ID</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Employee</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Loan Type</th>
                  <th className="py-2.5 px-3 text-right">Issued</th>
                  <th className="py-2.5 px-3 text-right">Monthly Ded.</th>
                  <th className="py-2.5 px-3 text-right">Repaid</th>
                  <th className="py-2.5 px-3 text-right">Outstanding</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {employeeLoanRows.length === 0
                  ? renderEmptyRow(10, 'No employee loans or advances match the selected filters')
                  : employeeLoanRows.map((r) => (
                      <tr key={r.loan.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="py-2.5 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                          {r.loan.id}
                        </td>
                        <td className="py-2.5 px-3 font-num text-[#64748B] whitespace-nowrap">
                          {formatIndianDate(r.loan.date, state.settings.dateFormat)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#172033]">
                          {r.loan.employeeName}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B]">{r.department}</td>
                        <td className="py-2.5 px-3 text-[#172033] whitespace-nowrap">
                          {r.loan.loanType}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#172033]">
                          {formatReportINR(r.loan.amount)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#64748B]">
                          {formatReportINR(r.loan.monthlyDeduction)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#16A34A]">
                          {formatReportINR(r.repaid)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-semibold text-[#D97706]">
                          {r.outstanding > 0 ? formatReportINR(r.outstanding) : '—'}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`text-[12px] font-medium ${
                              r.status === 'Settled'
                                ? 'text-[#16A34A]'
                                : r.status === 'Partial'
                                ? 'text-[#D97706]'
                                : 'text-[#2563EB]'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))}
              </tbody>
              {employeeLoanRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={5} className="py-3 px-4 text-[#172033]">
                      Total ({employeeLoanRows.length} staff loans &amp; advances)
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(
                        employeeLoanRows.reduce((s, r) => s + r.loan.amount, 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#64748B]">
                      {formatReportINR(
                        employeeLoanRows.reduce((s, r) => s + r.loan.monthlyDeduction, 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {formatReportINR(employeeLoanRows.reduce((s, r) => s + r.repaid, 0))}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {formatReportINR(
                        employeeLoanRows.reduce((s, r) => s + r.outstanding, 0)
                      )}
                    </td>
                    <td className="py-3 px-4" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 15. CUSTOMER ADVANCES */}
        {activeReportId === 'customer_advances' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Advance ID</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Method &amp; Ref</th>
                  <th className="py-2.5 px-3 text-right">Deposit</th>
                  <th className="py-2.5 px-3 text-right">Applied</th>
                  <th className="py-2.5 px-3 text-right">Refunded</th>
                  <th className="py-2.5 px-3 text-right">Available Liability</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {customerAdvanceRows.length === 0
                  ? renderEmptyRow(9, 'No customer advances match the selected filters')
                  : customerAdvanceRows.map((r) => (
                      <tr key={r.adv.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="py-2.5 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                          {r.adv.id}
                        </td>
                        <td className="py-2.5 px-3 font-num text-[#64748B] whitespace-nowrap">
                          {formatIndianDate(r.adv.date, state.settings.dateFormat)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#172033]">
                          {r.adv.partyName}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B]">
                          {r.adv.method}
                          {r.adv.referenceNumber ? ` · ${r.adv.referenceNumber}` : ''}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#172033]">
                          {formatReportINR(r.adv.amount)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#16A34A]">
                          {formatReportINR(r.applied)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#D97706]">
                          {r.refunded > 0 ? formatReportINR(r.refunded) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-semibold text-[#2563EB]">
                          {r.available > 0 ? formatReportINR(r.available) : '—'}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`text-[12px] font-medium ${
                              r.status === 'Settled'
                                ? 'text-[#16A34A]'
                                : r.status === 'Partial'
                                ? 'text-[#D97706]'
                                : 'text-[#2563EB]'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))}
              </tbody>
              {customerAdvanceRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={4} className="py-3 px-4 text-[#172033]">
                      Total ({customerAdvanceRows.length} customer advances)
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(
                        customerAdvanceRows.reduce((s, r) => s + r.adv.amount, 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {formatReportINR(customerAdvanceRows.reduce((s, r) => s + r.applied, 0))}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {formatReportINR(customerAdvanceRows.reduce((s, r) => s + r.refunded, 0))}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#2563EB]">
                      {formatReportINR(
                        customerAdvanceRows.reduce((s, r) => s + r.available, 0)
                      )}
                    </td>
                    <td className="py-3 px-4" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 16. SUPPLIER ADVANCES */}
        {activeReportId === 'supplier_advances' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Advance ID</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Supplier</th>
                  <th className="py-2.5 px-3">Method &amp; Ref</th>
                  <th className="py-2.5 px-3 text-right">Prepaid</th>
                  <th className="py-2.5 px-3 text-right">Applied</th>
                  <th className="py-2.5 px-3 text-right">Refunded</th>
                  <th className="py-2.5 px-3 text-right">Available Asset</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {supplierAdvanceRows.length === 0
                  ? renderEmptyRow(9, 'No supplier advances match the selected filters')
                  : supplierAdvanceRows.map((r) => (
                      <tr key={r.adv.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="py-2.5 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                          {r.adv.id}
                        </td>
                        <td className="py-2.5 px-3 font-num text-[#64748B] whitespace-nowrap">
                          {formatIndianDate(r.adv.date, state.settings.dateFormat)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#172033]">
                          {r.adv.partyName}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B]">
                          {r.adv.method}
                          {r.adv.referenceNumber ? ` · ${r.adv.referenceNumber}` : ''}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#172033]">
                          {formatReportINR(r.adv.amount)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#2563EB]">
                          {formatReportINR(r.applied)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-[#D97706]">
                          {r.refunded > 0 ? formatReportINR(r.refunded) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-semibold text-[#16A34A]">
                          {r.available > 0 ? formatReportINR(r.available) : '—'}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`text-[12px] font-medium ${
                              r.status === 'Settled'
                                ? 'text-[#16A34A]'
                                : r.status === 'Partial'
                                ? 'text-[#D97706]'
                                : 'text-[#2563EB]'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))}
              </tbody>
              {supplierAdvanceRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={4} className="py-3 px-4 text-[#172033]">
                      Total ({supplierAdvanceRows.length} supplier advances)
                    </td>
                    <td className="py-3 px-3 text-right font-num">
                      {formatReportINR(
                        supplierAdvanceRows.reduce((s, r) => s + r.adv.amount, 0)
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#2563EB]">
                      {formatReportINR(supplierAdvanceRows.reduce((s, r) => s + r.applied, 0))}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#D97706]">
                      {formatReportINR(supplierAdvanceRows.reduce((s, r) => s + r.refunded, 0))}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#16A34A]">
                      {formatReportINR(
                        supplierAdvanceRows.reduce((s, r) => s + r.available, 0)
                      )}
                    </td>
                    <td className="py-3 px-4" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 17. SETTLEMENT HISTORY */}
        {activeReportId === 'advance_settlements' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-3">Settlement Type</th>
                  <th className="py-2.5 px-3">Party / Employee</th>
                  <th className="py-2.5 px-3">Source Ref</th>
                  <th className="py-2.5 px-3">Target Ref</th>
                  <th className="py-2.5 px-3">Method / Channel</th>
                  <th className="py-2.5 px-3">Notes</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {settlementHistoryRows.length === 0
                  ? renderEmptyRow(8, 'No advance or loan settlements match the selected filters')
                  : settlementHistoryRows.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="py-2.5 px-4 font-num text-[#64748B] whitespace-nowrap">
                          {formatIndianDate(r.date, state.settings.dateFormat)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              r.category === 'Advance Applied'
                                ? 'text-[#2563EB]'
                                : r.category === 'Advance Refund'
                                ? 'text-[#D97706]'
                                : 'text-[#16A34A]'
                            }`}
                          >
                            {r.category}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-[#172033]">{r.partyName}</div>
                          <div className="text-[11px] text-[#64748B]">{r.partyKind}</div>
                        </td>
                        <td className="py-2.5 px-3 font-num text-[#2563EB] whitespace-nowrap">
                          {r.sourceId}
                        </td>
                        <td className="py-2.5 px-3 font-num text-[#172033] whitespace-nowrap">
                          {r.targetRef}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">
                          {r.methodOrSource}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B] max-w-[220px] truncate">
                          {r.note}
                        </td>
                        <td className="py-2.5 px-4 text-right font-num font-semibold text-[#172033] whitespace-nowrap">
                          {formatReportINR(r.amount)}
                        </td>
                      </tr>
                    ))}
              </tbody>
              {settlementHistoryRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t-2 border-[#E2E8F0] text-[12.5px] font-semibold">
                    <td colSpan={7} className="py-3 px-4 text-[#172033]">
                      Total ({settlementHistoryRows.length} settlement events)
                    </td>
                    <td className="py-3 px-4 text-right font-num text-[#172033]">
                      {formatReportINR(
                        settlementHistoryRows.reduce((s, r) => s + r.amount, 0)
                      )}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* Print & Audit Footer */}
        <div className="px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC]/50 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#64748B]">
          <div className="flex items-center gap-2">
            <FileText className="w-3.5 h-3.5 text-[#94A3B8]" />
            <span>
              Live ledger · INR ({state.settings.currencySymbol})
            </span>
          </div>
          <div>
            Prepared by <span className="font-medium text-[#172033]">{state.settings.ownerName}</span>
          </div>
        </div>
      </section>
        </div>
      </div>
    </div>
  );
}
