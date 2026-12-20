import { Fragment, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  IndianRupee,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppState,
  Employee,
  PAYMENT_METHODS,
  PaymentMethod,
  PayrollRecord,
  SettlementStatus,
} from '../types/paytamil';
import {
  computeDraftPayrollForEmployee,
  formatCompactINR,
  formatIndianDate,
  formatINR,
  formatMonthLabel,
  getCurrentMonthISO,
  getEmployeeOutstandingLoan,
  getLoanOutstandingAmount,
  getMonthAttendanceSummary,
  getPayrollBalance,
  getPayrollPaid,
  getPayrollStatus,
  getTodayISO,
} from '../utils/accounting';
import { StatusText } from './StatusText';
import { TextAutocomplete } from './TextAutocomplete';
import {
  FILTER_AUTOCOMPLETE_CLASS,
  FilterMeta,
  FilterSearch,
  FilterSelect,
  FilterToolbar,
} from './FilterToolbar';

interface PayrollViewProps {
  state: AppState;
  onSyncMonthPayroll: (month: string) => void;
  onUpdatePayrollDraft: (record: PayrollRecord) => void;
  onRecordSalaryPayment: (
    payrollId: string,
    payload: {
      date: string;
      amount: number;
      method: PaymentMethod;
      referenceNumber: string;
      note: string;
    }
  ) => void;
  onQuickCreateEmployee: (payload: {
    name: string;
    phone: string;
    designation: string;
    basicSalary: number;
    allowances: number;
  }) => Employee;
}

