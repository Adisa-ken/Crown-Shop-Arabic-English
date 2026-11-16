import { useMemo, useState } from 'react';
import { CalendarRange, Clock, Download, Minus, TrendingDown, TrendingUp, Trophy } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BRAND } from '../brand';
import { useI18n } from '../i18n';
import type { Booking, MonthlyArchiveSummary, StaffMember } from '../types';
import {
  filterBookingsByTimeframe,
  getBarberRatingsMap,
  getBookingNetServiceTotal,
  getBookingPlanningInsights,
  getBookingsPerBarberData,
  getBookingTrendsData,
  getDailyRevenueTrend30Days,
  getMonthlyBookingTrendsData,
  getMonthlyRevenueGrowth,
  getMonthlySummaryRevenueTrendData,
  getPeakHoursDistribution,
  getPopularServicesData,
  triggerBookingsCsvDownload,
  type AnalyticsTimeframe,
} from '../utils/booking';
import { getMergedAllTimeMetrics } from '../utils/dataManagement';

interface OwnerAnalyticsProps {
  bookings: Booking[];
  staff: StaffMember[];
  accentStyle: string;
  monthlySummaries?: Record<string, MonthlyArchiveSummary>;
  onOpenDataAccount?: () => void;
}

interface ChartTooltipPayloadItem {
  name?: string;
  value?: number;
  dataKey?: string;
  payload?: {
    revenue?: number;
    projectedRevenue?: number;
    completedRevenue?: number;
    confirmedRevenue?: number;
    retainedDeposits?: number;
    tipsTotal?: number;
    totalRevenue?: number;
    archivedCount?: number;
    completedCount?: number;
    totalIncome?: number;
    bookings?: number;
    totalBookings?: number;
    completedCuts?: number;
    completed?: number;
    tips?: number;
    name?: string;
    role?: string;
    hour?: string;
    label?: string;
    month?: string;
  };
}

