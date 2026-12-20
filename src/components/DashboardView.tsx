import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChevronRight,
  Clock,
  Plus,
  TrendingUp,
  Users,
  WalletCards,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppState, NavModule } from '../types/paytamil';
import {
  formatCompactINR,
  formatDateISO,
  formatIndianDate,
  formatINR,
  formatMonthLabel,
  getAdvanceAvailableAmount,
  getCurrentMonthISO,
  getExpenseBalance,
  getExpensePaid,
  getExpenseStatus,
  getIncomeBalance,
  getIncomeReceived,
  getIncomeStatus,
  getLoanOutstandingAmount,
  getPayrollBalance,
  getPayrollPaid,
  getTodayISO,
} from '../utils/accounting';
import { StatusText } from './StatusText';

type DateRangePreset = 'month' | '3m' | '6m' | 'fy' | 'custom';
type ChartViewMode = 'comparison' | 'trend';
type PendingTab = 'all' | 'receivable' | 'payable';

interface DashboardViewProps {
  state: AppState;
  onNavigate: (mod: NavModule) => void;
  onInspectIncome: (id: string) => void;
  onInspectExpense: (id: string) => void;
  onQuickAddIncome: () => void;
  onQuickAddExpense: () => void;
}

interface AnalyticsBucket {
  key: string;
  label: string;
  income: number;
  outflow: number;
  surplus: number;
}

function getFinancialYearBounds(today: Date): { start: string; end: string } {
  const fyStartYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
  return {
    start: formatDateISO(new Date(fyStartYear, 3, 1)),
    end: formatDateISO(new Date(fyStartYear + 1, 2, 31)),
  };
}