type PayrollStatusFilter = 'All' | 'ToPay' | SettlementStatus;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function shiftMonthISO(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return getCurrentMonthISO();
  const dt = new Date(y, m - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function getPayrollLifecycleLabel(rec: PayrollRecord): string {
  const paid = getPayrollPaid(rec);
  const status = getPayrollStatus(rec);
  if (status === 'Paid') return 'Paid · Settled';
  if (status === 'Partial') return 'Generated · Partial';
  if (paid === 0 && !rec.loanDeductionApplied) return 'Draft · Unpaid';
  return 'Generated · Pending';
}

function getExpectedElapsedWorkingDays(month: string, maxPerMonth: number): number {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return maxPerMonth;
  const today = new Date();
  const currentYM = getCurrentMonthISO();
  const daysInMonth = new Date(y, m, 0).getDate();
  const limitDay =
    month === currentYM ? Math.min(today.getDate(), daysInMonth) : daysInMonth;

  let working = 0;
  for (let d = 1; d <= limitDay; d++) {
    if (new Date(y, m - 1, d).getDay() !== 0) working++;
  }
  return Math.min(working, maxPerMonth);
}

export function PayrollView({
  state,
  onSyncMonthPayroll,
  onUpdatePayrollDraft,
  onRecordSalaryPayment,
  onQuickCreateEmployee,
}: PayrollViewProps) {
  const currentMonthISO = getCurrentMonthISO();
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<PayrollStatusFilter>('All');

  // Detail modal
  const [detailPayrollId, setDetailPayrollId] = useState<string | null>(null);

  // Payment box inside detail modal
  const [payBoxOpen, setPayBoxOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [paidDate, setPaidDate] = useState(getTodayISO());
  const [payMethod, setPayMethod] = useState<PaymentMethod>(
    state.settings.defaultPaymentMethod
  );
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payErr, setPayErr] = useState('');

  // Inline adjustment inside detail modal
  const [editMode, setEditMode] = useState(false);
  const [editAllowances, setEditAllowances] = useState('');
  const [editOtherDed, setEditOtherDed] = useState('');
  const [editLoanDed, setEditLoanDed] = useState('');
  const [editErr, setEditErr] = useState('');

  // Guided Payroll Generation & Preview modal
  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [genMonth, setGenMonth] = useState(currentMonthISO);
  const [expandedPreviewEmpId, setExpandedPreviewEmpId] = useState<string | null>(null);

  // Payslip modal
  const [payslipId, setPayslipId] = useState<string | null>(null);

  // Quick Add Employee modal
  const [quickEmpOpen, setQuickEmpOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newSalary, setNewSalary] = useState('15000');
  const [quickErr, setQuickErr] = useState('');

  const activeEmployees = useMemo(
    () => state.employees.filter((e) => e.status === 'Active'),
    [state.employees]
  );

  const employeeById = useMemo(
    () => new Map(state.employees.map((e) => [e.id, e])),
    [state.employees]
  );

  // Deduplicate defensively by employeeId per month when reading
  const monthRecords = useMemo(() => {
    const seen = new Set<string>();
    const out: PayrollRecord[] = [];
    state.payroll
      .filter((p) => p.month === selectedMonth)
      .sort((a, b) => a.employeeId.localeCompare(b.employeeId))
      .forEach((p) => {
        if (!seen.has(p.employeeId)) {
          seen.add(p.employeeId);
          out.push(p);
        }
      });
    return out;
  }, [state.payroll, selectedMonth]);

  const departmentFilterOptions = useMemo(() => {
    const depts = new Set<string>();
    monthRecords.forEach((r) => {
      if (r.department.trim()) depts.add(r.department.trim());
    });
    activeEmployees.forEach((e) => {
      if (e.department.trim()) depts.add(e.department.trim());
    });
    return Array.from(depts).sort((a, b) => a.localeCompare(b));
  }, [monthRecords, activeEmployees]);

  const designationOptions = useMemo(() => {
    const base = [
      'Sales Executive',
      'Accountant',
      'Store Keeper',
      'Billing Clerk',
      'Delivery Executive',
      'Staff Associate',
    ];
    return Array.from(new Set([...base, ...state.employees.map((e) => e.designation)]));
  }, [state.employees]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    const deptQ = departmentFilter.trim().toLowerCase();

    return monthRecords.filter((rec) => {
      const status = getPayrollStatus(rec);
      const balance = getPayrollBalance(rec);

      if (statusFilter === 'ToPay' && balance <= 0) return false;
      if (
        statusFilter !== 'All' &&
        statusFilter !== 'ToPay' &&
        status !== statusFilter
      ) {
        return false;
      }

      if (deptQ && !rec.department.toLowerCase().includes(deptQ)) return false;

      if (q) {
        const hit =
          rec.id.toLowerCase().includes(q) ||
          rec.employeeId.toLowerCase().includes(q) ||
          rec.employeeName.toLowerCase().includes(q) ||
          rec.designation.toLowerCase().includes(q) ||
          rec.department.toLowerCase().includes(q);
        if (!hit) return false;
      }

      return true;
    });
  }, [monthRecords, search, departmentFilter, statusFilter]);

  // 4 Interactive Summary Cards reflect currently selected payroll period AND active filters
  const filteredSummary = useMemo(() => {
    let gross = 0;
    let totalDeductions = 0;
    let netTotal = 0;
    let paidTotal = 0;
    let pendingTotal = 0;
    let toPayCount = 0;
    let paidCount = 0;
    let partialCount = 0;

    filteredRecords.forEach((r) => {
      const paid = getPayrollPaid(r);
      const bal = getPayrollBalance(r);
      const status = getPayrollStatus(r);
      gross += r.basicSalary + r.allowances;
      totalDeductions += r.attendanceDeduction + r.otherDeductions + r.loanDeduction;
      netTotal += r.netSalary;
      paidTotal += paid;
      pendingTotal += bal;
      if (bal > 0) toPayCount++;
      if (status === 'Paid') paidCount++;
      if (status === 'Partial') partialCount++;
    });

    const settledPercent =
      netTotal > 0 ? Math.round((paidTotal / netTotal) * 100) : 0;

    return {
      gross,
      totalDeductions,
      netTotal,
      paidTotal,
      pendingTotal,
      toPayCount,
      paidCount,
      partialCount,
      totalCount: filteredRecords.length,
      settledPercent,
    };
  }, [filteredRecords]);

  // Full-month status counts for segmented filter labels
  const monthStatusCounts = useMemo(() => {
    let toPay = 0;
    let pending = 0;
    let partial = 0;
    let paid = 0;
    monthRecords.forEach((r) => {
      const st = getPayrollStatus(r);
      if (getPayrollBalance(r) > 0) toPay++;
      if (st === 'Pending') pending++;
      else if (st === 'Partial') partial++;
      else if (st === 'Paid') paid++;
    });
    return { total: monthRecords.length, toPay, pending, partial, paid };
  }, [monthRecords]);

  // Guided Payroll Generation Preview for `genMonth` (strictly mirrors App.tsx + accounting.ts formulas)
  const generationPreview = useMemo(() => {
    const existingByEmp = new Map(
      state.payroll
        .filter((p) => p.month === genMonth)
        .map((p) => [p.employeeId, p])
    );
    const workingDays = state.settings.workingDaysPerMonth;
    const expectedDays = getExpectedElapsedWorkingDays(genMonth, workingDays);

    let newCount = 0;
    let syncCount = 0;
    let lockedCount = 0;
    let missingInfoCount = 0;
    let totalGross = 0;
    let totalNet = 0;
    let totalDeductions = 0;

    const rows = activeEmployees.map((emp) => {
      const existing = existingByEmp.get(emp.id);
      const att = getMonthAttendanceSummary(emp.id, genMonth, state.attendance);
      const payableDays = att.present + att.leave + att.halfDay * 0.5;
      const perDayBasic = emp.basicSalary / Math.max(1, workingDays);

      let mode: 'new' | 'sync' | 'locked' = 'new';
      let previewRec: PayrollRecord;

      if (existing) {
        if (getPayrollPaid(existing) > 0) {
          mode = 'locked';
          lockedCount++;
          previewRec = existing;
        } else {
          mode = 'sync';
          syncCount++;
          const attDed = Math.round((att.absent + att.halfDay * 0.5) * perDayBasic);
          let loanId = existing.loanId;
          let loanDeduction = existing.loanDeduction;
          if (!existing.loanDeductionApplied) {
            const activeLoans = state.employeeLoans.filter(
              (l) => l.employeeId === emp.id && getLoanOutstandingAmount(l) > 0
            );
            const primaryLoan = activeLoans[0];
            const loanOut = primaryLoan ? getLoanOutstandingAmount(primaryLoan) : 0;
            const maxBeforeLoan = Math.max(
              0,
              emp.basicSalary + existing.allowances - attDed - existing.otherDeductions
            );
            loanId = primaryLoan?.id;
            loanDeduction = primaryLoan
              ? Math.min(primaryLoan.monthlyDeduction || loanOut, loanOut, maxBeforeLoan)
              : 0;
          }
          const netSalary = Math.max(
            0,
            emp.basicSalary +
              existing.allowances -
              attDed -
              existing.otherDeductions -
              loanDeduction
          );
          previewRec = {
            ...existing,
            workingDays,
            presentDays: att.present,
            halfDays: att.halfDay,
            leaveDays: att.leave,
            absentDays: att.absent,
            attendanceDeduction: attDed,
            loanId,
            loanDeduction,
            netSalary,
          };
        }
      } else {
        mode = 'new';
        newCount++;
        previewRec = computeDraftPayrollForEmployee(
          emp,
          genMonth,
          workingDays,
          state.attendance,
          state.employeeLoans,
          `PREVIEW-${emp.id}`
        );
      }

      const warnings: string[] = [];
      if (att.recordedDays === 0) {
        warnings.push('No attendance logged for this month');
      } else if (att.recordedDays < expectedDays) {
        warnings.push(
          `${expectedDays - att.recordedDays} working day(s) unmarked in Attendance`
        );
      }
      if (!emp.bankAccount.trim()) {
        warnings.push('Bank account not added');
      }
      if (warnings.length > 0) missingInfoCount++;

      const rowGross = previewRec.basicSalary + previewRec.allowances;
      const rowDed =
        previewRec.attendanceDeduction +
        previewRec.otherDeductions +
        previewRec.loanDeduction;

      totalGross += rowGross;
      totalDeductions += rowDed;
      totalNet += previewRec.netSalary;

      return {
        emp,
        mode,
        att,
        payableDays,
        perDayBasic,
        previewRec,
        rowGross,
        rowDed,
        warnings,
        outstandingLoan: getEmployeeOutstandingLoan(emp.id, state.employeeLoans),
      };
    });

    const allLocked =
      activeEmployees.length > 0 && lockedCount === activeEmployees.length;

    return {
      rows,
      newCount,
      syncCount,
      lockedCount,
      missingInfoCount,
      totalGross,
      totalDeductions,
      totalNet,
      allLocked,
      existingCount: existingByEmp.size,
      expectedDays,
    };
  }, [
    activeEmployees,
    genMonth,
    state.payroll,
    state.attendance,
    state.employeeLoans,
    state.settings.workingDaysPerMonth,
  ]);

  const detailRecord = detailPayrollId
    ? state.payroll.find((p) => p.id === detailPayrollId) ?? null
    : null;

  const detailEmployee = detailRecord
    ? employeeById.get(detailRecord.employeeId) ?? null
    : null;

  const payslipRecord = payslipId
    ? state.payroll.find((p) => p.id === payslipId) ?? null
    : null;

  const payslipEmployee = payslipRecord
    ? employeeById.get(payslipRecord.employeeId) ?? null
    : null;

  const openGenerateModal = () => {
    setGenMonth(selectedMonth);
    setExpandedPreviewEmpId(null);
    setGenerateModalOpen(true);
  };

  const handleConfirmGenerate = () => {
    if (genMonth > currentMonthISO || activeEmployees.length === 0) return;
    if (generationPreview.allLocked) return;
    onSyncMonthPayroll(genMonth);
    setSelectedMonth(genMonth);
    setGenerateModalOpen(false);
  };

  const openDetail = (rec: PayrollRecord, openPayImmediately = false) => {
    const bal = getPayrollBalance(rec);
    setDetailPayrollId(rec.id);
    setEditMode(false);
    setEditErr('');
    setPayErr('');
    setPayAmount(bal > 0 ? String(bal) : '');
    setPaidDate(getTodayISO());
    setPayMethod(state.settings.defaultPaymentMethod);
    setPayRef('');
    setPayNote('');
    setPayBoxOpen(openPayImmediately && bal > 0);
  };

  const startAdjust = (rec: PayrollRecord) => {
    if (getPayrollBalance(rec) <= 0) return;
    setEditAllowances(String(rec.allowances));
    setEditOtherDed(String(rec.otherDeductions));
    setEditLoanDed(String(rec.loanDeduction));
    setEditErr('');
    setPayBoxOpen(false);
    setEditMode(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailRecord) return;
    if (getPayrollBalance(detailRecord) <= 0) {
      setEditErr('Fully paid payroll records cannot be edited.');
      return;
    }

    const allow = Math.max(0, Number(editAllowances) || 0);
    const other = Math.max(0, Number(editOtherDed) || 0);
    const loanDed = detailRecord.loanDeductionApplied
      ? detailRecord.loanDeduction
      : Math.max(0, Number(editLoanDed) || 0);

    const maxLoan = getEmployeeOutstandingLoan(
      detailRecord.employeeId,
      state.employeeLoans
    );
    if (!detailRecord.loanDeductionApplied && loanDed > maxLoan) {
      setEditErr(
        `Loan deduction cannot exceed outstanding balance (${formatINR(maxLoan)}).`
      );
      return;
    }

    const gross = detailRecord.basicSalary + allow;
    const totalDed = detailRecord.attendanceDeduction + other + loanDed;
    if (totalDed > gross) {
      setEditErr('Total deductions cannot exceed gross salary.');
      return;
    }

    const nextNet = gross - totalDed;
    const alreadyPaid = getPayrollPaid(detailRecord);
    if (nextNet < alreadyPaid) {
      setEditErr(
        `Net salary (${formatINR(nextNet)}) cannot be less than already paid (${formatINR(
          alreadyPaid
        )}).`
      );
      return;
    }

    onUpdatePayrollDraft({
      ...detailRecord,
      allowances: allow,
      otherDeductions: other,
      loanDeduction: loanDed,
      netSalary: nextNet,
    });
    setEditMode(false);
    setEditErr('');
  };

  const handleConfirmPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailRecord) return;
    const balance = getPayrollBalance(detailRecord);
    if (balance <= 0) {
      setPayErr('This salary is already fully paid.');
      return;
    }

    const amt = Number(payAmount) || 0;
    if (!paidDate) {
      setPayErr('Select a payment date.');
      return;
    }
    if (amt <= 0) {
      setPayErr('Enter a positive payment amount.');
      return;
    }
    if (amt > balance) {
      setPayErr(
        `Payment cannot exceed remaining balance (${formatINR(balance)}).`
      );
      return;
    }

    onRecordSalaryPayment(detailRecord.id, {
      date: paidDate,
      amount: amt,
      method: payMethod,
      referenceNumber: payRef.trim(),
      note:
        payNote.trim() ||
        (amt === balance ? 'Final salary settlement' : 'Partial salary payment'),
    });
    setPayBoxOpen(false);
    setPayAmount('');
    setPayRef('');
    setPayNote('');
    setPayErr('');
  };

  const handleQuickAddEmp = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    const sal = Number(newSalary) || 0;
    if (trimmedName.length < 2) {
      setQuickErr('Enter employee full name (min 2 characters).');
      return;
    }
    if (
      state.employees.some(
        (emp) => emp.name.trim().toLowerCase() === trimmedName.toLowerCase()
      )
    ) {
      setQuickErr('An employee with this name already exists.');
      return;
    }
    if (sal <= 0) {
      setQuickErr('Enter valid monthly basic salary.');
      return;
    }
    onQuickCreateEmployee({
      name: trimmedName,
      phone: newPhone.trim(),
      designation: newRole.trim() || 'Staff Associate',
      basicSalary: sal,
      allowances: 0,
    });
    setQuickEmpOpen(false);
    setNewName('');
    setNewRole('');
    setNewPhone('');
    setQuickErr('');
  };

  const activeFilterCount =
    (search ? 1 : 0) + (departmentFilter ? 1 : 0) + (statusFilter !== 'All' ? 1 : 0);

  return (
    <div className="space-y-4">
      {/* ==================== HEADER STRIP ==================== */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 no-print">
        <div className="space-y-0.5">
          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#172033]">
            Payroll
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#64748B]">
            <span className="font-medium text-[#2563EB]">
              {formatMonthLabel(selectedMonth)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-num">
              {state.settings.workingDaysPerMonth} working days/mo
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setQuickEmpOpen(true)}
            className="h-9 px-3.5 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#64748B]" />
            <span>Quick Add Employee</span>
          </button>

          <button
            type="button"
            onClick={openGenerateModal}
            className="h-9 px-3.5 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] shadow-[0_1px_2px_rgba(37,99,235,0.2)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>
              {monthRecords.length === 0
                ? 'Generate Payroll'
                : 'Review & Sync Payroll'}
            </span>
          </button>
        </div>
      </section>

      {/* ==================== 4 INTERACTIVE SUMMARY CARDS ==================== */}
      <section
        aria-label="Payroll overview"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 no-print"
      >
        {/* Card 1: Total Payroll */}
        <button
          type="button"
          onClick={() => setStatusFilter('All')}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            statusFilter === 'All'
              ? 'border-[#2563EB]/45'
              : 'border-[#E2E8F0] hover:border-[#2563EB]/35'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Total Payroll
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <IndianRupee className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
            {formatINR(filteredSummary.netTotal)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              Gross {formatCompactINR(filteredSummary.gross)}
            </span>
            <span className="font-num font-medium text-[#64748B]">
              Ded. {formatCompactINR(filteredSummary.totalDeductions)}
            </span>
          </div>
        </button>

        {/* Card 2: Employees to Be Paid */}
        <button
          type="button"
          onClick={() => setStatusFilter('ToPay')}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            statusFilter === 'ToPay'
              ? 'border-[#2563EB]/45'
              : 'border-[#E2E8F0] hover:border-[#2563EB]/35'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              To Be Paid
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#EEF2FF] text-[#172554] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
            {filteredSummary.toPayCount}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              of {filteredSummary.totalCount}
            </span>
            <span className="font-num font-medium text-[#16A34A]">
              {filteredSummary.paidCount} paid
            </span>
          </div>
        </button>

        {/* Card 3: Paid Amount */}
        <button
          type="button"
          onClick={() => setStatusFilter('Paid')}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            statusFilter === 'Paid'
              ? 'border-[#16A34A]/50'
              : 'border-[#E2E8F0] hover:border-[#16A34A]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Paid
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#ECFDF5] text-[#16A34A] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#16A34A] mt-2.5">
            {formatINR(filteredSummary.paidTotal)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {filteredSummary.paidCount} paid · {filteredSummary.partialCount} part
            </span>
            <span className="font-num font-medium text-[#16A34A]">
              {filteredSummary.settledPercent}%
            </span>
          </div>
        </button>

        {/* Card 4: Pending Amount */}
        <button
          type="button"
          onClick={() => setStatusFilter('Pending')}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            statusFilter === 'Pending'
              ? 'border-[#D97706]/55'
              : 'border-[#E2E8F0] hover:border-[#D97706]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Pending
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#FFFBEB] text-[#D97706] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`text-[24px] font-semibold font-num tracking-[-0.02em] mt-2.5 ${
              filteredSummary.pendingTotal > 0 ? 'text-[#D97706]' : 'text-[#172033]'
            }`}
          >
            {formatINR(filteredSummary.pendingTotal)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B]">
              {filteredSummary.pendingTotal > 0 ? 'Remaining' : 'Settled'}
            </span>
            <span className="font-num font-medium text-[#D97706]">
              {filteredSummary.toPayCount} due
            </span>
          </div>
        </button>
      </section>

      {/* ==================== PERIOD SELECTOR & SMART FILTERS BAR ==================== */}
      <FilterToolbar ariaLabel="Payroll filters" className="no-print">
        {/* Month / Year Selector */}
        <div className="inline-flex items-center bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-[6px] h-8 px-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedMonth(shiftMonthISO(selectedMonth, -1))}
            className="h-7 w-7 flex items-center justify-center text-[#64748B] hover:text-[#172033] rounded-[4px] hover:bg-[#F8FAFC] transition-colors"
            aria-label="Previous payroll month"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <input
            type="month"
            max={currentMonthISO}
            value={selectedMonth}
            onChange={(e) => {
              if (e.target.value) setSelectedMonth(e.target.value);
            }}
            aria-label="Select payroll month and year"
            className="h-7 px-1.5 text-[11.5px] font-num font-medium bg-transparent text-[#172033] focus:outline-none"
          />
          <button
            type="button"
            disabled={selectedMonth >= currentMonthISO}
            onClick={() => setSelectedMonth(shiftMonthISO(selectedMonth, 1))}
            className="h-7 w-7 flex items-center justify-center text-[#64748B] hover:text-[#172033] disabled:opacity-40 disabled:cursor-not-allowed rounded-[4px] hover:bg-[#F8FAFC] transition-colors"
            aria-label="Next payroll month"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {selectedMonth !== currentMonthISO && (
          <button
            type="button"
            onClick={() => setSelectedMonth(currentMonthISO)}
            className="h-8 px-2.5 text-[11.5px] font-medium text-[#2563EB] bg-white border border-[#2563EB]/30 hover:bg-[#EFF6FF] rounded-[6px] transition-colors whitespace-nowrap shrink-0"
          >
            Current Month
          </button>
        )}

        <FilterSearch
          value={search}
          onChange={setSearch}
          placeholder="Search ID, name, role..."
          ariaLabel="Search payroll records"
          className="w-full sm:w-52"
        />

        <div className="relative w-full sm:w-44 shrink-0">
          <TextAutocomplete
            value={departmentFilter}
            options={departmentFilterOptions}
            onChange={setDepartmentFilter}
            placeholder="Filter department..."
            emptyLabel="No matching department"
            allowCreate={false}
            className={FILTER_AUTOCOMPLETE_CLASS}
          />
          {departmentFilter && (
            <button
              type="button"
              onClick={() => setDepartmentFilter('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] z-10"
              aria-label="Clear department filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <FilterSelect<PayrollStatusFilter>
          value={statusFilter}
          onChange={setStatusFilter}
          ariaLabel="Filter by payment status"
          isActive={statusFilter !== 'All'}
          options={[
            { value: 'All', label: `All (${monthStatusCounts.total})` },
            { value: 'ToPay', label: `To Pay (${monthStatusCounts.toPay})` },
            { value: 'Pending', label: `Pending (${monthStatusCounts.pending})` },
            { value: 'Partial', label: `Partial (${monthStatusCounts.partial})` },
            { value: 'Paid', label: `Paid (${monthStatusCounts.paid})` },
          ]}
        />

        <FilterMeta
          label={`${filteredRecords.length} of ${monthRecords.length} shown`}
          onReset={
            activeFilterCount > 0
              ? () => {
                  setSearch('');
                  setDepartmentFilter('');
                  setStatusFilter('All');
                }
              : undefined
          }
        />
      </FilterToolbar>

      {/* ==================== PAYROLL REGISTER TABLE ==================== */}
      <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                <th className="py-3 px-4 whitespace-nowrap">Employee</th>
                <th className="py-3 px-3 whitespace-nowrap">Department</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Basic Salary</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Allowances</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Deductions</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Net Salary</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Paid / Due</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-[#64748B]">
                    {monthRecords.length === 0 ? (
                      <div className="space-y-2.5 max-w-md mx-auto">
                        <div className="font-medium text-[#172033]">
                          No payroll generated for {formatMonthLabel(selectedMonth)} yet.
                        </div>
                        <p className="text-[12px] text-[#64748B]">
                          Preview eligible employees, attendance payable days, and active
                          loan deductions before generating this cycle.
                        </p>
                        <button
                          type="button"
                          onClick={openGenerateModal}
                          className="mt-1 h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] inline-flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Generate {formatMonthLabel(selectedMonth)} Payroll</span>
                        </button>
                      </div>
                    ) : (
                      <div>
                        <div>No payroll records match your current search or filter.</div>
                        {activeFilterCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearch('');
                              setDepartmentFilter('');
                              setStatusFilter('All');
                            }}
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
                filteredRecords.map((rec) => {
                  const paid = getPayrollPaid(rec);
                  const balance = getPayrollBalance(rec);
                  const status = getPayrollStatus(rec);
                  const totalDed =
                    rec.attendanceDeduction + rec.otherDeductions + rec.loanDeduction;
                  const attOtherDed = rec.attendanceDeduction + rec.otherDeductions;

                  return (
                    <tr
                      key={rec.id}
                      onClick={() => openDetail(rec)}
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-[7px] bg-[#EEF2FF] text-[#172554] text-[11px] font-semibold flex items-center justify-center shrink-0">
                            {getInitials(rec.employeeName)}
                          </span>
                          <div className="min-w-0">
                            <div className="font-medium text-[#172033]">
                              {rec.employeeName}
                            </div>
                            <div className="text-[11px] font-num text-[#64748B]">
                              <span className="text-[#2563EB] font-medium">
                                {rec.employeeId}
                              </span>{' '}
                              · {rec.designation}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-[#172033]">{rec.department}</div>
                        <div className="text-[11px] font-num text-[#64748B]">
                          P:{rec.presentDays} H:{rec.halfDays} L:{rec.leaveDays} A:
                          {rec.absentDays}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-num text-[#172033] whitespace-nowrap">
                        {formatINR(rec.basicSalary)}
                      </td>

                      <td className="py-3 px-3 text-right font-num text-[#64748B] whitespace-nowrap">
                        {rec.allowances > 0 ? formatINR(rec.allowances) : '—'}
                      </td>

                      <td className="py-3 px-3 text-right font-num whitespace-nowrap">
                        {totalDed > 0 ? (
                          <div>
                            <div className="text-[#DC2626] font-medium">
                              -{formatINR(totalDed)}
                            </div>
                            <div className="text-[10.5px] text-[#64748B]">
                              {attOtherDed > 0 ? `LOP ${formatCompactINR(attOtherDed)}` : ''}
                              {attOtherDed > 0 && rec.loanDeduction > 0 ? ' · ' : ''}
                              {rec.loanDeduction > 0
                                ? `Loan ${formatCompactINR(rec.loanDeduction)}`
                                : ''}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-num font-semibold text-[#172033] whitespace-nowrap">
                        {formatINR(rec.netSalary)}
                      </td>

                      <td className="py-3 px-3 text-right font-num whitespace-nowrap">
                        {paid > 0 ? (
                          <div>
                            <div className="text-[#16A34A] font-medium">
                              {formatINR(paid)}
                            </div>
                            {balance > 0 && (
                              <div className="text-[10.5px] text-[#D97706]">
                                Due {formatINR(balance)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-[#D97706] font-medium">
                            Due {formatINR(balance)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div>
                          <StatusText status={status} />
                          <div className="text-[10.5px] text-[#64748B] mt-0.5">
                            {getPayrollLifecycleLabel(rec)}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ==================== GUIDED PAYROLL GENERATION & PREVIEW MODAL ==================== */}
      {generateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40 no-print"
          onClick={() => setGenerateModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-3xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="shrink-0 px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[#172033]">
                  Guided Payroll Generation &amp; Preview
                </h3>
                <p className="text-[12px] text-[#64748B] mt-0.5">
                  Automatically pulls salary structures, Attendance payable days, and active
                  staff loan deductions
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGenerateModalOpen(false)}
                className="text-[#64748B] hover:text-[#172033]"
                aria-label="Close payroll generator"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Period Selector & Cycle Status */}
            <div className="shrink-0 px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="text-[12px] font-medium text-[#64748B]">
                    Payroll Month:
                  </label>
                  <input
                    type="month"
                    max={currentMonthISO}
                    value={genMonth}
                    onChange={(e) => {
                      if (e.target.value) {
                        setGenMonth(e.target.value);
                        setExpandedPreviewEmpId(null);
                      }
                    }}
                    className="h-9 px-3 text-[12px] font-num font-medium bg-white border border-[#E2E8F0] rounded-[7px]"
                  />
                  <span className="text-[12px] text-[#64748B] font-num">
                    {generationPreview.existingCount === 0
                      ? 'New cycle · 0 existing records'
                      : `${generationPreview.newCount} new · ${generationPreview.syncCount} unpaid sync · ${generationPreview.lockedCount} paid locked`}
                  </span>
                </div>

                <div className="text-right font-num">
                  <div className="text-[11px] text-[#64748B]">
                    Preview Net Payroll ({formatMonthLabel(genMonth)})
                  </div>
                  <div className="text-[16px] font-semibold text-[#172033]">
                    {formatINR(generationPreview.totalNet)}
                  </div>
                </div>
              </div>

              {/* Missing / Incomplete Information Banner */}
              {generationPreview.missingInfoCount > 0 && (
                <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-[8px] px-3.5 py-2.5 flex items-start gap-2 text-[12px] text-[#92400E]">
                  <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-num">
                      {generationPreview.missingInfoCount}
                    </strong>{' '}
                    {generationPreview.missingInfoCount === 1
                      ? 'employee has'
                      : 'employees have'}{' '}
                    unmarked working days or incomplete bank details. Unmarked days are not
                    deducted automatically—click any row below to inspect calculations
                    before confirming.
                  </div>
                </div>
              )}

              {generationPreview.allLocked && (
                <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-[8px] px-3.5 py-2.5 text-[12px] text-[#1D4ED8]">
                  All active employees for {formatMonthLabel(genMonth)} already have
                  recorded salary payments. Duplicate generation is blocked to protect
                  completed payouts.
                </div>
              )}
            </div>

            {/* Preview Table */}
            <div className="flex-1 overflow-y-auto">
              {generationPreview.rows.length === 0 ? (
                <div className="p-10 text-center text-[12.5px] text-[#64748B]">
                  No active employees found. Register an active employee first to generate
                  payroll.
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B] z-10">
                    <tr>
                      <th className="py-2.5 px-4 whitespace-nowrap">Employee</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Action</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">
                        Payable Days
                      </th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Gross</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">
                        Deductions
                      </th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap">
                        Net Salary
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-[12px]">
                    {generationPreview.rows.map((item) => {
                      const isExpanded = expandedPreviewEmpId === item.emp.id;
                      const hasWarnings = item.warnings.length > 0;
                      return (
                        <Fragment key={item.emp.id}>
                          <tr
                            onClick={() =>
                              setExpandedPreviewEmpId(isExpanded ? null : item.emp.id)
                            }
                            className={`cursor-pointer transition-colors ${
                              hasWarnings
                                ? 'bg-[#FFFBEB]/35 hover:bg-[#FFFBEB]/65'
                                : 'hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <ChevronDown
                                  className={`w-3.5 h-3.5 text-[#64748B] transition-transform shrink-0 ${
                                    isExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                                <div>
                                  <div className="font-medium text-[#172033]">
                                    {item.emp.name}{' '}
                                    <span className="font-num text-[11px] text-[#2563EB]">
                                      ({item.emp.id})
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-[#64748B]">
                                    {item.emp.department} · {item.emp.designation}
                                  </div>
                                  {hasWarnings && (
                                    <div className="text-[10.5px] text-[#B45309] mt-0.5">
                                      {item.warnings.join(' · ')}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="py-2.5 px-3 whitespace-nowrap text-[11.5px]">
                              {item.mode === 'new' && (
                                <span className="font-medium text-[#2563EB]">
                                  New Draft
                                </span>
                              )}
                              {item.mode === 'sync' && (
                                <span className="font-medium text-[#D97706]">
                                  Sync Unpaid
                                </span>
                              )}
                              {item.mode === 'locked' && (
                                <span className="font-medium text-[#16A34A]">
                                  Paid (Locked)
                                </span>
                              )}
                            </td>

                            <td className="py-2.5 px-3 text-right font-num whitespace-nowrap">
                              <div className="text-[#172033]">
                                {item.payableDays} / {state.settings.workingDaysPerMonth}
                              </div>
                              <div className="text-[10.5px] text-[#64748B]">
                                P:{item.att.present} H:{item.att.halfDay} L:{item.att.leave}{' '}
                                A:{item.att.absent}
                              </div>
                            </td>

                            <td className="py-2.5 px-3 text-right font-num text-[#172033] whitespace-nowrap">
                              {formatINR(item.rowGross)}
                            </td>

                            <td className="py-2.5 px-3 text-right font-num text-[#DC2626] whitespace-nowrap">
                              {item.rowDed > 0 ? `-${formatINR(item.rowDed)}` : '—'}
                            </td>

                            <td className="py-2.5 px-4 text-right font-num font-semibold text-[#172033] whitespace-nowrap">
                              {formatINR(item.previewRec.netSalary)}
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr key={`${item.emp.id}-detail`} className="bg-[#F8FAFC]">
                              <td colSpan={6} className="px-5 py-3.5 border-t border-[#E2E8F0]">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[11.5px]">
                                  <div className="space-y-1">
                                    <div className="font-semibold text-[#172033]">
                                      Salary Structure
                                    </div>
                                    <div className="flex justify-between text-[#64748B]">
                                      <span>Basic Salary</span>
                                      <span className="font-num text-[#172033]">
                                        {formatINR(item.previewRec.basicSalary)}
                                      </span>
                                    </div>
                                    <div className="flex justify-between text-[#64748B]">
                                      <span>Allowances</span>
                                      <span className="font-num text-[#172033]">
                                        {formatINR(item.previewRec.allowances)}
                                      </span>
                                    </div>
                                    <div className="flex justify-between text-[#64748B]">
                                      <span>Per-Day Basic Rate</span>
                                      <span className="font-num text-[#172033]">
                                        {formatINR(Math.round(item.perDayBasic))}/day
                                      </span>
                                    </div>
                                  </div>

                                  <div className="space-y-1">
                                    <div className="font-semibold text-[#172033]">
                                      Attendance &amp; LOP
                                    </div>
                                    <div className="flex justify-between text-[#64748B]">
                                      <span>Recorded / Expected</span>
                                      <span className="font-num text-[#172033]">
                                        {item.att.recordedDays} /{' '}
                                        {generationPreview.expectedDays} days
                                      </span>
                                    </div>
                                    <div className="flex justify-between text-[#64748B]">
                                      <span>Unpaid Units (A + 0.5H)</span>
                                      <span className="font-num text-[#172033]">
                                        {item.att.absent + item.att.halfDay * 0.5} days
                                      </span>
                                    </div>
                                    <div className="flex justify-between text-[#64748B]">
                                      <span>Attendance Deduction</span>
                                      <span className="font-num text-[#DC2626]">
                                        {formatINR(item.previewRec.attendanceDeduction)}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="space-y-1">
                                    <div className="font-semibold text-[#172033]">
                                      Loans &amp; Payout Target
                                    </div>
                                    <div className="flex justify-between text-[#64748B]">
                                      <span>Outstanding Loan</span>
                                      <span className="font-num text-[#172033]">
                                        {formatINR(item.outstandingLoan)}
                                      </span>
                                    </div>
                                    <div className="flex justify-between text-[#64748B]">
                                      <span>Loan Deduction</span>
                                      <span className="font-num text-[#D97706]">
                                        {formatINR(item.previewRec.loanDeduction)}
                                      </span>
                                    </div>
                                    <div className="flex justify-between text-[#64748B]">
                                      <span>Bank A/C</span>
                                      <span className="font-num text-[#172033]">
                                        {item.emp.bankAccount || 'Missing'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Footer */}
            <div className="shrink-0 px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11.5px] font-num text-[#64748B]">
                Gross {formatINR(generationPreview.totalGross)} · Deductions{' '}
                {formatINR(generationPreview.totalDeductions)} · Net{' '}
                <strong className="text-[#172033]">
                  {formatINR(generationPreview.totalNet)}
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setGenerateModalOpen(false)}
                  className="h-9 px-4 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded-[7px] hover:text-[#172033]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    activeEmployees.length === 0 ||
                    generationPreview.allLocked ||
                    genMonth > currentMonthISO
                  }
                  onClick={handleConfirmGenerate}
                  className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#94A3B8] disabled:cursor-not-allowed rounded-[7px] inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {generationPreview.existingCount === 0
                      ? `Confirm & Generate ${formatMonthLabel(genMonth)}`
                      : `Confirm & Sync ${formatMonthLabel(genMonth)}`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== QUICK ADD EMPLOYEE MODAL ==================== */}
      {quickEmpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40 no-print"
          onClick={() => setQuickEmpOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h3 className="text-[16px] font-semibold text-[#172033]">
                  Quick Add Employee
                </h3>
                <div className="text-[11.5px] text-[#64748B]">
                  Adds active employee to directory and current payroll cycle
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickEmpOpen(false)}
                className="text-[#64748B] hover:text-[#172033]"
                aria-label="Close quick add employee"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleQuickAddEmp} className="p-5 space-y-3.5 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      setQuickErr('');
                    }}
                    placeholder="e.g., Senthil Kumar"
                    className="w-full h-9 px-3 text-[12px] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Designation
                  </label>
                  <TextAutocomplete
                    value={newRole}
                    options={designationOptions}
                    onChange={setNewRole}
                    placeholder="Staff Associate"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+91 ..."
                    className="w-full h-9 px-3 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Basic Salary (₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newSalary}
                    onChange={(e) => {
                      setNewSalary(e.target.value);
                      setQuickErr('');
                    }}
                    className="w-full h-9 px-3 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>
              {quickErr && <p className="text-[12px] text-[#DC2626]">{quickErr}</p>}
              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickEmpOpen(false)}
                  className="h-9 px-4 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded-[6px] hover:text-[#172033]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px]"
                >
                  Add &amp; Sync to Payroll
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== PAYROLL DETAILS, BREAKDOWN & PAYMENT MODAL ==================== */}
      {detailRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40 no-print"
          onClick={() => setDetailPayrollId(null)}
          role="dialog"
          aria-modal="true"
        >
          {(() => {
            const paid = getPayrollPaid(detailRecord);
            const balance = getPayrollBalance(detailRecord);
            const status = getPayrollStatus(detailRecord);
            const gross = detailRecord.basicSalary + detailRecord.allowances;
            const totalDed =
              detailRecord.attendanceDeduction +
              detailRecord.otherDeductions +
              detailRecord.loanDeduction;
            const payableDays =
              detailRecord.presentDays +
              detailRecord.leaveDays +
              detailRecord.halfDays * 0.5;
            const perDayRate = Math.round(
              detailRecord.basicSalary / Math.max(1, detailRecord.workingDays)
            );
            const unpaidUnits = detailRecord.absentDays + detailRecord.halfDays * 0.5;
            const outstandingLoan = getEmployeeOutstandingLoan(
              detailRecord.employeeId,
              state.employeeLoans
            );

            return (
              <div
                className="w-full max-w-2xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="shrink-0 px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-[9px] bg-[#172554] text-white text-[14px] font-semibold flex items-center justify-center shrink-0">
                      {getInitials(detailRecord.employeeName)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[16px] font-semibold text-[#172033] truncate">
                          {detailRecord.employeeName}
                        </h3>
                        <span className="font-num text-[12px] font-medium text-[#2563EB]">
                          {detailRecord.employeeId}
                        </span>
                        <span className="text-[#CBD5E1]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-num text-[11.5px] text-[#64748B]">
                          {detailRecord.id}
                        </span>
                      </div>
                      <div className="text-[12px] text-[#64748B] truncate">
                        {formatMonthLabel(detailRecord.month)} · {detailRecord.designation} ·{' '}
                        {detailRecord.department}
                        {detailEmployee?.bankAccount
                          ? ` · A/C ${detailEmployee.bankAccount}`
                          : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailPayrollId(null)}
                    className="p-1.5 text-[#64748B] hover:text-[#172033] rounded-[6px] hover:bg-[#F8FAFC]"
                    aria-label="Close payroll details"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Body */}
                <div className="p-5 space-y-4 overflow-y-auto flex-1">
                  {/* Top 4 Summary Tiles */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                    <div>
                      <div className="text-[11px] text-[#64748B]">Gross Salary</div>
                      <div className="text-[15px] font-semibold font-num text-[#172033] mt-0.5">
                        {formatINR(gross)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Total Deductions</div>
                      <div className="text-[15px] font-semibold font-num text-[#DC2626] mt-0.5">
                        {totalDed > 0 ? `-${formatINR(totalDed)}` : formatINR(0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Net Payable</div>
                      <div className="text-[15px] font-semibold font-num text-[#2563EB] mt-0.5">
                        {formatINR(detailRecord.netSalary)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Balance &amp; Status</div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className={`text-[15px] font-semibold font-num ${
                            balance > 0 ? 'text-[#D97706]' : 'text-[#16A34A]'
                          }`}
                        >
                          {formatINR(balance)}
                        </span>
                        <StatusText status={status} />
                      </div>
                    </div>
                  </div>

                  {/* Attendance & Payable Days Verification Strip */}
                  <div className="border border-[#E2E8F0] rounded-[8px] px-4 py-3 text-[12px] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#172033]">
                        Attendance &amp; Payable Days ({formatMonthLabel(detailRecord.month)})
                      </span>
                      <span className="font-num text-[#64748B]">
                        Payable{' '}
                        <strong className="text-[#172033]">{payableDays}</strong> /{' '}
                        {detailRecord.workingDays} working days
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-num text-[11.5px]">
                      <span className="text-[#16A34A]">
                        Present: <strong>{detailRecord.presentDays}</strong>
                      </span>
                      <span className="text-[#D97706]">
                        Half-day: <strong>{detailRecord.halfDays}</strong>
                      </span>
                      <span className="text-[#2563EB]">
                        Paid Leave: <strong>{detailRecord.leaveDays}</strong>
                      </span>
                      <span className="text-[#DC2626]">
                        Absent: <strong>{detailRecord.absentDays}</strong>
                      </span>
                      <span className="text-[#64748B]">
                        Per-day basic: {formatINR(perDayRate)} · LOP units: {unpaidUnits}d
                      </span>
                    </div>
                  </div>

                  {/* Earnings & Deductions Breakdown OR Inline Adjust Form */}
                  {!editMode ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[12px] p-4 border border-[#E2E8F0] rounded-[8px]">
                      <div className="space-y-2">
                        <div className="text-[11.5px] font-semibold text-[#172033] pb-1.5 border-b border-[#F1F5F9]">
                          Earnings
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Basic Salary</span>
                          <span className="font-num font-medium text-[#172033]">
                            {formatINR(detailRecord.basicSalary)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Allowances</span>
                          <span className="font-num font-medium text-[#172033]">
                            {formatINR(detailRecord.allowances)}
                          </span>
                        </div>
                        <div className="pt-1.5 border-t border-[#F1F5F9] flex justify-between font-semibold">
                          <span className="text-[#172033]">Gross Salary</span>
                          <span className="font-num text-[#172033]">{formatINR(gross)}</span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-[11.5px] font-semibold text-[#172033] pb-1.5 border-b border-[#F1F5F9]">
                          Deductions
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Attendance LOP</span>
                          <span className="font-num text-[#172033]">
                            {formatINR(detailRecord.attendanceDeduction)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">
                            Loan / Advance
                            {detailRecord.loanDeductionApplied
                              ? ' (Applied)'
                              : detailRecord.loanDeduction > 0
                              ? ' (On pay)'
                              : ''}
                          </span>
                          <span className="font-num text-[#D97706]">
                            {formatINR(detailRecord.loanDeduction)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Other Deductions</span>
                          <span className="font-num text-[#172033]">
                            {formatINR(detailRecord.otherDeductions)}
                          </span>
                        </div>
                        <div className="pt-1.5 border-t border-[#F1F5F9] flex justify-between font-semibold">
                          <span className="text-[#172033]">Total Deductions</span>
                          <span className="font-num text-[#DC2626]">
                            {formatINR(totalDed)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <form
                      onSubmit={handleSaveEdit}
                      className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="text-[12.5px] font-semibold text-[#172033]">
                          Adjust Allowances &amp; Deductions
                        </div>
                        {!detailRecord.loanDeductionApplied && (
                          <span className="text-[11px] font-num text-[#64748B]">
                            Outstanding loan: {formatINR(outstandingLoan)}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                            Allowances (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={editAllowances}
                            onChange={(e) => {
                              setEditAllowances(e.target.value);
                              setEditErr('');
                            }}
                            className="w-full h-9 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                            Other Ded. (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={editOtherDed}
                            onChange={(e) => {
                              setEditOtherDed(e.target.value);
                              setEditErr('');
                            }}
                            className="w-full h-9 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                            Loan Ded. (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            disabled={Boolean(detailRecord.loanDeductionApplied)}
                            value={editLoanDed}
                            onChange={(e) => {
                              setEditLoanDed(e.target.value);
                              setEditErr('');
                            }}
                            className="w-full h-9 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px] disabled:bg-slate-100 disabled:text-[#94A3B8]"
                          />
                        </div>
                      </div>
                      {editErr && <p className="text-[11.5px] text-[#DC2626]">{editErr}</p>}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditMode(false)}
                          className="h-8 px-3 text-[11.5px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded-[6px]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="h-8 px-3.5 text-[11.5px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px]"
                        >
                          Save Adjustment
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Salary Payment History & Inline Payment Form */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-[12.5px] font-semibold text-[#172033]">
                        Payment History ({detailRecord.payments.length}) · Paid{' '}
                        <span className="font-num text-[#16A34A]">
                          {formatINR(paid)}
                        </span>
                      </h4>
                    </div>

                    {payBoxOpen && (
                      <form
                        onSubmit={handleConfirmPay}
                        className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[12px] font-semibold text-[#172033]">
                            Record Salary Payout (Full or Partial)
                          </span>
                          <button
                            type="button"
                            onClick={() => setPayAmount(String(balance))}
                            className="text-[11.5px] font-medium text-[#2563EB] hover:underline font-num"
                          >
                            Fill Full Balance ({formatINR(balance)})
                          </button>
                        </div>

                        {!detailRecord.loanDeductionApplied &&
                          detailRecord.loanDeduction > 0 && (
                            <div className="text-[11.5px] text-[#2563EB]">
                              {formatINR(detailRecord.loanDeduction)} loan deduction will be
                              posted to the employee&rsquo;s loan ledger on first salary
                              payment.
                            </div>
                          )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                              Amount (₹) *
                            </label>
                            <input
                              type="number"
                              min="1"
                              max={balance}
                              step="any"
                              autoFocus
                              value={payAmount}
                              onChange={(e) => {
                                setPayAmount(e.target.value);
                                setPayErr('');
                              }}
                              className="w-full h-9 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                              Payment Date *
                            </label>
                            <input
                              type="date"
                              value={paidDate}
                              onChange={(e) => {
                                setPaidDate(e.target.value);
                                setPayErr('');
                              }}
                              className="w-full h-9 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                              Payment Method
                            </label>
                            <div className="flex items-center bg-white border border-[#E2E8F0] rounded-[6px] p-0.5 h-9">
                              {PAYMENT_METHODS.map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setPayMethod(m)}
                                  className={`flex-1 h-full px-1.5 text-[11px] font-medium rounded-[4px] whitespace-nowrap ${
                                    payMethod === m
                                      ? 'bg-[#172554] text-white'
                                      : 'text-[#64748B] hover:text-[#172033]'
                                  }`}
                                >
                                  {m === 'Bank Transfer' ? 'Bank' : m}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={payRef}
                            onChange={(e) => setPayRef(e.target.value)}
                            placeholder="NEFT / UPI Reference (optional)"
                            className="h-9 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                          <input
                            type="text"
                            value={payNote}
                            onChange={(e) => setPayNote(e.target.value)}
                            placeholder="Note (optional)"
                            className="h-9 px-2.5 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                        </div>

                        {payErr && <p className="text-[11.5px] text-[#DC2626]">{payErr}</p>}

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPayBoxOpen(false)}
                            className="h-8 px-3 text-[11.5px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded-[6px]"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="h-8 px-3.5 text-[11.5px] font-medium text-white bg-[#16A34A] hover:bg-green-700 rounded-[6px]"
                          >
                            Confirm Payment
                          </button>
                        </div>
                      </form>
                    )}

                    {detailRecord.payments.length === 0 ? (
                      <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] text-[12px] text-[#64748B]">
                        No salary payments recorded yet for{' '}
                        {formatMonthLabel(detailRecord.month)}.
                      </div>
                    ) : (
                      <div className="border border-[#E2E8F0] rounded-[8px] divide-y divide-[#F1F5F9] text-[12px]">
                        {detailRecord.payments.map((pay) => (
                          <div
                            key={pay.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-medium text-[#172033]">
                                {pay.method}
                              </div>
                              <div className="text-[11px] font-num text-[#64748B]">
                                {formatIndianDate(pay.date, state.settings.dateFormat)}
                                {pay.referenceNumber ? ` · ${pay.referenceNumber}` : ''}
                                {pay.note ? ` · ${pay.note}` : ''}
                              </div>
                            </div>
                            <span className="font-num font-semibold text-[#16A34A]">
                              {formatINR(pay.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer */}
                <div className="shrink-0 px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {balance > 0 && !editMode && (
                      <button
                        type="button"
                        onClick={() => startAdjust(detailRecord)}
                        className="h-8 px-3 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] inline-flex items-center gap-1.5"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#64748B]" />
                        <span>Adjust Components</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPayslipId(detailRecord.id)}
                      className="h-8 px-3 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] inline-flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#64748B]" />
                      <span>View Payslip</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {balance > 0 && !payBoxOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setPayAmount(String(balance));
                          setPaidDate(getTodayISO());
                          setPayMethod(state.settings.defaultPaymentMethod);
                          setPayRef('');
                          setPayNote('');
                          setPayErr('');
                          setEditMode(false);
                          setPayBoxOpen(true);
                        }}
                        className="h-8 px-3.5 text-[12px] font-medium text-white bg-[#16A34A] hover:bg-green-700 rounded-[6px] inline-flex items-center gap-1.5"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>
                          {paid > 0 ? 'Record Balance Payment' : 'Record Salary Payment'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailPayrollId(null)}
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

      {/* ==================== PRINT-READY SALARY PAYSLIP MODAL ==================== */}
      {payslipRecord && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-[#172033]/45 print:static print:block print:p-0 print:bg-white"
          onClick={() => setPayslipId(null)}
          role="dialog"
          aria-modal="true"
        >
          {(() => {
            const paid = getPayrollPaid(payslipRecord);
            const balance = getPayrollBalance(payslipRecord);
            const status = getPayrollStatus(payslipRecord);
            const gross = payslipRecord.basicSalary + payslipRecord.allowances;
            const totalDed =
              payslipRecord.attendanceDeduction +
              payslipRecord.loanDeduction +
              payslipRecord.otherDeductions;
            const payableDays =
              payslipRecord.presentDays +
              payslipRecord.leaveDays +
              payslipRecord.halfDays * 0.5;

            return (
              <div
                className="w-full max-w-xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[92vh] overflow-hidden print-full print:max-h-none print:overflow-visible"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="no-print shrink-0 px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#2563EB]" />
                    <h3 className="text-[15px] font-semibold text-[#172033]">
                      Salary Payslip Preview
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayslipId(null)}
                    className="text-[#64748B] hover:text-[#172033]"
                    aria-label="Close payslip"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto flex-1 print:overflow-visible">
                  {/* Business & Period Header */}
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
                        Salary Payslip
                      </div>
                      <div className="text-[12px] font-medium text-[#172033]">
                        {formatMonthLabel(payslipRecord.month)}
                      </div>
                      <div className="text-[11px] font-num text-[#64748B]">
                        Ref: {payslipRecord.id}
                      </div>
                    </div>
                  </div>

                  {/* Employee & Attendance Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 text-[12px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] p-3.5">
                    <div>
                      <div className="text-[10.5px] text-[#64748B]">Employee Name</div>
                      <div className="font-semibold text-[#172033]">
                        {payslipRecord.employeeName}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#64748B]">Employee ID</div>
                      <div className="font-num font-medium text-[#2563EB]">
                        {payslipRecord.employeeId}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#64748B]">Department</div>
                      <div className="text-[#172033]">{payslipRecord.department}</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#64748B]">Designation</div>
                      <div className="text-[#172033]">{payslipRecord.designation}</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#64748B]">Bank Account</div>
                      <div className="font-num text-[#172033]">
                        {payslipEmployee?.bankAccount || '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#64748B]">Payable Days</div>
                      <div className="font-num font-medium text-[#172033]">
                        {payableDays} / {payslipRecord.workingDays}
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-3 pt-2 border-t border-[#E2E8F0] text-[11.5px] font-num text-[#64748B] flex flex-wrap gap-x-4 gap-y-1">
                      <span>Present: {payslipRecord.presentDays}</span>
                      <span>Half-day: {payslipRecord.halfDays}</span>
                      <span>Paid Leave: {payslipRecord.leaveDays}</span>
                      <span>Absent: {payslipRecord.absentDays}</span>
                    </div>
                  </div>

                  {/* Earnings & Deductions Table */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[12px]">
                    <div className="border border-[#E2E8F0] rounded-[8px] overflow-hidden">
                      <div className="bg-[#F8FAFC] px-3.5 py-2 border-b border-[#E2E8F0] font-semibold text-[#172033]">
                        Earnings
                      </div>
                      <div className="p-3.5 space-y-2">
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Basic Salary</span>
                          <span className="font-num text-[#172033]">
                            {formatINR(payslipRecord.basicSalary)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Allowances</span>
                          <span className="font-num text-[#172033]">
                            {formatINR(payslipRecord.allowances)}
                          </span>
                        </div>
                        <div className="pt-2 border-t border-[#F1F5F9] flex justify-between font-semibold">
                          <span className="text-[#172033]">Gross Earnings</span>
                          <span className="font-num text-[#172033]">
                            {formatINR(gross)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="border border-[#E2E8F0] rounded-[8px] overflow-hidden">
                      <div className="bg-[#F8FAFC] px-3.5 py-2 border-b border-[#E2E8F0] font-semibold text-[#172033]">
                        Deductions
                      </div>
                      <div className="p-3.5 space-y-2">
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Attendance LOP</span>
                          <span className="font-num text-[#172033]">
                            {formatINR(payslipRecord.attendanceDeduction)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Loan / Advance</span>
                          <span className="font-num text-[#172033]">
                            {formatINR(payslipRecord.loanDeduction)}
                          </span>
                        </div>
                        {payslipRecord.otherDeductions > 0 && (
                          <div className="flex justify-between">
                            <span className="text-[#64748B]">Other Deductions</span>
                            <span className="font-num text-[#172033]">
                              {formatINR(payslipRecord.otherDeductions)}
                            </span>
                          </div>
                        )}
                        <div className="pt-2 border-t border-[#F1F5F9] flex justify-between font-semibold">
                          <span className="text-[#172033]">Total Deductions</span>
                          <span className="font-num text-[#DC2626]">
                            {formatINR(totalDed)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Net Payable Band */}
                  <div className="p-4 bg-[#172554] text-white rounded-[8px] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] text-[#DBEAFE]">
                        Net Payable Salary
                      </div>
                      <div className="text-[11.5px] font-num text-[#DBEAFE] mt-0.5">
                        Paid: {formatINR(paid)} · Balance: {formatINR(balance)} · Status:{' '}
                        {status}
                      </div>
                    </div>
                    <div className="text-[22px] font-semibold font-num">
                      {formatINR(payslipRecord.netSalary)}
                    </div>
                  </div>

                  {/* Payment Breakdown */}
                  {payslipRecord.payments.length > 0 && (
                    <div className="text-[11.5px] space-y-1.5 border-t border-[#E2E8F0] pt-3">
                      <div className="font-semibold text-[#172033]">
                        Disbursement Transactions
                      </div>
                      {payslipRecord.payments.map((p) => (
                        <div
                          key={p.id}
                          className="flex justify-between font-num text-[#475569]"
                        >
                          <span>
                            {formatIndianDate(p.date, state.settings.dateFormat)} ·{' '}
                            {p.method}
                            {p.referenceNumber ? ` · Ref ${p.referenceNumber}` : ''}
                            {p.note ? ` · ${p.note}` : ''}
                          </span>
                          <span className="font-semibold text-[#16A34A]">
                            {formatINR(p.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#F1F5F9] text-[10.5px] text-[#64748B] flex items-center justify-between">
                    <span>Computer-generated salary statement · {state.settings.businessName}</span>
                    <span className="font-num">{payslipRecord.id}</span>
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
                    onClick={() => setPayslipId(null)}
                    className="h-9 px-4 text-[12px] font-medium text-white bg-[#172554] hover:bg-[#1E3A8A] rounded-[7px]"
                  >
                    Close
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
