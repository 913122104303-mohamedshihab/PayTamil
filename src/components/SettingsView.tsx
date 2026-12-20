import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Database,
  Download,
  IndianRupee,
  Info,
  PauseCircle,
  Plus,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  AppState,
  BusinessSettings,
  Category,
  CategoryGroup,
  PAYMENT_METHODS,
  PaymentMethod,
} from '../types/paytamil';
import {
  formatIndianDate,
  formatINR,
  getPayrollPaid,
  getTodayISO,
} from '../utils/accounting';
import { FilterSearch, FilterSelect } from './FilterToolbar';

interface SettingsViewProps {
  state: AppState;
  onSaveSettings: (next: BusinessSettings) => void;
  onCreateCategory: (
    module: 'income' | 'expense',
    name: string,
    group: CategoryGroup
  ) => Category | null;
  onRenameCategory: (
    module: 'income' | 'expense',
    id: string,
    name: string,
    group: CategoryGroup
  ) => string | null;
  onToggleCategory: (id: string) => void;
  onResetSampleData: () => void;
}

type SettingsSectionId =
  | 'business'
  | 'payroll'
  | 'income'
  | 'expenditure'
  | 'employees'
  | 'payments'
  | 'preferences'
  | 'backup';

interface SectionMeta {
  id: SettingsSectionId;
  label: string;
  subtitle: string;
  keywords: string;
}

