import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FlaskConical,
  Globe,
  Mail,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { BRAND } from '../brand';
import { useI18n } from '../i18n';
import type {
  Booking,
  NotificationLogEntry,
  ReminderAutomationConfig,
  ReminderLog,
  ShopSettings,
} from '../types';
import { enrichReminderQueue, type ReminderUrgency } from '../utils/booking';
import { resolveFeatureFlags } from '../utils/features';
import {
  AVAILABLE_TIMEZONES,
  DEFAULT_SHOP_TIMEZONE,
  dispatchTestNotification,
  enablePushNotificationsOnDevice,
} from '../utils/notifications';

interface OwnerRemindersCenterProps {
  reminders: ReminderLog[];
  notificationLogs?: NotificationLogEntry[];
  bookings: Booking[];
  settings: ShopSettings;
  onUpdateSettings: (settings: ShopSettings) => void;
  onMarkReminderSent: (reminderId: string) => void;
  onBatchMarkRemindersSent?: (reminderIds: string[]) => void;
  onNotificationLogsSynced?: (logs: NotificationLogEntry[]) => void;
}

type QueueFilter = 'due_now' | 'active' | 'upcoming' | 'sent' | 'skipped';
type LogFilter = 'all' | 'sent' | 'error' | 'simulated';
type SubView = 'queue' | 'rules' | 'logs';
type TemplateKey = 'before30m' | 'before24h' | 'before2h' | 'thankYou';

const VARIABLE_TOKENS = ['{name}', '{service}', '{barber}', '{time}', '{date}', '{code}', '{shop}'];

