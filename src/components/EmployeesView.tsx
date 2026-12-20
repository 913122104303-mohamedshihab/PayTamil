import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  HandCoins,
  Mail,
  PauseCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  UserCheck,
  UserMinus,
  Users,
  WalletCards,
  X,
} from 'lucide-react';
import { AppState, Employee } from '../types/paytamil';
import {
  formatCompactINR,
  formatIndianDate,
  formatINR,
  formatMonthLabel,
  getCurrentMonthISO,
  getEmployeeOutstandingLoan,
  getLoanOutstandingAmount,
  getLoanRepaidAmount,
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

interface EmployeesViewProps {
  state: AppState;
  initialInspectId?: string | null;
  onClearInspectId: () => void;
  onAddEmployee: (payload: Omit<Employee, 'id'>) => void;
  onUpdateEmployee: (emp: Employee) => void;
  onNavigateToAdvancesForEmployee: (employeeId: string) => void;
}

type StatusFilter = 'All' | 'Active' | 'Inactive' | 'OnLeave';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function normalizePhoneDigits(val: string): string {
  return val.replace(/\D/g, '').slice(-10);
}

function formatTenure(joiningDate: string): string {
  if (!joiningDate) return '—';
  const start = new Date(`${joiningDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return '—';
  const now = new Date();
  const totalMonths =
    (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (totalMonths < 1) return 'Joined this month';
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  if (years === 0) return `${months} mo${months === 1 ? '' : 's'}`;
  if (months === 0) return `${years} yr${years === 1 ? '' : 's'}`;
  return `${years}y ${months}m`;
}

export function EmployeesView({
  state,
  initialInspectId,
  onClearInspectId,
  onAddEmployee,
  onUpdateEmployee,
  onNavigateToAdvancesForEmployee,
}: EmployeesViewProps) {
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');

  const [detailEmpId, setDetailEmpId] = useState<string | null>(null);
  const [formModalMode, setFormModalMode] = useState<'add' | 'edit' | null>(null);

  // Add / Edit Form State
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('Operations');
  const [joiningDate, setJoiningDate] = useState(getTodayISO());
  const [basicSalary, setBasicSalary] = useState('');
  const [allowances, setAllowances] = useState('0');
  const [bankAccount, setBankAccount] = useState('');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (initialInspectId) {
      setDetailEmpId(initialInspectId);
      setFormModalMode(null);
      onClearInspectId();
    }
  }, [initialInspectId, onClearInspectId]);

  const currentYM = getCurrentMonthISO();
  const todayISO = getTodayISO();

  const todayAttendanceByEmp = useMemo(() => {
    const map = new Map<string, string>();
    state.attendance.forEach((a) => {
      if (a.date === todayISO) {
        map.set(a.employeeId, a.status);
      }
    });
    return map;
  }, [state.attendance, todayISO]);

  const stats = useMemo(() => {
    const active = state.employees.filter((e) => e.status === 'Active');
    const inactive = state.employees.filter((e) => e.status === 'Inactive');
    const onLeaveToday = active.filter(
      (e) => todayAttendanceByEmp.get(e.id) === 'Leave'
    );
    const presentTodayCount = active.filter(
      (e) => todayAttendanceByEmp.get(e.id) === 'Present'
    ).length;
    const absentTodayCount = active.filter(
      (e) => todayAttendanceByEmp.get(e.id) === 'Absent'
    ).length;
    const unmarkedTodayCount = active.filter((e) => !todayAttendanceByEmp.has(e.id)).length;

    const monthlyPayrollBase = active.reduce(
      (s, e) => s + e.basicSalary + e.allowances,
      0
    );
    const monthLeaveCount = state.attendance.filter(
      (a) => a.date.startsWith(currentYM) && a.status === 'Leave'
    ).length;

    const uniqueDepartments = Array.from(
      new Set(state.employees.map((e) => e.department.trim()).filter(Boolean))
    );

    return {
      total: state.employees.length,
      activeCount: active.length,
      inactiveCount: inactive.length,
      onLeaveCount: onLeaveToday.length,
      presentTodayCount,
      absentTodayCount,
      unmarkedTodayCount,
      monthlyPayrollBase,
      monthLeaveCount,
      departmentCount: uniqueDepartments.length,
    };
  }, [state.employees, state.attendance, todayAttendanceByEmp, currentYM]);

  const departmentFilterOptions = useMemo(() => {
    return Array.from(
      new Set(state.employees.map((e) => e.department.trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [state.employees]);

  const designationOptions = useMemo(() => {
    const base = [
      'Accounts & Billing Lead',
      'Godown Supervisor',
      'Sales Coordinator',
      'Delivery & Fleet Executive',
      'Counter Billing Associate',
      'Warehouse Assistant',
      'Staff Associate',
    ];
    return Array.from(new Set([...base, ...state.employees.map((e) => e.designation)]));
  }, [state.employees]);

  const departmentOptions = useMemo(() => {
    const base = ['Operations', 'Sales', 'Accounts', 'Logistics', 'Warehouse', 'General'];
    return Array.from(new Set([...base, ...state.employees.map((e) => e.department)]));
  }, [state.employees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const deptQ = departmentFilter.trim().toLowerCase();
    return state.employees.filter((e) => {
      if (statusFilter === 'Active' && e.status !== 'Active') return false;
      if (statusFilter === 'Inactive' && e.status !== 'Inactive') return false;
      if (
        statusFilter === 'OnLeave' &&
        !(e.status === 'Active' && todayAttendanceByEmp.get(e.id) === 'Leave')
      ) {
        return false;
      }
      if (deptQ && !e.department.toLowerCase().includes(deptQ)) return false;
      if (q) {
        const hit =
          e.id.toLowerCase().includes(q) ||
          e.name.toLowerCase().includes(q) ||
          e.designation.toLowerCase().includes(q) ||
          e.department.toLowerCase().includes(q) ||
          e.phone.toLowerCase().includes(q) ||
          e.email.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [state.employees, search, departmentFilter, statusFilter, todayAttendanceByEmp]);

  const detailEmp = detailEmpId
    ? state.employees.find((e) => e.id === detailEmpId) ?? null
    : null;

  const detailData = useMemo(() => {
    if (!detailEmp) return null;
    const attSummary = getMonthAttendanceSummary(detailEmp.id, currentYM, state.attendance);
    const recentAttendance = state.attendance
      .filter((a) => a.employeeId === detailEmp.id)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 7);
    const loans = state.employeeLoans
      .filter((l) => l.employeeId === detailEmp.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const loanBal = loans.reduce((s, l) => s + getLoanOutstandingAmount(l), 0);
    const totalLoanIssued = loans.reduce((s, l) => s + l.amount, 0);
    const totalLoanRepaid = loans.reduce((s, l) => s + getLoanRepaidAmount(l), 0);
    const payrollHistory = state.payroll
      .filter((p) => p.employeeId === detailEmp.id)
      .sort((a, b) => b.month.localeCompare(a.month));

    const grossSalary = detailEmp.basicSalary + detailEmp.allowances;
    const perDayRate = Math.round(
      detailEmp.basicSalary / Math.max(1, state.settings.workingDaysPerMonth)
    );
    const activeAttendanceRate =
      attSummary.recordedDays > 0
        ? Math.round(
            ((attSummary.present + attSummary.halfDay * 0.5 + attSummary.leave) /
              attSummary.recordedDays) *
              100
          )
        : 100;

    return {
      attSummary,
      recentAttendance,
      loans,
      loanBal,
      totalLoanIssued,
      totalLoanRepaid,
      payrollHistory,
      grossSalary,
      perDayRate,
      activeAttendanceRate,
      todayStatus: todayAttendanceByEmp.get(detailEmp.id),
    };
  }, [
    detailEmp,
    currentYM,
    state.attendance,
    state.employeeLoans,
    state.payroll,
    state.settings.workingDaysPerMonth,
    todayAttendanceByEmp,
  ]);

  const nextEmployeeId = `EMP-${String(state.counters.emp).padStart(3, '0')}`;

  const openAdd = () => {
    setName('');
    setPhone('');
    setEmail('');
    setDesignation('');
    setDepartment('Operations');
    setJoiningDate(getTodayISO());
    setBasicSalary('');
    setAllowances('0');
    setBankAccount('');
    setStatus('Active');
    setErr('');
    setFormModalMode('add');
  };

  const openEdit = (emp: Employee) => {
    setName(emp.name);
    setPhone(emp.phone);
    setEmail(emp.email);
    setDesignation(emp.designation);
    setDepartment(emp.department);
    setJoiningDate(emp.joiningDate);
    setBasicSalary(String(emp.basicSalary));
    setAllowances(String(emp.allowances));
    setBankAccount(emp.bankAccount);
    setStatus(emp.status);
    setErr('');
    setFormModalMode('edit');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const isEdit = formModalMode === 'edit';
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();
    const trimmedRole = designation.trim();
    const basic = Number(basicSalary) || 0;
    const allow = Math.max(0, Number(allowances) || 0);

    if (trimmedName.length < 2) {
      setErr('Employee full name is required (min 2 characters).');
      return;
    }
    if (!trimmedRole) {
      setErr('Job designation is required.');
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErr('Enter a valid email address.');
      return;
    }
    if (basic <= 0) {
      setErr('Basic salary must be greater than zero.');
      return;
    }

    const others = isEdit && detailEmp
      ? state.employees.filter((emp) => emp.id !== detailEmp.id)
      : state.employees;

    if (others.some((emp) => emp.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
      setErr('An employee with this name already exists.');
      return;
    }
    const normPhone = normalizePhoneDigits(trimmedPhone);
    if (
      normPhone.length >= 7 &&
      others.some((emp) => normalizePhoneDigits(emp.phone) === normPhone)
    ) {
      setErr('Another employee already uses this phone number.');
      return;
    }

    const payload: Omit<Employee, 'id'> = {
      name: trimmedName,
      phone: trimmedPhone,
      email: trimmedEmail,
      designation: trimmedRole,
      department: department.trim() || 'General',
      joiningDate: joiningDate || getTodayISO(),
      basicSalary: basic,
      allowances: allow,
      bankAccount: bankAccount.trim(),
      status,
    };

    if (isEdit && detailEmp) {
      onUpdateEmployee({ ...payload, id: detailEmp.id });
      setFormModalMode(null);
    } else {
      onAddEmployee(payload);
      setFormModalMode(null);
    }
  };

  const modalGrossPreview =
    (Math.max(0, Number(basicSalary) || 0) + Math.max(0, Number(allowances) || 0));

  return (
    <div className="space-y-6">
      {detailEmp && detailData ? (
        /* ==================== EMPLOYEE PROFILE WORKSPACE ==================== */
        <div className="space-y-5">
          {/* Profile Navigation & Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setDetailEmpId(null)}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#64748B] hover:text-[#172033] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Employee Directory</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateToAdvancesForEmployee(detailEmp.id)}
                className="h-9 px-3.5 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] shadow-[0_1px_2px_rgba(15,23,42,0.03)] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <HandCoins className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Issue Advance / Loan</span>
              </button>
              <button
                type="button"
                onClick={() => openEdit(detailEmp)}
                className="h-9 px-3.5 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] shadow-[0_1px_2px_rgba(37,99,235,0.2)] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Profile &amp; Salary</span>
              </button>
            </div>
          </div>

          {/* Employee Profile Hero Banner */}
          <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-start sm:items-center gap-4 min-w-0">
                <div className="w-14 h-14 rounded-[10px] bg-[#172554] text-white text-[18px] font-semibold flex items-center justify-center shrink-0">
                  {getInitials(detailEmp.name)}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#172033]">
                      {detailEmp.name}
                    </h2>
                    <span className="font-num text-[12.5px] font-medium text-[#2563EB]">
                      {detailEmp.id}
                    </span>
                    <span className="text-[#CBD5E1]" aria-hidden="true">
                      ·
                    </span>
                    {detailEmp.status === 'Active' ? (
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#16A34A]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Active</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#64748B]">
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>Inactive</span>
                      </span>
                    )}
                    {detailData.todayStatus === 'Leave' && (
                      <>
                        <span className="text-[#CBD5E1]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[12px] font-medium text-[#D97706]">
                          On Leave Today
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-[#64748B]">
                    <span className="text-[#172033] font-medium">{detailEmp.designation}</span>
                    <span aria-hidden="true">·</span>
                    <span>{detailEmp.department}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-num">
                      Joined {formatIndianDate(detailEmp.joiningDate, state.settings.dateFormat)} (
                      {formatTenure(detailEmp.joiningDate)})
                    </span>
                  </div>
                </div>
              </div>

              {/* Hero Key Figures */}
              <div className="grid grid-cols-3 gap-4 sm:gap-6 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-[#F1F5F9] lg:pl-6 shrink-0">
                <div>
                  <div className="text-[11px] text-[#64748B]">Monthly Gross</div>
                  <div className="text-[18px] font-semibold font-num text-[#172033] mt-0.5">
                    {formatINR(detailData.grossSalary)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#64748B]">Attendance ({currentYM})</div>
                  <div className="text-[18px] font-semibold font-num text-[#16A34A] mt-0.5">
                    {detailData.activeAttendanceRate}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#64748B]">Loan / Adv. Bal</div>
                  <div
                    className={`text-[18px] font-semibold font-num mt-0.5 ${
                      detailData.loanBal > 0 ? 'text-[#D97706]' : 'text-[#172033]'
                    }`}
                  >
                    {formatINR(detailData.loanBal)}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 6 Compact Organized Profile Sections */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Column: Personal Info, Employment Details, Salary Details */}
            <div className="lg:col-span-5 space-y-4">
              {/* Section 1: Personal Information */}
              <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
                <h3 className="text-[14px] font-semibold text-[#172033] pb-3 border-b border-[#F1F5F9]">
                  Personal Information
                </h3>
                <dl className="divide-y divide-[#F1F5F9] text-[12.5px]">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B]">Full Name</dt>
                    <dd className="font-medium text-[#172033] text-right">{detailEmp.name}</dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B] inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" />
                      <span>Phone</span>
                    </dt>
                    <dd className="font-num text-[#172033] text-right">
                      {detailEmp.phone || 'Not provided'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B] inline-flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email</span>
                    </dt>
                    <dd className="text-[#172033] text-right truncate max-w-[220px]">
                      {detailEmp.email || 'Not provided'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B] inline-flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Bank Account</span>
                    </dt>
                    <dd className="font-num text-[#172033] text-right">
                      {detailEmp.bankAccount || 'Not provided'}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Section 2: Employment Details */}
              <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
                <h3 className="text-[14px] font-semibold text-[#172033] pb-3 border-b border-[#F1F5F9]">
                  Employment Details
                </h3>
                <dl className="divide-y divide-[#F1F5F9] text-[12.5px]">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B]">Employee ID</dt>
                    <dd className="font-num font-medium text-[#2563EB]">{detailEmp.id}</dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B]">Designation</dt>
                    <dd className="font-medium text-[#172033] text-right">
                      {detailEmp.designation}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B] inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>Department</span>
                    </dt>
                    <dd className="text-[#172033] text-right">{detailEmp.department}</dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B] inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Joining Date</span>
                    </dt>
                    <dd className="font-num text-[#172033] text-right">
                      {formatIndianDate(detailEmp.joiningDate, state.settings.dateFormat)} ·{' '}
                      {formatTenure(detailEmp.joiningDate)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B]">Employment Status</dt>
                    <dd
                      className={`font-medium ${
                        detailEmp.status === 'Active' ? 'text-[#16A34A]' : 'text-[#64748B]'
                      }`}
                    >
                      {detailEmp.status}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Section 3: Salary Details */}
              <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                  <h3 className="text-[14px] font-semibold text-[#172033]">Salary Details</h3>
                  <span className="text-[11px] font-num text-[#64748B]">
                    {state.settings.workingDaysPerMonth} working days/mo
                  </span>
                </div>
                <dl className="divide-y divide-[#F1F5F9] text-[12.5px]">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B]">Basic Salary</dt>
                    <dd className="font-num font-medium text-[#172033]">
                      {formatINR(detailEmp.basicSalary)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B]">Allowances</dt>
                    <dd className="font-num text-[#172033]">
                      {formatINR(detailEmp.allowances)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="font-medium text-[#172033]">Total Monthly Salary</dt>
                    <dd className="font-num font-semibold text-[#2563EB] text-[14px]">
                      {formatINR(detailData.grossSalary)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-[#64748B]">Per-Day Basic Rate</dt>
                    <dd className="font-num text-[#64748B]">
                      {formatINR(detailData.perDayRate)} / day
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            {/* Right Column: Attendance Summary, Payroll History, Advances & Loans */}
            <div className="lg:col-span-7 space-y-4">
              {/* Section 4: Attendance Summary */}
              <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[#172033]">
                      Attendance Summary
                    </h3>
                    <p className="text-[11.5px] text-[#64748B] font-num mt-0.5">
                      {formatMonthLabel(currentYM)} · {detailData.attSummary.recordedDays} days
                      recorded
                    </p>
                  </div>
                  <div className="text-right font-num">
                    <span className="text-[12px] text-[#64748B]">Today: </span>
                    <span
                      className={`text-[12px] font-semibold ${
                        detailData.todayStatus === 'Present'
                          ? 'text-[#16A34A]'
                          : detailData.todayStatus === 'Leave' ||
                            detailData.todayStatus === 'Half-day'
                          ? 'text-[#D97706]'
                          : detailData.todayStatus === 'Absent'
                          ? 'text-[#DC2626]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {detailData.todayStatus ?? 'Unmarked'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3.5 border-b border-[#F1F5F9]">
                  <div>
                    <div className="text-[11px] text-[#64748B]">Present</div>
                    <div className="text-[18px] font-semibold font-num text-[#16A34A] mt-0.5">
                      {detailData.attSummary.present}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Half-day</div>
                    <div className="text-[18px] font-semibold font-num text-[#D97706] mt-0.5">
                      {detailData.attSummary.halfDay}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Paid Leave</div>
                    <div className="text-[18px] font-semibold font-num text-[#2563EB] mt-0.5">
                      {detailData.attSummary.leave}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Absent</div>
                    <div className="text-[18px] font-semibold font-num text-[#DC2626] mt-0.5">
                      {detailData.attSummary.absent}
                    </div>
                  </div>
                </div>

                {detailData.recentAttendance.length > 0 && (
                  <div className="pt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px]">
                    <span className="text-[#64748B] font-medium">Recent Logs:</span>
                    {detailData.recentAttendance.map((rec) => (
                      <span key={rec.id} className="font-num text-[#172033]">
                        {formatIndianDate(rec.date, state.settings.dateFormat).slice(0, 6)}:{' '}
                        <strong
                          className={
                            rec.status === 'Present'
                              ? 'text-[#16A34A]'
                              : rec.status === 'Absent'
                              ? 'text-[#DC2626]'
                              : rec.status === 'Half-day'
                              ? 'text-[#D97706]'
                              : 'text-[#2563EB]'
                          }
                        >
                          {rec.status}
                        </strong>
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {/* Section 5: Payroll History */}
              <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[#172033]">
                      Payroll History
                    </h3>
                    <p className="text-[11.5px] text-[#64748B] mt-0.5">
                      Synced with monthly attendance and loan deductions
                    </p>
                  </div>
                  <span className="text-[11.5px] font-num text-[#64748B]">
                    {detailData.payrollHistory.length} cycles
                  </span>
                </div>

                {detailData.payrollHistory.length === 0 ? (
                  <div className="p-6 text-center text-[12px] text-[#64748B]">
                    No payroll records generated for this employee yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                          <th className="py-2.5 px-4 whitespace-nowrap">Month / ID</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">Net Salary</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">Deductions</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">Paid</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] text-[12px]">
                        {detailData.payrollHistory.map((p) => {
                          const paid = getPayrollPaid(p);
                          const bal = getPayrollBalance(p);
                          const totalDed =
                            p.attendanceDeduction + p.otherDeductions + p.loanDeduction;
                          return (
                            <tr key={p.id} className="hover:bg-[#F8FAFC]">
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                <div className="font-medium text-[#172033]">
                                  {formatMonthLabel(p.month)}
                                </div>
                                <div className="text-[11px] font-num text-[#64748B]">{p.id}</div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-num font-semibold text-[#172033] whitespace-nowrap">
                                {formatINR(p.netSalary)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-num text-[#64748B] whitespace-nowrap">
                                {totalDed > 0 ? formatINR(totalDed) : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-num whitespace-nowrap">
                                <span className="font-medium text-[#16A34A]">
                                  {formatINR(paid)}
                                </span>
                                {bal > 0 && (
                                  <div className="text-[11px] text-[#D97706]">
                                    Due {formatINR(bal)}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                <StatusText status={getPayrollStatus(p)} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Section 6: Advances & Loans */}
              <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[#172033]">
                      Advances &amp; Loans
                    </h3>
                    <p className="text-[11.5px] text-[#64748B] font-num mt-0.5">
                      Issued {formatINR(detailData.totalLoanIssued)} · Repaid{' '}
                      {formatINR(detailData.totalLoanRepaid)} · Outstanding{' '}
                      <strong className="text-[#D97706]">
                        {formatINR(detailData.loanBal)}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateToAdvancesForEmployee(detailEmp.id)}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline whitespace-nowrap"
                  >
                    <HandCoins className="w-3.5 h-3.5" />
                    <span>Issue Advance / Loan</span>
                  </button>
                </div>

                {detailData.loans.length === 0 ? (
                  <div className="p-6 text-center text-[12px] text-[#64748B]">
                    No salary advances or staff loans recorded for this employee.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1F5F9] text-[12px]">
                    {detailData.loans.map((l) => {
                      const out = getLoanOutstandingAmount(l);
                      const repaid = getLoanRepaidAmount(l);
                      return (
                        <div
                          key={l.id}
                          className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-num font-medium text-[#2563EB]">
                                {l.id}
                              </span>
                              <span className="text-[#CBD5E1]">·</span>
                              <span className="font-medium text-[#172033]">{l.loanType}</span>
                            </div>
                            <div className="text-[11px] font-num text-[#64748B] mt-0.5">
                              {formatIndianDate(l.date, state.settings.dateFormat)} · Issued{' '}
                              {formatINR(l.amount)} · Deduct {formatINR(l.monthlyDeduction)}/mo
                              {repaid > 0 ? ` · Repaid ${formatINR(repaid)}` : ''}
                            </div>
                            {l.note && (
                              <div className="text-[11px] text-[#64748B] mt-0.5 truncate">
                                {l.note}
                              </div>
                            )}
                          </div>
                          <div className="text-right font-num shrink-0">
                            <div
                              className={`font-semibold ${
                                out > 0 ? 'text-[#D97706]' : 'text-[#16A34A]'
                              }`}
                            >
                              {out > 0 ? `Bal ${formatINR(out)}` : 'Settled'}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== EMPLOYEES DIRECTORY OVERVIEW ==================== */
        <>
          {/* Header Strip */}
          <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#172033]">
                Employees
              </h2>
              <p className="text-[12.5px] text-[#64748B]">
                {state.settings.businessName}
              </p>
            </div>

            <button
              type="button"
              onClick={openAdd}
              className="h-9 px-3.5 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] shadow-[0_1px_2px_rgba(37,99,235,0.2)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Employee</span>
            </button>
          </section>

          {/* 4 Essential Summary Cards */}
          <section
            aria-label="Employee summary"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            {/* Card 1: Total Employees */}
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
                  Total
                </span>
                <span className="w-8 h-8 rounded-[7px] bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </span>
              </div>
              <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
                {stats.total}
              </div>
              <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
                <span className="text-[#64748B] font-num">
                  {stats.departmentCount} depts
                </span>
                <span className="font-num font-medium text-[#2563EB]">
                  Base {formatCompactINR(stats.monthlyPayrollBase)}
                </span>
              </div>
            </button>

            {/* Card 2: Active Employees */}
            <button
              type="button"
              onClick={() => setStatusFilter('Active')}
              className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
                statusFilter === 'Active'
                  ? 'border-[#16A34A]/50'
                  : 'border-[#E2E8F0] hover:border-[#16A34A]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12.5px] font-medium text-[#64748B]">
                  Active
                </span>
                <span className="w-8 h-8 rounded-[7px] bg-[#ECFDF5] text-[#16A34A] flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </span>
              </div>
              <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#16A34A] mt-2.5">
                {stats.activeCount}
              </div>
              <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
                <span className="text-[#64748B] font-num">
                  {stats.presentTodayCount} present
                </span>
                <span className="font-num font-medium text-[#16A34A]">
                  {stats.total > 0
                    ? Math.round((stats.activeCount / stats.total) * 100)
                    : 0}
                  %
                </span>
              </div>
            </button>

            {/* Card 3: Inactive Employees */}
            <button
              type="button"
              onClick={() => setStatusFilter('Inactive')}
              className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
                statusFilter === 'Inactive'
                  ? 'border-[#64748B]/60'
                  : 'border-[#E2E8F0] hover:border-[#64748B]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12.5px] font-medium text-[#64748B]">
                  Inactive
                </span>
                <span className="w-8 h-8 rounded-[7px] bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0">
                  <UserMinus className="w-4 h-4" />
                </span>
              </div>
              <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
                {stats.inactiveCount}
              </div>
              <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
                <span className="text-[#64748B]">
                  {stats.inactiveCount === 0 ? 'None' : 'Off payroll'}
                </span>
                <span className="font-num text-[#64748B]">
                  {stats.unmarkedTodayCount} unmarked
                </span>
              </div>
            </button>

            {/* Card 4: Employees on Leave */}
            <button
              type="button"
              onClick={() => setStatusFilter('OnLeave')}
              className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
                statusFilter === 'OnLeave'
                  ? 'border-[#D97706]/60'
                  : 'border-[#E2E8F0] hover:border-[#D97706]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12.5px] font-medium text-[#64748B]">
                  On Leave
                </span>
                <span className="w-8 h-8 rounded-[7px] bg-[#FFFBEB] text-[#D97706] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
              </div>
              <div
                className={`text-[24px] font-semibold font-num tracking-[-0.02em] mt-2.5 ${
                  stats.onLeaveCount > 0 ? 'text-[#D97706]' : 'text-[#172033]'
                }`}
              >
                {stats.onLeaveCount}
              </div>
              <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
                <span className="text-[#64748B] font-num">
                  {stats.absentTodayCount} absent today
                </span>
                <span className="font-num font-medium text-[#D97706]">
                  {stats.monthLeaveCount}d this mo
                </span>
              </div>
            </button>
          </section>

          {/* Search & Filters Bar */}
          <FilterToolbar ariaLabel="Employee filters">
            <FilterSearch
              value={search}
              onChange={setSearch}
              placeholder="Search ID, name, role, phone..."
              ariaLabel="Search employees"
              className="w-full sm:w-64"
            />

            {/* Smart Department Filter */}
            <div className="relative w-full sm:w-48 shrink-0">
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

            {/* Employment Status Filter */}
            <FilterSelect<StatusFilter>
              value={statusFilter}
              onChange={setStatusFilter}
              ariaLabel="Filter by employment status"
              isActive={statusFilter !== 'All'}
              options={[
                { value: 'All', label: 'All' },
                { value: 'Active', label: 'Active' },
                { value: 'Inactive', label: 'Inactive' },
                { value: 'OnLeave', label: 'On Leave' },
              ]}
            />

            <FilterMeta
              label={`${filtered.length} of ${state.employees.length} shown`}
              onReset={
                search || departmentFilter || statusFilter !== 'All'
                  ? () => {
                      setSearch('');
                      setDepartmentFilter('');
                      setStatusFilter('All');
                    }
                  : undefined
              }
            />
          </FilterToolbar>

          {/* Employee Directory Table */}
          <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                    <th className="py-3 px-4 whitespace-nowrap">Employee ID</th>
                    <th className="py-3 px-3 whitespace-nowrap">Employee</th>
                    <th className="py-3 px-3 whitespace-nowrap">Designation</th>
                    <th className="py-3 px-3 whitespace-nowrap">Department</th>
                    <th className="py-3 px-3 whitespace-nowrap">Contact</th>
                    <th className="py-3 px-3 whitespace-nowrap">Joining Date</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Monthly Salary</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 px-4 text-center text-[#64748B]">
                        <div>No employees match your current search or filter.</div>
                        {(search || departmentFilter || statusFilter !== 'All') && (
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
                      </td>
                    </tr>
                  ) : (
                    filtered.map((emp) => {
                      const loanBal = getEmployeeOutstandingLoan(
                        emp.id,
                        state.employeeLoans
                      );
                      const todayAtt = todayAttendanceByEmp.get(emp.id);
                      const gross = emp.basicSalary + emp.allowances;
                      return (
                        <tr
                          key={emp.id}
                          onClick={() => setDetailEmpId(emp.id)}
                          className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                            {emp.id}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-[7px] bg-[#EEF2FF] text-[#172554] text-[11px] font-semibold flex items-center justify-center shrink-0">
                                {getInitials(emp.name)}
                              </span>
                              <div className="min-w-0">
                                <div className="font-medium text-[#172033]">{emp.name}</div>
                                {loanBal > 0 && (
                                  <div className="text-[11px] font-num text-[#D97706]">
                                    Loan bal: {formatINR(loanBal)}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[#172033] whitespace-nowrap">
                            {emp.designation}
                          </td>
                          <td className="py-3 px-3 text-[#64748B] whitespace-nowrap">
                            {emp.department}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-num text-[#172033]">
                              {emp.phone || '—'}
                            </div>
                            {emp.email && (
                              <div className="text-[11px] text-[#64748B] max-w-[180px] truncate">
                                {emp.email}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 font-num text-[#64748B] whitespace-nowrap">
                            {formatIndianDate(emp.joiningDate, state.settings.dateFormat)}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="font-num font-semibold text-[#172033]">
                              {formatINR(gross)}
                            </div>
                            <div className="text-[11px] font-num text-[#64748B]">
                              {formatCompactINR(emp.basicSalary)} +{' '}
                              {formatCompactINR(emp.allowances)}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {emp.status === 'Active' ? (
                              todayAtt === 'Leave' ? (
                                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#D97706]">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>On Leave</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#16A34A]">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Active</span>
                                </span>
                              )
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#64748B]">
                                <PauseCircle className="w-3.5 h-3.5" />
                                <span>Inactive</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ==================== ADD / EDIT EMPLOYEE MODAL ==================== */}
      {formModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40"
          onClick={() => setFormModalMode(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-lg flex flex-col max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[#172033]">
                  {formModalMode === 'edit' ? 'Edit Employee Profile' : 'Register Employee'}
                </h2>
                <div className="text-[11.5px] text-[#64748B] font-num">
                  {formModalMode === 'edit' && detailEmp
                    ? `${detailEmp.id} · Updates sync automatically with Payroll & Loans`
                    : `Auto ID: ${nextEmployeeId} · Active payroll & attendance sync`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFormModalMode(null)}
                className="text-[#64748B] hover:text-[#172033]"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Group 1: Personal & Contact */}
              <div className="space-y-3">
                <div className="text-[11.5px] font-semibold text-[#172033]">
                  Personal &amp; Contact
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      autoFocus
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setErr('');
                      }}
                      placeholder="e.g., Ramesh Kumar S."
                      className="w-full h-9 px-3 text-[12px] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Phone Number (Optional)
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setErr('');
                      }}
                      placeholder="+91 98..."
                      className="w-full h-9 px-3 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErr('');
                    }}
                    placeholder="staff@company.in"
                    className="w-full h-9 px-3 text-[12px] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {/* Group 2: Employment Role */}
              <div className="pt-3 border-t border-[#F1F5F9] space-y-3">
                <div className="text-[11.5px] font-semibold text-[#172033]">
                  Employment Details
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Designation (Type to search or create) *
                    </label>
                    <TextAutocomplete
                      value={designation}
                      options={designationOptions}
                      onChange={(val) => {
                        setDesignation(val);
                        setErr('');
                      }}
                      placeholder="Type or select designation..."
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Department (Type to search or create)
                    </label>
                    <TextAutocomplete
                      value={department}
                      options={departmentOptions}
                      onChange={setDepartment}
                      placeholder="Type or select department..."
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Joining Date
                    </label>
                    <input
                      type="date"
                      value={joiningDate}
                      onChange={(e) => setJoiningDate(e.target.value)}
                      className="w-full h-9 px-2.5 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Employment Status
                    </label>
                    <div className="grid grid-cols-2 gap-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] p-0.5 h-9">
                      {(['Active', 'Inactive'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatus(st)}
                          className={`text-[11.5px] font-medium rounded-[4px] transition-colors ${
                            status === st
                              ? 'bg-[#172554] text-white'
                              : 'text-[#64748B] hover:text-[#172033]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Group 3: Salary & Payout */}
              <div className="pt-3 border-t border-[#F1F5F9] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-semibold text-[#172033]">
                    Salary &amp; Payout
                  </span>
                  <span className="text-[11.5px] font-num text-[#64748B]">
                    Monthly Gross:{' '}
                    <strong className="text-[#2563EB]">
                      {formatINR(modalGrossPreview)}
                    </strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Basic Salary (₹) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={basicSalary}
                      onChange={(e) => {
                        setBasicSalary(e.target.value);
                        setErr('');
                      }}
                      placeholder="15000"
                      className="w-full h-9 px-3 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Allowances (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={allowances}
                      onChange={(e) => setAllowances(e.target.value)}
                      placeholder="0"
                      className="w-full h-9 px-3 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      Bank A/C (Optional)
                    </label>
                    <input
                      type="text"
                      value={bankAccount}
                      onChange={(e) => setBankAccount(e.target.value)}
                      placeholder="KVB ****1234"
                      className="w-full h-9 px-3 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>
              </div>

              {err && <p className="text-[12px] text-[#DC2626]">{err}</p>}

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormModalMode(null)}
                  className="h-9 px-4 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded-[6px] hover:text-[#172033]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px] inline-flex items-center gap-1.5"
                >
                  <WalletCards className="w-3.5 h-3.5" />
                  <span>
                    {formModalMode === 'edit' ? 'Save & Sync Payroll' : 'Register Employee'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
