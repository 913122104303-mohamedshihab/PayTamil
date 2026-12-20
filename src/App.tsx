import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import {
  AppState,
  AttendanceRecord,
  AttendanceStatus,
  BusinessSettings,
  Category,
  CategoryGroup,
  Customer,
  CustomerCreatePayload,
  Employee,
  EmployeeLoan,
  ExpenseTransaction,
  IncomeTransaction,
  NavModule,
  PartyAdvance,
  PaymentMethod,
  PayrollRecord,
  SalaryPaymentRecord,
  SettlementRecord,
  Supplier,
  SupplierCreatePayload,
} from './types/paytamil';
import { createInitialAppState } from './data/sampleData';
import {
  computeDraftPayrollForEmployee,
  formatINR,
  getAdvanceAvailableAmount,
  getCurrentMonthISO,
  getExpenseBalance,
  getIncomeBalance,
  getLoanOutstandingAmount,
  getMonthAttendanceSummary,
  getPayrollBalance,
  getPayrollPaid,
  getTodayISO,
} from './utils/accounting';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { DashboardView } from './components/DashboardView';
import { IncomeView } from './components/IncomeView';
import { ExpenditureView } from './components/ExpenditureView';
import { AdvancesView } from './components/AdvancesView';
import { EmployeesView } from './components/EmployeesView';
import { AttendanceView } from './components/AttendanceView';
import { PayrollView } from './components/PayrollView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';

const STORAGE_KEY = 'paytamil_prototype_v2_state';

function normalizeLegacyPayrollRecord(raw: unknown): PayrollRecord {
  const rec = raw as PayrollRecord & {
    status?: 'Paid' | 'Pending';
    paidDate?: string;
    paymentMethod?: PaymentMethod;
    referenceNumber?: string;
  };
  if (Array.isArray(rec.payments)) {
    return rec;
  }
  const payments: SalaryPaymentRecord[] =
    rec.status === 'Paid'
      ? [
          {
            id: `SAL-MIG-${rec.id}`,
            date: rec.paidDate || `${rec.month}-28`,
            amount: rec.netSalary,
            method: rec.paymentMethod || 'Bank Transfer',
            referenceNumber: rec.referenceNumber || '',
            note: 'Migrated salary payout',
          },
        ]
      : [];
  return {
    ...rec,
    loanDeductionApplied: rec.status === 'Paid' && rec.loanDeduction > 0,
    payments,
  };
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.incomes) && Array.isArray(parsed.employees)) {
        const customers: Customer[] = Array.isArray(parsed.customers)
          ? parsed.customers
              .filter((c) => c.id !== 'cust-walkin' && !c.isWalkIn)
              .map((c) => ({ ...c, type: 'customer' as const }))
          : [];
        const suppliers: Supplier[] = Array.isArray(parsed.suppliers)
          ? parsed.suppliers.map((s) => ({ ...s, type: 'supplier' as const }))
          : [];
        return {
          ...parsed,
          customers,
          suppliers,
          payroll: Array.isArray(parsed.payroll)
            ? parsed.payroll.map(normalizeLegacyPayrollRecord)
            : [],
          counters: {
            ...parsed.counters,
            customer:
              typeof parsed.counters?.customer === 'number'
                ? parsed.counters.customer
                : Math.max(6, customers.filter((c) => !c.isWalkIn).length + 1),
            supplier:
              typeof parsed.counters?.supplier === 'number'
                ? parsed.counters.supplier
                : Math.max(6, suppliers.filter((s) => !s.isWalkIn).length + 1),
          },
        };
      }
    }
  } catch {
    // Fallback to initial state
  }
  return createInitialAppState();
}

