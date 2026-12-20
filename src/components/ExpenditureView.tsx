import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  IndianRupee,
  Layers,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppState,
  Category,
  CategoryGroup,
  ExpenseCategoryGroup,
  ExpenseTransaction,
  PAYMENT_METHODS,
  PaymentMethod,
  SettlementRecord,
  SettlementStatus,
  Supplier,
  SupplierCreatePayload,
} from '../types/paytamil';
import {
  formatCompactINR,
  formatDateISO,
  formatIndianDate,
  formatINR,
  getAdvanceAvailableAmount,
  getExpenseBalance,
  getExpensePaid,
  getExpenseStatus,
  getPartyAdvanceBalance,
  getPartyOutstandingBalance,
  getTodayISO,
} from '../utils/accounting';
import { CategoryCombobox } from './CategoryCombobox';
import { PartyCombobox } from './PartyCombobox';
import { PartyEditModal } from './PartyEditModal';
import { QuickCreatePartyForm } from './QuickCreatePartyForm';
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

interface ExpenditureViewProps {
  state: AppState;
  initialInspectId?: string | null;
  onClearInspectId: () => void;
  initialOpenAdd?: boolean;
  onClearOpenAdd?: () => void;
  onCreateCategory: (name: string, group: CategoryGroup) => Category | null;
  onRenameCategory: (id: string, name: string, group: CategoryGroup) => string | null;
  onToggleCategory: (id: string) => void;
  onQuickCreateSupplier: (payload: SupplierCreatePayload) => Supplier | null;
  onUpdateSupplier: (updated: Supplier) => string | null;
  onAddExpense: (tx: Omit<ExpenseTransaction, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateExpense: (tx: ExpenseTransaction) => void;
  onAddExpenseSettlement: (txId: string, settlement: Omit<SettlementRecord, 'id'>) => void;
  onDeleteExpense: (txId: string) => void;
  onRecordSupplierAdvance: (payload: {
    date: string;
    partyId: string;
    partyName: string;
    amount: number;
    method: PaymentMethod;
    referenceNumber: string;
    note: string;
  }) => void;
}

type DatePreset = 'all' | 'month' | '3m' | 'fy' | 'custom';
type ExpenseStatusFilter = 'All' | 'Due' | SettlementStatus;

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

export function ExpenditureView({
  state,
  initialInspectId,
  onClearInspectId,
  initialOpenAdd,
  onClearOpenAdd,
  onCreateCategory,
  onRenameCategory,
  onToggleCategory,
  onQuickCreateSupplier,
  onUpdateSupplier,
  onAddExpense,
  onUpdateExpense,
  onAddExpenseSettlement,
  onDeleteExpense,
  onRecordSupplierAdvance,
}: ExpenditureViewProps) {
  // --- Filters & Date Range ---
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState<'' | ExpenseCategoryGroup>('');
  const [statusFilter, setStatusFilter] = useState<ExpenseStatusFilter>('All');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // --- Modals ---
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addDialogStep, setAddDialogStep] = useState<'form' | 'create_supplier'>('form');
  const [quickSupplierPrefill, setQuickSupplierPrefill] = useState('');
  const [detailId, setDetailId] = useState<string | null>(initialInspectId ?? null);
  const [detailQuickCreateSupplier, setDetailQuickCreateSupplier] = useState<string | null>(null);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [voucherId, setVoucherId] = useState<string | null>(null);

