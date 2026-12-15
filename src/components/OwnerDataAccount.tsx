import { useMemo, useState } from 'react';
import {
  Archive,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Database,
  Download,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserX,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BRAND } from '../brand';
import { useI18n } from '../i18n';
import type {
  ActivityActionType,
  ActivityLogEntry,
  Booking,
  ChatMessage,
  MemberProfile,
  MonthlyArchiveSummary,
  NotificationLogEntry,
  QueueEntry,
  ReminderLog,
  ShopSettings,
  SoftDeleteRecoveryRecord,
  SoftDeleteScopeKey,
  SoundNotificationConfig,
  WaitlistEntry,
} from '../types';
import { triggerBookingsCsvDownload } from '../utils/booking';
import { trackActivityLogExport } from '../utils/analytics';
import {
  buildBookingRecordsLedger,
  triggerBookingRecordsCsvDownload,
} from '../utils/notifications';
import {
  buildCustomerDirectory,
  createActivityLogEntry,
  isRecoveryWindowExpired,
  partitionBookingsForArchive,
  refreshLocalAppDataCache,
  triggerActivityLogsCsvDownload,
  type ArchivePreset,
  type BatchProgressState,
  type CustomerDirectoryEntry,
} from '../utils/dataManagement';
import {
  getActiveOwnerActorEmail,
  verifyOwnerReauth,
} from '../utils/storage';

interface OwnerDataAccountProps {
  bookings: Booking[];
  members: MemberProfile[];
  waitlist: WaitlistEntry[];
  queueEntries: QueueEntry[];
  chatMessages: ChatMessage[];
  reminders: ReminderLog[];
  settings: ShopSettings;
  monthlySummaries: Record<string, MonthlyArchiveSummary>;
  activityLogs: ActivityLogEntry[];
  notificationLogs: NotificationLogEntry[];
  soundConfig: SoundNotificationConfig;
  softDeleteBackup: SoftDeleteRecoveryRecord | null;
  accentStyle: string;
  isTesterSession?: boolean;
  testerLabel?: string;
  onUpdateSoundConfig: (next: SoundNotificationConfig) => void;
  onTestSoundAlert: (kind: 'alert' | 'complete') => { soundPlayed: boolean; vibrated: boolean };
  onOpenNotificationBoard?: () => void;
  onLogActivity: (entry: ActivityLogEntry) => Promise<void> | void;
  onRefreshAppData: () => Promise<void> | void;
  onArchiveBookings: (input: {
    eligibleBookings: Booking[];
    protectedSkippedCount: number;
    cutoffLabel: string;
    fromDate?: string;
    toDate: string;
    onProgress: (p: BatchProgressState) => void;
  }) => Promise<void>;
  onAnonymizeCustomer: (input: {
    target: CustomerDirectoryEntry;
    onProgress: (p: BatchProgressState) => void;
  }) => Promise<{ anonRefCode: string }>;
  onSoftResetAccount: (input: {
    scopes: SoftDeleteScopeKey[];
    confirmShopName: string;
    csvExported: boolean;
    actorEmail: string;
    onProgress: (p: BatchProgressState) => void;
  }) => Promise<void>;
  onRestoreSoftReset: (input: {
    backup: SoftDeleteRecoveryRecord;
    actorEmail: string;
    onProgress: (p: BatchProgressState) => void;
  }) => Promise<void>;
  onPurgeSoftReset: (input: {
    backupId?: string;
    actorEmail: string;
  }) => Promise<void>;
}

const ACTION_BADGE_META: Record<
  ActivityActionType,
  { label: string; labelAr: string; className: string }