function syncUnpaidPayrollRecords(
  payroll: PayrollRecord[],
  employees: Employee[],
  attendance: AttendanceRecord[],
  employeeLoans: EmployeeLoan[],
  workingDays: number,
  options: { month?: string; employeeId?: string; syncSalaryMaster?: boolean; syncLoans?: boolean }
): PayrollRecord[] {
  const empMap = new Map(employees.map((e) => [e.id, e]));
  return payroll.map((rec) => {
    if (options.month && rec.month !== options.month) return rec;
    if (options.employeeId && rec.employeeId !== options.employeeId) return rec;
    // Never silently mutate payroll rows that already have partial/full salary payouts
    if (getPayrollPaid(rec) > 0) return rec;

    const emp = empMap.get(rec.employeeId);
    if (!emp) return rec;

    const att = getMonthAttendanceSummary(emp.id, rec.month, attendance);
    const perDay = emp.basicSalary / Math.max(1, workingDays);
    const attDed = Math.round((att.absent + att.halfDay * 0.5) * perDay);
    const allowances = options.syncSalaryMaster ? emp.allowances : rec.allowances;

    let loanId = rec.loanId;
    let loanDeduction = rec.loanDeduction;
    if (options.syncLoans && !rec.loanDeductionApplied) {
      const activeLoans = employeeLoans.filter(
        (l) => l.employeeId === emp.id && getLoanOutstandingAmount(l) > 0
      );
      const primaryLoan = activeLoans[0];
      const loanOut = primaryLoan ? getLoanOutstandingAmount(primaryLoan) : 0;
      const maxBeforeLoan = Math.max(
        0,
        emp.basicSalary + allowances - attDed - rec.otherDeductions
      );
      loanId = primaryLoan?.id;
      loanDeduction = primaryLoan
        ? Math.min(primaryLoan.monthlyDeduction || loanOut, loanOut, maxBeforeLoan)
        : 0;
    }

    const gross = emp.basicSalary + allowances;
    const totalDed = attDed + rec.otherDeductions + loanDeduction;
    return {
      ...rec,
      employeeName: emp.name,
      designation: emp.designation,
      department: emp.department,
      workingDays,
      basicSalary: emp.basicSalary,
      allowances,
      presentDays: att.present,
      halfDays: att.halfDay,
      leaveDays: att.leave,
      absentDays: att.absent,
      attendanceDeduction: attDed,
      loanId,
      loanDeduction,
      netSalary: Math.max(0, gross - totalDed),
    };
  });
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [activeModule, setActiveModule] = useState<NavModule>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [inspectTarget, setInspectTarget] = useState<{
    module: NavModule;
    id: string;
  } | null>(null);
  const [quickAddTarget, setQuickAddTarget] = useState<'income' | 'expenditure' | null>(null);
  const [initialAdvanceEmpId, setInitialAdvanceEmpId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota issues
    }
  }, [state]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // --- Category Actions ---
  const handleCreateCategory = useCallback(
    (module: 'income' | 'expense', name: string, group: CategoryGroup): Category | null => {
      const trimmed = name.trim();
      if (trimmed.length < 2) return null;

      const validGroups: CategoryGroup[] =
        module === 'income'
          ? ['Product Income', 'Service Income']
          : ['Supplier Purchase', 'Operating Expense'];
      const safeGroup = validGroups.includes(group) ? group : validGroups[0];

      const dup = state.categories.some(
        (c) => c.module === module && c.name.trim().toLowerCase() === trimmed.toLowerCase()
      );
      if (dup) return null;

      const created: Category = {
        id: `cat-${module}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: trimmed,
        module,
        group: safeGroup,
        isActive: true,
        isDefault: false,
      };
      setState((prev) => {
        if (
          prev.categories.some(
            (c) =>
              c.module === module &&
              c.name.trim().toLowerCase() === trimmed.toLowerCase()
          )
        ) {
          return prev;
        }
        return {
          ...prev,
          categories: [...prev.categories, created],
        };
      });
      notify(`Category "${created.name}" created under ${created.group}.`);
      return created;
    },
    [state.categories, notify]
  );

  const handleRenameCategory = useCallback(
    (
      module: 'income' | 'expense',
      id: string,
      name: string,
      group: CategoryGroup
    ): string | null => {
      const trimmed = name.trim();
      if (trimmed.length < 2) return 'Category name must be at least 2 characters.';

      const validGroups: CategoryGroup[] =
        module === 'income'
          ? ['Product Income', 'Service Income']
          : ['Supplier Purchase', 'Operating Expense'];
      const safeGroup = validGroups.includes(group) ? group : validGroups[0];

      const dup = state.categories.some(
        (c) =>
          c.module === module &&
          c.id !== id &&
          c.name.trim().toLowerCase() === trimmed.toLowerCase()
      );
      if (dup) return 'A category with this name already exists.';

      // Update category master grouping only — keep historical transactions untouched
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === id ? { ...c, name: trimmed, group: safeGroup } : c
        ),
      }));
      notify(`Updated category "${trimmed}" (${safeGroup}).`);
      return null;
    },
    [state.categories, notify]
  );

  const handleToggleCategory = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === id ? { ...c, isActive: !c.isActive } : c
      ),
    }));
  }, []);

  // --- Separate Customer & Supplier Quick Add / Edit ---
  const normalizePhoneDigits = (val: string) => val.replace(/\D/g, '').slice(-10);

  const handleQuickCreateCustomer = useCallback(
    (payload: CustomerCreatePayload): Customer | null => {
      const trimmedName = payload.name.trim();
      const trimmedPhone = payload.phone.trim();
      const trimmedGstin = payload.gstin.trim().toUpperCase();
      if (trimmedName.length < 2) return null;

      const normPhone = normalizePhoneDigits(trimmedPhone);
      const dup = state.customers.some(
        (c) =>
          c.name.trim().toLowerCase() === trimmedName.toLowerCase() ||
          (normPhone.length >= 7 && normalizePhoneDigits(c.phone) === normPhone) ||
          (trimmedGstin.length > 0 && c.gstin.trim().toUpperCase() === trimmedGstin)
      );
      if (dup) return null;

      const maxExisting = state.customers.reduce((max, c) => {
        const m = /^CUST-(\d+)$/.exec(c.id);
        return m ? Math.max(max, Number(m[1])) : max;
      }, 5);
      const nextSeq = Math.max(state.counters.customer || 6, maxExisting + 1);
      const created: Customer = {
        id: `CUST-${String(nextSeq).padStart(3, '0')}`,
        type: 'customer',
        name: trimmedName,
        phone: trimmedPhone,
        email: (payload.email ?? '').trim(),
        gstin: trimmedGstin,
        address: (payload.address ?? '').trim(),
        customerSegment: payload.customerSegment ?? 'Retail',
        notes: (payload.notes ?? '').trim(),
      };

      setState((prev) => {
        if (prev.customers.some((c) => c.id === created.id)) return prev;
        return {
          ...prev,
          customers: [...prev.customers, created],
          counters: { ...prev.counters, customer: nextSeq + 1 },
        };
      });
      notify(`Customer "${created.name}" (${created.id}) added.`);
      return created;
    },
    [state.customers, state.counters.customer, notify]
  );

  const handleQuickCreateSupplier = useCallback(
    (payload: SupplierCreatePayload): Supplier | null => {
      const trimmedName = payload.name.trim();
      const trimmedPhone = payload.phone.trim();
      const trimmedGstin = payload.gstin.trim().toUpperCase();
      if (trimmedName.length < 2) return null;

      const normPhone = normalizePhoneDigits(trimmedPhone);
      const dup = state.suppliers.some(
        (s) =>
          s.name.trim().toLowerCase() === trimmedName.toLowerCase() ||
          (normPhone.length >= 7 && normalizePhoneDigits(s.phone) === normPhone) ||
          (trimmedGstin.length > 0 && s.gstin.trim().toUpperCase() === trimmedGstin)
      );
      if (dup) return null;

      const maxExisting = state.suppliers.reduce((max, s) => {
        const m = /^SUP-(\d+)$/.exec(s.id);
        return m ? Math.max(max, Number(m[1])) : max;
      }, 5);
      const nextSeq = Math.max(state.counters.supplier || 6, maxExisting + 1);
      const created: Supplier = {
        id: `SUP-${String(nextSeq).padStart(3, '0')}`,
        type: 'supplier',
        name: trimmedName,
        phone: trimmedPhone,
        email: (payload.email ?? '').trim(),
        gstin: trimmedGstin,
        address: (payload.address ?? '').trim(),
        supplyCategory: (payload.supplyCategory ?? '').trim(),
        paymentTerms: (payload.paymentTerms ?? '').trim(),
        notes: (payload.notes ?? '').trim(),
      };

      setState((prev) => {
        if (prev.suppliers.some((s) => s.id === created.id)) return prev;
        return {
          ...prev,
          suppliers: [...prev.suppliers, created],
          counters: { ...prev.counters, supplier: nextSeq + 1 },
        };
      });
      notify(`Supplier "${created.name}" (${created.id}) added.`);
      return created;
    },
    [state.suppliers, state.counters.supplier, notify]
  );

  const handleUpdateCustomer = useCallback(
    (updated: Customer): string | null => {
      const trimmedName = updated.name.trim();
      const trimmedGstin = updated.gstin.trim().toUpperCase();
      const normPhone = normalizePhoneDigits(updated.phone);
      const others = state.customers.filter((c) => c.id !== updated.id);

      if (others.some((c) => c.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
        return 'Another customer with this name already exists.';
      }
      if (
        normPhone.length >= 7 &&
        others.some((c) => normalizePhoneDigits(c.phone) === normPhone)
      ) {
        return 'Another customer already uses this phone number.';
      }
      if (
        trimmedGstin.length > 0 &&
        others.some((c) => c.gstin.trim().toUpperCase() === trimmedGstin)
      ) {
        return 'Another customer already uses this GSTIN.';
      }

      const clean: Customer = {
        ...updated,
        type: 'customer',
        name: trimmedName,
        phone: updated.phone.trim(),
        email: updated.email.trim(),
        address: updated.address.trim(),
        gstin: trimmedGstin,
      };

      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => (c.id === clean.id ? clean : c)),
        incomes: prev.incomes.map((tx) =>
          tx.customerId === clean.id ? { ...tx, customerName: clean.name } : tx
        ),
        advances: prev.advances.map((a) =>
          a.type === 'customer' && a.partyId === clean.id
            ? { ...a, partyName: clean.name }
            : a
        ),
      }));
      notify(`Updated customer "${clean.name}".`);
      return null;
    },
    [state.customers, notify]
  );

  const handleUpdateSupplier = useCallback(
    (updated: Supplier): string | null => {
      const trimmedName = updated.name.trim();
      const trimmedGstin = updated.gstin.trim().toUpperCase();
      const normPhone = normalizePhoneDigits(updated.phone);
      const others = state.suppliers.filter((s) => s.id !== updated.id);

      if (others.some((s) => s.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
        return 'Another supplier with this name already exists.';
      }
      if (
        normPhone.length >= 7 &&
        others.some((s) => normalizePhoneDigits(s.phone) === normPhone)
      ) {
        return 'Another supplier already uses this phone number.';
      }
      if (
        trimmedGstin.length > 0 &&
        others.some((s) => s.gstin.trim().toUpperCase() === trimmedGstin)
      ) {
        return 'Another supplier already uses this GSTIN.';
      }

      const clean: Supplier = {
        ...updated,
        type: 'supplier',
        name: trimmedName,
        phone: updated.phone.trim(),
        email: updated.email.trim(),
        address: updated.address.trim(),
        gstin: trimmedGstin,
      };

      setState((prev) => ({
        ...prev,
        suppliers: prev.suppliers.map((s) => (s.id === clean.id ? clean : s)),
        expenses: prev.expenses.map((tx) =>
          tx.supplierId === clean.id ? { ...tx, supplierName: clean.name } : tx
        ),
        advances: prev.advances.map((a) =>
          a.type === 'supplier' && a.partyId === clean.id
            ? { ...a, partyName: clean.name }
            : a
        ),
      }));
      notify(`Updated supplier "${clean.name}".`);
      return null;
    },
    [state.suppliers, notify]
  );

  // --- Income Actions ---
  const handleAddIncome = useCallback(
    (tx: Omit<IncomeTransaction, 'id' | 'createdAt' | 'updatedAt'>) => {
      const nowIso = new Date().toISOString();
      const year = tx.date.slice(0, 4) || String(new Date().getFullYear());
      setState((prev) => {
        const id = `INC-${year}-${String(prev.counters.income).padStart(3, '0')}`;
        const created: IncomeTransaction = {
          ...tx,
          id,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return {
          ...prev,
          incomes: [created, ...prev.incomes],
          counters: { ...prev.counters, income: prev.counters.income + 1 },
        };
      });
      notify(`Income recorded (${formatINR(tx.amount)}).`);
    },
    [notify]
  );

  const handleUpdateIncome = useCallback(
    (updated: IncomeTransaction) => {
      setState((prev) => ({
        ...prev,
        incomes: prev.incomes.map((t) => (t.id === updated.id ? updated : t)),
      }));
      notify(`Updated ${updated.id}.`);
    },
    [notify]
  );

  const handleAddIncomeSettlement = useCallback(
    (txId: string, settlement: Omit<SettlementRecord, 'id'>) => {
      const setId = `SET-I-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setState((prev) => ({
        ...prev,
        incomes: prev.incomes.map((t) =>
          t.id === txId
            ? {
                ...t,
                settlements: [...t.settlements, { ...settlement, id: setId }],
                updatedAt: new Date().toISOString(),
              }
            : t
        ),
      }));
      notify(`Recorded settlement of ${formatINR(settlement.amount)} on ${txId}.`);
    },
    [notify]
  );

  const handleDeleteIncome = useCallback(
    (txId: string) => {
      setState((prev) => ({
        ...prev,
        incomes: prev.incomes.filter((t) => t.id !== txId),
      }));
      notify(`Deleted ${txId}.`);
    },
    [notify]
  );

  // --- Expense Actions ---
  const handleAddExpense = useCallback(
    (tx: Omit<ExpenseTransaction, 'id' | 'createdAt' | 'updatedAt'>) => {
      const nowIso = new Date().toISOString();
      const year = tx.date.slice(0, 4) || String(new Date().getFullYear());
      setState((prev) => {
        const id = `EXP-${year}-${String(prev.counters.expense).padStart(3, '0')}`;
        const created: ExpenseTransaction = {
          ...tx,
          id,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return {
          ...prev,
          expenses: [created, ...prev.expenses],
          counters: { ...prev.counters, expense: prev.counters.expense + 1 },
        };
      });
      notify(`Expense recorded (${formatINR(tx.amount)}).`);
    },
    [notify]
  );

  const handleUpdateExpense = useCallback(
    (updated: ExpenseTransaction) => {
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((t) => (t.id === updated.id ? updated : t)),
      }));
      notify(`Updated ${updated.id}.`);
    },
    [notify]
  );

  const handleAddExpenseSettlement = useCallback(
    (txId: string, settlement: Omit<SettlementRecord, 'id'>) => {
      const setId = `SET-E-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((t) =>
          t.id === txId
            ? {
                ...t,
                settlements: [...t.settlements, { ...settlement, id: setId }],
                updatedAt: new Date().toISOString(),
              }
            : t
        ),
      }));
      notify(`Recorded payment of ${formatINR(settlement.amount)} on ${txId}.`);
    },
    [notify]
  );

  const handleDeleteExpense = useCallback(
    (txId: string) => {
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((t) => t.id !== txId),
      }));
      notify(`Deleted ${txId}.`);
    },
    [notify]
  );

  // --- Advances & Loans Actions ---
  const handleRecordPartyAdvance = useCallback(
    (payload: {
      type: 'customer' | 'supplier';
      date: string;
      partyId: string;
      partyName: string;
      amount: number;
      method: PaymentMethod;
      referenceNumber: string;
      note: string;
    }) => {
      const year = payload.date.slice(0, 4) || String(new Date().getFullYear());
      setState((prev) => {
        const seq =
          payload.type === 'customer' ? prev.counters.cadv : prev.counters.sadv;
        const prefix = payload.type === 'customer' ? 'CADV' : 'SADV';
        const adv: PartyAdvance = {
          id: `${prefix}-${year}-${String(seq).padStart(3, '0')}`,
          type: payload.type,
          date: payload.date,
          partyId: payload.partyId,
          partyName: payload.partyName,
          amount: payload.amount,
          method: payload.method,
          referenceNumber: payload.referenceNumber,
          note: payload.note,
          refunds: [],
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          advances: [adv, ...prev.advances],
          counters: {
            ...prev.counters,
            cadv:
              payload.type === 'customer'
                ? prev.counters.cadv + 1
                : prev.counters.cadv,
            sadv:
              payload.type === 'supplier'
                ? prev.counters.sadv + 1
                : prev.counters.sadv,
          },
        };
      });
      notify(
        `${
          payload.type === 'customer' ? 'Customer' : 'Supplier'
        } advance recorded (${formatINR(payload.amount)}).`
      );
    },
    [notify]
  );

  const handleApplyAdvanceToTransaction = useCallback(
    (payload: {
      type: 'customer' | 'supplier';
      advanceId: string;
      transactionId: string;
      amount: number;
      date: string;
    }) => {
      setState((prev) => {
        const adv = prev.advances.find((a) => a.id === payload.advanceId);
        if (!adv) return prev;
        const avail = getAdvanceAvailableAmount(adv, prev.incomes, prev.expenses);
        if (avail <= 0) return prev;

        if (payload.type === 'customer') {
          const tx = prev.incomes.find((t) => t.id === payload.transactionId);
          if (!tx) return prev;
          const bal = getIncomeBalance(tx);
          const applyAmt = Math.min(payload.amount, avail, bal);
          if (applyAmt <= 0) return prev;
          return {
            ...prev,
            incomes: prev.incomes.map((t) =>
              t.id === tx.id
                ? {
                    ...t,
                    settlements: [
                      ...t.settlements,
                      {
                        id: `SET-I-${Date.now()}`,
                        date: payload.date,
                        type: 'advance_adjustment',
                        advanceId: adv.id,
                        amount: applyAmt,
                        note: `Applied from ${adv.id}`,
                      },
                    ],
                    updatedAt: new Date().toISOString(),
                  }
                : t
            ),
          };
        } else {
          const tx = prev.expenses.find((t) => t.id === payload.transactionId);
          if (!tx) return prev;
          const bal = getExpenseBalance(tx);
          const applyAmt = Math.min(payload.amount, avail, bal);
          if (applyAmt <= 0) return prev;
          return {
            ...prev,
            expenses: prev.expenses.map((t) =>
              t.id === tx.id
                ? {
                    ...t,
                    settlements: [
                      ...t.settlements,
                      {
                        id: `SET-E-${Date.now()}`,
                        date: payload.date,
                        type: 'advance_adjustment',
                        advanceId: adv.id,
                        amount: applyAmt,
                        note: `Adjusted from ${adv.id}`,
                      },
                    ],
                    updatedAt: new Date().toISOString(),
                  }
                : t
            ),
          };
        }
      });
      notify(
        `Applied ${formatINR(payload.amount)} from ${payload.advanceId} to ${payload.transactionId}.`
      );
    },
    [notify]
  );

  const handleRefundPartyAdvance = useCallback(
    (
      advanceId: string,
      payload: { date: string; amount: number; method: PaymentMethod; note: string }
    ) => {
      setState((prev) => ({
        ...prev,
        advances: prev.advances.map((a) =>
          a.id === advanceId
            ? {
                ...a,
                refunds: [
                  ...a.refunds,
                  { id: `REF-${Date.now()}`, ...payload },
                ],
              }
            : a
        ),
      }));
      notify(`Refund of ${formatINR(payload.amount)} recorded.`);
    },
    [notify]
  );

  const handleDeletePartyAdvance = useCallback(
    (advanceId: string) => {
      setState((prev) => {
        const isApplied =
          prev.incomes.some((t) =>
            t.settlements.some((s) => s.advanceId === advanceId)
          ) ||
          prev.expenses.some((t) =>
            t.settlements.some((s) => s.advanceId === advanceId)
          );
        if (isApplied) return prev;
        return {
          ...prev,
          advances: prev.advances.filter((a) => a.id !== advanceId),
        };
      });
      notify(`Deleted advance ${advanceId}.`);
    },
    [notify]
  );

  const handleIssueEmployeeLoan = useCallback(
    (payload: {
      date: string;
      employeeId: string;
      employeeName: string;
      loanType: 'Salary Advance' | 'Staff Loan';
      amount: number;
      method: PaymentMethod;
      monthlyDeduction: number;
      note: string;
    }) => {
      const year = payload.date.slice(0, 4) || String(new Date().getFullYear());
      setState((prev) => {
        const id = `LOAN-${year}-${String(prev.counters.loan).padStart(3, '0')}`;
        const nextLoans: EmployeeLoan[] = [
          {
            id,
            ...payload,
            repayments: [],
            createdAt: new Date().toISOString(),
          },
          ...prev.employeeLoans,
        ];
        const nextPayroll = syncUnpaidPayrollRecords(
          prev.payroll,
          prev.employees,
          prev.attendance,
          nextLoans,
          prev.settings.workingDaysPerMonth,
          { employeeId: payload.employeeId, syncLoans: true }
        );
        return {
          ...prev,
          employeeLoans: nextLoans,
          payroll: nextPayroll,
          counters: { ...prev.counters, loan: prev.counters.loan + 1 },
        };
      });
      notify(`${payload.loanType} issued (${formatINR(payload.amount)}).`);
    },
    [notify]
  );

  const handleRepayEmployeeLoan = useCallback(
    (
      loanId: string,
      payload: { date: string; amount: number; method: PaymentMethod; note: string }
    ) => {
      setState((prev) => {
        const target = prev.employeeLoans.find((l) => l.id === loanId);
        const nextLoans = prev.employeeLoans.map((l) =>
          l.id === loanId
            ? {
                ...l,
                repayments: [
                  ...l.repayments,
                  {
                    id: `LREP-${Date.now()}`,
                    date: payload.date,
                    amount: payload.amount,
                    source: 'Direct Repayment' as const,
                    method: payload.method,
                    note: payload.note,
                  },
                ],
              }
            : l
        );
        const nextPayroll = target
          ? syncUnpaidPayrollRecords(
              prev.payroll,
              prev.employees,
              prev.attendance,
              nextLoans,
              prev.settings.workingDaysPerMonth,
              { employeeId: target.employeeId, syncLoans: true }
            )
          : prev.payroll;
        return {
          ...prev,
          employeeLoans: nextLoans,
          payroll: nextPayroll,
        };
      });
      notify(`Loan repayment of ${formatINR(payload.amount)} recorded.`);
    },
    [notify]
  );

  const handleDeleteEmployeeLoan = useCallback(
    (loanId: string) => {
      setState((prev) => {
        const target = prev.employeeLoans.find((l) => l.id === loanId);
        const nextLoans = prev.employeeLoans.filter((l) => l.id !== loanId);
        const nextPayroll = target
          ? syncUnpaidPayrollRecords(
              prev.payroll,
              prev.employees,
              prev.attendance,
              nextLoans,
              prev.settings.workingDaysPerMonth,
              { employeeId: target.employeeId, syncLoans: true }
            )
          : prev.payroll;
        return {
          ...prev,
          employeeLoans: nextLoans,
          payroll: nextPayroll,
        };
      });
      notify(`Deleted ${loanId}.`);
    },
    [notify]
  );

  // --- Employee Actions (Synchronized with Payroll) ---
  const createEmployeeRecord = useCallback(
    (payload: Omit<Employee, 'id'>): Employee => {
      const id = `EMP-${String(state.counters.emp).padStart(3, '0')}`;
      const created: Employee = { ...payload, id };
      const currentMonth = getCurrentMonthISO();

      setState((prev) => {
        const actualId = `EMP-${String(prev.counters.emp).padStart(3, '0')}`;
        const finalEmp: Employee = { ...payload, id: actualId };
        const nextEmployees = [...prev.employees, finalEmp];

        // If current month payroll already exists and employee is Active, auto-append draft row
        const hasCurrentPayroll = prev.payroll.some((p) => p.month === currentMonth);
        let nextPayroll = prev.payroll;
        let nextPayCounter = prev.counters.pay;
        if (hasCurrentPayroll && finalEmp.status === 'Active') {
          const seqId = `PAY-${currentMonth.replace('-', '')}-${String(
            nextPayCounter++
          ).padStart(2, '0')}`;
          const draft = computeDraftPayrollForEmployee(
            finalEmp,
            currentMonth,
            prev.settings.workingDaysPerMonth,
            prev.attendance,
            prev.employeeLoans,
            seqId
          );
          nextPayroll = [...prev.payroll, draft];
        }

        return {
          ...prev,
          employees: nextEmployees,
          payroll: nextPayroll,
          counters: {
            ...prev.counters,
            emp: prev.counters.emp + 1,
            pay: nextPayCounter,
          },
        };
      });
      notify(`Employee "${payload.name}" registered.`);
      return created;
    },
    [state.counters.emp, notify]
  );

  const handleQuickCreateEmployee = useCallback(
    (payload: {
      name: string;
      phone: string;
      designation: string;
      basicSalary: number;
      allowances: number;
    }): Employee => {
      return createEmployeeRecord({
        name: payload.name,
        phone: payload.phone,
        email: '',
        designation: payload.designation,
        department: 'Operations',
        joiningDate: getTodayISO(),
        basicSalary: payload.basicSalary,
        allowances: payload.allowances,
        bankAccount: '',
        status: 'Active',
      });
    },
    [createEmployeeRecord]
  );

  const handleUpdateEmployee = useCallback(
    (emp: Employee) => {
      setState((prev) => {
        const nextEmployees = prev.employees.map((e) => (e.id === emp.id ? emp : e));
        const nextLoans = prev.employeeLoans.map((l) =>
          l.employeeId === emp.id ? { ...l, employeeName: emp.name } : l
        );
        const nextPayroll = syncUnpaidPayrollRecords(
          prev.payroll,
          nextEmployees,
          prev.attendance,
          nextLoans,
          prev.settings.workingDaysPerMonth,
          { employeeId: emp.id, syncSalaryMaster: true }
        );
        return {
          ...prev,
          employees: nextEmployees,
          employeeLoans: nextLoans,
          payroll: nextPayroll,
        };
      });
      notify(`Updated ${emp.name} and synced payroll.`);
    },
    [notify]
  );

  // --- Attendance Actions (Auto-Syncs Unpaid Payroll for that Month) ---
  const handleSetAttendance = useCallback(
    (employeeId: string, date: string, status: AttendanceStatus) => {
      const id = `${employeeId}_${date}`;
      const month = date.slice(0, 7);
      setState((prev) => {
        const exists = prev.attendance.some((a) => a.id === id);
        const nextAttendance = exists
          ? prev.attendance.map((a) => (a.id === id ? { ...a, status } : a))
          : [...prev.attendance, { id, employeeId, date, status }];
        const nextPayroll = syncUnpaidPayrollRecords(
          prev.payroll,
          prev.employees,
          nextAttendance,
          prev.employeeLoans,
          prev.settings.workingDaysPerMonth,
          { month, employeeId }
        );
        return {
          ...prev,
          attendance: nextAttendance,
          payroll: nextPayroll,
        };
      });
    },
    []
  );

  const handleMarkAllPresent = useCallback(
    (date: string) => {
      const month = date.slice(0, 7);
      setState((prev) => {
        const activeEmps = prev.employees.filter((e) => e.status === 'Active');
        const map = new Map(prev.attendance.map((a) => [a.id, a]));
        activeEmps.forEach((emp) => {
          const id = `${emp.id}_${date}`;
          map.set(id, { id, employeeId: emp.id, date, status: 'Present' });
        });
        const nextAttendance = Array.from(map.values());
        const nextPayroll = syncUnpaidPayrollRecords(
          prev.payroll,
          prev.employees,
          nextAttendance,
          prev.employeeLoans,
          prev.settings.workingDaysPerMonth,
          { month }
        );
        return {
          ...prev,
          attendance: nextAttendance,
          payroll: nextPayroll,
        };
      });
      notify(`Marked all active employees Present for ${date}.`);
    },
    [notify]
  );

  // --- Payroll Actions ---
  const handleSyncMonthPayroll = useCallback(
    (month: string) => {
      setState((prev) => {
        const activeEmps = prev.employees.filter((e) => e.status === 'Active');
        const existingMap = new Map(
          prev.payroll
            .filter((p) => p.month === month)
            .map((p) => [p.employeeId, p])
        );
        const otherMonths = prev.payroll.filter((p) => p.month !== month);
        let paySeq = prev.counters.pay;

        const syncedMonth: PayrollRecord[] = activeEmps.map((emp) => {
          const existing = existingMap.get(emp.id);
          if (existing) {
            if (getPayrollPaid(existing) > 0) {
              return existing; // Preserve records with recorded payments
            }
            return syncUnpaidPayrollRecords(
              [existing],
              prev.employees,
              prev.attendance,
              prev.employeeLoans,
              prev.settings.workingDaysPerMonth,
              { month, employeeId: emp.id, syncLoans: true }
            )[0];
          }
          const seqId = `PAY-${month.replace('-', '')}-${String(paySeq++).padStart(2, '0')}`;
          return computeDraftPayrollForEmployee(
            emp,
            month,
            prev.settings.workingDaysPerMonth,
            prev.attendance,
            prev.employeeLoans,
            seqId
          );
        });

        return {
          ...prev,
          payroll: [...syncedMonth, ...otherMonths],
          counters: { ...prev.counters, pay: paySeq },
        };
      });
      notify(`Synced payroll with attendance & loan balances for ${month}.`);
    },
    [notify]
  );

  const handleUpdatePayrollDraft = useCallback(
    (updated: PayrollRecord) => {
      setState((prev) => ({
        ...prev,
        payroll: prev.payroll.map((p) => (p.id === updated.id ? updated : p)),
      }));
      notify(`Updated payroll calculation for ${updated.employeeName}.`);
    },
    [notify]
  );

  const handleRecordSalaryPayment = useCallback(
    (
      payrollId: string,
      payload: {
        date: string;
        amount: number;
        method: PaymentMethod;
        referenceNumber: string;
        note: string;
      }
    ) => {
      setState((prev) => {
        const target = prev.payroll.find((p) => p.id === payrollId);
        if (!target) return prev;
        const balance = getPayrollBalance(target);
        const payAmt = Math.min(payload.amount, balance);
        if (payAmt <= 0) return prev;

        const shouldApplyLoan =
          !target.loanDeductionApplied && target.loanDeduction > 0 && Boolean(target.loanId);

        let nextLoans = prev.employeeLoans;
        if (shouldApplyLoan && target.loanId) {
          nextLoans = prev.employeeLoans.map((l) => {
            if (l.id !== target.loanId) return l;
            const out = getLoanOutstandingAmount(l);
            const dedAmt = Math.min(target.loanDeduction, out);
            if (dedAmt <= 0) return l;
            return {
              ...l,
              repayments: [
                ...l.repayments,
                {
                  id: `LREP-${Date.now()}`,
                  date: payload.date,
                  amount: dedAmt,
                  source: 'Payroll Deduction' as const,
                  payrollId: target.id,
                  note: `Salary deduction (${target.month})`,
                },
              ],
            };
          });
        }

        const newPayment: SalaryPaymentRecord = {
          id: `SAL-${Date.now()}`,
          date: payload.date,
          amount: payAmt,
          method: payload.method,
          referenceNumber: payload.referenceNumber,
          note: payload.note,
        };

        const nextPayroll = prev.payroll.map((p) =>
          p.id === payrollId
            ? {
                ...p,
                loanDeductionApplied: p.loanDeductionApplied || shouldApplyLoan,
                payments: [...(p.payments ?? []), newPayment],
              }
            : p
        );

        return {
          ...prev,
          payroll: nextPayroll,
          employeeLoans: nextLoans,
        };
      });
      notify(`Salary payment of ${formatINR(payload.amount)} recorded.`);
    },
    [notify]
  );

  const handleSaveSettings = useCallback(
    (next: BusinessSettings) => {
      setState((prev) => ({
        ...prev,
        settings: next,
        payroll: syncUnpaidPayrollRecords(
          prev.payroll,
          prev.employees,
          prev.attendance,
          prev.employeeLoans,
          next.workingDaysPerMonth,
          {}
        ),
      }));
      notify('Settings updated.');
    },
    [notify]
  );

  const handleResetSampleData = useCallback(() => {
    const fresh = createInitialAppState();
    setState(fresh);
    setActiveModule('dashboard');
    notify('Restored Sri Murugan Traders sample data.');
  }, [notify]);

  return (
    <div className="min-h-screen flex bg-[#F5F7FB] text-[#172033]">
      <Sidebar
        activeModule={activeModule}
        onNavigate={setActiveModule}
        settings={state.settings}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <TopHeader
          activeModule={activeModule}
          state={state}
          onNavigate={setActiveModule}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onSelectSearchResult={(mod, id) => {
            setActiveModule(mod);
            if (id) setInspectTarget({ module: mod, id });
          }}
          onMarkNotificationsRead={() =>
            setState((prev) => ({
              ...prev,
              notifications: prev.notifications.map((n) => ({ ...n, read: true })),
            }))
          }
          onResetSampleData={handleResetSampleData}
        />

        <main className="flex-1 p-4 md:p-6 max-w-[1600px] w-full mx-auto">
          {activeModule === 'dashboard' && (
            <DashboardView
              state={state}
              onNavigate={setActiveModule}
              onInspectIncome={(id) => {
                setActiveModule('income');
                setInspectTarget({ module: 'income', id });
              }}
              onInspectExpense={(id) => {
                setActiveModule('expenditure');
                setInspectTarget({ module: 'expenditure', id });
              }}
              onQuickAddIncome={() => {
                setQuickAddTarget('income');
                setActiveModule('income');
              }}
              onQuickAddExpense={() => {
                setQuickAddTarget('expenditure');
                setActiveModule('expenditure');
              }}
            />
          )}

          {activeModule === 'employees' && (
            <EmployeesView
              state={state}
              initialInspectId={
                inspectTarget?.module === 'employees' ? inspectTarget.id : null
              }
              onClearInspectId={() => setInspectTarget(null)}
              onAddEmployee={createEmployeeRecord}
              onUpdateEmployee={handleUpdateEmployee}
              onNavigateToAdvancesForEmployee={(empId) => {
                setInitialAdvanceEmpId(empId);
                setActiveModule('advances');
              }}
            />
          )}

          {activeModule === 'attendance' && (
            <AttendanceView
              state={state}
              onSetAttendance={handleSetAttendance}
              onMarkAllPresent={handleMarkAllPresent}
              onQuickCreateEmployee={handleQuickCreateEmployee}
            />
          )}

          {activeModule === 'payroll' && (
            <PayrollView
              state={state}
              onSyncMonthPayroll={handleSyncMonthPayroll}
              onUpdatePayrollDraft={handleUpdatePayrollDraft}
              onRecordSalaryPayment={handleRecordSalaryPayment}
              onQuickCreateEmployee={handleQuickCreateEmployee}
            />
          )}

          {activeModule === 'income' && (
            <IncomeView
              state={state}
              initialInspectId={
                inspectTarget?.module === 'income' ? inspectTarget.id : null
              }
              onClearInspectId={() => setInspectTarget(null)}
              initialOpenAdd={quickAddTarget === 'income'}
              onClearOpenAdd={() => setQuickAddTarget(null)}
              onCreateCategory={(name, group) =>
                handleCreateCategory('income', name, group)
              }
              onRenameCategory={(id, name, group) =>
                handleRenameCategory('income', id, name, group)
              }
              onToggleCategory={handleToggleCategory}
              onQuickCreateCustomer={handleQuickCreateCustomer}
              onUpdateCustomer={handleUpdateCustomer}
              onAddIncome={handleAddIncome}
              onUpdateIncome={handleUpdateIncome}
              onAddIncomeSettlement={handleAddIncomeSettlement}
              onDeleteIncome={handleDeleteIncome}
              onRecordCustomerAdvance={(payload) =>
                handleRecordPartyAdvance({ type: 'customer', ...payload })
              }
            />
          )}

          {activeModule === 'expenditure' && (
            <ExpenditureView
              state={state}
              initialInspectId={
                inspectTarget?.module === 'expenditure' ? inspectTarget.id : null
              }
              onClearInspectId={() => setInspectTarget(null)}
              initialOpenAdd={quickAddTarget === 'expenditure'}
              onClearOpenAdd={() => setQuickAddTarget(null)}
              onCreateCategory={(name, group) =>
                handleCreateCategory('expense', name, group)
              }
              onRenameCategory={(id, name, group) =>
                handleRenameCategory('expense', id, name, group)
              }
              onToggleCategory={handleToggleCategory}
              onQuickCreateSupplier={handleQuickCreateSupplier}
              onUpdateSupplier={handleUpdateSupplier}
              onAddExpense={handleAddExpense}
              onUpdateExpense={handleUpdateExpense}
              onAddExpenseSettlement={handleAddExpenseSettlement}
              onDeleteExpense={handleDeleteExpense}
              onRecordSupplierAdvance={(payload) =>
                handleRecordPartyAdvance({ type: 'supplier', ...payload })
              }
            />
          )}

          {activeModule === 'advances' && (
            <AdvancesView
              state={state}
              initialEmployeeId={initialAdvanceEmpId}
              onClearInitialEmployeeId={() => setInitialAdvanceEmpId(null)}
              onQuickCreateCustomer={handleQuickCreateCustomer}
              onQuickCreateSupplier={handleQuickCreateSupplier}
              onUpdateCustomer={handleUpdateCustomer}
              onUpdateSupplier={handleUpdateSupplier}
              onQuickCreateEmployee={handleQuickCreateEmployee}
              onRecordPartyAdvance={handleRecordPartyAdvance}
              onApplyAdvanceToTransaction={handleApplyAdvanceToTransaction}
              onRefundPartyAdvance={handleRefundPartyAdvance}
              onDeletePartyAdvance={handleDeletePartyAdvance}
              onIssueEmployeeLoan={handleIssueEmployeeLoan}
              onRepayEmployeeLoan={handleRepayEmployeeLoan}
              onDeleteEmployeeLoan={handleDeleteEmployeeLoan}
            />
          )}

          {activeModule === 'reports' && <ReportsView state={state} />}

          {activeModule === 'settings' && (
            <SettingsView
              state={state}
              onSaveSettings={handleSaveSettings}
              onCreateCategory={handleCreateCategory}
              onRenameCategory={handleRenameCategory}
              onToggleCategory={handleToggleCategory}
              onResetSampleData={handleResetSampleData}
            />
          )}
        </main>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-4 right-4 z-[70] bg-[#172554] text-white text-[12px] font-medium px-3.5 py-2.5 rounded-[8px] shadow-lg flex items-center gap-2 max-w-sm"
        >
          <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-300 hover:text-white ml-1"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
