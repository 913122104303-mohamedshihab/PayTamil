import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  Search,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { AppState, AttendanceStatus, Employee } from '../types/paytamil';
import {
  formatDateISO,
  formatIndianDate,
  formatMonthLabel,
  getCurrentMonthISO,
  getMonthAttendanceSummary,
  getTodayISO,
} from '../utils/accounting';
import { TextAutocomplete } from './TextAutocomplete';
import {
  FILTER_AUTOCOMPLETE_CLASS,
  FilterMeta,
  FilterSearch,
  FilterSelect,
  FilterToolbar,
} from './FilterToolbar';

interface AttendanceViewProps {
  state: AppState;
  onSetAttendance: (employeeId: string, date: string, status: AttendanceStatus) => void;
  onMarkAllPresent: (date: string) => void;
  onQuickCreateEmployee: (payload: {
    name: string;
    phone: string;
    designation: string;
    basicSalary: number;
    allowances: number;
  }) => Employee;
}

interface ShiftTiming {
  checkIn: string; // HH:mm
  checkOut: string; // HH:mm
}

type DailyStatusFilter = 'All' | 'Unmarked' | AttendanceStatus;
type MonthlyFilter = 'All' | 'Missing';

const TIMING_STORAGE_KEY = 'paytamil_attendance_timings_v1';

const STATUS_OPTIONS: {
  value: AttendanceStatus;
  short: string;
  code: string;
  activeClass: string;
  cellClass: string;
  textClass: string;
}[] = [
  {
    value: 'Present',
    short: 'Present',
    code: 'P',
    activeClass: 'bg-[#16A34A] text-white border-[#16A34A]',
    cellClass: 'bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0] hover:bg-[#DCFCE7]',
    textClass: 'text-[#16A34A]',
  },
  {
    value: 'Half-day',
    short: 'Half-day',
    code: 'H',
    activeClass: 'bg-[#D97706] text-white border-[#D97706]',
    cellClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] hover:bg-[#FEF3C7]',
    textClass: 'text-[#D97706]',
  },
  {
    value: 'Leave',
    short: 'Leave',
    code: 'L',
    activeClass: 'bg-[#2563EB] text-white border-[#2563EB]',
    cellClass: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] hover:bg-[#DBEAFE]',
    textClass: 'text-[#2563EB]',
  },
  {
    value: 'Absent',
    short: 'Absent',
    code: 'A',
    activeClass: 'bg-[#DC2626] text-white border-[#DC2626]',
    cellClass: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] hover:bg-[#FEE2E2]',
    textClass: 'text-[#DC2626]',
  },
];

const DEFAULT_SHIFT_BY_STATUS: Partial<Record<AttendanceStatus, ShiftTiming>> = {
  Present: { checkIn: '09:00', checkOut: '18:00' },
  'Half-day': { checkIn: '09:00', checkOut: '13:30' },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return h * 60 + m;
}