  // --- Add Expense / Supplier Advance Form State ---
  const [entryMode, setEntryMode] = useState<'expense' | 'advance'>('expense');
  const [formSupplierId, setFormSupplierId] = useState('sup-walkin');
  const [formCategoryId, setFormCategoryId] = useState('cat-exp-inv');
  const [formDate, setFormDate] = useState(getTodayISO());
  const [formDesc, setFormDesc] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [settlementChoice, setSettlementChoice] = useState<'full' | 'partial' | 'pending'>('full');
  const [applyAdvance, setApplyAdvance] = useState(false);
  const [advanceApplyAmt, setAdvanceApplyAmt] = useState('');
  const [cashPayAmt, setCashPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>(state.settings.defaultPaymentMethod);
  const [payRef, setPayRef] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [formErr, setFormErr] = useState('');

  // --- Detail Modal State ---
  const [payBoxOpen, setPayBoxOpen] = useState(false);
  const [addPayAmt, setAddPayAmt] = useState('');
  const [addPayMethod, setAddPayMethod] = useState<PaymentMethod>(
    state.settings.defaultPaymentMethod
  );
  const [addPayDate, setAddPayDate] = useState(getTodayISO());
  const [addPayRef, setAddPayRef] = useState('');
  const [addPayMode, setAddPayMode] = useState<'payment' | 'advance'>('payment');
  const [detailErr, setDetailErr] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [editSupplierId, setEditSupplierId] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (initialInspectId) {
      setDetailId(initialInspectId);
      setPayBoxOpen(false);
      setEditMode(false);
      setDetailQuickCreateSupplier(null);
      setConfirmDelete(false);
      setDetailErr('');
      onClearInspectId();
    }
  }, [initialInspectId, onClearInspectId]);

  const supplierById = useMemo(
    () => new Map(state.suppliers.map((s) => [s.id, s])),
    [state.suppliers]
  );

  const supplierFilterOptions = useMemo(() => {
    const names = new Set<string>();
    state.suppliers.forEach((s) => {
      if (s.name.trim()) names.add(s.name.trim());
    });
    state.expenses.forEach((tx) => {
      if (tx.supplierName.trim()) names.add(tx.supplierName.trim());
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [state.suppliers, state.expenses]);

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

  // Base scoped list filtered by Search, Supplier, Date Range (for segmented count badges)
  const baseScopedExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    const supQ = supplierFilter.trim().toLowerCase();
    const { start, end } = normalizedRange;

    return state.expenses
      .filter((tx) => {
        if (q) {
          const hit =
            tx.id.toLowerCase().includes(q) ||
            tx.supplierName.toLowerCase().includes(q) ||
            tx.categoryName.toLowerCase().includes(q) ||
            tx.description.toLowerCase().includes(q);
          if (!hit) return false;
        }
        if (supQ && !tx.supplierName.toLowerCase().includes(supQ)) return false;
        if (start && tx.date < start) return false;
        if (end && tx.date > end) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  }, [state.expenses, search, supplierFilter, normalizedRange]);

  const filtered = useMemo(() => {
    return baseScopedExpenses.filter((tx) => {
      if (groupFilter && tx.categoryGroup !== groupFilter) return false;
      const status = getExpenseStatus(tx);
      const balance = getExpenseBalance(tx);
      if (statusFilter === 'Due' && balance <= 0) return false;
      if (
        statusFilter !== 'All' &&
        statusFilter !== 'Due' &&
        status !== statusFilter
      ) {
        return false;
      }
      return true;
    });
  }, [baseScopedExpenses, groupFilter, statusFilter]);

  // Filter-aware 4 KPI Summary Cards (respond dynamically to date range & active filters)
  const summary = useMemo(() => {
    let totalExpenses = 0;
    let totalPaid = 0;
    let totalPending = 0;
    let supplierPurchases = 0;
    let purchaseCount = 0;
    let operatingExpenses = 0;
    let operatingCount = 0;
    let dueCount = 0;

    filtered.forEach((tx) => {
      const paid = getExpensePaid(tx);
      const bal = getExpenseBalance(tx);
      totalExpenses += tx.amount;
      totalPaid += paid;
      totalPending += bal;
      if (tx.categoryGroup === 'Supplier Purchase') {
        supplierPurchases += tx.amount;
        purchaseCount++;
      } else {
        operatingExpenses += tx.amount;
        operatingCount++;
      }
      if (bal > 0) dueCount++;
    });

    totalExpenses = roundPaise(totalExpenses);
    totalPaid = roundPaise(totalPaid);
    totalPending = roundPaise(totalPending);
    supplierPurchases = roundPaise(supplierPurchases);
    operatingExpenses = roundPaise(operatingExpenses);

    const paidPct =
      totalExpenses > 0 ? Math.round((totalPaid / totalExpenses) * 100) : 0;
    const purchaseShare =
      totalExpenses > 0 ? Math.round((supplierPurchases / totalExpenses) * 100) : 0;
    const operatingShare =
      totalExpenses > 0 ? Math.round((operatingExpenses / totalExpenses) * 100) : 0;

    return {
      totalExpenses,
      totalPaid,
      totalPending,
      supplierPurchases,
      purchaseCount,
      operatingExpenses,
      operatingCount,
      dueCount,
      paidPct,
      purchaseShare,
      operatingShare,
    };
  }, [filtered]);

  const totalSupplierAdvancesAvail = useMemo(() => {
    const supQ = supplierFilter.trim().toLowerCase();
    return roundPaise(
      state.advances
        .filter((a) => a.type === 'supplier')
        .filter((a) => !supQ || a.partyName.toLowerCase().includes(supQ))
        .reduce((s, a) => s + getAdvanceAvailableAmount(a, state.incomes, state.expenses), 0)
    );
  }, [state.advances, state.incomes, state.expenses, supplierFilter]);

  const scopedCounts = useMemo(() => {
    let purchase = 0;
    let operating = 0;
    let due = 0;
    let paid = 0;
    let partial = 0;
    let pending = 0;

    baseScopedExpenses.forEach((tx) => {
      if (tx.categoryGroup === 'Supplier Purchase') purchase++;
      else operating++;
      const st = getExpenseStatus(tx);
      if (getExpenseBalance(tx) > 0) due++;
      if (st === 'Paid') paid++;
      else if (st === 'Partial') partial++;
      else pending++;
    });

    return {
      total: baseScopedExpenses.length,
      purchase,
      operating,
      due,
      paid,
      partial,
      pending,
    };
  }, [baseScopedExpenses]);

  const activeFilterCount =
    (search ? 1 : 0) +
    (supplierFilter ? 1 : 0) +
    (groupFilter ? 1 : 0) +
    (statusFilter !== 'All' ? 1 : 0) +
    (startDate || endDate || datePreset !== 'all' ? 1 : 0);

  const resetAllFilters = () => {
    setSearch('');
    setSupplierFilter('');
    setGroupFilter('');
    setStatusFilter('All');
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

  // --- Add Form Derived State ---
  const selectedFormCategory = useMemo(
    () =>
      state.categories.find(
        (c) => c.id === formCategoryId && c.module === 'expense'
      ) ?? null,
    [state.categories, formCategoryId]
  );

  const availableSupplierAdvances = useMemo(() => {
    if (!formSupplierId || formSupplierId === 'sup-walkin') return [];
    return state.advances
      .filter((a) => a.type === 'supplier' && a.partyId === formSupplierId)
      .map((a) => ({
        ...a,
        available: getAdvanceAvailableAmount(a, state.incomes, state.expenses),
      }))
      .filter((a) => a.available > 0);
  }, [formSupplierId, state.advances, state.incomes, state.expenses]);

  const totalAvailForSelected = roundPaise(
    availableSupplierAdvances.reduce((s, a) => s + a.available, 0)
  );

  const selectedSupplierContext = useMemo(() => {
    const supplier = supplierById.get(formSupplierId);
    if (!supplier || supplier.isWalkIn) return null;
    const pendingBills = state.expenses.filter(
      (tx) => tx.supplierId === supplier.id && getExpenseBalance(tx) > 0
    );
    const pendingPayable = roundPaise(
      pendingBills.reduce((s, tx) => s + getExpenseBalance(tx), 0)
    );
    return {
      supplier,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      gstin: supplier.gstin,
      supplyCategory: supplier.supplyCategory,
      paymentTerms: supplier.paymentTerms,
      pendingCount: pendingBills.length,
      pendingPayable,
      availAdvance: totalAvailForSelected,
    };
  }, [formSupplierId, supplierById, state.expenses, totalAvailForSelected]);

  const openAddModal = () => {
    const defaultCat =
      state.categories.find(
        (c) =>
          c.module === 'expense' && c.isActive && c.group === 'Supplier Purchase'
      ) ?? state.categories.find((c) => c.module === 'expense' && c.isActive);

    setAddDialogStep('form');
    setQuickSupplierPrefill('');
    setEntryMode('expense');
    setFormSupplierId('sup-walkin');
    setFormCategoryId(defaultCat?.id ?? '');
    setFormDate(getTodayISO());
    setFormDesc('');
    setFormAmount('');
    setSettlementChoice('full');
    setApplyAdvance(false);
    setAdvanceApplyAmt('');
    setCashPayAmt('');
    setPayMethod(state.settings.defaultPaymentMethod);
    setPayRef('');
    setFormNotes('');
    setConfirmDuplicate(false);
    setFormErr('');
    setAddModalOpen(true);
  };

  useEffect(() => {
    if (initialOpenAdd) {
      openAddModal();
      onClearOpenAdd?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOpenAdd]);

  const numAmount = Math.max(0, roundPaise(Number(formAmount) || 0));
  const parsedAdvUse = applyAdvance
    ? Math.max(0, roundPaise(Number(advanceApplyAmt) || 0))
    : 0;
  const maxAdvApplicable = Math.min(numAmount, totalAvailForSelected);
  const effectiveAdvUsed = Math.min(parsedAdvUse, maxAdvApplicable);
  const remainingAfterAdv = Math.max(0, roundPaise(numAmount - effectiveAdvUsed));

  const effectiveCashPaid =
    settlementChoice === 'full'
      ? remainingAfterAdv
      : settlementChoice === 'partial'
      ? Math.max(0, roundPaise(Number(cashPayAmt) || 0))
      : 0;

  const totalSettledPreview = roundPaise(
    effectiveAdvUsed + Math.min(effectiveCashPaid, remainingAfterAdv)
  );

  const potentialDuplicateMatch = useMemo(() => {
    if (numAmount <= 0 || !formDate || !formSupplierId) return null;
    if (entryMode === 'advance') {
      return (
        state.advances.find(
          (a) =>
            a.type === 'supplier' &&
            a.partyId === formSupplierId &&
            a.date === formDate &&
            Math.abs(a.amount - numAmount) < 0.01
        ) ?? null
      );
    }
    const normalizedDesc = formDesc.trim().toLowerCase();
    return (
      state.expenses.find(
        (tx) =>
          tx.supplierId === formSupplierId &&
          tx.date === formDate &&
          tx.categoryId === formCategoryId &&
          Math.abs(tx.amount - numAmount) < 0.01 &&
          (!normalizedDesc || tx.description.trim().toLowerCase() === normalizedDesc)
      ) ?? null
    );
  }, [
    entryMode,
    formDate,
    formSupplierId,
    formCategoryId,
    formDesc,
    numAmount,
    state.expenses,
    state.advances,
  ]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDate) {
      setFormErr('Please select a transaction date.');
      return;
    }
    if (numAmount <= 0) {
      setFormErr('Enter a valid positive amount.');
      return;
    }

    const supplier = supplierById.get(formSupplierId);
    if (!supplier) {
      setFormErr('Select a supplier.');
      return;
    }

    if (potentialDuplicateMatch && !confirmDuplicate) {
      setFormErr(
        `A matching ${
          entryMode === 'expense' ? 'expense record' : 'supplier advance'
        } (${potentialDuplicateMatch.id}) already exists for this date and amount. Tick "Confirm repeat entry" below if intentional.`
      );
      return;
    }

    if (entryMode === 'advance') {
      if (supplier.isWalkIn) {
        setFormErr('Select or quick-add a named supplier to record a Supplier Advance.');
        return;
      }
      onRecordSupplierAdvance({
        date: formDate,
        partyId: supplier.id,
        partyName: supplier.name,
        amount: numAmount,
        method: payMethod,
        referenceNumber: payRef.trim(),
        note: formNotes.trim() || formDesc.trim(),
      });
      setAddModalOpen(false);
      return;
    }

    const category = state.categories.find(
      (c) => c.id === formCategoryId && c.module === 'expense'
    );
    if (!category) {
      setFormErr('Select or create an expense category.');
      return;
    }

    if (applyAdvance && parsedAdvUse > totalAvailForSelected) {
      setFormErr('Advance adjustment exceeds available supplier advance balance.');
      return;
    }
    if (applyAdvance && parsedAdvUse > numAmount) {
      setFormErr('Advance adjustment cannot exceed bill amount.');
      return;
    }
    if (settlementChoice === 'partial' && effectiveCashPaid > remainingAfterAdv) {
      setFormErr('Payment amount exceeds remaining balance.');
      return;
    }
    if (settlementChoice === 'partial' && totalSettledPreview <= 0) {
      setFormErr('Enter a paid amount for partial settlement, or select Pending.');
      return;
    }

    const settlements: Omit<SettlementRecord, 'id'>[] = [];
    let advToAllocate = parsedAdvUse;
    if (applyAdvance && advToAllocate > 0) {
      for (const adv of availableSupplierAdvances) {
        if (advToAllocate <= 0) break;
        const take = roundPaise(Math.min(advToAllocate, adv.available));
        if (take > 0) {
          settlements.push({
            date: formDate,
            type: 'advance_adjustment',
            advanceId: adv.id,
            amount: take,
            note: `Adjusted from ${adv.id}`,
          });
          advToAllocate = roundPaise(advToAllocate - take);
        }
      }
    }

    if (effectiveCashPaid > 0) {
      settlements.push({
        date: formDate,
        type: 'payment',
        method: payMethod,
        amount: effectiveCashPaid,
        referenceNumber: payRef.trim(),
        note: settlementChoice === 'full' ? 'Full payment' : 'Part payment',
      });
    }

    onAddExpense({
      date: formDate,
      supplierId: supplier.id,
      supplierName: supplier.name,
      categoryId: category.id,
      categoryName: category.name,
      categoryGroup: category.group as ExpenseCategoryGroup,
      description: formDesc.trim() || `${category.name} bill`,
      amount: numAmount,
      settlements: settlements.map((s, idx) => ({
        ...s,
        id: `SET-E-${Date.now()}-${idx}`,
      })),
      notes: formNotes.trim(),
    });
    setAddModalOpen(false);
  };

  // --- Detail Modal Computed & Handlers ---
  const detailTx = detailId ? state.expenses.find((t) => t.id === detailId) ?? null : null;
  const voucherTx = voucherId ? state.expenses.find((t) => t.id === voucherId) ?? null : null;

  const detailAvailAdvances = useMemo(() => {
    if (!detailTx || detailTx.supplierId === 'sup-walkin') return [];
    return state.advances
      .filter((a) => a.type === 'supplier' && a.partyId === detailTx.supplierId)
      .map((a) => ({
        ...a,
        available: getAdvanceAvailableAmount(a, state.incomes, state.expenses),
      }))
      .filter((a) => a.available > 0);
  }, [detailTx, state.advances, state.incomes, state.expenses]);

  const detailTotalAvailAdv = roundPaise(
    detailAvailAdvances.reduce((s, a) => s + a.available, 0)
  );

  const openDetail = (id: string, openPayImmediately = false) => {
    const target = state.expenses.find((t) => t.id === id);
    const bal = target ? getExpenseBalance(target) : 0;
    setDetailId(id);
    setEditMode(false);
    setDetailQuickCreateSupplier(null);
    setConfirmDelete(false);
    setDetailErr('');
    setAddPayMode('payment');
    setAddPayAmt(bal > 0 ? String(bal) : '');
    setAddPayDate(getTodayISO());
    setAddPayMethod(state.settings.defaultPaymentMethod);
    setAddPayRef('');
    setPayBoxOpen(openPayImmediately && bal > 0);
  };

  const handleRecordDetailSettlement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTx) return;
    const balance = getExpenseBalance(detailTx);
    const val = roundPaise(Number(addPayAmt) || 0);
    if (!addPayDate) {
      setDetailErr('Select a payment date.');
      return;
    }
    if (val <= 0) {
      setDetailErr('Enter a positive amount.');
      return;
    }
    if (val > balance) {
      setDetailErr(`Cannot exceed payable balance (${formatINR(balance)}).`);
      return;
    }

    if (addPayMode === 'advance') {
      if (val > detailTotalAvailAdv) {
        setDetailErr(
          `Exceeds available supplier advance (${formatINR(detailTotalAvailAdv)}).`
        );
        return;
      }
      let rem = val;
      for (const adv of detailAvailAdvances) {
        if (rem <= 0) break;
        const take = roundPaise(Math.min(rem, adv.available));
        if (take > 0) {
          onAddExpenseSettlement(detailTx.id, {
            date: addPayDate,
            type: 'advance_adjustment',
            advanceId: adv.id,
            amount: take,
            note: `Adjusted from ${adv.id}`,
          });
          rem = roundPaise(rem - take);
        }
      }
    } else {
      onAddExpenseSettlement(detailTx.id, {
        date: addPayDate,
        type: 'payment',
        method: addPayMethod,
        amount: val,
        referenceNumber: addPayRef.trim(),
        note: val === balance ? 'Final settlement' : 'Installment paid',
      });
    }

    setPayBoxOpen(false);
    setAddPayAmt('');
    setAddPayRef('');
    setDetailErr('');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTx) return;
    const alreadyPaid = getExpensePaid(detailTx);
    const nextAmt = roundPaise(Number(editAmount) || 0);
    if (!editDate) {
      setDetailErr('Select a valid date.');
      return;
    }
    if (nextAmt <= 0) {
      setDetailErr('Amount must be greater than zero.');
      return;
    }
    if (nextAmt < alreadyPaid) {
      setDetailErr(
        `Amount cannot be less than already paid (${formatINR(alreadyPaid)}).`
      );
      return;
    }

    const partyLocked = detailTx.settlements.length > 0;
    const nextSupplier = partyLocked ? null : supplierById.get(editSupplierId) ?? null;
    if (!partyLocked && !nextSupplier) {
      setDetailErr('Select a valid supplier.');
      return;
    }

    const nextCategory = state.categories.find(
      (c) => c.id === editCategoryId && c.module === 'expense'
    );
    if (!nextCategory) {
      setDetailErr('Select a valid expense category.');
      return;
    }

    onUpdateExpense({
      ...detailTx,
      date: editDate,
      supplierId: nextSupplier ? nextSupplier.id : detailTx.supplierId,
      supplierName: nextSupplier ? nextSupplier.name : detailTx.supplierName,
      categoryId: nextCategory.id,
      categoryName: nextCategory.name,
      categoryGroup: nextCategory.group as ExpenseCategoryGroup,
      description: editDesc.trim() || detailTx.description,
      amount: nextAmt,
      notes: editNotes.trim(),
      updatedAt: new Date().toISOString(),
    });
    setEditMode(false);
    setDetailErr('');
  };

  return (
    <div className="space-y-4">
      {/* ==================== HEADER STRIP ==================== */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 no-print">
        <div className="space-y-0.5">
          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#172033]">
            Expenditure
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#64748B]">
            <span className="font-medium text-[#2563EB]">{activeRangeLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-num">{filtered.length} entries</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openAddModal}
            className="h-9 px-3.5 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] shadow-[0_1px_2px_rgba(37,99,235,0.2)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Expense</span>
          </button>
        </div>
      </section>

      {/* ==================== 4 INTERACTIVE SUMMARY CARDS ==================== */}
      <section
        aria-label="Expenditure overview"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 no-print"
      >
        {/* Card 1: Total Expenses */}
        <button
          type="button"
          onClick={() => {
            setGroupFilter('');
            setStatusFilter('All');
          }}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            groupFilter === '' && statusFilter === 'All'
              ? 'border-[#2563EB]/45'
              : 'border-[#E2E8F0] hover:border-[#2563EB]/35'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Total Expenses
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <IndianRupee className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
            {formatINR(summary.totalExpenses)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {formatCompactINR(summary.totalPaid)} paid
            </span>
            <span className="font-num font-medium text-[#16A34A]">
              {summary.paidPct}%
            </span>
          </div>
        </button>

        {/* Card 2: Supplier Purchases */}
        <button
          type="button"
          onClick={() =>
            setGroupFilter((prev) =>
              prev === 'Supplier Purchase' ? '' : 'Supplier Purchase'
            )
          }
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            groupFilter === 'Supplier Purchase'
              ? 'border-[#2563EB]/45'
              : 'border-[#E2E8F0] hover:border-[#2563EB]/35'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Supplier Purchases
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#EEF2FF] text-[#172554] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
            {formatINR(summary.supplierPurchases)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {summary.purchaseCount} {summary.purchaseCount === 1 ? 'bill' : 'bills'}
            </span>
            <span className="font-num font-medium text-[#172554]">
              {summary.purchaseShare}%
            </span>
          </div>
        </button>

        {/* Card 3: Operating Expenses */}
        <button
          type="button"
          onClick={() =>
            setGroupFilter((prev) =>
              prev === 'Operating Expense' ? '' : 'Operating Expense'
            )
          }
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            groupFilter === 'Operating Expense'
              ? 'border-[#2563EB]/45'
              : 'border-[#E2E8F0] hover:border-[#2563EB]/35'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Operating Expenses
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#F8FAFC] text-[#475569] flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
            {formatINR(summary.operatingExpenses)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {summary.operatingCount} {summary.operatingCount === 1 ? 'entry' : 'entries'}
            </span>
            <span className="font-num font-medium text-[#475569]">
              {summary.operatingShare}%
            </span>
          </div>
        </button>

        {/* Card 4: Outstanding Supplier Payments */}
        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === 'Due' ? 'All' : 'Due'))
          }
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            statusFilter === 'Due' || statusFilter === 'Pending' || statusFilter === 'Partial'
              ? 'border-[#D97706]/55'
              : 'border-[#E2E8F0] hover:border-[#D97706]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Payables Due
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#FFFBEB] text-[#D97706] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`text-[24px] font-semibold font-num tracking-[-0.02em] mt-2.5 ${
              summary.totalPending > 0 ? 'text-[#D97706]' : 'text-[#172033]'
            }`}
          >
            {formatINR(summary.totalPending)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {summary.dueCount > 0 ? `${summary.dueCount} open` : 'Settled'}
            </span>
            <span className="font-num font-medium text-[#2563EB]">
              Adv. {formatCompactINR(totalSupplierAdvancesAvail)}
            </span>
          </div>
        </button>
      </section>

      {/* ==================== DATE RANGE & SMART FILTERS BAR ==================== */}
      <FilterToolbar ariaLabel="Expenditure filters" className="no-print">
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
          placeholder="Search ref, supplier, description..."
          ariaLabel="Search expense records"
          className="w-full sm:w-56"
        />

        <div className="relative w-full sm:w-44 shrink-0">
          <TextAutocomplete
            value={supplierFilter}
            options={supplierFilterOptions}
            onChange={setSupplierFilter}
            placeholder="Filter supplier..."
            emptyLabel="No matching supplier"
            allowCreate={false}
            className={FILTER_AUTOCOMPLETE_CLASS}
          />
          {supplierFilter && (
            <button
              type="button"
              onClick={() => setSupplierFilter('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] z-10"
              aria-label="Clear supplier filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <FilterSelect<'' | ExpenseCategoryGroup>
          value={groupFilter}
          onChange={setGroupFilter}
          ariaLabel="Filter by expense classification"
          isActive={groupFilter !== ''}
          options={[
            { value: '', label: `All Classes (${scopedCounts.total})` },
            { value: 'Supplier Purchase', label: `Supplier Purchase (${scopedCounts.purchase})` },
            { value: 'Operating Expense', label: `Operating Expense (${scopedCounts.operating})` },
          ]}
        />

        <FilterSelect<ExpenseStatusFilter>
          value={statusFilter}
          onChange={setStatusFilter}
          ariaLabel="Filter by payment status"
          isActive={statusFilter !== 'All'}
          options={[
            { value: 'All', label: `All (${scopedCounts.total})` },
            { value: 'Due', label: `Due (${scopedCounts.due})` },
            { value: 'Paid', label: `Paid (${scopedCounts.paid})` },
            { value: 'Partial', label: `Partial (${scopedCounts.partial})` },
            { value: 'Pending', label: `Pending (${scopedCounts.pending})` },
          ]}
        />

        <FilterMeta
          label={`${filtered.length} of ${state.expenses.length} shown`}
          onReset={activeFilterCount > 0 ? resetAllFilters : undefined}
        />
      </FilterToolbar>

      {/* ==================== EXPENDITURE REGISTER TABLE ==================== */}
      <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                <th className="py-3 px-4 whitespace-nowrap">Expense Ref</th>
                <th className="py-3 px-3 whitespace-nowrap">Date</th>
                <th className="py-3 px-3 whitespace-nowrap">Supplier</th>
                <th className="py-3 px-3">Description</th>
                <th className="py-3 px-3 whitespace-nowrap">Category</th>
                <th className="py-3 px-3 whitespace-nowrap">Classification</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Total Amount</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Paid</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Outstanding</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 px-4 text-center text-[#64748B]">
                    {state.expenses.length === 0 ? (
                      <div className="space-y-2.5 max-w-md mx-auto">
                        <div className="font-medium text-[#172033]">
                          No expenditure transactions recorded yet.
                        </div>
                        <p className="text-[12px] text-[#64748B]">
                          Record your first supplier purchase bill or operating expense to
                          track settlements and supplier payables.
                        </p>
                        <button
                          type="button"
                          onClick={openAddModal}
                          className="mt-1 h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Expense</span>
                        </button>
                      </div>
                    ) : (
                      <div>
                        <div>No expenditure records match your current filters.</div>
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
                filtered.map((tx) => {
                  const paid = getExpensePaid(tx);
                  const balance = getExpenseBalance(tx);
                  const status = getExpenseStatus(tx);
                  return (
                    <tr
                      key={tx.id}
                      onClick={() => openDetail(tx.id)}
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                        {tx.id}
                      </td>
                      <td className="py-3 px-3 font-num text-[#64748B] whitespace-nowrap">
                        {formatIndianDate(tx.date, state.settings.dateFormat)}
                      </td>
                      <td className="py-3 px-3 font-medium text-[#172033] whitespace-nowrap">
                        {tx.supplierName}
                      </td>
                      <td className="py-3 px-3 text-[#475569] max-w-[230px]">
                        <div className="truncate">{tx.description}</div>
                        {tx.notes && (
                          <div className="text-[11px] text-[#94A3B8] truncate">
                            {tx.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#172033] whitespace-nowrap">
                        {tx.categoryName}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[11.5px]">
                        <span
                          className={
                            tx.categoryGroup === 'Supplier Purchase'
                              ? 'text-[#172554] font-medium'
                              : 'text-[#475569] font-medium'
                          }
                        >
                          {tx.categoryGroup}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-num font-semibold text-[#172033] whitespace-nowrap">
                        {formatINR(tx.amount)}
                      </td>
                      <td className="py-3 px-3 text-right font-num font-medium text-[#16A34A] whitespace-nowrap">
                        {paid > 0 ? formatINR(paid) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-num font-medium text-[#D97706] whitespace-nowrap">
                        {balance > 0 ? formatINR(balance) : '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusText status={status} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ==================== ADD EXPENSE / SUPPLIER ADVANCE MODAL ==================== */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40 no-print"
          onClick={() => setAddModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              {addDialogStep === 'create_supplier' ? (
                <h2 className="text-[16px] font-semibold text-[#172033]">
                  New Supplier
                </h2>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-[16px] font-semibold text-[#172033]">
                    {entryMode === 'expense' ? 'Add Expense' : 'Record Supplier Advance'}
                  </h2>
                  <div className="flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEntryMode('expense');
                        if (!formSupplierId) {
                          setFormSupplierId('sup-walkin');
                        }
                        setConfirmDuplicate(false);
                        setFormErr('');
                      }}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-[5px] transition-colors ${
                        entryMode === 'expense'
                          ? 'bg-[#172554] text-white'
                          : 'text-[#64748B] hover:text-[#172033]'
                      }`}
                    >
                      Expense
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEntryMode('advance');
                        if (formSupplierId === 'sup-walkin') {
                          setFormSupplierId('');
                        }
                        setApplyAdvance(false);
                        setAdvanceApplyAmt('');
                        setConfirmDuplicate(false);
                        setFormErr('');
                      }}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-[5px] transition-colors ${
                        entryMode === 'advance'
                          ? 'bg-[#172554] text-white'
                          : 'text-[#64748B] hover:text-[#172033]'
                      }`}
                    >
                      Advance
                    </button>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  if (addDialogStep === 'create_supplier') {
                    setAddDialogStep('form');
                  } else {
                    setAddModalOpen(false);
                  }
                }}
                className="text-[#64748B] hover:text-[#172033]"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addDialogStep === 'create_supplier' ? (
              <QuickCreatePartyForm
                type="supplier"
                initialName={quickSupplierPrefill}
                existingParties={state.suppliers}
                contextLabel={entryMode === 'expense' ? 'Add Expense' : 'Supplier Advance'}
                onCancel={() => setAddDialogStep('form')}
                onSubmit={(payload) => {
                  const created = onQuickCreateSupplier(payload as SupplierCreatePayload);
                  if (created) {
                    setFormSupplierId(created.id);
                    setApplyAdvance(false);
                    setAdvanceApplyAmt('');
                    setConfirmDuplicate(false);
                    setFormErr('');
                    setAddDialogStep('form');
                  }
                  return created;
                }}
              />
            ) : (
              <form
                onSubmit={handleAddSubmit}
                className="p-5 space-y-3.5 overflow-y-auto flex-1"
              >
                {/* Supplier & Date */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-8">
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Supplier {entryMode === 'advance' ? '*' : '(Optional)'}
                    </label>
                    <PartyCombobox
                      type="supplier"
                      parties={state.suppliers}
                      selectedId={formSupplierId}
                      advances={state.advances}
                      incomes={state.incomes}
                      expenses={state.expenses}
                      allowWalkIn={entryMode === 'expense'}
                      onSelect={(s) => {
                        setFormSupplierId(s.id);
                        setApplyAdvance(false);
                        setAdvanceApplyAmt('');
                        setConfirmDuplicate(false);
                        setFormErr('');
                      }}
                      onRequestCreate={(prefill) => {
                        setQuickSupplierPrefill(prefill);
                        setAddDialogStep('create_supplier');
                      }}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Date *
                    </label>
                    <input
                      type="date"
                      value={formDate}
                      onChange={(e) => {
                        setFormDate(e.target.value);
                        setConfirmDuplicate(false);
                      }}
                      className="w-full h-9 px-2.5 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                {/* Contextual Supplier Card */}
                {selectedSupplierContext && (
                  <div className="px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] space-y-1 text-[11.5px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {selectedSupplierContext.supplyCategory && (
                          <span className="font-medium text-[#172033]">
                            {selectedSupplierContext.supplyCategory}
                          </span>
                        )}
                        {selectedSupplierContext.phone && (
                          <span className="font-num text-[#172033]">
                            {selectedSupplierContext.phone}
                          </span>
                        )}
                        {selectedSupplierContext.email && (
                          <span>{selectedSupplierContext.email}</span>
                        )}
                        {selectedSupplierContext.paymentTerms && (
                          <span>Terms: {selectedSupplierContext.paymentTerms}</span>
                        )}
                        {selectedSupplierContext.gstin && (
                          <span className="font-num">
                            GSTIN: {selectedSupplierContext.gstin}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingSupplier(selectedSupplierContext.supplier)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline shrink-0"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </div>
                    {selectedSupplierContext.address && (
                      <div className="text-[#64748B] truncate">
                        {selectedSupplierContext.address}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#E2E8F0]/70 font-num">
                      <span className="text-[#64748B]">
                        Pending Bills ({selectedSupplierContext.pendingCount}):{' '}
                        <strong
                          className={
                            selectedSupplierContext.pendingPayable > 0
                              ? 'text-[#D97706]'
                              : 'text-[#172033]'
                          }
                        >
                          {formatINR(selectedSupplierContext.pendingPayable)}
                        </strong>
                      </span>
                      <span className="text-[#64748B]">
                        Prepaid Advance:{' '}
                        <strong className="text-[#2563EB]">
                          {formatINR(selectedSupplierContext.availAdvance)}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}

                {/* Expense Category (auto-resolves classification via Category Manager rules) */}
                {entryMode === 'expense' && (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-[11px] font-medium text-[#64748B]">
                        Expense Category (Search or create) *
                      </label>
                      {selectedFormCategory && (
                        <span className="text-[11px] text-[#64748B]">
                          Classification:{' '}
                          <strong className="text-[#172033] font-medium">
                            {selectedFormCategory.group}
                          </strong>
                        </span>
                      )}
                    </div>
                    <CategoryCombobox
                      module="expense"
                      categories={state.categories}
                      selectedId={formCategoryId}
                      onSelect={(c) => {
                        setFormCategoryId(c.id);
                        setConfirmDuplicate(false);
                        setFormErr('');
                      }}
                      onCreateCategory={onCreateCategory}
                    />
                  </div>
                )}

                {/* Amount & Description */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      {entryMode === 'expense' ? 'Amount (₹) *' : 'Advance Paid (₹) *'}
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={formAmount}
                      onChange={(e) => {
                        setFormAmount(e.target.value);
                        setConfirmDuplicate(false);
                        setFormErr('');
                      }}
                      placeholder="0"
                      className="w-full h-9 px-3 text-[12px] font-num font-semibold border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div className="sm:col-span-7">
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Description (Optional)
                    </label>
                    <input
                      type="text"
                      value={formDesc}
                      onChange={(e) => {
                        setFormDesc(e.target.value);
                        setConfirmDuplicate(false);
                      }}
                      placeholder={
                        entryMode === 'expense'
                          ? 'Bill items or service details'
                          : 'Purpose of supplier advance'
                      }
                      className="w-full h-9 px-3 text-[12px] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                {/* Settlement Section */}
                {entryMode === 'expense' ? (
                  <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] space-y-3">
                    {totalAvailForSelected > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0]">
                        <label className="flex items-center gap-2 text-[12px] font-medium text-[#172033] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={applyAdvance}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setApplyAdvance(checked);
                              if (checked && numAmount > 0) {
                                setAdvanceApplyAmt(
                                  String(Math.min(numAmount, totalAvailForSelected))
                                );
                              }
                            }}
                            className="w-4 h-4 accent-[#2563EB]"
                          />
                          <span>
                            Apply Supplier Advance (Avail:{' '}
                            <strong className="font-num text-[#2563EB]">
                              {formatINR(totalAvailForSelected)}
                            </strong>
                            )
                          </span>
                        </label>
                        {applyAdvance && (
                          <input
                            type="number"
                            min="0"
                            max={maxAdvApplicable}
                            step="any"
                            value={advanceApplyAmt}
                            onChange={(e) => setAdvanceApplyAmt(e.target.value)}
                            placeholder="Advance amount"
                            className="w-32 h-8 px-2.5 text-[12px] font-num bg-white border border-[#2563EB] rounded-[6px]"
                          />
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#64748B]">
                        Payment Settlement
                      </span>
                      <div className="flex items-center gap-1">
                        {(
                          [
                            ['full', 'Full Payment'],
                            ['partial', 'Partial'],
                            ['pending', 'Pending'],
                          ] as const
                        ).map(([k, lbl]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setSettlementChoice(k)}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-[5px] border transition-colors ${
                              settlementChoice === k
                                ? 'bg-[#172554] text-white border-[#172554]'
                                : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#172033]'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    {settlementChoice !== 'pending' && remainingAfterAdv > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {settlementChoice === 'partial' && (
                          <div>
                            <label className="block text-[11px] text-[#64748B] mb-1">
                              Paid Now (₹)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max={remainingAfterAdv}
                              step="any"
                              value={cashPayAmt}
                              onChange={(e) => setCashPayAmt(e.target.value)}
                              placeholder="0"
                              className="w-full h-9 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                            />
                          </div>
                        )}
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">
                            Method
                          </label>
                          <div className="grid grid-cols-3 gap-1">
                            {PAYMENT_METHODS.map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setPayMethod(m)}
                                className={`h-9 px-1.5 text-[11px] font-medium rounded-[6px] border transition-colors ${
                                  payMethod === m
                                    ? 'bg-[#172554] text-white border-[#172554]'
                                    : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#172033]'
                                }`}
                              >
                                {m === 'Bank Transfer' ? 'Bank' : m}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className={settlementChoice === 'full' ? 'sm:col-span-2' : ''}>
                          <label className="block text-[11px] text-[#64748B] mb-1">
                            Reference (Optional)
                          </label>
                          <input
                            type="text"
                            value={payRef}
                            onChange={(e) => setPayRef(e.target.value)}
                            placeholder="UPI / NEFT Ref"
                            className="w-full h-9 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-[12px] font-num">
                      <span className="text-[#64748B]">
                        Settled Now:{' '}
                        <strong className="text-[#16A34A]">
                          {formatINR(totalSettledPreview)}
                        </strong>
                      </span>
                      <span className="text-[#64748B]">
                        Payable Balance:{' '}
                        <strong className="text-[#D97706]">
                          {formatINR(Math.max(0, roundPaise(numAmount - totalSettledPreview)))}
                        </strong>
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Payment Method
                      </label>
                      <div className="grid grid-cols-3 gap-1">
                        {PAYMENT_METHODS.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setPayMethod(m)}
                            className={`h-9 px-2 text-[11px] font-medium rounded-[6px] border transition-colors ${
                              payMethod === m
                                ? 'bg-[#172554] text-white border-[#172554]'
                                : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#172033]'
                            }`}
                          >
                            {m === 'Bank Transfer' ? 'Bank' : m}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Reference Number (Optional)
                      </label>
                      <input
                        type="text"
                        value={payRef}
                        onChange={(e) => setPayRef(e.target.value)}
                        placeholder="UPI / Bank Ref"
                        className="w-full h-9 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Optional remark"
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
                        {formatIndianDate(formDate, state.settings.dateFormat)} for{' '}
                        <strong className="font-num">{formatINR(numAmount)}</strong>.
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

                <div className="pt-2.5 border-t border-[#E2E8F0] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(false)}
                    className="h-9 px-4 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded-[7px] hover:text-[#172033]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px]"
                  >
                    {entryMode === 'expense' ? 'Save Expense' : 'Save Advance'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ==================== EXPENSE DETAIL MODAL ==================== */}
      {detailTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40 no-print"
          onClick={() => setDetailId(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-2xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
              {detailQuickCreateSupplier !== null ? (
                <h2 className="text-[16px] font-semibold text-[#172033]">
                  New Supplier
                </h2>
              ) : (
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-[16px] font-semibold font-num text-[#172033]">
                      {detailTx.id}
                    </h2>
                    <StatusText status={getExpenseStatus(detailTx)} />
                  </div>
                  <div className="text-[12px] text-[#64748B] flex flex-wrap items-center gap-x-2">
                    <span className="font-medium text-[#172033]">
                      {detailTx.supplierName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{detailTx.categoryName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{detailTx.categoryGroup}</span>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  if (detailQuickCreateSupplier !== null) {
                    setDetailQuickCreateSupplier(null);
                  } else {
                    setDetailId(null);
                  }
                }}
                className="text-[#64748B] hover:text-[#172033]"
                aria-label="Close detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailQuickCreateSupplier !== null ? (
              <QuickCreatePartyForm
                type="supplier"
                initialName={detailQuickCreateSupplier}
                existingParties={state.suppliers}
                contextLabel={`Edit ${detailTx.id}`}
                onCancel={() => setDetailQuickCreateSupplier(null)}
                onSubmit={(payload) => {
                  const created = onQuickCreateSupplier(payload as SupplierCreatePayload);
                  if (created) {
                    setEditSupplierId(created.id);
                    setDetailErr('');
                    setDetailQuickCreateSupplier(null);
                  }
                  return created;
                }}
              />
            ) : (
              <>
                <div className="p-5 space-y-4 overflow-y-auto flex-1">
                  {/* 3 Summary Tiles */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>Bill Amount</span>
                        <Layers className="w-3.5 h-3.5 text-[#64748B]" />
                      </div>
                      <div className="text-[18px] font-semibold font-num text-[#172033] mt-1">
                        {formatINR(detailTx.amount)}
                      </div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>Amount Paid</span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                      </div>
                      <div className="text-[18px] font-semibold font-num text-[#16A34A] mt-1">
                        {formatINR(getExpensePaid(detailTx))}
                      </div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>Outstanding</span>
                        <Wallet className="w-3.5 h-3.5 text-[#D97706]" />
                      </div>
                      <div
                        className={`text-[18px] font-semibold font-num mt-1 ${
                          getExpenseBalance(detailTx) > 0
                            ? 'text-[#D97706]'
                            : 'text-[#172033]'
                        }`}
                      >
                        {formatINR(getExpenseBalance(detailTx))}
                      </div>
                    </div>
                  </div>

                  {/* Supplier Ledger Summary Strip */}
                  {detailTx.supplierId !== 'sup-walkin' && (
                    <div className="px-3.5 py-2.5 bg-white border border-[#E2E8F0] rounded-[8px] flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-num">
                      <span className="text-[#64748B]">
                        Supplier Total Payable:{' '}
                        <strong className="text-[#D97706]">
                          {formatINR(
                            getPartyOutstandingBalance(
                              detailTx.supplierId,
                              'supplier',
                              state.incomes,
                              state.expenses
                            )
                          )}
                        </strong>
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="text-[#64748B]">
                          Prepaid Advance:{' '}
                          <strong className="text-[#2563EB]">
                            {formatINR(
                              getPartyAdvanceBalance(
                                detailTx.supplierId,
                                'supplier',
                                state.advances,
                                state.incomes,
                                state.expenses
                              )
                            )}
                          </strong>
                        </span>
                        {(() => {
                          const supObj = state.suppliers.find(
                            (s) => s.id === detailTx.supplierId && !s.isWalkIn
                          );
                          return supObj ? (
                            <button
                              type="button"
                              onClick={() => setEditingSupplier(supObj)}
                              className="font-sans inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit Supplier</span>
                            </button>
                          ) : null;
                        })()}
                      </div>
                    </div>
                  )}

                  {/* Details OR Inline Edit Form */}
                  {!editMode ? (
                    <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
                      <div>
                        <div className="text-[11px] text-[#64748B]">Date</div>
                        <div className="font-num font-medium text-[#172033] mt-0.5">
                          {formatIndianDate(detailTx.date, state.settings.dateFormat)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#64748B]">Classification</div>
                        <div className="font-medium text-[#172033] mt-0.5">
                          {detailTx.categoryGroup}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#64748B]">Category</div>
                        <div className="font-medium text-[#172033] mt-0.5">
                          {detailTx.categoryName}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#64748B]">Status</div>
                        <div className="mt-0.5">
                          <StatusText status={getExpenseStatus(detailTx)} />
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-4 pt-2 border-t border-[#E2E8F0]">
                        <div className="text-[11px] text-[#64748B]">Description</div>
                        <div className="text-[#172033] mt-0.5">{detailTx.description}</div>
                      </div>
                      {detailTx.notes && (
                        <div className="col-span-2 sm:col-span-4">
                          <div className="text-[11px] text-[#64748B]">Notes</div>
                          <div className="text-[#475569] mt-0.5">{detailTx.notes}</div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <form
                      onSubmit={handleSaveEdit}
                      className="space-y-3 p-4 bg-[#F8FAFC] rounded-[8px] border border-[#E2E8F0]"
                    >
                      <div className="text-[12px] font-semibold text-[#172033]">
                        Edit Expense Record
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">
                          Supplier
                        </label>
                        {detailTx.settlements.length > 0 ? (
                          <div className="px-3 py-2 bg-white border border-[#E2E8F0] rounded-[6px] flex items-center justify-between gap-2 text-[12px]">
                            <span className="font-medium text-[#172033]">
                              {detailTx.supplierName}
                            </span>
                            <span className="text-[11px] text-[#64748B]">
                              Locked (payments or advances recorded)
                            </span>
                          </div>
                        ) : (
                          <PartyCombobox
                            type="supplier"
                            parties={state.suppliers}
                            selectedId={editSupplierId}
                            advances={state.advances}
                            incomes={state.incomes}
                            expenses={state.expenses}
                            allowWalkIn
                            onSelect={(s) => {
                              setEditSupplierId(s.id);
                              setDetailErr('');
                            }}
                            onRequestCreate={(prefill) =>
                              setDetailQuickCreateSupplier(prefill)
                            }
                          />
                        )}
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">
                          Category
                        </label>
                        <CategoryCombobox
                          module="expense"
                          categories={state.categories}
                          selectedId={editCategoryId}
                          onSelect={(c) => {
                            setEditCategoryId(c.id);
                            setDetailErr('');
                          }}
                          onCreateCategory={onCreateCategory}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">
                            Date
                          </label>
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="w-full h-9 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">
                            Amount (₹)
                          </label>
                          <input
                            type="number"
                            min="1"
                            step="any"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            className="w-full h-9 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">
                          Description
                        </label>
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          className="w-full h-9 px-2.5 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">
                          Notes
                        </label>
                        <input
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full h-9 px-2.5 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px]"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditMode(false)}
                          className="h-8 px-3 text-[11.5px] bg-white border border-[#E2E8F0] rounded-[6px]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="h-8 px-3.5 text-[11.5px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px]"
                        >
                          Save Changes
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Payment & Adjustment History */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <h3 className="text-[12.5px] font-semibold text-[#172033]">
                        Payment &amp; Settlement History ({detailTx.settlements.length})
                      </h3>
                    </div>

                    {payBoxOpen && (
                      <form
                        onSubmit={handleRecordDetailSettlement}
                        className="mb-3 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] space-y-2.5"
                      >
                        <div className="text-[11.5px] font-semibold text-[#172033]">
                          {addPayMode === 'advance'
                            ? `Apply Supplier Advance (Avail: ${formatINR(detailTotalAvailAdv)})`
                            : 'Record Supplier Payment'}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="number"
                            min="1"
                            step="any"
                            autoFocus
                            value={addPayAmt}
                            onChange={(e) => setAddPayAmt(e.target.value)}
                            placeholder="Amount"
                            className="h-8 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                          <input
                            type="date"
                            value={addPayDate}
                            onChange={(e) => setAddPayDate(e.target.value)}
                            className="h-8 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                          {addPayMode === 'payment' && (
                            <div className="grid grid-cols-3 gap-1">
                              {PAYMENT_METHODS.map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setAddPayMethod(m)}
                                  className={`h-8 px-1.5 text-[11px] font-medium rounded-[6px] border transition-colors ${
                                    addPayMethod === m
                                      ? 'bg-[#172554] text-white border-[#172554]'
                                      : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#172033]'
                                  }`}
                                >
                                  {m === 'Bank Transfer' ? 'Bank' : m}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        {addPayMode === 'payment' && (
                          <input
                            type="text"
                            value={addPayRef}
                            onChange={(e) => setAddPayRef(e.target.value)}
                            placeholder="Reference number (optional)"
                            className="w-full h-8 px-2.5 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                          />
                        )}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPayBoxOpen(false)}
                            className="h-7 px-2.5 text-[11px] bg-white border border-[#E2E8F0] rounded-[6px]"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="h-7 px-3 text-[11px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px]"
                          >
                            Confirm
                          </button>
                        </div>
                      </form>
                    )}

                    {detailErr && <p className="text-[11.5px] text-[#DC2626] mb-2">{detailErr}</p>}

                    {detailTx.settlements.length === 0 ? (
                      <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] text-[12px] text-[#64748B]">
                        No payments or advance adjustments recorded yet.
                      </div>
                    ) : (
                      <div className="border border-[#E2E8F0] rounded-[8px] divide-y divide-[#F1F5F9]">
                        {detailTx.settlements.map((s) => (
                          <div
                            key={s.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]"
                          >
                            <div>
                              <div className="font-medium text-[#172033]">
                                {s.type === 'advance_adjustment'
                                  ? `Advance Adjusted (${s.advanceId})`
                                  : s.method}
                              </div>
                              <div className="text-[11px] text-[#64748B] font-num">
                                {formatIndianDate(s.date, state.settings.dateFormat)}
                                {s.referenceNumber ? ` · ${s.referenceNumber}` : ''}
                                {s.note ? ` · ${s.note}` : ''}
                              </div>
                            </div>
                            <div className="font-num font-semibold text-[#172033]">
                              {formatINR(s.amount)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {confirmDelete && (
                    <div className="p-3.5 bg-red-50 border border-red-200 rounded-[8px] flex items-center justify-between gap-3">
                      <span className="text-[12px] text-[#DC2626] font-medium">
                        Delete this expense record? Applied supplier advances will be restored.
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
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
                            onDeleteExpense(detailTx.id);
                            setDetailId(null);
                          }}
                          className="h-7 px-3 text-[11px] font-medium text-white bg-[#DC2626] rounded-[6px]"
                        >
                          Confirm Delete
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
                      onClick={() => setVoucherId(detailTx.id)}
                      className="h-8 px-3 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] inline-flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#64748B]" />
                      <span>View Voucher</span>
                    </button>
                    {!editMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditDate(detailTx.date);
                          setEditSupplierId(detailTx.supplierId);
                          setEditCategoryId(detailTx.categoryId);
                          setEditAmount(String(detailTx.amount));
                          setEditDesc(detailTx.description);
                          setEditNotes(detailTx.notes);
                          setDetailErr('');
                          setEditMode(true);
                        }}
                        className="h-8 px-3 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] inline-flex items-center gap-1.5"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#64748B]" />
                        <span>Edit</span>
                      </button>
                    )}
                    {getExpenseBalance(detailTx) > 0 && !payBoxOpen && detailTotalAvailAdv > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditMode(false);
                          setAddPayMode('advance');
                          setAddPayAmt(
                            String(
                              Math.min(
                                getExpenseBalance(detailTx),
                                detailTotalAvailAdv
                              )
                            )
                          );
                          setAddPayDate(getTodayISO());
                          setDetailErr('');
                          setPayBoxOpen(true);
                        }}
                        className="h-8 px-3 text-[12px] font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-[6px] inline-flex items-center gap-1.5"
                      >
                        <span>Apply Advance ({formatINR(detailTotalAvailAdv)})</span>
                      </button>
                    )}
                    {getExpenseBalance(detailTx) > 0 && !payBoxOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditMode(false);
                          setAddPayMode('payment');
                          setAddPayAmt(String(getExpenseBalance(detailTx)));
                          setAddPayDate(getTodayISO());
                          setAddPayMethod(state.settings.defaultPaymentMethod);
                          setAddPayRef('');
                          setDetailErr('');
                          setPayBoxOpen(true);
                        }}
                        className="h-8 px-3.5 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px] inline-flex items-center gap-1.5"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Record Payment</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailId(null)}
                      className="h-8 px-4 text-[12px] font-medium text-white bg-[#172554] hover:bg-[#1E3A8A] rounded-[6px]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ==================== PRINT-READY PAYMENT VOUCHER MODAL ==================== */}
      {voucherTx && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-[#172033]/45 print:static print:block print:p-0 print:bg-white"
          onClick={() => setVoucherId(null)}
          role="dialog"
          aria-modal="true"
        >
          {(() => {
            const paid = getExpensePaid(voucherTx);
            const balance = getExpenseBalance(voucherTx);
            const status = getExpenseStatus(voucherTx);
            const sup = supplierById.get(voucherTx.supplierId);

            return (
              <div
                className="w-full max-w-xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[92vh] overflow-hidden print-full print:max-h-none print:overflow-visible"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="no-print shrink-0 px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#2563EB]" />
                    <h3 className="text-[15px] font-semibold text-[#172033]">
                      Payment Voucher Preview
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVoucherId(null)}
                    className="text-[#64748B] hover:text-[#172033]"
                    aria-label="Close voucher preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto flex-1 print:overflow-visible">
                  {/* Business & Voucher Reference Header */}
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
                        Expense Voucher
                      </div>
                      <div className="text-[12px] font-num font-medium text-[#2563EB]">
                        {voucherTx.id}
                      </div>
                      <div className="text-[11px] font-num text-[#64748B]">
                        Date: {formatIndianDate(voucherTx.date, state.settings.dateFormat)}
                      </div>
                    </div>
                  </div>

                  {/* Supplier & Classification Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] p-4 text-[12px]">
                    <div className="space-y-0.5">
                      <div className="text-[10.5px] text-[#64748B]">Paid To / Supplier</div>
                      <div className="font-semibold text-[#172033]">
                        {voucherTx.supplierName}
                      </div>
                      {sup && !sup.isWalkIn && (
                        <>
                          {(sup.phone || sup.email) && (
                            <div className="text-[11px] font-num text-[#64748B]">
                              {[sup.phone, sup.email].filter(Boolean).join(' · ')}
                            </div>
                          )}
                          {sup.gstin && (
                            <div className="text-[11px] font-num text-[#64748B]">
                              GSTIN: {sup.gstin}
                            </div>
                          )}
                          {sup.address && (
                            <div className="text-[11px] text-[#64748B]">{sup.address}</div>
                          )}
                        </>
                      )}
                    </div>

                    <div className="space-y-1.5 sm:text-right">
                      <div>
                        <div className="text-[10.5px] text-[#64748B]">Classification</div>
                        <div className="font-medium text-[#172033]">
                          {voucherTx.categoryGroup}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10.5px] text-[#64748B]">Category</div>
                        <div className="font-medium text-[#172033]">
                          {voucherTx.categoryName}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Description & Amount */}
                  <div className="border border-[#E2E8F0] rounded-[8px] overflow-hidden text-[12px]">
                    <div className="bg-[#F8FAFC] px-4 py-2 border-b border-[#E2E8F0] flex justify-between font-semibold text-[#64748B]">
                      <span>Particulars</span>
                      <span>Amount</span>
                    </div>
                    <div className="px-4 py-3 flex justify-between gap-4">
                      <div>
                        <div className="font-medium text-[#172033]">
                          {voucherTx.description}
                        </div>
                        {voucherTx.notes && (
                          <div className="text-[11px] text-[#64748B] mt-0.5">
                            {voucherTx.notes}
                          </div>
                        )}
                      </div>
                      <div className="font-num font-semibold text-[#172033] shrink-0">
                        {formatINR(voucherTx.amount)}
                      </div>
                    </div>
                  </div>

                  {/* Financial Summary Band */}
                  <div className="p-4 bg-[#172554] text-white rounded-[8px] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] text-[#DBEAFE]">
                        Total Bill / Expense Amount
                      </div>
                      <div className="text-[11.5px] font-num text-[#DBEAFE] mt-0.5">
                        Paid: {formatINR(paid)} · Balance: {formatINR(balance)} · Status:{' '}
                        {status}
                      </div>
                    </div>
                    <div className="text-[22px] font-semibold font-num">
                      {formatINR(voucherTx.amount)}
                    </div>
                  </div>

                  {/* Settlement Breakdown */}
                  {voucherTx.settlements.length > 0 && (
                    <div className="text-[11.5px] space-y-1.5 border-t border-[#E2E8F0] pt-3">
                      <div className="font-semibold text-[#172033]">
                        Payment &amp; Settlement Breakdown
                      </div>
                      {voucherTx.settlements.map((s) => (
                        <div
                          key={s.id}
                          className="flex justify-between font-num text-[#475569]"
                        >
                          <span>
                            {formatIndianDate(s.date, state.settings.dateFormat)} ·{' '}
                            {s.type === 'advance_adjustment'
                              ? `Advance Adjusted (${s.advanceId})`
                              : s.method}
                            {s.referenceNumber ? ` · Ref ${s.referenceNumber}` : ''}
                            {s.note ? ` · ${s.note}` : ''}
                          </span>
                          <span className="font-semibold text-[#172033]">
                            {formatINR(s.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#F1F5F9] text-[10.5px] text-[#64748B] flex items-center justify-between">
                    <span>
                      Computer-generated expense voucher · {state.settings.businessName}
                    </span>
                    <span className="font-num">{voucherTx.id}</span>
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
                    onClick={() => setVoucherId(null)}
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

      {/* ==================== SUPPLIER PROFILE EDIT MODAL ==================== */}
      <PartyEditModal
        party={editingSupplier}
        allPartiesOfType={state.suppliers}
        onClose={() => setEditingSupplier(null)}
        onSaveCustomer={() => null}
        onSaveSupplier={onUpdateSupplier}
      />
    </div>
  );
}
