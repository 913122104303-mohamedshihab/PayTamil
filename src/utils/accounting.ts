import {
  AttendanceRecord,
  Employee,
  EmployeeLoan,
  ExpenseTransaction,
  IncomeTransaction,
  PartyAdvance,
  PayrollRecord,
  SettlementStatus,
} from '../types/paytamil';

export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(Math.round(safe * 100) / 100);
  return `₹${formatted}`;
}

export function formatCompactINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (Math.abs(safe) >= 10000000) return `₹${(safe / 10000000).toFixed(2)}Cr`;
  if (Math.abs(safe) >= 100000) return `₹${(safe / 100000).toFixed(2)}L`;
  if (Math.abs(safe) >= 1000) return `₹${(safe / 1000).toFixed(1)}K`;
  return `₹${Math.round(safe)}`;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatDateISO(new Date());
}

export function getCurrentMonthISO(): string {
  return getTodayISO().slice(0, 7);
}

export function formatIndianDate(isoDate: string, style: 'DD MMM YYYY' | 'DD/MM/YYYY' = 'DD MMM YYYY'): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  if (style === 'DD/MM/YYYY') {
    return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
  }
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatMonthLabel(ym: string): string {
  if (!ym || ym.length < 7) return ym;
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, 1);
  return dt.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function formatRelativeTime(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  const diffMs = Date.now() - dt.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

// --- Transaction Accounting Calculations ---

export function getIncomeReceived(tx: IncomeTransaction): number {
  return tx.settlements.reduce((sum, s) => sum + s.amount, 0);
}

export function getIncomeBalance(tx: IncomeTransaction): number {
  return Math.max(0, Math.round((tx.amount - getIncomeReceived(tx)) * 100) / 100);
}

export function getIncomeStatus(tx: IncomeTransaction): SettlementStatus {
  const received = getIncomeReceived(tx);
  if (received >= tx.amount && tx.amount > 0) return 'Paid';
  if (received > 0) return 'Partial';
  return 'Pending';
}

export function getExpensePaid(tx: ExpenseTransaction): number {
  return tx.settlements.reduce((sum, s) => sum + s.amount, 0);
}

export function getExpenseBalance(tx: ExpenseTransaction): number {
  return Math.max(0, Math.round((tx.amount - getExpensePaid(tx)) * 100) / 100);
}

export function getExpenseStatus(tx: ExpenseTransaction): SettlementStatus {
  const paid = getExpensePaid(tx);
  if (paid >= tx.amount && tx.amount > 0) return 'Paid';
  if (paid > 0) return 'Partial';
  return 'Pending';
}

// --- Advance & Loan Calculations (Strict Accounting Accuracy) ---

export function getAdvanceAppliedAmount(
  adv: PartyAdvance,
  incomes: IncomeTransaction[],
  expenses: ExpenseTransaction[]
): number {
  const sourceList = adv.type === 'customer' ? incomes : expenses;
  let total = 0;
  sourceList.forEach((tx) => {
    tx.settlements.forEach((s) => {
      if (s.type === 'advance_adjustment' && s.advanceId === adv.id) {
        total += s.amount;
      }
    });
  });
  return Math.round(total * 100) / 100;
}

export function getAdvanceRefundedAmount(adv: PartyAdvance): number {
  return Math.round(adv.refunds.reduce((sum, r) => sum + r.amount, 0) * 100) / 100;
}

export function getAdvanceAvailableAmount(
  adv: PartyAdvance,
  incomes: IncomeTransaction[],
  expenses: ExpenseTransaction[]
): number {
  const applied = getAdvanceAppliedAmount(adv, incomes, expenses);
  const refunded = getAdvanceRefundedAmount(adv);
  return Math.max(0, Math.round((adv.amount - applied - refunded) * 100) / 100);
}

export function getPartyAdvanceBalance(
  partyId: string,
  type: 'customer' | 'supplier',
  advances: PartyAdvance[],
  incomes: IncomeTransaction[],
  expenses: ExpenseTransaction[]
): number {
  return advances
    .filter((a) => a.type === type && a.partyId === partyId)
    .reduce((sum, a) => sum + getAdvanceAvailableAmount(a, incomes, expenses), 0);
}

export function getPartyOutstandingBalance(
  partyId: string,
  type: 'customer' | 'supplier',
  incomes: IncomeTransaction[],
  expenses: ExpenseTransaction[]
): number {
  if (type === 'customer') {
    return incomes
      .filter((t) => t.customerId === partyId)
      .reduce((sum, t) => sum + getIncomeBalance(t), 0);
  }
  return expenses
    .filter((t) => t.supplierId === partyId)
    .reduce((sum, t) => sum + getExpenseBalance(t), 0);
}

export function getLoanRepaidAmount(loan: EmployeeLoan): number {
  return Math.round(loan.repayments.reduce((sum, r) => sum + r.amount, 0) * 100) / 100;
}

export function getLoanOutstandingAmount(loan: EmployeeLoan): number {
  return Math.max(0, Math.round((loan.amount - getLoanRepaidAmount(loan)) * 100) / 100);
}

export function getEmployeeOutstandingLoan(employeeId: string, loans: EmployeeLoan[]): number {
  return loans
    .filter((l) => l.employeeId === employeeId)
    .reduce((sum, l) => sum + getLoanOutstandingAmount(l), 0);
}

// --- Attendance & Payroll Calculations ---

export function getMonthAttendanceSummary(
  employeeId: string,
  month: string, // YYYY-MM
  attendance: AttendanceRecord[]
) {
  let present = 0;
  let halfDay = 0;
  let leave = 0;
  let absent = 0;

  attendance.forEach((rec) => {
    if (rec.employeeId === employeeId && rec.date.startsWith(month)) {
      if (rec.status === 'Present') present += 1;
      else if (rec.status === 'Half-day') halfDay += 1;
      else if (rec.status === 'Leave') leave += 1;
      else if (rec.status === 'Absent') absent += 1;
    }
  });

  return { present, halfDay, leave, absent, recordedDays: present + halfDay + leave + absent };
}

export function getPayrollPaid(rec: PayrollRecord): number {
  return Math.round((rec.payments ?? []).reduce((sum, p) => sum + p.amount, 0) * 100) / 100;
}

export function getPayrollBalance(rec: PayrollRecord): number {
  return Math.max(0, Math.round((rec.netSalary - getPayrollPaid(rec)) * 100) / 100);
}

export function getPayrollStatus(rec: PayrollRecord): SettlementStatus {
  const paid = getPayrollPaid(rec);
  if (paid >= rec.netSalary && rec.netSalary > 0) return 'Paid';
  if (paid > 0) return 'Partial';
  return 'Pending';
}

export function computeDraftPayrollForEmployee(
  employee: Employee,
  month: string,
  workingDays: number,
  attendance: AttendanceRecord[],
  loans: EmployeeLoan[],
  seqId: string
): PayrollRecord {
  const att = getMonthAttendanceSummary(employee.id, month, attendance);
  const perDayBasic = employee.basicSalary / Math.max(1, workingDays);
  // Leaves are treated as paid leave; Absent deducts 1 full day, Half-day deducts 0.5 day
  const unpaidUnits = att.absent + att.halfDay * 0.5;
  const attendanceDeduction = Math.round(unpaidUnits * perDayBasic);

  // Suggest deduction from employee's oldest active loan
  const activeLoans = loans.filter(
    (l) => l.employeeId === employee.id && getLoanOutstandingAmount(l) > 0
  );
  const primaryLoan = activeLoans[0];
  const loanOutstanding = primaryLoan ? getLoanOutstandingAmount(primaryLoan) : 0;
  const maxPayableBeforeLoan = Math.max(
    0,
    employee.basicSalary + employee.allowances - attendanceDeduction
  );
  const suggestedLoanDeduction = primaryLoan
    ? Math.min(primaryLoan.monthlyDeduction || loanOutstanding, loanOutstanding, maxPayableBeforeLoan)
    : 0;

  const netSalary = Math.max(
    0,
    employee.basicSalary + employee.allowances - attendanceDeduction - suggestedLoanDeduction
  );

  return {
    id: seqId,
    month,
    employeeId: employee.id,
    employeeName: employee.name,
    designation: employee.designation,
    department: employee.department,
    workingDays,
    presentDays: att.present,
    halfDays: att.halfDay,
    leaveDays: att.leave,
    absentDays: att.absent,
    basicSalary: employee.basicSalary,
    allowances: employee.allowances,
    attendanceDeduction,
    otherDeductions: 0,
    loanDeduction: suggestedLoanDeduction,
    loanId: primaryLoan?.id,
    loanDeductionApplied: false,
    netSalary,
    payments: [],
  };
}

export function downloadCSV(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv =
    '\uFEFF' +
    [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