> = {
  refresh_app_data: {
    label: 'Cache Refresh',
    labelAr: 'تحديث الذاكرة المؤقتة',
    className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  archive_old_bookings: {
    label: 'Archive Bookings',
    labelAr: 'أرشفة الحجوزات',
    className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  anonymize_customer: {
    label: 'Privacy Scrub',
    labelAr: 'إخفاء بيانات العميل',
    className: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
  },
  soft_reset_account: {
    label: 'Soft Reset',
    labelAr: 'إعادة ضبط مرنة',
    className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  restore_account_data: {
    label: 'Data Restored',
    labelAr: 'استعادة البيانات',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  purge_expired_backup: {
    label: 'Backup Purged',
    labelAr: 'حذف النسخة الاحتياطية',
    className: 'bg-stone-500/20 text-stone-700 dark:text-stone-300',
  },
};

export function OwnerDataAccount({
  bookings,
  members,
  waitlist,
  queueEntries,
  settings,
  monthlySummaries,
  activityLogs,
  notificationLogs,
  soundConfig,
  softDeleteBackup,
  accentStyle,
  isTesterSession = false,
  testerLabel = '',
  onUpdateSoundConfig,
  onTestSoundAlert,
  onOpenNotificationBoard,
  onLogActivity,
  onRefreshAppData,
  onArchiveBookings,
  onAnonymizeCustomer,
  onSoftResetAccount,
  onRestoreSoftReset,
  onPurgeSoftReset,
}: OwnerDataAccountProps) {
  const { isAr, tr, shopName, localizeBookingStatus, localizeNotificationEvent } = useI18n();
  const shopTimezone = settings.reminderConfig?.timezone || BRAND.reminders.timezone || 'Asia/Riyadh';

  // 1. Refresh App Data state
  const [refreshingCache, setRefreshingCache] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<{
    message: string;
    error?: string;
  } | null>(null);

  // 2. Archive Old Bookings state
  const [archivePreset, setArchivePreset] = useState<ArchivePreset>('6m');
  const [customFromDate, setCustomFromDate] = useState('');
  const [customToDate, setCustomToDate] = useState('');
  const [archiveCsvDone, setArchiveCsvDone] = useState(false);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveProgress, setArchiveProgress] = useState<BatchProgressState | null>(null);
  const [archiveFeedback, setArchiveFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // 3. Anonymize Customer PII state
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerDirectoryEntry | null>(null);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [privacyProgress, setPrivacyProgress] = useState<BatchProgressState | null>(null);
  const [privacyFeedback, setPrivacyFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // 4. Soft Reset & Recovery state
  const [resetScopes, setResetScopes] = useState<SoftDeleteScopeKey[]>([
    'bookings',
    'customers',
    'loyalty',
    'promos',
  ]);
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthPin, setReauthPin] = useState('');
  const [reauthedActor, setReauthedActor] = useState<string | null>(null);
  const [reauthError, setReauthError] = useState<string | null>(null);
  const [resetCsvDone, setResetCsvDone] = useState(false);
  const [shopConfirmText, setShopConfirmText] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetProgress, setResetProgress] = useState<BatchProgressState | null>(null);
  const [resetFeedback, setResetFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [confirmPurgeOpen, setConfirmPurgeOpen] = useState(false);

  // 5. Audit Log filter
  const [logFilter, setLogFilter] = useState<'all' | ActivityActionType>('all');

  // 6. Owner Sound Notification Bar & Booking Records Ledger state
  const [soundTestStatus, setSoundTestStatus] = useState<string | null>(null);
  const [bookingRecordFilter, setBookingRecordFilter] = useState<
    'all' | 'completed' | 'confirmed' | 'cancelled'
  >('all');
  const [bookingRecordSearch, setBookingRecordSearch] = useState('');

  const archivePartition = useMemo(
    () =>
      partitionBookingsForArchive(bookings, {
        preset: archivePreset,
        customFromDate: archivePreset === 'custom' ? customFromDate : undefined,
        customToDate: archivePreset === 'custom' ? customToDate : undefined,
      }),
    [bookings, archivePreset, customFromDate, customToDate]
  );

  const customerDirectory = useMemo(
    () =>
      buildCustomerDirectory({
        bookings,
        members,
        waitlist,
        queueEntries,
      }),
    [bookings, members, waitlist, queueEntries]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customerDirectory;
    return customerDirectory.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [customerDirectory, customerSearch]);

  const activeRecoveryInfo = useMemo(() => {
    const meta = softDeleteBackup || settings.activeSoftReset;
    if (!meta) return null;
    const recoverUntil = meta.recoverUntil;
    const expired = isRecoveryWindowExpired(recoverUntil);
    const msLeft = Math.max(0, new Date(recoverUntil).getTime() - Date.now());
    const daysLeft = Math.floor(msLeft / (24 * 60 * 60 * 1000));
    const hoursLeft = Math.floor((msLeft % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    return {
      id: meta.id,
      recoverUntil,
      expired,
      countdownText: expired
        ? tr('Recovery window expired', 'انتهت فترة الاسترداد')
        : tr(
            `${daysLeft}d ${hoursLeft}h remaining to restore`,
            `متبقي ${daysLeft} يوم و ${hoursLeft} ساعة للاسترداد`
          ),
      scopes: meta.scopes,
      hasFullSnapshot: Boolean(softDeleteBackup),
    };
  }, [softDeleteBackup, settings.activeSoftReset, isAr]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return activityLogs;
    return activityLogs.filter((l) => l.action === logFilter);
  }, [activityLogs, logFilter]);

  const archivedBookingsTotal = useMemo(
    () =>
      Object.values(monthlySummaries).reduce(
        (sum, m) => sum + (m.archivedCount || m.totalBookings || 0),
        0
      ),
    [monthlySummaries]
  );

  const bookingRecordsLedger = useMemo(
    () => buildBookingRecordsLedger(bookings, notificationLogs),
    [bookings, notificationLogs]
  );

  const filteredBookingRecords = useMemo(() => {
    const q = bookingRecordSearch.trim().toLowerCase();
    return bookingRecordsLedger.filter((r) => {
      if (bookingRecordFilter !== 'all' && r.status !== bookingRecordFilter) return false;
      if (!q) return true;
      return (
        r.bookingCode.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q) ||
        r.serviceName.toLowerCase().includes(q) ||
        r.barberName.toLowerCase().includes(q)
      );
    });
  }, [bookingRecordsLedger, bookingRecordFilter, bookingRecordSearch]);

  const handleRefreshAppData = async () => {
    setRefreshingCache(true);
    setRefreshStatus(null);
    const actor = getActiveOwnerActorEmail();
    try {
      const { cachesCleared, serviceWorkersRefreshed } = await refreshLocalAppDataCache();
      await onRefreshAppData();
      const summaryMsg = tr(
        `Cleared ${cachesCleared} cache bucket(s) and refreshed ${serviceWorkersRefreshed} service worker(s). Zero bookings deleted.`,
        `تم مسح ${cachesCleared} من ذاكرة التخزين المؤقت وتحديث ${serviceWorkersRefreshed} من مشغلات الخدمة. لم يتم حذف أي حجوزات.`
      );
      await onLogActivity(
        createActivityLogEntry({
          actorEmail: actor,
          action: 'refresh_app_data',
          summary: summaryMsg,
          affectedCount: cachesCleared + serviceWorkersRefreshed,
        })
      );
      setRefreshStatus({ message: summaryMsg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : tr('Cache refresh failed.', 'فشل تحديث الذاكرة المؤقتة.');
      await onLogActivity(
        createActivityLogEntry({
          actorEmail: actor,
          action: 'refresh_app_data',
          summary: 'Attempted to refresh local app cache & service workers.',
          affectedCount: 0,
          status: 'error',
          error: msg,
        })
      );
      setRefreshStatus({
        message: tr('Could not complete cache refresh.', 'تعذر إكمال تحديث الذاكرة المؤقتة.'),
        error: msg,
      });
    } finally {
      setRefreshingCache(false);
    }
  };

  const handleDownloadArchiveCsv = () => {
    if (archivePartition.eligible.length === 0) return;
    triggerBookingsCsvDownload(archivePartition.eligible, 'smartcuts-archive-backup');
    setArchiveCsvDone(true);
    setArchiveFeedback(null);
  };

  const handleExecuteArchive = async () => {
    if (isTesterSession || archivePartition.eligible.length === 0 || !archiveCsvDone) return;
    setArchiveBusy(true);
    setArchiveFeedback(null);
    setArchiveProgress({
      processed: 0,
      total: archivePartition.eligible.length,
      batchIndex: 0,
      totalBatches: Math.ceil(archivePartition.eligible.length / 100),
      percent: 0,
    });
    try {
      const count = archivePartition.eligible.length;
      const skipped = archivePartition.protectedSkipped.length;
      await onArchiveBookings({
        eligibleBookings: archivePartition.eligible,
        protectedSkippedCount: skipped,
        cutoffLabel: archivePartition.cutoffLabel,
        fromDate: archivePartition.fromDate,
        toDate: archivePartition.toDate,
        onProgress: setArchiveProgress,
      });
      setConfirmArchiveOpen(false);
      setArchiveCsvDone(false);
      setArchiveFeedback({
        ok: true,
        message: tr(
          `Archived & deleted ${count} booking(s). Monthly totals preserved (${skipped} protected booking(s) kept safe).`,
          `تمت أرشفة وحذف ${count} حجز/حجوزات. تم حفظ الإجماليات الشهرية (وحماية ${skipped} حجز/حجوزات).`
        ),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : tr('Batch archive operation failed.', 'فشلت عملية الأرشفة المجمعة.');
      await onLogActivity(
        createActivityLogEntry({
          actorEmail: getActiveOwnerActorEmail(),
          action: 'archive_old_bookings',
          summary: `Archive batch failed for ${archivePartition.cutoffLabel}.`,
          affectedCount: 0,
          status: 'error',
          error: msg,
        })
      );
      setArchiveFeedback({ ok: false, message: msg });
    } finally {
      setArchiveBusy(false);
    }
  };

  const handleExecuteAnonymize = async () => {
    if (isTesterSession || !selectedCustomer) return;
    setPrivacyBusy(true);
    setPrivacyFeedback(null);
    setPrivacyProgress({
      processed: 0,
      total: Math.max(1, selectedCustomer.bookingIds.length + selectedCustomer.memberIds.length),
      batchIndex: 0,
      totalBatches: 1,
      percent: 0,
    });
    try {
      const { anonRefCode } = await onAnonymizeCustomer({
        target: selectedCustomer,
        onProgress: setPrivacyProgress,
      });
      setSelectedCustomer(null);
      setPrivacyFeedback({
        ok: true,
        message: tr(
          `Personal data scrubbed (${anonRefCode}). Booking financial totals & analytics remain intact.`,
          `تم إخفاء البيانات الشخصية (${anonRefCode}). تبقى الإجماليات المالية والتحليلات سليمة.`
        ),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : tr('Customer anonymization failed.', 'فشل إخفاء بيانات العميل.');
      await onLogActivity(
        createActivityLogEntry({
          actorEmail: getActiveOwnerActorEmail(),
          action: 'anonymize_customer',
          summary: 'Customer PII removal batch encountered an error.',
          affectedCount: 0,
          status: 'error',
          error: msg,
        })
      );
      setPrivacyFeedback({ ok: false, message: msg });
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleVerifyOwnerReauth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isTesterSession) return;
    setReauthError(null);
    const res = await verifyOwnerReauth({
      password: reauthPassword,
      pin: reauthPin,
      customPin: settings.ownerPin,
    });
    if (!res.ok) {
      setReauthError(res.error || tr('Owner verification failed.', 'فشل التحقق من هوية المالك.'));
      setReauthedActor(null);
      return;
    }
    setReauthedActor(res.actorEmail);
    setReauthPassword('');
    setReauthPin('');
  };

  const handleToggleScope = (scope: SoftDeleteScopeKey) => {
    setResetScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const normalizedConfirmInput = shopConfirmText.trim().toLowerCase();
  const isShopNameConfirmed =
    normalizedConfirmInput === shopName.trim().toLowerCase() ||
    normalizedConfirmInput === BRAND.businessName.trim().toLowerCase() ||
    normalizedConfirmInput === (BRAND.businessNameAr || '').trim().toLowerCase();

  const handleExecuteSoftReset = async () => {
    if (
      isTesterSession ||
      !reauthedActor ||
      !resetCsvDone ||
      !isShopNameConfirmed ||
      resetScopes.length === 0
    ) {
      return;
    }
    setResetBusy(true);
    setResetFeedback(null);
    setResetProgress({ processed: 0, total: 2, batchIndex: 0, totalBatches: 2, percent: 0 });
    try {
      await onSoftResetAccount({
        scopes: resetScopes,
        confirmShopName: shopConfirmText.trim(),
        csvExported: resetCsvDone,
        actorEmail: reauthedActor,
        onProgress: setResetProgress,
      });
      setShopConfirmText('');
      setResetCsvDone(false);
      setReauthedActor(null);
      setResetFeedback({
        ok: true,
        message: tr(
          'Soft reset completed. Services, staff, branding & settings preserved. 7-day recovery window is active.',
          'اكتملت إعادة الضبط المرنة. تم الحفاظ على الخدمات والحلاقين والهوية والإعدادات، وفترة الاسترداد (7 أيام) مفعلة الآن.'
        ),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : tr('Soft reset failed.', 'فشلت عملية إعادة الضبط.');
      await onLogActivity(
        createActivityLogEntry({
          actorEmail: reauthedActor || getActiveOwnerActorEmail(),
          action: 'soft_reset_account',
          summary: `Soft reset aborted for scopes (${resetScopes.join(', ')}).`,
          affectedCount: 0,
          status: 'error',
          error: msg,
        })
      );
      setResetFeedback({ ok: false, message: msg });
    } finally {
      setResetBusy(false);
    }
  };

  const handleRestoreSoftReset = async () => {
    if (isTesterSession || !softDeleteBackup) return;
    setResetBusy(true);
    setResetFeedback(null);
    const actor = getActiveOwnerActorEmail();
    try {
      await onRestoreSoftReset({
        backup: softDeleteBackup,
        actorEmail: actor,
        onProgress: setResetProgress,
      });
      setResetFeedback({
        ok: true,
        message: tr(
          'Account data restored successfully from your 7-day recovery snapshot.',
          'تمت استعادة بيانات الحساب بنجاح من نسخة الاسترداد الاحتياطية.'
        ),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : tr('Restore failed.', 'فشلت الاستعادة.');
      setResetFeedback({ ok: false, message: msg });
    } finally {
      setResetBusy(false);
    }
  };

  const handlePurgeSoftReset = async () => {
    if (isTesterSession) return;
    setResetBusy(true);
    setResetFeedback(null);
    const actor = getActiveOwnerActorEmail();
    try {
      await onPurgeSoftReset({
        backupId: activeRecoveryInfo?.id,
        actorEmail: actor,
      });
      setConfirmPurgeOpen(false);
      setResetFeedback({
        ok: true,
        message: tr(
          'Soft-delete recovery backup permanently purged.',
          'تم حذف النسخة الاحتياطية للاسترداد نهائياً.'
        ),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : tr('Purge failed.', 'فشل الحذف النهائي.');
      setResetFeedback({ ok: false, message: msg });
    } finally {
      setResetBusy(false);
    }
  };

  const formatShopTimestamp = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(isAr ? 'ar-SA' : 'en-SA', {
        timeZone: shopTimezone,
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 16).replace('T', ' ');
    }
  };

  return (
    <div className="space-y-6" data-testid="owner-data-account-tab">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Database className="w-5 h-5 text-amber-500" />
            <span>{tr('Data & Account Governance', 'حوكمة البيانات والحساب')}</span>
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {tr(
              'Safe cache refresh, guarded booking archival, GDPR privacy removal, 7-day soft reset, and immutable audit logs.',
              'تحديث آمن للذاكرة المؤقتة، أرشفة محمية للحجوزات، إخفاء بيانات الخصوصية، إعادة ضبط مرنة لمدة 7 أيام، وسجلات تدقيق دائمة.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            {tr('Owner-Only Rules Enforced', 'قواعد المالك فقط مفعلة')}
          </span>
          {archivedBookingsTotal > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 tabular-nums">
              {archivedBookingsTotal} {tr('Archived in Monthly Summaries', 'مؤرشفة في الملخصات الشهرية')}
            </span>
          )}
        </div>
      </div>

      {isTesterSession && (
        <div
          data-testid="data-account-tester-locked-banner"
          className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 flex items-start gap-3"
        >
          <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <p className="font-bold text-stone-900 dark:text-stone-100">
              {tr('Destructive Data Controls Locked in Tester Preview', 'إجراءات مسح البيانات مقفلة في وضع المعاينة')}
              {testerLabel ? ` · ${testerLabel}` : ''}
            </p>
            <p className="text-stone-600 dark:text-stone-300">
              {tr(
                'You can view CSV exports, sound previews, and audit logs, while booking archival, customer anonymization, and account resets require the primary shop owner.',
                'يمكنك معاينة تصدير CSV والتنبيهات وسجلات التدقيق، بينما تتطلب الأرشفة وإخفاء بيانات العملاء وإعادة الضبط دخول المالك الرئيسي.'
              )}
            </p>
          </div>
        </div>
      )}

      {/* Owner Manage Account · Sound & Vibration Notification Bar */}
      <section
        data-testid="owner-sound-notification-bar"
        className="bg-stone-900 text-stone-100 border border-amber-500/40 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3.5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center shrink-0">
                {soundConfig.soundEnabled ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
              </span>
              <h3 className="font-display text-base font-bold text-white">
                {tr(
                  'Owner Manage Account · Sound & Vibration Notification Bar',
                  'إدارة حساب المالك · شريط التنبيهات الصوتية والاهتزاز'
                )}
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  soundConfig.soundEnabled
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-stone-700 text-stone-300'
                }`}
              >
                {soundConfig.soundEnabled ? tr('Sound Active', 'الصوت مفعل') : tr('Sound Muted', 'الصوت مكتوم')}
              </span>
              {soundConfig.vibrationEnabled && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/20 text-amber-300">
                  {tr('Haptic Vibration On', 'الاهتزاز مفعل')}
                </span>
              )}
            </div>
            <p className="text-xs text-stone-300">
              {tr(
                'Plays a sound chime and vibrates your device whenever a booking is completed or a live booking alert arrives in the PWA bar.',
                'تشغيل نغمة صوتية واهتزاز للجهاز عند إكمال أي حجز أو وصول تنبيه مباشر في شريط التطبيق.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="owner-test-alert-sound-btn"
              onClick={() => {
                const res = onTestSoundAlert('alert');
                setSoundTestStatus(
                  tr(
                    `Alert test sent (${res.soundPlayed ? 'Sound played' : 'Sound muted'}, ${
                      res.vibrated ? 'Device vibrated' : 'Vibration triggered/ready on supported mobile'
                    }).`,
                    `تم إرسال تنبيه تجريبي (${res.soundPlayed ? 'تم تشغيل الصوت' : 'الصوت مكتوم'}، ${
                      res.vibrated ? 'تم الاهتزاز' : 'الاهتزاز جاهز على الأجهزة المدعومة'
                    }).`
                  )
                );
              }}
              className="min-h-[36px] px-3 rounded-xl border border-stone-700 bg-stone-800 hover:border-amber-500 text-xs font-semibold text-stone-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5 text-amber-400" />
              <span>{tr('Test Alert Sound', 'اختبار صوت التنبيه')}</span>
            </button>
            <button
              type="button"
              data-testid="owner-test-complete-sound-btn"
              onClick={() => {
                const res = onTestSoundAlert('complete');
                setSoundTestStatus(
                  tr(
                    `Complete booking chime & vibration tested (${
                      res.soundPlayed ? '4-note chord played' : 'Sound muted'
                    }, ${res.vibrated ? 'Vibrated [140,70,180,70,260]' : 'Vibration dispatched'}).`,
                    `تم اختبار نغمة واهتزاز إكمال الحجز (${
                      res.soundPlayed ? 'تم تشغيل النغمة' : 'الصوت مكتوم'
                    }، ${res.vibrated ? 'اهتزاز [140,70,180,70,260]' : 'تم إرسال الاهتزاز'}).`
                  )
                );
              }}
              className="min-h-[36px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{tr('Test Complete Chime + Vibrate', 'اختبار نغمة الإكمال + الاهتزاز')}</span>
            </button>
            {onOpenNotificationBoard && (
              <button
                type="button"
                onClick={onOpenNotificationBoard}
                className="min-h-[36px] px-3 rounded-xl border border-stone-700 text-xs font-semibold text-stone-200 hover:border-amber-400 cursor-pointer"
              >
                {tr('Open Board', 'فتح اللوحة')}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            data-testid="owner-sound-toggle-sound"
            onClick={() =>
              onUpdateSoundConfig({ ...soundConfig, soundEnabled: !soundConfig.soundEnabled })
            }
            className={`p-3 rounded-xl border text-start transition-colors cursor-pointer ${
              soundConfig.soundEnabled
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-100'
                : 'bg-stone-950 border-stone-800 text-stone-400'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">{tr('Booking Alert Sound', 'صوت تنبيه الحجوزات')}</span>
              <span className="text-[11px] font-bold">
                {soundConfig.soundEnabled ? tr('ON', 'مفعل') : tr('OFF', 'متوقف')}
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-0.5">
              {tr('Audio chime on every booking alert', 'نغمة صوتية مع كل تنبيه حجز')}
            </p>
          </button>

          <button
            type="button"
            data-testid="owner-sound-toggle-vibration"
            onClick={() =>
              onUpdateSoundConfig({
                ...soundConfig,
                vibrationEnabled: !soundConfig.vibrationEnabled,
              })
            }
            className={`p-3 rounded-xl border text-start transition-colors cursor-pointer ${
              soundConfig.vibrationEnabled
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-100'
                : 'bg-stone-950 border-stone-800 text-stone-400'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">{tr('Device Vibration', 'اهتزاز الجهاز')}</span>
              <span className="text-[11px] font-bold">
                {soundConfig.vibrationEnabled ? tr('ON', 'مفعل') : tr('OFF', 'متوقف')}
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-0.5">
              {tr('Haptic pulse on mobile & PWA', 'نبض اهتزازي على الجوال والتطبيق')}
            </p>
          </button>

          <button
            type="button"
            data-testid="owner-sound-toggle-complete"
            onClick={() =>
              onUpdateSoundConfig({
                ...soundConfig,
                completeBookingSoundAndVibrate: !soundConfig.completeBookingSoundAndVibrate,
              })
            }
            className={`p-3 rounded-xl border text-start transition-colors cursor-pointer ${
              soundConfig.completeBookingSoundAndVibrate
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-100'
                : 'bg-stone-950 border-stone-800 text-stone-400'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">{tr('Complete Booking Chime', 'نغمة إكمال الحجز')}</span>
              <span className="text-[11px] font-bold">
                {soundConfig.completeBookingSoundAndVibrate ? tr('ON', 'مفعل') : tr('OFF', 'متوقف')}
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-0.5">
              {tr('Sound + vibration on completed cuts', 'صوت واهتزاز عند إتمام الحلاقة')}
            </p>
          </button>

          <button
            type="button"
            data-testid="owner-sound-toggle-pwabar"
            onClick={() =>
              onUpdateSoundConfig({ ...soundConfig, pwaBarEnabled: !soundConfig.pwaBarEnabled })
            }
            className={`p-3 rounded-xl border text-start transition-colors cursor-pointer ${
              soundConfig.pwaBarEnabled
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-100'
                : 'bg-stone-950 border-stone-800 text-stone-400'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">{tr('PWA Top Alert Bar', 'شريط تنبيهات التطبيق')}</span>
              <span className="text-[11px] font-bold">
                {soundConfig.pwaBarEnabled ? tr('ON', 'مفعل') : tr('OFF', 'متوقف')}
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-0.5">
              {tr('Live top bar for every booking alert', 'شريط علوي مباشر لكل تنبيه حجز')}
            </p>
          </button>
        </div>

        {soundTestStatus && (
          <div
            data-testid="owner-sound-test-status"
            className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-medium text-emerald-200 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{soundTestStatus}</span>
          </div>
        )}
      </section>

      {/* Section 1: Refresh App Data */}
      <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-sky-500" />
              <span>{tr('1. Refresh App Data', '1. تحديث بيانات التطبيق')}</span>
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {tr(
                'Clears local browser Cache Storage & Service Worker assets and reloads synced state.',
                'يمسح ذاكرة المتصفح المؤقتة ومشغلات الخدمة ويعيد تحميل الحالة المتزامنة.'
              )}{' '}
              <strong className="text-stone-700 dark:text-stone-200">
                {tr('No bookings or financial records are deleted.', 'لا يتم حذف أي حجوزات أو سجلات مالية.')}
              </strong>
            </p>
          </div>
          <button
            type="button"
            data-testid="refresh-app-data-btn"
            disabled={refreshingCache}
            onClick={handleRefreshAppData}
            className="min-h-[42px] px-4 rounded-xl text-xs font-bold border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 hover:border-amber-500 inline-flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingCache ? 'animate-spin' : ''}`} />
            <span>{refreshingCache ? tr('Refreshing...', 'جاري التحديث...') : tr('Refresh App Data', 'تحديث بيانات التطبيق')}</span>
          </button>
        </div>

        {refreshStatus && (
          <div
            data-testid="refresh-app-data-status"
            className={`px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
              refreshStatus.error
                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{refreshStatus.error || refreshStatus.message}</span>
          </div>
        )}
      </section>

      {/* Section 2: Archive & Delete Old Bookings */}
      <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Archive className="w-4 h-4 text-amber-500" />
            <span>{tr('2. Archive & Delete Old Bookings', '2. أرشفة وحذف الحجوزات القديمة')}</span>
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {tr(
              'Preview eligible records first, download your required CSV archive backup, then confirm batch removal. Monthly totals are preserved automatically and bookings with pending refunds or unpaid deposits are never deleted.',
              'عاين السجلات المؤهلة أولاً، نزّل نسخة CSV الاحتياطية المطلوبة، ثم أكد الحذف المجمع. تُحفظ الإجماليات الشهرية تلقائياً ولا تُحذف الحجوزات ذات الاستردادات المعلقة أو العربون غير المدفوع.'
            )}
          </p>
        </div>

        {/* Date Range Presets */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['3m', tr('Older than 3 Months', 'أقدم من 3 أشهر')],
              ['6m', tr('Older than 6 Months', 'أقدم من 6 أشهر')],
              ['12m', tr('Older than 12 Months', 'أقدم من 12 شهراً')],
              ['custom', tr('Custom Date Range', 'نطاق تاريخ مخصص')],
            ] as [ArchivePreset, string][]
          ).map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              data-testid={`archive-preset-${preset}`}
              onClick={() => {
                setArchivePreset(preset);
                setArchiveCsvDone(false);
                setConfirmArchiveOpen(false);
                setArchiveFeedback(null);
              }}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer border transition-colors ${
                archivePreset === preset
                  ? 'bg-amber-500 text-stone-950 border-amber-500 font-bold'
                  : 'bg-stone-50 dark:bg-stone-950 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:border-amber-500/60'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {archivePreset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800">
            <div>
              <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                {tr('From Date (Optional)', 'من تاريخ (اختياري)')}
              </label>
              <input
                type="date"
                data-testid="archive-custom-from"
                value={customFromDate}
                onChange={(e) => {
                  setCustomFromDate(e.target.value);
                  setArchiveCsvDone(false);
                  setConfirmArchiveOpen(false);
                }}
                className="w-full min-h-[40px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                {tr('To Date (Inclusive)', 'إلى تاريخ (شامل)')}
              </label>
              <input
                type="date"
                data-testid="archive-custom-to"
                value={customToDate}
                onChange={(e) => {
                  setCustomToDate(e.target.value);
                  setArchiveCsvDone(false);
                  setConfirmArchiveOpen(false);
                }}
                className="w-full min-h-[40px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs tabular-nums"
              />
            </div>
          </div>
        )}

        {/* Step 1: Count Summary Preview */}
        <div
          data-testid="archive-count-preview"
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800"
        >
          <div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">{tr('Range Window', 'نطاق الفترة')}</p>
            <p className="text-xs font-bold text-stone-900 dark:text-stone-100 mt-0.5 tabular-nums">
              {archivePartition.cutoffLabel}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {tr('Eligible to Archive & Delete', 'مؤهل للأرشفة والحذف')}
            </p>
            <p className="text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {archivePartition.eligible.length} {tr('booking(s)', 'حجز/حجوزات')}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {tr('Protected (Refunds / Unpaid Deposits)', 'محمي (استردادات / عربون غير مدفوع)')}
            </p>
            <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {archivePartition.protectedSkipped.length} {tr('kept safe', 'محفوظ بأمان')}
            </p>
          </div>
        </div>

        {/* Step 2 & 3: CSV Download -> Confirm */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="archive-download-csv-btn"
            disabled={archivePartition.eligible.length === 0 || archiveBusy}
            onClick={handleDownloadArchiveCsv}
            className={`min-h-[42px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              archiveCsvDone
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                : 'border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 hover:border-amber-500'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {archiveCsvDone
                ? tr(`CSV Backup Downloaded (${archivePartition.eligible.length})`, `تم تنزيل نسخة CSV (${archivePartition.eligible.length})`)
                : tr(`1. Download CSV Backup (${archivePartition.eligible.length})`, `1. تنزيل نسخة CSV (${archivePartition.eligible.length})`)}
            </span>
          </button>

          {!confirmArchiveOpen ? (
            <button
              type="button"
              data-testid="archive-confirm-btn"
              disabled={isTesterSession || archivePartition.eligible.length === 0 || !archiveCsvDone || archiveBusy}
              onClick={() => setConfirmArchiveOpen(true)}
              className="min-h-[42px] px-4 rounded-xl text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              style={{ background: accentStyle }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{tr('2. Archive & Delete Eligible Bookings', '2. أرشفة وحذف الحجوزات المؤهلة')}</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-rose-500/10 border border-rose-500/30">
              <span className="text-xs font-semibold text-rose-700 dark:text-rose-300 px-1">
                {tr(
                  `Confirm deleting ${archivePartition.eligible.length} booking(s)? Monthly totals stay intact.`,
                  `تأكيد حذف ${archivePartition.eligible.length} حجز/حجوزات؟ تبقى الإجماليات الشهرية محفوظة.`
                )}
              </span>
              <button
                type="button"
                data-testid="archive-execute-btn"
                disabled={archiveBusy}
                onClick={handleExecuteArchive}
                className="min-h-[36px] px-3.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer disabled:opacity-50"
              >
                {archiveBusy ? tr('Running Batch...', 'جاري التنفيذ...') : tr('Confirm Archive & Delete', 'تأكيد الأرشفة والحذف')}
              </button>
              <button
                type="button"
                disabled={archiveBusy}
                onClick={() => setConfirmArchiveOpen(false)}
                className="min-h-[36px] px-3 rounded-lg text-xs font-semibold border border-stone-300 dark:border-stone-700 cursor-pointer"
              >
                {tr('Cancel', 'إلغاء')}
              </button>
            </div>
          )}
        </div>

        {archiveProgress && (
          <BatchProgressBar
            label={tr('Archive batch progress', 'تقدم دفعة الأرشفة')}
            progress={archiveProgress}
            isAr={isAr}
          />
        )}

        {archiveFeedback && (
          <FeedbackAlert ok={archiveFeedback.ok} message={archiveFeedback.message} />
        )}
      </section>

      {/* Section 3: Customer Personal Data Removal (GDPR Privacy Request) */}
      <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <UserX className="w-4 h-4 text-purple-500" />
              <span>{tr('3. Delete Customer Personal Data', '3. حذف البيانات الشخصية للعميل')}</span>
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {tr(
                "Anonymize a customer's name, phone, email, cut notes & addresses across bookings, messages, waitlist, queue, and member records while keeping revenue totals intact.",
                'إخفاء اسم العميل وهاتفه وبريده وملاحظاته وعناوينه عبر الحجوزات والرسائل وقائمة الانتظار والطابور والعضوية مع الحفاظ على إجمالي الإيرادات.'
              )}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              data-testid="customer-privacy-search"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder={tr('Search name, phone, or email...', 'ابحث بالاسم أو الجوال أو البريد...')}
              className="w-full min-h-[40px] ps-9 pe-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs text-stone-900 dark:text-stone-100"
            />
          </div>
        </div>

        {filteredCustomers.length === 0 ? (
          <p className="text-xs text-stone-500 dark:text-stone-400 py-2">
            {tr('No matching non-anonymized customers found.', 'لا يوجد عملاء مطابقون غير مجهولي الهوية.')}
          </p>
        ) : (
          <div className="max-h-64 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800 rounded-xl border border-stone-200 dark:border-stone-800">
            {filteredCustomers.map((customer) => (
              <div
                key={customer.key}
                data-testid={`customer-directory-row`}
                className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-stone-50/40 dark:bg-stone-950/40"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                    {customer.name}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums truncate">
                    {customer.phone || tr('No phone', 'لا يوجد رقم جوال')}
                    {customer.email ? ` · ${customer.email}` : ''}
                    {` · ${customer.bookingCount} ${tr('booking(s)', 'حجز')} · ${BRAND.currencySymbol}${customer.totalSpent.toLocaleString()}`}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="anonymize-customer-btn"
                  disabled={isTesterSession || privacyBusy}
                  onClick={() => {
                    setSelectedCustomer(customer);
                    setPrivacyFeedback(null);
                  }}
                  className="min-h-[36px] px-3.5 rounded-lg text-xs font-semibold border border-purple-500/40 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {tr('Remove Personal Data', 'إزالة البيانات الشخصية')}
                </button>
              </div>
            ))}
          </div>
        )}

        {selectedCustomer && (
          <div
            data-testid="anonymize-confirm-panel"
            className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/30 space-y-3"
          >
            <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
              {tr('Confirm scrubbing personal data for ', 'تأكيد إزالة البيانات الشخصية للعميل ')}
              <span className="text-purple-700 dark:text-purple-300 font-bold">
                {selectedCustomer.name}
              </span>
              {tr('?', '؟')}
            </p>
            <p className="text-xs text-stone-600 dark:text-stone-300">
              {isAr ? (
                <>
                  سيؤدي هذا إلى مسح الاسم والهاتف والبريد والملاحظات والعناوين عبر{' '}
                  <strong>{selectedCustomer.bookingIds.length} حجز/حجوزات</strong> و{' '}
                  <strong>{selectedCustomer.memberIds.length} ملف/ملفات عضوية</strong>، واستبدال
                  الهوية بـ <code>Anonymized Client</code> مع حفظ{' '}
                  {BRAND.currencySymbol}
                  {selectedCustomer.totalSpent.toLocaleString()} في إجماليات الإيرادات.
                </>
              ) : (
                <>
                  This will scrub name, phone, email, notes, addresses, and profile credentials across{' '}
                  <strong>{selectedCustomer.bookingIds.length} booking(s)</strong> and{' '}
                  <strong>{selectedCustomer.memberIds.length} member profile(s)</strong>, replacing
                  identities with <code>Anonymized Client</code> while preserving{' '}
                  {BRAND.currencySymbol}
                  {selectedCustomer.totalSpent.toLocaleString()} in anonymous revenue totals.
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="confirm-anonymize-btn"
                disabled={privacyBusy}
                onClick={handleExecuteAnonymize}
                className="min-h-[38px] px-4 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white cursor-pointer disabled:opacity-50"
              >
                {privacyBusy
                  ? tr('Scrubbing PII...', 'جاري إخفاء البيانات...')
                  : tr('Confirm & Anonymize Customer', 'تأكيد وإخفاء بيانات العميل')}
              </button>
              <button
                type="button"
                disabled={privacyBusy}
                onClick={() => setSelectedCustomer(null)}
                className="min-h-[38px] px-4 rounded-xl text-xs font-semibold border border-stone-300 dark:border-stone-700 cursor-pointer"
              >
                {tr('Cancel', 'إلغاء')}
              </button>
            </div>
          </div>
        )}

        {privacyProgress && (
          <BatchProgressBar
            label={tr('Privacy scrub progress', 'تقدم إخفاء بيانات الخصوصية')}
            progress={privacyProgress}
            isAr={isAr}
          />
        )}

        {privacyFeedback && (
          <FeedbackAlert ok={privacyFeedback.ok} message={privacyFeedback.message} />
        )}
      </section>

      {/* Section 4: Account Reset (Soft Delete with 7-Day Recovery Window) */}
      <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <span>
              {tr(
                '4. Reset Account (Soft Delete · 7-Day Recovery Window)',
                '4. إعادة ضبط الحساب (حذف مرن · مهلة استرداد 7 أيام)'
              )}
            </span>
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {tr(
              'Requires owner re-authentication, a CSV backup download, and typing your shop name (',
              'يتطلب إعادة التحقق من المالك وتنزيل نسخة CSV احتياطية وكتابة اسم الصالون ('
            )}
            <strong>{shopName}</strong>
            {tr(
              '). Services, barbers, portfolios, branding, hours & settings stay preserved by default.',
              '). تبقى الخدمات والحلاقون ومعارض الأعمال والهوية وساعات العمل والإعدادات محفوظة افتراضياً.'
            )}
          </p>
        </div>

        {/* Active Recovery Window Banner */}
        {activeRecoveryInfo && (
          <div
            data-testid="soft-reset-recovery-banner"
            className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/40 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-amber-800 dark:text-amber-300">
                  {tr('Soft-Delete Recovery Active', 'استرداد الحذف المرن نشط')} · {activeRecoveryInfo.countdownText}
                </p>
                <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                  {tr('Backup ID:', 'معرّف النسخة:')} <code>{activeRecoveryInfo.id}</code> ·{' '}
                  {tr('Scopes:', 'النطاقات:')} {activeRecoveryInfo.scopes.join(', ')} ·{' '}
                  {tr('Expires', 'تنتهي في')} {formatShopTimestamp(activeRecoveryInfo.recoverUntil)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!activeRecoveryInfo.expired && activeRecoveryInfo.hasFullSnapshot && (
                  <button
                    type="button"
                    data-testid="restore-soft-reset-btn"
                    disabled={isTesterSession || resetBusy}
                    onClick={handleRestoreSoftReset}
                    className="min-h-[38px] px-4 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{tr('Restore Account Data', 'استعادة بيانات الحساب')}</span>
                  </button>
                )}
                {!confirmPurgeOpen ? (
                  <button
                    type="button"
                    data-testid="purge-soft-reset-btn"
                    disabled={isTesterSession || resetBusy}
                    onClick={() => setConfirmPurgeOpen(true)}
                    className="min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {tr('Purge Permanently', 'حذف نهائي')}
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="confirm-purge-soft-reset-btn"
                    disabled={isTesterSession || resetBusy}
                    onClick={handlePurgeSoftReset}
                    className="min-h-[38px] px-3.5 rounded-xl text-xs font-bold bg-rose-600 text-white cursor-pointer disabled:opacity-50"
                  >
                    {tr('Confirm Permanent Purge', 'تأكيد الحذف النهائي')}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Preserved vs Reset Scope Picker */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 space-y-2.5">
            <p className="text-xs font-bold text-stone-800 dark:text-stone-200">
              {tr('Choose Data to Erase (7-Day Soft Delete)', 'اختر البيانات المراد مسحها (حذف مرن لـ 7 أيام)')}
            </p>
            {(
              [
                [
                  'bookings',
                  tr(
                    `Bookings, reminders & chats (${bookings.length} bookings)`,
                    `الحجوزات والتذكيرات والمحادثات (${bookings.length} حجز)`
                  ),
                ],
                [
                  'customers',
                  tr(
                    `Customer profiles, cut notes, waitlist & queue (${members.length} members)`,
                    `ملفات العملاء وملاحظات القص وقائمة الانتظار والطابور (${members.length} عضو)`
                  ),
                ],
                [
                  'loyalty',
                  tr(
                    `Loyalty points & gift cards (${(settings.giftCards || []).length} cards)`,
                    `نقاط الولاء وبطاقات الهدايا (${(settings.giftCards || []).length} بطاقة)`
                  ),
                ],
                [
                  'promos',
                  tr(
                    `Promo codes (${(settings.promoCodes || []).length} codes)`,
                    `أكواد الخصم (${(settings.promoCodes || []).length} كود)`
                  ),
                ],
              ] as [SoftDeleteScopeKey, string][]
            ).map(([scopeKey, label]) => (
              <label
                key={scopeKey}
                className="flex items-center gap-2.5 text-xs text-stone-700 dark:text-stone-300 cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  data-testid={`reset-scope-${scopeKey}`}
                  checked={resetScopes.includes(scopeKey)}
                  onChange={() => handleToggleScope(scopeKey)}
                  className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                />
                <span>{label}</span>
              </label>
            ))}

            <div className="pt-2 border-t border-stone-200 dark:border-stone-800 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
              {tr(
                `Kept Safe by Default: ${settings.services.length} Services, ${settings.staff.length} Staff & Portfolios, Branding, Opening Hours, Deposit Rules & Feature Controls.`,
                `محفوظ بأمان افتراضياً: ${settings.services.length} خدمات، ${settings.staff.length} حلاقين ومعارضهم، الهوية، ساعات العمل، قواعد العربون والميزات.`
              )}
            </div>
          </div>

          {/* 3 Safeguards: Reauth + CSV + Shop Name */}
          <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 space-y-3">
            {/* Step A: Owner Re-Authentication */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                  <span>{tr('Step 1 · Owner Re-Authentication', 'الخطوة 1 · إعادة التحقق من المالك')}</span>
                </p>
                {reauthedActor && (
                  <span
                    data-testid="reset-reauth-verified-badge"
                    className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400"
                  >
                    {tr('Verified', 'تم التحقق')} ({reauthedActor})
                  </span>
                )}
              </div>

              {isTesterSession ? (
                <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                  {tr(
                    'Owner re-authentication is disabled in Client / Tester Preview sessions.',
                    'إعادة التحقق للمالك معطلة في جلسات المعاينة.'
                  )}
                </p>
              ) : !reauthedActor && (
                <form onSubmit={handleVerifyOwnerReauth} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="password"
                    data-testid="reset-reauth-password"
                    placeholder={tr('Owner password', 'كلمة مرور المالك')}
                    value={reauthPassword}
                    onChange={(e) => setReauthPassword(e.target.value)}
                    required
                    className="min-h-[38px] px-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    data-testid="reset-reauth-pin"
                    placeholder={tr('Security PIN', 'رمز الأمان PIN')}
                    value={reauthPin}
                    onChange={(e) => setReauthPin(e.target.value)}
                    required
                    className="min-h-[38px] px-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs tabular-nums"
                  />
                  <button
                    type="submit"
                    data-testid="reset-reauth-btn"
                    className="min-h-[38px] px-3 rounded-lg text-xs font-bold bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 cursor-pointer"
                  >
                    {tr('Verify Owner', 'تحقق من المالك')}
                  </button>
                </form>
              )}
              {reauthError && (
                <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {reauthError}
                </p>
              )}
            </div>

            {/* Step B: CSV Backup */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
              <span className="text-xs font-bold text-stone-800 dark:text-stone-200">
                {tr('Step 2 · Mandatory CSV Export', 'الخطوة 2 · تصدير CSV الإلزامي')}
              </span>
              <button
                type="button"
                data-testid="reset-export-csv-btn"
                onClick={() => {
                  triggerBookingsCsvDownload(bookings, 'smartcuts-full-reset-backup');
                  setResetCsvDone(true);
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  resetCsvDone
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                    : 'border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {resetCsvDone
                    ? tr('Full CSV Downloaded', 'تم تنزيل CSV الكامل')
                    : tr('Download Full CSV', 'تنزيل CSV الكامل')}
                </span>
              </button>
            </div>

            {/* Step C: Type Shop Name */}
            <div className="space-y-1.5 pt-2 border-t border-stone-200 dark:border-stone-800">
              <label className="block text-xs font-bold text-stone-800 dark:text-stone-200">
                {tr('Step 3 · Type ', 'الخطوة 3 · اكتب ')}
                <code>{shopName}</code>
                {tr(' to Confirm', ' للتأكيد')}
              </label>
              <input
                type="text"
                data-testid="reset-shop-name-input"
                value={shopConfirmText}
                onChange={(e) => setShopConfirmText(e.target.value)}
                placeholder={tr(`Type "${shopName}"`, `اكتب "${shopName}"`)}
                className="w-full min-h-[38px] px-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
              />
            </div>

            <button
              type="button"
              data-testid="execute-soft-reset-btn"
              disabled={
                resetBusy ||
                !reauthedActor ||
                !resetCsvDone ||
                !isShopNameConfirmed ||
                resetScopes.length === 0
              }
              onClick={handleExecuteSoftReset}
              className="w-full min-h-[42px] rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {resetBusy
                ? tr('Running Soft Reset Batch...', 'جاري تنفيذ إعادة الضبط...')
                : tr('Soft Reset Selected Data (7-Day Recovery)', 'إعادة ضبط البيانات المحددة (استرداد خلال 7 أيام)')}
            </button>
          </div>
        </div>

        {resetProgress && (
          <BatchProgressBar
            label={tr('Account reset / restore progress', 'تقدم إعادة الضبط / الاستعادة')}
            progress={resetProgress}
            isAr={isAr}
          />
        )}

        {resetFeedback && (
          <FeedbackAlert ok={resetFeedback.ok} message={resetFeedback.message} />
        )}
      </section>

      {/* Section 5: Persistent Records for Every Booking & Alert */}
      <section
        data-testid="owner-booking-records-section"
        className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-emerald-500" />
              <span>
                {tr(
                  `5. Every Booking & Alert Records (${filteredBookingRecords.length})`,
                  `5. سجلات كل حجز وتنبيه (${filteredBookingRecords.length})`
                )}
              </span>
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {tr(
                `Complete permanent ledger pairing every booking with its alert history, sound chimes, and vibration records (${shopTimezone}).`,
                `سجل دائم متكامل يربط كل حجز بتاريخ تنبيهاته ونغمات الصوت وسجلات الاهتزاز (${shopTimezone}).`
              )}
            </p>
          </div>

          <button
            type="button"
            data-testid="export-booking-records-csv-btn"
            disabled={filteredBookingRecords.length === 0}
            onClick={() => triggerBookingRecordsCsvDownload(filteredBookingRecords)}
            className="min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-800 dark:text-stone-200 hover:border-amber-500 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{tr('Export Records CSV', 'تصدير السجلات CSV')}</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `${tr('All', 'الكل')} (${bookingRecordsLedger.length})`],
                [
                  'completed',
                  `${tr('Completed', 'مكتمل')} (${
                    bookingRecordsLedger.filter((r) => r.status === 'completed').length
                  })`,
                ],
                [
                  'confirmed',
                  `${tr('Confirmed', 'مؤكد')} (${
                    bookingRecordsLedger.filter((r) => r.status === 'confirmed').length
                  })`,
                ],
                [
                  'cancelled',
                  `${tr('Cancelled', 'ملغي')} (${
                    bookingRecordsLedger.filter((r) => r.status === 'cancelled').length
                  })`,
                ],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-testid={`booking-records-filter-${key}`}
                onClick={() => setBookingRecordFilter(key)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  bookingRecordFilter === key
                    ? 'bg-amber-500 text-stone-950 font-bold'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              data-testid="booking-records-search"
              value={bookingRecordSearch}
              onChange={(e) => setBookingRecordSearch(e.target.value)}
              placeholder={tr('Filter code, client, barber...', 'تصفية بالكود أو العميل أو الحلاق...')}
              className="w-full min-h-[36px] ps-8 pe-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs"
            />
          </div>
        </div>

        {filteredBookingRecords.length === 0 ? (
          <p className="text-xs text-stone-500 dark:text-stone-400 py-3">
            {tr('No booking records match your current filter.', 'لا توجد سجلات حجوزات مطابقة للتصفية الحالية.')}
          </p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {filteredBookingRecords.map((rec) => (
              <div
                key={rec.bookingId}
                data-testid={`booking-record-row-${rec.bookingCode}`}
                className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-400">
                      {rec.bookingCode}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        rec.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : rec.status === 'cancelled' || rec.status === 'no-show'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {localizeBookingStatus(rec.status)}
                    </span>
                    <span className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      {rec.customerName}
                    </span>
                    <span className="text-[11px] text-stone-500 dark:text-stone-400">
                      · {rec.serviceName} {tr('with', 'مع')} {rec.barberName}
                    </span>
                  </div>

                  <p className="text-[11px] text-stone-600 dark:text-stone-300">
                    {rec.latestAlert
                      ? `${tr('Latest alert', 'آخر تنبيه')} (${localizeNotificationEvent(rec.latestAlert.eventType)}): ${
                          rec.latestAlert.message
                        }`
                      : `${tr('Scheduled', 'مجدول')} ${rec.date} ${tr('at', 'الساعة')} ${rec.time} · ${tr('Record created', 'تاريخ الإنشاء')} ${formatShopTimestamp(
                          rec.createdAt
                        )}`}
                  </p>
                </div>

                <div className="flex flex-wrap sm:flex-col items-center sm:items-end gap-1.5 shrink-0 text-[11px] tabular-nums">
                  <span className="font-bold text-stone-900 dark:text-stone-100">
                    {BRAND.currencySymbol}
                    {rec.totalAmount.toLocaleString()} · {rec.date} {rec.time}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-stone-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-semibold">
                      {rec.alertCount}{' '}
                      {isAr ? 'تنبيهات' : `alert${rec.alertCount === 1 ? '' : 's'}`}
                    </span>
                    {rec.soundAlertCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                        {rec.soundAlertCount} {tr('sound', 'صوت')}
                      </span>
                    )}
                    {rec.vibratedCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                        {rec.vibratedCount} {tr('vibrated', 'اهتزاز')}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 6: Owner Activity Audit Log */}
      <section
        data-testid="owner-activity-log-section"
        className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <History className="w-4 h-4 text-amber-500" />
              <span>
                {tr(
                  `6. Owner Activity Audit Log (${filteredLogs.length})`,
                  `6. سجل تدقيق نشاط المالك (${filteredLogs.length})`
                )}
              </span>
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {tr(
                `Append-only record of who performed each governance action, what changed, and when (${shopTimezone}).`,
                `سجل إضافي فقط يوثق من نفذ كل إجراء إداري وما الذي تغير ومتى (${shopTimezone}).`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label={tr('Filter activity log by action', 'تصفية سجل النشاط حسب الإجراء')}
              data-testid="activity-log-filter"
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value as 'all' | ActivityActionType)}
              className="min-h-[38px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs font-semibold"
            >
              <option value="all">{tr('All Actions', 'جميع الإجراءات')}</option>
              <option value="refresh_app_data">{tr('Cache Refresh', 'تحديث الذاكرة المؤقتة')}</option>
              <option value="archive_old_bookings">{tr('Archive Bookings', 'أرشفة الحجوزات')}</option>
              <option value="anonymize_customer">{tr('Privacy Scrub', 'إخفاء بيانات العميل')}</option>
              <option value="soft_reset_account">{tr('Soft Reset', 'إعادة ضبط مرنة')}</option>
              <option value="restore_account_data">{tr('Data Restored', 'استعادة البيانات')}</option>
              <option value="purge_expired_backup">{tr('Backup Purged', 'حذف النسخة الاحتياطية')}</option>
            </select>

            <button
              type="button"
              data-testid="export-activity-log-csv-btn"
              aria-label={tr('Export activity log CSV', 'تصدير سجل النشاط CSV')}
              disabled={filteredLogs.length === 0}
              onClick={() => {
                triggerActivityLogsCsvDownload(filteredLogs);
                trackActivityLogExport(filteredLogs.length, logFilter);
              }}
              className="min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-800 dark:text-stone-200 hover:border-amber-500 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{tr('Export CSV', 'تصدير CSV')}</span>
            </button>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="text-xs text-stone-500 dark:text-stone-400 py-3">
            {tr(
              'No governance actions recorded yet. Every cache refresh, archive, privacy scrub, and account reset appears here automatically.',
              'لم تُسجل أي إجراءات حوكمة بعد. كل تحديث للذاكرة أو أرشفة أو إخفاء بيانات أو إعادة ضبط يظهر هنا تلقائياً.'
            )}
          </p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {filteredLogs.map((entry) => {
              const badge = ACTION_BADGE_META[entry.action] || {
                label: entry.action,
                labelAr: entry.action,
                className: 'bg-stone-500/15 text-stone-700 dark:text-stone-300',
              };
              return (
                <div
                  key={entry.id}
                  data-testid="activity-log-row"
                  className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${badge.className}`}
                      >
                        {isAr ? badge.labelAr : badge.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          entry.status === 'error'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {entry.status === 'error'
                          ? tr('error', 'خطأ')
                          : tr('success', 'نجاح')}
                      </span>
                      <span className="text-[11px] font-semibold text-stone-600 dark:text-stone-300">
                        {tr('By', 'بواسطة')} {entry.actorEmail}
                      </span>
                    </div>
                    <p className="text-xs text-stone-800 dark:text-stone-200">{entry.summary}</p>
                    {entry.error && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">{entry.error}</p>
                    )}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums shrink-0 sm:text-end">
                    <p>{formatShopTimestamp(entry.createdAt)}</p>
                    <p>
                      {entry.affectedCount} {tr('affected', 'متأثر')}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function BatchProgressBar({
  label,
  progress,
  isAr,
}: {
  label: string;
  progress: BatchProgressState;
  isAr?: boolean;
}) {
  return (
    <div
      data-testid="batch-progress-indicator"
      className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 space-y-1.5"
    >
      <div className="flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-stone-300 tabular-nums">
        <span>{label}</span>
        <span>
          {isAr ? 'دفعة' : 'Batch'} {progress.batchIndex}/{Math.max(1, progress.totalBatches)} · {progress.processed}/
          {progress.total} ({progress.percent}%)
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
        <div
          className="h-full bg-amber-500 transition-all duration-200"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
    </div>
  );
}

function FeedbackAlert({ ok, message }: { ok: boolean; message: string }) {
  return (
    <div
      className={`px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
        ok
          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
          : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30'
      }`}
    >
      <CheckCircle2 className="w-4 h-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