export function OwnerRemindersCenter({
  reminders,
  notificationLogs = [],
  bookings,
  settings,
  onUpdateSettings,
  onMarkReminderSent,
  onBatchMarkRemindersSent,
  onNotificationLogsSynced,
}: OwnerRemindersCenterProps) {
  const { isAr, tr, shopName, localizeNotificationEvent } = useI18n();
  const [subView, setSubView] = useState<SubView>('queue');
  const [filter, setFilter] = useState<QueueFilter>('active');
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingTemplate, setEditingTemplate] = useState<TemplateKey>('before30m');
  const [batchNotice, setBatchNotice] = useState<string | null>(null);
  const [devicePushNotice, setDevicePushNotice] = useState<string | null>(null);
  const [testNotice, setTestNotice] = useState<string | null>(null);
  const [isSendingTest, setIsSendingTest] = useState(false);

  const stageLabel = (type: ReminderLog['type']) => {
    switch (type) {
      case '24h_before':
        return tr('24h Confirmation', 'تأكيد قبل 24 ساعة');
      case '2h_before':
        return tr('2h Pre-Visit', 'قبل الموعد بساعتين');
      case 'thank_you':
        return tr('Post-Cut Thank You', 'رسالة شكر وتقييم');
      case 'waitlist_open':
        return tr('Waitlist Slot Alert', 'تنبيه قائمة الانتظار');
      case 'recut_nudge':
        return tr('Re-Cut Cycle Nudge', 'تذكير القصة القادمة');
      default:
        return type;
    }
  };

  const featureFlags = useMemo(() => resolveFeatureFlags(settings), [settings]);

  const config: ReminderAutomationConfig = {
    channel:
      settings.reminderConfig?.channel ??
      (BRAND.reminders.channel as 'WhatsApp' | 'SMS' | 'Email'),
    timezone: settings.reminderConfig?.timezone || BRAND.reminders.timezone || DEFAULT_SHOP_TIMEZONE,
    send30mBefore: settings.reminderConfig?.send30mBefore ?? true,
    shortLeadMinutes:
      settings.reminderConfig?.shortLeadMinutes ??
      (BRAND.reminders as { shortLeadMinutes?: number }).shortLeadMinutes ??
      30,
    send24hBefore: settings.reminderConfig?.send24hBefore ?? true,
    longLeadHours:
      settings.reminderConfig?.longLeadHours ??
      (BRAND.reminders as { longLeadHours?: number }).longLeadHours ??
      24,
    send2hBefore: settings.reminderConfig?.send2hBefore ?? true,
    sendThankYouAfter: settings.reminderConfig?.sendThankYouAfter ?? true,
    autoSkipCancelled: settings.reminderConfig?.autoSkipCancelled ?? true,
    autoNotifyWaitlist: settings.reminderConfig?.autoNotifyWaitlist ?? true,
    noShowRiskAlerts: settings.reminderConfig?.noShowRiskAlerts ?? true,
    whatsappTemplateName:
      settings.reminderConfig?.whatsappTemplateName ||
      BRAND.reminders.whatsappTemplateName ||
      'appointment_reminder',
    ownerAlertsEnabled: settings.reminderConfig?.ownerAlertsEnabled ?? true,
    alertOnNewBooking: settings.reminderConfig?.alertOnNewBooking ?? true,
    alertOnCancellation: settings.reminderConfig?.alertOnCancellation ?? true,
    alertOnRefundRequest: settings.reminderConfig?.alertOnRefundRequest ?? true,
    ownerAlertEmail: settings.reminderConfig?.ownerAlertEmail ?? BRAND.ownerEmail ?? '',
  };

  const templates: Record<TemplateKey, string> = {
    before30m:
      settings.reminderTemplates?.before30m ??
      BRAND.reminders.templates.before30m ??
      'Hi {name}, your {service} with {barber} at {shop} starts at {time}. See you soon!',
    before24h:
      settings.reminderTemplates?.before24h ?? BRAND.reminders.templates.before24h,
    before2h:
      settings.reminderTemplates?.before2h ?? BRAND.reminders.templates.before2h,
    thankYou:
      settings.reminderTemplates?.thankYou ?? BRAND.reminders.templates.thankYou,
  };

  const enriched = useMemo(
    () => enrichReminderQueue(reminders, bookings, new Date(), config.autoSkipCancelled),
    [reminders, bookings, config.autoSkipCancelled]
  );

  const counts = useMemo(() => {
    const summary: Record<ReminderUrgency, number> = {
      due_now: 0,
      upcoming: 0,
      sent: 0,
      skipped: 0,
    };
    for (const item of enriched) {
      summary[item.urgency] += 1;
    }
    return summary;
  }, [enriched]);

  const filteredQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enriched.filter((item) => {
      if (filter === 'due_now' && item.urgency !== 'due_now') return false;
      if (filter === 'upcoming' && item.urgency !== 'upcoming') return false;
      if (filter === 'sent' && item.urgency !== 'sent') return false;
      if (filter === 'skipped' && item.urgency !== 'skipped') return false;
      if (filter === 'active' && (item.urgency === 'sent' || item.urgency === 'skipped')) {
        return false;
      }
      if (!q) return true;
      return (
        item.log.customerName.toLowerCase().includes(q) ||
        item.log.customerPhone.toLowerCase().includes(q) ||
        item.log.bookingCode.toLowerCase().includes(q)
      );
    });
  }, [enriched, filter, searchQuery]);

  const filteredLogs = useMemo(() => {
    return notificationLogs.filter((entry) => {
      if (logFilter === 'sent') return entry.status === 'sent' || entry.status === 'retried_sent';
      if (logFilter === 'error') return entry.status === 'error';
      if (logFilter === 'simulated') return entry.status === 'simulated';
      return true;
    });
  }, [notificationLogs, logFilter]);

  const errorLogCount = useMemo(
    () => notificationLogs.filter((l) => l.status === 'error').length,
    [notificationLogs]
  );

  const dueIds = useMemo(
    () => enriched.filter((i) => i.urgency === 'due_now').map((i) => i.log.id),
    [enriched]
  );

  const updateConfig = (patch: Partial<ReminderAutomationConfig>) => {
    onUpdateSettings({
      ...settings,
      reminderConfig: {
        ...config,
        ...patch,
      },
    });
  };

  const updateTemplate = (key: TemplateKey, value: string) => {
    onUpdateSettings({
      ...settings,
      reminderTemplates: {
        ...templates,
        [key]: value,
      },
    });
  };

  const handleDispatchDue = () => {
    if (dueIds.length === 0) return;
    if (onBatchMarkRemindersSent) {
      onBatchMarkRemindersSent(dueIds);
    } else {
      for (const id of dueIds) {
        onMarkReminderSent(id);
      }
    }
    setBatchNotice(
      isAr
        ? `تم إرسال ${dueIds.length} تذكير مستحق عبر ${config.channel}.`
        : `Dispatched ${dueIds.length} due ${config.channel} reminder${dueIds.length === 1 ? '' : 's'}.`
    );
    setTimeout(() => setBatchNotice(null), 5000);
  };

  const handleEnableDevicePush = async () => {
    const res = await enablePushNotificationsOnDevice({
      role: 'owner',
      ownerEmail: config.ownerAlertEmail || BRAND.ownerEmail,
    });
    setDevicePushNotice(res.message);
  };

  const handleSendTest = async () => {
    if (isSendingTest) return;
    setIsSendingTest(true);
    setTestNotice(null);
    try {
      const result = await dispatchTestNotification({
        settings,
        shopName,
      });
      onNotificationLogsSynced?.(result.logs);
      setTestNotice(result.statusText);
    } finally {
      setIsSendingTest(false);
    }
  };

  const samplePreview = templates[editingTemplate]
    .replace(/\{name\}/g, tr('Saud Al-Mansour', 'سعود المنصور'))
    .replace(/\{service\}/g, tr('Signature Skin Fade', 'قصة وتدريج دقيق'))
    .replace(/\{barber\}/g, tr('Fahad Al-Qahtani', 'فهد القحطاني'))
    .replace(/\{time\}/g, '14:00')
    .replace(/\{date\}/g, '2026-11-16')
    .replace(/\{code\}/g, 'SC-2041')
    .replace(/\{shop\}/g, shopName);

  const browserNotifPermission =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  return (
    <section aria-label={tr('Intelligent Reminders Center', 'مركز التذكيرات والتنبيهات')} className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <BellRing className="w-5 h-5 text-amber-500" />
            <span>{tr('Notifications, Alerts & Reminder Automation', 'الإشعارات والتنبيهات وأتمتة التذكير')}</span>
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {tr(
              `Owner push/email alerts, 5-minute scheduled customer reminders (${config.timezone}), and delivery logs.`,
              `تنبيهات فورية وبريدية للمالك، تذكيرات مجدولة كل 5 دقائق للعملاء (${config.timezone})، وسجل الإرسال.`
            )}
          </p>
        </div>

        <div className="inline-flex flex-wrap sm:flex-nowrap items-center p-1 rounded-2xl sm:rounded-full bg-stone-100 dark:bg-[#13110e] border border-stone-200 dark:border-stone-800 self-start xl:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setSubView('queue')}
            className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              subView === 'queue'
                ? 'bg-amber-500 text-stone-950'
                : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            {tr('Dispatch Queue', 'قائمة الإرسال')} ({counts.due_now + counts.upcoming})
          </button>
          <button
            type="button"
            onClick={() => setSubView('rules')}
            className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
              subView === 'rules'
                ? 'bg-amber-500 text-stone-950'
                : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>{tr('Alerts & Templates', 'التنبيهات والقوالب')}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('logs')}
            className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
              subView === 'logs'
                ? 'bg-amber-500 text-stone-950'
                : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>{tr('Notification Log', 'سجل الإشعارات')} ({notificationLogs.length})</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#13110e] border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">{tr('Due Now', 'مستحق الآن')}</p>
          <p className="font-display text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
            {counts.due_now}
          </p>
        </div>
        <div className="bg-white dark:bg-[#13110e] border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">{tr('Owner Alerts', 'تنبيهات المالك')}</p>
          <p className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 mt-1">
            {config.ownerAlertsEnabled ? tr('Active', 'مفعّل') : tr('Paused', 'متوقف')}
          </p>
        </div>
        <div className="bg-white dark:bg-[#13110e] border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">{tr('Log Entries', 'السجلات')}</p>
          <p className="font-display text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {notificationLogs.length}
          </p>
        </div>
        <div className="bg-white dark:bg-[#13110e] border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">{tr('Delivery Errors', 'أخطاء الإرسال')}</p>
          <p className="font-display text-xl sm:text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-1">
            {errorLogCount}
          </p>
        </div>
      </div>

      {batchNotice && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{batchNotice}</span>
        </div>
      )}

      {subView === 'queue' && (
        <div className="bg-white dark:bg-[#13110e] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
          {/* Controls Row */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['active', `${tr('Action Queue', 'قائمة التنفيذ')} (${counts.due_now + counts.upcoming})`],
                  ['due_now', `${tr('Due Now', 'مستحق الآن')} (${counts.due_now})`],
                  ['upcoming', `${tr('Upcoming', 'القادم')} (${counts.upcoming})`],
                  ['sent', `${tr('Sent', 'مُرسل')} (${counts.sent})`],
                  ['skipped', `${tr('Skipped', 'تم تجاوزه')} (${counts.skipped})`],
                ] as [QueueFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    filter === key
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr('Search client or SC code...', 'ابحث بالعميل أو رمز SC...')}
                  className="w-full sm:w-56 min-h-[40px] ps-9 pe-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs text-stone-900 dark:text-stone-100"
                />
              </div>
              <button
                type="button"
                disabled={dueIds.length === 0}
                onClick={handleDispatchDue}
                className="min-h-[40px] px-4 rounded-xl text-xs font-bold bg-amber-500 text-stone-950 hover:bg-amber-400 disabled:opacity-45 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{tr('Dispatch All Due', 'إرسال كل المستحق')} ({dueIds.length})</span>
              </button>
            </div>
          </div>

          {/* Queue Cards */}
          {filteredQueue.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                {tr('No reminders in this view', 'لا توجد تذكيرات في هذا العرض')}
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {tr(
                  'All upcoming appointments and post-visit follow-ups are automatically tracked here.',
                  'تتم متابعة جميع المواعيد القادمة ومتابعات ما بعد الزيارة هنا تلقائياً.'
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQueue.map(({ log, booking, urgency, riskLevel, hoursUntilScheduled, whatsappUrl }) => {
                const apptSummary = booking
                  ? `${booking.date} · ${booking.time} · ${booking.barberName}`
                  : log.appointmentDate && log.appointmentTime
                  ? `${log.appointmentDate} · ${log.appointmentTime}${log.barberName ? ` · ${log.barberName}` : ''}`
                  : `${tr('Scheduled', 'مجدول')} ${new Date(log.scheduledFor).toLocaleString(isAr ? 'ar-SA' : 'en-SA')}`;

                return (
                  <div
                    key={log.id}
                    className={`p-4 rounded-2xl border transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                      urgency === 'due_now'
                        ? 'bg-amber-50/50 dark:bg-amber-950/15 border-amber-300/70 dark:border-amber-700/60'
                        : urgency === 'skipped'
                        ? 'bg-stone-50/70 dark:bg-stone-950/60 border-stone-200 dark:border-stone-800 opacity-70'
                        : 'bg-stone-50 dark:bg-stone-950 border-stone-200/80 dark:border-stone-800'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                        <span className="px-2.5 py-0.5 rounded-full bg-stone-200 dark:bg-stone-800 text-stone-800 dark:text-stone-200">
                          {stageLabel(log.type)}
                        </span>
                        <span className="font-mono text-stone-500 dark:text-stone-400">
                          {log.bookingCode}
                        </span>

                        {urgency === 'due_now' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500 text-stone-950">
                            <Clock className="w-3 h-3" />
                            {tr('Due Now', 'مستحق الآن')}
                          </span>
                        )}
                        {urgency === 'upcoming' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 tabular-nums">
                            <Clock className="w-3 h-3" />
                            {hoursUntilScheduled > 24
                              ? tr(`In ${Math.round(hoursUntilScheduled / 24)}d`, `خلال ${Math.round(hoursUntilScheduled / 24)} يوم`)
                              : tr(`In ${Math.max(1, Math.round(hoursUntilScheduled))}h`, `خلال ${Math.max(1, Math.round(hoursUntilScheduled))} ساعة`)}
                          </span>
                        )}
                        {urgency === 'sent' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" />
                            {tr('Sent', 'تم الإرسال')}
                          </span>
                        )}
                        {urgency === 'skipped' && (
                          <span className="px-2.5 py-0.5 rounded-full bg-stone-200 dark:bg-stone-800 text-stone-500">
                            {tr('Auto-Skipped', 'تجاوز تلقائي')} ({booking?.status || 'cancelled'})
                          </span>
                        )}

                        {config.noShowRiskAlerts && riskLevel === 'needs_confirmation' && urgency !== 'skipped' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300">
                            <ShieldAlert className="w-3 h-3" />
                            {tr('Unconfirmed · High Risk', 'غير مؤكد · يتطلب متابعة')}
                          </span>
                        )}
                        {config.noShowRiskAlerts && riskLevel === 'secured' && urgency !== 'skipped' && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {tr('Deposit Secured', 'العربون مؤمّن')}
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
                        {log.customerName}{' '}
                        <span className="font-normal text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                          · {log.customerPhone} · {apptSummary}
                        </span>
                      </p>

                      <p className="text-xs text-stone-700 dark:text-stone-300 bg-white dark:bg-stone-900/80 border border-stone-200/70 dark:border-stone-800 rounded-xl px-3 py-2 leading-relaxed">
                        {log.message}
                      </p>
                    </div>

                    <div className="flex sm:flex-row items-center gap-2 shrink-0">
                      {urgency !== 'skipped' && (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[40px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{tr('WhatsApp', 'واتساب')}</span>
                        </a>
                      )}

                      <button
                        type="button"
                        disabled={log.sent || urgency === 'skipped'}
                        onClick={() => onMarkReminderSent(log.id)}
                        className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                          log.sent
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                            : urgency === 'skipped'
                            ? 'bg-stone-200 dark:bg-stone-800 text-stone-500 cursor-not-allowed'
                            : 'bg-amber-500 text-stone-950 hover:bg-amber-400 cursor-pointer'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {log.sent
                            ? tr('Delivered', 'تم التوصيل')
                            : urgency === 'skipped'
                            ? tr('Skipped', 'تم التجاوز')
                            : tr('Mark Sent', 'تأكيد الإرسال')}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subView === 'rules' && (
        <div className="space-y-6">
          {/* Owner Instant Alerts & Device Push */}
          <div className="bg-white dark:bg-[#13110e] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-500" />
                  <span>{tr('Owner Instant Alerts (Push + Email Backup)', 'تنبيهات المالك الفورية (إشعار + بريد احتياطي)')}</span>
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  {tr(
                    'Notifies the owner immediately on new bookings, cancellations, and refund requests.',
                    'ينبه المالك فوراً عند الحجوزات الجديدة أو الإلغاء أو طلبات الاسترداد.'
                  )}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(config.ownerAlertsEnabled)}
                onClick={() => updateConfig({ ownerAlertsEnabled: !config.ownerAlertsEnabled })}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  config.ownerAlertsEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                }`}
              >
                {config.ownerAlertsEnabled ? tr('Alerts ON', 'التنبيهات مفعّلة') : tr('Alerts OFF', 'التنبيهات متوقفة')}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {(
                [
                  ['alertOnNewBooking', tr('New Bookings', 'حجوزات جديدة'), tr('Push & backup email when a cut is booked.', 'إشعار فوري وبريد عند حجز أي موعد.')],
                  ['alertOnCancellation', tr('Cancellations', 'الإلغاءات'), tr('Instant alert if a customer cancels.', 'تنبيه فوري إذا ألغى العميل موعده.')],
                  ['alertOnRefundRequest', tr('Refund Requests', 'طلبات الاسترداد'), tr('Alert when a client submits bank details.', 'تنبيه عند إرسال العميل بيانات التحويل للاسترداد.')],
                ] as [keyof ReminderAutomationConfig, string, string][]
              ).map(([key, title, desc]) => (
                <label
                  key={key}
                  className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 flex items-start justify-between gap-2.5 cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">{title}</p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">{desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(config[key])}
                    onChange={(e) => updateConfig({ [key]: e.target.checked })}
                    className="mt-0.5 h-4 w-4 accent-amber-500 rounded shrink-0"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end pt-1">
              <div className="lg:col-span-5">
                <label
                  htmlFor="owner-alert-email"
                  className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1"
                >
                  {tr('Backup Owner Alert Email', 'بريد التنبيهات الاحتياطي للمالك')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="owner-alert-email"
                    type="email"
                    value={config.ownerAlertEmail || ''}
                    onChange={(e) => updateConfig({ ownerAlertEmail: e.target.value })}
                    placeholder={BRAND.ownerEmail || 'owner@smartcuts.sa'}
                    className="w-full min-h-[42px] ps-9 pe-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleEnableDevicePush}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-bold bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BellRing className="w-4 h-4" />
                  <span>
                    {browserNotifPermission === 'granted'
                      ? tr('Push Enabled on This Device', 'تم تفعيل الإشعارات على هذا الجهاز')
                      : tr('Enable Notifications on This Device', 'تفعيل الإشعارات على هذا الجهاز')}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isSendingTest}
                  onClick={handleSendTest}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-bold bg-amber-500 text-stone-950 hover:bg-amber-400 disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FlaskConical className="w-4 h-4" />
                  <span>
                    {isSendingTest
                      ? tr('Sending Test...', 'جارٍ إرسال التجربة...')
                      : tr('Send Test Notification', 'إرسال إشعار تجريبي')}
                  </span>
                </button>
              </div>
            </div>

            {(devicePushNotice || testNotice) && (
              <div className="space-y-1.5">
                {devicePushNotice && (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3.5 py-2">
                    {devicePushNotice}
                  </p>
                )}
                {testNotice && (
                  <p className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl px-3.5 py-2">
                    {testNotice}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Timing, Timezone & Template Studio */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Smart Rules & Timezone */}
            <div className="lg:col-span-5 bg-white dark:bg-[#13110e] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                {tr('Scheduler Rules & Timezone', 'قواعد الجدولة والمنطقة الزمنية')}
              </h3>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="col-span-2">
                  <label
                    htmlFor="shop-timezone-select"
                    className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1"
                  >
                    {tr('Shop Timezone', 'المنطقة الزمنية للصالون')}
                  </label>
                  <div className="relative">
                    <Globe className="w-4 h-4 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2" />
                    <select
                      id="shop-timezone-select"
                      value={config.timezone || DEFAULT_SHOP_TIMEZONE}
                      onChange={(e) => updateConfig({ timezone: e.target.value })}
                      className="w-full min-h-[40px] ps-9 pe-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs font-semibold text-stone-900 dark:text-stone-100"
                    >
                      {AVAILABLE_TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="short-lead-mins"
                    className="block text-[11px] font-medium text-stone-500 dark:text-stone-400 mb-1"
                  >
                    {tr('Short Lead (mins)', 'تذكير قريب (دقيقة)')}
                  </label>
                  <input
                    id="short-lead-mins"
                    type="number"
                    min={5}
                    max={120}
                    value={config.shortLeadMinutes ?? 30}
                    onChange={(e) =>
                      updateConfig({ shortLeadMinutes: Math.max(5, Number(e.target.value) || 30) })
                    }
                    className="w-full min-h-[38px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="long-lead-hours"
                    className="block text-[11px] font-medium text-stone-500 dark:text-stone-400 mb-1"
                  >
                    {tr('24h Lead (hrs)', 'تذكير مبكر (ساعة)')}
                  </label>
                  <input
                    id="long-lead-hours"
                    type="number"
                    min={1}
                    max={72}
                    value={config.longLeadHours ?? 24}
                    onChange={(e) =>
                      updateConfig({ longLeadHours: Math.max(1, Number(e.target.value) || 24) })
                    }
                    className="w-full min-h-[38px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs tabular-nums"
                  />
                </div>

                <div className="col-span-2">
                  <label
                    htmlFor="whatsapp-template-name"
                    className="block text-[11px] font-medium text-stone-500 dark:text-stone-400 mb-1"
                  >
                    {tr('WhatsApp Approved Utility Template Name', 'اسم قالب واتساب المعتمد')}
                  </label>
                  <input
                    id="whatsapp-template-name"
                    type="text"
                    value={config.whatsappTemplateName || 'appointment_reminder'}
                    onChange={(e) => updateConfig({ whatsappTemplateName: e.target.value })}
                    className="w-full min-h-[38px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs font-mono"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 flex items-center justify-between gap-2 text-xs">
                <span className="text-stone-600 dark:text-stone-300 font-medium">
                  {tr('WhatsApp Cloud API Reminders', 'تذكيرات واتساب التلقائية')}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    featureFlags.whatsappCloudReminders
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  {featureFlags.whatsappCloudReminders
                    ? tr('Active (Feature Controls)', 'مفعّل (التحكم بالمزايا)')
                    : tr('Paused by Default', 'متوقف افتراضياً')}
                </span>
              </div>

              <div className="space-y-2 pt-1">
                {(
                  [
                    ['send30mBefore', tr('30-Min Automated Cloud Reminder', 'تذكير آلي قبل 30 دقيقة'), tr('Runs every 5 mins for confirmed bookings.', 'يعمل كل 5 دقائق للحجوزات المؤكدة.')],
                    ['send24hBefore', tr('24-Hour Confirmation Check', 'تأكيد قبل 24 ساعة'), tr('Optional day-before customer reminder.', 'تذكير اختياري للعميل قبل الموعد بيوم.')],
                    ['sendThankYouAfter', tr('Post-Cut Thank You & Review', 'شكر وتقييم بعد الزيارة'), tr('Captures 5-star reviews after service ends.', 'يجمع تقييمات النجوم بعد انتهاء الخدمة.')],
                    ['autoSkipCancelled', tr('Auto-Skip Cancelled & Completed', 'تجاوز الملغاة والمكتملة تلقائياً'), tr('Never sends alerts for voided or finished cuts.', 'لا يرسل تنبيهات للمواعيد الملغاة أو المنتهية.')],
                    ['autoNotifyWaitlist', tr('Waitlist Slot-Open Alerts', 'تنبيهات توفر موعد في قائمة الانتظار'), tr('Instantly alerts waitlisted clients when slots open.', 'ينبه عملاء الانتظار فور توفر موعد شاغر.')],
                    ['noShowRiskAlerts', tr('Highlight Unconfirmed Risk', 'تمييز المواعيد غير المؤكدة'), tr('Flags pay-on-arrival bookings needing confirmation.', 'يميز حجوزات الدفع عند الوصول التي تحتاج تأكيداً.')],
                  ] as [keyof ReminderAutomationConfig, string, string][]
                ).map(([key, title, desc]) => {
                  const enabled = Boolean(config[key]);
                  return (
                    <label
                      key={key}
                      className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800 flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">{title}</p>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">{desc}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) => updateConfig({ [key]: e.target.checked })}
                        className="mt-1 h-4 w-4 accent-amber-500 rounded shrink-0"
                      />
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Template Studio */}
            <div className="lg:col-span-7 bg-white dark:bg-[#13110e] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>{tr('Message Template Studio', 'استوديو قوالب الرسائل')}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    const fallback =
                      BRAND.reminders.templates[editingTemplate] ||
                      'Hi {name}, your {service} with {barber} at {shop} starts at {time}. See you soon!';
                    updateTemplate(editingTemplate, fallback);
                  }}
                  className="text-xs font-semibold text-stone-500 hover:text-amber-500 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{tr('Reset Default', 'استعادة الافتراضي')}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['before30m', tr(`${config.shortLeadMinutes ?? 30}m Before`, `قبل ${config.shortLeadMinutes ?? 30} دقيقة`)],
                    ['before24h', tr(`${config.longLeadHours ?? 24}h Before`, `قبل ${config.longLeadHours ?? 24} ساعة`)],
                    ['before2h', tr('2h Queue', 'قبل ساعتين')],
                    ['thankYou', tr('Post-Cut Thank You', 'شكر بعد الزيارة')],
                  ] as [TemplateKey, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setEditingTemplate(key)}
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      editingTemplate === key
                        ? 'bg-amber-500 text-stone-950'
                        : 'bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div>
                <label
                  htmlFor="reminder-template-editor"
                  className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1.5"
                >
                  {tr('Editable Reminder Copy', 'نص التذكير القابل للتعديل')}
                </label>
                <textarea
                  id="reminder-template-editor"
                  rows={4}
                  value={templates[editingTemplate]}
                  onChange={(e) => updateTemplate(editingTemplate, e.target.value)}
                  className="w-full p-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                />
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="text-[11px] text-stone-400">{tr('Insert variable:', 'إدراج متغير:')}</span>
                  {VARIABLE_TOKENS.map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => updateTemplate(editingTemplate, `${templates[editingTemplate]} ${tok}`.trim())}
                      className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[11px] font-mono text-stone-700 dark:text-amber-300 hover:border-amber-500 cursor-pointer"
                    >
                      {tok}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                  {tr('Live Preview', 'معاينة مباشرة')} ({config.timezone})
                </p>
                <p className="text-xs text-stone-700 dark:text-stone-200 leading-relaxed">
                  {samplePreview}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {subView === 'logs' && (
        <div className="space-y-4">
          <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-bold">
              {tr(`35-Minute End-to-End Test Steps (${config.timezone})`, `خطوات اختبار التذكير التلقائي (${config.timezone})`)}
            </p>
            <p className="leading-relaxed">
              {tr(
                '1) Click Enable Notifications on This Device in Alerts & Templates. 2) Create a test booking scheduled 35 minutes from now (with Push and/or Email checked). 3) Within 5 minutes, the scheduled function dispatches the reminder once and logs the delivery result below.',
                '١) اضغط «تفعيل الإشعارات على هذا الجهاز» في التنبيهات والقوالب. ٢) أنشئ حجزاً تجريبياً بعد ٣٥ دقيقة مع تفعيل التنبيهات. ٣) خلال ٥ دقائق يتم إرسال التذكير تلقائياً وتسجيل النتيجة أدناه.'
              )}
            </p>
          </div>

          <div className="bg-white dark:bg-[#13110e] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', `${tr('All Logs', 'كل السجلات')} (${notificationLogs.length})`],
                    ['sent', tr('Delivered', 'تم التوصيل')],
                    ['error', `${tr('Errors', 'أخطاء')} (${errorLogCount})`],
                    ['simulated', tr('Local Preview', 'معاينة محلية')],
                  ] as [LogFilter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setLogFilter(key)}
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      logFilter === key
                        ? 'bg-amber-500 text-stone-950'
                        : 'bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="py-10 text-center space-y-1">
                <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  {tr('No notification logs yet', 'لا توجد سجلات إشعارات بعد')}
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {tr(
                    'Booking alerts, test notifications, and 30m/24h customer reminder results will appear here.',
                    'ستظهر هنا تنبيهات الحجوزات والإشعارات التجريبية ونتائج تذكيرات العملاء.'
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                        <span
                          className={`px-2 py-0.5 rounded-full ${
                            entry.status === 'error'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : entry.status === 'retried_sent' || entry.status === 'sent'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {entry.status === 'retried_sent'
                            ? tr('Sent (Retried)', 'مُرسل (إعادة)')
                            : entry.status === 'sent'
                            ? tr('Sent', 'تم الإرسال')
                            : entry.status === 'error'
                            ? tr('Error', 'خطأ')
                            : tr('Logged Locally', 'مسجل محلياً')}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-200">
                          {entry.channel}
                        </span>
                        <span className="text-stone-500 dark:text-stone-400 font-mono">
                          {localizeNotificationEvent(entry.eventType)}
                        </span>
                        {entry.bookingCode && (
                          <span className="font-mono text-stone-600 dark:text-stone-300">
                            {entry.bookingCode}
                          </span>
                        )}
                      </div>
                      <span className="text-stone-400 tabular-nums">
                        {new Date(entry.createdAt).toLocaleString(isAr ? 'ar-SA' : 'en-SA')}
                      </span>
                    </div>

                    <p className="text-xs text-stone-800 dark:text-stone-200">{entry.message}</p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {tr('Recipient:', 'المستلم:')} <strong>{entry.recipientLabel}</strong> ({entry.recipientType})
                    </p>
                    {entry.error && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{entry.error}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