const SETTINGS_SECTIONS: SectionMeta[] = [
  {
    id: 'business',
    label: 'Business Profile',
    subtitle: 'Company identity, GSTIN, contact & owner details',
    keywords: 'business name gstin phone email address owner proprietor role signatory profile',
  },
  {
    id: 'payroll',
    label: 'Payroll Settings',
    subtitle: 'Working days, financial year & deduction rules',
    keywords: 'payroll salary working days month attendance deduction loan financial year',
  },
  {
    id: 'income',
    label: 'Income Settings',
    subtitle: 'Product & service income categories',
    keywords: 'income category product service revenue classification active',
  },
  {
    id: 'expenditure',
    label: 'Expenditure Settings',
    subtitle: 'Supplier purchase & operating expense categories',
    keywords: 'expenditure expense category supplier purchase operating cost classification',
  },
  {
    id: 'employees',
    label: 'Employee Settings',
    subtitle: 'Active departments, designations & payroll link',
    keywords: 'employee department designation staff roster working days structure',
  },
  {
    id: 'payments',
    label: 'Payment Settings',
    subtitle: 'Default payment channel & method breakdown',
    keywords: 'payment method cash upi bank transfer default settlement payout',
  },
  {
    id: 'preferences',
    label: 'Application Preferences',
    subtitle: 'Date format, currency standard & display',
    keywords: 'date format currency inr rupee financial year display preferences',
  },
  {
    id: 'backup',
    label: 'Data & Backup',
    subtitle: 'JSON export backup & sample data restore',
    keywords: 'data backup export json reset sample restore localstorage',
  },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

function roundPaise(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;
}

export function SettingsView({
  state,
  onSaveSettings,
  onCreateCategory,
  onRenameCategory,
  onToggleCategory,
  onResetSampleData,
}: SettingsViewProps) {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('business');
  const [sectionSearch, setSectionSearch] = useState('');

  // Form state for BusinessSettings (preserved across section switches)
  const [form, setForm] = useState<BusinessSettings>(state.settings);
  const [workingDaysInput, setWorkingDaysInput] = useState(
    String(state.settings.workingDaysPerMonth)
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Category inline management state (Income & Expenditure)
  const [catSearch, setCatSearch] = useState('');
  const [catGroupFilter, setCatGroupFilter] = useState<'All' | CategoryGroup>('All');
  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState<CategoryGroup>('Product Income');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatGroup, setEditCatGroup] = useState<CategoryGroup>('Product Income');
  const [catMsg, setCatMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Employee directory search in Employee Settings
  const [deptSearch, setDeptSearch] = useState('');

  // Data & Backup states
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);

  // Sync external settings changes only when resetting/saving from parent
  useEffect(() => {
    setForm(state.settings);
    setWorkingDaysInput(String(state.settings.workingDaysPerMonth));
  }, [state.settings]);

  // Reset category inline transient inputs when switching between income & expenditure sections
  useEffect(() => {
    setCatSearch('');
    setCatGroupFilter('All');
    setNewCatName('');
    setEditingCatId(null);
    setCatMsg(null);
    if (activeSection === 'income') {
      setNewCatGroup('Product Income');
    } else if (activeSection === 'expenditure') {
      setNewCatGroup('Supplier Purchase');
    }
  }, [activeSection]);

  const parsedWorkingDays = useMemo(() => {
    const num = Number(workingDaysInput);
    if (!Number.isFinite(num)) return NaN;
    return Math.trunc(num);
  }, [workingDaysInput]);

  // Dirty detection per section & globally
  const sectionDirtyMap = useMemo(() => {
    const s = state.settings;
    const businessDirty =
      form.businessName !== s.businessName ||
      form.gstin !== s.gstin ||
      form.phone !== s.phone ||
      form.email !== s.email ||
      form.address !== s.address ||
      form.ownerName !== s.ownerName ||
      form.ownerRole !== s.ownerRole ||
      form.ownerEmail !== s.ownerEmail;

    const payrollDirty =
      workingDaysInput !== String(s.workingDaysPerMonth) ||
      form.financialYear !== s.financialYear;

    const paymentsDirty = form.defaultPaymentMethod !== s.defaultPaymentMethod;

    const preferencesDirty =
      form.dateFormat !== s.dateFormat || form.financialYear !== s.financialYear;

    return {
      business: businessDirty,
      payroll: payrollDirty,
      income: false,
      expenditure: false,
      employees: false,
      payments: paymentsDirty,
      preferences: preferencesDirty,
      backup: false,
    };
  }, [form, workingDaysInput, state.settings]);

  const dirtyFieldCount = useMemo(() => {
    const s = state.settings;
    let count = 0;
    if (form.businessName !== s.businessName) count++;
    if (form.gstin !== s.gstin) count++;
    if (form.phone !== s.phone) count++;
    if (form.email !== s.email) count++;
    if (form.address !== s.address) count++;
    if (form.ownerName !== s.ownerName) count++;
    if (form.ownerRole !== s.ownerRole) count++;
    if (form.ownerEmail !== s.ownerEmail) count++;
    if (workingDaysInput !== String(s.workingDaysPerMonth)) count++;
    if (form.financialYear !== s.financialYear) count++;
    if (form.defaultPaymentMethod !== s.defaultPaymentMethod) count++;
    if (form.dateFormat !== s.dateFormat) count++;
    return count;
  }, [form, workingDaysInput, state.settings]);

  const hasUnsavedChanges = dirtyFieldCount > 0;

  // Warn browser tab unload if unsaved settings edits exist
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  const visibleSections = useMemo(() => {
    const q = sectionSearch.trim().toLowerCase();
    if (!q) return SETTINGS_SECTIONS;
    return SETTINGS_SECTIONS.filter(
      (sec) =>
        sec.label.toLowerCase().includes(q) ||
        sec.subtitle.toLowerCase().includes(q) ||
        sec.keywords.toLowerCase().includes(q)
    );
  }, [sectionSearch]);

  const activeMeta = useMemo(
    () => SETTINGS_SECTIONS.find((s) => s.id === activeSection) ?? SETTINGS_SECTIONS[0],
    [activeSection]
  );

  const validateAndSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    const nextErrors: Record<string, string> = {};

    const cleanBiz = form.businessName.trim();
    const cleanGstin = form.gstin.trim().toUpperCase();
    const cleanEmail = form.email.trim();
    const cleanOwnerName = form.ownerName.trim();
    const cleanOwnerEmail = form.ownerEmail.trim();
    const cleanFY = form.financialYear.trim();

    if (cleanBiz.length < 2) {
      nextErrors.businessName = 'Business name must be at least 2 characters.';
    }
    if (cleanGstin && !GSTIN_RE.test(cleanGstin)) {
      nextErrors.gstin = 'Enter a valid 15-character GSTIN (e.g. 33AABCS1429B1Z5) or leave blank.';
    }
    if (cleanEmail && !EMAIL_RE.test(cleanEmail)) {
      nextErrors.email = 'Enter a valid business email address.';
    }
    if (cleanOwnerName.length < 2) {
      nextErrors.ownerName = 'Owner / proprietor name is required.';
    }
    if (cleanOwnerEmail && !EMAIL_RE.test(cleanOwnerEmail)) {
      nextErrors.ownerEmail = 'Enter a valid owner email address.';
    }
    if (!cleanFY) {
      nextErrors.financialYear = 'Financial year label is required (e.g. 2026-27).';
    }
    if (
      !Number.isFinite(parsedWorkingDays) ||
      parsedWorkingDays < 20 ||
      parsedWorkingDays > 31
    ) {
      nextErrors.workingDaysPerMonth = 'Working days per month must be between 20 and 31.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      // Route user to the first section containing an error if it's hidden
      if (
        (nextErrors.businessName ||
          nextErrors.gstin ||
          nextErrors.email ||
          nextErrors.ownerName ||
          nextErrors.ownerEmail) &&
        activeSection !== 'business'
      ) {
        setActiveSection('business');
      } else if (nextErrors.workingDaysPerMonth && activeSection !== 'payroll') {
        setActiveSection('payroll');
      } else if (
        nextErrors.financialYear &&
        activeSection !== 'payroll' &&
        activeSection !== 'preferences'
      ) {
        setActiveSection('payroll');
      }
      setFeedback({
        type: 'error',
        message: 'Please fix the highlighted validation errors before saving.',
      });
      return;
    }

    const sanitized: BusinessSettings = {
      ...form,
      businessName: cleanBiz,
      gstin: cleanGstin,
      phone: form.phone.trim(),
      email: cleanEmail,
      address: form.address.trim(),
      ownerName: cleanOwnerName,
      ownerRole: form.ownerRole.trim() || 'Proprietor',
      ownerEmail: cleanOwnerEmail,
      financialYear: cleanFY,
      workingDaysPerMonth: parsedWorkingDays,
    };

    onSaveSettings(sanitized);
    setForm(sanitized);
    setWorkingDaysInput(String(sanitized.workingDaysPerMonth));
    setErrors({});
    setFeedback({
      type: 'success',
      message: 'Settings saved and synced across PayTamil.',
    });
  };

  const handleDiscardChanges = () => {
    setForm(state.settings);
    setWorkingDaysInput(String(state.settings.workingDaysPerMonth));
    setErrors({});
    setFeedback(null);
  };

  // ==================== CATEGORY MANAGEMENT HELPERS ====================
  const activeCatModule: 'income' | 'expense' =
    activeSection === 'expenditure' ? 'expense' : 'income';

  const moduleGroups: [CategoryGroup, CategoryGroup] = useMemo(
    () =>
      activeCatModule === 'income'
        ? ['Product Income', 'Service Income']
        : ['Supplier Purchase', 'Operating Expense'],
    [activeCatModule]
  );

  const categoryUsageMap = useMemo(() => {
    const map = new Map<string, number>();
    state.incomes.forEach((tx) => map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + 1));
    state.expenses.forEach((tx) => map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + 1));
    return map;
  }, [state.incomes, state.expenses]);

  const scopedCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    return state.categories.filter((c) => {
      if (c.module !== activeCatModule) return false;
      if (catGroupFilter !== 'All' && c.group !== catGroupFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.group.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [state.categories, activeCatModule, catGroupFilter, catSearch]);

  const handleAddCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (trimmed.length < 2) {
      setCatMsg({ type: 'error', text: 'Category name must be at least 2 characters.' });
      return;
    }
    const duplicate = state.categories.some(
      (c) =>
        c.module === activeCatModule && c.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      setCatMsg({
        type: 'error',
        text: `Category "${trimmed}" already exists in ${activeCatModule}.`,
      });
      return;
    }
    const safeGroup = moduleGroups.includes(newCatGroup) ? newCatGroup : moduleGroups[0];
    const created = onCreateCategory(activeCatModule, trimmed, safeGroup);
    if (!created) {
      setCatMsg({ type: 'error', text: 'Unable to create duplicate category.' });
      return;
    }
    setNewCatName('');
    setCatMsg({
      type: 'success',
      text: `Added "${created.name}" under ${created.group}.`,
    });
  };

  const handleSaveCategoryEdit = (id: string) => {
    const trimmed = editCatName.trim();
    if (trimmed.length < 2) {
      setCatMsg({ type: 'error', text: 'Category name must be at least 2 characters.' });
      return;
    }
    const safeGroup = moduleGroups.includes(editCatGroup) ? editCatGroup : moduleGroups[0];
    const err = onRenameCategory(activeCatModule, id, trimmed, safeGroup);
    if (err) {
      setCatMsg({ type: 'error', text: err });
      return;
    }
    setEditingCatId(null);
    setCatMsg({
      type: 'success',
      text: `Updated category "${trimmed}" (${safeGroup}).`,
    });
  };

  // ==================== EMPLOYEE STRUCTURE DATA ====================
  const departmentSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        department: string;
        total: number;
        active: number;
        inactive: number;
        monthlyGross: number;
        designations: Set<string>;
      }
    >();

    state.employees.forEach((emp) => {
      const dept = emp.department.trim() || 'Unassigned';
      const prev = map.get(dept) ?? {
        department: dept,
        total: 0,
        active: 0,
        inactive: 0,
        monthlyGross: 0,
        designations: new Set<string>(),
      };
      prev.total += 1;
      if (emp.status === 'Active') {
        prev.active += 1;
        prev.monthlyGross = roundPaise(prev.monthlyGross + emp.basicSalary + emp.allowances);
      } else {
        prev.inactive += 1;
      }
      if (emp.designation.trim()) prev.designations.add(emp.designation.trim());
      map.set(dept, prev);
    });

    const q = deptSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((d) => {
        if (!q) return true;
        if (d.department.toLowerCase().includes(q)) return true;
        return Array.from(d.designations).some((des) => des.toLowerCase().includes(q));
      })
      .sort((a, b) => a.department.localeCompare(b.department));
  }, [state.employees, deptSearch]);

  // ==================== PAYMENT CHANNEL USAGE DATA ====================
  const paymentChannelStats = useMemo(() => {
    const stats: Record<PaymentMethod, { count: number; volume: number }> = {
      Cash: { count: 0, volume: 0 },
      UPI: { count: 0, volume: 0 },
      'Bank Transfer': { count: 0, volume: 0 },
    };

    const add = (method: PaymentMethod | undefined, amt: number) => {
      if (!method || !stats[method]) return;
      stats[method].count += 1;
      stats[method].volume = roundPaise(stats[method].volume + amt);
    };

    state.incomes.forEach((tx) =>
      tx.settlements.forEach((s) => {
        if (s.type === 'payment') add(s.method, s.amount);
      })
    );
    state.expenses.forEach((tx) =>
      tx.settlements.forEach((s) => {
        if (s.type === 'payment') add(s.method, s.amount);
      })
    );
    state.advances.forEach((adv) => {
      add(adv.method, adv.amount);
      adv.refunds.forEach((rf) => add(rf.method, rf.amount));
    });
    state.employeeLoans.forEach((l) => {
      add(l.method, l.amount);
      l.repayments.forEach((rep) => {
        if (rep.source === 'Direct Repayment') add(rep.method, rep.amount);
      });
    });
    state.payroll.forEach((p) =>
      (p.payments ?? []).forEach((pay) => add(pay.method, pay.amount))
    );

    return stats;
  }, [state.incomes, state.expenses, state.advances, state.employeeLoans, state.payroll]);

  // ==================== JSON BACKUP ====================
  const handleBackupJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paytamil-backup-${getTodayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setLastBackupAt(getTodayISO());
    setFeedback({
      type: 'success',
      message: `Backup downloaded as paytamil-backup-${getTodayISO()}.json.`,
    });
  };

  const renderSectionIcon = (id: SettingsSectionId) => {
    switch (id) {
      case 'business':
        return <Building2 className="w-4 h-4 shrink-0" />;
      case 'payroll':
        return <Calendar className="w-4 h-4 shrink-0" />;
      case 'income':
        return <TrendingUp className="w-4 h-4 shrink-0" />;
      case 'expenditure':
        return <TrendingDown className="w-4 h-4 shrink-0" />;
      case 'employees':
        return <Users className="w-4 h-4 shrink-0" />;
      case 'payments':
        return <CreditCard className="w-4 h-4 shrink-0" />;
      case 'preferences':
        return <SlidersHorizontal className="w-4 h-4 shrink-0" />;
      case 'backup':
        return <Database className="w-4 h-4 shrink-0" />;
    }
  };

  const unpaidPayrollCount = state.payroll.filter((p) => getPayrollPaid(p) === 0).length;

  return (
    <div className="space-y-4">
      {/* ==================== HEADER STRIP ==================== */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-0.5">
          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#172033]">
            Settings
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#64748B]">
            <span>FY {state.settings.financialYear}</span>
            <span aria-hidden="true">·</span>
            <span className="font-num">{state.settings.workingDaysPerMonth} working days/mo</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={handleDiscardChanges}
              className="h-9 px-3.5 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5 text-[#64748B]" />
              <span>Discard Changes</span>
            </button>
          )}
          <button
            type="button"
            disabled={!hasUnsavedChanges}
            onClick={() => validateAndSave()}
            className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed rounded-[7px] shadow-[0_1px_2px_rgba(37,99,235,0.2)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {hasUnsavedChanges ? `Save Changes (${dirtyFieldCount})` : 'All Changes Saved'}
            </span>
          </button>
        </div>
      </section>

      {/* ==================== FEEDBACK / UNSAVED WARNING BANNERS ==================== */}
      {feedback && (
        <div
          role="status"
          className={`rounded-[10px] border px-4 py-3 flex items-center justify-between gap-3 text-[12.5px] ${
            feedback.type === 'success'
              ? 'bg-[#ECFDF5] border-[#16A34A]/35 text-[#172033]'
              : 'bg-[#FEF2F2] border-[#DC2626]/35 text-[#172033]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
            )}
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="text-[#64748B] hover:text-[#172033]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {hasUnsavedChanges && (
        <div className="bg-[#FFFBEB] border border-[#F59E0B]/40 rounded-[10px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
          <div className="flex items-center gap-2 text-[#172033]">
            <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
            <span>
              You have <strong className="font-num">{dirtyFieldCount}</strong> unsaved{' '}
              {dirtyFieldCount === 1 ? 'change' : 'changes'}. Changes stay preserved while you
              browse sections until saved or discarded.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDiscardChanges}
              className="h-8 px-3 text-[11.5px] font-medium text-[#172033] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-[6px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => validateAndSave()}
              className="h-8 px-3 text-[11.5px] font-medium text-white bg-[#172554] hover:bg-[#1E3A8A] rounded-[6px]"
            >
              Save Settings
            </button>
          </div>
        </div>
      )}

      {/* ==================== SETTINGS SHELL (SIDEBAR NAV + CONTENT) ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-5 items-start">
        {/* LEFT SETTINGS NAVIGATION PANEL */}
        <aside className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-3 space-y-3 lg:sticky lg:top-4">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={sectionSearch}
              onChange={(e) => {
                const nextQ = e.target.value;
                setSectionSearch(nextQ);
                const q = nextQ.trim().toLowerCase();
                if (q) {
                  const matches = SETTINGS_SECTIONS.filter(
                    (sec) =>
                      sec.label.toLowerCase().includes(q) ||
                      sec.subtitle.toLowerCase().includes(q) ||
                      sec.keywords.toLowerCase().includes(q)
                  );
                  if (matches.length > 0 && !matches.some((m) => m.id === activeSection)) {
                    setActiveSection(matches[0].id);
                  }
                }
              }}
              placeholder="Search settings..."
              aria-label="Search settings sections"
              className="w-full h-9 pl-8 pr-7 text-[12px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10"
            />
            {sectionSearch && (
              <button
                type="button"
                onClick={() => setSectionSearch('')}
                aria-label="Clear settings search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#172033]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <nav aria-label="Settings sections" className="space-y-1">
            {visibleSections.length === 0 ? (
              <div className="py-6 px-3 text-center text-[12px] text-[#64748B] space-y-2">
                <p>No settings match &ldquo;{sectionSearch}&rdquo;.</p>
                <button
                  type="button"
                  onClick={() => setSectionSearch('')}
                  className="text-[#2563EB] font-medium hover:underline"
                >
                  Show all sections
                </button>
              </div>
            ) : (
              visibleSections.map((sec) => {
                const isActive = activeSection === sec.id;
                const isDirty = sectionDirtyMap[sec.id];
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSection(sec.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-[8px] transition-colors flex items-start gap-2.5 ${
                      isActive
                        ? 'bg-[#EFF6FF] text-[#172554] border border-[#2563EB]/30'
                        : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#172033] border border-transparent'
                    }`}
                  >
                    <span
                      className={`mt-0.5 ${isActive ? 'text-[#2563EB]' : 'text-[#94A3B8]'}`}
                    >
                      {renderSectionIcon(sec.id)}
                    </span>
                    <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                      <span
                        className={`text-[12.5px] font-semibold truncate ${
                          isActive ? 'text-[#172033]' : ''
                        }`}
                      >
                        {sec.label}
                      </span>
                      {isDirty && (
                        <span className="text-[10.5px] font-medium text-[#D97706] shrink-0">
                          Edited
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </nav>
        </aside>

        {/* RIGHT SETTINGS CONTENT AREA */}
        <div className="min-w-0 space-y-5">
          {/* 1. BUSINESS PROFILE */}
          {activeSection === 'business' && (
            <form
              onSubmit={validateAndSave}
              className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[#E2E8F0]">
                <h3 className="text-[15px] font-semibold text-[#172033]">
                  {activeMeta.label}
                </h3>
              </div>

              <div className="p-5 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                      Business Name *
                    </label>
                    <input
                      type="text"
                      value={form.businessName}
                      onChange={(e) => {
                        setForm({ ...form, businessName: e.target.value });
                        setErrors((prev) => ({ ...prev, businessName: '' }));
                      }}
                      placeholder="e.g. Sri Murugan Traders"
                      className={`w-full h-9 px-3 text-[12.5px] bg-[#F8FAFC] border rounded-[7px] focus:outline-none focus:bg-white ${
                        errors.businessName
                          ? 'border-[#DC2626]'
                          : 'border-[#E2E8F0] focus:border-[#2563EB]'
                      }`}
                    />
                    {errors.businessName && (
                      <p className="text-[11px] text-[#DC2626] mt-1">{errors.businessName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                      GSTIN (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      value={form.gstin}
                      onChange={(e) => {
                        setForm({ ...form, gstin: e.target.value.toUpperCase() });
                        setErrors((prev) => ({ ...prev, gstin: '' }));
                      }}
                      placeholder="33AABCS1429B1Z5"
                      className={`w-full h-9 px-3 text-[12.5px] font-num uppercase bg-[#F8FAFC] border rounded-[7px] focus:outline-none focus:bg-white ${
                        errors.gstin
                          ? 'border-[#DC2626]'
                          : 'border-[#E2E8F0] focus:border-[#2563EB]'
                      }`}
                    />
                    {errors.gstin && (
                      <p className="text-[11px] text-[#DC2626] mt-1">{errors.gstin}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                      Business Phone
                    </label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+91 98422 10450"
                      className="w-full h-9 px-3 text-[12.5px] font-num bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] focus:outline-none focus:bg-white focus:border-[#2563EB]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                      Business Email
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => {
                        setForm({ ...form, email: e.target.value });
                        setErrors((prev) => ({ ...prev, email: '' }));
                      }}
                      placeholder="accounts@company.in"
                      className={`w-full h-9 px-3 text-[12.5px] bg-[#F8FAFC] border rounded-[7px] focus:outline-none focus:bg-white ${
                        errors.email
                          ? 'border-[#DC2626]'
                          : 'border-[#E2E8F0] focus:border-[#2563EB]'
                      }`}
                    />
                    {errors.email && (
                      <p className="text-[11px] text-[#DC2626] mt-1">{errors.email}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                      Registered Business Address
                    </label>
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      placeholder="Street, Town / City, Tamil Nadu - PIN"
                      className="w-full h-9 px-3 text-[12.5px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] focus:outline-none focus:bg-white focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                {/* Owner / Proprietor Details */}
                <div className="pt-4 border-t border-[#F1F5F9] space-y-3">
                  <h4 className="text-[13px] font-semibold text-[#172033]">
                    Owner &amp; Authorised Signatory
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                        Owner Name *
                      </label>
                      <input
                        type="text"
                        value={form.ownerName}
                        onChange={(e) => {
                          setForm({ ...form, ownerName: e.target.value });
                          setErrors((prev) => ({ ...prev, ownerName: '' }));
                        }}
                        className={`w-full h-9 px-3 text-[12.5px] bg-[#F8FAFC] border rounded-[7px] focus:outline-none focus:bg-white ${
                          errors.ownerName
                            ? 'border-[#DC2626]'
                            : 'border-[#E2E8F0] focus:border-[#2563EB]'
                        }`}
                      />
                      {errors.ownerName && (
                        <p className="text-[11px] text-[#DC2626] mt-1">{errors.ownerName}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                        Designation / Role
                      </label>
                      <input
                        type="text"
                        value={form.ownerRole}
                        onChange={(e) => setForm({ ...form, ownerRole: e.target.value })}
                        placeholder="Managing Proprietor"
                        className="w-full h-9 px-3 text-[12.5px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] focus:outline-none focus:bg-white focus:border-[#2563EB]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                        Owner Email
                      </label>
                      <input
                        type="email"
                        value={form.ownerEmail}
                        onChange={(e) => {
                          setForm({ ...form, ownerEmail: e.target.value });
                          setErrors((prev) => ({ ...prev, ownerEmail: '' }));
                        }}
                        className={`w-full h-9 px-3 text-[12.5px] bg-[#F8FAFC] border rounded-[7px] focus:outline-none focus:bg-white ${
                          errors.ownerEmail
                            ? 'border-[#DC2626]'
                            : 'border-[#E2E8F0] focus:border-[#2563EB]'
                        }`}
                      />
                      {errors.ownerEmail && (
                        <p className="text-[11px] text-[#DC2626] mt-1">{errors.ownerEmail}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-end gap-2">
                  {hasUnsavedChanges && (
                    <button
                      type="button"
                      onClick={handleDiscardChanges}
                      className="h-9 px-3.5 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] hover:text-[#172033] rounded-[7px]"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!hasUnsavedChanges}
                    className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed rounded-[7px]"
                  >
                    Save Settings
                  </button>
              </div>
            </form>
          )}

          {/* 2. PAYROLL SETTINGS */}
          {activeSection === 'payroll' && (
            <form
              onSubmit={validateAndSave}
              className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[#E2E8F0]">
                <h3 className="text-[15px] font-semibold text-[#172033]">
                  {activeMeta.label}
                </h3>
              </div>

              <div className="p-5 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                      Working Days / Month (20 – 31) *
                    </label>
                    <input
                      type="number"
                      min={20}
                      max={31}
                      step={1}
                      value={workingDaysInput}
                      onChange={(e) => {
                        setWorkingDaysInput(e.target.value);
                        setErrors((prev) => ({ ...prev, workingDaysPerMonth: '' }));
                      }}
                      className={`w-full h-9 px-3 text-[12.5px] font-num bg-[#F8FAFC] border rounded-[7px] focus:outline-none focus:bg-white ${
                        errors.workingDaysPerMonth
                          ? 'border-[#DC2626]'
                          : 'border-[#E2E8F0] focus:border-[#2563EB]'
                      }`}
                    />
                    {errors.workingDaysPerMonth ? (
                      <p className="text-[11px] text-[#DC2626] mt-1">
                        {errors.workingDaysPerMonth}
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#64748B] mt-1">
                        Per-day basic rate = Basic Salary ÷ {parsedWorkingDays || 26}. Saving
                        recalculates <strong className="font-num">{unpaidPayrollCount}</strong>{' '}
                        unpaid draft payroll entries automatically.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                      Payroll &amp; Accounting Financial Year *
                    </label>
                    <input
                      type="text"
                      value={form.financialYear}
                      onChange={(e) => {
                        setForm({ ...form, financialYear: e.target.value });
                        setErrors((prev) => ({ ...prev, financialYear: '' }));
                      }}
                      placeholder="2026-27"
                      className={`w-full h-9 px-3 text-[12.5px] font-num bg-[#F8FAFC] border rounded-[7px] focus:outline-none focus:bg-white ${
                        errors.financialYear
                          ? 'border-[#DC2626]'
                          : 'border-[#E2E8F0] focus:border-[#2563EB]'
                      }`}
                    />
                    {errors.financialYear ? (
                      <p className="text-[11px] text-[#DC2626] mt-1">{errors.financialYear}</p>
                    ) : (
                      <p className="text-[11px] text-[#64748B] mt-1">
                        Indian financial year span (Apr – Mar) shown in Dashboard and Reports.
                      </p>
                    )}
                  </div>
                </div>

                {/* Live Enforcement Rules Summary */}
                <div className="pt-4 border-t border-[#F1F5F9] space-y-2.5">
                  <h4 className="text-[13px] font-semibold text-[#172033]">
                    Deduction Rules
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] px-3.5 py-2.5 text-[#64748B]">
                      <strong className="text-[#16A34A]">Leave:</strong> Paid ·{' '}
                      <strong className="text-[#DC2626]">Absent:</strong> 1d basic ·{' '}
                      <strong className="text-[#D97706]">Half-day:</strong> 0.5d basic
                    </div>
                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] px-3.5 py-2.5 text-[#64748B]">
                      Loan deductions auto-suggest and cap at unpaid net salary.
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11.5px] text-[#64748B]">
                  Records with recorded salary payouts remain locked from silent recalculation.
                </span>
                <div className="flex items-center gap-2">
                  {hasUnsavedChanges && (
                    <button
                      type="button"
                      onClick={handleDiscardChanges}
                      className="h-9 px-3.5 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] hover:text-[#172033] rounded-[7px]"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!hasUnsavedChanges}
                    className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed rounded-[7px]"
                  >
                    Save Settings
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* 3 & 4. INCOME SETTINGS & EXPENDITURE SETTINGS (INLINE CATEGORY MANAGEMENT) */}
          {(activeSection === 'income' || activeSection === 'expenditure') && (
            <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-5 py-3 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
                <h3 className="text-[15px] font-semibold text-[#172033]">
                  {activeMeta.label}
                </h3>
                <div className="text-[12px] font-num text-[#64748B]">
                  {
                    state.categories.filter((c) => c.module === activeCatModule && c.isActive)
                      .length
                  }{' '}
                  / {state.categories.filter((c) => c.module === activeCatModule).length} active
                </div>
              </div>

              {/* Add New Category Row */}
              <form
                onSubmit={handleAddCategorySubmit}
                className="px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => {
                      setNewCatName(e.target.value);
                      if (catMsg?.type === 'error') setCatMsg(null);
                    }}
                    placeholder={
                      activeCatModule === 'income'
                        ? 'New income category'
                        : 'New expense category'
                    }
                    aria-label="New category name"
                    className="flex-1 min-w-0 h-9 px-3 text-[12.5px] bg-white border border-[#E2E8F0] rounded-[7px] text-[#172033] placeholder:text-[#94A3B8] hover:border-[#CBD5E1] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10"
                  />

                  <div className="relative inline-flex items-center shrink-0 sm:w-48">
                    <select
                      value={newCatGroup}
                      onChange={(e) => setNewCatGroup(e.target.value as CategoryGroup)}
                      aria-label="Category classification"
                      className="w-full h-9 appearance-none rounded-[7px] border border-[#E2E8F0] bg-white pl-3 pr-8 text-[12.5px] font-medium text-[#172033] hover:border-[#CBD5E1] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10 cursor-pointer"
                    >
                      {moduleGroups.map((grp) => (
                        <option key={grp} value={grp}>
                          {grp}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#64748B] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>

                  <button
                    type="submit"
                    className="h-9 px-3.5 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Category</span>
                  </button>
                </div>

                {catMsg && (
                  <div
                    role="status"
                    className={`text-[12px] flex items-center gap-1.5 ${
                      catMsg.type === 'success' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {catMsg.type === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{catMsg.text}</span>
                  </div>
                )}
              </form>

              {/* Filter & Search Row */}
              <div className="px-5 py-2.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2.5">
                <FilterSelect<string>
                  value={catGroupFilter}
                  onChange={(val) => setCatGroupFilter(val as 'All' | CategoryGroup)}
                  ariaLabel="Filter by classification"
                  isActive={catGroupFilter !== 'All'}
                  options={[
                    { value: 'All', label: 'All Groups' },
                    ...moduleGroups.map((grp) => ({ value: grp, label: grp })),
                  ]}
                />

                <FilterSearch
                  value={catSearch}
                  onChange={setCatSearch}
                  placeholder="Search categories..."
                  ariaLabel="Search categories"
                  className="w-full sm:w-60"
                />
              </div>

              {/* Category Table */}
              <div className="p-4">
                <div className="bg-white border border-[#E2E8F0] rounded-[10px] overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[540px]">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[12px] font-medium text-[#64748B]">
                        <th className="py-3 px-5">Category Name</th>
                        <th className="py-3 px-4 text-center">Transactions</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
                      {scopedCategories.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-10 px-5 text-center text-[12.5px] text-[#64748B]">
                            No matching categories.
                          </td>
                        </tr>
                      ) : (
                        scopedCategories.map((cat) => {
                          const isEditing = editingCatId === cat.id;
                          const usageCount = categoryUsageMap.get(cat.id) ?? 0;

                          if (isEditing) {
                            return (
                              <tr key={cat.id} className="bg-[#F8FAFC]/60">
                                <td colSpan={4} className="py-3 px-5">
                                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                    <input
                                      type="text"
                                      value={editCatName}
                                      onChange={(e) => setEditCatName(e.target.value)}
                                      autoFocus
                                      aria-label="Edit category name"
                                      className="flex-1 min-w-0 h-8.5 px-3 text-[12.5px] bg-white border border-[#2563EB] rounded-[6px] text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                                    />
                                    <div className="relative inline-flex items-center shrink-0 sm:w-44">
                                      <select
                                        value={editCatGroup}
                                        onChange={(e) =>
                                          setEditCatGroup(e.target.value as CategoryGroup)
                                        }
                                        aria-label="Edit category classification"
                                        className="w-full h-8.5 appearance-none rounded-[6px] border border-[#E2E8F0] bg-white pl-2.5 pr-7 text-[12px] font-medium text-[#172033] hover:border-[#CBD5E1] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10 cursor-pointer"
                                      >
                                        {moduleGroups.map((g) => (
                                          <option key={g} value={g}>
                                            {g}
                                          </option>
                                        ))}
                                      </select>
                                      <ChevronDown className="w-3.5 h-3.5 text-[#64748B] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleSaveCategoryEdit(cat.id)}
                                        className="h-8.5 px-3 text-[12px] font-medium bg-[#16A34A] hover:bg-[#15803D] text-white rounded-[6px] inline-flex items-center gap-1"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Save</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingCatId(null);
                                          setCatMsg(null);
                                        }}
                                        className="h-8.5 px-3 text-[12px] font-medium text-[#64748B] hover:text-[#172033] bg-white border border-[#E2E8F0] rounded-[6px]"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            );
                          }

                          return (
                            <tr
                              key={cat.id}
                              className="hover:bg-[#F8FAFC]/60 transition-colors"
                            >
                              <td className="py-3.5 px-5">
                                <div
                                  className={`font-medium leading-snug ${
                                    cat.isActive
                                      ? 'text-[#172033]'
                                      : 'text-[#94A3B8] line-through'
                                  }`}
                                >
                                  {cat.name}
                                </div>
                                <div className="text-[11.5px] text-[#64748B] mt-0.5">
                                  {cat.group}
                                  {cat.isDefault ? ' · Default' : ''}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-center font-num text-[#334155]">
                                {usageCount}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                {cat.isActive ? (
                                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#16A34A]">
                                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                                    <span>Active</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#94A3B8]">
                                    <PauseCircle className="w-4 h-4 shrink-0" />
                                    <span>Inactive</span>
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-4">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCatId(cat.id);
                                      setEditCatName(cat.name);
                                      setEditCatGroup(
                                        moduleGroups.includes(cat.group)
                                          ? cat.group
                                          : moduleGroups[0]
                                      );
                                      setCatMsg(null);
                                    }}
                                    className="text-[12.5px] font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline transition-colors"
                                  >
                                    Rename
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onToggleCategory(cat.id)}
                                    className={`text-[12.5px] font-medium hover:underline transition-colors ${
                                      cat.isActive
                                        ? 'text-[#D97706] hover:text-[#B45309]'
                                        : 'text-[#16A34A] hover:text-[#15803D]'
                                    }`}
                                  >
                                    {cat.isActive ? 'Deactivate' : 'Activate'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 5. EMPLOYEE SETTINGS */}
          {activeSection === 'employees' && (
            <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-[15px] font-semibold text-[#172033]">
                  {activeMeta.label}
                </h3>

                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={deptSearch}
                    onChange={(e) => setDeptSearch(e.target.value)}
                    placeholder="Filter department or role..."
                    aria-label="Filter departments and designations"
                    className="w-full h-8 pl-8 pr-7 text-[12px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                  {deptSearch && (
                    <button
                      type="button"
                      onClick={() => setDeptSearch('')}
                      aria-label="Clear department search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#172033]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="p-5 space-y-4">
                {/* Compact Inline Summary */}
                <div className="flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-num">
                    <span>
                      Total <strong className="text-[#172033]">{state.employees.length}</strong>
                    </span>
                    <span>
                      Active{' '}
                      <strong className="text-[#16A34A]">
                        {state.employees.filter((e) => e.status === 'Active').length}
                      </strong>
                    </span>
                    <span>
                      Departments{' '}
                      <strong className="text-[#2563EB]">
                        {new Set(state.employees.map((e) => e.department.trim()).filter(Boolean)).size}
                      </strong>
                    </span>
                    <span>
                      Working days/mo{' '}
                      <strong className="text-[#172033]">{state.settings.workingDaysPerMonth}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSection('payroll')}
                    className="text-[#2563EB] font-medium hover:underline whitespace-nowrap"
                  >
                    Configure Working Days →
                  </button>
                </div>

                {/* Department Breakdown Table */}
                <div className="bg-white border border-[#E2E8F0] rounded-[10px] overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[540px]">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[12px] font-medium text-[#64748B]">
                        <th className="py-3 px-5">Department</th>
                        <th className="py-3 px-4">Active Designations</th>
                        <th className="py-3 px-4 text-center">Staff</th>
                        <th className="py-3 px-5 text-right">Active Monthly Gross</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
                      {departmentSummary.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-10 px-5 text-center text-[12.5px] text-[#64748B]">
                            No departments or designations match &ldquo;{deptSearch}&rdquo;.
                          </td>
                        </tr>
                      ) : (
                        departmentSummary.map((d) => (
                          <tr key={d.department} className="hover:bg-[#F8FAFC]/60 transition-colors">
                            <td className="py-3.5 px-5 font-medium text-[#172033]">
                              {d.department}
                            </td>
                            <td className="py-3.5 px-4 text-[12.5px] text-[#64748B]">
                              {Array.from(d.designations).sort().join(' · ') || '—'}
                            </td>
                            <td className="py-3.5 px-4 text-center font-num text-[#334155] whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#16A34A]">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>{d.active} active</span>
                              </span>
                              {d.inactive > 0 && (
                                <span className="ml-1.5 text-[11.5px] text-[#94A3B8]">
                                  / {d.inactive} inactive
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-5 text-right font-num font-medium text-[#172033] whitespace-nowrap">
                              {formatINR(d.monthlyGross)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC]/80 px-4 py-3 text-[12px] leading-relaxed text-[#64748B] flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
                  <span>
                    Departments and designations update automatically from employee profiles in the
                    Employees module. Historical payroll records keep their original role details.
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* 6. PAYMENT SETTINGS */}
          {activeSection === 'payments' && (
            <form
              onSubmit={validateAndSave}
              className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[#E2E8F0]">
                <h3 className="text-[15px] font-semibold text-[#172033]">
                  {activeMeta.label}
                </h3>
              </div>

              <div className="p-5 space-y-5">
                <div className="space-y-2">
                  <label className="block text-[11.5px] font-medium text-[#64748B]">
                    Default Payment Method
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {PAYMENT_METHODS.map((method) => {
                      const isSelected = form.defaultPaymentMethod === method;
                      const stats = paymentChannelStats[method];
                      return (
                        <button
                          key={method}
                          type="button"
                          onClick={() => setForm({ ...form, defaultPaymentMethod: method })}
                          className={`text-left rounded-[9px] border p-4 transition-all ${
                            isSelected
                              ? 'bg-[#EFF6FF]/60 border-[#2563EB] shadow-[0_1px_2px_rgba(37,99,235,0.08)]'
                              : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[#172033]">
                              {method}
                            </span>
                            {isSelected && (
                              <span className="text-[11px] font-semibold text-[#2563EB]">
                                Default
                              </span>
                            )}
                          </div>
                          <div className="text-[11.5px] font-num text-[#64748B] mt-2">
                            {stats.count} ledger settlements · {formatINR(stats.volume)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

              </div>

              <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11.5px] text-[#64748B]">
                  Current saved default: <strong>{state.settings.defaultPaymentMethod}</strong>
                </span>
                <div className="flex items-center gap-2">
                  {hasUnsavedChanges && (
                    <button
                      type="button"
                      onClick={handleDiscardChanges}
                      className="h-9 px-3.5 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] hover:text-[#172033] rounded-[7px]"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!hasUnsavedChanges}
                    className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed rounded-[7px]"
                  >
                    Save Settings
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* 7. APPLICATION PREFERENCES */}
          {activeSection === 'preferences' && (
            <form
              onSubmit={validateAndSave}
              className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[#E2E8F0]">
                <h3 className="text-[15px] font-semibold text-[#172033]">
                  {activeMeta.label}
                </h3>
              </div>

              <div className="p-5 space-y-5">
                <div className="space-y-2">
                  <label className="block text-[11.5px] font-medium text-[#64748B]">
                    Date Display Format
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        ['DD MMM YYYY', 'Day Month Year (18 Dec 2026)'],
                        ['DD/MM/YYYY', 'Numeric DD/MM/YYYY (18/12/2026)'],
                      ] as const
                    ).map(([fmt, desc]) => {
                      const isSelected = form.dateFormat === fmt;
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setForm({ ...form, dateFormat: fmt })}
                          className={`text-left rounded-[9px] border p-4 transition-all ${
                            isSelected
                              ? 'bg-[#EFF6FF]/60 border-[#2563EB] shadow-[0_1px_2px_rgba(37,99,235,0.08)]'
                              : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[#172033] font-num">
                              {formatIndianDate(getTodayISO(), fmt)}
                            </span>
                            {isSelected && (
                              <span className="text-[11px] font-semibold text-[#2563EB]">
                                Selected
                              </span>
                            )}
                          </div>
                          <p className="text-[11.5px] text-[#64748B] mt-1">{desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                      Financial Year *
                    </label>
                    <input
                      type="text"
                      value={form.financialYear}
                      onChange={(e) => {
                        setForm({ ...form, financialYear: e.target.value });
                        setErrors((prev) => ({ ...prev, financialYear: '' }));
                      }}
                      className={`w-full h-9 px-3 text-[12.5px] font-num bg-[#F8FAFC] border rounded-[7px] focus:outline-none focus:bg-white ${
                        errors.financialYear
                          ? 'border-[#DC2626]'
                          : 'border-[#E2E8F0] focus:border-[#2563EB]'
                      }`}
                    />
                    {errors.financialYear && (
                      <p className="text-[11px] text-[#DC2626] mt-1">{errors.financialYear}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-medium text-[#64748B] mb-1">
                      Currency &amp; Numbering Standard
                    </label>
                    <div className="h-9 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] flex items-center justify-between text-[12.5px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#172033]">
                        <IndianRupee className="w-3.5 h-3.5 text-[#64748B]" />
                        <span>
                          Indian Rupee ({form.currencySymbol} · {form.currencyCode})
                        </span>
                      </span>
                      <span className="font-num text-[11.5px] text-[#64748B]">
                        en-IN · {formatINR(125000)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11.5px] text-[#64748B]">
                  Preview: <span className="font-num">{formatIndianDate(getTodayISO(), form.dateFormat)}</span> ·{' '}
                  <span className="font-num">{formatINR(48500)}</span>
                </span>
                <div className="flex items-center gap-2">
                  {hasUnsavedChanges && (
                    <button
                      type="button"
                      onClick={handleDiscardChanges}
                      className="h-9 px-3.5 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] hover:text-[#172033] rounded-[7px]"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!hasUnsavedChanges}
                    className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed rounded-[7px]"
                  >
                    Save Settings
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* 8. DATA & BACKUP */}
          {activeSection === 'backup' && (
            <div className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E2E8F0]">
                <h3 className="text-[15px] font-semibold text-[#172033]">
                  {activeMeta.label}
                </h3>
              </div>

              <div className="p-5 space-y-5">
                {/* Live Workspace Record Inventory */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] p-3">
                    <div className="text-[11px] text-[#64748B]">Income &amp; Expense</div>
                    <div className="text-[17px] font-semibold font-num text-[#172033] mt-0.5">
                      {state.incomes.length + state.expenses.length}
                    </div>
                  </div>
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] p-3">
                    <div className="text-[11px] text-[#64748B]">Parties (Cust/Sup)</div>
                    <div className="text-[17px] font-semibold font-num text-[#172033] mt-0.5">
                      {state.customers.length + state.suppliers.length}
                    </div>
                  </div>
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] p-3">
                    <div className="text-[11px] text-[#64748B]">Staff &amp; Payroll Runs</div>
                    <div className="text-[17px] font-semibold font-num text-[#172033] mt-0.5">
                      {state.employees.length} / {state.payroll.length}
                    </div>
                  </div>
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] p-3">
                    <div className="text-[11px] text-[#64748B]">Advances &amp; Loans</div>
                    <div className="text-[17px] font-semibold font-num text-[#172033] mt-0.5">
                      {state.advances.length + state.employeeLoans.length}
                    </div>
                  </div>
                </div>

                {/* Export JSON Backup */}
                <div className="border border-[#E2E8F0] rounded-[9px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-[13.5px] font-semibold text-[#172033]">
                      Export Full Workspace Backup (JSON)
                    </div>
                    <p className="text-[12px] text-[#64748B]">
                      Download all workspace records and settings as JSON.
                    </p>
                    {lastBackupAt && (
                      <p className="text-[11.5px] font-num text-[#16A34A]">
                        Last exported {formatIndianDate(lastBackupAt, state.settings.dateFormat)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleBackupJSON}
                    className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON Backup</span>
                  </button>
                </div>

                {/* Reset Sample Data with Confirmation Guard */}
                <div className="border border-[#DC2626]/25 bg-[#FEF2F2]/40 rounded-[9px] p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-[13.5px] font-semibold text-[#172033]">
                        Restore Sample Data
                      </div>
                      <p className="text-[12px] text-[#64748B]">
                        Replaces local records and settings with sample data.
                      </p>
                    </div>
                    {!confirmResetOpen && (
                      <button
                        type="button"
                        onClick={() => setConfirmResetOpen(true)}
                        className="h-9 px-3.5 text-[12px] font-medium text-[#DC2626] bg-white border border-[#DC2626]/30 hover:bg-[#FEF2F2] rounded-[7px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Sample Data</span>
                      </button>
                    )}
                  </div>

                  {confirmResetOpen && (
                    <div className="pt-3 border-t border-[#DC2626]/20 flex flex-wrap items-center justify-between gap-2.5">
                      <span className="text-[12px] font-medium text-[#DC2626]">
                        Are you sure? Export a JSON backup first if you want to keep current edits.
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmResetOpen(false)}
                          className="h-8 px-3 text-[12px] font-medium text-[#172033] bg-white border border-[#E2E8F0] rounded-[6px]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmResetOpen(false);
                            onResetSampleData();
                          }}
                          className="h-8 px-3.5 text-[12px] font-medium text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-[6px]"
                        >
                          Confirm Reset
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