function formatTime12h(hhmm: string): string {
  const mins = toMinutes(hhmm);
  if (mins < 0) return '—';
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

function calcWorkingDuration(checkIn: string, checkOut: string): string {
  const start = toMinutes(checkIn);
  const end = toMinutes(checkOut);
  if (start < 0 || end <= start) return '—';
  const diff = end - start;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

function shiftDateISO(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return getTodayISO();
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateISO(dt);
}

function shiftMonthISO(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return getCurrentMonthISO();
  const dt = new Date(y, m - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function getWeekdayShort(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short' });
}

function getWeekdayInitial(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'narrow' });
}

function isSundayISO(isoDate: string): boolean {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return false;
  return new Date(y, m - 1, d).getDay() === 0;
}

function getDaysInMonthList(ym: string): string[] {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return [];
  const total = new Date(y, m, 0).getDate();
  const out: string[] = [];
  for (let day = 1; day <= total; day++) {
    out.push(`${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  }
  return out;
}

function loadSavedTimings(): Record<string, ShiftTiming> {
  try {
    const raw = localStorage.getItem(TIMING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed;
    return {};
  } catch {
    return {};
  }
}

export function AttendanceView({
  state,
  onSetAttendance,
  onMarkAllPresent,
  onQuickCreateEmployee,
}: AttendanceViewProps) {
  const todayISO = getTodayISO();
  const currentMonthISO = getCurrentMonthISO();

  const [viewMode, setViewMode] = useState<'daily' | 'monthly'>('daily');
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO);

  // Filters
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [dailyStatusFilter, setDailyStatusFilter] = useState<DailyStatusFilter>('All');
  const [monthlyFilter, setMonthlyFilter] = useState<MonthlyFilter>('All');

  // Shift check-in/out timings (persisted cleanly without altering AppState schema)
  const [timingsMap, setTimingsMap] = useState<Record<string, ShiftTiming>>(() =>
    loadSavedTimings()
  );
  useEffect(() => {
    try {
      localStorage.setItem(TIMING_STORAGE_KEY, JSON.stringify(timingsMap));
    } catch {
      // Ignore storage quota errors
    }
  }, [timingsMap]);

  // Inline / modal shift time editor
  const [editingTimeTarget, setEditingTimeTarget] = useState<{
    employee: Employee;
    date: string;
    status: AttendanceStatus;
  } | null>(null);
  const [timeInInput, setTimeInInput] = useState('09:00');
  const [timeOutInput, setTimeOutInput] = useState('18:00');
  const [timeErr, setTimeErr] = useState('');

  // Monthly cell quick edit modal
  const [cellModal, setCellModal] = useState<{
    employee: Employee;
    date: string;
  } | null>(null);

  // Confirmation modal for bulk actions
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);

  // Employee Attendance Details modal
  const [historyEmpId, setHistoryEmpId] = useState<string | null>(null);
  const [detailShowMissing, setDetailShowMissing] = useState(true);
  const [detailAddDate, setDetailAddDate] = useState(todayISO);
  const [detailValidationMsg, setDetailValidationMsg] = useState('');

  // Quick Add Employee modal
  const [quickEmpOpen, setQuickEmpOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newSalary, setNewSalary] = useState('15000');
  const [quickErr, setQuickErr] = useState('');

  const isFutureSelectedDate = selectedDate > todayISO;
  const isSundaySelectedDate = isSundayISO(selectedDate);

  const activeEmployees = useMemo(
    () => state.employees.filter((e) => e.status === 'Active'),
    [state.employees]
  );

  const departmentFilterOptions = useMemo(() => {
    return Array.from(
      new Set(activeEmployees.map((e) => e.department.trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [activeEmployees]);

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

  // Lookup map `${employeeId}_${date}` -> AttendanceStatus
  const attendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    state.attendance.forEach((rec) => {
      map.set(`${rec.employeeId}_${rec.date}`, rec.status);
    });
    return map;
  }, [state.attendance]);

  const getShiftTiming = (
    employeeId: string,
    date: string,
    status?: AttendanceStatus
  ): ShiftTiming | null => {
    if (status !== 'Present' && status !== 'Half-day') return null;
    const saved = timingsMap[`${employeeId}_${date}`];
    if (saved && toMinutes(saved.checkOut) > toMinutes(saved.checkIn)) {
      return saved;
    }
    return DEFAULT_SHIFT_BY_STATUS[status] ?? null;
  };

  // Daily summary counts for selectedDate
  const dailyCounts = useMemo(() => {
    let present = 0;
    let half = 0;
    let leave = 0;
    let absent = 0;
    let unmarked = 0;

    activeEmployees.forEach((e) => {
      const s = attendanceMap.get(`${e.id}_${selectedDate}`);
      if (s === 'Present') present++;
      else if (s === 'Half-day') half++;
      else if (s === 'Leave') leave++;
      else if (s === 'Absent') absent++;
      else unmarked++;
    });

    const marked = present + half + leave + absent;
    const attendanceRate =
      activeEmployees.length > 0
        ? Math.round(((present + half * 0.5) / activeEmployees.length) * 100)
        : 0;

    return {
      total: activeEmployees.length,
      present,
      half,
      leave,
      absent,
      unmarked,
      marked,
      attendanceRate,
    };
  }, [activeEmployees, attendanceMap, selectedDate]);

  // Selected month day list & working day expectations
  const monthDays = useMemo(() => getDaysInMonthList(selectedMonth), [selectedMonth]);

  const monthTotals = useMemo(() => {
    let present = 0;
    let half = 0;
    let leave = 0;
    let absent = 0;
    activeEmployees.forEach((emp) => {
      const s = getMonthAttendanceSummary(emp.id, selectedMonth, state.attendance);
      present += s.present;
      half += s.halfDay;
      leave += s.leave;
      absent += s.absent;
    });
    return { present, half, leave, absent };
  }, [activeEmployees, selectedMonth, state.attendance]);

  const getMissingDatesForEmployeeInMonth = (emp: Employee, ym: string): string[] => {
    const days = getDaysInMonthList(ym);
    return days.filter((d) => {
      if (d > todayISO) return false;
      if (emp.joiningDate && d < emp.joiningDate) return false;
      if (isSundayISO(d)) return false;
      return !attendanceMap.has(`${emp.id}_${d}`);
    });
  };

  // Filtered employees for both Daily and Monthly views
  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    const deptQ = departmentFilter.trim().toLowerCase();

    return activeEmployees.filter((emp) => {
      if (deptQ && !emp.department.toLowerCase().includes(deptQ)) return false;

      if (q) {
        const hit =
          emp.id.toLowerCase().includes(q) ||
          emp.name.toLowerCase().includes(q) ||
          emp.designation.toLowerCase().includes(q) ||
          emp.department.toLowerCase().includes(q) ||
          emp.phone.toLowerCase().includes(q);
        if (!hit) return false;
      }

      if (viewMode === 'daily') {
        const status = attendanceMap.get(`${emp.id}_${selectedDate}`);
        if (dailyStatusFilter === 'Unmarked' && status !== undefined) return false;
        if (
          dailyStatusFilter !== 'All' &&
          dailyStatusFilter !== 'Unmarked' &&
          status !== dailyStatusFilter
        ) {
          return false;
        }
      } else if (monthlyFilter === 'Missing') {
        const missing = getMissingDatesForEmployeeInMonth(emp, selectedMonth);
        if (missing.length === 0) return false;
      }

      return true;
    });
  }, [
    activeEmployees,
    search,
    departmentFilter,
    viewMode,
    dailyStatusFilter,
    monthlyFilter,
    attendanceMap,
    selectedDate,
    selectedMonth,
    todayISO,
  ]);

  const historyEmp = historyEmpId
    ? state.employees.find((e) => e.id === historyEmpId) ?? null
    : null;

  const historyEmpData = useMemo(() => {
    if (!historyEmp) return null;
    const summary = getMonthAttendanceSummary(historyEmp.id, selectedMonth, state.attendance);
    const payableDays = summary.present + summary.leave + summary.halfDay * 0.5;
    const missingDates = getMissingDatesForEmployeeInMonth(historyEmp, selectedMonth);

    const rows: { date: string; status?: AttendanceStatus; isMissing: boolean }[] = [];
    const days = getDaysInMonthList(selectedMonth);
    for (let i = days.length - 1; i >= 0; i--) {
      const d = days[i];
      if (d > todayISO) continue;
      if (historyEmp.joiningDate && d < historyEmp.joiningDate) continue;
      const st = attendanceMap.get(`${historyEmp.id}_${d}`);
      const isMissing = !st && !isSundayISO(d);
      if (st) {
        rows.push({ date: d, status: st, isMissing: false });
      } else if (detailShowMissing && isMissing) {
        rows.push({ date: d, status: undefined, isMissing: true });
      }
    }

    return {
      summary,
      payableDays,
      missingDates,
      rows,
    };
  }, [
    historyEmp,
    selectedMonth,
    state.attendance,
    attendanceMap,
    todayISO,
    detailShowMissing,
  ]);

  const handleDailyDateChange = (nextDate: string) => {
    if (!nextDate) return;
    setSelectedDate(nextDate);
    setSelectedMonth(nextDate.slice(0, 7));
  };

  const handleMonthChange = (nextMonth: string) => {
    if (!nextMonth) return;
    setSelectedMonth(nextMonth);
  };

  const handleSafeSetAttendance = (
    employeeId: string,
    date: string,
    status: AttendanceStatus
  ) => {
    if (date > todayISO) return;
    onSetAttendance(employeeId, date, status);
    // Apply sensible default timing if switching into Present or Half-day without custom timing
    const key = `${employeeId}_${date}`;
    if ((status === 'Present' || status === 'Half-day') && !timingsMap[key]) {
      const def = DEFAULT_SHIFT_BY_STATUS[status];
      if (def) {
        setTimingsMap((prev) => ({ ...prev, [key]: def }));
      }
    }
  };

  const openTimingEditor = (
    employee: Employee,
    date: string,
    status: AttendanceStatus
  ) => {
    const existing = getShiftTiming(employee.id, date, status) ?? {
      checkIn: '09:00',
      checkOut: status === 'Half-day' ? '13:30' : '18:00',
    };
    setTimeInInput(existing.checkIn);
    setTimeOutInput(existing.checkOut);
    setTimeErr('');
    setEditingTimeTarget({ employee, date, status });
  };

  const handleSaveTiming = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTimeTarget) return;
    const start = toMinutes(timeInInput);
    const end = toMinutes(timeOutInput);
    if (start < 0 || end < 0) {
      setTimeErr('Enter valid check-in and check-out times.');
      return;
    }
    if (end <= start) {
      setTimeErr('Check-out time must be after check-in time.');
      return;
    }
    const key = `${editingTimeTarget.employee.id}_${editingTimeTarget.date}`;
    setTimingsMap((prev) => ({
      ...prev,
      [key]: { checkIn: timeInInput, checkOut: timeOutInput },
    }));
    setEditingTimeTarget(null);
    setTimeErr('');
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
      setQuickErr('Enter a valid monthly basic salary.');
      return;
    }
    const created = onQuickCreateEmployee({
      name: trimmedName,
      phone: newPhone.trim(),
      designation: newRole.trim() || 'Staff Associate',
      basicSalary: sal,
      allowances: 0,
    });
    if (!isFutureSelectedDate) {
      handleSafeSetAttendance(created.id, selectedDate, 'Present');
    }
    setQuickEmpOpen(false);
    setNewName('');
    setNewRole('');
    setNewPhone('');
    setQuickErr('');
  };

  const openEmployeeDetails = (emp: Employee, targetMonth?: string) => {
    const ym = targetMonth || (viewMode === 'daily' ? selectedDate.slice(0, 7) : selectedMonth);
    setSelectedMonth(ym);
    setDetailAddDate(ym === currentMonthISO ? todayISO : `${ym}-01`);
    setDetailValidationMsg('');
    setHistoryEmpId(emp.id);
  };

  const activeFilterCount =
    (search ? 1 : 0) +
    (departmentFilter ? 1 : 0) +
    (viewMode === 'daily'
      ? dailyStatusFilter !== 'All'
        ? 1
        : 0
      : monthlyFilter !== 'All'
      ? 1
      : 0);

  return (
    <div className="space-y-4">
      {/* ==================== HEADER STRIP ==================== */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-0.5">
          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#172033]">
            Attendance
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#64748B]">
            <span>{state.settings.businessName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-num">
              {state.settings.workingDaysPerMonth} working days/mo
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented View Toggle */}
          <div
            className="inline-flex items-center bg-white border border-[#E2E8F0] rounded-[8px] p-1 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            role="tablist"
            aria-label="Attendance view mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'daily'}
              onClick={() => setViewMode('daily')}
              className={`h-7 px-3 text-[12px] font-medium rounded-[6px] transition-colors whitespace-nowrap ${
                viewMode === 'daily'
                  ? 'bg-[#172554] text-white'
                  : 'text-[#64748B] hover:text-[#172033]'
              }`}
            >
              Daily Log
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'monthly'}
              onClick={() => {
                setSelectedMonth(selectedDate.slice(0, 7));
                setViewMode('monthly');
              }}
              className={`h-7 px-3 text-[12px] font-medium rounded-[6px] transition-colors whitespace-nowrap ${
                viewMode === 'monthly'
                  ? 'bg-[#172554] text-white'
                  : 'text-[#64748B] hover:text-[#172033]'
              }`}
            >
              Monthly Matrix
            </button>
          </div>

          <button
            type="button"
            onClick={() => setQuickEmpOpen(true)}
            className="h-9 px-3.5 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#64748B]" />
            <span>Quick Add Employee</span>
          </button>

          {viewMode === 'daily' && (
            <button
              type="button"
              disabled={
                isFutureSelectedDate ||
                activeEmployees.length === 0 ||
                dailyCounts.present === activeEmployees.length
              }
              onClick={() => setConfirmBulkOpen(true)}
              className="h-9 px-3.5 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#94A3B8] disabled:cursor-not-allowed rounded-[7px] shadow-[0_1px_2px_rgba(37,99,235,0.2)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark All Present</span>
            </button>
          )}
        </div>
      </section>

      {/* ==================== 4 OVERVIEW KPI CARDS ==================== */}
      <section
        aria-label="Attendance overview"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {/* Card 1: Total Employees */}
        <button
          type="button"
          onClick={() => {
            setViewMode('daily');
            setDailyStatusFilter('All');
          }}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            viewMode === 'daily' && dailyStatusFilter === 'All'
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
            {dailyCounts.total}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {dailyCounts.marked} marked
            </span>
            <span
              className={`font-num font-medium ${
                dailyCounts.unmarked > 0 ? 'text-[#D97706]' : 'text-[#16A34A]'
              }`}
            >
              {dailyCounts.unmarked > 0 ? `${dailyCounts.unmarked} unmarked` : 'Complete'}
            </span>
          </div>
        </button>

        {/* Card 2: Present Today */}
        <button
          type="button"
          onClick={() => {
            setViewMode('daily');
            setDailyStatusFilter('Present');
          }}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            viewMode === 'daily' && dailyStatusFilter === 'Present'
              ? 'border-[#16A34A]/50'
              : 'border-[#E2E8F0] hover:border-[#16A34A]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              {selectedDate === todayISO
                ? 'Present Today'
                : `Present (${formatIndianDate(selectedDate, state.settings.dateFormat).slice(0, 6)})`}
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#ECFDF5] text-[#16A34A] flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#16A34A] mt-2.5">
            {dailyCounts.present}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num">
              {dailyCounts.half} half-day
            </span>
            <span className="font-num font-medium text-[#16A34A]">
              {dailyCounts.attendanceRate}%
            </span>
          </div>
        </button>

        {/* Card 3: Absent Today */}
        <button
          type="button"
          onClick={() => {
            setViewMode('daily');
            setDailyStatusFilter('Absent');
          }}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            viewMode === 'daily' && dailyStatusFilter === 'Absent'
              ? 'border-[#DC2626]/50'
              : 'border-[#E2E8F0] hover:border-[#DC2626]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              {selectedDate === todayISO
                ? 'Absent Today'
                : `Absent (${formatIndianDate(selectedDate, state.settings.dateFormat).slice(0, 6)})`}
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
              <UserX className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`text-[24px] font-semibold font-num tracking-[-0.02em] mt-2.5 ${
              dailyCounts.absent > 0 ? 'text-[#DC2626]' : 'text-[#172033]'
            }`}
          >
            {dailyCounts.absent}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B]">This month</span>
            <span className="font-num font-medium text-[#64748B]">
              {monthTotals.absent}d
            </span>
          </div>
        </button>

        {/* Card 4: On Leave Today */}
        <button
          type="button"
          onClick={() => {
            setViewMode('daily');
            setDailyStatusFilter('Leave');
          }}
          className={`bg-white rounded-[10px] border p-4 text-left transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between ${
            viewMode === 'daily' && dailyStatusFilter === 'Leave'
              ? 'border-[#D97706]/55'
              : 'border-[#E2E8F0] hover:border-[#D97706]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              {selectedDate === todayISO
                ? 'On Leave Today'
                : `On Leave (${formatIndianDate(selectedDate, state.settings.dateFormat).slice(0, 6)})`}
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#FFFBEB] text-[#D97706] flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`text-[24px] font-semibold font-num tracking-[-0.02em] mt-2.5 ${
              dailyCounts.leave > 0 ? 'text-[#D97706]' : 'text-[#172033]'
            }`}
          >
            {dailyCounts.leave}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B]">This month</span>
            <span className="font-num font-medium text-[#D97706]">
              {monthTotals.leave}d
            </span>
          </div>
        </button>
      </section>

      {/* ==================== DATE SELECTOR & SMART FILTERS BAR ==================== */}
      <FilterToolbar ariaLabel="Attendance filters">
        {/* Date or Month Selector */}
        {viewMode === 'daily' ? (
          <>
            <div className="inline-flex items-center bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-[6px] h-8 px-0.5 shrink-0">
              <button
                type="button"
                onClick={() => handleDailyDateChange(shiftDateISO(selectedDate, -1))}
                className="h-7 w-7 flex items-center justify-center text-[#64748B] hover:text-[#172033] rounded-[4px] hover:bg-[#F8FAFC] transition-colors"
                aria-label="Previous day"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="date"
                max={todayISO}
                value={selectedDate}
                onChange={(e) => handleDailyDateChange(e.target.value)}
                aria-label="Attendance date"
                className="h-7 px-1.5 text-[11.5px] font-num font-medium bg-transparent text-[#172033] focus:outline-none"
              />
              <button
                type="button"
                disabled={selectedDate >= todayISO}
                onClick={() => handleDailyDateChange(shiftDateISO(selectedDate, 1))}
                className="h-7 w-7 flex items-center justify-center text-[#64748B] hover:text-[#172033] disabled:opacity-40 disabled:cursor-not-allowed rounded-[4px] hover:bg-[#F8FAFC] transition-colors"
                aria-label="Next day"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {selectedDate !== todayISO && (
              <button
                type="button"
                onClick={() => handleDailyDateChange(todayISO)}
                className="h-8 px-2.5 text-[11.5px] font-medium text-[#2563EB] bg-white border border-[#2563EB]/30 hover:bg-[#EFF6FF] rounded-[6px] transition-colors whitespace-nowrap shrink-0"
              >
                Today
              </button>
            )}

            <span className="text-[11.5px] text-[#64748B] font-medium whitespace-nowrap">
              {getWeekdayShort(selectedDate)}
              {isSundaySelectedDate ? ' · Weekly Off' : ''}
            </span>
          </>
        ) : (
          <>
            <div className="inline-flex items-center bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-[6px] h-8 px-0.5 shrink-0">
              <button
                type="button"
                onClick={() => handleMonthChange(shiftMonthISO(selectedMonth, -1))}
                className="h-7 w-7 flex items-center justify-center text-[#64748B] hover:text-[#172033] rounded-[4px] hover:bg-[#F8FAFC] transition-colors"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="month"
                max={currentMonthISO}
                value={selectedMonth}
                onChange={(e) => handleMonthChange(e.target.value)}
                aria-label="Attendance month"
                className="h-7 px-1.5 text-[11.5px] font-num font-medium bg-transparent text-[#172033] focus:outline-none"
              />
              <button
                type="button"
                disabled={selectedMonth >= currentMonthISO}
                onClick={() => handleMonthChange(shiftMonthISO(selectedMonth, 1))}
                className="h-7 w-7 flex items-center justify-center text-[#64748B] hover:text-[#172033] disabled:opacity-40 disabled:cursor-not-allowed rounded-[4px] hover:bg-[#F8FAFC] transition-colors"
                aria-label="Next month"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {selectedMonth !== currentMonthISO && (
              <button
                type="button"
                onClick={() => handleMonthChange(currentMonthISO)}
                className="h-8 px-2.5 text-[11.5px] font-medium text-[#2563EB] bg-white border border-[#2563EB]/30 hover:bg-[#EFF6FF] rounded-[6px] transition-colors whitespace-nowrap shrink-0"
              >
                Current Month
              </button>
            )}
          </>
        )}

        <FilterSearch
          value={search}
          onChange={setSearch}
          placeholder="Search ID, name, role..."
          ariaLabel="Search active employees"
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

        {viewMode === 'daily' ? (
          <FilterSelect<DailyStatusFilter>
            value={dailyStatusFilter}
            onChange={setDailyStatusFilter}
            ariaLabel="Filter daily attendance status"
            isActive={dailyStatusFilter !== 'All'}
            options={[
              { value: 'All', label: `All (${dailyCounts.total})` },
              { value: 'Unmarked', label: `Unmarked (${dailyCounts.unmarked})` },
              { value: 'Present', label: `Present (${dailyCounts.present})` },
              { value: 'Half-day', label: `Half-day (${dailyCounts.half})` },
              { value: 'Leave', label: `Leave (${dailyCounts.leave})` },
              { value: 'Absent', label: `Absent (${dailyCounts.absent})` },
            ]}
          />
        ) : (
          <FilterSelect<MonthlyFilter>
            value={monthlyFilter}
            onChange={setMonthlyFilter}
            ariaLabel="Filter monthly attendance matrix"
            isActive={monthlyFilter !== 'All'}
            options={[
              { value: 'All', label: 'All Active Staff' },
              { value: 'Missing', label: 'Has Missing Working Days' },
            ]}
          />
        )}

        <FilterMeta
          label={`${filteredEmployees.length} of ${activeEmployees.length} shown`}
          onReset={
            activeFilterCount > 0
              ? () => {
                  setSearch('');
                  setDepartmentFilter('');
                  setDailyStatusFilter('All');
                  setMonthlyFilter('All');
                }
              : undefined
          }
        />
      </FilterToolbar>

      {/* Future date or Unmarked attention notices in Daily view */}
      {viewMode === 'daily' && isFutureSelectedDate && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-[10px] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#B91C1C]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Future dates cannot be marked in advance. Switch to today or an earlier working
              date to record attendance.
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleDailyDateChange(todayISO)}
            className="text-[12px] font-medium text-[#DC2626] underline whitespace-nowrap"
          >
            Jump to Today
          </button>
        </div>
      )}

      {viewMode === 'daily' &&
        !isFutureSelectedDate &&
        !isSundaySelectedDate &&
        dailyCounts.unmarked > 0 && (
          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-[10px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[#92400E]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
              <span>
                <strong className="font-num">{dailyCounts.unmarked}</strong> active{' '}
                {dailyCounts.unmarked === 1 ? 'employee is' : 'employees are'} unmarked for{' '}
                <strong className="font-num">
                  {formatIndianDate(selectedDate, state.settings.dateFormat)}
                </strong>
                . Unmarked days are not counted as Present in Payroll.
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {dailyStatusFilter !== 'Unmarked' && (
                <button
                  type="button"
                  onClick={() => setDailyStatusFilter('Unmarked')}
                  className="text-[12px] font-medium text-[#B45309] hover:underline whitespace-nowrap"
                >
                  Filter Unmarked
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmBulkOpen(true)}
                className="text-[12px] font-semibold text-[#172554] hover:underline whitespace-nowrap"
              >
                Mark All Present
              </button>
            </div>
          </div>
        )}

      {/* ==================== DAILY ATTENDANCE LIST ==================== */}
      {viewMode === 'daily' ? (
        <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-3 px-4 whitespace-nowrap">Emp ID</th>
                  <th className="py-3 px-3 whitespace-nowrap">Employee</th>
                  <th className="py-3 px-3 whitespace-nowrap">Department</th>
                  <th className="py-3 px-3 whitespace-nowrap">Attendance Status</th>
                  <th className="py-3 px-3 whitespace-nowrap">Check-In</th>
                  <th className="py-3 px-3 whitespace-nowrap">Check-Out</th>
                  <th className="py-3 px-3 whitespace-nowrap">Working Hours</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Month Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
                {filteredEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 px-4 text-center text-[#64748B]">
                      <div>No active employees match your current filter.</div>
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch('');
                            setDepartmentFilter('');
                            setDailyStatusFilter('All');
                          }}
                          className="mt-2 text-[12px] font-medium text-[#2563EB] hover:underline"
                        >
                          Reset Filters
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((emp) => {
                    const current = attendanceMap.get(`${emp.id}_${selectedDate}`);
                    const timing = getShiftTiming(emp.id, selectedDate, current);
                    const monthSum = getMonthAttendanceSummary(
                      emp.id,
                      selectedDate.slice(0, 7),
                      state.attendance
                    );
                    const isUnmarked = !current;
                    return (
                      <tr
                        key={emp.id}
                        onClick={() =>
                          openEmployeeDetails(emp, selectedDate.slice(0, 7))
                        }
                        className={`transition-colors cursor-pointer ${
                          isUnmarked && !isSundaySelectedDate && !isFutureSelectedDate
                            ? 'bg-[#FFFBEB]/40 hover:bg-[#FFFBEB]/70'
                            : 'hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <td className="py-3 px-4 font-num font-medium text-[#2563EB] whitespace-nowrap">
                          {emp.id}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              openEmployeeDetails(emp, selectedDate.slice(0, 7))
                            }
                            className="flex items-center gap-2.5 text-left group"
                          >
                            <span className="w-8 h-8 rounded-[7px] bg-[#EEF2FF] text-[#172554] text-[11px] font-semibold flex items-center justify-center shrink-0">
                              {getInitials(emp.name)}
                            </span>
                            <div className="min-w-0">
                              <div className="font-medium text-[#172033] group-hover:text-[#2563EB] transition-colors">
                                {emp.name}
                              </div>
                              <div className="text-[11px] text-[#64748B]">
                                {emp.designation}
                              </div>
                            </div>
                          </button>
                        </td>
                        <td className="py-3 px-3 text-[#64748B] whitespace-nowrap">
                          {emp.department}
                        </td>
                        <td
                          className="py-3 px-3 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-2">
                            <div className="inline-flex items-center gap-1">
                              {STATUS_OPTIONS.map((opt) => {
                                const active = current === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    disabled={isFutureSelectedDate}
                                    onClick={() =>
                                      handleSafeSetAttendance(
                                        emp.id,
                                        selectedDate,
                                        opt.value
                                      )
                                    }
                                    className={`h-7 px-2.5 text-[11px] font-medium rounded-[6px] border transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                                      active
                                        ? opt.activeClass
                                        : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#172033] hover:border-[#CBD5E1]'
                                    }`}
                                  >
                                    {opt.short}
                                  </button>
                                );
                              })}
                            </div>
                            {isUnmarked && (
                              <span className="text-[11px] font-medium text-[#D97706]">
                                Unmarked
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-num text-[#172033] whitespace-nowrap">
                          {timing ? formatTime12h(timing.checkIn) : '—'}
                        </td>
                        <td className="py-3 px-3 font-num text-[#172033] whitespace-nowrap">
                          {timing ? formatTime12h(timing.checkOut) : '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {timing && current ? (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="font-num font-medium text-[#172033]">
                                {calcWorkingDuration(timing.checkIn, timing.checkOut)}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openTimingEditor(emp, selectedDate, current);
                                }}
                                title="Edit check-in & check-out times"
                                aria-label={`Edit shift timing for ${emp.name}`}
                                className="p-1 text-[#64748B] hover:text-[#2563EB] rounded-[4px] hover:bg-[#EFF6FF] transition-colors"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="font-num text-[#94A3B8]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              openEmployeeDetails(emp, selectedDate.slice(0, 7))
                            }
                            className="text-[11.5px] font-num font-medium text-[#2563EB] hover:underline"
                          >
                            P:{monthSum.present} H:{monthSum.halfDay} L:{monthSum.leave} A:
                            {monthSum.absent}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* ==================== MONTHLY ATTENDANCE MATRIX ==================== */
        <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[10.5px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4 whitespace-nowrap sticky left-0 z-20 bg-[#F8FAFC] border-r border-[#E2E8F0] min-w-[190px]">
                    Employee
                  </th>
                  {monthDays.map((iso) => {
                    const dayNum = iso.slice(8, 10);
                    const isSun = isSundayISO(iso);
                    const isToday = iso === todayISO;
                    return (
                      <th
                        key={iso}
                        className={`py-2 px-1 text-center font-num min-w-[30px] ${
                          isToday
                            ? 'bg-[#EFF6FF] text-[#2563EB]'
                            : isSun
                            ? 'bg-[#F1F5F9] text-[#94A3B8]'
                            : ''
                        }`}
                        title={formatIndianDate(iso, state.settings.dateFormat)}
                      >
                        <div className="leading-none">{dayNum}</div>
                        <div className="text-[9px] font-normal mt-0.5 leading-none">
                          {getWeekdayInitial(iso)}
                        </div>
                      </th>
                    );
                  })}
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap border-l border-[#E2E8F0]">
                    P
                  </th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">H</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">L</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">A</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">Missing</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12px]">
                {filteredEmployees.length === 0 ? (
                  <tr>
                    <td
                      colSpan={monthDays.length + 7}
                      className="py-12 px-4 text-center text-[#64748B]"
                    >
                      <div>No active employees match your current filter.</div>
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch('');
                            setDepartmentFilter('');
                            setMonthlyFilter('All');
                          }}
                          className="mt-2 text-[12px] font-medium text-[#2563EB] hover:underline"
                        >
                          Reset Filters
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((emp) => {
                    const sum = getMonthAttendanceSummary(
                      emp.id,
                      selectedMonth,
                      state.attendance
                    );
                    const payableDays = sum.present + sum.leave + sum.halfDay * 0.5;
                    const missingDates = getMissingDatesForEmployeeInMonth(
                      emp,
                      selectedMonth
                    );
                    const missingSet = new Set(missingDates);

                    return (
                      <tr
                        key={emp.id}
                        onClick={() => openEmployeeDetails(emp, selectedMonth)}
                        className="hover:bg-[#F8FAFC] cursor-pointer transition-colors group"
                      >
                        <td className="py-2.5 px-4 sticky left-0 z-10 bg-white group-hover:bg-[#F8FAFC] border-r border-[#F1F5F9] whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEmployeeDetails(emp, selectedMonth)}
                            className="flex items-center gap-2 text-left"
                          >
                            <span className="w-7 h-7 rounded-[6px] bg-[#EEF2FF] text-[#172554] text-[10.5px] font-semibold flex items-center justify-center shrink-0">
                              {getInitials(emp.name)}
                            </span>
                            <div className="min-w-0">
                              <div className="font-medium text-[#172033] hover:text-[#2563EB] truncate max-w-[130px]">
                                {emp.name}
                              </div>
                              <div className="text-[10.5px] font-num text-[#64748B]">
                                {emp.id} · {emp.department}
                              </div>
                            </div>
                          </button>
                        </td>

                        {monthDays.map((iso) => {
                          const st = attendanceMap.get(`${emp.id}_${iso}`);
                          const isFuture = iso > todayISO;
                          const isBeforeJoin = Boolean(
                            emp.joiningDate && iso < emp.joiningDate
                          );
                          const isSun = isSundayISO(iso);
                          const isMissing = missingSet.has(iso);
                          const opt = st
                            ? STATUS_OPTIONS.find((o) => o.value === st)
                            : undefined;

                          if (isFuture || isBeforeJoin) {
                            return (
                              <td
                                key={iso}
                                className={`p-1 text-center ${
                                  isSun ? 'bg-[#F8FAFC]' : ''
                                }`}
                              >
                                <span className="inline-flex w-6 h-6 items-center justify-center text-[10px] font-num text-[#CBD5E1]">
                                  ·
                                </span>
                              </td>
                            );
                          }

                          return (
                            <td
                              key={iso}
                              className={`p-1 text-center ${
                                iso === todayISO
                                  ? 'bg-[#EFF6FF]/60'
                                  : isSun
                                  ? 'bg-[#F8FAFC]'
                                  : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCellModal({ employee: emp, date: iso });
                                }}
                                title={`${emp.name} · ${formatIndianDate(
                                  iso,
                                  state.settings.dateFormat
                                )} (${st ?? (isSun ? 'Weekly Off' : 'Unmarked')})`}
                                className={`w-6 h-6 rounded-[4px] border text-[10px] font-num font-semibold inline-flex items-center justify-center transition-colors ${
                                  opt
                                    ? opt.cellClass
                                    : isMissing
                                    ? 'bg-[#FFFBEB]/70 border-dashed border-[#F59E0B]/70 text-[#D97706] hover:bg-[#FEF3C7]'
                                    : 'bg-transparent border-transparent text-[#94A3B8] hover:border-[#CBD5E1] hover:bg-white'
                                }`}
                              >
                                {opt ? opt.code : isSun ? 'S' : '—'}
                              </button>
                            </td>
                          );
                        })}

                        <td className="py-2.5 px-2.5 text-right font-num font-medium text-[#16A34A] border-l border-[#F1F5F9]">
                          {sum.present}
                        </td>
                        <td className="py-2.5 px-2 text-right font-num text-[#D97706]">
                          {sum.halfDay}
                        </td>
                        <td className="py-2.5 px-2 text-right font-num text-[#2563EB]">
                          {sum.leave}
                        </td>
                        <td className="py-2.5 px-2 text-right font-num text-[#DC2626]">
                          {sum.absent}
                        </td>
                        <td className="py-2.5 px-2 text-right font-num">
                          <span
                            className={
                              missingDates.length > 0
                                ? 'text-[#D97706] font-semibold'
                                : 'text-[#94A3B8]'
                            }
                          >
                            {missingDates.length}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-semibold text-[#172033]">
                          <button
                            type="button"
                            onClick={() => openEmployeeDetails(emp, selectedMonth)}
                            className="hover:text-[#2563EB] hover:underline"
                          >
                            {payableDays}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ==================== BULK MARK ALL PRESENT CONFIRMATION MODAL ==================== */}
      {confirmBulkOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40"
          onClick={() => setConfirmBulkOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCheck className="w-4 h-4 text-[#2563EB]" />
                <h3 className="text-[15px] font-semibold text-[#172033]">
                  Confirm Bulk Attendance
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmBulkOpen(false)}
                className="text-[#64748B] hover:text-[#172033]"
                aria-label="Close confirmation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-[12.5px] text-[#475569]">
              <p>
                Mark all{' '}
                <strong className="font-num text-[#172033]">{activeEmployees.length}</strong>{' '}
                active employees as <strong className="text-[#16A34A]">Present</strong> for{' '}
                <strong className="font-num text-[#172033]">
                  {formatIndianDate(selectedDate, state.settings.dateFormat)}
                </strong>
                ?
              </p>

              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] p-3 text-[12px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Currently Unmarked</span>
                  <span className="font-num font-semibold text-[#D97706]">
                    {dailyCounts.unmarked} staff
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Already Marked (will update to Present)</span>
                  <span className="font-num font-medium text-[#172033]">
                    {dailyCounts.marked - dailyCounts.present} staff
                  </span>
                </div>
              </div>

              <p className="text-[11.5px] text-[#64748B]">
                Unpaid payroll drafts for {formatMonthLabel(selectedDate.slice(0, 7))} will
                recalculate automatically.
              </p>
            </div>

            <div className="px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmBulkOpen(false)}
                className="h-9 px-4 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded-[7px] hover:text-[#172033]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onMarkAllPresent(selectedDate);
                  setConfirmBulkOpen(false);
                }}
                className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] inline-flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Confirm &amp; Mark Present</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MONTHLY MATRIX CELL EDIT MODAL ==================== */}
      {cellModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40"
          onClick={() => setCellModal(null)}
          role="dialog"
          aria-modal="true"
        >
          {(() => {
            const emp = cellModal.employee;
            const date = cellModal.date;
            const st = attendanceMap.get(`${emp.id}_${date}`);
            const timing = getShiftTiming(emp.id, date, st);
            return (
              <div
                className="w-full max-w-sm bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#172033]">
                      {emp.name}
                    </h3>
                    <div className="text-[11.5px] font-num text-[#64748B]">
                      {emp.id} · {formatIndianDate(date, state.settings.dateFormat)} (
                      {getWeekdayShort(date)})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCellModal(null)}
                    className="text-[#64748B] hover:text-[#172033]"
                    aria-label="Close cell editor"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <div>
                    <div className="text-[11.5px] font-medium text-[#64748B] mb-2">
                      Select Status
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {STATUS_OPTIONS.map((opt) => {
                        const active = st === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              handleSafeSetAttendance(emp.id, date, opt.value);
                              setCellModal(null);
                            }}
                            className={`h-9 px-3 text-[12px] font-medium rounded-[7px] border transition-colors ${
                              active
                                ? opt.activeClass
                                : 'bg-white text-[#172033] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            {opt.short}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {timing && st && (
                    <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-[12px]">
                      <div className="text-[#64748B] font-num">
                        {formatTime12h(timing.checkIn)} – {formatTime12h(timing.checkOut)} (
                        {calcWorkingDuration(timing.checkIn, timing.checkOut)})
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCellModal(null);
                          openTimingEditor(emp, date, st);
                        }}
                        className="text-[#2563EB] font-medium hover:underline"
                      >
                        Edit Time
                      </button>
                    </div>
                  )}
                </div>

                <div className="px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setCellModal(null);
                      openEmployeeDetails(emp, date.slice(0, 7));
                    }}
                    className="text-[12px] font-medium text-[#2563EB] hover:underline"
                  >
                    Open Full Month History
                  </button>
                  <button
                    type="button"
                    onClick={() => setCellModal(null)}
                    className="h-8 px-3.5 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded-[6px] hover:text-[#172033]"
                  >
                    Close
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ==================== QUICK ADD EMPLOYEE MODAL ==================== */}
      {quickEmpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40"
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
                <div className="text-[11.5px] font-num text-[#64748B]">
                  {isFutureSelectedDate
                    ? 'Saves active employee to directory & payroll'
                    : `Marks Present for ${formatIndianDate(
                        selectedDate,
                        state.settings.dateFormat
                      )}`}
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
                  {isFutureSelectedDate ? 'Save Employee' : 'Save & Mark Present'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== EMPLOYEE ATTENDANCE DETAILS MODAL ==================== */}
      {historyEmp && historyEmpData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#172033]/40"
          onClick={() => setHistoryEmpId(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-2xl bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="shrink-0 px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-[9px] bg-[#172554] text-white text-[14px] font-semibold flex items-center justify-center shrink-0">
                  {getInitials(historyEmp.name)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[16px] font-semibold text-[#172033] truncate">
                      {historyEmp.name}
                    </h3>
                    <span className="font-num text-[12px] font-medium text-[#2563EB]">
                      {historyEmp.id}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#64748B] truncate">
                    {historyEmp.designation} · {historyEmp.department} ·{' '}
                    {historyEmp.phone || 'No phone'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] p-0.5">
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(shiftMonthISO(selectedMonth, -1))}
                    className="h-7 w-7 flex items-center justify-center text-[#64748B] hover:text-[#172033] rounded-[5px]"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 text-[11.5px] font-medium text-[#172033] whitespace-nowrap">
                    {formatMonthLabel(selectedMonth)}
                  </span>
                  <button
                    type="button"
                    disabled={selectedMonth >= currentMonthISO}
                    onClick={() => setSelectedMonth(shiftMonthISO(selectedMonth, 1))}
                    className="h-7 w-7 flex items-center justify-center text-[#64748B] hover:text-[#172033] disabled:opacity-40 rounded-[5px]"
                    aria-label="Next month"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setHistoryEmpId(null)}
                  className="p-1.5 text-[#64748B] hover:text-[#172033] rounded-[6px] hover:bg-[#F8FAFC]"
                  aria-label="Close employee details"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Monthly Attendance Summary Strip */}
            <div className="shrink-0 px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="bg-white border border-[#E2E8F0] rounded-[8px] px-3 py-2">
                  <div className="text-[11px] text-[#64748B]">Present</div>
                  <div className="text-[17px] font-semibold font-num text-[#16A34A]">
                    {historyEmpData.summary.present}
                  </div>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-[8px] px-3 py-2">
                  <div className="text-[11px] text-[#64748B]">Half-days</div>
                  <div className="text-[17px] font-semibold font-num text-[#D97706]">
                    {historyEmpData.summary.halfDay}
                  </div>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-[8px] px-3 py-2">
                  <div className="text-[11px] text-[#64748B]">Paid Leave</div>
                  <div className="text-[17px] font-semibold font-num text-[#2563EB]">
                    {historyEmpData.summary.leave}
                  </div>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-[8px] px-3 py-2">
                  <div className="text-[11px] text-[#64748B]">Absent</div>
                  <div className="text-[17px] font-semibold font-num text-[#DC2626]">
                    {historyEmpData.summary.absent}
                  </div>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-[8px] px-3 py-2 col-span-2 sm:col-span-1">
                  <div className="text-[11px] text-[#64748B]">Payable Days</div>
                  <div className="text-[17px] font-semibold font-num text-[#172033]">
                    {historyEmpData.payableDays}
                    <span className="text-[11px] font-normal text-[#64748B]">
                      /{state.settings.workingDaysPerMonth}
                    </span>
                  </div>
                </div>
              </div>

              {/* Add / Jump to Date Bar + Missing Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[#64748B] font-medium">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Mark Date:</span>
                  </span>
                  <input
                    type="date"
                    max={todayISO}
                    value={detailAddDate}
                    onChange={(e) => {
                      setDetailAddDate(e.target.value);
                      setDetailValidationMsg('');
                    }}
                    className="h-8 px-2 text-[11.5px] font-num bg-white border border-[#E2E8F0] rounded-[6px]"
                  />
                  <div className="inline-flex items-center gap-1">
                    {STATUS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          if (!detailAddDate || detailAddDate > todayISO) {
                            setDetailValidationMsg(
                              'Please choose today or a past date.'
                            );
                            return;
                          }
                          if (
                            historyEmp.joiningDate &&
                            detailAddDate < historyEmp.joiningDate
                          ) {
                            setDetailValidationMsg(
                              `Date is before joining date (${formatIndianDate(
                                historyEmp.joiningDate,
                                state.settings.dateFormat
                              )}).`
                            );
                            return;
                          }
                          setDetailValidationMsg('');
                          handleSafeSetAttendance(
                            historyEmp.id,
                            detailAddDate,
                            opt.value
                          );
                          setSelectedMonth(detailAddDate.slice(0, 7));
                        }}
                        className="h-7 px-2 text-[11px] font-medium bg-white border border-[#E2E8F0] hover:border-[#2563EB] hover:text-[#2563EB] rounded-[5px] transition-colors"
                      >
                        {opt.code}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="inline-flex items-center gap-1.5 text-[11.5px] text-[#64748B] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={detailShowMissing}
                    onChange={(e) => setDetailShowMissing(e.target.checked)}
                    className="rounded border-[#CBD5E1] text-[#2563EB]"
                  />
                  <span>
                    Show missing days ({historyEmpData.missingDates.length})
                  </span>
                </label>
              </div>

              {detailValidationMsg && (
                <p className="text-[11.5px] text-[#DC2626]">{detailValidationMsg}</p>
              )}
            </div>

            {/* Editable History Rows */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#F1F5F9] text-[12px]">
              {historyEmpData.rows.length === 0 ? (
                <div className="p-8 text-center text-[#64748B]">
                  No attendance logs recorded for {formatMonthLabel(selectedMonth)}.
                </div>
              ) : (
                historyEmpData.rows.map((row) => {
                  const timing = getShiftTiming(historyEmp.id, row.date, row.status);
                  return (
                    <div
                      key={row.date}
                      className={`px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ${
                        row.isMissing ? 'bg-[#FFFBEB]/45' : ''
                      }`}
                    >
                      <div className="min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <span className="font-num font-medium text-[#172033]">
                            {formatIndianDate(row.date, state.settings.dateFormat)}
                          </span>
                          <span className="text-[11px] text-[#64748B]">
                            {getWeekdayShort(row.date)}
                          </span>
                          {row.isMissing && (
                            <span className="text-[11px] font-medium text-[#D97706]">
                              Missing
                            </span>
                          )}
                        </div>
                        {timing && row.status && (
                          <div className="text-[11px] font-num text-[#64748B] flex items-center gap-1.5 mt-0.5">
                            <Clock className="w-3 h-3 text-[#94A3B8]" />
                            <span>
                              {formatTime12h(timing.checkIn)} –{' '}
                              {formatTime12h(timing.checkOut)} (
                              {calcWorkingDuration(timing.checkIn, timing.checkOut)})
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                openTimingEditor(historyEmp, row.date, row.status!)
                              }
                              className="text-[#2563EB] hover:underline font-sans"
                            >
                              Edit
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="inline-flex items-center gap-1">
                        {STATUS_OPTIONS.map((o) => {
                          const active = row.status === o.value;
                          return (
                            <button
                              key={o.value}
                              type="button"
                              onClick={() =>
                                handleSafeSetAttendance(
                                  historyEmp.id,
                                  row.date,
                                  o.value
                                )
                              }
                              className={`h-7 px-2.5 text-[11px] font-medium rounded-[5px] border transition-colors ${
                                active
                                  ? o.activeClass
                                  : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#172033]'
                              }`}
                            >
                              {o.short}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="shrink-0 px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] text-[#64748B]">
                Edits sync immediately with unpaid Payroll cycles
              </span>
              <button
                type="button"
                onClick={() => setHistoryEmpId(null)}
                className="h-8 px-4 text-[12px] font-medium text-white bg-[#172554] hover:bg-[#1E3A8A] rounded-[6px]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SHIFT TIMING EDIT MODAL ==================== */}
      {editingTimeTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-[#172033]/45"
          onClick={() => setEditingTimeTarget(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm bg-white rounded-[10px] border border-[#E2E8F0] shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h3 className="text-[15px] font-semibold text-[#172033]">
                  Edit Shift Timing
                </h3>
                <div className="text-[11.5px] font-num text-[#64748B]">
                  {editingTimeTarget.employee.name} ·{' '}
                  {formatIndianDate(editingTimeTarget.date, state.settings.dateFormat)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingTimeTarget(null)}
                className="text-[#64748B] hover:text-[#172033]"
                aria-label="Close timing editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTiming} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Check-In Time
                  </label>
                  <input
                    type="time"
                    value={timeInInput}
                    onChange={(e) => {
                      setTimeInInput(e.target.value);
                      setTimeErr('');
                    }}
                    className="w-full h-9 px-3 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Check-Out Time
                  </label>
                  <input
                    type="time"
                    value={timeOutInput}
                    onChange={(e) => {
                      setTimeOutInput(e.target.value);
                      setTimeErr('');
                    }}
                    className="w-full h-9 px-3 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[12px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] px-3 py-2">
                <span className="text-[#64748B]">Working Hours</span>
                <span className="font-num font-semibold text-[#172033]">
                  {calcWorkingDuration(timeInInput, timeOutInput)}
                </span>
              </div>

              {timeErr && <p className="text-[12px] text-[#DC2626]">{timeErr}</p>}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingTimeTarget(null)}
                  className="h-9 px-4 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded-[6px] hover:text-[#172033]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px]"
                >
                  Save Timing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