function CustomAnalyticsTooltip({
  active,
  payload,
  label,
  mode,
}: {
  active?: boolean;
  payload?: ChartTooltipPayloadItem[];
  label?: string;
  mode: 'trend' | 'monthly' | 'monthlySummary' | 'revenue30' | 'barbers' | 'hours' | 'services';
}) {
  const { tr } = useI18n();
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  const heading =
    mode === 'services' || mode === 'barbers'
      ? row?.name || label
      : mode === 'hours'
      ? tr(`${label} Window`, `فترة ${label}`)
      : label;

  return (
    <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-xl px-3 py-2 shadow-md text-xs space-y-1 tabular-nums">
      <p className="font-semibold text-stone-900 dark:text-stone-100">{heading}</p>
      {mode === 'barbers' && row?.role && (
        <p className="text-[11px] text-stone-500 dark:text-stone-400">{row.role}</p>
      )}
      {mode === 'barbers' && typeof row?.totalBookings === 'number' && (
        <p className="text-stone-600 dark:text-stone-300">
          {tr('Total Bookings:', 'إجمالي الحجوزات:')}{' '}
          <span className="font-semibold text-stone-900 dark:text-stone-100">
            {row.totalBookings}
          </span>
        </p>
      )}
      {mode === 'barbers' && typeof row?.completedCuts === 'number' && (
        <p className="text-emerald-700 dark:text-emerald-400">
          {tr('Completed Cuts:', 'القصات المكتملة:')} <span className="font-semibold">{row.completedCuts}</span>
        </p>
      )}
      {mode === 'revenue30' && (
        <>
          <p className="text-amber-700 dark:text-amber-400">
            {tr('Daily Income:', 'الدخل اليومي:')}{' '}
            <span className="font-semibold">
              {BRAND.currencySymbol}
              {(row?.totalIncome || 0).toLocaleString()}
            </span>
          </p>
          <p className="text-emerald-700 dark:text-emerald-400">
            {tr('Completed:', 'المكتمل:')}{' '}
            <span className="font-semibold">
              {BRAND.currencySymbol}
              {(row?.completedRevenue || 0).toLocaleString()}
            </span>
          </p>
          <p className="text-stone-600 dark:text-stone-300">
            {tr('Confirmed Pipeline:', 'المؤكد القادم:')}{' '}
            <span className="font-semibold">
              {BRAND.currencySymbol}
              {(row?.confirmedRevenue || 0).toLocaleString()}
            </span>
          </p>
        </>
      )}
      {typeof row?.bookings === 'number' && mode !== 'barbers' && (
        <p className="text-stone-600 dark:text-stone-300">
          {tr('Bookings:', 'الحجوزات:')}{' '}
          <span className="font-semibold text-stone-900 dark:text-stone-100">{row.bookings}</span>
        </p>
      )}
      {(mode === 'trend' || mode === 'monthly') && typeof row?.completed === 'number' && (
        <p className="text-emerald-700 dark:text-emerald-400">
          {tr('Completed:', 'المكتمل:')} <span className="font-semibold">{row.completed}</span>
        </p>
      )}
      {mode === 'monthly' && typeof row?.projectedRevenue === 'number' && (
        <p className="text-amber-700 dark:text-amber-400">
          {tr('Total Revenue:', 'إجمالي الإيرادات:')}{' '}
          <span className="font-semibold">
            {BRAND.currencySymbol}
            {row.projectedRevenue.toLocaleString()}
          </span>
        </p>
      )}
      {mode === 'monthly' && typeof row?.revenue === 'number' && (
        <p className="text-emerald-700 dark:text-emerald-400">
          {tr('Completed Revenue:', 'الإيرادات المكتملة:')}{' '}
          <span className="font-semibold">
            {BRAND.currencySymbol}
            {row.revenue.toLocaleString()}
          </span>
        </p>
      )}
      {mode === 'monthlySummary' && (
        <>
          <p className="text-amber-700 dark:text-amber-400">
            {tr('Total Revenue:', 'إجمالي الإيرادات:')}{' '}
            <span className="font-semibold">
              {BRAND.currencySymbol}
              {(row?.totalRevenue || 0).toLocaleString()}
            </span>
          </p>
          <p className="text-emerald-700 dark:text-emerald-400">
            {tr('Completed Revenue:', 'الإيرادات المكتملة:')}{' '}
            <span className="font-semibold">
              {BRAND.currencySymbol}
              {(row?.completedRevenue || 0).toLocaleString()}
            </span>
          </p>
          <p className="text-sky-700 dark:text-sky-400">
            {tr('Retained Deposits:', 'العربون المحتفظ به:')}{' '}
            <span className="font-semibold">
              {BRAND.currencySymbol}
              {(row?.retainedDeposits || 0).toLocaleString()}
            </span>
          </p>
          <p className="text-stone-500 dark:text-stone-400">
            {tr('Tips:', 'الإكراميات:')} {BRAND.currencySymbol}
            {(row?.tipsTotal || 0).toLocaleString()} · {row?.completedCount || 0} {tr('completed', 'مكتملة')} /{' '}
            {row?.archivedCount || 0} {tr('archived', 'مؤرشفة')}
          </p>
        </>
      )}
      {typeof row?.revenue === 'number' &&
        mode !== 'revenue30' &&
        mode !== 'monthly' &&
        mode !== 'monthlySummary' && (
        <p className="text-amber-700 dark:text-amber-400">
          {tr('Revenue:', 'الإيرادات:')}{' '}
          <span className="font-semibold">
            {BRAND.currencySymbol}
            {row.revenue.toLocaleString()}
          </span>
        </p>
      )}
      {mode === 'barbers' && typeof row?.tips === 'number' && row.tips > 0 && (
        <p className="text-stone-500 dark:text-stone-400">
          {tr('Tips:', 'الإكراميات:')} {BRAND.currencySymbol}
          {row.tips.toLocaleString()}
        </p>
      )}
    </div>
  );
}

type AnalyticsFocusSection = 'all' | 'trends' | 'revenue' | 'barbers' | 'demand';

