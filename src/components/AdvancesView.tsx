import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  CircleDot,
  Clock,
  FileText,
  IndianRupee,
  Layers,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppState,
  Customer,
  CustomerCreatePayload,
  Employee,
  EmployeeLoan,
  PAYMENT_METHODS,
  Party,
  PartyAdvance,
  PaymentMethod,
  Supplier,
  SupplierCreatePayload,
} from '../types/paytamil';
import {
  formatCompactINR,
  formatDateISO,
  formatIndianDate,
  formatINR,
  getAdvanceAppliedAmount,
  getAdvanceAvailableAmount,
  getAdvanceRefundedAmount,
  getCurrentMonthISO,
  getEmployeeOutstandingLoan,
  getExpenseBalance,
  getIncomeBalance,
  getLoanOutstandingAmount,
  getLoanRepaidAmount,
  getMonthAttendanceSummary,
  getPartyAdvanceBalance,
  getPartyOutstandingBalance,
  getTodayISO,
} from '../utils/accounting';
import { PartyCombobox } from './PartyCombobox';
import { EmployeeCombobox } from './EmployeeCombobox';
import { PartyEditModal } from './PartyEditModal';
import { QuickCreatePartyForm } from './QuickCreatePartyForm';
import { QuickCreateEmployeeForm } from './QuickCreateEmployeeForm';
import { HighlightMatch, TextAutocomplete } from './TextAutocomplete';
import {
  FILTER_AUTOCOMPLETE_CLASS,
  FilterDateRange,
  FilterMeta,
  FilterSearch,
  FilterSelect,
  FilterToolbar,
} from './FilterToolbar';

interface AdvancesViewProps {
  state: AppState;
  initialEmployeeId?: string | null;
  onClearInitialEmployeeId?: () => void;
  onQuickCreateCustomer: (payload: CustomerCreatePayload) => Customer | null;
  onQuickCreateSupplier: (payload: SupplierCreatePayload) => Supplier | null;
  onUpdateCustomer: (updated: Customer) => string | null;
  onUpdateSupplier: (updated: Supplier) => string | null;
  onQuickCreateEmployee: (payload: {
    name: string;
    phone: string;
    designation: string;
    basicSalary: number;
    allowances: number;
  }) => Employee;
  onRecordPartyAdvance: (payload: {
    type: 'customer' | 'supplier';
    date: string;
    partyId: string;
    partyName: string;
    amount: number;
    method: PaymentMethod;
    referenceNumber: string;
    note: string;
  }) => void;
  onApplyAdvanceToTransaction: (payload: {
    type: 'customer' | 'supplier';
    advanceId: string;
    transactionId: string;
    amount: number;
    date: string;
  }) => void;
  onRefundPartyAdvance: (
    advanceId: string,
    payload: { date: string; amount: number; method: PaymentMethod; note: string }
  ) => void;
  onDeletePartyAdvance: (advanceId: string) => void;
  onIssueEmployeeLoan: (payload: {
    date: string;
    employeeId: string;
    employeeName: string;
    loanType: 'Salary Advance' | 'Staff Loan';
    amount: number;
    method: PaymentMethod;
    monthlyDeduction: number;
    note: string;
  }) => void;
  onRepayEmployeeLoan: (
    loanId: string,
    payload: { date: string; amount: number; method: PaymentMethod; note: string }
  ) => void;
  onDeleteEmployeeLoan: (loanId: string) => void;
}

type DatePreset = 'all' | 'month' | '3m' | 'fy' | 'custom';
type PartyTypeFilter = 'all' | 'customer' | 'supplier' | 'employee';
type TxTypeFilter =
  | 'All'
  | 'Customer Advance'
  | 'Supplier Advance'
  | 'Salary Advance'
  | 'Staff Loan';
type AdvanceStatus = 'Open' | 'Partial' | 'Settled';
type AdvanceStatusFilter = 'All' | 'Active' | AdvanceStatus;

interface UnifiedAdvanceRow {
  kind: 'party' | 'employee';
  partyType: 'customer' | 'supplier' | 'employee';
  txType: Exclude<TxTypeFilter, 'All'>;
  accountingClass: 'Customer Liability' | 'Supplier Prepaid Asset' | 'Employee Receivable';
  id: string;
  date: string;
  partyId: string;
  partyName: string;
  method: PaymentMethod;
  referenceNumber: string;
  note: string;
  totalAmount: number;
  settledAmount: number; // applied (for party) or repaid (for employee)
  refundedAmount: number; // refunded (for party) or 0
  monthlyDeduction: number; // employee loan monthly deduction or 0
  outstandingAmount: number; // available (for party) or remaining balance (for employee)
  status: AdvanceStatus;
  partyAdvance?: PartyAdvance;
  employeeLoan?: EmployeeLoan;
}

function roundPaise(val: number): number {
  return Math.round(val * 100) / 100;
}

function resolveDatePresetBounds(preset: Exclude<DatePreset, 'custom'>): {
  start: string;
  end: string;
} {
  const now = new Date();
  const todayISO = formatDateISO(now);

  if (preset === 'all') {
    return { start: '', end: '' };
  }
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

function AdvanceStatusIndicator({ status }: { status: AdvanceStatus }) {
  if (status === 'Settled') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#16A34A] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Settled</span>
      </span>
    );
  }
  if (status === 'Partial') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#D97706] whitespace-nowrap">
        <CircleDot className="w-3.5 h-3.5 shrink-0" />
        <span>Partial</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#2563EB] whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>Open</span>
    </span>
  );
}