function resolveRangeBounds(
  preset: DateRangePreset,
  customStart: string,
  customEnd: string
): { start: string; end: string; label: string } {
  const now = new Date();
  const todayISO = formatDateISO(now);

  if (preset === 'month') {
    const start = formatDateISO(new Date(now.getFullYear(), now.getMonth(), 1));
    const end = formatDateISO(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    return {
      start,
      end,
      label: now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    };
  }

  if (preset === '3m') {
    const start = formatDateISO(new Date(now.getFullYear(), now.getMonth() - 2, 1));
    return {
      start,
      end: todayISO,
      label: 'Last 3 Months',
    };
  }

  if (preset === '6m') {
    const start = formatDateISO(new Date(now.getFullYear(), now.getMonth() - 5, 1));
    return {
      start,
      end: todayISO,
      label: 'Last 6 Months',
    };
  }

  if (preset === 'fy') {
    const fy = getFinancialYearBounds(now);
    return {
      start: fy.start,
      end: fy.end,
      label: 'Financial Year',
    };
  }

  const s = customStart || formatDateISO(new Date(now.getFullYear(), now.getMonth() - 5, 1));
  const e = customEnd || todayISO;
  return {
    start: s <= e ? s : e,
    end: s <= e ? e : s,
    label: 'Custom Range',
  };
}

function CustomAnalyticsTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; dataKey?: string }[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const incItem = payload.find((p) => p.dataKey === 'income');
  const outItem = payload.find((p) => p.dataKey === 'outflow');
  const surItem = payload.find((p) => p.dataKey === 'surplus');
  const incVal = Number(incItem?.value ?? 0);
  const outVal = Number(outItem?.value ?? 0);
  const netVal = surItem ? Number(surItem.value ?? 0) : incVal - outVal;

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-[8px] shadow-md px-3.5 py-2.5 text-[12px] min-w-[190px]">
      <div className="font-semibold text-[#172033] pb-1.5 mb-1.5 border-b border-[#F1F5F9]">
        {label}
      </div>
      <div className="space-y-1 font-num">
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-[#64748B]">Income</span>
          <span className="font-semibold text-[#2563EB]">{formatINR(incVal)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-[#64748B]">Expenses &amp; Payroll</span>
          <span className="font-medium text-[#172033]">{formatINR(outVal)}</span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1 border-t border-[#F1F5F9]">
          <span className="font-sans font-medium text-[#172033]">Net Surplus</span>
          <span
            className={`font-semibold ${
              netVal >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
            }`}
          >
            {netVal >= 0 ? '+' : ''}
            {formatINR(netVal)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function DashboardView({
  state,
  onNavigate,
  onInspectIncome,
  onInspectExpense,
  onQuickAddIncome,
  onQuickAddExpense,
}: DashboardViewProps) {
  const currentMonth = getCurrentMonthISO();
  const todayISO = getTodayISO();

  const [rangePreset, setRangePreset] = useState<DateRangePreset>('6m');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    return formatDateISO(new Date(d.getFullYear(), d.getMonth() - 5, 1));
  });
  const [customEnd, setCustomEnd] = useState(todayISO);
  const [chartMode, setChartMode] = useState<ChartViewMode>('comparison');
  const [pendingTab, setPendingTab] = useState<PendingTab>('all');

  const activeRange = useMemo(
    () => resolveRangeBounds(rangePreset, customStart, customEnd),
    [rangePreset, customStart, customEnd]
  );

  const metrics = useMemo(() => {
    const { start, end } = activeRange;

    // Period-filtered incomes & expenses
    const periodIncomes = state.incomes
      .filter((t) => t.date >= start && t.date <= end)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

    const periodExpensesList = state.expenses
      .filter((t) => t.date >= start && t.date <= end)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

    const periodIncome = periodIncomes.reduce((s, t) => s + t.amount, 0);
    const periodIncomeCollected = periodIncomes.reduce(
      (s, t) => s + getIncomeReceived(t),
      0
    );

    const periodExpenses = periodExpensesList.reduce((s, t) => s + t.amount, 0);
    const periodExpensesPaid = periodExpensesList.reduce(
      (s, t) => s + getExpensePaid(t),
      0
    );

    const startDt = new Date(`${start}T00:00:00`);
    const endDt = new Date(`${end}T00:00:00`);
    const spanDays = Math.max(
      1,
      Math.round((endDt.getTime() - startDt.getTime()) / 86400000) + 1
    );

    const startMonth = start.slice(0, 7);
    const endMonth = end.slice(0, 7);
    const periodPayrollPaid =
      spanDays <= 45
        ? state.payroll.reduce((s, p) => {
            const inRange = (p.payments ?? []).filter(
              (pay) => pay.date >= start && pay.date <= end
            );
            return s + inRange.reduce((ps, pay) => ps + pay.amount, 0);
          }, 0)
        : state.payroll
            .filter((p) => p.month >= startMonth && p.month <= endMonth)
            .reduce((s, p) => s + getPayrollPaid(p), 0);

    const periodTotalOutflow = periodExpenses + periodPayrollPaid;
    const businessSurplus = periodIncome - periodTotalOutflow;

    const collectionRate =
      periodIncome > 0 ? Math.round((periodIncomeCollected / periodIncome) * 100) : 0;
    const surplusMargin =
      periodIncome > 0 ? Math.round((businessSurplus / periodIncome) * 100) : 0;

    // Live ledger pending receivables & payables (always reflects full open balances)
    const pendingIncomeList = state.incomes
      .filter((t) => getIncomeBalance(t) > 0)
      .sort((a, b) => getIncomeBalance(b) - getIncomeBalance(a));
    const pendingExpenseList = state.expenses
      .filter((t) => getExpenseBalance(t) > 0)
      .sort((a, b) => getExpenseBalance(b) - getExpenseBalance(a));

    const pendingReceivable = pendingIncomeList.reduce(
      (s, t) => s + getIncomeBalance(t),
      0
    );
    const pendingPayable = pendingExpenseList.reduce(
      (s, t) => s + getExpenseBalance(t),
      0
    );
    const totalPendingLedger = pendingReceivable + pendingPayable;

    // Advance & Loan balances
    const customerAdvancesAvail = state.advances
      .filter((a) => a.type === 'customer')
      .reduce((s, a) => s + getAdvanceAvailableAmount(a, state.incomes, state.expenses), 0);
    const supplierAdvancesAvail = state.advances
      .filter((a) => a.type === 'supplier')
      .reduce((s, a) => s + getAdvanceAvailableAmount(a, state.incomes, state.expenses), 0);
    const employeeLoansOutstanding = state.employeeLoans.reduce(
      (s, l) => s + getLoanOutstandingAmount(l),
      0
    );

    // Current Month Payroll Overview
    const currentMonthPayroll = state.payroll.filter((p) => p.month === currentMonth);
    const currentMonthNetTotal = currentMonthPayroll.reduce((s, p) => s + p.netSalary, 0);
    const paidPayrollCurrent = currentMonthPayroll.reduce((s, p) => s + getPayrollPaid(p), 0);
    const pendingPayrollRows = currentMonthPayroll.filter((p) => getPayrollBalance(p) > 0);
    const pendingPayrollAmount = pendingPayrollRows.reduce(
      (s, p) => s + getPayrollBalance(p),
      0
    );
    const paidEmpCount = currentMonthPayroll.filter(
      (p) => getPayrollPaid(p) >= p.netSalary && p.netSalary > 0
    ).length;
    const partialEmpCount = currentMonthPayroll.filter(
      (p) => getPayrollPaid(p) > 0 && getPayrollPaid(p) < p.netSalary
    ).length;
    const dueEmpCount = currentMonthPayroll.filter((p) => getPayrollPaid(p) === 0).length;
    const payrollDisbursedPct =
      currentMonthNetTotal > 0
        ? Math.min(100, Math.round((paidPayrollCurrent / currentMonthNetTotal) * 100))
        : 0;

    // Attendance today
    const activeEmployees = state.employees.filter((e) => e.status === 'Active');
    const markedTodayIds = new Set(
      state.attendance.filter((a) => a.date === todayISO).map((a) => a.employeeId)
    );
    const markedTodayCount = activeEmployees.filter((e) => markedTodayIds.has(e.id)).length;
    const unmarkedAttendanceCount = activeEmployees.length - markedTodayCount;

    // Analytics chart buckets responsive to selected date range

    const chartData: AnalyticsBucket[] = [];
    let chartGroupingLabel = 'Monthly breakdown';

    if (spanDays <= 45) {
      // Weekly buckets inside short range (e.g. This Month or short custom window)
      chartGroupingLabel = 'Weekly breakdown';
      let cursor = new Date(startDt);
      let wk = 1;
      while (cursor <= endDt) {
        const weekEnd = new Date(cursor);
        weekEnd.setDate(weekEnd.getDate() + 6);
        const clampedEnd = weekEnd <= endDt ? weekEnd : endDt;
        const wStartISO = formatDateISO(cursor);
        const wEndISO = formatDateISO(clampedEnd);

        const inc = periodIncomes
          .filter((t) => t.date >= wStartISO && t.date <= wEndISO)
          .reduce((s, t) => s + t.amount, 0);
        const exp = periodExpensesList
          .filter((t) => t.date >= wStartISO && t.date <= wEndISO)
          .reduce((s, t) => s + t.amount, 0);
        const payOut = state.payroll.reduce((s, p) => {
          const inWeek = (p.payments ?? []).filter(
            (pay) => pay.date >= wStartISO && pay.date <= wEndISO
          );
          return s + inWeek.reduce((ps, pay) => ps + pay.amount, 0);
        }, 0);

        const outflow = exp + payOut;
        chartData.push({
          key: wStartISO,
          label: `Wk ${wk} (${cursor.getDate()} ${cursor.toLocaleDateString('en-IN', {
            month: 'short',
          })})`,
          income: inc,
          outflow,
          surplus: inc - outflow,
        });
        cursor.setDate(cursor.getDate() + 7);
        wk += 1;
      }
    } else {
      // Monthly buckets across range
      const monthCursor = new Date(startDt.getFullYear(), startDt.getMonth(), 1);
      const lastMonthStart = new Date(endDt.getFullYear(), endDt.getMonth(), 1);
      const includeYear = monthCursor.getFullYear() !== lastMonthStart.getFullYear();

      while (monthCursor <= lastMonthStart) {
        const ym = `${monthCursor.getFullYear()}-${String(
          monthCursor.getMonth() + 1
        ).padStart(2, '0')}`;
        const label = monthCursor.toLocaleDateString(
          'en-IN',
          includeYear ? { month: 'short', year: '2-digit' } : { month: 'short' }
        );
        const inc = periodIncomes
          .filter((t) => t.date.startsWith(ym))
          .reduce((s, t) => s + t.amount, 0);
        const exp = periodExpensesList
          .filter((t) => t.date.startsWith(ym))
          .reduce((s, t) => s + t.amount, 0);
        const payOut = state.payroll
          .filter((p) => p.month === ym)
          .reduce((s, p) => s + getPayrollPaid(p), 0);
        const outflow = exp + payOut;

        chartData.push({
          key: ym,
          label,
          income: inc,
          outflow,
          surplus: inc - outflow,
        });
        monthCursor.setMonth(monthCursor.getMonth() + 1);
      }
    }

    // Combined pending items list for Business Activity / Pending section
    const pendingItems = [
      ...pendingIncomeList.map((tx) => ({
        kind: 'receivable' as const,
        id: tx.id,
        date: tx.date,
        party: tx.customerName,
        sub: tx.description || tx.categoryName,
        total: tx.amount,
        balance: getIncomeBalance(tx),
        status: getIncomeStatus(tx),
      })),
      ...pendingExpenseList.map((tx) => ({
        kind: 'payable' as const,
        id: tx.id,
        date: tx.date,
        party: tx.supplierName,
        sub: tx.description || tx.categoryName,
        total: tx.amount,
        balance: getExpenseBalance(tx),
        status: getExpenseStatus(tx),
      })),
    ].sort((a, b) => b.balance - a.balance);

    // Live Action Alerts derived directly from modules
    const liveAlerts: {
      id: string;
      title: string;
      detail: string;
      module: NavModule;
      actionText: string;
    }[] = [];

    if (pendingPayrollRows.length > 0) {
      liveAlerts.push({
        id: 'alert-payroll',
        title: `${formatMonthLabel(currentMonth)} Salary Payout Due`,
        detail: `${pendingPayrollRows.length} staff pending · ${formatINR(pendingPayrollAmount)}`,
        module: 'payroll',
        actionText: 'Pay Salaries',
      });
    }
    if (unmarkedAttendanceCount > 0) {
      liveAlerts.push({
        id: 'alert-attendance',
        title: 'Today Attendance Incomplete',
        detail: `${unmarkedAttendanceCount} of ${activeEmployees.length} active staff unmarked`,
        module: 'attendance',
        actionText: 'Mark Today',
      });
    }
    if (pendingIncomeList.length > 0) {
      liveAlerts.push({
        id: 'alert-receivable',
        title: `${pendingIncomeList.length} Customer Invoices Unsettled`,
        detail: `Receivable balance ${formatINR(pendingReceivable)}`,
        module: 'income',
        actionText: 'Collect',
      });
    }
    if (pendingExpenseList.length > 0) {
      liveAlerts.push({
        id: 'alert-payable',
        title: `${pendingExpenseList.length} Supplier Bills Open`,
        detail: `Payable balance ${formatINR(pendingPayable)}`,
        module: 'expenditure',
        actionText: 'Settle',
      });
    }
    if (customerAdvancesAvail > 0) {
      liveAlerts.push({
        id: 'alert-advances',
        title: 'Unapplied Customer Advances Available',
        detail: `${formatINR(customerAdvancesAvail)} ready for invoice adjustment`,
        module: 'advances',
        actionText: 'View Advances',
      });
    }

    return {
      periodIncomes,
      periodExpensesList,
      periodIncome,
      periodIncomeCollected,
      periodExpenses,
      periodExpensesPaid,
      periodPayrollPaid,
      periodTotalOutflow,
      businessSurplus,
      collectionRate,
      surplusMargin,
      pendingIncomeList,
      pendingExpenseList,
      pendingReceivable,
      pendingPayable,
      totalPendingLedger,
      pendingItems,
      customerAdvancesAvail,
      supplierAdvancesAvail,
      employeeLoansOutstanding,
      currentMonthPayroll,
      currentMonthNetTotal,
      paidPayrollCurrent,
      pendingPayrollRows,
      pendingPayrollAmount,
      paidEmpCount,
      partialEmpCount,
      dueEmpCount,
      payrollDisbursedPct,
      activeEmployees,
      markedTodayCount,
      unmarkedAttendanceCount,
      chartData,
      chartGroupingLabel,
      liveAlerts,
    };
  }, [state, activeRange, currentMonth, todayISO]);

  const recentIncomes = metrics.periodIncomes.slice(0, 5);
  const recentExpenses = metrics.periodExpensesList.slice(0, 5);

  const visiblePendingItems = useMemo(() => {
    if (pendingTab === 'receivable') {
      return metrics.pendingItems.filter((i) => i.kind === 'receivable').slice(0, 6);
    }
    if (pendingTab === 'payable') {
      return metrics.pendingItems.filter((i) => i.kind === 'payable').slice(0, 6);
    }
    return metrics.pendingItems.slice(0, 6);
  }, [metrics.pendingItems, pendingTab]);

  const ownerDisplayName = state.settings.ownerName || 'Owner';

  return (
    <div className="space-y-4">
      {/* 1. Executive Dashboard Header & Controls */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#172033] text-balance">
              Welcome back, {ownerDisplayName}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#64748B]">
              <span className="font-medium text-[#172033]">
                {state.settings.businessName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-num">{state.settings.financialYear}</span>
              <span aria-hidden="true">·</span>
              <span className="font-num">
                {formatIndianDate(activeRange.start, state.settings.dateFormat)} –{' '}
                {formatIndianDate(activeRange.end, state.settings.dateFormat)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Segmented Date Range Control */}
            <div
              className="inline-flex flex-wrap items-center bg-white border border-[#E2E8F0] rounded-[7px] p-0.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              role="group"
              aria-label="Dashboard date range"
            >
              {(
                [
                  ['month', 'This Month'],
                  ['3m', '3M'],
                  ['6m', '6M'],
                  ['fy', 'FY / All'],
                  ['custom', 'Custom'],
                ] as const
              ).map(([key, lbl]) => {
                const active = rangePreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRangePreset(key)}
                    className={`h-8 px-2.5 sm:px-3 text-[12px] font-medium rounded-[5px] transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-[#172554] text-white'
                        : 'text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {key === 'custom' && <Calendar className="w-3.5 h-3.5" />}
                    <span>{lbl}</span>
                  </button>
                );
              })}
            </div>

            {/* Genuine Quick Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onQuickAddIncome}
                className="h-9 px-3.5 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[7px] shadow-[0_1px_2px_rgba(37,99,235,0.2)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Income</span>
              </button>
              <button
                type="button"
                onClick={onQuickAddExpense}
                className="h-9 px-3.5 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#64748B]" />
                <span>Add Expense</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('payroll')}
                className="h-9 px-3.5 text-[12px] font-medium text-[#172033] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <WalletCards className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Process Payroll</span>
              </button>
            </div>
          </div>
        </div>

        {rangePreset === 'custom' && (
          <div className="bg-white border border-[#E2E8F0] rounded-[8px] px-4 py-2.5 flex flex-wrap items-center gap-3 text-[12px]">
            <span className="font-medium text-[#64748B]">Custom Period:</span>
            <div className="flex items-center gap-2">
              <label htmlFor="dash-start-date" className="text-[#64748B]">
                From
              </label>
              <input
                id="dash-start-date"
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-8 px-2.5 text-[12px] font-num bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:bg-white focus:border-[#2563EB]"
              />
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="dash-end-date" className="text-[#64748B]">
                To
              </label>
              <input
                id="dash-end-date"
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-8 px-2.5 text-[12px] font-num bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:bg-white focus:border-[#2563EB]"
              />
            </div>
          </div>
        )}
      </section>

      {/* 2. Four Prominent KPI Cards */}
      <section
        aria-label="Financial overview"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {/* KPI 1: Total Income */}
        <button
          type="button"
          onClick={() => onNavigate('income')}
          className="group bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#16A34A]/40 p-4 text-left transition-all duration-150 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Total Income
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#ECFDF5] text-[#16A34A] flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
            {formatINR(metrics.periodIncome)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num truncate">
              {formatCompactINR(metrics.periodIncomeCollected)} collected
            </span>
            <span className="font-num font-medium text-[#16A34A] shrink-0">
              {metrics.collectionRate}%
            </span>
          </div>
        </button>

        {/* KPI 2: Total Expenses */}
        <button
          type="button"
          onClick={() => onNavigate('expenditure')}
          className="group bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#DC2626]/35 p-4 text-left transition-all duration-150 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Total Expenses
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[24px] font-semibold font-num tracking-[-0.02em] text-[#172033] mt-2.5">
            {formatINR(metrics.periodExpenses)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num truncate">
              {formatCompactINR(metrics.periodExpensesPaid)} paid
            </span>
            <span className="font-num font-medium text-[#64748B] shrink-0">
              +Pay {formatCompactINR(metrics.periodPayrollPaid)}
            </span>
          </div>
        </button>

        {/* KPI 3: Business Surplus (Deep Navy Anchor) */}
        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="group bg-[#172554] rounded-[10px] border border-[#1E3A8A] shadow-[0_2px_6px_rgba(23,37,84,0.16)] hover:bg-[#1E3A8A] p-4 text-left transition-all duration-150 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#DBEAFE]/85">
              Business Surplus
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-white/10 text-[#93C5FD] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`text-[24px] font-semibold font-num tracking-[-0.02em] mt-2.5 ${
              metrics.businessSurplus >= 0 ? 'text-[#4ADE80]' : 'text-[#FCA5A5]'
            }`}
          >
            {metrics.businessSurplus < 0 ? '-' : ''}
            {formatINR(Math.abs(metrics.businessSurplus))}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#DBEAFE]/75">Margin</span>
            <span className="font-num font-medium text-white shrink-0">
              {metrics.surplusMargin}%
            </span>
          </div>
        </button>

        {/* KPI 4: Pending Payments */}
        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="group bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#D97706]/45 p-4 text-left transition-all duration-150 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Pending Payments
            </span>
            <span className="w-8 h-8 rounded-[7px] bg-[#FFFBEB] text-[#D97706] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`text-[24px] font-semibold font-num tracking-[-0.02em] mt-2.5 ${
              metrics.totalPendingLedger > 0 ? 'text-[#D97706]' : 'text-[#172033]'
            }`}
          >
            {formatINR(metrics.totalPendingLedger)}
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#64748B] font-num truncate">
              In {formatCompactINR(metrics.pendingReceivable)} · Out{' '}
              {formatCompactINR(metrics.pendingPayable)}
            </span>
            <span className="font-num font-medium text-[#D97706] shrink-0">
              {metrics.pendingItems.length} open
            </span>
          </div>
        </button>
      </section>

      {/* 3. Financial Analytics + Payroll Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Financial Analytics Chart */}
        <section className="lg:col-span-8 bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
            <div>
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#172033]">
                Financial Analytics
              </h3>
              <p className="text-[11.5px] text-[#64748B] mt-0.5">
                {metrics.chartGroupingLabel}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div
                className="inline-flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] p-0.5"
                role="group"
                aria-label="Chart view mode"
              >
                <button
                  type="button"
                  onClick={() => setChartMode('comparison')}
                  className={`h-7 px-2.5 text-[11.5px] font-medium rounded-[5px] transition-colors whitespace-nowrap ${
                    chartMode === 'comparison'
                      ? 'bg-white text-[#172033] shadow-xs'
                      : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  Comparison
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('trend')}
                  className={`h-7 px-2.5 text-[11.5px] font-medium rounded-[5px] transition-colors whitespace-nowrap ${
                    chartMode === 'trend'
                      ? 'bg-white text-[#172033] shadow-xs'
                      : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  Monthly Trend
                </button>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-[12px] font-medium text-[#2563EB] hover:text-[#1D4ED8] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Reports</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Chart Body */}
          <div className="h-[260px] w-full pt-3 flex-1">
            {metrics.chartData.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-[12px] text-[#64748B]">
                <p>No activity in this period.</p>
                <button
                  type="button"
                  onClick={() => setRangePreset('6m')}
                  className="mt-2 text-[#2563EB] font-medium hover:underline"
                >
                  Reset to Last 6 Months
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === 'comparison' ? (
                  <BarChart
                    data={metrics.chartData}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                    barGap={6}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64748B', fontSize: 11 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64748B', fontSize: 11 }}
                      tickFormatter={(v) => formatCompactINR(Number(v))}
                      width={58}
                    />
                    <Tooltip
                      cursor={{ fill: '#F8FAFC' }}
                      content={<CustomAnalyticsTooltip />}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                      formatter={(val) =>
                        val === 'income' ? 'Income' : 'Expenses & Paid Payroll'
                      }
                    />
                    <Bar
                      dataKey="income"
                      fill="#2563EB"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="outflow"
                      fill="#94A3B8"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                  </BarChart>
                ) : (
                  <AreaChart
                    data={metrics.chartData}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="dashIncomeFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2563EB" stopOpacity={0.16} />
                        <stop offset="100%" stopColor="#2563EB" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="dashOutflowFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#64748B" stopOpacity={0.1} />
                        <stop offset="100%" stopColor="#64748B" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64748B', fontSize: 11 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64748B', fontSize: 11 }}
                      tickFormatter={(v) => formatCompactINR(Number(v))}
                      width={58}
                    />
                    <Tooltip content={<CustomAnalyticsTooltip />} />
                    <Legend
                      wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                      formatter={(val) =>
                        val === 'income'
                          ? 'Income'
                          : val === 'outflow'
                          ? 'Expenses & Paid Payroll'
                          : 'Net Surplus'
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="income"
                      stroke="#2563EB"
                      strokeWidth={2}
                      fill="url(#dashIncomeFill)"
                      activeDot={{ r: 4 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="outflow"
                      stroke="#64748B"
                      strokeWidth={1.75}
                      fill="url(#dashOutflowFill)"
                      activeDot={{ r: 4 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="surplus"
                      stroke="#16A34A"
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      fill="none"
                      activeDot={{ r: 4 }}
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Payroll Overview Card */}
        <section className="lg:col-span-4 bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4 flex flex-col">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
            <div>
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#172033]">
                Payroll Overview
              </h3>
              <p className="text-[11.5px] text-[#64748B] font-num mt-0.5">
                {formatMonthLabel(currentMonth)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('payroll')}
              className="text-[12px] font-medium text-[#2563EB] hover:text-[#1D4ED8] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Manage</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="py-3.5 border-b border-[#F1F5F9]">
            <div className="text-[11.5px] text-[#64748B]">Monthly Total</div>
            <div className="flex items-baseline justify-between gap-2 mt-1">
              <span className="text-[22px] font-semibold font-num tracking-[-0.02em] text-[#172033]">
                {formatINR(metrics.currentMonthNetTotal)}
              </span>
              <span className="text-[11.5px] font-num font-medium text-[#16A34A]">
                {metrics.payrollDisbursedPct}% paid
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#16A34A] rounded-full transition-all duration-300"
                style={{ width: `${metrics.payrollDisbursedPct}%` }}
              />
            </div>
          </div>

          <div className="divide-y divide-[#F1F5F9] text-[12.5px] flex-1">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#64748B]">Status</span>
              <span className="font-num font-medium text-[#172033] text-right">
                <span className="text-[#16A34A]">{metrics.paidEmpCount} Paid</span>
                {metrics.partialEmpCount > 0 && (
                  <span className="text-[#D97706]"> · {metrics.partialEmpCount} Part</span>
                )}
                <span className="text-[#64748B]"> · {metrics.dueEmpCount} Due</span>
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#64748B]">Disbursed</span>
              <span className="font-num font-semibold text-[#16A34A]">
                {formatINR(metrics.paidPayrollCurrent)}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#64748B]">Pending</span>
              <span className="font-num font-semibold text-[#D97706]">
                {formatINR(metrics.pendingPayrollAmount)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] -mx-1.5 px-1.5 rounded-[6px] transition-colors"
            >
              <span className="text-[#64748B] inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#64748B]" />
                <span>Attendance Today</span>
              </span>
              <span className="font-num font-medium text-[#172033]">
                {metrics.markedTodayCount}/{metrics.activeEmployees.length} marked
              </span>
            </button>
          </div>

          <div className="pt-3 mt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-3">
            <span className="text-[11.5px] text-[#64748B] font-num">
              {metrics.pendingPayrollRows.length} staff remaining
            </span>
            <button
              type="button"
              onClick={() => onNavigate('payroll')}
              className="h-9 px-3.5 text-[12px] font-medium text-white bg-[#172554] hover:bg-[#1E3A8A] rounded-[7px] transition-colors whitespace-nowrap shrink-0"
            >
              Process Payroll
            </button>
          </div>
        </section>
      </div>

      {/* 4. Business Activity: Recent Income & Recent Expenditure */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Recent Income */}
        <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#172033]">
                Recent Income
              </h3>
              <span className="text-[11.5px] text-[#64748B] font-num">
                {recentIncomes.length}/{metrics.periodIncomes.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('income')}
              className="text-[12px] font-medium text-[#2563EB] hover:text-[#1D4ED8] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4 whitespace-nowrap">Invoice / Date</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Amount</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12px]">
                {recentIncomes.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-[#64748B]">
                      <div>No income in this period.</div>
                      <button
                        type="button"
                        onClick={onQuickAddIncome}
                        className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Income</span>
                      </button>
                    </td>
                  </tr>
                ) : (
                  recentIncomes.map((tx) => (
                    <tr
                      key={tx.id}
                      onClick={() => onInspectIncome(tx.id)}
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-num font-medium text-[#2563EB]">{tx.id}</div>
                        <div className="text-[11px] font-num text-[#64748B]">
                          {formatIndianDate(tx.date, state.settings.dateFormat)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[210px]">
                        <div className="font-medium text-[#172033] truncate">
                          {tx.customerName}
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate">
                          {tx.categoryName} · {tx.categoryGroup}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-num font-semibold text-[#16A34A] whitespace-nowrap">
                        {formatINR(tx.amount)}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText status={getIncomeStatus(tx)} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Expenditure */}
        <section className="bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#172033]">
                Recent Expenditure
              </h3>
              <span className="text-[11.5px] text-[#64748B] font-num">
                {recentExpenses.length}/{metrics.periodExpensesList.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenditure')}
              className="text-[12px] font-medium text-[#2563EB] hover:text-[#1D4ED8] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4 whitespace-nowrap">Bill / Date</th>
                  <th className="py-2.5 px-3">Supplier</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Amount</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12px]">
                {recentExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-[#64748B]">
                      <div>No expenses in this period.</div>
                      <button
                        type="button"
                        onClick={onQuickAddExpense}
                        className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Expense</span>
                      </button>
                    </td>
                  </tr>
                ) : (
                  recentExpenses.map((tx) => (
                    <tr
                      key={tx.id}
                      onClick={() => onInspectExpense(tx.id)}
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-num font-medium text-[#2563EB]">{tx.id}</div>
                        <div className="text-[11px] font-num text-[#64748B]">
                          {formatIndianDate(tx.date, state.settings.dateFormat)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[210px]">
                        <div className="font-medium text-[#172033] truncate">
                          {tx.supplierName}
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate">
                          {tx.categoryName} · {tx.categoryGroup}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-num font-semibold text-[#172033] whitespace-nowrap">
                        {formatINR(tx.amount)}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText status={getExpenseStatus(tx)} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* 5. Pending Payments & Action Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Pending Invoices & Bills */}
        <section className="lg:col-span-7 bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#172033]">
                Pending Payments
              </h3>
              <p className="text-[11.5px] text-[#64748B] font-num mt-0.5">
                In {formatINR(metrics.pendingReceivable)} · Out{' '}
                {formatINR(metrics.pendingPayable)}
              </p>
            </div>

            <div
              className="inline-flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] p-0.5"
              role="group"
              aria-label="Filter pending payments"
            >
              {(
                [
                  ['all', `All (${metrics.pendingItems.length})`],
                  ['receivable', `Receivable (${metrics.pendingIncomeList.length})`],
                  ['payable', `Payable (${metrics.pendingExpenseList.length})`],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPendingTab(k)}
                  className={`h-7 px-2.5 text-[11.5px] font-medium rounded-[5px] transition-colors whitespace-nowrap ${
                    pendingTab === k
                      ? 'bg-white text-[#172033] shadow-xs'
                      : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-2.5 px-4 whitespace-nowrap">Type / Reference</th>
                  <th className="py-2.5 px-3">Party &amp; Details</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Balance Due</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[12px]">
                {visiblePendingItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-[#64748B]">
                      No pending items.
                    </td>
                  </tr>
                ) : (
                  visiblePendingItems.map((item) => (
                    <tr
                      key={`${item.kind}-${item.id}`}
                      onClick={() =>
                        item.kind === 'receivable'
                          ? onInspectIncome(item.id)
                          : onInspectExpense(item.id)
                      }
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[11px] font-medium ${
                              item.kind === 'receivable'
                                ? 'text-[#16A34A]'
                                : 'text-[#DC2626]'
                            }`}
                          >
                            {item.kind === 'receivable' ? 'Receivable' : 'Payable'}
                          </span>
                          <span className="text-[#CBD5E1]">·</span>
                          <span className="font-num font-medium text-[#2563EB]">
                            {item.id}
                          </span>
                        </div>
                        <div className="text-[11px] font-num text-[#64748B]">
                          {formatIndianDate(item.date, state.settings.dateFormat)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[230px]">
                        <div className="font-medium text-[#172033] truncate">{item.party}</div>
                        <div className="text-[11px] text-[#64748B] truncate">{item.sub}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap font-num">
                        <div className="font-semibold text-[#D97706]">
                          {formatINR(item.balance)}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          of {formatINR(item.total)}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText status={item.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-[11.5px]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#64748B] font-num">
              <span>
                Customer Adv:{' '}
                <strong className="text-[#2563EB]">
                  {formatINR(metrics.customerAdvancesAvail)}
                </strong>
              </span>
              <span>
                Supplier Prepaid:{' '}
                <strong className="text-[#16A34A]">
                  {formatINR(metrics.supplierAdvancesAvail)}
                </strong>
              </span>
              <span>
                Staff Loans Due:{' '}
                <strong className="text-[#D97706]">
                  {formatINR(metrics.employeeLoansOutstanding)}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('advances')}
              className="font-medium text-[#2563EB] hover:underline whitespace-nowrap shrink-0"
            >
              Advances Ledger
            </button>
          </div>
        </section>

        {/* Action Alerts */}
        <section className="lg:col-span-5 bg-white rounded-[10px] border border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4 flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
            <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#172033]">
              Attention Required
            </h3>
            <span className="text-[11.5px] font-num font-medium text-[#64748B]">
              {metrics.liveAlerts.length} items
            </span>
          </div>

          <ul className="divide-y divide-[#F1F5F9] flex-1">
            {metrics.liveAlerts.length === 0 ? (
              <li className="py-8 text-center text-[12px] text-[#64748B]">
                No pending alerts.
              </li>
            ) : (
              metrics.liveAlerts.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(n.module)}
                    className="w-full py-3 px-2 -mx-2 rounded-[7px] hover:bg-[#F8FAFC] text-left transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-[#172033] truncate">
                        {n.title}
                      </div>
                      <div className="text-[11.5px] text-[#64748B] mt-0.5 truncate">
                        {n.detail}
                      </div>
                    </div>
                    <span className="text-[11.5px] font-medium text-[#2563EB] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0">
                      <span>{n.actionText}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