export function OwnerAnalytics({
  bookings,
  staff,
  accentStyle,
  monthlySummaries = {},
  onOpenDataAccount,
}: OwnerAnalyticsProps) {
  const { tr, localizeStaff } = useI18n();
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('30d');
  const [analyticsFocus, setAnalyticsFocus] = useState<AnalyticsFocusSection>('all');
  const [monthlyRange, setMonthlyRange] = useState<6 | 12>(6);

  const scopedBookings = useMemo(
    () => filterBookingsByTimeframe(bookings, timeframe),
    [bookings, timeframe]
  );

  const mergedAllTime = useMemo(
    () => getMergedAllTimeMetrics(bookings, monthlySummaries, staff),
    [bookings, monthlySummaries, staff]
  );

  const summary = useMemo(() => {
    if (timeframe === 'all') {
      return {
        total: mergedAllTime.total,
        completedCount: mergedAllTime.completedCount,
        noShowCount: mergedAllTime.noShowCount,
        cancelledCount: mergedAllTime.cancelledCount,
        completedRevenue: mergedAllTime.completedRevenue,
        totalTips: mergedAllTime.totalTips,
        retainedDeposits: mergedAllTime.retainedDeposits,
        completionRate: mergedAllTime.completionRate,
        noShowRate: mergedAllTime.noShowRate,
        archivedCount: mergedAllTime.archivedCount,
      };
    }

    const total = scopedBookings.length;
    const completed = scopedBookings.filter((b) => b.status === 'completed');
    const noShows = scopedBookings.filter((b) => b.status === 'no-show');
    const cancelled = scopedBookings.filter((b) => b.status === 'cancelled');

    const completedRevenue = completed.reduce((sum, b) => sum + getBookingNetServiceTotal(b), 0);
    const totalTips = scopedBookings
      .filter((b) => b.status !== 'cancelled')
      .reduce((sum, b) => sum + (b.tipAmount || 0), 0);
    const retainedDeposits = scopedBookings
      .filter((b) => b.status !== 'cancelled' && b.refundStatus !== 'refunded')
      .reduce((sum, b) => sum + b.depositAmount, 0);

    const completionRate = total > 0 ? Math.round((completed.length / total) * 100) : 0;
    const noShowRate = total > 0 ? Math.round((noShows.length / total) * 100) : 0;

    return {
      total,
      completedCount: completed.length,
      noShowCount: noShows.length,
      cancelledCount: cancelled.length,
      completedRevenue,
      totalTips,
      retainedDeposits,
      completionRate,
      noShowRate,
      archivedCount: 0,
    };
  }, [scopedBookings, timeframe, mergedAllTime]);

  const trendsData = useMemo(
    () => getBookingTrendsData(bookings, timeframe),
    [bookings, timeframe]
  );

  const revenue30DaysData = useMemo(
    () => getDailyRevenueTrend30Days(bookings),
    [bookings]
  );

  const total30DayIncome = useMemo(
    () => revenue30DaysData.reduce((sum, d) => sum + d.totalIncome, 0),
    [revenue30DaysData]
  );

  const bookingsPerBarberData = useMemo(() => {
    const raw =
      timeframe === 'all' && mergedAllTime.archivedCount > 0
        ? mergedAllTime.barberBreakdown
            .map((row) => ({
              id: row.id,
              name: row.name,
              shortName: row.name.split(' ')[0] || row.name,
              role: row.role,
              totalBookings: row.totalBookings,
              completedCuts: row.completedCuts,
              revenue: row.revenue,
              tips: row.tips,
            }))
            .sort((a, b) => b.totalBookings - a.totalBookings || b.revenue - a.revenue)
        : getBookingsPerBarberData(scopedBookings, staff);

    return raw.map((row) => {
      const loc = localizeStaff(row.id, row.name, row.role);
      return {
        ...row,
        name: loc.name,
        shortName: loc.name.split(' ')[0] || loc.name,
        role: loc.role,
      };
    });
  }, [scopedBookings, staff, timeframe, mergedAllTime, localizeStaff]);

  const topBarber = bookingsPerBarberData[0] || null;

  const peakHoursData = useMemo(
    () => getPeakHoursDistribution(scopedBookings),
    [scopedBookings]
  );

  const allTimePeakHoursData = useMemo(
    () => getPeakHoursDistribution(bookings),
    [bookings]
  );

  const monthlyTrendsData = useMemo(
    () => getMonthlyBookingTrendsData(bookings, monthlySummaries, monthlyRange),
    [bookings, monthlySummaries, monthlyRange]
  );

  const monthlySummaryTrendData = useMemo(
    () => getMonthlySummaryRevenueTrendData(monthlySummaries),
    [monthlySummaries]
  );

  const monthlySummaryTotals = useMemo(
    () =>
      monthlySummaryTrendData.reduce(
        (acc, pt) => ({
          totalRevenue: acc.totalRevenue + pt.totalRevenue,
          completedRevenue: acc.completedRevenue + pt.completedRevenue,
          retainedDeposits: acc.retainedDeposits + pt.retainedDeposits,
          tipsTotal: acc.tipsTotal + pt.tipsTotal,
          archivedCount: acc.archivedCount + pt.archivedCount,
        }),
        {
          totalRevenue: 0,
          completedRevenue: 0,
          retainedDeposits: 0,
          tipsTotal: 0,
          archivedCount: 0,
        }
      ),
    [monthlySummaryTrendData]
  );

  const planningInsights = useMemo(
    () => getBookingPlanningInsights(monthlyTrendsData, allTimePeakHoursData),
    [monthlyTrendsData, allTimePeakHoursData]
  );

  const revenueGrowth = useMemo(
    () => getMonthlyRevenueGrowth(monthlyTrendsData),
    [monthlyTrendsData]
  );

  const maxHourCount = useMemo(
    () => Math.max(0, ...peakHoursData.map((h) => h.bookings)),
    [peakHoursData]
  );

  const popularServicesData = useMemo(
    () => getPopularServicesData(scopedBookings, 6),
    [scopedBookings]
  );

  const barberRatings = useMemo(() => getBarberRatingsMap(scopedBookings), [scopedBookings]);

  const barberLeaderboard = useMemo(() => {
    if (timeframe === 'all' && mergedAllTime.archivedCount > 0) {
      const maxRevenue = Math.max(1, ...mergedAllTime.barberBreakdown.map((r) => r.revenue));
      return mergedAllTime.barberBreakdown
        .map((row) => {
          const loc = localizeStaff(row.id, row.name, row.role);
          return {
            ...row,
            name: loc.name,
            role: loc.role,
            ratingInfo: barberRatings[row.id],
            pct: Math.round((row.revenue / maxRevenue) * 100),
          };
        })
        .sort((a, b) => b.revenue - a.revenue || b.completedCuts - a.completedCuts);
    }
    const rows = staff.map((member) => {
      const loc = localizeStaff(member.id, member.name, member.role);
      const memberBookings = scopedBookings.filter((b) => b.barberId === member.id);
      const completed = memberBookings.filter((b) => b.status === 'completed');
      const revenue = completed.reduce((sum, b) => sum + getBookingNetServiceTotal(b), 0);
      const tips = memberBookings
        .filter((b) => b.status !== 'cancelled')
        .reduce((sum, b) => sum + (b.tipAmount || 0), 0);
      return {
        id: member.id,
        name: loc.name,
        role: loc.role,
        totalBookings: memberBookings.length,
        completedCuts: completed.length,
        revenue,
        tips,
        ratingInfo: barberRatings[member.id],
      };
    });
    const maxRevenue = Math.max(1, ...rows.map((r) => r.revenue));
    return rows
      .sort((a, b) => b.revenue - a.revenue || b.completedCuts - a.completedCuts)
      .map((r) => ({ ...r, pct: Math.round((r.revenue / maxRevenue) * 100) }));
  }, [scopedBookings, staff, barberRatings, timeframe, mergedAllTime, localizeStaff]);

  const handleExportCsv = () => {
    triggerBookingsCsvDownload(bookings);
  };

  return (
    <section aria-label={tr('Business analytics', 'تحليلات الأداء')} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100">
            {tr('Shop Performance & Visual Analytics', 'أداء الصالون والتحليلات المرئية')}
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {tr(
              '30-day daily revenue trend, bookings per barber, peak hours, and popular services.',
              'اتجاه الإيرادات اليومية لـ 30 يوماً، حجوزات كل حلاق، ساعات الذروة، والخدمات الأكثر طلباً.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={tr('Analytics timeframe', 'الفترة الزمنية للتحليلات')}
            className="flex items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-stone-900"
          >
            {(
              [
                ['7d', tr('7 Days', '7 أيام')],
                ['30d', tr('30 Days', '30 يوماً')],
                ['all', tr('All Time', 'كل الأوقات')],
              ] as [AnalyticsTimeframe, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setTimeframe(value)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  timeframe === value
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[40px] px-4 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{tr('Download CSV', 'تنزيل CSV')}</span>
          </button>
        </div>
      </div>

      {/* Preserved Archive Monthly Summaries Banner (All-Time) */}
      {summary.archivedCount > 0 && timeframe === 'all' && (
        <div
          data-testid="analytics-archive-summary-badge"
          className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            {tr('All-Time KPIs & Barber Leaderboard include', 'مؤشرات كل الأوقات وترتيب الحلاقين يشملان')}{' '}
            <strong className="font-bold">{summary.archivedCount}</strong>{' '}
            {tr('archived booking(s) preserved across', 'حجزاً مؤرشفاً محفوظاً عبر')}{' '}
            <strong className="font-bold">{Object.keys(monthlySummaries).length}</strong>{' '}
            {tr('monthly summary record(s).', 'سجل ملخص شهري.')}
          </span>
        </div>
      )}

      {/* Primary KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            {tr('Completed Revenue', 'الإيرادات المكتملة')}
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 tabular-nums mt-1">
            {BRAND.currencySymbol}
            {summary.completedRevenue.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 tabular-nums">
            {summary.completedCount} {tr('completed', 'مكتملة')} · {BRAND.currencySymbol}
            {summary.totalTips.toLocaleString()} {tr('tips', 'إكراميات')}
          </p>
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            {tr('Deposits Held', 'العربون المحصّل')}
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {BRAND.currencySymbol}
            {summary.retainedDeposits.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 tabular-nums">
            {tr('Across', 'عبر')} {summary.total} {tr('bookings', 'حجزاً')}
          </p>
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            {tr('Completion Rate', 'نسبة الإتمام')}
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 tabular-nums mt-1">
            {summary.completionRate}%
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 tabular-nums">
            {summary.cancelledCount} {tr('cancelled', 'ملغاة')}
          </p>
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            {tr('No-Show Rate', 'نسبة عدم الحضور')}
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
            {summary.noShowRate}%
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 tabular-nums">
            {summary.noShowCount} {tr('total no-shows', 'حالات عدم حضور')}
          </p>
        </div>
      </div>

      {/* Analytics Focus Switcher */}
      <div
        role="group"
        aria-label={tr('Filter analytics sections', 'تصفية أقسام التحليلات')}
        data-testid="analytics-focus-pills"
        className="flex flex-wrap items-center gap-1.5"
      >
        {(
          [
            ['all', tr('All Charts', 'كل الرسوم البيانية')],
            ['trends', tr('Booking Trends', 'اتجاهات الحجز')],
            ['revenue', tr('30-Day Revenue', 'إيرادات 30 يوماً')],
            ['barbers', tr('Barbers', 'الحلاقون')],
            ['demand', tr('Peak Hours & Services', 'ساعات الذروة والخدمات')],
          ] as [AnalyticsFocusSection, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setAnalyticsFocus(key)}
            aria-pressed={analyticsFocus === key}
            className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              analyticsFocus === key
                ? 'bg-stone-900 text-white dark:bg-amber-500 dark:text-stone-950 font-bold'
                : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:border-amber-500'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Recharts Visual Section: Booking Trends (Monthly Bookings & Revenue + Seasonal Planning) */}
      {(analyticsFocus === 'all' || analyticsFocus === 'trends') && (
      <section
        data-testid="booking-trends-section"
        aria-label={tr('Booking Trends', 'اتجاهات الحجز')}
        className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100">
              {tr('Booking Trends', 'اتجاهات الحجز')}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {tr(
                'Monthly booking counts and revenue across live & archived months to spot peak hours and seasons',
                'عدد الحجوزات والإيرادات الشهرية عبر الأشهر الحالية والمؤرشفة لمعرفة المواسم وساعات الذروة'
              )}
            </p>
          </div>

          <div
            role="group"
            aria-label={tr('Monthly trend range', 'نطاق الاتجاه الشهري')}
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800 self-start sm:self-auto"
          >
            {([6, 12] as const).map((months) => (
              <button
                key={months}
                type="button"
                onClick={() => setMonthlyRange(months)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  monthlyRange === months
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                {months} {tr('Months', 'أشهر')}
              </button>
            ))}
          </div>
        </div>

        {/* Revenue Growth, Peak Hours & Seasonal Planning Callouts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div
            data-testid="revenue-growth-indicator"
            className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 flex items-center gap-3"
          >
            {revenueGrowth.direction === 'up' ? (
              <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : revenueGrowth.direction === 'down' ? (
              <TrendingDown className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            ) : (
              <Minus className="w-4 h-4 text-stone-500 dark:text-stone-400 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                {tr('Revenue Growth', 'نمو الإيرادات')}
              </p>
              <p className="text-xs sm:text-sm font-bold tabular-nums truncate">
                <span
                  className={
                    revenueGrowth.direction === 'up'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : revenueGrowth.direction === 'down'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-stone-900 dark:text-stone-100'
                  }
                >
                  {revenueGrowth.formattedPercent}
                </span>
                {revenueGrowth.previousMonth && (
                  <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 ms-1">
                    {tr('vs', 'مقابل')} {revenueGrowth.previousMonth.label}
                  </span>
                )}
              </p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums truncate">
                {BRAND.currencySymbol}
                {revenueGrowth.currentRevenue.toLocaleString()} {tr('vs', 'مقابل')} {BRAND.currencySymbol}
                {revenueGrowth.previousRevenue.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 flex items-center gap-3">
            <TrendingUp className="w-4 h-4 text-amber-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                {tr('Peak Month', 'شهر الذروة')}
              </p>
              <p className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums truncate">
                {planningInsights.peakMonth
                  ? `${planningInsights.peakMonth.label} · ${planningInsights.peakMonth.bookings} ${
                      planningInsights.peakMonth.bookings === 1 ? tr('booking', 'حجز') : tr('bookings', 'حجوزات')
                    }`
                  : tr('No bookings yet', 'لا توجد حجوزات بعد')}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 flex items-center gap-3">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                {tr('Peak Hour', 'ساعة الذروة')}
              </p>
              <p className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums truncate">
                {planningInsights.peakHour
                  ? `${planningInsights.peakHour.hour} · ${planningInsights.peakHour.bookings} ${
                      planningInsights.peakHour.bookings === 1 ? tr('booking', 'حجز') : tr('bookings', 'حجوزات')
                    }`
                  : tr('No hourly data yet', 'لا توجد بيانات ساعات بعد')}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 flex items-center gap-3">
            <CalendarRange className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                {tr('Busiest Season', 'الموسم الأكثر ازدحاماً')}
              </p>
              <p className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums truncate">
                {planningInsights.peakSeason
                  ? `${planningInsights.peakSeason.name} · ${BRAND.currencySymbol}${planningInsights.peakSeason.revenue.toLocaleString()}`
                  : tr('No seasonal data yet', 'لا توجد بيانات موسمية بعد')}
              </p>
            </div>
          </div>
        </div>

        <div dir="ltr" className="h-[260px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={monthlyTrendsData} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" strokeOpacity={0.5} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#78716c' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="count"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#78716c' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="revenue"
                orientation="right"
                width={56}
                tickFormatter={(val: number) =>
                  val >= 1000
                    ? `${BRAND.currencySymbol}${Math.round(val / 1000)}k`
                    : `${BRAND.currencySymbol}${val}`
                }
                tick={{ fontSize: 11, fill: '#78716c' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CustomAnalyticsTooltip mode="monthly" />} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar
                yAxisId="count"
                name={tr('Monthly Bookings', 'الحجوزات الشهرية')}
                dataKey="bookings"
                fill="#d97706"
                radius={[6, 6, 0, 0]}
                isAnimationActive={false}
              />
              <Line
                yAxisId="revenue"
                type="monotone"
                name={tr('Monthly Revenue', 'الإيرادات الشهرية')}
                dataKey="projectedRevenue"
                stroke="#10b981"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#10b981' }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>
      )}

      {/* Recharts LineChart: Monthly Revenue Trend from Firestore monthlySummaries */}
      {(analyticsFocus === 'all' || analyticsFocus === 'trends' || analyticsFocus === 'revenue') && (
      <section
        data-testid="monthly-summary-revenue-trend-chart"
        aria-label={tr('Monthly Revenue Trend from Firestore monthlySummaries', 'اتجاه الإيرادات الشهرية من الملخصات المؤرشفة')}
        className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100">
              {tr('Monthly Revenue Trend (Monthly Summaries)', 'اتجاه الإيرادات الشهرية (الملخصات المحفوظة)')}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {tr(
                'Historical monthly revenue line chart driven by preserved Firestore monthlySummaries records.',
                'رسم خطي للإيرادات الشهرية التاريخية بالاعتماد على سجلات الملخصات الشهرية المحفوظة.'
              )}
            </p>
          </div>
          {monthlySummaryTrendData.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
              <span className="font-semibold text-amber-600 dark:text-amber-400">
                {monthlySummaryTrendData.length}{' '}
                {monthlySummaryTrendData.length === 1 ? tr('Month', 'شهر') : tr('Months', 'أشهر')}
              </span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {tr('Total:', 'الإجمالي:')} {BRAND.currencySymbol}
                {monthlySummaryTotals.totalRevenue.toLocaleString()}
              </span>
              <span className="text-stone-500 dark:text-stone-400">
                {tr('Deposits:', 'العربون:')} {BRAND.currencySymbol}
                {monthlySummaryTotals.retainedDeposits.toLocaleString()}
              </span>
            </div>
          )}
        </div>

        {monthlySummaryTrendData.length === 0 ? (
          <div className="h-[220px] rounded-xl border border-dashed border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/60 flex flex-col items-center justify-center text-center px-4 gap-2.5">
            <p className="text-sm font-semibold text-stone-800 dark:text-stone-200">
              {tr('No archived monthly summary records yet', 'لا توجد سجلات ملخصات شهرية مؤرشفة بعد')}
            </p>
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md">
              {tr(
                'When past bookings are archived in Data & Account, monthly rollup totals are saved and plotted on your long-term revenue line here.',
                'عند أرشفة الحجوزات السابقة من تبويب البيانات والحساب، يتم حفظ الإجماليات الشهرية ورسم منحنى الإيرادات طويل المدى هنا.'
              )}
            </p>
            {onOpenDataAccount && (
              <button
                type="button"
                onClick={onOpenDataAccount}
                className="min-h-[36px] px-4 rounded-xl text-xs font-semibold bg-amber-500 text-stone-950 hover:bg-amber-400 transition-colors cursor-pointer"
              >
                {tr('Open Archive & Monthly Rollups', 'فتح الأرشفة والملخصات الشهرية')}
              </button>
            )}
          </div>
        ) : (
          <div dir="ltr" className="h-[260px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={monthlySummaryTrendData}
                margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" strokeOpacity={0.5} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#78716c' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  width={58}
                  tickFormatter={(val: number) =>
                    val >= 1000
                      ? `${BRAND.currencySymbol}${Math.round(val / 1000)}k`
                      : `${BRAND.currencySymbol}${val}`
                  }
                  tick={{ fontSize: 11, fill: '#78716c' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<CustomAnalyticsTooltip mode="monthlySummary" />} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  name={tr('Total Revenue (Incl. Tips)', 'إجمالي الإيرادات (شامل الإكراميات)')}
                  dataKey="totalRevenue"
                  stroke="#d97706"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#d97706' }}
                  activeDot={{ r: 6 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  name={tr('Completed Service Revenue', 'إيرادات الخدمات المكتملة')}
                  dataKey="completedRevenue"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: '#10b981' }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  name={tr('Retained Deposits', 'العربون المحتفظ به')}
                  dataKey="retainedDeposits"
                  stroke="#0284c7"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 3, fill: '#0284c7' }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
      )}

      {/* Recharts Visual Chart 1: 30-Day Daily Revenue Trend */}
      {(analyticsFocus === 'all' || analyticsFocus === 'revenue') && (
      <div
        data-testid="revenue-trend-30d-chart"
        className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
              {tr('Daily Revenue Trend (Last 30 Days)', 'اتجاه الإيرادات اليومية (آخر 30 يوماً)')}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {tr(
                'Daily income from completed & confirmed bookings over the past 30 days',
                'الدخل اليومي من الحجوزات المكتملة والمؤكدة خلال الـ 30 يوماً الماضية'
              )}
            </p>
          </div>
          <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
            {tr('30-Day Income:', 'دخل 30 يوماً:')} {BRAND.currencySymbol}
            {total30DayIncome.toLocaleString()}
          </span>
        </div>

        <div dir="ltr" className="h-[250px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={revenue30DaysData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="cbRevenueTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="cbRevenueTotalFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#d97706" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#d97706" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" strokeOpacity={0.5} />
              <XAxis
                dataKey="label"
                interval={4}
                tick={{ fontSize: 11, fill: '#78716c' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                width={56}
                tickFormatter={(val: number) =>
                  val >= 1000 ? `${BRAND.currencySymbol}${Math.round(val / 1000)}k` : `${BRAND.currencySymbol}${val}`
                }
                tick={{ fontSize: 11, fill: '#78716c' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CustomAnalyticsTooltip mode="revenue30" />} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Area
                type="monotone"
                name={tr('Total Daily Income', 'إجمالي الدخل اليومي')}
                dataKey="totalIncome"
                stroke="#d97706"
                strokeWidth={2.5}
                fill="url(#cbRevenueTotalFill)"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                name={tr('Completed Income', 'الدخل المكتمل')}
                dataKey="completedRevenue"
                stroke="#10b981"
                strokeWidth={2}
                fill="url(#cbRevenueTrendFill)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      )}

      {/* Recharts Visual Charts 2 & 3: Bookings Per Barber + Booking Volume Trend */}
      {(analyticsFocus === 'all' || analyticsFocus === 'barbers' || analyticsFocus === 'trends') && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {(analyticsFocus === 'all' || analyticsFocus === 'barbers') && (
        <div
          data-testid="bookings-per-barber-chart"
          className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                {tr('Bookings Per Barber (Peak Staff)', 'الحجوزات لكل حلاق')}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {tr(
                  'Compare total appointments & completed cuts per stylist',
                  'قارن إجمالي المواعيد والقصات المكتملة لكل حلاق'
                )}
              </p>
            </div>
            {topBarber && topBarber.totalBookings > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                <Trophy className="w-3 h-3" />
                {tr('Top:', 'الأعلى:')} {topBarber.shortName} ({topBarber.totalBookings})
              </span>
            )}
          </div>

          {bookingsPerBarberData.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-xs text-stone-500 dark:text-stone-400">
              {tr('No barbers configured yet.', 'لم يتم إعداد حلاقين بعد.')}
            </div>
          ) : (
            <div dir="ltr" className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={bookingsPerBarberData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" strokeOpacity={0.5} />
                  <XAxis
                    dataKey="shortName"
                    tick={{ fontSize: 11, fill: '#78716c' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#78716c' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<CustomAnalyticsTooltip mode="barbers" />} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    name={tr('Total Bookings', 'إجمالي الحجوزات')}
                    dataKey="totalBookings"
                    fill="#d97706"
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    name={tr('Completed Cuts', 'القصات المكتملة')}
                    dataKey="completedCuts"
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        )}

        {(analyticsFocus === 'all' || analyticsFocus === 'trends') && (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                {tr('Booking Volume Over Time', 'حجم الحجوزات بمرور الوقت')}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {tr(
                  'Daily appointment count across non-cancelled bookings',
                  'عدد المواعيد اليومية للحجوزات غير الملغاة'
                )}
              </p>
            </div>
            <span className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
              {trendsData.reduce((sum, pt) => sum + pt.bookings, 0)} {tr('active bookings shown', 'حجوزات نشطة معروضة')}
            </span>
          </div>

          {trendsData.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-xs text-stone-500 dark:text-stone-400">
              {tr('No booking trend data for this period yet.', 'لا توجد بيانات حجوزات لهذه الفترة بعد.')}
            </div>
          ) : (
            <div dir="ltr" className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendsData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cbBookingTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d97706" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#d97706" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" strokeOpacity={0.6} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#78716c' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#78716c' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<CustomAnalyticsTooltip mode="trend" />} />
                  <Area
                    type="monotone"
                    dataKey="bookings"
                    stroke="#d97706"
                    strokeWidth={2.5}
                    fill="url(#cbBookingTrendFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        )}
      </div>
      )}

      {/* Recharts Visual Charts 4 & 5: Peak Hours + Popular Services */}
      {(analyticsFocus === 'all' || analyticsFocus === 'demand') && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div>
            <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
              {tr('Peak Booking Hours', 'ساعات ذروة الحجز')}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {tr(
                'Hourly demand highlighting busiest chair windows',
                'الطلب حسب الساعة لتحديد أكثر فترات الكراسي ازدحاماً'
              )}
            </p>
          </div>

          {peakHoursData.length === 0 ? (
            <div className="h-[220px] flex items-center justify-center text-xs text-stone-500 dark:text-stone-400">
              {tr('No hourly booking data yet.', 'لا توجد بيانات ساعات حجز بعد.')}
            </div>
          ) : (
            <div dir="ltr" className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={peakHoursData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" strokeOpacity={0.6} />
                  <XAxis
                    dataKey="hour"
                    tick={{ fontSize: 11, fill: '#78716c' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#78716c' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<CustomAnalyticsTooltip mode="hours" />} />
                  <Bar dataKey="bookings" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {peakHoursData.map((entry) => (
                      <Cell
                        key={entry.hour}
                        fill={
                          entry.bookings === maxHourCount && maxHourCount > 0
                            ? '#d97706'
                            : '#a8a29e'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div>
            <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
              {tr('Popular Services Over Time', 'الخدمات الأكثر طلباً')}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {tr(
                'Most booked grooming packages ranked by volume',
                'باقات العناية الأكثر حجزاً مرتبة حسب العدد'
              )}
            </p>
          </div>

          {popularServicesData.length === 0 ? (
            <div className="h-[220px] flex items-center justify-center text-xs text-stone-500 dark:text-stone-400">
              {tr('No service booking data yet.', 'لا توجد بيانات حجوزات للخدمات بعد.')}
            </div>
          ) : (
            <div dir="ltr" className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={popularServicesData}
                  layout="vertical"
                  margin={{ top: 6, right: 16, left: 8, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" strokeOpacity={0.6} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#78716c' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={160}
                    tick={{ fontSize: 11, fill: '#57534e' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<CustomAnalyticsTooltip mode="services" />} />
                  <Bar
                    dataKey="bookings"
                    radius={[0, 6, 6, 0]}
                    fill="#d97706"
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Barber Performance Leaderboard */}
      {(analyticsFocus === 'all' || analyticsFocus === 'barbers') && (
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
          {tr('Barber Revenue & Rating Leaderboard', 'ترتيب الحلاقين حسب الإيرادات والتقييم')}
        </h3>
        {barberLeaderboard.length === 0 ? (
          <p className="text-xs text-stone-500 dark:text-stone-400">{tr('No barbers configured.', 'لا يوجد حلاقون بعد.')}</p>
        ) : (
          <div className="space-y-4">
            {barberLeaderboard.map((row) => (
              <div key={row.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <span className="font-semibold text-stone-900 dark:text-stone-100">
                      {row.name}
                    </span>
                    <span className="text-xs text-stone-500 dark:text-stone-400 ms-2">
                      {row.role}
                      {row.ratingInfo ? ` · ${row.ratingInfo.average}★ (${row.ratingInfo.count})` : ''}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 tabular-nums shrink-0">
                    {row.totalBookings} {tr('bookings', 'حجز')} · {row.completedCuts} {tr('cuts', 'قصة')} · {BRAND.currencySymbol}
                    {row.revenue.toLocaleString()}
                    {row.tips > 0 ? ` (+${BRAND.currencySymbol}${row.tips.toLocaleString()} ${tr('tips', 'إكرامية')})` : ''}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(row.revenue > 0 ? 8 : 0, row.pct)}%`,
                      background: accentStyle,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}
    </section>
  );
}