export function AdvancesView({
  state,
  initialEmployeeId,
  onClearInitialEmployeeId,
  onQuickCreateCustomer,
  onQuickCreateSupplier,
  onUpdateCustomer,
  onUpdateSupplier,
  onQuickCreateEmployee,
  onRecordPartyAdvance,
  onApplyAdvanceToTransaction,
  onRefundPartyAdvance,
  onDeletePartyAdvance,
  onIssueEmployeeLoan,
  onRepayEmployeeLoan,
  onDeleteEmployeeLoan,
}: AdvancesViewProps) {
  // --- Filters & Date Range ---
  const [partyTypeFilter, setPartyTypeFilter] = useState<PartyTypeFilter>('all');
  const [txTypeFilter, setTxTypeFilter] = useState<TxTypeFilter>('All');
  const [statusFilter, setStatusFilter] = useState<AdvanceStatusFilter>('All');
  const [partyFilterName, setPartyFilterName] = useState('');
  const [search, setSearch] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // --- Shared Party Edit Modal ---
  const [editingParty, setEditingParty] = useState<Party | null>(null);

  // --- Add Advance / Loan Modal ---
  const [addOpen, setAddOpen] = useState(false);
  const [addKind, setAddKind] = useState<'customer' | 'supplier' | 'employee'>('customer');
  const [addDialogStep, setAddDialogStep] = useState<
    'form' | 'create_party' | 'create_employee'
  >('form');
  const [quickCreatePrefill, setQuickCreatePrefill] = useState('');
  const [partyId, setPartyId] = useState('');
  const [empId, setEmpId] = useState(state.employees[0]?.id ?? '');
  const [loanType, setLoanType] = useState<'Salary Advance' | 'Staff Loan'>('Salary Advance');
  const [date, setDate] = useState(getTodayISO());
  const [amount, setAmount] = useState('');
  const [monthlyDeduction, setMonthlyDeduction] = useState('');
  const [method, setMethod] = useState<PaymentMethod>(state.settings.defaultPaymentMethod);
  const [refNo, setRefNo] = useState('');
  const [note, setNote] = useState('');
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [formErr, setFormErr] = useState('');

  // --- Detail / Refund / Apply / Repay / Statement Modals ---
  const [selectedPartyAdvId, setSelectedPartyAdvId] = useState<string | null>(null);
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [statementRecord, setStatementRecord] = useState<{
    kind: 'party' | 'employee';
    id: string;
  } | null>(null);
  const [actionMode, setActionMode] = useState<'none' | 'refund' | 'apply'>('none');
  const [actionAmt, setActionAmt] = useState('');
  const [actionDate, setActionDate] = useState(getTodayISO());
  const [actionMethod, setActionMethod] = useState<PaymentMethod>(
    state.settings.defaultPaymentMethod
  );
  const [actionNote, setActionNote] = useState('');
  const [applyTxId, setApplyTxId] = useState('');
  const [billQuery, setBillQuery] = useState('');
  const [loanRepayOpen, setLoanRepayOpen] = useState(false);
  const [actionErr, setActionErr] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Support cross-module "Issue Advance / Loan" directly for a specific employee
  useEffect(() => {
    if (initialEmployeeId) {
      setPartyTypeFilter('employee');
      setAddKind('employee');
      setAddDialogStep('form');
      setQuickCreatePrefill('');
      setEmpId(initialEmployeeId);
      setLoanType('Salary Advance');
      setDate(getTodayISO());
      setAmount('');
      setMonthlyDeduction('');
      setMethod(state.settings.defaultPaymentMethod);
      setRefNo('');
      setNote('');
      setConfirmDuplicate(false);
      setFormErr('');
      setAddOpen(true);
      onClearInitialEmployeeId?.();
    }
  }, [initialEmployeeId, onClearInitialEmployeeId, state.settings.defaultPaymentMethod]);

  const customerById = useMemo(
    () => new Map(state.customers.map((c) => [c.id, c])),
    [state.customers]
  );
  const supplierById = useMemo(
    () => new Map(state.suppliers.map((s) => [s.id, s])),
    [state.suppliers]
  );
  const employeeById = useMemo(
    () => new Map(state.employees.map((e) => [e.id, e])),
    [state.employees]
  );

  // Build unified normalized ledger rows from existing PartyAdvances & EmployeeLoans
  const allRows = useMemo<UnifiedAdvanceRow[]>(() => {
    const partyRows: UnifiedAdvanceRow[] = state.advances.map((adv) => {
      const applied = getAdvanceAppliedAmount(adv, state.incomes, state.expenses);
      const refunded = getAdvanceRefundedAmount(adv);
      const avail = getAdvanceAvailableAmount(adv, state.incomes, state.expenses);
      const status: AdvanceStatus =
        avail <= 0 ? 'Settled' : applied > 0 || refunded > 0 ? 'Partial' : 'Open';
      return {
        kind: 'party',
        partyType: adv.type,
        txType: adv.type === 'customer' ? 'Customer Advance' : 'Supplier Advance',
        accountingClass:
          adv.type === 'customer' ? 'Customer Liability' : 'Supplier Prepaid Asset',
        id: adv.id,
        date: adv.date,
        partyId: adv.partyId,
        partyName: adv.partyName,
        method: adv.method,
        referenceNumber: adv.referenceNumber ?? '',
        note: adv.note ?? '',
        totalAmount: roundPaise(adv.amount),
        settledAmount: roundPaise(applied),
        refundedAmount: roundPaise(refunded),
        monthlyDeduction: 0,
        outstandingAmount: roundPaise(avail),
        status,
        partyAdvance: adv,
      };
    });

    const loanRows: UnifiedAdvanceRow[] = state.employeeLoans.map((loan) => {
      const repaid = getLoanRepaidAmount(loan);
      const out = getLoanOutstandingAmount(loan);
      const status: AdvanceStatus =
        out <= 0 ? 'Settled' : repaid > 0 ? 'Partial' : 'Open';
      return {
        kind: 'employee',
        partyType: 'employee',
        txType: loan.loanType,
        accountingClass: 'Employee Receivable',
        id: loan.id,
        date: loan.date,
        partyId: loan.employeeId,
        partyName: loan.employeeName,
        method: loan.method,
        referenceNumber: '',
        note: loan.note ?? '',
        totalAmount: roundPaise(loan.amount),
        settledAmount: roundPaise(repaid),
        refundedAmount: 0,
        monthlyDeduction: roundPaise(loan.monthlyDeduction),
        outstandingAmount: roundPaise(out),
        status,
        employeeLoan: loan,
      };
    });

    return [...partyRows, ...loanRows].sort(
      (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)
    );
  }, [state.advances, state.employeeLoans, state.incomes, state.expenses]);

  const partyFilterOptions = useMemo(() => {
    const names = new Set<string>();
    allRows.forEach((r) => {
      if (r.partyName.trim()) names.add(r.partyName.trim());
    });
    state.customers.forEach((c) => {
      if (!c.isWalkIn && c.name.trim()) names.add(c.name.trim());
    });
    state.suppliers.forEach((s) => {
      if (!s.isWalkIn && s.name.trim()) names.add(s.name.trim());
    });
    state.employees.forEach((e) => {
      if (e.name.trim()) names.add(e.name.trim());
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [allRows, state.customers, state.suppliers, state.employees]);

  const normalizedRange = useMemo(() => {
    if (!startDate || !endDate) return { start: startDate, end: endDate };
    return startDate <= endDate
      ? { start: startDate, end: endDate }
      : { start: endDate, end: startDate };
  }, [startDate, endDate]);

  const activeRangeLabel = useMemo(() => {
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
  }, [datePreset, normalizedRange, state.settings.dateFormat]);

  // Base list filtered by Search, Party autocomplete, Date Range (drives filter counts)
  const baseScopedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const partyQ = partyFilterName.trim().toLowerCase();
    const { start, end } = normalizedRange;

    return allRows.filter((row) => {
      if (q) {
        const hit =
          row.id.toLowerCase().includes(q) ||
          row.partyName.toLowerCase().includes(q) ||
          row.txType.toLowerCase().includes(q) ||
          row.note.toLowerCase().includes(q) ||
          row.referenceNumber.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (partyQ && !row.partyName.toLowerCase().includes(partyQ)) return false;
      if (start && row.date < start) return false;
      if (end && row.date > end) return false;
      return true;
    });
  }, [allRows, search, partyFilterName, normalizedRange]);

  const filteredRows = useMemo(() => {
    return baseScopedRows.filter((row) => {
      if (partyTypeFilter !== 'all' && row.partyType !== partyTypeFilter) return false;
      if (txTypeFilter !== 'All' && row.txType !== txTypeFilter) return false;
      if (statusFilter === 'Active' && row.outstandingAmount <= 0) return false;
      if (
        statusFilter !== 'All' &&
        statusFilter !== 'Active' &&
        row.status !== statusFilter
      ) {
        return false;
      }
      return true;
    });
  }, [baseScopedRows, partyTypeFilter, txTypeFilter, statusFilter]);

  // 4 Data-Connected, Filter-Responsive Summary Cards (no double-counting)
  const summary = useMemo(() => {
    let customerAdvBal = 0;
    let customerCount = 0;
    let supplierAdvBal = 0;
    let supplierCount = 0;
    let employeeLoanBal = 0;
    let employeeCount = 0;
    let activeCount = 0;

    filteredRows.forEach((row) => {
      if (row.outstandingAmount > 0) activeCount++;
      if (row.partyType === 'customer') {
        customerAdvBal += row.outstandingAmount;
        customerCount++;
      } else if (row.partyType === 'supplier') {
        supplierAdvBal += row.outstandingAmount;
        supplierCount++;
      } else {
        employeeLoanBal += row.outstandingAmount;
        employeeCount++;
      }
    });

    customerAdvBal = roundPaise(customerAdvBal);
    supplierAdvBal = roundPaise(supplierAdvBal);
    employeeLoanBal = roundPaise(employeeLoanBal);

    // Distinct sum across Customer Advances, Supplier Advances, Employee Loan Balances (no overlap)
    const totalOutstanding = roundPaise(customerAdvBal + supplierAdvBal + employeeLoanBal);
    const recoverableAssets = roundPaise(supplierAdvBal + employeeLoanBal);

    return {
      totalOutstanding,
      recoverableAssets,
      customerAdvBal,
      customerCount,
      supplierAdvBal,
      supplierCount,
      employeeLoanBal,
      employeeCount,
      activeCount,
    };
  }, [filteredRows]);

  const scopedCounts = useMemo(() => {
    let customer = 0;
    let supplier = 0;
    let employee = 0;
    let active = 0;
    let open = 0;
    let partial = 0;
    let settled = 0;

    baseScopedRows.forEach((row) => {
      if (row.partyType === 'customer') customer++;
      else if (row.partyType === 'supplier') supplier++;
      else employee++;

      if (partyTypeFilter !== 'all' && row.partyType !== partyTypeFilter) return;
      if (txTypeFilter !== 'All' && row.txType !== txTypeFilter) return;

      if (row.outstandingAmount > 0) active++;
      if (row.status === 'Open') open++;
      else if (row.status === 'Partial') partial++;
      else settled++;
    });

    const statusUniverse = open + partial + settled;

    return {
      all: baseScopedRows.length,
      customer,
      supplier,
      employee,
      statusUniverse,
      active,
      open,
      partial,
      settled,
    };
  }, [baseScopedRows, partyTypeFilter, txTypeFilter]);

  const activeFilterCount =
    (partyTypeFilter !== 'all' ? 1 : 0) +
    (txTypeFilter !== 'All' ? 1 : 0) +
    (statusFilter !== 'All' ? 1 : 0) +
    (partyFilterName ? 1 : 0) +
    (search ? 1 : 0) +
    (startDate || endDate || datePreset !== 'all' ? 1 : 0);

  const resetAllFilters = () => {
    setPartyTypeFilter('all');
    setTxTypeFilter('All');
    setStatusFilter('All');
    setPartyFilterName('');
    setSearch('');
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
  };

  const applyDatePreset = (preset: Exclude<DatePreset, 'custom'>) => {
    const bounds = resolveDatePresetBounds(preset);
    setDatePreset(preset);
    setStartDate(bounds.start);
    setEndDate(bounds.end);
  };

  // Keep transaction type filter coherent when selecting party type
  const handleSelectPartyType = (pt: PartyTypeFilter) => {
    setPartyTypeFilter(pt);
    if (pt === 'customer') setTxTypeFilter('All');
    else if (pt === 'supplier') setTxTypeFilter('All');
    else if (pt === 'employee') {
      if (txTypeFilter === 'Customer Advance' || txTypeFilter === 'Supplier Advance') {
        setTxTypeFilter('All');
      }
    }
  };

  // --- Add Form Context & Duplicate Protection ---
  const selectedPartySummary = useMemo(() => {
    if (addKind === 'employee' || !partyId) return null;
    const party =
      addKind === 'customer' ? customerById.get(partyId) : supplierById.get(partyId);
    if (!party || party.isWalkIn) return null;
    const pendingCount =
      addKind === 'customer'
        ? state.incomes.filter((t) => t.customerId === partyId && getIncomeBalance(t) > 0)
            .length
        : state.expenses.filter((t) => t.supplierId === partyId && getExpenseBalance(t) > 0)
            .length;
    const outstanding = roundPaise(
      getPartyOutstandingBalance(partyId, addKind, state.incomes, state.expenses)
    );
    const advanceAvail = roundPaise(
      getPartyAdvanceBalance(
        partyId,
        addKind,
        state.advances,
        state.incomes,
        state.expenses
      )
    );
    return {
      party,
      phone: party.phone,
      email: party.email,
      address: party.address,
      gstin: party.gstin,
      pendingCount,
      outstanding,
      advanceAvail,
    };
  }, [
    addKind,
    partyId,
    customerById,
    supplierById,
    state.incomes,
    state.expenses,
    state.advances,
  ]);

  const selectedEmpSummary = useMemo(() => {
    if (addKind !== 'employee' || !empId) return null;
    const emp = employeeById.get(empId);
    if (!emp) return null;
    const loanBal = roundPaise(getEmployeeOutstandingLoan(emp.id, state.employeeLoans));
    const monthAtt = getMonthAttendanceSummary(
      emp.id,
      getCurrentMonthISO(),
      state.attendance
    );
    const monthlySalary = roundPaise(emp.basicSalary + emp.allowances);
    return {
      emp,
      designation: emp.designation,
      department: emp.department,
      salary: monthlySalary,
      loanBal,
      monthAtt,
    };
  }, [addKind, empId, employeeById, state.employeeLoans, state.attendance]);

  const initAddKindDefaults = (nextKind: 'customer' | 'supplier' | 'employee') => {
    setAddKind(nextKind);
    setConfirmDuplicate(false);
    setFormErr('');
    if (nextKind === 'customer') {
      const first = state.customers.find((c) => !c.isWalkIn);
      setPartyId(first?.id ?? '');
    } else if (nextKind === 'supplier') {
      const first = state.suppliers.find((s) => !s.isWalkIn);
      setPartyId(first?.id ?? '');
    } else {
      setEmpId(state.employees.find((e) => e.status === 'Active')?.id ?? '');
    }
  };

  const openAddModal = (preferredKind?: 'customer' | 'supplier' | 'employee') => {
    const initialKind =
      preferredKind ?? (partyTypeFilter === 'all' ? 'customer' : partyTypeFilter);
    setAddDialogStep('form');
    setQuickCreatePrefill('');
    setDate(getTodayISO());
    setAmount('');
    setMonthlyDeduction('');
    setLoanType('Salary Advance');
    setMethod(state.settings.defaultPaymentMethod);
    setRefNo('');
    setNote('');
    initAddKindDefaults(initialKind);
    setAddOpen(true);
  };

  const numAmt = Math.max(0, roundPaise(Number(amount) || 0));

  const potentialDuplicateMatch = useMemo(() => {
    if (numAmt <= 0 || !date) return null;
    if (addKind === 'employee') {
      if (!empId) return null;
      return (
        state.employeeLoans.find(
          (l) =>
            l.employeeId === empId &&
            l.date === date &&
            l.loanType === loanType &&
            Math.abs(l.amount - numAmt) < 0.01
        ) ?? null
      );
    }
    if (!partyId) return null;
    return (
      state.advances.find(
        (a) =>
          a.type === addKind &&
          a.partyId === partyId &&
          a.date === date &&
          Math.abs(a.amount - numAmt) < 0.01
      ) ?? null
    );
  }, [addKind, empId, partyId, date, loanType, numAmt, state.employeeLoans, state.advances]);

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) {
      setFormErr('Select a date.');
      return;
    }
    if (numAmt <= 0) {
      setFormErr('Enter a valid positive amount.');
      return;
    }

    if (potentialDuplicateMatch && !confirmDuplicate) {
      setFormErr(
        `A matching record (${potentialDuplicateMatch.id}) already exists for this date and amount. Tick "Confirm repeat entry" below if intentional.`
      );
      return;
    }

    if (addKind === 'employee') {
      const emp = employeeById.get(empId);
      if (!emp) {
        setFormErr('Select or quick-add an employee.');
        return;
      }
      const ded = monthlyDeduction.trim()
        ? roundPaise(Number(monthlyDeduction) || 0)
        : numAmt;
      if (ded <= 0 || ded > numAmt) {
        setFormErr('Monthly payroll deduction must be between ₹1 and the loan amount.');
        return;
      }
      onIssueEmployeeLoan({
        date,
        employeeId: emp.id,
        employeeName: emp.name,
        loanType,
        amount: numAmt,
        method,
        monthlyDeduction: ded,
        note: note.trim(),
      });
      setAddOpen(false);
      return;
    }

    const party =
      addKind === 'customer' ? customerById.get(partyId) : supplierById.get(partyId);
    if (!party || party.isWalkIn) {
      setFormErr(`Select or quick-add a named ${addKind}.`);
      return;
    }
    onRecordPartyAdvance({
      type: addKind,
      date,
      partyId: party.id,
      partyName: party.name,
      amount: numAmt,
      method,
      referenceNumber: refNo.trim(),
      note: note.trim(),
    });
    setAddOpen(false);
  };

  // --- Detail Modal Helpers ---
  const selectedPartyAdv: PartyAdvance | null = selectedPartyAdvId
    ? state.advances.find((a) => a.id === selectedPartyAdvId) ?? null
    : null;

  const selectedPartyAdvOwner = useMemo(() => {
    if (!selectedPartyAdv) return null;
    return selectedPartyAdv.type === 'customer'
      ? customerById.get(selectedPartyAdv.partyId) ?? null
      : supplierById.get(selectedPartyAdv.partyId) ?? null;
  }, [selectedPartyAdv, customerById, supplierById]);

  const partyAdvAllocations = useMemo(() => {
    if (!selectedPartyAdv) return [];
    const txs =
      selectedPartyAdv.type === 'customer' ? state.incomes : state.expenses;
    const items: { txId: string; date: string; amount: number; desc: string }[] = [];
    txs.forEach((tx) => {
      tx.settlements.forEach((s) => {
        if (s.type === 'advance_adjustment' && s.advanceId === selectedPartyAdv.id) {
          items.push({
            txId: tx.id,
            date: s.date,
            amount: s.amount,
            desc: tx.description,
          });
        }
      });
    });
    return items;
  }, [selectedPartyAdv, state.incomes, state.expenses]);

  const openPartyBills = useMemo(() => {
    if (!selectedPartyAdv) return [];
    if (selectedPartyAdv.type === 'customer') {
      return state.incomes
        .filter((t) => t.customerId === selectedPartyAdv.partyId)
        .map((t) => ({
          id: t.id,
          date: t.date,
          desc: t.description,
          balance: getIncomeBalance(t),
        }))
        .filter((t) => t.balance > 0);
    }
    return state.expenses
      .filter((t) => t.supplierId === selectedPartyAdv.partyId)
      .map((t) => ({
        id: t.id,
        date: t.date,
        desc: t.description,
        balance: getExpenseBalance(t),
      }))
      .filter((t) => t.balance > 0);
  }, [selectedPartyAdv, state.incomes, state.expenses]);

  const selectedLoan: EmployeeLoan | null = selectedLoanId
    ? state.employeeLoans.find((l) => l.id === selectedLoanId) ?? null
    : null;

  const selectedLoanEmp = selectedLoan
    ? employeeById.get(selectedLoan.employeeId) ?? null
    : null;

  const openRowDetail = (row: UnifiedAdvanceRow, startInAction = false) => {
    setConfirmDelete(false);
    setActionErr('');
    setBillQuery('');
    if (row.kind === 'party' && row.partyAdvance) {
      setSelectedLoanId(null);
      setSelectedPartyAdvId(row.id);
      if (startInAction && row.outstandingAmount > 0) {
        const bills =
          row.partyType === 'customer'
            ? state.incomes
                .filter((t) => t.customerId === row.partyId)
                .map((t) => ({ id: t.id, balance: getIncomeBalance(t) }))
                .filter((t) => t.balance > 0)
            : state.expenses
                .filter((t) => t.supplierId === row.partyId)
                .map((t) => ({ id: t.id, balance: getExpenseBalance(t) }))
                .filter((t) => t.balance > 0);
        if (bills.length > 0) {
          setApplyTxId(bills[0].id);
          setActionAmt(String(Math.min(row.outstandingAmount, bills[0].balance)));
          setActionDate(getTodayISO());
          setActionMode('apply');
        } else {
          setActionAmt(String(row.outstandingAmount));
          setActionDate(getTodayISO());
          setActionMethod(state.settings.defaultPaymentMethod);
          setActionNote('');
          setActionMode('refund');
        }
      } else {
        setActionMode('none');
      }
    } else if (row.kind === 'employee' && row.employeeLoan) {
      setSelectedPartyAdvId(null);
      setSelectedLoanId(row.id);
      if (startInAction && row.outstandingAmount > 0) {
        setActionAmt(String(row.outstandingAmount));
        setActionDate(getTodayISO());
        setActionMethod(state.settings.defaultPaymentMethod);
        setActionNote('');
        setLoanRepayOpen(true);
      } else {
        setLoanRepayOpen(false);
      }
    }
  };

  const handleRefundSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPartyAdv) return;
    const avail = getAdvanceAvailableAmount(
      selectedPartyAdv,
      state.incomes,
      state.expenses
    );
    const val = roundPaise(Number(actionAmt) || 0);
    if (!actionDate) {
      setActionErr('Select a refund date.');
      return;
    }
    if (val <= 0) {
      setActionErr('Enter a positive refund amount.');
      return;
    }
    if (val > avail) {
      setActionErr(`Cannot exceed unused advance balance (${formatINR(avail)}).`);
      return;
    }
    onRefundPartyAdvance(selectedPartyAdv.id, {
      date: actionDate,
      amount: val,
      method: actionMethod,
      note: actionNote.trim() || 'Unused advance refunded',
    });
    setActionMode('none');
    setActionAmt('');
    setActionNote('');
    setActionErr('');
  };

  const handleApplyToBillSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPartyAdv) return;
    const avail = getAdvanceAvailableAmount(
      selectedPartyAdv,
      state.incomes,
      state.expenses
    );
    const targetBill = openPartyBills.find((b) => b.id === applyTxId);
    if (!targetBill) {
      setActionErr('Select an open invoice or bill belonging to this party.');
      return;
    }
    const val = roundPaise(Number(actionAmt) || 0);
    if (!actionDate) {
      setActionErr('Select an application date.');
      return;
    }
    if (val <= 0) {
      setActionErr('Enter a positive adjustment amount.');
      return;
    }
    const maxAllowed = roundPaise(Math.min(avail, targetBill.balance));
    if (val > maxAllowed) {
      setActionErr(`Cannot exceed ${formatINR(maxAllowed)}.`);
      return;
    }
    onApplyAdvanceToTransaction({
      type: selectedPartyAdv.type,
      advanceId: selectedPartyAdv.id,
      transactionId: targetBill.id,
      amount: val,
      date: actionDate,
    });
    setActionMode('none');
    setActionAmt('');
    setActionErr('');
  };

  const handleRepaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoan) return;
    const out = getLoanOutstandingAmount(selectedLoan);
    const val = roundPaise(Number(actionAmt) || 0);
    if (!actionDate) {
      setActionErr('Select a repayment date.');
      return;
    }
    if (val <= 0) {
      setActionErr('Enter a positive repayment amount.');
      return;
    }
    if (val > out) {
      setActionErr(`Cannot exceed outstanding balance (${formatINR(out)}).`);
      return;
    }
    onRepayEmployeeLoan(selectedLoan.id, {
      date: actionDate,
      amount: val,
      method: actionMethod,
      note: actionNote.trim() || 'Direct repayment',
    });
    setLoanRepayOpen(false);
    setActionAmt('');
    setActionNote('');
    setActionErr('');
  };

  const statementData = useMemo(() => {
    if (!statementRecord) return null;
    if (statementRecord.kind === 'party') {
      const adv = state.advances.find((a) => a.id === statementRecord.id);
      if (!adv) return null;
      const applied = getAdvanceAppliedAmount(adv, state.incomes, state.expenses);
      const refunded = getAdvanceRefundedAmount(adv);
      const avail = getAdvanceAvailableAmount(adv, state.incomes, state.expenses);
      const txs = adv.type === 'customer' ? state.incomes : state.expenses;
      const allocs: { id: string; date: string; amount: number; label: string }[] = [];
      txs.forEach((tx) => {
        tx.settlements.forEach((s) => {
          if (s.type === 'advance_adjustment' && s.advanceId === adv.id) {
            allocs.push({
              id: s.id,
              date: s.date,
              amount: s.amount,
              label: `Applied to ${tx.id} · ${tx.description}`,
            });
          }
        });
      });
      return {
        kind: 'party' as const,
        id: adv.id,
        date: adv.date,
        partyName: adv.partyName,
        subLabel:
          adv.type === 'customer'
            ? 'Customer Advance · Liability until applied'
            : 'Supplier Advance · Prepaid Asset until applied',
        method: adv.method,
        totalAmount: adv.amount,
        settledAmount: applied,
        refundedAmount: refunded,
        outstandingAmount: avail,
        note: adv.note ?? '',
        entries: [
          ...allocs.map((a) => ({
            id: a.id,
            date: a.date,
            label: a.label,
            amount: a.amount,
            positive: true,
          })),
          ...adv.refunds.map((rf) => ({
            id: rf.id,
            date: rf.date,
            label: `Refunded (${rf.method})${rf.note ? ` · ${rf.note}` : ''}`,
            amount: rf.amount,
            positive: false,
          })),
        ],
      };
    }

    const loan = state.employeeLoans.find((l) => l.id === statementRecord.id);
    if (!loan) return null;
    const repaid = getLoanRepaidAmount(loan);
    const out = getLoanOutstandingAmount(loan);
    const emp = employeeById.get(loan.employeeId);
    return {
      kind: 'employee' as const,
      id: loan.id,
      date: loan.date,
      partyName: loan.employeeName,
      subLabel: `${loan.loanType} · ${emp ? `${emp.id} · ${emp.designation}` : 'Employee Receivable'}`,
      method: loan.method,
      totalAmount: loan.amount,
      settledAmount: repaid,
      refundedAmount: 0,
      outstandingAmount: out,
      monthlyDeduction: loan.monthlyDeduction,
      note: loan.note ?? '',
      entries: loan.repayments.map((rep) => ({
        id: rep.id,
        date: rep.date,
        label: `${rep.source}${rep.payrollId ? ` (${rep.payrollId})` : ''}${
          rep.note ? ` · ${rep.note}` : ''
        }`,
        amount: rep.amount,
        positive: true,
      })),
    };
  }, [statementRecord, state.advances, state.employeeLoans, state.incomes, state.expenses, employeeById]);

  return (
    <div className="space-y-4">
      {/* ==================== HEADER STRIP ==================== */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 no-print">
        <div className="space-y-0.5">
          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#172033]">
            Advances &amp; Loans
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#64748B]">
            <span className="font-medium text-[#2563EB]">{activeRangeLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-num">{filteredRows.length} records</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openAddModal()}
            className="h-9 px-3.5 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] shadow-[0_1px_2px_rgba(37,99,235,0.2)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Advance / Loan</span>
          </button>
        </div>
      </section>

      {/* ==================== 4 INTERACTIVE SUMMARY CARDS ==================== */}
      <section
        aria-label="Advances and loans overview"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 no-print"
      >
        {/* Card 1: Total Outstanding Advances */}
        <button
          type="button"
          onClick={() => {
            setPartyTypeFilter('all');
            setTxTypeFilter('All');
          }}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            partyTypeFilter === 'all' && txTypeFilter === 'All'
              ? 'border-[#2563EB]/45'
              : 'border-[#E2E8F0] hover:border-[#2563EB]/35'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Total Outstanding
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#EEF2FF] text-[#172554] flex items-center justify-center shrink-0">
              <IndianRupee className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
            {formatINR(summary.totalOutstanding)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {summary.activeCount} active
            </span>
            <span className="font-num font-medium text-[#172554]">
              Assets {formatCompactINR(summary.recoverableAssets)}
            </span>
          </div>
        </button>

        {/* Card 2: Employee Loan Balances */}
        <button
          type="button"
          onClick={() => handleSelectPartyType(partyTypeFilter === 'employee' ? 'all' : 'employee')}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            partyTypeFilter === 'employee'
              ? 'border-[#D97706]/55'
              : 'border-[#E2E8F0] hover:border-[#D97706]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Employee Loans
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#FFFBEB] text-[#D97706] flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#D97706] mt-2.5">
            {formatINR(summary.employeeLoanBal)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {summary.employeeCount} {summary.employeeCount === 1 ? 'record' : 'records'}
            </span>
            <span className="font-medium text-[#D97706]">Payroll</span>
          </div>
        </button>

        {/* Card 3: Customer Advances */}
        <button
          type="button"
          onClick={() => handleSelectPartyType(partyTypeFilter === 'customer' ? 'all' : 'customer')}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            partyTypeFilter === 'customer'
              ? 'border-[#2563EB]/45'
              : 'border-[#E2E8F0] hover:border-[#2563EB]/35'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Customer Advances
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#2563EB] mt-2.5">
            {formatINR(summary.customerAdvBal)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {summary.customerCount} {summary.customerCount === 1 ? 'deposit' : 'deposits'}
            </span>
            <span className="font-medium text-[#2563EB]">Liability</span>
          </div>
        </button>

        {/* Card 4: Supplier Advances */}
        <button
          type="button"
          onClick={() => handleSelectPartyType(partyTypeFilter === 'supplier' ? 'all' : 'supplier')}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            partyTypeFilter === 'supplier'
              ? 'border-[#16A34A]/50'
              : 'border-[#E2E8F0] hover:border-[#16A34A]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Supplier Advances
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#ECFDF5] text-[#16A34A] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#16A34A] mt-2.5">
            {formatINR(summary.supplierAdvBal)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {summary.supplierCount} {summary.supplierCount === 1 ? 'prepaid' : 'prepaids'}
            </span>
            <span className="font-medium text-[#16A34A]">Prepaid</span>
          </div>
        </button>
      </section>

      {/* ==================== DATE RANGE & SMART FILTERS BAR ==================== */}
      <FilterToolbar ariaLabel="Advances and loans filters" className="no-print">
        <FilterSelect<DatePreset>
          value={datePreset}
          onChange={(val) => {
            if (val === 'custom') setDatePreset('custom');
            else applyDatePreset(val);
          }}
          ariaLabel="Date range presets"
          isActive={datePreset !== 'all'}
          options={[
            { value: 'all', label: 'All Time' },
            { value: 'month', label: 'This Month' },
            { value: '3m', label: 'Last 3M' },
            { value: 'fy', label: 'FY' },
            { value: 'custom', label: 'Custom' },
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

        <FilterSearch
          value={search}
          onChange={setSearch}
          placeholder="Search ref, party, employee, note..."
          ariaLabel="Search advances and loans"
          className="w-full sm:w-56"
        />

        <div className="relative w-full sm:w-44 shrink-0">
          <TextAutocomplete
            value={partyFilterName}
            options={partyFilterOptions}
            onChange={setPartyFilterName}
            placeholder="Filter party / employee..."
            emptyLabel="No matching party or staff"
            allowCreate={false}
            className={FILTER_AUTOCOMPLETE_CLASS}
          />
          {partyFilterName && (
            <button
              type="button"
              onClick={() => setPartyFilterName('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] z-10"
              aria-label="Clear party filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <FilterSelect<PartyTypeFilter>
          value={partyTypeFilter}
          onChange={handleSelectPartyType}
          ariaLabel="Filter by party type"
          isActive={partyTypeFilter !== 'all'}
          options={[
            { value: 'all', label: `All Parties (${scopedCounts.all})` },
            { value: 'customer', label: `Customers (${scopedCounts.customer})` },
            { value: 'supplier', label: `Suppliers (${scopedCounts.supplier})` },
            { value: 'employee', label: `Employees (${scopedCounts.employee})` },
          ]}
        />

        <FilterSelect<TxTypeFilter>
          value={txTypeFilter}
          onChange={(tt) => {
            setTxTypeFilter(tt);
            if (tt === 'Customer Advance') setPartyTypeFilter('customer');
            else if (tt === 'Supplier Advance') setPartyTypeFilter('supplier');
            else if (tt === 'Salary Advance' || tt === 'Staff Loan') {
              setPartyTypeFilter('employee');
            }
          }}
          ariaLabel="Filter by transaction type"
          isActive={txTypeFilter !== 'All'}
          options={[
            { value: 'All', label: 'All Types' },
            { value: 'Customer Advance', label: 'Customer Advance' },
            { value: 'Supplier Advance', label: 'Supplier Advance' },
            { value: 'Salary Advance', label: 'Salary Advance' },
            { value: 'Staff Loan', label: 'Staff Loan' },
          ]}
        />

        <FilterSelect<AdvanceStatusFilter>
          value={statusFilter}
          onChange={setStatusFilter}
          ariaLabel="Filter by status"
          isActive={statusFilter !== 'All'}
          options={[
            { value: 'All', label: `All (${scopedCounts.statusUniverse})` },
            { value: 'Active', label: `Active (${scopedCounts.active})` },
            { value: 'Open', label: `Open (${scopedCounts.open})` },
            { value: 'Partial', label: `Partial (${scopedCounts.partial})` },
            { value: 'Settled', label: `Settled (${scopedCounts.settled})` },
          ]}
        />

        <FilterMeta
          label={`${filteredRows.length} of ${allRows.length} shown`}
          onReset={activeFilterCount > 0 ? resetAllFilters : undefined}
        />
      </FilterToolbar>

      {/* ==================== ADVANCES & LOANS REGISTER TABLE ==================== */}
      <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                <th className="py-3 px-4 whitespace-nowrap">Reference</th>
                <th className="py-3 px-3 whitespace-nowrap">Date</th>
                <th className="py-3 px-3 whitespace-nowrap">Party / Employee</th>
                <th className="py-3 px-3 whitespace-nowrap">Type &amp; Accounting</th>
                <th className="py-3 px-3">Method &amp; Notes</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Total</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Applied / Repaid</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  Refund / Ded. Rate
                </th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Balance</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 px-4 text-center text-[#64748B]">
                    {allRows.length === 0 ? (
                      <div className="space-y-2.5 max-w-md mx-auto">
                        <div className="font-medium text-[#172033]">
                          No advances or employee loans recorded yet.
                        </div>
                        <p className="text-[12px] text-[#64748B]">
                          Record customer deposits, supplier prepaids, or employee salary
                          advances and loans to track balances and settlements.
                        </p>
                        <button
                          type="button"
                          onClick={() => openAddModal()}
                          className="mt-1 h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Record Advance / Loan</span>
                        </button>
                      </div>
                    ) : (
                      <div>
                        <div>No advances or loans match your current filters.</div>
                        {activeFilterCount > 0 && (
                          <button
                            type="button"
                            onClick={resetAllFilters}
                            className="mt-2 text-[12px] font-medium text-[#2563EB] hover:underline"
                          >
                            Reset Filters
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => openRowDetail(row)}
                    className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                      {row.id}
                    </td>
                    <td className="py-3 px-3 font-num text-[#64748B] whitespace-nowrap">
                      {formatIndianDate(row.date, state.settings.dateFormat)}
                    </td>
                    <td className="py-3 px-3 font-medium text-[#172033] whitespace-nowrap">
                      <div>{row.partyName}</div>
                      <div className="text-[11px] font-num text-[#64748B]">
                        {row.partyId}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-medium text-[#172033]">{row.txType}</div>
                      <div
                        className={`text-[11px] ${
                          row.partyType === 'customer'
                            ? 'text-[#2563EB]'
                            : row.partyType === 'supplier'
                            ? 'text-[#16A34A]'
                            : 'text-[#D97706]'
                        }`}
                      >
                        {row.accountingClass}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[#475569] max-w-[210px]">
                      <div className="truncate">
                        {row.method}
                        {row.referenceNumber ? ` · ${row.referenceNumber}` : ''}
                      </div>
                      {row.note && (
                        <div className="text-[11px] text-[#94A3B8] truncate">
                          {row.note}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-num font-semibold text-[#172033] whitespace-nowrap">
                      {formatINR(row.totalAmount)}
                    </td>
                    <td className="py-3 px-3 text-right font-num font-medium text-[#16A34A] whitespace-nowrap">
                      {row.settledAmount > 0 ? formatINR(row.settledAmount) : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-num text-[#64748B] whitespace-nowrap">
                      {row.kind === 'employee'
                        ? `${formatINR(row.monthlyDeduction)}/mo`
                        : row.refundedAmount > 0
                        ? formatINR(row.refundedAmount)
                        : '—'}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-num font-semibold whitespace-nowrap ${
                        row.outstandingAmount === 0
                          ? 'text-[#94A3B8]'
                          : row.partyType === 'customer'
                          ? 'text-[#2563EB]'
                          : row.partyType === 'supplier'
                          ? 'text-[#16A34A]'
                          : 'text-[#D97706]'
                      }`}
                    >
                      {row.outstandingAmount > 0 ? formatINR(row.outstandingAmount) : '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <AdvanceStatusIndicator status={row.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ==================== ADD ADVANCE / LOAN MODAL ==================== */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40 no-print"
          onClick={() => setAddOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[#172033]">
                  {addDialogStep === 'create_party'
                    ? addKind === 'customer'
                      ? 'New Customer'
                      : 'New Supplier'
                    : addDialogStep === 'create_employee'
                    ? 'New Employee'
                    : addKind === 'customer'
                    ? 'Record Customer Advance'
                    : addKind === 'supplier'
                    ? 'Record Supplier Advance'
                    : 'Issue Employee Advance / Loan'}
                </h2>
                {addDialogStep === 'form' && (
                  <div className="text-[11.5px] text-[#64748B]">
                    {addKind === 'customer'
                      ? 'Recorded as Customer Liability until applied to invoices'
                      : addKind === 'supplier'
                      ? 'Recorded as Supplier Prepaid Asset until applied to bills'
                      : 'Auto-integrates with monthly payroll loan deductions'}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (addDialogStep !== 'form') {
                    setAddDialogStep('form');
                  } else {
                    setAddOpen(false);
                  }
                }}
                className="text-[#64748B] hover:text-[#172033]"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addDialogStep === 'create_party' && addKind !== 'employee' ? (
              <QuickCreatePartyForm
                type={addKind}
                initialName={quickCreatePrefill}
                existingParties={addKind === 'customer' ? state.customers : state.suppliers}
                contextLabel={
                  addKind === 'customer' ? 'Customer Advance' : 'Supplier Advance'
                }
                onCancel={() => setAddDialogStep('form')}
                onSubmit={(payload) => {
                  const created =
                    addKind === 'customer'
                      ? onQuickCreateCustomer(payload as CustomerCreatePayload)
                      : onQuickCreateSupplier(payload as SupplierCreatePayload);
                  if (created) {
                    setPartyId(created.id);
                    setConfirmDuplicate(false);
                    setFormErr('');
                    setAddDialogStep('form');
                  }
                  return created;
                }}
              />
            ) : addDialogStep === 'create_employee' ? (
              <QuickCreateEmployeeForm
                initialName={quickCreatePrefill}
                existingEmployees={state.employees}
                onCancel={() => setAddDialogStep('form')}
                onSubmit={(payload) => {
                  const created = onQuickCreateEmployee(payload);
                  setEmpId(created.id);
                  setConfirmDuplicate(false);
                  setFormErr('');
                  setAddDialogStep('form');
                  return created;
                }}
              />
            ) : (
              <form
                onSubmit={handleSaveNew}
                className="p-5 space-y-3.5 overflow-y-auto flex-1"
              >
                {/* 3-Way Record Type Selector */}
                <div>
                  <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Advance / Loan Type *
                  </label>
                  <div className="grid grid-cols-3 gap-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] p-0.5">
                    {(
                      [
                        ['customer', 'Customer Advance'],
                        ['supplier', 'Supplier Advance'],
                        ['employee', 'Employee Loan'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => initAddKindDefaults(k)}
                        className={`h-8 px-2 text-[11.5px] font-medium rounded-[5px] transition-colors whitespace-nowrap ${
                          addKind === k
                            ? 'bg-[#172554] text-white'
                            : 'text-[#64748B] hover:text-[#172033]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {addKind !== 'employee' ? (
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        {addKind === 'customer' ? 'Customer *' : 'Supplier *'}
                      </label>
                      <PartyCombobox
                        type={addKind}
                        parties={addKind === 'customer' ? state.customers : state.suppliers}
                        selectedId={partyId}
                        advances={state.advances}
                        incomes={state.incomes}
                        expenses={state.expenses}
                        allowWalkIn={false}
                        onSelect={(p) => {
                          setPartyId(p.id);
                          setConfirmDuplicate(false);
                          setFormErr('');
                        }}
                        onRequestCreate={(prefill) => {
                          setQuickCreatePrefill(prefill);
                          setAddDialogStep('create_party');
                        }}
                      />
                    </div>

                    {selectedPartySummary && (
                      <div className="px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] space-y-1 text-[11.5px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[#64748B]">
                            {selectedPartySummary.phone && (
                              <span className="font-num text-[#172033]">
                                {selectedPartySummary.phone}
                              </span>
                            )}
                            {selectedPartySummary.email && (
                              <span>{selectedPartySummary.email}</span>
                            )}
                            {selectedPartySummary.gstin && (
                              <span className="font-num">
                                GSTIN: {selectedPartySummary.gstin}
                              </span>
                            )}
                            {!selectedPartySummary.phone &&
                              !selectedPartySummary.email &&
                              !selectedPartySummary.gstin && (
                                <span>
                                  {addKind === 'customer' ? 'Customer' : 'Supplier'} Profile
                                </span>
                              )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditingParty(selectedPartySummary.party)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline shrink-0"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        </div>
                        {selectedPartySummary.address && (
                          <div className="text-[#64748B] truncate">
                            {selectedPartySummary.address}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#E2E8F0]/70 font-num">
                          <span className="text-[#64748B]">
                            Pending {addKind === 'customer' ? 'Invoices' : 'Bills'} (
                            {selectedPartySummary.pendingCount}):{' '}
                            <strong className="text-[#D97706]">
                              {formatINR(selectedPartySummary.outstanding)}
                            </strong>
                          </span>
                          <span className="text-[#64748B]">
                            Existing Adv:{' '}
                            <strong className="text-[#2563EB]">
                              {formatINR(selectedPartySummary.advanceAvail)}
                            </strong>
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-7">
                        <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                          Employee *
                        </label>
                        <EmployeeCombobox
                          employees={state.employees}
                          loans={state.employeeLoans}
                          selectedId={empId}
                          onSelect={(emp) => {
                            setEmpId(emp.id);
                            setConfirmDuplicate(false);
                            setFormErr('');
                          }}
                          onRequestCreate={(prefill) => {
                            setQuickCreatePrefill(prefill);
                            setAddDialogStep('create_employee');
                          }}
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                          Loan Category
                        </label>
                        <div className="grid grid-cols-2 gap-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] p-0.5 h-9">
                          {(['Salary Advance', 'Staff Loan'] as const).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => {
                                setLoanType(t);
                                setConfirmDuplicate(false);
                              }}
                              className={`px-1.5 text-[11px] font-medium rounded-[5px] transition-colors ${
                                loanType === t
                                  ? 'bg-[#172554] text-white'
                                  : 'text-[#64748B] hover:text-[#172033]'
                              }`}
                            >
                              {t === 'Salary Advance' ? 'Salary Adv.' : 'Staff Loan'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {selectedEmpSummary && (
                      <div className="px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] space-y-1 text-[11.5px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[#64748B]">
                            <strong className="text-[#172033] font-medium">
                              {selectedEmpSummary.designation}
                            </strong>
                            {selectedEmpSummary.department
                              ? ` · ${selectedEmpSummary.department}`
                              : ''}
                          </span>
                          <span className="text-[#64748B] font-num">
                            Month Att:{' '}
                            <strong className="text-[#16A34A]">
                              P:{selectedEmpSummary.monthAtt.present}
                            </strong>{' '}
                            <span className="text-[#D97706]">
                              H:{selectedEmpSummary.monthAtt.halfDay}
                            </span>{' '}
                            <span className="text-[#2563EB]">
                              L:{selectedEmpSummary.monthAtt.leave}
                            </span>{' '}
                            <span className="text-[#DC2626]">
                              A:{selectedEmpSummary.monthAtt.absent}
                            </span>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#E2E8F0]/70 font-num">
                          <span className="text-[#64748B]">
                            Monthly Salary:{' '}
                            <strong className="text-[#172033]">
                              {formatINR(selectedEmpSummary.salary)}
                            </strong>
                          </span>
                          <span className="text-[#64748B]">
                            Active Loan Bal:{' '}
                            <strong className="text-[#D97706]">
                              {formatINR(selectedEmpSummary.loanBal)}
                            </strong>
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Date *
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => {
                        setDate(e.target.value);
                        setConfirmDuplicate(false);
                      }}
                      className="w-full h-9 px-2.5 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Amount (₹) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={amount}
                      onChange={(e) => {
                        setAmount(e.target.value);
                        setConfirmDuplicate(false);
                        setFormErr('');
                      }}
                      placeholder="0"
                      className="w-full h-9 px-3 text-[12px] font-num font-semibold border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Payment Method
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {PAYMENT_METHODS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMethod(m)}
                          className={`h-9 px-1.5 text-[11px] font-medium rounded-[6px] border transition-colors ${
                            method === m
                              ? 'bg-[#172554] text-white border-[#172554]'
                              : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#172033]'
                          }`}
                        >
                          {m === 'Bank Transfer' ? 'Bank' : m}
                        </button>
                      ))}
                    </div>
                  </div>
                  {addKind === 'employee' ? (
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Monthly Payroll Deduction (₹)
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={monthlyDeduction}
                        onChange={(e) => setMonthlyDeduction(e.target.value)}
                        placeholder={amount || 'Full amount'}
                        className="w-full h-9 px-2.5 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Reference No. (Optional)
                      </label>
                      <input
                        type="text"
                        value={refNo}
                        onChange={(e) => setRefNo(e.target.value)}
                        placeholder="UPI / NEFT Ref"
                        className="w-full h-9 px-2.5 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Purpose or terms"
                    className="w-full h-9 px-3 text-[12px] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                {potentialDuplicateMatch && (
                  <div className="px-3 py-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-[7px] space-y-1.5 text-[11.5px] text-[#92400E]">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                      <span>
                        Matching entry{' '}
                        <strong className="font-num">{potentialDuplicateMatch.id}</strong>{' '}
                        already recorded on{' '}
                        {formatIndianDate(date, state.settings.dateFormat)} for{' '}
                        <strong className="font-num">{formatINR(numAmt)}</strong>.
                      </span>
                    </div>
                    <label className="flex items-center gap-2 font-medium text-[#172033] cursor-pointer pl-6">
                      <input
                        type="checkbox"
                        checked={confirmDuplicate}
                        onChange={(e) => {
                          setConfirmDuplicate(e.target.checked);
                          if (e.target.checked) setFormErr('');
                        }}
                        className="w-3.5 h-3.5 accent-[#2563EB]"
                      />
                      <span>Confirm repeat entry (not an accidental duplicate)</span>
                    </label>
                  </div>
                )}

                {formErr && <p className="text-[12px] text-[#DC2626]">{formErr}</p>}

                <div className="pt-2.5 border-t border-[#E2E8F0] flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddOpen(false)}
                    className="h-9 px-4 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded-[7px] hover:text-[#172033]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px]"
                  >
                    {addKind === 'employee' ? 'Issue Advance / Loan' : 'Save Advance'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ==================== PARTY ADVANCE DETAIL MODAL ==================== */}
      {selectedPartyAdv && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40 no-print"
          onClick={() => setSelectedPartyAdvId(null)}
          role="dialog"
          aria-modal="true"
        >
          {(() => {
            const applied = getAdvanceAppliedAmount(
              selectedPartyAdv,
              state.incomes,
              state.expenses
            );
            const refunded = getAdvanceRefundedAmount(selectedPartyAdv);
            const avail = getAdvanceAvailableAmount(
              selectedPartyAdv,
              state.incomes,
              state.expenses
            );
            const advStatus: AdvanceStatus =
              avail <= 0 ? 'Settled' : applied > 0 || refunded > 0 ? 'Partial' : 'Open';

            return (
              <div
                className="w-full max-w-2xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="shrink-0 px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-[16px] font-semibold font-num text-[#172033]">
                        {selectedPartyAdv.id}
                      </h2>
                      <AdvanceStatusIndicator status={advStatus} />
                    </div>
                    <div className="text-[12px] text-[#64748B] flex flex-wrap items-center gap-x-2">
                      <span className="font-medium text-[#172033]">
                        {selectedPartyAdv.partyName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {selectedPartyAdv.type === 'customer'
                          ? 'Customer Advance (Liability)'
                          : 'Supplier Advance (Prepaid Asset)'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPartyAdvId(null)}
                    className="text-[#64748B] hover:text-[#172033]"
                    aria-label="Close advance detail"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4 overflow-y-auto flex-1">
                  {/* 3 Summary Tiles */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>Advance Total</span>
                        <Layers className="w-3.5 h-3.5 text-[#64748B]" />
                      </div>
                      <div className="text-[18px] font-semibold font-num text-[#172033] mt-1">
                        {formatINR(selectedPartyAdv.amount)}
                      </div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>Applied{refunded > 0 ? ' · Refunded' : ''}</span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                      </div>
                      <div className="text-[18px] font-semibold font-num text-[#16A34A] mt-1">
                        {formatINR(applied)}
                      </div>
                      {refunded > 0 && (
                        <div className="text-[11px] font-num text-[#64748B] mt-0.5">
                          Refunded {formatINR(refunded)}
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>Available Balance</span>
                        <Wallet className="w-3.5 h-3.5 text-[#2563EB]" />
                      </div>
                      <div
                        className={`text-[18px] font-semibold font-num mt-1 ${
                          avail > 0 ? 'text-[#2563EB]' : 'text-[#172033]'
                        }`}
                      >
                        {formatINR(avail)}
                      </div>
                    </div>
                  </div>

                  {/* Party Context Strip */}
                  <div className="px-3.5 py-2.5 bg-white border border-[#E2E8F0] rounded-[8px] flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-num">
                    <span className="text-[#64748B]">
                      {selectedPartyAdv.type === 'customer'
                        ? 'Open Customer Receivable: '
                        : 'Open Supplier Payable: '}
                      <strong className="text-[#D97706]">
                        {formatINR(
                          getPartyOutstandingBalance(
                            selectedPartyAdv.partyId,
                            selectedPartyAdv.type,
                            state.incomes,
                            state.expenses
                          )
                        )}
                      </strong>
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-[#64748B]">
                        Total Unused Adv:{' '}
                        <strong className="text-[#2563EB]">
                          {formatINR(
                            getPartyAdvanceBalance(
                              selectedPartyAdv.partyId,
                              selectedPartyAdv.type,
                              state.advances,
                              state.incomes,
                              state.expenses
                            )
                          )}
                        </strong>
                      </span>
                      {selectedPartyAdvOwner && !selectedPartyAdvOwner.isWalkIn && (
                        <button
                          type="button"
                          onClick={() => setEditingParty(selectedPartyAdvOwner)}
                          className="font-sans inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>
                            Edit{' '}
                            {selectedPartyAdv.type === 'customer'
                              ? 'Customer'
                              : 'Supplier'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Metadata Grid */}
                  <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
                    <div>
                      <div className="text-[11px] text-[#64748B]">Date</div>
                      <div className="font-num font-medium text-[#172033] mt-0.5">
                        {formatIndianDate(selectedPartyAdv.date, state.settings.dateFormat)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Payment Method</div>
                      <div className="font-medium text-[#172033] mt-0.5">
                        {selectedPartyAdv.method}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Reference No.</div>
                      <div className="font-num font-medium text-[#172033] mt-0.5">
                        {selectedPartyAdv.referenceNumber || '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Open Bills</div>
                      <div className="font-num font-medium text-[#172033] mt-0.5">
                        {openPartyBills.length} open
                      </div>
                    </div>
                    {selectedPartyAdv.note && (
                      <div className="col-span-2 sm:col-span-4 pt-2 border-t border-[#E2E8F0]">
                        <div className="text-[11px] text-[#64748B]">Notes</div>
                        <div className="text-[#172033] mt-0.5">
                          {selectedPartyAdv.note}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Allocation & Refund History + Inline Actions */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <h3 className="text-[12.5px] font-semibold text-[#172033]">
                        Allocation &amp; Refund History
                      </h3>
                    </div>

                    {actionMode === 'apply' && (
                      <form
                        onSubmit={handleApplyToBillSubmit}
                        className="mb-3 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] space-y-2.5"
                      >
                        <div className="text-[11.5px] font-semibold text-[#172033]">
                          Apply Advance to Pending{' '}
                          {selectedPartyAdv.type === 'customer'
                            ? 'Customer Invoice'
                            : 'Supplier Bill'}
                        </div>
                        {openPartyBills.length > 3 && (
                          <input
                            type="text"
                            value={billQuery}
                            onChange={(e) => setBillQuery(e.target.value)}
                            placeholder="Filter open bills by ID or description..."
                            className="w-full h-8 px-2.5 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                          />
                        )}
                        <div className="max-h-36 overflow-y-auto space-y-1">
                          {openPartyBills
                            .filter((b) => {
                              const qBill = billQuery.trim().toLowerCase();
                              if (!qBill) return true;
                              return (
                                b.id.toLowerCase().includes(qBill) ||
                                b.desc.toLowerCase().includes(qBill)
                              );
                            })
                            .map((b) => {
                              const isSelected = applyTxId === b.id;
                              return (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={() => {
                                    setApplyTxId(b.id);
                                    setActionAmt(String(Math.min(avail, b.balance)));
                                  }}
                                  className={`w-full px-3 py-2 text-left rounded-[6px] border flex items-center justify-between gap-2 text-[11.5px] transition-colors ${
                                    isSelected
                                      ? 'bg-emerald-50 border-[#16A34A] text-[#172033]'
                                      : 'bg-white border-[#E2E8F0] text-[#64748B] hover:border-[#2563EB]'
                                  }`}
                                >
                                  <div className="min-w-0 truncate">
                                    <span className="font-num font-semibold text-[#172033]">
                                      <HighlightMatch text={b.id} query={billQuery} />
                                    </span>{' '}
                                    · <HighlightMatch text={b.desc} query={billQuery} />
                                  </div>
                                  <span className="font-num font-semibold text-[#D97706] shrink-0">
                                    Due {formatINR(b.balance)}
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            min="1"
                            step="any"
                            autoFocus
                            value={actionAmt}
                            onChange={(e) => setActionAmt(e.target.value)}
                            placeholder="Amount"
                            className="h-8 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                          <input
                            type="date"
                            value={actionDate}
                            onChange={(e) => setActionDate(e.target.value)}
                            className="h-8 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                        </div>
                        {actionErr && <p className="text-[11px] text-[#DC2626]">{actionErr}</p>}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActionMode('none')}
                            className="h-7 px-2.5 text-[11px] bg-white border border-[#E2E8F0] rounded-[6px]"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="h-7 px-3 text-[11px] font-medium text-white bg-[#16A34A] hover:bg-green-700 rounded-[6px]"
                          >
                            Apply Advance
                          </button>
                        </div>
                      </form>
                    )}

                    {actionMode === 'refund' && (
                      <form
                        onSubmit={handleRefundSubmit}
                        className="mb-3 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] space-y-2.5"
                      >
                        <div className="text-[11.5px] font-semibold text-[#172033]">
                          Refund Unused Balance (Does not affect earned income or expense)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="number"
                            min="1"
                            step="any"
                            autoFocus
                            value={actionAmt}
                            onChange={(e) => setActionAmt(e.target.value)}
                            className="h-8 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                          <input
                            type="date"
                            value={actionDate}
                            onChange={(e) => setActionDate(e.target.value)}
                            className="h-8 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                          <div className="grid grid-cols-3 gap-1">
                            {PAYMENT_METHODS.map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setActionMethod(m)}
                                className={`h-8 px-1 text-[10px] font-medium rounded-[6px] border transition-colors ${
                                  actionMethod === m
                                    ? 'bg-[#172554] text-white border-[#172554]'
                                    : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#172033]'
                                }`}
                              >
                                {m === 'Bank Transfer' ? 'Bank' : m}
                              </button>
                            ))}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={actionNote}
                          onChange={(e) => setActionNote(e.target.value)}
                          placeholder="Refund note"
                          className="w-full h-8 px-2.5 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px]"
                        />
                        {actionErr && <p className="text-[11px] text-[#DC2626]">{actionErr}</p>}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActionMode('none')}
                            className="h-7 px-2.5 text-[11px] bg-white border border-[#E2E8F0] rounded-[6px]"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="h-7 px-3 text-[11px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px]"
                          >
                            Save Refund
                          </button>
                        </div>
                      </form>
                    )}

                    {partyAdvAllocations.length === 0 &&
                    selectedPartyAdv.refunds.length === 0 ? (
                      <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] text-[12px] text-[#64748B]">
                        No adjustments or refunds recorded yet.{' '}
                        {openPartyBills.length > 0
                          ? 'Use "Apply" above to settle an open bill.'
                          : `Apply this advance directly inside ${
                              selectedPartyAdv.type === 'customer'
                                ? 'Income'
                                : 'Expenditure'
                            }.`}
                      </div>
                    ) : (
                      <div className="border border-[#E2E8F0] rounded-[8px] divide-y divide-[#F1F5F9] text-[12px]">
                        {partyAdvAllocations.map((al, i) => (
                          <div
                            key={`${al.txId}-${i}`}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-medium text-[#172033]">
                                Applied to <span className="font-num">{al.txId}</span>
                              </div>
                              <div className="text-[11px] text-[#64748B] font-num">
                                {formatIndianDate(al.date, state.settings.dateFormat)} ·{' '}
                                {al.desc}
                              </div>
                            </div>
                            <span className="font-num font-semibold text-[#16A34A]">
                              {formatINR(al.amount)}
                            </span>
                          </div>
                        ))}
                        {selectedPartyAdv.refunds.map((rf) => (
                          <div
                            key={rf.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-medium text-[#172033]">
                                Refunded ({rf.method})
                              </div>
                              <div className="text-[11px] text-[#64748B] font-num">
                                {formatIndianDate(rf.date, state.settings.dateFormat)}
                                {rf.note ? ` · ${rf.note}` : ''}
                              </div>
                            </div>
                            <span className="font-num font-semibold text-[#64748B]">
                              {formatINR(rf.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {confirmDelete && (
                    <div className="p-3.5 bg-red-50 border border-red-200 rounded-[8px] flex items-center justify-between gap-3">
                      <span className="text-[12px] text-[#DC2626] font-medium">
                        {partyAdvAllocations.length > 0
                          ? 'Cannot delete an advance that is already applied to transactions.'
                          : 'Delete this advance record permanently?'}
                      </span>
                      <div className="flex gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="h-7 px-2.5 text-[11px] bg-white border border-[#E2E8F0] rounded-[6px]"
                        >
                          Cancel
                        </button>
                        {partyAdvAllocations.length === 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              onDeletePartyAdvance(selectedPartyAdv.id);
                              setSelectedPartyAdvId(null);
                            }}
                            className="h-7 px-3 text-[11px] font-medium text-white bg-[#DC2626] rounded-[6px]"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="shrink-0 px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#DC2626] hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setStatementRecord({ kind: 'party', id: selectedPartyAdv.id })
                      }
                      className="h-8 px-3 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] inline-flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#64748B]" />
                      <span>Print Statement</span>
                    </button>
                    {avail > 0 && actionMode === 'none' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionAmt(String(avail));
                          setActionDate(getTodayISO());
                          setActionMethod(state.settings.defaultPaymentMethod);
                          setActionNote('');
                          setActionErr('');
                          setActionMode('refund');
                        }}
                        className="h-8 px-3 text-[12px] font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-[6px] inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Record Refund</span>
                      </button>
                    )}
                    {avail > 0 && actionMode === 'none' && openPartyBills.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const firstBill = openPartyBills[0];
                          setApplyTxId(firstBill.id);
                          setBillQuery('');
                          setActionAmt(String(Math.min(avail, firstBill.balance)));
                          setActionDate(getTodayISO());
                          setActionErr('');
                          setActionMode('apply');
                        }}
                        className="h-8 px-3.5 text-[12px] font-medium text-white bg-[#16A34A] hover:bg-green-700 rounded-[6px] inline-flex items-center gap-1.5"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>
                          Apply to{' '}
                          {selectedPartyAdv.type === 'customer' ? 'Invoice' : 'Bill'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedPartyAdvId(null)}
                      className="h-8 px-4 text-[12px] font-medium text-white bg-[#172554] hover:bg-[#1E3A8A] rounded-[6px]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ==================== EMPLOYEE ADVANCE / LOAN DETAIL MODAL ==================== */}
      {selectedLoan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40 no-print"
          onClick={() => setSelectedLoanId(null)}
          role="dialog"
          aria-modal="true"
        >
          {(() => {
            const repaid = getLoanRepaidAmount(selectedLoan);
            const out = getLoanOutstandingAmount(selectedLoan);
            const loanStatus: AdvanceStatus =
              out <= 0 ? 'Settled' : repaid > 0 ? 'Partial' : 'Open';

            return (
              <div
                className="w-full max-w-2xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="shrink-0 px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-[16px] font-semibold font-num text-[#172033]">
                        {selectedLoan.id}
                      </h2>
                      <AdvanceStatusIndicator status={loanStatus} />
                    </div>
                    <div className="text-[12px] text-[#64748B] flex flex-wrap items-center gap-x-2">
                      <span className="font-medium text-[#172033]">
                        {selectedLoan.employeeName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedLoan.loanType}</span>
                      {selectedLoanEmp && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{selectedLoanEmp.designation}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedLoanId(null)}
                    className="text-[#64748B] hover:text-[#172033]"
                    aria-label="Close loan detail"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4 overflow-y-auto flex-1">
                  {/* 3 Summary Tiles */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>Issued Amount</span>
                        <Layers className="w-3.5 h-3.5 text-[#64748B]" />
                      </div>
                      <div className="text-[18px] font-semibold font-num text-[#172033] mt-1">
                        {formatINR(selectedLoan.amount)}
                      </div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>Repaid</span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                      </div>
                      <div className="text-[18px] font-semibold font-num text-[#16A34A] mt-1">
                        {formatINR(repaid)}
                      </div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>Outstanding</span>
                        <Wallet className="w-3.5 h-3.5 text-[#D97706]" />
                      </div>
                      <div
                        className={`text-[18px] font-semibold font-num mt-1 ${
                          out > 0 ? 'text-[#D97706]' : 'text-[#172033]'
                        }`}
                      >
                        {formatINR(out)}
                      </div>
                    </div>
                  </div>

                  {/* Metadata & Payroll Integration Strip */}
                  <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
                    <div>
                      <div className="text-[11px] text-[#64748B]">Issued Date</div>
                      <div className="font-num font-medium text-[#172033] mt-0.5">
                        {formatIndianDate(selectedLoan.date, state.settings.dateFormat)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Disbursement</div>
                      <div className="font-medium text-[#172033] mt-0.5">
                        {selectedLoan.method}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Monthly Payroll Ded.</div>
                      <div className="font-num font-medium text-[#172033] mt-0.5">
                        {formatINR(selectedLoan.monthlyDeduction)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Total Staff Loan Bal</div>
                      <div className="font-num font-medium text-[#D97706] mt-0.5">
                        {formatINR(
                          getEmployeeOutstandingLoan(
                            selectedLoan.employeeId,
                            state.employeeLoans
                          )
                        )}
                      </div>
                    </div>
                    {selectedLoan.note && (
                      <div className="col-span-2 sm:col-span-4 pt-2 border-t border-[#E2E8F0]">
                        <div className="text-[11px] text-[#64748B]">Notes</div>
                        <div className="text-[#172033] mt-0.5">{selectedLoan.note}</div>
                      </div>
                    )}
                  </div>

                  {/* Repayment & Payroll Deduction History */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <h3 className="text-[12.5px] font-semibold text-[#172033]">
                        Repayment &amp; Payroll Deduction History (
                        {selectedLoan.repayments.length})
                      </h3>
                    </div>

                    {loanRepayOpen && (
                      <form
                        onSubmit={handleRepaySubmit}
                        className="mb-3 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] space-y-2.5"
                      >
                        <div className="text-[11.5px] font-semibold text-[#172033]">
                          Record Direct Repayment (Auto-syncs unpaid Payroll deductions)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="number"
                            min="1"
                            step="any"
                            autoFocus
                            value={actionAmt}
                            onChange={(e) => setActionAmt(e.target.value)}
                            className="h-8 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                          <input
                            type="date"
                            value={actionDate}
                            onChange={(e) => setActionDate(e.target.value)}
                            className="h-8 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                          <div className="grid grid-cols-3 gap-1">
                            {PAYMENT_METHODS.map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setActionMethod(m)}
                                className={`h-8 px-1 text-[10px] font-medium rounded-[6px] border transition-colors ${
                                  actionMethod === m
                                    ? 'bg-[#172554] text-white border-[#172554]'
                                    : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#172033]'
                                }`}
                              >
                                {m === 'Bank Transfer' ? 'Bank' : m}
                              </button>
                            ))}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={actionNote}
                          onChange={(e) => setActionNote(e.target.value)}
                          placeholder="Repayment note"
                          className="w-full h-8 px-2.5 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px]"
                        />
                        {actionErr && <p className="text-[11px] text-[#DC2626]">{actionErr}</p>}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setLoanRepayOpen(false)}
                            className="h-7 px-2.5 text-[11px] bg-white border border-[#E2E8F0] rounded-[6px]"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="h-7 px-3 text-[11px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px]"
                          >
                            Confirm Repayment
                          </button>
                        </div>
                      </form>
                    )}

                    {selectedLoan.repayments.length === 0 ? (
                      <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] text-[12px] text-[#64748B]">
                        No repayments recorded yet. Scheduled monthly payroll deduction:{' '}
                        <span className="font-num font-semibold text-[#172033]">
                          {formatINR(selectedLoan.monthlyDeduction)}
                        </span>
                        .
                      </div>
                    ) : (
                      <div className="border border-[#E2E8F0] rounded-[8px] divide-y divide-[#F1F5F9] text-[12px]">
                        {selectedLoan.repayments.map((rep) => (
                          <div
                            key={rep.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-medium text-[#172033]">
                                {rep.source}
                                {rep.payrollId ? ` (${rep.payrollId})` : ''}
                              </div>
                              <div className="text-[11px] text-[#64748B] font-num">
                                {formatIndianDate(rep.date, state.settings.dateFormat)}
                                {rep.method ? ` · ${rep.method}` : ''}
                                {rep.note ? ` · ${rep.note}` : ''}
                              </div>
                            </div>
                            <span className="font-num font-semibold text-[#16A34A]">
                              +{formatINR(rep.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {confirmDelete && (
                    <div className="p-3.5 bg-red-50 border border-red-200 rounded-[8px] flex items-center justify-between gap-3">
                      <span className="text-[12px] text-[#DC2626] font-medium">
                        Delete this employee advance/loan record and sync unpaid payroll?
                      </span>
                      <div className="flex gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="h-7 px-2.5 text-[11px] bg-white border border-[#E2E8F0] rounded-[6px]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteEmployeeLoan(selectedLoan.id);
                            setSelectedLoanId(null);
                          }}
                          className="h-7 px-3 text-[11px] font-medium text-white bg-[#DC2626] rounded-[6px]"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="shrink-0 px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#DC2626] hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setStatementRecord({ kind: 'employee', id: selectedLoan.id })
                      }
                      className="h-8 px-3 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] inline-flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#64748B]" />
                      <span>Print Statement</span>
                    </button>
                    {out > 0 && !loanRepayOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionAmt(String(out));
                          setActionDate(getTodayISO());
                          setActionMethod(state.settings.defaultPaymentMethod);
                          setActionNote('');
                          setActionErr('');
                          setLoanRepayOpen(true);
                        }}
                        className="h-8 px-3.5 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px] inline-flex items-center gap-1.5"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Record Repayment</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedLoanId(null)}
                      className="h-8 px-4 text-[12px] font-medium text-white bg-[#172554] hover:bg-[#1E3A8A] rounded-[6px]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ==================== PRINT-READY ADVANCE / LOAN STATEMENT MODAL ==================== */}
      {statementData && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-[#172033]/45 print:static print:block print:p-0 print:bg-white"
          onClick={() => setStatementRecord(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[92vh] overflow-hidden print-full print:max-h-none print:overflow-visible"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="no-print shrink-0 px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#2563EB]" />
                <h3 className="text-[15px] font-semibold text-[#172033]">
                  Advance / Loan Statement Preview
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setStatementRecord(null)}
                className="text-[#64748B] hover:text-[#172033]"
                aria-label="Close statement preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1 print:overflow-visible">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-[16px] font-semibold text-[#172033]">
                    <Building2 className="w-4 h-4 text-[#172554]" />
                    <span>{state.settings.businessName}</span>
                  </div>
                  <div className="text-[11.5px] text-[#64748B]">
                    {state.settings.address}
                  </div>
                  <div className="text-[11px] font-num text-[#64748B]">
                    {state.settings.phone}
                    {state.settings.email ? ` · ${state.settings.email}` : ''}
                    {state.settings.gstin ? ` · GSTIN: ${state.settings.gstin}` : ''}
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-[13px] font-semibold text-[#172554]">
                    {statementData.kind === 'employee'
                      ? 'Staff Advance / Loan Statement'
                      : 'Advance Account Statement'}
                  </div>
                  <div className="text-[12px] font-num font-medium text-[#2563EB]">
                    {statementData.id}
                  </div>
                  <div className="text-[11px] font-num text-[#64748B]">
                    Date: {formatIndianDate(statementData.date, state.settings.dateFormat)}
                  </div>
                </div>
              </div>

              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] p-4 flex flex-wrap items-center justify-between gap-3 text-[12px]">
                <div>
                  <div className="text-[10.5px] text-[#64748B]">Account Holder</div>
                  <div className="font-semibold text-[#172033]">
                    {statementData.partyName}
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    {statementData.subLabel}
                  </div>
                </div>
                <div className="sm:text-right">
                  <div className="text-[10.5px] text-[#64748B]">Method</div>
                  <div className="font-medium text-[#172033]">{statementData.method}</div>
                  {statementData.kind === 'employee' &&
                    statementData.monthlyDeduction !== undefined && (
                      <div className="text-[11px] font-num text-[#64748B] mt-0.5">
                        Monthly Ded: {formatINR(statementData.monthlyDeduction)}
                      </div>
                    )}
                </div>
              </div>

              <div className="p-4 bg-[#172554] text-white rounded-[8px] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-[#DBEAFE]">
                    Remaining Balance
                  </div>
                  <div className="text-[11.5px] font-num text-[#DBEAFE] mt-0.5">
                    Original: {formatINR(statementData.totalAmount)} ·{' '}
                    {statementData.kind === 'employee' ? 'Repaid' : 'Applied'}:{' '}
                    {formatINR(statementData.settledAmount)}
                    {statementData.refundedAmount > 0
                      ? ` · Refunded: ${formatINR(statementData.refundedAmount)}`
                      : ''}
                  </div>
                </div>
                <div className="text-[22px] font-semibold font-num">
                  {formatINR(statementData.outstandingAmount)}
                </div>
              </div>

              {statementData.note && (
                <div className="text-[12px] text-[#475569]">
                  <span className="text-[#64748B] font-medium">Notes: </span>
                  {statementData.note}
                </div>
              )}

              {statementData.entries.length > 0 && (
                <div className="text-[11.5px] space-y-1.5 border-t border-[#E2E8F0] pt-3">
                  <div className="font-semibold text-[#172033]">
                    Settlement &amp; Adjustment Log
                  </div>
                  {statementData.entries.map((ent) => (
                    <div
                      key={ent.id}
                      className="flex justify-between font-num text-[#475569]"
                    >
                      <span>
                        {formatIndianDate(ent.date, state.settings.dateFormat)} ·{' '}
                        {ent.label}
                      </span>
                      <span
                        className={`font-semibold ${
                          ent.positive ? 'text-[#16A34A]' : 'text-[#64748B]'
                        }`}
                      >
                        {formatINR(ent.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-[#F1F5F9] text-[10.5px] text-[#64748B] flex items-center justify-between">
                <span>
                  Computer-generated statement · {state.settings.businessName}
                </span>
                <span className="font-num">{statementData.id}</span>
              </div>
            </div>

            <div className="no-print shrink-0 px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-3.5 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5 text-[#64748B]" />
                <span>Print / Save PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setStatementRecord(null)}
                className="h-9 px-4 text-[12px] font-medium text-white bg-[#172554] hover:bg-[#1E3A8A] rounded-[7px]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PARTY EDIT MODAL ==================== */}
      <PartyEditModal
        party={editingParty}
        allPartiesOfType={
          editingParty?.type === 'supplier' ? state.suppliers : state.customers
        }
        onClose={() => setEditingParty(null)}
        onSaveCustomer={onUpdateCustomer}
        onSaveSupplier={onUpdateSupplier}
      />
    </div>
  );
}
