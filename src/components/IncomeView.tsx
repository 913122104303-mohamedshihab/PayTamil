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
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import {
  AppState,
  Category,
  CategoryGroup,
  Customer,
  CustomerCreatePayload,
  IncomeCategoryGroup,
  IncomeTransaction,
  PAYMENT_METHODS,
  PaymentMethod,
  SettlementRecord,
  SettlementStatus,
} from '../types/paytamil';
import {
  formatCompactINR,
  formatDateISO,
  formatIndianDate,
  formatINR,
  getAdvanceAvailableAmount,
  getIncomeBalance,
  getIncomeReceived,
  getIncomeStatus,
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

interface IncomeViewProps {
  state: AppState;
  initialInspectId?: string | null;
  onClearInspectId: () => void;
  initialOpenAdd?: boolean;
  onClearOpenAdd?: () => void;
  onCreateCategory: (name: string, group: CategoryGroup) => Category | null;
  onRenameCategory: (id: string, name: string, group: CategoryGroup) => string | null;
  onToggleCategory: (id: string) => void;
  onQuickCreateCustomer: (payload: CustomerCreatePayload) => Customer | null;
  onUpdateCustomer: (updated: Customer) => string | null;
  onAddIncome: (tx: Omit<IncomeTransaction, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateIncome: (tx: IncomeTransaction) => void;
  onAddIncomeSettlement: (txId: string, settlement: Omit<SettlementRecord, 'id'>) => void;
  onDeleteIncome: (txId: string) => void;
  onRecordCustomerAdvance: (payload: {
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
type IncomeStatusFilter = 'All' | 'Due' | SettlementStatus;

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

export function IncomeView({
  state,
  initialInspectId,
  onClearInspectId,
  initialOpenAdd,
  onClearOpenAdd,
  onCreateCategory,
  onRenameCategory,
  onToggleCategory,
  onQuickCreateCustomer,
  onUpdateCustomer,
  onAddIncome,
  onUpdateIncome,
  onAddIncomeSettlement,
  onDeleteIncome,
  onRecordCustomerAdvance,
}: IncomeViewProps) {
  // --- Filters & Date Range ---
  const [search, setSearch] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState<'' | IncomeCategoryGroup>('');
  const [statusFilter, setStatusFilter] = useState<IncomeStatusFilter>('All');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // --- Modals ---
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addDialogStep, setAddDialogStep] = useState<'form' | 'create_customer'>('form');
  const [quickCustomerPrefill, setQuickCustomerPrefill] = useState('');
  const [detailId, setDetailId] = useState<string | null>(initialInspectId ?? null);
  const [detailQuickCreateCustomer, setDetailQuickCreateCustomer] = useState<string | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);

  // --- Add Income / Customer Advance Contextual Form State ---
  const [entryMode, setEntryMode] = useState<'income' | 'advance'>('income');
  const [formCustomerId, setFormCustomerId] = useState('');
  const [formClassification, setFormClassification] =
    useState<IncomeCategoryGroup>('Product Income');
  const [formCategoryId, setFormCategoryId] = useState('cat-inc-prod');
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
  const [editCustomerId, setEditCustomerId] = useState('');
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
      setDetailQuickCreateCustomer(null);
      setConfirmDelete(false);
      setDetailErr('');
      onClearInspectId();
    }
  }, [initialInspectId, onClearInspectId]);

  const customerById = useMemo(
    () => new Map(state.customers.map((c) => [c.id, c])),
    [state.customers]
  );

  const customerFilterOptions = useMemo(() => {
    const names = new Set<string>();
    state.customers.forEach((c) => {
      if (!c.isWalkIn && c.id !== 'cust-walkin' && c.name.trim()) names.add(c.name.trim());
    });
    state.incomes.forEach((tx) => {
      if (tx.customerId !== 'cust-walkin' && tx.customerName.trim()) {
        names.add(tx.customerName.trim());
      }
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [state.customers, state.incomes]);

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

  // Base list filtered by Search, Customer, Date Range (used for classification/status counts)
  const baseScopedIncomes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const custQ = customerFilter.trim().toLowerCase();
    const { start, end } = normalizedRange;

    return state.incomes
      .filter((tx) => {
        if (q) {
          const hit =
            tx.id.toLowerCase().includes(q) ||
            tx.customerName.toLowerCase().includes(q) ||
            tx.categoryName.toLowerCase().includes(q) ||
            tx.description.toLowerCase().includes(q);
          if (!hit) return false;
        }
        if (custQ && !tx.customerName.toLowerCase().includes(custQ)) return false;
        if (start && tx.date < start) return false;
        if (end && tx.date > end) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  }, [state.incomes, search, customerFilter, normalizedRange]);

  const filtered = useMemo(() => {
    return baseScopedIncomes.filter((tx) => {
      if (groupFilter && tx.categoryGroup !== groupFilter) return false;
      const status = getIncomeStatus(tx);
      const balance = getIncomeBalance(tx);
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
  }, [baseScopedIncomes, groupFilter, statusFilter]);

  // Filter-aware 4 KPI Summary Cards (respond dynamically to date range & active filters)
  const summary = useMemo(() => {
    let totalIncome = 0;
    let totalReceived = 0;
    let totalPending = 0;
    let productIncome = 0;
    let productCount = 0;
    let serviceIncome = 0;
    let serviceCount = 0;
    let dueCount = 0;
    let paidCount = 0;

    filtered.forEach((tx) => {
      const rec = getIncomeReceived(tx);
      const bal = getIncomeBalance(tx);
      const st = getIncomeStatus(tx);
      totalIncome += tx.amount;
      totalReceived += rec;
      totalPending += bal;
      if (tx.categoryGroup === 'Product Income') {
        productIncome += tx.amount;
        productCount++;
      } else {
        serviceIncome += tx.amount;
        serviceCount++;
      }
      if (bal > 0) dueCount++;
      if (st === 'Paid') paidCount++;
    });

    totalIncome = roundPaise(totalIncome);
    totalReceived = roundPaise(totalReceived);
    totalPending = roundPaise(totalPending);
    productIncome = roundPaise(productIncome);
    serviceIncome = roundPaise(serviceIncome);

    const collectionPct =
      totalIncome > 0 ? Math.round((totalReceived / totalIncome) * 100) : 0;
    const productShare =
      totalIncome > 0 ? Math.round((productIncome / totalIncome) * 100) : 0;
    const serviceShare =
      totalIncome > 0 ? Math.round((serviceIncome / totalIncome) * 100) : 0;

    return {
      totalIncome,
      totalReceived,
      totalPending,
      productIncome,
      productCount,
      serviceIncome,
      serviceCount,
      dueCount,
      paidCount,
      collectionPct,
      productShare,
      serviceShare,
    };
  }, [filtered]);

  const totalCustomerAdvancesAvail = useMemo(() => {
    const custQ = customerFilter.trim().toLowerCase();
    return roundPaise(
      state.advances
        .filter((a) => a.type === 'customer')
        .filter((a) => !custQ || a.partyName.toLowerCase().includes(custQ))
        .reduce((s, a) => s + getAdvanceAvailableAmount(a, state.incomes, state.expenses), 0)
    );
  }, [state.advances, state.incomes, state.expenses, customerFilter]);

  const scopedCounts = useMemo(() => {
    let product = 0;
    let service = 0;
    let due = 0;
    let paid = 0;
    let partial = 0;
    let pending = 0;

    baseScopedIncomes.forEach((tx) => {
      if (tx.categoryGroup === 'Product Income') product++;
      else service++;
      const st = getIncomeStatus(tx);
      if (getIncomeBalance(tx) > 0) due++;
      if (st === 'Paid') paid++;
      else if (st === 'Partial') partial++;
      else pending++;
    });

    return {
      total: baseScopedIncomes.length,
      product,
      service,
      due,
      paid,
      partial,
      pending,
    };
  }, [baseScopedIncomes]);

  const activeFilterCount =
    (search ? 1 : 0) +
    (customerFilter ? 1 : 0) +
    (groupFilter ? 1 : 0) +
    (statusFilter !== 'All' ? 1 : 0) +
    (startDate || endDate || datePreset !== 'all' ? 1 : 0);

  const resetAllFilters = () => {
    setSearch('');
    setCustomerFilter('');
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
  const availableCustomerAdvances = useMemo(() => {
    if (!formCustomerId || formCustomerId === 'cust-walkin') return [];
    return state.advances
      .filter((a) => a.type === 'customer' && a.partyId === formCustomerId)
      .map((a) => ({
        ...a,
        available: getAdvanceAvailableAmount(a, state.incomes, state.expenses),
      }))
      .filter((a) => a.available > 0);
  }, [formCustomerId, state.advances, state.incomes, state.expenses]);

  const totalAvailForSelected = roundPaise(
    availableCustomerAdvances.reduce((s, a) => s + a.available, 0)
  );

  const selectedCustomerContext = useMemo(() => {
    const customer = customerById.get(formCustomerId);
    if (!customer || customer.isWalkIn) return null;
    const pendingInvoices = state.incomes.filter(
      (tx) => tx.customerId === customer.id && getIncomeBalance(tx) > 0
    );
    const pendingDue = roundPaise(
      pendingInvoices.reduce((s, tx) => s + getIncomeBalance(tx), 0)
    );
    return {
      customer,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      gstin: customer.gstin,
      segment: customer.customerSegment,
      pendingCount: pendingInvoices.length,
      pendingDue,
      availAdvance: totalAvailForSelected,
    };
  }, [formCustomerId, customerById, state.incomes, totalAvailForSelected]);

  const openAddModal = () => {
    const defaultCat =
      state.categories.find(
        (c) =>
          c.module === 'income' && c.isActive && c.group === 'Product Income'
      ) ?? state.categories.find((c) => c.module === 'income' && c.isActive);

    setAddDialogStep('form');
    setQuickCustomerPrefill('');
    setEntryMode('income');
    setFormCustomerId('');
    setFormClassification(
      (defaultCat?.group as IncomeCategoryGroup) ?? 'Product Income'
    );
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

  const handleSelectClassification = (grp: IncomeCategoryGroup) => {
    setFormClassification(grp);
    setConfirmDuplicate(false);
    setFormErr('');
    const currentCat = state.categories.find(
      (c) => c.id === formCategoryId && c.module === 'income'
    );
    if (!currentCat || currentCat.group !== grp) {
      const nextCat = state.categories.find(
        (c) => c.module === 'income' && c.isActive && c.group === grp
      );
      setFormCategoryId(nextCat?.id ?? '');
    }
  };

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
    if (numAmount <= 0 || !formDate || !formCustomerId) return null;
    if (entryMode === 'advance') {
      return (
        state.advances.find(
          (a) =>
            a.type === 'customer' &&
            a.partyId === formCustomerId &&
            a.date === formDate &&
            Math.abs(a.amount - numAmount) < 0.01
        ) ?? null
      );
    }
    const normalizedDesc = formDesc.trim().toLowerCase();
    return (
      state.incomes.find(
        (tx) =>
          tx.customerId === formCustomerId &&
          tx.date === formDate &&
          tx.categoryId === formCategoryId &&
          Math.abs(tx.amount - numAmount) < 0.01 &&
          (!normalizedDesc || tx.description.trim().toLowerCase() === normalizedDesc)
      ) ?? null
    );
  }, [
    entryMode,
    formDate,
    formCustomerId,
    formCategoryId,
    formDesc,
    numAmount,
    state.incomes,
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

    const customer = formCustomerId ? customerById.get(formCustomerId) : undefined;
    if (entryMode === 'advance' && (!customer || customer.isWalkIn)) {
      setFormErr('Select or quick-add a named customer to record a Customer Advance.');
      return;
    }

    if (potentialDuplicateMatch && !confirmDuplicate) {
      setFormErr(
        `A matching ${
          entryMode === 'income' ? 'income entry' : 'customer advance'
        } (${potentialDuplicateMatch.id}) already exists for this date and amount. Tick "Confirm repeat entry" below if intentional.`
      );
      return;
    }

    if (entryMode === 'advance' && customer) {
      onRecordCustomerAdvance({
        date: formDate,
        partyId: customer.id,
        partyName: customer.name,
        amount: numAmount,
        method: payMethod,
        referenceNumber: payRef.trim(),
        note: formNotes.trim() || formDesc.trim(),
      });
      setAddModalOpen(false);
      return;
    }

    const category = state.categories.find(
      (c) => c.id === formCategoryId && c.module === 'income'
    );
    if (!category) {
      setFormErr('Select or create an income category.');
      return;
    }

    if (applyAdvance && parsedAdvUse > totalAvailForSelected) {
      setFormErr('Advance adjustment exceeds available customer advance balance.');
      return;
    }
    if (applyAdvance && parsedAdvUse > numAmount) {
      setFormErr('Advance adjustment cannot exceed income amount.');
      return;
    }
    if (settlementChoice === 'partial' && effectiveCashPaid > remainingAfterAdv) {
      setFormErr('Payment amount exceeds remaining balance.');
      return;
    }
    if (settlementChoice === 'partial' && totalSettledPreview <= 0) {
      setFormErr('Enter a received amount for partial settlement, or select Pending.');
      return;
    }

    const settlements: Omit<SettlementRecord, 'id'>[] = [];
    let advToAllocate = parsedAdvUse;
    if (applyAdvance && advToAllocate > 0) {
      for (const adv of availableCustomerAdvances) {
        if (advToAllocate <= 0) break;
        const take = roundPaise(Math.min(advToAllocate, adv.available));
        if (take > 0) {
          settlements.push({
            date: formDate,
            type: 'advance_adjustment',
            advanceId: adv.id,
            amount: take,
            note: `Applied from ${adv.id}`,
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
        note: settlementChoice === 'full' ? 'Full settlement' : 'Partial receipt',
      });
    }

    const finalizedSettlements: SettlementRecord[] = settlements.map((s, idx) => ({
      ...s,
      id: `SET-I-${Date.now()}-${idx}`,
    }));

    onAddIncome({
      date: formDate,
      customerId: customer?.id ?? '',
      customerName: customer?.name ?? '',
      categoryId: category.id,
      categoryName: category.name,
      categoryGroup: category.group as IncomeCategoryGroup,
      description: formDesc.trim() || `${category.name} receipt`,
      amount: numAmount,
      settlements: finalizedSettlements,
      notes: formNotes.trim(),
    });
    setAddModalOpen(false);
  };

  // --- Detail Modal Computed & Handlers ---
  const detailTx = detailId ? state.incomes.find((t) => t.id === detailId) ?? null : null;
  const receiptTx = receiptId ? state.incomes.find((t) => t.id === receiptId) ?? null : null;

  const detailAvailAdvances = useMemo(() => {
    if (!detailTx || !detailTx.customerId || detailTx.customerId === 'cust-walkin') return [];
    return state.advances
      .filter((a) => a.type === 'customer' && a.partyId === detailTx.customerId)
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
    const target = state.incomes.find((t) => t.id === id);
    const bal = target ? getIncomeBalance(target) : 0;
    setDetailId(id);
    setEditMode(false);
    setDetailQuickCreateCustomer(null);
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
    const balance = getIncomeBalance(detailTx);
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
      setDetailErr(`Cannot exceed pending balance (${formatINR(balance)}).`);
      return;
    }

    if (addPayMode === 'advance') {
      if (val > detailTotalAvailAdv) {
        setDetailErr(
          `Exceeds available customer advance (${formatINR(detailTotalAvailAdv)}).`
        );
        return;
      }
      let rem = val;
      for (const adv of detailAvailAdvances) {
        if (rem <= 0) break;
        const take = roundPaise(Math.min(rem, adv.available));
        if (take > 0) {
          onAddIncomeSettlement(detailTx.id, {
            date: addPayDate,
            type: 'advance_adjustment',
            advanceId: adv.id,
            amount: take,
            note: `Applied from ${adv.id}`,
          });
          rem = roundPaise(rem - take);
        }
      }
    } else {
      onAddIncomeSettlement(detailTx.id, {
        date: addPayDate,
        type: 'payment',
        method: addPayMethod,
        amount: val,
        referenceNumber: addPayRef.trim(),
        note: val === balance ? 'Final settlement' : 'Installment payment',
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
    const alreadyReceived = getIncomeReceived(detailTx);
    const nextAmt = roundPaise(Number(editAmount) || 0);
    if (!editDate) {
      setDetailErr('Select a valid date.');
      return;
    }
    if (nextAmt <= 0) {
      setDetailErr('Amount must be greater than zero.');
      return;
    }
    if (nextAmt < alreadyReceived) {
      setDetailErr(
        `Amount cannot be less than already received (${formatINR(alreadyReceived)}).`
      );
      return;
    }

    const partyLocked = detailTx.settlements.length > 0;
    const preserveLegacyWalkIn =
      !partyLocked && detailTx.customerId === 'cust-walkin' && editCustomerId === 'cust-walkin';
    const nextCustomer =
      partyLocked || !editCustomerId || preserveLegacyWalkIn
        ? null
        : customerById.get(editCustomerId) ?? null;
    if (!partyLocked && editCustomerId && !preserveLegacyWalkIn && !nextCustomer) {
      setDetailErr('Select a valid customer or clear the field.');
      return;
    }

    const nextCategory = state.categories.find(
      (c) => c.id === editCategoryId && c.module === 'income'
    );
    if (!nextCategory) {
      setDetailErr('Select a valid income category.');
      return;
    }

    onUpdateIncome({
      ...detailTx,
      date: editDate,
      customerId:
        partyLocked || preserveLegacyWalkIn ? detailTx.customerId : nextCustomer?.id ?? '',
      customerName:
        partyLocked || preserveLegacyWalkIn ? detailTx.customerName : nextCustomer?.name ?? '',
      categoryId: nextCategory.id,
      categoryName: nextCategory.name,
      categoryGroup: nextCategory.group as IncomeCategoryGroup,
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
            Income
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
            <span>Add Income</span>
          </button>
        </div>
      </section>

      {/* ==================== 4 INTERACTIVE SUMMARY CARDS ==================== */}
      <section
        aria-label="Income overview"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 no-print"
      >
        {/* Card 1: Total Income */}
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
              Total Income
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <IndianRupee className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
            {formatINR(summary.totalIncome)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {formatCompactINR(summary.totalReceived)} received
            </span>
            <span className="font-num font-medium text-[#16A34A]">
              {summary.collectionPct}%
            </span>
          </div>
        </button>

        {/* Card 2: Product Income */}
        <button
          type="button"
          onClick={() =>
            setGroupFilter((prev) =>
              prev === 'Product Income' ? '' : 'Product Income'
            )
          }
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            groupFilter === 'Product Income'
              ? 'border-[#2563EB]/45'
              : 'border-[#E2E8F0] hover:border-[#2563EB]/35'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Product Income
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#EEF2FF] text-[#172554] flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
            {formatINR(summary.productIncome)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {summary.productCount} {summary.productCount === 1 ? 'entry' : 'entries'}
            </span>
            <span className="font-num font-medium text-[#172554]">
              {summary.productShare}%
            </span>
          </div>
        </button>

        {/* Card 3: Service Income */}
        <button
          type="button"
          onClick={() =>
            setGroupFilter((prev) =>
              prev === 'Service Income' ? '' : 'Service Income'
            )
          }
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            groupFilter === 'Service Income'
              ? 'border-[#16A34A]/50'
              : 'border-[#E2E8F0] hover:border-[#16A34A]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Service Income
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#ECFDF5] text-[#16A34A] flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#16A34A] mt-2.5">
            {formatINR(summary.serviceIncome)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {summary.serviceCount} {summary.serviceCount === 1 ? 'entry' : 'entries'}
            </span>
            <span className="font-num font-medium text-[#16A34A]">
              {summary.serviceShare}%
            </span>
          </div>
        </button>

        {/* Card 4: Outstanding Customer Payments */}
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
              Pending Due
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
              Adv. {formatCompactINR(totalCustomerAdvancesAvail)}
            </span>
          </div>
        </button>
      </section>

      {/* ==================== DATE RANGE & SMART FILTERS BAR ==================== */}
      <FilterToolbar ariaLabel="Income filters" className="no-print">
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
          placeholder="Search ref, customer, description..."
          ariaLabel="Search income records"
          className="w-full sm:w-56"
        />

        <div className="relative w-full sm:w-44 shrink-0">
          <TextAutocomplete
            value={customerFilter}
            options={customerFilterOptions}
            onChange={setCustomerFilter}
            placeholder="Filter customer..."
            emptyLabel="No matching customer"
            allowCreate={false}
            className={FILTER_AUTOCOMPLETE_CLASS}
          />
          {customerFilter && (
            <button
              type="button"
              onClick={() => setCustomerFilter('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] z-10"
              aria-label="Clear customer filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <FilterSelect<'' | IncomeCategoryGroup>
          value={groupFilter}
          onChange={setGroupFilter}
          ariaLabel="Filter by income classification"
          isActive={groupFilter !== ''}
          options={[
            { value: '', label: `All Classes (${scopedCounts.total})` },
            { value: 'Product Income', label: `Product (${scopedCounts.product})` },
            { value: 'Service Income', label: `Service (${scopedCounts.service})` },
          ]}
        />

        <FilterSelect<IncomeStatusFilter>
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
          label={`${filtered.length} of ${state.incomes.length} shown`}
          onReset={activeFilterCount > 0 ? resetAllFilters : undefined}
        />
      </FilterToolbar>

      {/* ==================== INCOME REGISTER TABLE ==================== */}
      <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                <th className="py-3 px-4 whitespace-nowrap">Income Ref</th>
                <th className="py-3 px-3 whitespace-nowrap">Date</th>
                <th className="py-3 px-3 whitespace-nowrap">Customer</th>
                <th className="py-3 px-3">Description</th>
                <th className="py-3 px-3 whitespace-nowrap">Category</th>
                <th className="py-3 px-3 whitespace-nowrap">Classification</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Amount</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Received</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Outstanding</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 px-4 text-center text-[#64748B]">
                    {state.incomes.length === 0 ? (
                      <div className="space-y-2.5 max-w-md mx-auto">
                        <div className="font-medium text-[#172033]">
                          No income transactions recorded yet.
                        </div>
                        <p className="text-[12px] text-[#64748B]">
                          Record your first product sale or service invoice to track
                          collections and customer receivables.
                        </p>
                        <button
                          type="button"
                          onClick={openAddModal}
                          className="mt-1 h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Income</span>
                        </button>
                      </div>
                    ) : (
                      <div>
                        <div>No income records match your current filters.</div>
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
                  const received = getIncomeReceived(tx);
                  const balance = getIncomeBalance(tx);
                  const status = getIncomeStatus(tx);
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
                        {tx.customerName || <span className="text-[#94A3B8]">—</span>}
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
                            tx.categoryGroup === 'Product Income'
                              ? 'text-[#172554] font-medium'
                              : 'text-[#16A34A] font-medium'
                          }
                        >
                          {tx.categoryGroup}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-num font-semibold text-[#172033] whitespace-nowrap">
                        {formatINR(tx.amount)}
                      </td>
                      <td className="py-3 px-3 text-right font-num font-medium text-[#16A34A] whitespace-nowrap">
                        {received > 0 ? formatINR(received) : '—'}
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

      {/* ==================== ADD INCOME / CUSTOMER ADVANCE MODAL ==================== */}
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
              {addDialogStep === 'create_customer' ? (
                <h2 className="text-[16px] font-semibold text-[#172033]">
                  New Customer
                </h2>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-[16px] font-semibold text-[#172033]">
                    {entryMode === 'income' ? 'Add Income' : 'Record Customer Advance'}
                  </h2>
                  <div className="flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEntryMode('income');
                        setConfirmDuplicate(false);
                        setFormErr('');
                      }}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-[5px] transition-colors ${
                        entryMode === 'income'
                          ? 'bg-[#172554] text-white'
                          : 'text-[#64748B] hover:text-[#172033]'
                      }`}
                    >
                      Income
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEntryMode('advance');
                        if (formCustomerId === 'cust-walkin') {
                          setFormCustomerId('');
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
                  if (addDialogStep === 'create_customer') {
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

            {addDialogStep === 'create_customer' ? (
              <QuickCreatePartyForm
                type="customer"
                initialName={quickCustomerPrefill}
                existingParties={state.customers}
                contextLabel={entryMode === 'income' ? 'Add Income' : 'Customer Advance'}
                onCancel={() => setAddDialogStep('form')}
                onSubmit={(payload) => {
                  const created = onQuickCreateCustomer(payload as CustomerCreatePayload);
                  if (created) {
                    setFormCustomerId(created.id);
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
                {/* Customer & Date */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-8">
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Customer {entryMode === 'advance' ? '*' : '(Optional)'}
                    </label>
                    <PartyCombobox
                      type="customer"
                      parties={state.customers}
                      selectedId={formCustomerId}
                      advances={state.advances}
                      incomes={state.incomes}
                      expenses={state.expenses}
                      allowWalkIn={false}
                      placeholder={
                        entryMode === 'income'
                          ? 'Optional — leave blank for cash/counter sale'
                          : 'Type customer name, phone, or GSTIN...'
                      }
                      onClear={
                        entryMode === 'income'
                          ? () => {
                              setFormCustomerId('');
                              setApplyAdvance(false);
                              setAdvanceApplyAmt('');
                              setConfirmDuplicate(false);
                              setFormErr('');
                            }
                          : undefined
                      }
                      onSelect={(p) => {
                        setFormCustomerId(p.id);
                        setApplyAdvance(false);
                        setAdvanceApplyAmt('');
                        setConfirmDuplicate(false);
                        setFormErr('');
                      }}
                      onRequestCreate={(prefill) => {
                        setQuickCustomerPrefill(prefill);
                        setAddDialogStep('create_customer');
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

                {/* Contextual Customer Card */}
                {selectedCustomerContext && (
                  <div className="px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] space-y-1 text-[11.5px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {selectedCustomerContext.segment && (
                          <span className="font-medium text-[#172033]">
                            {selectedCustomerContext.segment}
                          </span>
                        )}
                        {selectedCustomerContext.phone && (
                          <span className="font-num text-[#172033]">
                            {selectedCustomerContext.phone}
                          </span>
                        )}
                        {selectedCustomerContext.email && (
                          <span>{selectedCustomerContext.email}</span>
                        )}
                        {selectedCustomerContext.gstin && (
                          <span className="font-num">
                            GSTIN: {selectedCustomerContext.gstin}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingCustomer(selectedCustomerContext.customer)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline shrink-0"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </div>
                    {selectedCustomerContext.address && (
                      <div className="text-[#64748B] truncate">
                        {selectedCustomerContext.address}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#E2E8F0]/70 font-num">
                      <span className="text-[#64748B]">
                        Pending Invoices ({selectedCustomerContext.pendingCount}):{' '}
                        <strong
                          className={
                            selectedCustomerContext.pendingDue > 0
                              ? 'text-[#D97706]'
                              : 'text-[#172033]'
                          }
                        >
                          {formatINR(selectedCustomerContext.pendingDue)}
                        </strong>
                      </span>
                      <span className="text-[#64748B]">
                        Available Advance:{' '}
                        <strong className="text-[#2563EB]">
                          {formatINR(selectedCustomerContext.availAdvance)}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}

                {/* Income Classification & Category (Income mode only) */}
                {entryMode === 'income' && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Classification *
                      </label>
                      <div className="grid grid-cols-2 gap-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] p-0.5 h-9">
                        {(['Product Income', 'Service Income'] as const).map((grp) => (
                          <button
                            key={grp}
                            type="button"
                            onClick={() => handleSelectClassification(grp)}
                            className={`text-[11px] font-medium rounded-[5px] transition-colors whitespace-nowrap px-2 ${
                              formClassification === grp
                                ? 'bg-[#172554] text-white'
                                : 'text-[#64748B] hover:text-[#172033]'
                            }`}
                          >
                            {grp === 'Product Income' ? 'Product' : 'Service'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Income Category (Search or create) *
                      </label>
                      <CategoryCombobox
                        module="income"
                        categories={state.categories}
                        selectedId={formCategoryId}
                        onSelect={(c) => {
                          setFormCategoryId(c.id);
                          setFormClassification(c.group as IncomeCategoryGroup);
                          setConfirmDuplicate(false);
                          setFormErr('');
                        }}
                        onCreateCategory={onCreateCategory}
                      />
                    </div>
                  </div>
                )}

                {/* Amount & Description */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      {entryMode === 'income' ? 'Amount (₹) *' : 'Advance Received (₹) *'}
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
                        entryMode === 'income'
                          ? 'Invoice items or service details'
                          : 'Purpose of advance deposit'
                      }
                      className="w-full h-9 px-3 text-[12px] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                {/* Settlement Section */}
                {entryMode === 'income' ? (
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
                            Apply Customer Advance (Avail:{' '}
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
                              Received Now (₹)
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
                        Balance Due:{' '}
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
                    {entryMode === 'income' ? 'Save Income' : 'Save Advance'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ==================== INCOME DETAIL MODAL ==================== */}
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
              {detailQuickCreateCustomer !== null ? (
                <h2 className="text-[16px] font-semibold text-[#172033]">
                  New Customer
                </h2>
              ) : (
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-[16px] font-semibold font-num text-[#172033]">
                      {detailTx.id}
                    </h2>
                    <StatusText status={getIncomeStatus(detailTx)} />
                  </div>
                  <div className="text-[12px] text-[#64748B] flex flex-wrap items-center gap-x-2">
                    <span className="font-medium text-[#172033]">
                      {detailTx.customerName || '—'}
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
                  if (detailQuickCreateCustomer !== null) {
                    setDetailQuickCreateCustomer(null);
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

            {detailQuickCreateCustomer !== null ? (
              <QuickCreatePartyForm
                type="customer"
                initialName={detailQuickCreateCustomer}
                existingParties={state.customers}
                contextLabel={`Edit ${detailTx.id}`}
                onCancel={() => setDetailQuickCreateCustomer(null)}
                onSubmit={(payload) => {
                  const created = onQuickCreateCustomer(payload as CustomerCreatePayload);
                  if (created) {
                    setEditCustomerId(created.id);
                    setDetailErr('');
                    setDetailQuickCreateCustomer(null);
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
                        <span>Total Amount</span>
                        <Layers className="w-3.5 h-3.5 text-[#64748B]" />
                      </div>
                      <div className="text-[18px] font-semibold font-num text-[#172033] mt-1">
                        {formatINR(detailTx.amount)}
                      </div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>Received</span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                      </div>
                      <div className="text-[18px] font-semibold font-num text-[#16A34A] mt-1">
                        {formatINR(getIncomeReceived(detailTx))}
                      </div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px]">
                      <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>Outstanding</span>
                        <Wallet className="w-3.5 h-3.5 text-[#D97706]" />
                      </div>
                      <div
                        className={`text-[18px] font-semibold font-num mt-1 ${
                          getIncomeBalance(detailTx) > 0
                            ? 'text-[#D97706]'
                            : 'text-[#172033]'
                        }`}
                      >
                        {formatINR(getIncomeBalance(detailTx))}
                      </div>
                    </div>
                  </div>

                  {/* Customer Ledger Summary Strip */}
                  {detailTx.customerId && detailTx.customerId !== 'cust-walkin' && (
                    <div className="px-3.5 py-2.5 bg-white border border-[#E2E8F0] rounded-[8px] flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-num">
                      <span className="text-[#64748B]">
                        Customer Total Receivable:{' '}
                        <strong className="text-[#D97706]">
                          {formatINR(
                            getPartyOutstandingBalance(
                              detailTx.customerId,
                              'customer',
                              state.incomes,
                              state.expenses
                            )
                          )}
                        </strong>
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="text-[#64748B]">
                          Unused Advance:{' '}
                          <strong className="text-[#2563EB]">
                            {formatINR(
                              getPartyAdvanceBalance(
                                detailTx.customerId,
                                'customer',
                                state.advances,
                                state.incomes,
                                state.expenses
                              )
                            )}
                          </strong>
                        </span>
                        {(() => {
                          const custObj = state.customers.find(
                            (c) => c.id === detailTx.customerId && !c.isWalkIn
                          );
                          return custObj ? (
                            <button
                              type="button"
                              onClick={() => setEditingCustomer(custObj)}
                              className="font-sans inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit Customer</span>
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
                          <StatusText status={getIncomeStatus(detailTx)} />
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
                        Edit Income Record
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">
                          Customer (Optional)
                        </label>
                        {detailTx.settlements.length > 0 ? (
                          <div className="px-3 py-2 bg-white border border-[#E2E8F0] rounded-[6px] flex items-center justify-between gap-2 text-[12px]">
                            <span className="font-medium text-[#172033]">
                              {detailTx.customerName || '—'}
                            </span>
                            <span className="text-[11px] text-[#64748B]">
                              Locked (payments or advances recorded)
                            </span>
                          </div>
                        ) : (
                          <PartyCombobox
                            type="customer"
                            parties={state.customers}
                            selectedId={editCustomerId}
                            advances={state.advances}
                            incomes={state.incomes}
                            expenses={state.expenses}
                            allowWalkIn={false}
                            placeholder="Optional — leave blank for cash/counter sale"
                            onClear={() => {
                              setEditCustomerId('');
                              setDetailErr('');
                            }}
                            onSelect={(p) => {
                              setEditCustomerId(p.id);
                              setDetailErr('');
                            }}
                            onRequestCreate={(prefill) =>
                              setDetailQuickCreateCustomer(prefill)
                            }
                          />
                        )}
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">
                          Category
                        </label>
                        <CategoryCombobox
                          module="income"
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

                  {/* Settlement History & Record Payment / Advance Adjustment */}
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
                            ? `Apply Customer Advance (Avail: ${formatINR(detailTotalAvailAdv)})`
                            : 'Record Customer Receipt'}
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
                            <div className="font-num font-semibold text-[#16A34A]">
                              +{formatINR(s.amount)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {confirmDelete && (
                    <div className="p-3.5 bg-red-50 border border-red-200 rounded-[8px] flex items-center justify-between gap-3">
                      <span className="text-[12px] text-[#DC2626] font-medium">
                        Delete this income entry? Any applied advances will be restored.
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
                            onDeleteIncome(detailTx.id);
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
                      onClick={() => setReceiptId(detailTx.id)}
                      className="h-8 px-3 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] inline-flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#64748B]" />
                      <span>View Receipt</span>
                    </button>
                    {!editMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditDate(detailTx.date);
                          setEditCustomerId(detailTx.customerId);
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
                    {getIncomeBalance(detailTx) > 0 && !payBoxOpen && detailTotalAvailAdv > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditMode(false);
                          setAddPayMode('advance');
                          setAddPayAmt(
                            String(
                              Math.min(
                                getIncomeBalance(detailTx),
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
                    {getIncomeBalance(detailTx) > 0 && !payBoxOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditMode(false);
                          setAddPayMode('payment');
                          setAddPayAmt(String(getIncomeBalance(detailTx)));
                          setAddPayDate(getTodayISO());
                          setAddPayMethod(state.settings.defaultPaymentMethod);
                          setAddPayRef('');
                          setDetailErr('');
                          setPayBoxOpen(true);
                        }}
                        className="h-8 px-3.5 text-[12px] font-medium text-white bg-[#16A34A] hover:bg-green-700 rounded-[6px] inline-flex items-center gap-1.5"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Receive Payment</span>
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

      {/* ==================== PRINT-READY INCOME RECEIPT MODAL ==================== */}
      {receiptTx && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-[#172033]/45 print:static print:block print:p-0 print:bg-white"
          onClick={() => setReceiptId(null)}
          role="dialog"
          aria-modal="true"
        >
          {(() => {
            const received = getIncomeReceived(receiptTx);
            const balance = getIncomeBalance(receiptTx);
            const status = getIncomeStatus(receiptTx);
            const cust = customerById.get(receiptTx.customerId);

            return (
              <div
                className="w-full max-w-xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[92vh] overflow-hidden print-full print:max-h-none print:overflow-visible"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="no-print shrink-0 px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#2563EB]" />
                    <h3 className="text-[15px] font-semibold text-[#172033]">
                      Income Receipt Preview
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReceiptId(null)}
                    className="text-[#64748B] hover:text-[#172033]"
                    aria-label="Close receipt preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto flex-1 print:overflow-visible">
                  {/* Business & Reference Header */}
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
                        Income Receipt
                      </div>
                      <div className="text-[12px] font-num font-medium text-[#2563EB]">
                        {receiptTx.id}
                      </div>
                      <div className="text-[11px] font-num text-[#64748B]">
                        Date: {formatIndianDate(receiptTx.date, state.settings.dateFormat)}
                      </div>
                    </div>
                  </div>

                  {/* Customer & Classification Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] p-4 text-[12px]">
                    <div className="space-y-0.5">
                      <div className="text-[10.5px] text-[#64748B]">Received From</div>
                      <div className="font-semibold text-[#172033]">
                        {receiptTx.customerName || '—'}
                      </div>
                      {cust && !cust.isWalkIn && (
                        <>
                          {(cust.phone || cust.email) && (
                            <div className="text-[11px] font-num text-[#64748B]">
                              {[cust.phone, cust.email].filter(Boolean).join(' · ')}
                            </div>
                          )}
                          {cust.gstin && (
                            <div className="text-[11px] font-num text-[#64748B]">
                              GSTIN: {cust.gstin}
                            </div>
                          )}
                          {cust.address && (
                            <div className="text-[11px] text-[#64748B]">{cust.address}</div>
                          )}
                        </>
                      )}
                    </div>

                    <div className="space-y-1.5 sm:text-right">
                      <div>
                        <div className="text-[10.5px] text-[#64748B]">Classification</div>
                        <div className="font-medium text-[#172033]">
                          {receiptTx.categoryGroup}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10.5px] text-[#64748B]">Category</div>
                        <div className="font-medium text-[#172033]">
                          {receiptTx.categoryName}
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
                          {receiptTx.description}
                        </div>
                        {receiptTx.notes && (
                          <div className="text-[11px] text-[#64748B] mt-0.5">
                            {receiptTx.notes}
                          </div>
                        )}
                      </div>
                      <div className="font-num font-semibold text-[#172033] shrink-0">
                        {formatINR(receiptTx.amount)}
                      </div>
                    </div>
                  </div>

                  {/* Financial Summary Band */}
                  <div className="p-4 bg-[#172554] text-white rounded-[8px] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] text-[#DBEAFE]">
                        Total Billed / Income Amount
                      </div>
                      <div className="text-[11.5px] font-num text-[#DBEAFE] mt-0.5">
                        Received: {formatINR(received)} · Balance: {formatINR(balance)} ·
                        Status: {status}
                      </div>
                    </div>
                    <div className="text-[22px] font-semibold font-num">
                      {formatINR(receiptTx.amount)}
                    </div>
                  </div>

                  {/* Settlement Breakdown */}
                  {receiptTx.settlements.length > 0 && (
                    <div className="text-[11.5px] space-y-1.5 border-t border-[#E2E8F0] pt-3">
                      <div className="font-semibold text-[#172033]">
                        Payment &amp; Settlement Breakdown
                      </div>
                      {receiptTx.settlements.map((s) => (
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
                          <span className="font-semibold text-[#16A34A]">
                            {formatINR(s.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#F1F5F9] text-[10.5px] text-[#64748B] flex items-center justify-between">
                    <span>
                      Computer-generated receipt · {state.settings.businessName}
                    </span>
                    <span className="font-num">{receiptTx.id}</span>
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
                    onClick={() => setReceiptId(null)}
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

      {/* ==================== CUSTOMER PROFILE EDIT MODAL ==================== */}
      <PartyEditModal
        party={editingCustomer}
        allPartiesOfType={state.customers}
        onClose={() => setEditingCustomer(null)}
        onSaveCustomer={onUpdateCustomer}
        onSaveSupplier={() => null}
      />
    </div>
  );
}
