import { useState, useMemo, useEffect, useRef } from 'react';
import {
  Bell,
  BellRing,
  Building2,
  CalendarX,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  DollarSign,
  Download,
  FileText,
  Gift,
  Globe,
  HelpCircle,
  Home,
  Inbox,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pause,
  Phone,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Star,
  Tag,
  Trash2,
  Upload,
  User,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, formatFirebaseAuthError } from '../firebase';
import { BRAND } from '../brand';
import type {
  ActivityLogEntry,
  BarberPortfolioItem,
  Booking,
  BookingStatus,
  ChatMessage,
  CustomerCutNote,
  FaqItem,
  FeatureFlags,
  FeatureKey,
  GiftCard,
  MemberProfile,
  MonthlyArchiveSummary,
  NotificationLogEntry,
  OwnerSessionInfo,
  PromoCode,
  QueueEntry,
  QueueStatus,
  ReminderLog,
  Service,
  ServiceAddon,
  ShopSettings,
  SoftDeleteRecoveryRecord,
  SoftDeleteScopeKey,
  SoundNotificationConfig,
  StaffMember,
  StyleGalleryItem,
  WaitlistEntry,
  WaitlistStatus,
} from '../types';
import { ActionTooltip } from './ActionTooltip';
import { BookingChat } from './BookingChat';
import { HolidayDates } from './HolidayDates';
import { NotificationBoard } from './NotificationBoard';
import { OwnerAnalytics } from './OwnerAnalytics';
import { OwnerDataAccount } from './OwnerDataAccount';
import { OwnerEmailMarketing } from './OwnerEmailMarketing';
import { OwnerRemindersCenter } from './OwnerRemindersCenter';
import { QrCheckInScanner } from './QrCheckInScanner';
import {
  DEFAULT_SOUND_NOTIFICATION_CONFIG,
  filterNotificationsForOwner,
  getUnreadNotificationCount,
  triggerNotificationVibration,
} from '../utils/notifications';
import type { BatchProgressState, CustomerDirectoryEntry } from '../utils/dataManagement';
import {
  addStyleGalleryEntry,
  filterOwnerBookings,
  findCustomerCutNote,
  generateBookingCode,
  generateGiftCardCode,
  generateQueueTicketCode,
  getBookingNetServiceTotal,
  getClientNoteKey,
  getDefaultTabForPillar,
  getLiveQueueSummary,
  getPillarForOwnerTab,
  OWNER_PILLAR_CONFIG,
  OWNER_PILLAR_ORDER,
  playNotificationChime,
  removeStyleGalleryEntry,
  resolvePaymentMethods,
  triggerBookingsCsvDownload,
  type OwnerPillar,
  type OwnerTab,
} from '../utils/booking';
import {
  trackOwnerTabNavigation,
  trackUserSignIn,
} from '../utils/analytics';
import {
  ESSENTIAL_ONLY_FLAGS,
  FEATURE_CATALOG,
  DEFAULT_FEATURE_FLAGS,
  resolveFeatureFlags,
} from '../utils/features';
import { compressPortfolioImage } from '../utils/image';
import {
  getOwnerSessionInfo,
  isOwnerEmail,
  setOwnerAuthenticated,
} from '../utils/storage';
import {
  buildTesterInviteText,
  createTesterPasscodeRecord,
  deleteTesterPasscode,
  getTesterPasscodeStatus,
  revokeTesterPasscode,
  toggleTesterPasscodeActive,
  verifyTesterPasscodeAgainstList,
} from '../utils/testerPasscodes';
import { useI18n } from '../i18n';

interface OwnerDashboardProps {
  bookings: Booking[];
  members?: MemberProfile[];
  settings: ShopSettings;
  reminders: ReminderLog[];
  notificationLogs?: NotificationLogEntry[];
  chatMessages?: ChatMessage[];
  queueEntries?: QueueEntry[];
  waitlist?: WaitlistEntry[];
  monthlySummaries?: Record<string, MonthlyArchiveSummary>;
  activityLogs?: ActivityLogEntry[];
  softDeleteBackup?: SoftDeleteRecoveryRecord | null;
  onUpdateBookingStatus: (bookingId: string, status: BookingStatus) => void;
  onCheckInBooking?: (bookingId: string) => void;
  onResolveRefund?: (bookingId: string, status: 'refunded' | 'rejected', adminNote?: string) => void;
  onSendMessage?: (msg: ChatMessage) => void;
  onMarkMessagesRead?: (bookingId: string, readerRole: 'customer' | 'barber') => void;
  onCreateBooking?: (booking: Booking) => void;
  onUpdateQueueStatus?: (entryId: string, status: QueueStatus) => void;
  onJoinQueue?: (entry: QueueEntry) => void;
  onUpdateWaitlistStatus?: (
    waitlistId: string,
    status: WaitlistStatus,
    extra?: { notifiedSlot?: string; notificationMessage?: string }
  ) => void;
  onUpdateSettings: (settings: ShopSettings) => void;
  onMarkReminderSent: (reminderId: string) => void;
  onBatchMarkRemindersSent?: (reminderIds: string[]) => void;
  onLogNotification?: (entry: NotificationLogEntry) => void;
  onMarkNotificationsRead?: (ids: string[]) => void;
  onNotificationLogsSynced?: (logs: NotificationLogEntry[]) => void;
  soundConfig?: SoundNotificationConfig;
  onUpdateSoundConfig?: (next: SoundNotificationConfig) => void;
  onTestSoundAlert?: (kind: 'alert' | 'complete') => { soundPlayed: boolean; vibrated: boolean };
  onLogActivity?: (entry: ActivityLogEntry) => Promise<void> | void;
  onRefreshAppData?: () => Promise<void> | void;
  onArchiveBookings?: (input: {
    eligibleBookings: Booking[];
    protectedSkippedCount: number;
    cutoffLabel: string;
    fromDate?: string;
    toDate: string;
    onProgress: (p: BatchProgressState) => void;
  }) => Promise<void>;
  onAnonymizeCustomer?: (input: {
    target: CustomerDirectoryEntry;
    onProgress: (p: BatchProgressState) => void;
  }) => Promise<{ anonRefCode: string }>;
  onSoftResetAccount?: (input: {
    scopes: SoftDeleteScopeKey[];
    confirmShopName: string;
    csvExported: boolean;
    actorEmail: string;
    onProgress: (p: BatchProgressState) => void;
  }) => Promise<void>;
  onRestoreSoftReset?: (input: {
    backup: SoftDeleteRecoveryRecord;
    actorEmail: string;
    onProgress: (p: BatchProgressState) => void;
  }) => Promise<void>;
  onPurgeSoftReset?: (input: {
    backupId?: string;
    actorEmail: string;
  }) => Promise<void>;
  ownerSession?: OwnerSessionInfo | null;
  onOwnerLogout?: () => void;
}


export function OwnerDashboard({
  bookings,
  members = [],
  settings,
  reminders,
  notificationLogs = [],
  chatMessages = [],
  queueEntries = [],
  waitlist = [],
  monthlySummaries = {},
  activityLogs = [],
  softDeleteBackup = null,
  onUpdateBookingStatus,
  onCheckInBooking,
  onResolveRefund,
  onSendMessage,
  onMarkMessagesRead,
  onCreateBooking,
  onUpdateQueueStatus,
  onJoinQueue,
  onUpdateWaitlistStatus,
  onUpdateSettings,
  onMarkReminderSent,
  onBatchMarkRemindersSent,
  onLogNotification,
  onMarkNotificationsRead,
  onNotificationLogsSynced,
  soundConfig,
  onUpdateSoundConfig,
  onTestSoundAlert,
  onLogActivity,
  onRefreshAppData,
  onArchiveBookings,
  onAnonymizeCustomer,
  onSoftResetAccount,
  onRestoreSoftReset,
  onPurgeSoftReset,
  ownerSession,
  onOwnerLogout,
}: OwnerDashboardProps) {
  const {
    isAr,
    tr,
    shopName,
    localizeService,
    localizeAddon,
    localizeStaff,
    localizeFaq,
    localizeBookingStatus,
    localizeWeekdayShort,
    localizeFeature,
  } = useI18n();

  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    try {
      return sessionStorage.getItem('wl_owner_authed') === 'true';
    } catch {
      return false;
    }
  });
  const [localSessionInfo, setLocalSessionInfo] = useState<OwnerSessionInfo | null>(() =>
    getOwnerSessionInfo()
  );
  const resolvedOwnerSession = ownerSession ?? localSessionInfo;
  const isTesterSession = resolvedOwnerSession?.role === 'tester';
  const testerLabel =
    resolvedOwnerSession?.label || tr('Client Reviewer', 'مراجع عميل');
  const [lockScreenMode, setLockScreenMode] = useState<'owner' | 'tester'>('owner');
  const [pinInput, setPinInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<OwnerTab>('bookings');
  const [lastTabByPillar, setLastTabByPillar] = useState<Partial<Record<OwnerPillar, OwnerTab>>>({});
  const [serviceSectionFilter, setServiceSectionFilter] = useState<
    'all' | 'menu' | 'team' | 'growth' | 'faqs'
  >('all');
  const [hoursSectionFilter, setHoursSectionFilter] = useState<
    'all' | 'schedule' | 'payments' | 'connect' | 'security'
  >('all');

  const activePillar = getPillarForOwnerTab(activeTab);

  const handleSelectOwnerTab = (tab: OwnerTab) => {
    const pillar = getPillarForOwnerTab(tab);
    setLastTabByPillar((prev) => ({ ...prev, [pillar]: tab }));
    setActiveTab(tab);
  };

  const handleSelectOwnerPillar = (pillar: OwnerPillar) => {
    const nextTab = getDefaultTabForPillar(pillar, lastTabByPillar);
    setActiveTab(nextTab);
  };

  // Active in-app chat modal & real-time alert controls
  const [chatBookingId, setChatBookingId] = useState<string | null>(null);
  const [showOwnerNotifications, setShowOwnerNotifications] = useState(false);
  const [fallbackSoundConfig, setFallbackSoundConfig] = useState<SoundNotificationConfig>(
    DEFAULT_SOUND_NOTIFICATION_CONFIG
  );
  const resolvedSoundConfig = soundConfig ?? fallbackSoundConfig;
  const soundAlertsEnabled = resolvedSoundConfig.soundEnabled;
  const handleSoundConfigChange = (next: SoundNotificationConfig) => {
    if (onUpdateSoundConfig) {
      onUpdateSoundConfig(next);
    } else {
      setFallbackSoundConfig(next);
    }
  };
  const [newMessageBanner, setNewMessageBanner] = useState<ChatMessage | null>(null);
  const [inboxQuickReply, setInboxQuickReply] = useState<Record<string, string>>({});
  const seenCustomerMsgIdsRef = useRef<Set<string> | null>(null);

  const ownerNotifications = useMemo(
    () => filterNotificationsForOwner(notificationLogs),
    [notificationLogs]
  );
  const ownerUnreadCount = useMemo(
    () => getUnreadNotificationCount(ownerNotifications),
    [ownerNotifications]
  );

  // QR pass generator & check-in scanner modals
  const [qrBookingId, setQrBookingId] = useState<string | null>(null);
  const [showQrScanner, setShowQrScanner] = useState(false);

  // Walk-in modal
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInServiceId, setWalkInServiceId] = useState(settings.services[0]?.id || '');
  const [walkInBarberId, setWalkInBarberId] = useState(settings.staff[0]?.id || '');
  const [walkInTime, setWalkInTime] = useState('12:00');

  const [filterDate, setFilterDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [bookingSearchQuery, setBookingSearchQuery] = useState('');

  // New service form state
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcPrice, setNewSvcPrice] = useState('');
  const [newSvcVipPrice, setNewSvcVipPrice] = useState('');
  const [newSvcDuration, setNewSvcDuration] = useState('30');
  const [newSvcImageUrl, setNewSvcImageUrl] = useState('');
  const [newSvcImageUploading, setNewSvcImageUploading] = useState(false);

  // New add-on form state
  const [newAddonName, setNewAddonName] = useState('');
  const [newAddonPrice, setNewAddonPrice] = useState('');
  const [newAddonDuration, setNewAddonDuration] = useState('15');

  // New staff form state
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState('Barber');
  const [newStaffImageUrl, setNewStaffImageUrl] = useState('');
  const [newStaffImageUploading, setNewStaffImageUploading] = useState(false);

  // Barber & Style media upload state
  const [mediaUploadTargetId, setMediaUploadTargetId] = useState<string | null>(null);
  const [mediaUploadError, setMediaUploadError] = useState<string | null>(null);

  // Style Gallery form state
  const [newGalleryName, setNewGalleryName] = useState('');
  const [newGalleryDesc, setNewGalleryDesc] = useState('');
  const [newGalleryImageUrl, setNewGalleryImageUrl] = useState('');
  const [newGalleryServiceId, setNewGalleryServiceId] = useState('');
  const [newGalleryUploading, setNewGalleryUploading] = useState(false);
  const [styleGalleryError, setStyleGalleryError] = useState<string | null>(null);

  // Block date input
  const [blockDateInput, setBlockDateInput] = useState('');

  // Refund reject note prompt
  const [declineTargetId, setDeclineTargetId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState('');

  // Owner security PIN, Admin emails & Client/Tester passcodes
  const [newOwnerPin, setNewOwnerPin] = useState('');
  const [pinSavedNotice, setPinSavedNotice] = useState<string | null>(null);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [adminEmailNotice, setAdminEmailNotice] = useState<string | null>(null);
  const [testerPasscodeLabel, setTesterPasscodeLabel] = useState('');
  const [testerPasscodeExpiryDays, setTesterPasscodeExpiryDays] = useState<string>('7');
  const [generatedPasscodeReveal, setGeneratedPasscodeReveal] = useState<{
    id: string;
    label: string;
    plaintextCode: string;
    expiresAt?: string;
  } | null>(null);
  const [testerCopiedState, setTesterCopiedState] = useState<'code' | 'invite' | null>(null);
  const [testerPasscodeNotice, setTesterPasscodeNotice] = useState<string | null>(null);
  const [testerCreating, setTesterCreating] = useState(false);

  // Customer Cut Formula Note modal
  const [noteTarget, setNoteTarget] = useState<{
    clientKey: string;
    customerName: string;
    customerPhone: string;
  } | null>(null);
  const [noteFormulaInput, setNoteFormulaInput] = useState('');

  // Promo code creation form
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoDiscount, setNewPromoDiscount] = useState('15');
  const [newPromoDesc, setNewPromoDesc] = useState('');
  const [newPromoWeekdaysOnly, setNewPromoWeekdaysOnly] = useState(false);

  // Digital Gift Card issuance form
  const [newGiftRecipient, setNewGiftRecipient] = useState('');
  const [newGiftAmount, setNewGiftAmount] = useState('100');

  // Walk-in Queue quick-add form
  const [queueWalkInName, setQueueWalkInName] = useState('');
  const [queueWalkInPhone, setQueueWalkInPhone] = useState('');

  // FAQ manager form & payment notice
  const [newFaqQuestion, setNewFaqQuestion] = useState('');
  const [newFaqAnswer, setNewFaqAnswer] = useState('');
  const [paymentMethodNotice, setPaymentMethodNotice] = useState<string | null>(null);

  // Barber Portfolio manager state
  const [portfolioBarberId, setPortfolioBarberId] = useState<string>(
    () => settings.staff[0]?.id || ''
  );
  const [portfolioCaption, setPortfolioCaption] = useState('');
  const [portfolioTag, setPortfolioTag] = useState('');
  const [portfolioImageUrl, setPortfolioImageUrl] = useState('');
  const [portfolioUploading, setPortfolioUploading] = useState(false);
  const [portfolioError, setPortfolioError] = useState<string | null>(null);

  const activePortfolioBarber = useMemo(
    () =>
      settings.staff.find((s) => s.id === portfolioBarberId) ||
      settings.staff[0] ||
      null,
    [settings.staff, portfolioBarberId]
  );

  const activeWaitlist = useMemo(
    () =>
      waitlist
        .filter((w) => w.status === 'waiting' || w.status === 'notified')
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)),
    [waitlist]
  );

  const paymentMethods = useMemo(() => resolvePaymentMethods(settings), [settings]);

  const featureFlags = useMemo(() => resolveFeatureFlags(settings), [settings]);
  const activeFeatureCount = useMemo(
    () => FEATURE_CATALOG.filter((f) => featureFlags[f.key]).length,
    [featureFlags]
  );

  const activeQueueEntries = useMemo(
    () => queueEntries.filter((q) => q.status === 'waiting' || q.status === 'in-chair'),
    [queueEntries]
  );
  const queueSummary = useMemo(
    () => getLiveQueueSummary(queueEntries, settings.staff.length),
    [queueEntries, settings.staff.length]
  );

  // Unread customer chat tracking & grouped barber inbox threads across all dates
  const unreadCustomerMessages = useMemo(
    () => chatMessages.filter((m) => m.sender === 'customer' && !m.readAt),
    [chatMessages]
  );

  const unreadCountByBooking = useMemo(() => {
    const map: Record<string, number> = {};
    for (const msg of unreadCustomerMessages) {
      map[msg.bookingId] = (map[msg.bookingId] || 0) + 1;
    }
    return map;
  }, [unreadCustomerMessages]);

  const chatThreads = useMemo(() => {
    const bookingMap = new Map(bookings.map((b) => [b.id, b]));
    const grouped = new Map<string, ChatMessage[]>();
    for (const msg of chatMessages) {
      const list = grouped.get(msg.bookingId) || [];
      list.push(msg);
      grouped.set(msg.bookingId, list);
    }

    const threads: {
      booking: Booking;
      messages: ChatMessage[];
      latestMessage: ChatMessage;
      unreadCount: number;
    }[] = [];

    for (const [bId, msgs] of grouped.entries()) {
      const booking = bookingMap.get(bId);
      if (!booking || msgs.length === 0) continue;
      const sorted = [...msgs].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      const unreadCount = sorted.filter((m) => m.sender === 'customer' && !m.readAt).length;
      threads.push({
        booking,
        messages: sorted,
        latestMessage: sorted[sorted.length - 1],
        unreadCount,
      });
    }

    return threads.sort(
      (a, b) =>
        b.unreadCount - a.unreadCount ||
        new Date(b.latestMessage.createdAt).getTime() -
          new Date(a.latestMessage.createdAt).getTime()
    );
  }, [bookings, chatMessages]);

  // Trigger sound & toast alert when a new customer message arrives while owner is signed in
  useEffect(() => {
    if (!isAuthenticated) return;
    const customerMsgs = chatMessages.filter((m) => m.sender === 'customer');
    if (seenCustomerMsgIdsRef.current === null) {
      seenCustomerMsgIdsRef.current = new Set(customerMsgs.map((m) => m.id));
      return;
    }

    let latestArrived: ChatMessage | null = null;
    for (const msg of customerMsgs) {
      if (!seenCustomerMsgIdsRef.current.has(msg.id)) {
        seenCustomerMsgIdsRef.current.add(msg.id);
        if (!msg.readAt && msg.bookingId !== chatBookingId) {
          latestArrived = msg;
        }
      }
    }

    if (latestArrived) {
      setNewMessageBanner(latestArrived);
      if (soundAlertsEnabled) {
        playNotificationChime();
      }
      if (resolvedSoundConfig.vibrationEnabled) {
        triggerNotificationVibration([100, 50, 120]);
      }
    }
  }, [
    chatMessages,
    isAuthenticated,
    soundAlertsEnabled,
    resolvedSoundConfig.vibrationEnabled,
    chatBookingId,
  ]);

  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user?.email && isOwnerEmail(user.email, settings.adminEmails)) {
        setIsAuthenticated(true);
        try {
          sessionStorage.setItem('wl_owner_authed', 'true');
        } catch {
          // ignore
        }
      }
    });
    return () => unsub();
  }, [settings.adminEmails]);

  useEffect(() => {
    if (isAuthenticated) {
      trackOwnerTabNavigation(activeTab);
    }
  }, [isAuthenticated, activeTab]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = pinInput.trim();
    if (lockScreenMode === 'tester') {
      const result = await verifyTesterPasscodeAgainstList(
        val,
        settings.testerPasscodes || []
      );
      if (!result.ok || !result.matched) {
        const msgMap: Record<string, string> = {
          revoked: tr('This tester passcode has been revoked.', 'تم إلغاء رمز المعاينة هذا.'),
          paused: tr('This tester passcode is paused.', 'تم إيقاف رمز المعاينة مؤقتاً.'),
          expired: tr('This tester passcode has expired.', 'انتهت صلاحية رمز المعاينة.'),
          empty: tr('Enter a tester passcode.', 'أدخل رمز المعاينة.'),
          invalid: tr('Invalid tester passcode.', 'رمز المعاينة غير صحيح.'),
        };
        setAuthError(msgMap[result.reason || 'invalid'] || msgMap.invalid);
        return;
      }
      const nextSession: OwnerSessionInfo = {
        role: 'tester',
        passcodeId: result.matched.id,
        label: result.matched.label,
        authenticatedAt: new Date().toISOString(),
      };
      setOwnerAuthenticated(true, nextSession);
      setLocalSessionInfo(nextSession);
      setIsAuthenticated(true);
      setAuthError(null);
      trackUserSignIn('tester_passcode', 'tester');
      return;
    }

    const expectedPin = (settings.ownerPin || BRAND.ownerPin).trim();
    if (val === expectedPin || val === BRAND.ownerPassword) {
      const nextSession: OwnerSessionInfo = {
        role: 'owner',
        authenticatedAt: new Date().toISOString(),
      };
      setOwnerAuthenticated(true, nextSession);
      setLocalSessionInfo(nextSession);
      setIsAuthenticated(true);
      setAuthError(null);
      trackUserSignIn('owner_pin', 'owner');
    } else {
      setAuthError(tr('Invalid owner PIN or password.', 'رمز الدخول أو كلمة المرور غير صحيحة.'));
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);
    if (!auth) {
      setAuthError(
        tr(
          'Firebase Auth is not configured. Please sign in using your Owner PIN.',
          'تسجيل الدخول عبر Google غير مفعّل. يرجى استخدام رمز المالك PIN.'
        )
      );
      return;
    }
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      if (result.user.email && isOwnerEmail(result.user.email, settings.adminEmails)) {
        const nextSession: OwnerSessionInfo = {
          role: 'owner',
          authenticatedAt: new Date().toISOString(),
        };
        setOwnerAuthenticated(true, nextSession);
        setLocalSessionInfo(nextSession);
        setIsAuthenticated(true);
        trackUserSignIn('google', 'owner');
      } else {
        await signOut(auth);
        setAuthError(
          tr(
            `Signed in as ${result.user.email}, which is not authorized for owner access.`,
            `تم الدخول بحساب ${result.user.email} وهو غير مصرح له بصلاحية المالك.`
          )
        );
      }
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    }
  };

  const handleLogout = async () => {
    seenCustomerMsgIdsRef.current = null;
    setOwnerAuthenticated(false);
    setLocalSessionInfo(null);
    setIsAuthenticated(false);
    try {
      if (auth) await signOut(auth);
    } catch {
      // ignore
    }
    if (onOwnerLogout) {
      onOwnerLogout();
    }
  };

  const dailyBookings = useMemo(
    () => filterOwnerBookings(bookings, filterDate, statusFilter, bookingSearchQuery),
    [bookings, filterDate, statusFilter, bookingSearchQuery]
  );

  const barberDailyCounts = useMemo(() => {
    return settings.staff.map((member) => {
      const completed = bookings.filter(
        (b) => b.date === filterDate && b.barberId === member.id && b.status === 'completed'
      );
      return {
        id: member.id,
        name: member.name,
        cuts: completed.length,
        revenue: completed.reduce((sum, b) => sum + b.servicePrice, 0),
      };
    });
  }, [bookings, filterDate, settings.staff]);

  const refundRequests = useMemo(
    () => bookings.filter((b) => b.refundStatus === 'requested'),
    [bookings]
  );

  const allRefunds = useMemo(
    () => bookings.filter((b) => b.refundStatus && b.refundStatus !== 'none'),
    [bookings]
  );

  const stats = useMemo(() => {
    const noShows = bookings.filter((b) => b.status === 'no-show').length;
    const depositsKept = bookings
      .filter((b) => b.status !== 'cancelled' && b.refundStatus !== 'refunded')
      .reduce((sum, b) => sum + b.depositAmount, 0);
    return {
      total: bookings.length,
      noShows,
      depositsKept,
      pendingRefunds: refundRequests.length,
    };
  }, [bookings, refundRequests]);

  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSvcName.trim() || !newSvcPrice) return;
    const stdPrice = Number(newSvcPrice);
    const parsedVip = Number(newSvcVipPrice);
    const svc: Service = {
      id: `svc-${Date.now()}`,
      name: newSvcName.trim(),
      description: 'Custom salon service',
      price: stdPrice,
      vipPrice: parsedVip > 0 ? parsedVip : Math.round(stdPrice * 1.5),
      durationMinutes: Number(newSvcDuration) || 30,
      ...(newSvcImageUrl.trim() ? { imageUrl: newSvcImageUrl.trim() } : {}),
    };
    onUpdateSettings({ ...settings, services: [...settings.services, svc] });
    setNewSvcName('');
    setNewSvcPrice('');
    setNewSvcVipPrice('');
    setNewSvcImageUrl('');
  };

  const handleUpdateServiceImage = (serviceId: string, imageUrl: string) => {
    onUpdateSettings({
      ...settings,
      services: settings.services.map((s) =>
        s.id === serviceId ? { ...s, imageUrl } : s
      ),
    });
  };

  const handleRemoveService = (id: string) => {
    onUpdateSettings({
      ...settings,
      services: settings.services.filter((s) => s.id !== id),
    });
  };

  const handleAddAddon = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newAddonName.trim();
    const parsedPrice = Number(newAddonPrice);
    if (!cleanName || !parsedPrice || parsedPrice < 0) return;
    const nextAddon: ServiceAddon = {
      id: `addon-${Date.now()}`,
      name: cleanName,
      price: parsedPrice,
      durationMinutes: Number(newAddonDuration) || 10,
    };
    const currentAddOns = settings.addOns ?? BRAND.addOns;
    onUpdateSettings({ ...settings, addOns: [...currentAddOns, nextAddon] });
    setNewAddonName('');
    setNewAddonPrice('');
  };

  const handleRemoveAddon = (id: string) => {
    const currentAddOns = settings.addOns ?? BRAND.addOns;
    onUpdateSettings({
      ...settings,
      addOns: currentAddOns.filter((a) => a.id !== id),
    });
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim()) return;
    const member: StaffMember = {
      id: `barber-${Date.now()}`,
      name: newStaffName.trim(),
      role: newStaffRole.trim() || 'Barber',
      specialty: 'All cuts',
      ...(newStaffImageUrl.trim() ? { imageUrl: newStaffImageUrl.trim() } : {}),
    };
    onUpdateSettings({ ...settings, staff: [...settings.staff, member] });
    setNewStaffName('');
    setNewStaffImageUrl('');
  };

  const handleUpdateBarberProfile = (
    barberId: string,
    patch: { name?: string; role?: string; imageUrl?: string }
  ) => {
    onUpdateSettings({
      ...settings,
      staff: settings.staff.map((m) =>
        m.id === barberId ? { ...m, ...patch } : m
      ),
    });
  };

  const handleCompressAndApplySingleImage = async (
    file: File | undefined,
    targetKey: string,
    onDone: (compressedUrl: string) => void,
    setLocalLoading?: (loading: boolean) => void
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMediaUploadError(
        tr(
          'Please choose a valid image file (JPG, PNG, or WebP).',
          'يرجى اختيار ملف صورة صالح (JPG أو PNG أو WebP).'
        )
      );
      return;
    }
    setMediaUploadError(null);
    setMediaUploadTargetId(targetKey);
    if (setLocalLoading) setLocalLoading(true);
    try {
      const compressed = await compressPortfolioImage(file);
      onDone(compressed);
    } catch {
      setMediaUploadError(
        tr(
          'Could not process that image. Please try a smaller photo.',
          'تعذرت معالجة هذه الصورة. يرجى تجربة صورة أصغر حجماً.'
        )
      );
    } finally {
      setMediaUploadTargetId(null);
      if (setLocalLoading) setLocalLoading(false);
    }
  };

  const handleAddStyleGalleryItem = (e: React.FormEvent) => {
    e.preventDefault();
    setStyleGalleryError(null);
    const result = addStyleGalleryEntry(settings.styleGallery || [], {
      name: newGalleryName,
      description: newGalleryDesc,
      imageUrl: newGalleryImageUrl,
      linkedServiceId: newGalleryServiceId || undefined,
    });
    if (result.error) {
      setStyleGalleryError(result.error);
      return;
    }
    onUpdateSettings({
      ...settings,
      styleGallery: result.styleGallery,
      // Keep linked service card image synced if service currently has no image
      services: newGalleryServiceId
        ? settings.services.map((svc) =>
            svc.id === newGalleryServiceId && !svc.imageUrl && result.added
              ? { ...svc, imageUrl: result.added.imageUrl }
              : svc
          )
        : settings.services,
    });
    setNewGalleryName('');
    setNewGalleryDesc('');
    setNewGalleryImageUrl('');
    setNewGalleryServiceId('');
  };

  const handleUpdateStyleGalleryItem = (
    itemId: string,
    patch: Partial<Pick<StyleGalleryItem, 'name' | 'description' | 'imageUrl' | 'linkedServiceId'>>
  ) => {
    onUpdateSettings({
      ...settings,
      styleGallery: (settings.styleGallery || []).map((item) =>
        item.id === itemId ? { ...item, ...patch } : item
      ),
    });
  };

  const handleRemoveStyleGalleryItem = (itemId: string) => {
    onUpdateSettings({
      ...settings,
      styleGallery: removeStyleGalleryEntry(settings.styleGallery || [], itemId),
    });
  };

  const handleRemoveStaff = (id: string) => {
    onUpdateSettings({
      ...settings,
      staff: settings.staff.filter((s) => s.id !== id),
    });
  };

  const handleToggleBarberOffDay = (barberId: string, dayIndex: number) => {
    onUpdateSettings({
      ...settings,
      staff: settings.staff.map((m) => {
        if (m.id !== barberId) return m;
        const current = m.offDays || [];
        const next = current.includes(dayIndex)
          ? current.filter((d) => d !== dayIndex)
          : [...current, dayIndex].sort();
        return { ...m, offDays: next };
      }),
    });
  };

  const handleUpdateBarberShift = (
    barberId: string,
    field: 'shiftStart' | 'shiftEnd',
    value: string
  ) => {
    onUpdateSettings({
      ...settings,
      staff: settings.staff.map((m) =>
        m.id === barberId ? { ...m, [field]: value || undefined } : m
      ),
    });
  };

  const handleUploadPortfolioFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || !activePortfolioBarber) return;
    setPortfolioError(null);
    setPortfolioUploading(true);
    try {
      const uploadedItems: BarberPortfolioItem[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        const compressedUrl = await compressPortfolioImage(file);
        uploadedItems.push({
          id: `pf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          imageUrl: compressedUrl,
          caption: portfolioCaption.trim() || file.name.replace(/\.[^.]+$/, ''),
          ...(portfolioTag.trim() ? { styleTag: portfolioTag.trim() } : {}),
          addedAt: new Date().toISOString(),
        });
      }
      if (uploadedItems.length === 0) {
        setPortfolioError(
          tr(
            'Please select valid image files (JPG, PNG, or WebP).',
            'يرجى اختيار ملفات صور صالحة (JPG أو PNG أو WebP).'
          )
        );
        return;
      }
      onUpdateSettings({
        ...settings,
        staff: settings.staff.map((m) =>
          m.id === activePortfolioBarber.id
            ? { ...m, portfolio: [...uploadedItems, ...(m.portfolio || [])] }
            : m
        ),
      });
      setPortfolioCaption('');
      setPortfolioTag('');
    } catch {
      setPortfolioError(
        tr(
          'Could not process one or more photos. Please try smaller images.',
          'تعذرت معالجة إحدى الصور. يرجى تجربة صور أصغر حجماً.'
        )
      );
    } finally {
      setPortfolioUploading(false);
    }
  };

  const handleAddPortfolioUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePortfolioBarber) return;
    const cleanUrl = portfolioImageUrl.trim();
    if (!cleanUrl) return;
    setPortfolioError(null);
    const nextItem: BarberPortfolioItem = {
      id: `pf-${Date.now()}`,
      imageUrl: cleanUrl,
      caption: portfolioCaption.trim() || 'Signature Cut',
      ...(portfolioTag.trim() ? { styleTag: portfolioTag.trim() } : {}),
      addedAt: new Date().toISOString(),
    };
    onUpdateSettings({
      ...settings,
      staff: settings.staff.map((m) =>
        m.id === activePortfolioBarber.id
          ? { ...m, portfolio: [nextItem, ...(m.portfolio || [])] }
          : m
      ),
    });
    setPortfolioImageUrl('');
    setPortfolioCaption('');
    setPortfolioTag('');
  };

  const handleRemovePortfolioItem = (barberId: string, itemId: string) => {
    onUpdateSettings({
      ...settings,
      staff: settings.staff.map((m) =>
        m.id === barberId
          ? { ...m, portfolio: (m.portfolio || []).filter((p) => p.id !== itemId) }
          : m
      ),
    });
  };

  const handleSaveCutNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTarget) return;
    const trimmed = noteFormulaInput.trim();
    const currentNotes = { ...(settings.customerNotes || {}) };
    if (!trimmed) {
      delete currentNotes[noteTarget.clientKey];
    } else {
      const updatedNote: CustomerCutNote = {
        clientKey: noteTarget.clientKey,
        customerName: noteTarget.customerName,
        customerPhone: noteTarget.customerPhone,
        formula: trimmed,
        updatedAt: new Date().toISOString(),
      };
      currentNotes[noteTarget.clientKey] = updatedNote;
    }
    onUpdateSettings({ ...settings, customerNotes: currentNotes });
    onLogNotification?.({
      id: `nlog-cutnote-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      eventType: 'notes_updated',
      channel: 'In-App',
      recipientType: 'owner',
      recipientLabel: settings.reminderConfig?.ownerAlertEmail || BRAND.ownerEmail || 'Shop Owner',
      title: trimmed ? 'Cut Formula Saved' : 'Cut Formula Cleared',
      actorRole: 'owner',
      message: trimmed
        ? `Saved haircut memory formula for ${noteTarget.customerName}: "${trimmed}"`
        : `Cleared saved haircut memory formula for ${noteTarget.customerName}.`,
      status: 'sent',
      createdAt: new Date().toISOString(),
    });
    setNoteTarget(null);
    setNoteFormulaInput('');
  };

  const handleAddPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newPromoCode.trim().toUpperCase().replace(/\s+/g, '');
    const pct = Number(newPromoDiscount);
    if (!cleanCode || !pct || pct <= 0 || pct > 90) return;

    const current = settings.promoCodes || [];
    if (current.some((p) => p.code.toUpperCase() === cleanCode)) return;

    const nextPromo: PromoCode = {
      code: cleanCode,
      discountPercent: pct,
      description: newPromoDesc.trim() || `${pct}% off booking`,
      active: true,
      weekdaysOnly: newPromoWeekdaysOnly,
    };
    onUpdateSettings({ ...settings, promoCodes: [nextPromo, ...current] });
    setNewPromoCode('');
    setNewPromoDesc('');
    setNewPromoWeekdaysOnly(false);
  };

  const handleTogglePromoActive = (code: string) => {
    onUpdateSettings({
      ...settings,
      promoCodes: (settings.promoCodes || []).map((p) =>
        p.code === code ? { ...p, active: !p.active } : p
      ),
    });
  };

  const handleRemovePromo = (code: string) => {
    onUpdateSettings({
      ...settings,
      promoCodes: (settings.promoCodes || []).filter((p) => p.code !== code),
    });
  };

  const handleToggleFeature = (key: FeatureKey) => {
    const nextValue = !featureFlags[key];
    const nextFlags: FeatureFlags = { ...featureFlags, [key]: nextValue };
    onUpdateSettings({
      ...settings,
      featureFlags: nextFlags,
      ...(key === 'homeService' ? { homeServiceEnabled: nextValue } : {}),
    });
  };

  const handleApplyFeaturePreset = (flags: FeatureFlags) => {
    onUpdateSettings({
      ...settings,
      featureFlags: flags,
      homeServiceEnabled: flags.homeService,
    });
  };

  const handleOwnerCreateGiftCard = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.max(25, Number(newGiftAmount) || 0);
    if (!amount) return;
    const card: GiftCard = {
      code: generateGiftCardCode('SC'),
      initialBalance: amount,
      remainingBalance: amount,
      recipientName: newGiftRecipient.trim() || tr('Valued Guest', 'ضيف كريم'),
      senderName: tr('Shop Desk', 'إدارة الصالون'),
      active: true,
      createdAt: new Date().toISOString(),
    };
    onUpdateSettings({
      ...settings,
      giftCards: [card, ...(settings.giftCards || [])],
    });
    setNewGiftRecipient('');
  };

  const handleToggleGiftCardActive = (cardCode: string) => {
    onUpdateSettings({
      ...settings,
      giftCards: (settings.giftCards || []).map((g) =>
        g.code === cardCode ? { ...g, active: !g.active } : g
      ),
    });
  };

  const handleRemoveGiftCard = (cardCode: string) => {
    onUpdateSettings({
      ...settings,
      giftCards: (settings.giftCards || []).filter((g) => g.code !== cardCode),
    });
  };

  const handleOwnerAddQueueWalkIn = (e: React.FormEvent) => {
    e.preventDefault();
    const name = queueWalkInName.trim();
    if (!name || !onJoinQueue) return;
    const defaultSvc = settings.services[0];
    const entry: QueueEntry = {
      id: `q-${Date.now()}`,
      ticketCode: generateQueueTicketCode(queueEntries),
      customerName: name,
      customerPhone: queueWalkInPhone.trim() || 'Walk-in',
      serviceId: defaultSvc?.id || 'svc-walkin',
      serviceName: defaultSvc?.name || 'Haircut',
      barberId: 'any',
      barberName: 'First Available',
      estimatedMinutes: defaultSvc?.durationMinutes || 30,
      status: 'waiting',
      joinedAt: new Date().toISOString(),
    };
    onJoinQueue(entry);
    setQueueWalkInName('');
    setQueueWalkInPhone('');
  };

  const handleBlockDate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockDateInput || settings.blockedDates.includes(blockDateInput)) return;
    onUpdateSettings({
      ...settings,
      blockedDates: [...settings.blockedDates, blockDateInput].sort(),
    });
    setBlockDateInput('');
  };

  const handleUnblockDate = (dateStr: string) => {
    onUpdateSettings({
      ...settings,
      blockedDates: settings.blockedDates.filter((d) => d !== dateStr),
    });
  };

  const handleCreateWalkIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkInName.trim()) return;

    const svc = settings.services.find((s) => s.id === walkInServiceId) || settings.services[0];
    const barber = settings.staff.find((s) => s.id === walkInBarberId) || settings.staff[0];
    if (!svc || !barber) return;

    const code = generateBookingCode('WK');
    const newBooking: Booking = {
      id: `bk-walkin-${Date.now()}`,
      code,
      serviceId: svc.id,
      serviceName: svc.name,
      servicePrice: svc.price,
      durationMinutes: svc.durationMinutes,
      barberId: barber.id,
      barberName: barber.name,
      date: filterDate,
      time: walkInTime,
      customerName: walkInName.trim(),
      customerPhone: walkInPhone.trim() || '+966 50 000 0000',
      depositAmount: 0,
      paystackRef: 'WALK-IN',
      status: 'confirmed',
      checkedInAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    if (onCreateBooking) {
      onCreateBooking(newBooking);
    }
    setShowWalkInModal(false);
    setWalkInName('');
    setWalkInPhone('');
  };

  const activeChatBooking = bookings.find((b) => b.id === chatBookingId) || null;
  const activeQrBooking = bookings.find((b) => b.id === qrBookingId) || null;

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 sm:py-20">
        <form
          onSubmit={handleLogin}
          className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 sm:p-8 space-y-5 shadow-sm"
        >
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-md"
            style={{ background: settings.accentColor || BRAND.colors.accent }}
          >
            {lockScreenMode === 'tester' ? (
              <KeyRound className="w-5 h-5" />
            ) : (
              <Lock className="w-5 h-5" />
            )}
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-stone-900 dark:text-stone-100">
              {lockScreenMode === 'tester'
                ? tr('Client & Tester Preview', 'معاينة الإدارة للعملاء')
                : tr('Owner Dashboard', 'لوحة تحكم المالك')}
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400 mt-1">
              {lockScreenMode === 'tester'
                ? tr(
                    'Enter the client/tester passcode provided by the owner to preview the dashboard.',
                    'أدخل رمز المعاينة المرسل من المالك لتجربة لوحة الإدارة.'
                  )
                : tr(
                    'Enter your owner PIN or sign in with Google to manage bookings, staff, refunds, and live chat.',
                    'أدخل رمز المالك PIN أو سجّل الدخول عبر Google لإدارة الحجوزات، الحلاقين، الاسترداد، والمحادثة المباشرة.'
                  )}
            </p>
          </div>

          {authError && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 p-3 rounded-xl border border-rose-200 dark:border-rose-900">
              {authError}
            </p>
          )}

          <div>
            <label
              htmlFor="owner-pin"
              className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
            >
              {lockScreenMode === 'tester'
                ? tr('Tester Passcode', 'رمز المعاينة')
                : tr('Owner PIN', 'رمز المالك (PIN)')}
            </label>
            <input
              id="owner-pin"
              type="password"
              dir="ltr"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder={
                lockScreenMode === 'tester'
                  ? 'SC-XXXX-XXXX'
                  : tr('Enter owner PIN', 'أدخل رمز المالك PIN')
              }
              className="w-full min-h-[48px] px-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl font-semibold text-sm text-white shadow-sm cursor-pointer"
            style={{ background: settings.accentColor || BRAND.colors.accent }}
          >
            {lockScreenMode === 'tester'
              ? tr('Enter Admin Preview', 'دخول معاينة الإدارة')
              : tr('Unlock Dashboard', 'فتح لوحة التحكم')}
          </button>

          {lockScreenMode === 'owner' && (
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full min-h-[48px] rounded-xl font-semibold text-sm border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors cursor-pointer"
            >
              {tr('Sign in with Google', 'تسجيل الدخول عبر Google')}
            </button>
          )}

          <div className="pt-2 border-t border-stone-100 dark:border-stone-800 text-center">
            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setPinInput('');
                setLockScreenMode((m) => (m === 'owner' ? 'tester' : 'owner'));
              }}
              className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
            >
              {lockScreenMode === 'owner'
                ? tr('Have a client / tester passcode?', 'هل لديك رمز معاينة للعملاء؟')
                : tr('Back to owner PIN sign-in', 'العودة لدخول المالك')}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-10 space-y-4 sm:space-y-6">
      {isTesterSession && (
        <div
          data-testid="tester-preview-banner"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div className="flex items-start gap-2.5">
            <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
            <div className="text-xs">
              <p className="font-bold text-stone-900 dark:text-stone-100">
                {tr('Client & Tester Preview Session', 'جلسة معاينة للعملاء والمختبرين')} ·{' '}
                <span className="text-amber-700 dark:text-amber-300">{testerLabel}</span>
              </p>
              <p className="text-stone-600 dark:text-stone-300 mt-0.5">
                {tr(
                  'Signed in with a dedicated passcode. Changes stay in local preview only; owner credentials, admin emails, and destructive account resets are locked.',
                  'تم الدخول برمز معاينة مخصص. تبقى التعديلات في المعاينة المحلية فقط؛ بيانات المالك والمدراء وإعادة الضبط الحساسة مقفلة.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[36px] px-3.5 rounded-xl text-xs font-semibold border border-amber-500/40 bg-white/80 dark:bg-stone-900 text-stone-900 dark:text-stone-100 hover:bg-amber-500/20 shrink-0 cursor-pointer"
          >
            {tr('Exit Preview', 'إنهاء المعاينة')}
          </button>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100">
            {tr('Owner Dashboard', 'لوحة تحكم المالك')}
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {shopName} ·{' '}
            {isTesterSession
              ? tr(`Tester Preview (${testerLabel})`, `معاينة (${testerLabel})`)
              : tr('Live Management Hub', 'مركز الإدارة المباشر')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ActionTooltip
            title={tr('Notification Board', 'لوحة التنبيهات')}
            description={tr(
              'View all real-time shop alerts for new bookings, completions, cancellations, reviews, tips & refunds.',
              'اعرض جميع تنبيهات الصالون الفورية للحجوزات الجديدة والإتمام والإلغاء والتقييمات والاسترداد.'
            )}
          >
            <button
              type="button"
              data-testid="owner-notification-board-btn"
              onClick={() => setShowOwnerNotifications(true)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
                ownerUnreadCount > 0
                  ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                  : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <BellRing className={`w-3.5 h-3.5 ${ownerUnreadCount > 0 ? 'text-amber-500' : ''}`} />
              <span>{tr('Alerts', 'التنبيهات')}</span>
              {ownerUnreadCount > 0 && (
                <span
                  data-testid="owner-notification-unread-badge"
                  className="px-1.5 py-0.5 rounded-full bg-amber-500 text-stone-950 font-bold text-[10px] tabular-nums"
                >
                  {ownerUnreadCount}
                </span>
              )}
            </button>
          </ActionTooltip>

          {featureFlags.barberChat && (
            <>
              <ActionTooltip
                title={tr('Customer Chat Inbox', 'صندوق رسائل العملاء')}
                description={tr(
                  'Open direct chat threads with customers who messaged about their appointments.',
                  'افتح محادثات مباشرة مع العملاء الذين أرسلوا استفسارات حول مواعيدهم.'
                )}
              >
                <button
                  type="button"
                  data-testid="owner-chat-badge-btn"
                  onClick={() => handleSelectOwnerTab('messages')}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
                    unreadCustomerMessages.length > 0
                      ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                      : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  <Bell className={`w-3.5 h-3.5 ${unreadCustomerMessages.length > 0 ? 'text-amber-500 animate-pulse' : ''}`} />
                  <span>{tr('Inbox', 'الرسائل')}</span>
                  {unreadCustomerMessages.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-stone-950 font-bold text-[10px] tabular-nums">
                      {unreadCustomerMessages.length}
                    </span>
                  )}
                </button>
              </ActionTooltip>

              <ActionTooltip
                title={
                  soundAlertsEnabled
                    ? tr('Mute Sound Chime', 'كتم التنبيه الصوتي')
                    : tr('Enable Sound Chime', 'تفعيل التنبيه الصوتي')
                }
                description={tr(
                  'Toggle audio chimes when a new customer chat message arrives.',
                  'تشغيل أو إيقاف النغمة الصوتية عند وصول رسالة جديدة من عميل.'
                )}
              >
                <button
                  type="button"
                  aria-label={
                    soundAlertsEnabled
                      ? tr('Mute chat sound alerts', 'كتم تنبيهات صوت الدردشة')
                      : tr('Enable chat sound alerts', 'تفعيل تنبيهات صوت الدردشة')
                  }
                  onClick={() =>
                    handleSoundConfigChange({
                      ...resolvedSoundConfig,
                      soundEnabled: !resolvedSoundConfig.soundEnabled,
                    })
                  }
                  className="min-h-[40px] px-3 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 cursor-pointer"
                >
                  {soundAlertsEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-stone-400" />
                  )}
                  <span className="hidden sm:inline">
                    {soundAlertsEnabled ? tr('Sound On', 'الصوت مفعّل') : tr('Muted', 'صامت')}
                  </span>
                </button>
              </ActionTooltip>
            </>
          )}

          <ActionTooltip
            title={tr('Lock Dashboard', 'قفل لوحة التحكم')}
            description={tr(
              'Sign out of the Owner Dashboard and return to the sign-in screen.',
              'تسجيل الخروج من لوحة تحكم المالك والعودة إلى شاشة القفل.'
            )}
            align="right"
          >
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {tr('Sign Out', 'تسجيل الخروج')}
            </button>
          </ActionTooltip>
        </div>
      </div>

      {/* Live Incoming Customer Message Toast Alert */}
      {newMessageBanner && (
        <div
          data-testid="owner-new-message-alert"
          className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <Bell className="w-5 h-5 text-amber-500 shrink-0 mt-0.5 animate-bounce" />
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                {tr(`New Message from ${newMessageBanner.senderName}`, `رسالة جديدة من ${newMessageBanner.senderName}`)}
              </p>
              <p className="text-sm text-stone-900 dark:text-stone-100 truncate mt-0.5">
                &ldquo;{newMessageBanner.text}&rdquo;
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setChatBookingId(newMessageBanner.bookingId);
                setNewMessageBanner(null);
              }}
              className="min-h-[36px] px-3.5 rounded-xl text-xs font-bold bg-amber-500 text-stone-950 hover:bg-amber-400 cursor-pointer"
            >
              {tr('Open & Reply', 'فتح والرد')}
            </button>
            <button
              type="button"
              onClick={() => setNewMessageBanner(null)}
              className="min-h-[36px] px-3 rounded-xl text-xs font-semibold border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 cursor-pointer"
            >
              {tr('Dismiss', 'تجاهل')}
            </button>
          </div>
        </div>
      )}

      {/* Interactive Top Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('all');
            handleSelectOwnerTab('bookings');
          }}
          className="text-start bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 hover:border-amber-500/70 rounded-2xl p-3.5 sm:p-4 shadow-xs transition-colors cursor-pointer"
        >
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            {tr('Total Bookings', 'إجمالي الحجوزات')}
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 tabular-nums mt-1">
            {stats.total}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            setStatusFilter('no-show');
            handleSelectOwnerTab('bookings');
          }}
          className="text-start bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 hover:border-amber-500/70 rounded-2xl p-3.5 sm:p-4 shadow-xs transition-colors cursor-pointer"
        >
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            {tr('No-Shows', 'عدم الحضور')}
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
            {stats.noShows}
          </p>
        </button>
        <button
          type="button"
          onClick={() => handleSelectOwnerTab('analytics')}
          className="text-start bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 hover:border-amber-500/70 rounded-2xl p-3.5 sm:p-4 shadow-xs transition-colors cursor-pointer"
        >
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            {tr('Deposits Kept', 'العرابين المحصّلة')}
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {BRAND.currencySymbol}
            {stats.depositsKept.toLocaleString()}
          </p>
        </button>
        <button
          type="button"
          onClick={() => handleSelectOwnerTab('refunds')}
          className="text-start bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 hover:border-amber-500/70 rounded-2xl p-3.5 sm:p-4 shadow-xs transition-colors cursor-pointer"
        >
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            {tr('Pending Refunds', 'طلبات استرداد معلقة')}
          </p>
          <p
            className={`font-display text-xl sm:text-2xl font-bold tabular-nums mt-1 ${
              stats.pendingRefunds > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-stone-400'
            }`}
          >
            {stats.pendingRefunds}
          </p>
        </button>
      </div>

      {/* Rearranged Owner Navigation: 4 Primary Pillars + Contextual Wrapped Sub-Tabs */}
      <div className="space-y-2.5" data-testid="owner-pillar-nav">
        <div
          role="tablist"
          aria-label={tr('Owner dashboard pillars', 'أقسام لوحة المالك')}
          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
        >
          {OWNER_PILLAR_ORDER.map((pillarId) => {
            const meta = OWNER_PILLAR_CONFIG[pillarId];
            const pillarLabel =
              pillarId === 'operations'
                ? tr('Daily Desk', 'المكتب اليومي')
                : pillarId === 'growth'
                ? tr('Client Growth', 'نمو العملاء')
                : pillarId === 'analytics'
                ? tr('Analytics', 'التحليلات')
                : tr('Shop Setup', 'إعدادات الصالون');
            const pillarDesc =
              pillarId === 'operations'
                ? tr('Schedule, chat & refunds', 'الجدول والمحادثات والاسترداد')
                : pillarId === 'growth'
                ? tr('Email & reminders', 'البريد والتذكيرات')
                : pillarId === 'analytics'
                ? tr('Revenue & barber stats', 'الإيرادات وأداء الحلاقين')
                : tr('Services, hours, toggles & data', 'الخدمات والساعات والميزات والبيانات');
            const isSelected = activePillar === pillarId;
            const attentionCount =
              pillarId === 'operations'
                ? unreadCustomerMessages.length + stats.pendingRefunds
                : 0;

            return (
              <button
                key={pillarId}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`owner-pillar-${pillarId}`}
                onClick={() => handleSelectOwnerPillar(pillarId)}
                className={`min-h-[54px] px-3.5 py-2.5 rounded-2xl text-start border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'bg-amber-500 text-stone-950 border-amber-500 shadow-sm'
                    : 'bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-800 hover:border-amber-500/60'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold leading-tight truncate">
                    {isAr ? pillarLabel : meta.label}
                  </p>
                  <p
                    className={`text-[11px] leading-tight truncate mt-0.5 ${
                      isSelected ? 'text-stone-900/80 font-medium' : 'text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    {isAr ? pillarDesc : meta.description}
                  </p>
                </div>
                {attentionCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0 ${
                      isSelected
                        ? 'bg-stone-950 text-amber-400'
                        : 'bg-rose-500 text-white'
                    }`}
                  >
                    {attentionCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Contextual Sub-Navigation Bar (Wrapped — Zero Horizontal Clipping) */}
        {OWNER_PILLAR_CONFIG[activePillar].tabs.length > 1 && (
          <div
            data-testid="owner-subtab-nav"
            className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-stone-200/70 dark:bg-stone-900 border border-stone-200/60 dark:border-stone-800"
          >
            {(
              [
                ['bookings', tr('Daily Schedule', 'الجدول اليومي')],
                [
                  'messages',
                  unreadCustomerMessages.length > 0
                    ? `${tr('Messages', 'الرسائل')} (${unreadCustomerMessages.length})`
                    : `${tr('Messages', 'الرسائل')} (${chatThreads.length})`,
                ],
                ['refunds', `${tr('Refunds', 'الاسترداد')} (${refundRequests.length})`],
                ['marketing', tr('Email Marketing', 'التسويق البريدي')],
                ['reminders', tr('Reminders', 'التذكيرات')],
                ['services', tr('Services & Staff', 'الخدمات والحلاقون')],
                ['hours', tr('Hours & Deposit', 'الساعات والعربون')],
                ['features', `${tr('Features', 'الميزات')} (${activeFeatureCount}/${FEATURE_CATALOG.length})`],
                ['data', tr('Data & Account', 'البيانات والحساب')],
              ] as [OwnerTab, string][]
            )
              .filter(([key]) => OWNER_PILLAR_CONFIG[activePillar].tabs.includes(key))
              .map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectOwnerTab(key)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-all flex items-center gap-1.5 ${
                    activeTab === key
                      ? 'bg-white dark:bg-stone-800 text-stone-950 dark:text-stone-50 font-bold shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  <span>{label}</span>
                  {key === 'messages' &&
                    unreadCustomerMessages.length > 0 &&
                    activeTab !== 'messages' && (
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                    )}
                </button>
              ))}
          </div>
        )}
      </div>

      {/* TAB 1: DAILY SCHEDULE */}
      {activeTab === 'bookings' && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100">
                {tr('Daily Schedule', 'الجدول اليومي')}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {tr(
                  'Manage appointment statuses, confirmed arrivals, and live customer chat.',
                  'أدر حالات المواعيد، تسجيل الوصول بالمسح الضوئي، والمحادثة الفورية مع العملاء.'
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label={tr('Filter bookings by date', 'تصفية الحجوزات حسب التاريخ')}
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-base sm:text-sm tabular-nums"
              />
              <ActionTooltip
                title={tr('Export Bookings CSV', 'تصدير الحجوزات CSV')}
                description={tr(
                  'Download a spreadsheet backup of all appointments, totals, tips, and statuses.',
                  'تنزيل نسخة احتياطية بملف جدول لجميع المواعيد والمبالغ والحالات.'
                )}
              >
                <button
                  type="button"
                  onClick={() => triggerBookingsCsvDownload(bookings)}
                  className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {tr('Export CSV', 'تصدير CSV')} ({bookings.length})
                </button>
              </ActionTooltip>
              <ActionTooltip
                title={tr('Scan Customer QR Pass', 'مسح رمز وصول العميل QR')}
                description={tr(
                  "Open camera or code entry to verify a client's arrival and check them in.",
                  'افتح الكاميرا أو أدخل الرمز لتأكيد وصول العميل وتسجيل حضوره.'
                )}
              >
                <button
                  type="button"
                  data-testid="owner-qr-scanner-btn"
                  onClick={() => setShowQrScanner(true)}
                  className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:border-amber-500 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5 text-amber-600" />
                  {tr('Scan QR Check-In', 'مسح QR للحضور')}
                </button>
              </ActionTooltip>
              <ActionTooltip
                title={tr('Book Walk-In Client', 'إضافة عميل حضوري')}
                description={tr(
                  "Add an in-shop walk-in appointment directly onto the selected day's schedule.",
                  'أضف موعد عميل حضوري مباشرة إلى جدول اليوم المحدد.'
                )}
                align="right"
              >
                <button
                  type="button"
                  onClick={() => setShowWalkInModal(true)}
                  className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 shadow-xs whitespace-nowrap cursor-pointer"
                  style={{ background: settings.accentColor || BRAND.colors.accent }}
                >
                  <Plus className="w-4 h-4" />
                  {tr('Add Walk-In', 'إضافة حضوري')}
                </button>
              </ActionTooltip>
            </div>
          </div>

          {/* Barber Daily Cut Counter */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {barberDailyCounts.map((b) => (
              <div
                key={b.id}
                className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl px-4 py-3 flex items-center justify-between shadow-xs"
              >
                <span className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                  {localizeStaff(b.id, b.name, '').name}
                </span>
                <span className="text-xs font-medium text-stone-600 dark:text-stone-400 tabular-nums shrink-0">
                  {b.cuts} {tr(b.cuts === 1 ? 'cut' : 'cuts', 'قصة')} · {BRAND.currencySymbol}
                  {b.revenue.toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          {/* Live Chair Queue Board */}
          {featureFlags.liveChairQueue && (
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-600" />
                    <span>{tr('Live Walk-In Chair Queue', 'طابور الانتظار المباشر في الصالون')}</span>
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                    {queueSummary.waitingCount} {tr('waiting', 'بالانتظار')} · {queueSummary.inChairCount}{' '}
                    {tr('in chair', 'على الكرسي')} · ~{queueSummary.estimatedWaitMinutes}{' '}
                    {tr('mins estimated wait', 'دقيقة انتظار متوقعة')}
                  </p>
                </div>

                {onJoinQueue && (
                  <form onSubmit={handleOwnerAddQueueWalkIn} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder={tr('Walk-in name', 'اسم العميل')}
                      value={queueWalkInName}
                      onChange={(e) => setQueueWalkInName(e.target.value)}
                      className="flex-1 sm:w-36 min-w-0 min-h-[38px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs"
                    />
                    <input
                      type="tel"
                      placeholder={tr('Phone (opt)', 'الجوال (اختياري)')}
                      value={queueWalkInPhone}
                      onChange={(e) => setQueueWalkInPhone(e.target.value)}
                      className="hidden sm:block min-h-[38px] w-32 px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs"
                    />
                    <button
                      type="submit"
                      className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                      style={{ background: settings.accentColor || BRAND.colors.accent }}
                    >
                      {tr('+ Issue Ticket', '+ إصدار تذكرة')}
                    </button>
                  </form>
                )}
              </div>

              {activeQueueEntries.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {tr(
                    'No walk-in clients currently waiting in the shop queue.',
                    'لا يوجد عملاء حضوريون في طابور الانتظار حالياً.'
                  )}
                </p>
              ) : (
                <div className="space-y-2">
                  {activeQueueEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                          <span className="font-mono text-amber-700 dark:text-amber-400 me-2">
                            {entry.ticketCode}
                          </span>
                          <span>{entry.customerName}</span>
                        </p>
                        <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                          {localizeService(entry.serviceId, entry.serviceName, '').name} ·{' '}
                          {tr('Barber', 'الحلاق')}:{' '}
                          {entry.barberId === 'any' || !entry.barberName
                            ? tr('First Available', 'أول حلاق متاح')
                            : localizeStaff(entry.barberId, entry.barberName, '').name}{' '}
                          ·{' '}
                          {entry.status === 'in-chair'
                            ? tr('In Chair Now', 'على الكرسي الآن')
                            : tr('Waiting', 'في الانتظار')}
                          {entry.customerPhone ? ` · ${entry.customerPhone}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {entry.status === 'waiting' && (
                          <ActionTooltip
                            title={tr('Call Client to Chair', 'استدعاء العميل للكرسي')}
                            description={tr(
                              'Move this walk-in client from Waiting to In-Chair and notify them.',
                              'نقل العميل من الانتظار إلى الكرسي الآن وإرسال تنبيه له.'
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => onUpdateQueueStatus?.(entry.id, 'in-chair')}
                              className="min-h-[34px] px-3 rounded-lg text-xs font-semibold bg-amber-600 text-white cursor-pointer whitespace-nowrap"
                            >
                              {tr('Call to Chair', 'استدعاء للكرسي')}
                            </button>
                          </ActionTooltip>
                        )}
                        <ActionTooltip
                          title={tr('Finish Walk-In Service', 'إنهاء خدمة الحضوري')}
                          description={tr(
                            'Mark this walk-in ticket as completed and clear the chair slot.',
                            'وضع علامة مكتمل على التذكرة وإخلاء الكرسي.'
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => onUpdateQueueStatus?.(entry.id, 'completed')}
                            className="min-h-[34px] px-3 rounded-lg text-xs font-semibold bg-emerald-600 text-white cursor-pointer whitespace-nowrap"
                          >
                            {tr('Done', 'تم')}
                          </button>
                        </ActionTooltip>
                        <ActionTooltip
                          title={tr('Remove from Queue', 'إزالة من الطابور')}
                          description={tr(
                            'Cancel and remove this walk-in ticket if the client left.',
                            'إلغاء وإزالة هذه التذكرة في حال مغادرة العميل.'
                          )}
                          align="right"
                        >
                          <button
                            type="button"
                            onClick={() => onUpdateQueueStatus?.(entry.id, 'cancelled')}
                            className="min-h-[34px] px-3 rounded-lg text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 cursor-pointer whitespace-nowrap"
                          >
                            {tr('Remove', 'إزالة')}
                          </button>
                        </ActionTooltip>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Automated Slot Waitlist Queue */}
          {(activeWaitlist.length > 0 || onUpdateWaitlistStatus) && (
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-amber-500" />
                    <span>
                      {tr('Automated Slot Waitlist', 'قائمة الانتظار الآلية للمواعيد')} ({activeWaitlist.length})
                    </span>
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {tr(
                      'Waiting clients are notified automatically when a matching booking cancels or reschedules.',
                      'يتم إشعار العملاء المنتظرين تلقائياً فور إلغاء أو تعديل أي موعد مطابق.'
                    )}
                  </p>
                </div>
              </div>

              {activeWaitlist.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {tr(
                    'No customers waiting for booked-out time slots right now.',
                    'لا يوجد عملاء في قائمة انتظار المواعيد الممتلئة حالياً.'
                  )}
                </p>
              ) : (
                <div className="space-y-2">
                  {activeWaitlist.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                            {entry.customerName}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              entry.status === 'notified'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {entry.status === 'notified'
                              ? `${tr('Alert Sent', 'تم الإشعار')} (${entry.notifiedSlot || tr('Open', 'متاح')})`
                              : tr('Waiting', 'في الانتظار')}
                          </span>
                          <span className="text-[11px] text-stone-500 dark:text-stone-400">
                            {entry.customerEmail
                              ? tr('Auto: App & Email', 'تلقائي: التطبيق والبريد')
                              : tr('Auto: In-App', 'تلقائي: داخل التطبيق')}
                            {entry.customerPhone
                              ? tr(' · WhatsApp manual (optional)', ' · واتساب يدوي (اختياري)')
                              : ''}
                          </span>
                          {entry.marketingEmailOptIn && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                              {tr('Marketing Email Opt-In', 'موافق على رسائل العروض')}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                          {entry.date} ({entry.preferredTimeWindow}) ·{' '}
                          {localizeService(entry.serviceId, entry.serviceName, '').name} ·{' '}
                          {localizeStaff(entry.barberId, entry.barberName, '').name}
                          {entry.customerEmail ? ` · ${entry.customerEmail}` : ''}
                          {entry.customerPhone ? ` · ${entry.customerPhone}` : ''}
                        </p>
                      </div>

                      {onUpdateWaitlistStatus && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {entry.status === 'waiting' && (
                            <ActionTooltip
                              title={tr('Send Waitlist Slot Alert', 'إرسال تنبيه توفر الموعد')}
                              description={tr(
                                'Notify this client now that an opening is available so they can claim it.',
                                'أرسل تنبيهاً فورياً للعميل بتوفر موعد متاح ليتمكن من حجزه.'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  const msg = tr(
                                    `Good news ${entry.customerName.split(' ')[0]}! A slot just opened for ${entry.serviceName} with ${entry.barberName} on ${entry.date}. Tap Claim Slot in the app to lock it in.`,
                                    `خبر سار يا ${entry.customerName.split(' ')[0]}! توفر موعد الآن لخدمة ${localizeService(entry.serviceId, entry.serviceName, '').name} مع ${localizeStaff(entry.barberId, entry.barberName, '').name} يوم ${entry.date}. اضغط حجز الموعد في التطبيق لتأكيده.`
                                  );
                                  onUpdateWaitlistStatus(entry.id, 'notified', {
                                    notifiedSlot: tr('Next Open', 'أقرب وقت متاح'),
                                    notificationMessage: msg,
                                  });
                                }}
                                className="min-h-[34px] px-3 rounded-lg text-xs font-semibold bg-amber-500 text-stone-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
                              >
                                {tr('Send Slot Alert', 'إرسال تنبيه الموعد')}
                              </button>
                            </ActionTooltip>
                          )}
                          <ActionTooltip
                            title={tr('Convert Waitlist to Booked', 'تحويل إلى موعد محجوز')}
                            description={tr(
                              'Mark this waitlisted request as booked once their appointment is confirmed.',
                              'ضع علامة محجوز على الطلب بعد تأكيد الموعد للعميل.'
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => onUpdateWaitlistStatus(entry.id, 'booked')}
                              className="min-h-[34px] px-3 rounded-lg text-xs font-semibold bg-emerald-600 text-white cursor-pointer whitespace-nowrap"
                            >
                              {tr('Mark Booked', 'تحديد كمحجوز')}
                            </button>
                          </ActionTooltip>
                          <ActionTooltip
                            title={tr('Dismiss Waitlist Request', 'إنهاء طلب الانتظار')}
                            description={tr(
                              'Expire and remove this waitlist entry from the active queue.',
                              'إزالة هذا الطلب من قائمة الانتظار النشطة.'
                            )}
                            align="right"
                          >
                            <button
                              type="button"
                              onClick={() => onUpdateWaitlistStatus(entry.id, 'expired')}
                              className="min-h-[34px] px-3 rounded-lg text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 cursor-pointer whitespace-nowrap"
                            >
                              {tr('Dismiss', 'إغلاق')}
                            </button>
                          </ActionTooltip>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Status Filter & Booking Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', tr('All', 'الكل')],
                  ['confirmed', tr('Confirmed', 'مؤكد')],
                  ['completed', tr('Completed', 'مكتمل')],
                  ['no-show', tr('No-show', 'لم يحضر')],
                  ['cancelled', tr('Cancelled', 'ملغي')],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === key
                      ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                      : 'bg-stone-200/70 dark:bg-stone-900 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72 shrink-0">
              <Search className="w-4 h-4 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                data-testid="owner-bookings-search"
                aria-label={tr(
                  'Search bookings by customer name or booking code',
                  'البحث في الحجوزات باسم العميل أو رمز الحجز'
                )}
                value={bookingSearchQuery}
                onChange={(e) => setBookingSearchQuery(e.target.value)}
                placeholder={tr('Search name or booking code...', 'ابحث بالاسم أو رمز الحجز...')}
                className="w-full min-h-[38px] ps-9 pe-8 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              {bookingSearchQuery && (
                <button
                  type="button"
                  aria-label={tr('Clear booking search', 'مسح البحث')}
                  onClick={() => setBookingSearchQuery('')}
                  className="absolute end-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {dailyBookings.length === 0 ? (
            <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-center text-xs sm:text-sm text-stone-500 dark:text-stone-400 space-y-2">
              {bookingSearchQuery.trim() ? (
                <>
                  <p>
                    {tr(
                      `No appointments matching "${bookingSearchQuery.trim()}" on ${filterDate}.`,
                      `لا توجد مواعيد تطابق "${bookingSearchQuery.trim()}" في تاريخ ${filterDate}.`
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => setBookingSearchQuery('')}
                    className="min-h-[34px] px-3 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    {tr('Clear search', 'مسح البحث')}
                  </button>
                </>
              ) : (
                <p>
                  {tr(
                    `No appointments scheduled for ${filterDate}.`,
                    `لا توجد مواعيد مجدولة ليوم ${filterDate}.`
                  )}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {dailyBookings.map((b) => {
                const bookingMsgs = chatMessages.filter((m) => m.bookingId === b.id);
                const savedNote = findCustomerCutNote(
                  settings.customerNotes,
                  b.customerPhone,
                  b.customerName
                );
                const clientKey = getClientNoteKey(b.customerPhone || b.customerName);
                const localizedService = localizeService(b.serviceId, b.serviceName, '').name;
                const localizedBarber = localizeStaff(b.barberId, b.barberName, '').name;

                return (
                  <div
                    key={b.id}
                    className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 shadow-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-xs font-mono font-bold text-stone-600 dark:text-stone-400 tabular-nums">
                          {b.time}
                        </span>
                        <span className="text-stone-300 dark:text-stone-700">·</span>
                        <span className="text-xs font-mono text-stone-500 uppercase">{b.code}</span>
                        <span className="text-stone-300 dark:text-stone-700">·</span>
                        <span className="text-xs font-bold uppercase">
                          {localizeBookingStatus(b.status)}
                        </span>
                        {b.promoCode && (
                          <>
                            <span className="text-stone-300 dark:text-stone-700">·</span>
                            <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                              {b.promoCode}
                            </span>
                          </>
                        )}

                        {/* Customer Presence Checked In Badge */}
                        {b.checkedInAt && (
                          <span className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                            <UserCheck className="w-3 h-3 text-emerald-600" />
                            {tr('Waiting in Shop', 'في الصالون الآن')}
                          </span>
                        )}

                        {/* Refund Requested Badge */}
                        {b.refundStatus === 'requested' && (
                          <span className="bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 text-[11px] font-bold px-2 py-0.5 rounded-md">
                            {tr('Refund Requested', 'طلب استرداد')}
                          </span>
                        )}
                      </div>

                      <h3 className="font-semibold text-base text-stone-900 dark:text-stone-100">
                        {b.customerName} — {localizedService}
                        {b.serviceTier === 'vip' ? ' (VIP)' : ''}
                      </h3>
                      <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                        {tr('Barber', 'الحلاق')}: <strong>{localizedBarber}</strong> ·{' '}
                        {tr('Phone', 'الجوال')}: {b.customerPhone} · {tr('Total', 'الإجمالي')}:{' '}
                        {BRAND.currencySymbol}
                        {getBookingNetServiceTotal(b).toLocaleString()} ·{' '}
                        {tr('Deposit', 'العربون')}: {BRAND.currencySymbol}
                        {b.depositAmount.toLocaleString()}
                        {b.styleReference ? ` · ${tr('Style', 'القصة')}: ${b.styleReference}` : ''}
                        {b.addOns && b.addOns.length > 0
                          ? ` · ${tr('Add-ons', 'الإضافات')}: ${b.addOns
                              .map((a) => localizeAddon(a.id, a.name).name)
                              .join(', ')}`
                          : ''}
                        {b.referralCodeUsed ? ` · ${tr('Ref', 'إحالة')}: ${b.referralCodeUsed}` : ''}
                        {b.pointsEarned ? ` · +${b.pointsEarned} ${tr('pts', 'نقطة')}` : ''}
                        {b.loyaltyDiscountAmount
                          ? ` · ${tr('Pts off', 'خصم نقاط')} -${BRAND.currencySymbol}${b.loyaltyDiscountAmount.toLocaleString()}`
                          : ''}
                        {b.referralCreditUsed
                          ? ` · ${tr('Ref credit', 'رصيد إحالة')} -${BRAND.currencySymbol}${b.referralCreditUsed.toLocaleString()}`
                          : ''}
                        {b.giftCardAmountUsed
                          ? ` · ${tr('Gift', 'هدية')} (${b.giftCardCodeUsed}) -${BRAND.currencySymbol}${b.giftCardAmountUsed.toLocaleString()}`
                          : ''}
                        {b.tipAmount && b.tipAmount > 0
                          ? ` · ${tr('Barber Tip', 'إكرامية الحلاق')} +${BRAND.currencySymbol}${b.tipAmount.toLocaleString()}`
                          : ''}
                        {b.rating ? (
                          <>
                            {' '}
                            · {tr('Rated', 'التقييم')} {b.rating}/5{' '}
                            <Star className="w-3 h-3 inline text-amber-500 fill-amber-500 -mt-0.5" />
                          </>
                        ) : (
                          ''
                        )}
                      </p>

                      {b.bookingLocation === 'home' && b.homeAddress && (
                        <p className="mt-2 text-xs text-stone-700 dark:text-stone-300 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 rounded-xl px-3 py-2 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>
                            <strong>{tr('Home Service', 'خدمة منزلية')}:</strong> {b.homeAddress}
                            {b.homeLandmark ? ` (${b.homeLandmark})` : ''}
                          </span>
                        </p>
                      )}

                      {b.customerNotes && (
                        <p className="mt-2 text-xs text-stone-700 dark:text-stone-200 bg-amber-50/50 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-800/50 rounded-xl px-3 py-2">
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            {tr('Customer Notes', 'ملاحظات العميل')}:{' '}
                          </span>
                          {b.customerNotes}
                        </p>
                      )}

                      {savedNote && (
                        <p className="mt-2 text-xs text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800 rounded-xl px-3 py-2">
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            {tr('Cut formula', 'تفضيل القصة')}:{' '}
                          </span>
                          {savedNote.formula}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {/* Cut Formula Notes Button */}
                      <ActionTooltip
                        title={
                          savedNote
                            ? tr('Edit Client Cut Formula', 'تعديل تفضيل قصة العميل')
                            : tr('Save Client Cut Formula', 'حفظ تفضيل قصة العميل')
                        }
                        description={tr(
                          'Record clipper guards, fade height, and finish preferences so barbers remember next visit.',
                          'سجّل مقاسات الماكينة وارتفاع التدريج والملاحظات ليتذكرها الحلاق في الزيارة القادمة.'
                        )}
                      >
                        <button
                          type="button"
                          data-testid={`owner-cut-note-btn-${b.code}`}
                          onClick={() => {
                            setNoteTarget({
                              clientKey,
                              customerName: b.customerName,
                              customerPhone: b.customerPhone,
                            });
                            setNoteFormulaInput(savedNote?.formula || '');
                          }}
                          className="min-h-[40px] px-3 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-200 hover:border-amber-500 flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-amber-600" />
                          <span>
                            {savedNote
                              ? tr('Edit Note', 'تعديل الملاحظة')
                              : tr('Cut Note', 'ملاحظة القصة')}
                          </span>
                        </button>
                      </ActionTooltip>

                      {/* QR Pass Generator Button */}
                      <ActionTooltip
                        title={tr('Show Arrival QR Pass', 'عرض بطاقة QR للوصول')}
                        description={tr(
                          "Open this booking's scannable QR check-in pass or mark the client as waiting in shop.",
                          'اعرض رمز QR الخاص بهذا الحجز أو سجّل حضور العميل في الصالون.'
                        )}
                      >
                        <button
                          type="button"
                          data-testid={`owner-qr-pass-btn-${b.code}`}
                          onClick={() => setQrBookingId(b.id)}
                          className="min-h-[40px] px-3 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-200 hover:border-amber-500 flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5 text-amber-600" />
                          <span>{tr('QR Pass', 'بطاقة QR')}</span>
                        </button>
                      </ActionTooltip>

                      {/* Chat Button (gated by barberChat flag) */}
                      {featureFlags.barberChat && (() => {
                        const unread = unreadCountByBooking[b.id] || 0;
                        return (
                          <ActionTooltip
                            title={tr('Message Customer', 'مراسلة العميل')}
                            description={tr(
                              'Open the direct two-way appointment chat thread with this client.',
                              'افتح محادثة مباشرة حول هذا الموعد مع العميل.'
                            )}
                          >
                            <button
                              type="button"
                              data-testid={`owner-chat-btn-${b.code}`}
                              onClick={() => setChatBookingId(b.id)}
                              className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                                unread > 0
                                  ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                  : 'border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-200 hover:border-amber-500'
                              }`}
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
                              <span>
                                {tr('Chat', 'محادثة')}{' '}
                                {unread > 0
                                  ? `(${unread} ${tr('new', 'جديد')})`
                                  : bookingMsgs.length > 0
                                  ? `(${bookingMsgs.length})`
                                  : ''}
                              </span>
                            </button>
                          </ActionTooltip>
                        );
                      })()}

                      {/* Status Action Buttons */}
                      <ActionTooltip
                        title={
                          b.status === 'completed'
                            ? tr('Already Completed', 'مكتمل بالفعل')
                            : tr('Mark Cut Completed', 'تحديد كمكتمل')
                        }
                        description={
                          b.status === 'completed'
                            ? tr('This appointment is already finalized as completed.', 'هذا الموعد مسجل كمكتمل بالفعل.')
                            : tr(
                                'Complete the appointment, record revenue in analytics, and notify the client.',
                                'إتمام الموعد وتسجيل الإيراد في التحليلات وإشعار العميل.'
                              )
                        }
                      >
                        <button
                          type="button"
                          disabled={b.status === 'completed'}
                          aria-pressed={b.status === 'completed'}
                          data-testid={`owner-complete-btn-${b.code}`}
                          onClick={() => onUpdateBookingStatus(b.id, 'completed')}
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                            b.status === 'completed'
                              ? 'bg-emerald-600 text-white cursor-default'
                              : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 cursor-pointer'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {tr('Completed', 'مكتمل')}
                        </button>
                      </ActionTooltip>

                      <ActionTooltip
                        title={
                          b.status === 'no-show'
                            ? tr('Marked as No-Show', 'مسجل كعدم حضور')
                            : tr('Mark as No-Show', 'تسجيل عدم حضور')
                        }
                        description={
                          b.status === 'no-show'
                            ? tr(
                                'Client is already flagged as a no-show for this appointment.',
                                'العميل مسجل بالفعل كعدم حضور لهذا الموعد.'
                              )
                            : tr(
                                'Flag that the client missed the visit so analytics track no-show rate & deposit retention.',
                                'تسجيل غياب العميل لاحتساب نسبة عدم الحضور والاحتفاظ بالعربون.'
                              )
                        }
                      >
                        <button
                          type="button"
                          disabled={b.status === 'no-show'}
                          aria-pressed={b.status === 'no-show'}
                          data-testid={`owner-noshow-btn-${b.code}`}
                          onClick={() => onUpdateBookingStatus(b.id, 'no-show')}
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                            b.status === 'no-show'
                              ? 'bg-amber-600 text-white cursor-default'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-950/70 cursor-pointer'
                          }`}
                        >
                          {tr('No-show', 'لم يحضر')}
                        </button>
                      </ActionTooltip>

                      <ActionTooltip
                        title={
                          b.status === 'cancelled'
                            ? tr('Already Cancelled', 'ملغي بالفعل')
                            : tr('Cancel Appointment', 'إلغاء الموعد')
                        }
                        description={
                          b.status === 'cancelled'
                            ? tr(
                                'This time slot has already been cancelled and released.',
                                'تم إلغاء هذا الموعد وإتاحة الوقت للحجز بالفعل.'
                              )
                            : tr(
                                'Cancel the booking, free the barber slot, and automatically notify waitlisted clients.',
                                'إلغاء الحجز وتحرير وقت الحلاق وإشعار عملاء قائمة الانتظار تلقائياً.'
                              )
                        }
                        align="right"
                      >
                        <button
                          type="button"
                          disabled={b.status === 'cancelled'}
                          aria-pressed={b.status === 'cancelled'}
                          data-testid={`owner-cancel-btn-${b.code}`}
                          onClick={() => onUpdateBookingStatus(b.id, 'cancelled')}
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                            b.status === 'cancelled'
                              ? 'bg-rose-600 text-white cursor-default'
                              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-950/70 cursor-pointer'
                          }`}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          {tr('Cancelled', 'ملغي')}
                        </button>
                      </ActionTooltip>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: BARBER CHAT INBOX (ALL DATES) */}
      {activeTab === 'messages' && (
        <section
          aria-label={tr('Customer Messages Inbox', 'صندوق رسائل العملاء')}
          data-testid="owner-messages-inbox"
          className="space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Inbox className="w-5 h-5 text-amber-500" />
                <span>{tr('Customer Chat Inbox', 'صندوق رسائل العملاء')}</span>
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {tr(
                  'Reply directly to customers across all booking dates with live read receipts and typing indicators.',
                  'رد مباشرة على العملاء لجميع التواريخ مع مؤشرات القراءة الفورية.'
                )}
              </p>
            </div>
            <span className="text-xs font-semibold text-stone-500 dark:text-stone-400 tabular-nums">
              {unreadCustomerMessages.length} {tr('unread', 'غير مقروءة')} · {chatThreads.length}{' '}
              {tr(
                chatThreads.length === 1 ? 'active thread' : 'active threads',
                'محادثة نشطة'
              )}
            </span>
          </div>

          {chatThreads.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-center text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              {tr(
                'No customer messages yet. Customers can start a chat from Manage Booking, or you can message any booking from Daily Schedule.',
                'لا توجد رسائل عملاء بعد. يمكن للعملاء بدء محادثة من إدارة الحجز، أو يمكنك مراسلة أي عميل من الجدول اليومي.'
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {chatThreads.map(({ booking: tb, messages: tMsgs, latestMessage, unreadCount }) => {
                const draftText = inboxQuickReply[tb.id] || '';
                const localizedTbBarber = localizeStaff(tb.barberId, tb.barberName, '').name;
                const localizedTbService = localizeService(tb.serviceId, tb.serviceName, '').name;
                const handleQuickSend = (e: React.FormEvent) => {
                  e.preventDefault();
                  const clean = draftText.trim();
                  if (!clean || !onSendMessage) return;
                  onSendMessage({
                    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    bookingId: tb.id,
                    sender: 'barber',
                    senderName: `${tb.barberName} (${tr('Barber', 'الحلاق')})`,
                    text: clean,
                    createdAt: new Date().toISOString(),
                  });
                  onMarkMessagesRead?.(tb.id, 'barber');
                  setInboxQuickReply((prev) => ({ ...prev, [tb.id]: '' }));
                };

                return (
                  <div
                    key={tb.id}
                    className={`bg-white dark:bg-stone-900 border rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs ${
                      unreadCount > 0
                        ? 'border-amber-500/70 bg-amber-50/30 dark:bg-amber-950/15'
                        : 'border-stone-200 dark:border-stone-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-stone-600 dark:text-stone-400">
                            {tb.code}
                          </span>
                          <span className="text-sm font-bold text-stone-900 dark:text-stone-100">
                            {tb.customerName}
                          </span>
                          {unreadCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500 text-stone-950 tabular-nums">
                              {unreadCount} {tr('new', 'جديد')}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                          {localizedTbService} · {tr('Barber', 'الحلاق')}: {localizedTbBarber} ·{' '}
                          {tb.date} {tr('at', 'الساعة')} {tb.time} · {tMsgs.length}{' '}
                          {tr(tMsgs.length === 1 ? 'message' : 'messages', 'رسالة')}
                        </p>
                        <p className="text-xs text-stone-700 dark:text-stone-200 bg-stone-50 dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800 rounded-xl px-3 py-2 mt-1.5">
                          <span className="font-semibold text-amber-600 dark:text-amber-400">
                            {latestMessage.sender === 'barber'
                              ? tr('You', 'أنت')
                              : latestMessage.senderName}
                            :{' '}
                          </span>
                          {latestMessage.text}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setChatBookingId(tb.id)}
                        className="min-h-[40px] px-4 rounded-xl text-xs font-bold bg-amber-500 text-stone-950 hover:bg-amber-400 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{tr('Open Thread', 'فتح المحادثة')}</span>
                      </button>
                    </div>

                    {onSendMessage && (
                      <form onSubmit={handleQuickSend} className="flex gap-2">
                        <input
                          type="text"
                          value={draftText}
                          onChange={(e) =>
                            setInboxQuickReply((prev) => ({ ...prev, [tb.id]: e.target.value }))
                          }
                          placeholder={tr(
                            `Quick reply to ${tb.customerName} as ${localizedTbBarber}...`,
                            `رد سريع على ${tb.customerName} باسم ${localizedTbBarber}...`
                          )}
                          className="flex-1 min-h-[40px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        <button
                          type="submit"
                          disabled={!draftText.trim()}
                          className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                          style={{ background: settings.accentColor || BRAND.colors.accent }}
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{tr('Send Reply', 'إرسال رد')}</span>
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: REVENUE & BARBER ANALYTICS */}
      {activeTab === 'analytics' && (
        <OwnerAnalytics
          bookings={bookings}
          staff={settings.staff}
          accentStyle={settings.accentColor || BRAND.colors.accent}
          monthlySummaries={monthlySummaries}
          onOpenDataAccount={() => handleSelectOwnerTab('data')}
        />
      )}

      {/* TAB 3: EMAIL MARKETING */}
      {activeTab === 'marketing' && (
        <OwnerEmailMarketing
          bookings={bookings}
          members={members}
          waitlist={waitlist}
          settings={settings}
          onUpdateSettings={onUpdateSettings}
        />
      )}

      {/* TAB 2: REFUND REQUESTS */}
      {activeTab === 'refunds' && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-xl font-bold text-stone-900 dark:text-stone-100">
              {tr('Customer Deposit Refund Requests', 'طلبات استرداد عربون العملاء')}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {tr(
                'Review customer cancellation refund requests. Customers are informed that approved refunds are processed within 3 to 5 business days.',
                'راجع طلبات استرداد العربون عند الإلغاء. يتم إبلاغ العملاء بأن المبالغ المعتمدة تُعالج خلال 3 إلى 5 أيام عمل.'
              )}
            </p>
          </div>

          {allRefunds.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-center text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              {tr('No refund requests submitted yet.', 'لا توجد طلبات استرداد مقدمة حتى الآن.')}
            </div>
          ) : (
            <div className="space-y-3">
              {allRefunds.map((b) => (
                <div
                  key={b.id}
                  className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-3 shadow-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-xs font-bold text-stone-600 dark:text-stone-400">
                          {b.code}
                        </span>
                        {b.refundStatus === 'requested' && (
                          <span className="text-[11px] font-bold text-amber-800 dark:text-amber-200 bg-amber-100 dark:bg-amber-950 px-2 py-0.5 rounded-md flex items-center gap-1">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            {tr('Pending Review', 'قيد المراجعة')}
                          </span>
                        )}
                        {b.refundStatus === 'refunded' && (
                          <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-200 bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 rounded-md">
                            {tr('Refund Completed', 'تم الاسترداد')}
                          </span>
                        )}
                        {b.refundStatus === 'rejected' && (
                          <span className="text-[11px] font-bold text-rose-800 dark:text-rose-200 bg-rose-100 dark:bg-rose-950 px-2 py-0.5 rounded-md">
                            {tr('Declined', 'مرفوض')}
                          </span>
                        )}
                      </div>
                      <h3 className="font-semibold text-base text-stone-900 dark:text-stone-100">
                        {b.customerName} ({b.customerPhone})
                      </h3>
                      <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                        {localizeService(b.serviceId, b.serviceName, '').name} ·{' '}
                        {localizeStaff(b.barberId, b.barberName, '').name} · {b.date} {b.time}
                      </p>
                    </div>

                    <div className="text-start sm:text-end">
                      <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
                        {tr('Refund Amount', 'مبلغ الاسترداد')}
                      </p>
                      <p className="font-display text-xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                        {BRAND.currencySymbol}
                        {b.depositAmount.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Reason & Bank Payout Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 text-xs">
                    <div>
                      <p className="font-semibold text-stone-500 uppercase tracking-wider text-[10px]">
                        {tr('Customer Reason', 'سبب العميل')}
                      </p>
                      <p className="text-stone-800 dark:text-stone-200 mt-0.5">
                        {b.refundReason || tr('No reason specified', 'لم يُذكر سبب')}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-stone-500 uppercase tracking-wider text-[10px]">
                        {tr('Bank Account Details', 'بيانات الحساب البنكي')}
                      </p>
                      <p className="font-mono text-stone-800 dark:text-stone-200 mt-0.5">
                        {b.refundBankDetails ||
                          tr('Card / online reversal', 'استرداد للبطاقة الإلكترونية')}
                      </p>
                    </div>
                  </div>

                  {/* Action Buttons for Pending Refunds */}
                  {b.refundStatus === 'requested' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <ActionTooltip
                        title={tr('Approve & Mark Refunded', 'الموافقة وتأكيد الاسترداد')}
                        description={tr(
                          'Confirm payout, cancel the appointment slot, notify the customer & check waitlist.',
                          'تأكيد التحويل، إلغاء الموعد، إشعار العميل وإبلاغ قائمة الانتظار.'
                        )}
                        align="left"
                      >
                        <button
                          type="button"
                          onClick={() => onResolveRefund?.(b.id, 'refunded')}
                          className="min-h-[40px] px-4 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {tr('Approve & Mark Refunded', 'اعتماد الاسترداد')}
                        </button>
                      </ActionTooltip>

                      <ActionTooltip
                        title={tr('Decline Refund Request', 'رفض طلب الاسترداد')}
                        description={tr(
                          'Provide an explanation note if the request does not qualify under shop policy.',
                          'أضف سبب الرفض إذا كان الطلب لا ينطبق عليه شرط الاسترداد.'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setDeclineTargetId(b.id);
                            setDeclineReason('');
                          }}
                          className="min-h-[40px] px-4 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                        >
                          {tr('Decline Request', 'رفض الطلب')}
                        </button>
                      </ActionTooltip>

                      <ActionTooltip
                        title={tr('Chat with Customer', 'محادثة العميل')}
                        description={tr(
                          'Message the customer directly regarding their payout or cancellation.',
                          'تواصل مباشرة مع العميل بخصوص الاسترداد أو الإلغاء.'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setChatBookingId(b.id)}
                          className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:border-amber-500 flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
                          {tr('Chat with Customer', 'محادثة العميل')}
                        </button>
                      </ActionTooltip>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: SERVICES & STAFF */}
      {activeTab === 'services' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Quick Section Filter Pills */}
          <div
            role="group"
            aria-label={tr('Filter services and staff sections', 'تصفية أقسام الخدمات والحلاقين')}
            data-testid="services-section-pills"
            className="lg:col-span-2 flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                ['all', tr('All Sections', 'جميع الأقسام')],
                ['menu', tr('Services & Add-Ons', 'الخدمات والإضافات')],
                ['team', tr('Barbers & Portfolio', 'الحلاقون والمعرض')],
                ['growth', tr('Promos, Loyalty & Vouchers', 'الأكواد والولاء والهدايا')],
                ['faqs', tr('Booking FAQs', 'الأسئلة الشائعة')],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={serviceSectionFilter === key}
                onClick={() => setServiceSectionFilter(key)}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  serviceSectionFilter === key
                    ? 'bg-stone-900 text-white dark:bg-amber-500 dark:text-stone-950 font-bold'
                    : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:border-amber-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Dedicated Barber Profile & Style Gallery Modules in Shop Settings */}
          {(serviceSectionFilter === 'all' ||
            serviceSectionFilter === 'menu' ||
            serviceSectionFilter === 'team') && (
            <div
              data-testid="owner-barber-style-media-studio"
              className="lg:col-span-2 space-y-6"
            >
              {/* 1. Barber Profile Section */}
              <section
                data-testid="barber-profile-section"
                className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <Users className="w-5 h-5 text-amber-500" />
                      <span>{tr('Barber Profile', 'ملفات الحلاقين')}</span>
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      {tr(
                        'Upload a portrait photo and manage the display name for each staff member — shown to customers during barber selection.',
                        'ارفع صورة شخصية وأدر اسم العرض لكل حلاق — تظهر للعملاء أثناء اختيار الحلاق.'
                      )}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-stone-500 dark:text-stone-400 tabular-nums">
                    {settings.staff.length}{' '}
                    {tr(settings.staff.length === 1 ? 'staff member' : 'staff members', 'حلاقين')}
                  </span>
                </div>

                {mediaUploadError && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    {mediaUploadError}
                  </p>
                )}

                <div
                  data-testid="owner-barber-photo-manager"
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3"
                >
                  {settings.staff.map((m) => {
                    const localizedBarber = localizeStaff(m.id, m.name, m.role, m.specialty);
                    return (
                      <div
                        key={`media-barber-${m.id}`}
                        data-testid={`barber-profile-editor-${m.id}`}
                        className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-14 h-14 rounded-xl bg-stone-200 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 overflow-hidden flex items-center justify-center shrink-0 font-display font-bold text-stone-600 dark:text-stone-300">
                            {m.imageUrl ? (
                              <img
                                src={m.imageUrl}
                                alt={localizedBarber.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              m.name
                                .split(' ')
                                .map((n) => n[0])
                                .join('')
                                .slice(0, 2)
                            )}
                          </div>

                          <div className="flex-1 min-w-0 space-y-1.5">
                            <input
                              type="text"
                              aria-label={tr(`Barber name for ${m.name}`, `اسم الحلاق ${m.name}`)}
                              value={m.name}
                              onChange={(e) =>
                                handleUpdateBarberProfile(m.id, { name: e.target.value })
                              }
                              placeholder={tr('Barber full name', 'الاسم الكامل للحلاق')}
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs font-semibold text-stone-900 dark:text-stone-100"
                            />
                            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug line-clamp-2">
                              {localizedBarber.role} · {localizedBarber.specialty}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-2.5 border-t border-stone-200/60 dark:border-stone-800/80">
                          <label className="flex-1 min-h-[36px] px-3 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-stone-950 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap">
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {mediaUploadTargetId === `barber-${m.id}`
                                ? tr('Uploading...', 'جاري الرفع...')
                                : m.imageUrl
                                ? tr('Change Photo', 'تغيير الصورة')
                                : tr('Upload Photo', 'رفع صورة')}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                void handleCompressAndApplySingleImage(
                                  file,
                                  `barber-${m.id}`,
                                  (url) => handleUpdateBarberProfile(m.id, { imageUrl: url })
                                );
                              }}
                              className="sr-only"
                            />
                          </label>
                          {m.imageUrl && (
                            <button
                              type="button"
                              onClick={() => handleUpdateBarberProfile(m.id, { imageUrl: '' })}
                              className="min-h-[36px] px-3 rounded-lg text-xs font-medium border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:text-rose-600 cursor-pointer shrink-0"
                            >
                              {tr('Remove', 'حذف')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 2. Style Gallery Module (Upload Style Images with Name, Description & Service Assignment) */}
              <section
                data-testid="style-gallery-module"
                className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <Camera className="w-5 h-5 text-amber-500" />
                      <span>{tr('Style Gallery', 'معرض القصات')}</span>
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      {tr(
                        'Upload haircut and grooming style images with a name and description — displayed alongside services in the booking flow so customers recognize styles visually.',
                        'ارفع صور قصات الشعر والعناية باللحية مع الاسم والوصف — تظهر للعملاء في خطوات الحجز لاختيار القصة بسهولة.'
                      )}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-stone-500 dark:text-stone-400 tabular-nums whitespace-nowrap">
                    {(settings.styleGallery || []).length} {tr('curated styles', 'قصات مختارة')}
                  </span>
                </div>

                {/* Add New Style to Gallery Form */}
                <form
                  onSubmit={handleAddStyleGalleryItem}
                  data-testid="style-gallery-upload-form"
                  className="p-4 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 space-y-3"
                >
                  <p className="text-xs font-bold text-stone-800 dark:text-stone-200">
                    {tr('Add Haircut or Grooming Style', 'إضافة قصة أو تسريحة جديدة')}
                  </p>
                  {styleGalleryError && (
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {styleGalleryError}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      placeholder={tr('Style name (e.g. Low Drop Fade)', 'اسم القصة (مثال: تدريج منخفض)')}
                      value={newGalleryName}
                      onChange={(e) => setNewGalleryName(e.target.value)}
                      className="min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs font-medium text-stone-900 dark:text-stone-100"
                    />
                    <select
                      aria-label={tr('Assign style to service', 'ربط القصة بخدمة')}
                      value={newGalleryServiceId}
                      onChange={(e) => setNewGalleryServiceId(e.target.value)}
                      className="min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs text-stone-900 dark:text-stone-100"
                    >
                      <option value="">{tr('General Style Showcase', 'عرض عام في المعرض')}</option>
                      {settings.services.map((svc) => (
                        <option key={svc.id} value={svc.id}>
                          {tr('Assign to', 'ربط بـ')}: {localizeService(svc.id, svc.name, '').name}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-2">
                      <label className="flex-1 min-h-[42px] px-3 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:border-amber-500 inline-flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-amber-600" />
                        <span className="truncate">
                          {newGalleryUploading
                            ? tr('Uploading...', 'جاري الرفع...')
                            : newGalleryImageUrl
                            ? tr('Image Ready (Replace)', 'الصورة جاهزة (استبدال)')
                            : tr('Upload Style Photo', 'رفع صورة القصة')}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleCompressAndApplySingleImage(
                              file,
                              'new-gallery-style',
                              (url) => setNewGalleryImageUrl(url),
                              setNewGalleryUploading
                            );
                          }}
                          className="sr-only"
                        />
                      </label>
                      {newGalleryImageUrl && (
                        <div className="w-10 h-10 rounded-lg overflow-hidden border border-stone-200 dark:border-stone-700 shrink-0">
                          <img
                            src={newGalleryImageUrl}
                            alt={tr('Uploaded style preview', 'معاينة الصورة المرفوعة')}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      placeholder={tr(
                        'Style description (e.g. Smooth skin taper blend with razor crisp hairline)',
                        'وصف القصة (مثال: تدريج ناعم حول الصدغين مع تحديد حاد بالموس)'
                      )}
                      value={newGalleryDesc}
                      onChange={(e) => setNewGalleryDesc(e.target.value)}
                      className="flex-1 min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs text-stone-900 dark:text-stone-100"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] px-5 rounded-xl text-xs sm:text-sm font-semibold text-white inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                      style={{ background: settings.accentColor || BRAND.colors.accent }}
                    >
                      <Plus className="w-4 h-4" />
                      <span>{tr('Add Style to Gallery', 'إضافة للمعرض')}</span>
                    </button>
                  </div>
                </form>

                {/* Existing Style Gallery Items Grid */}
                <div
                  data-testid="owner-style-photo-manager"
                  className="grid grid-cols-1 md:grid-cols-2 gap-3"
                >
                  {(settings.styleGallery || []).map((item) => (
                    <div
                      key={item.id}
                      data-testid={`style-gallery-card-${item.id}`}
                      className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 flex flex-col justify-between gap-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                        <div className="w-full sm:w-28 aspect-[4/3] rounded-xl bg-stone-200 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 overflow-hidden flex items-center justify-center shrink-0 text-stone-400">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-[50%_20%]"
                            />
                          ) : (
                            <Camera className="w-5 h-5" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-2">
                          <input
                            type="text"
                            aria-label={`Style name for ${item.name}`}
                            value={item.name}
                            onChange={(e) =>
                              handleUpdateStyleGalleryItem(item.id, { name: e.target.value })
                            }
                            placeholder="Style name"
                            className="w-full min-h-[36px] px-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs font-semibold text-stone-900 dark:text-stone-100"
                          />
                          <textarea
                            rows={2}
                            aria-label={`Style description for ${item.name}`}
                            value={item.description}
                            onChange={(e) =>
                              handleUpdateStyleGalleryItem(item.id, { description: e.target.value })
                            }
                            placeholder="Style description"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs text-stone-600 dark:text-stone-300 resize-none leading-snug"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2.5 border-t border-stone-200/60 dark:border-stone-800/80">
                        <select
                          aria-label={tr(`Linked service for ${item.name}`, `الخدمة المرتبطة بـ ${item.name}`)}
                          value={item.linkedServiceId || ''}
                          onChange={(e) =>
                            handleUpdateStyleGalleryItem(item.id, {
                              linkedServiceId: e.target.value || undefined,
                            })
                          }
                          className="flex-1 min-w-0 min-h-[34px] px-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs text-stone-700 dark:text-stone-300"
                        >
                          <option value="">{tr('General Style', 'قصة عامة')}</option>
                          {settings.services.map((svc) => (
                            <option key={svc.id} value={svc.id}>
                              {localizeService(svc.id, svc.name, '').name}
                            </option>
                          ))}
                        </select>

                        <label className="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-stone-950 inline-flex items-center gap-1 cursor-pointer shrink-0">
                          <Upload className="w-3 h-3" />
                          <span>
                            {mediaUploadTargetId === `sg-${item.id}`
                              ? tr('Uploading...', 'جاري الرفع...')
                              : tr('Photo', 'صورة')}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              void handleCompressAndApplySingleImage(
                                file,
                                `sg-${item.id}`,
                                (url) => handleUpdateStyleGalleryItem(item.id, { imageUrl: url })
                              );
                            }}
                            className="sr-only"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => handleRemoveStyleGalleryItem(item.id)}
                          className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          {tr('Remove', 'حذف')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* Services */}
          {(serviceSectionFilter === 'all' || serviceSectionFilter === 'menu') && (
          <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
              {tr('Services', 'الخدمات')}
            </h2>
            <div className="space-y-2">
              {settings.services.map((s) => {
                const localizedSvc = localizeService(s.id, s.name, s.description);
                return (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-10 rounded-lg bg-stone-200 dark:bg-stone-800 overflow-hidden flex items-center justify-center shrink-0 text-stone-400">
                        {s.imageUrl ? (
                          <img
                            src={s.imageUrl}
                            alt={localizedSvc.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Camera className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5 truncate">
                          {s.isVipOnly && <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                          <span className="truncate">{localizedSvc.name}</span>
                        </p>
                        <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                          {tr('Std', 'قياسي')} {BRAND.currencySymbol}
                          {s.price.toLocaleString()} · VIP {BRAND.currencySymbol}
                          {(s.vipPrice ?? Math.round(s.price * 1.5)).toLocaleString()} ·{' '}
                          {s.durationMinutes} {tr('mins', 'د')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={tr(`Remove ${s.name}`, `حذف ${localizedSvc.name}`)}
                      onClick={() => handleRemoveService(s.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 hover:text-red-600 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddService} className="pt-2 space-y-2.5 border-t border-stone-100 dark:border-stone-800">
              <p className="text-xs font-semibold text-stone-600 dark:text-stone-400">
                {tr('Add Service (Standard & VIP Pricing)', 'إضافة خدمة (الأسعار القياسية و VIP)')}
              </p>
              <input
                type="text"
                placeholder={tr('Service name', 'اسم الخدمة')}
                value={newSvcName}
                onChange={(e) => setNewSvcName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  placeholder={tr('Standard SAR', 'قياسي (ر.س)')}
                  value={newSvcPrice}
                  onChange={(e) => setNewSvcPrice(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm tabular-nums"
                />
                <input
                  type="number"
                  placeholder={tr('VIP SAR', 'VIP (ر.س)')}
                  value={newSvcVipPrice}
                  onChange={(e) => setNewSvcVipPrice(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm tabular-nums"
                />
                <input
                  type="number"
                  placeholder={tr('Mins', 'الدقائق')}
                  value={newSvcDuration}
                  onChange={(e) => setNewSvcDuration(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm tabular-nums"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-[40px] px-3 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-700 dark:text-stone-200 hover:border-amber-500 inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-amber-600" />
                  <span>
                    {newSvcImageUploading
                      ? tr('Uploading Style Image...', 'جاري رفع صورة القصة...')
                      : newSvcImageUrl
                      ? tr('Style Image Attached', 'تم إرفاق صورة القصة')
                      : tr('Upload Style Image (optional)', 'رفع صورة القصة (اختياري)')}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleCompressAndApplySingleImage(
                        file,
                        'new-service',
                        (url) => setNewSvcImageUrl(url),
                        setNewSvcImageUploading
                      );
                    }}
                    className="sr-only"
                  />
                </label>
                {newSvcImageUrl && (
                  <button
                    type="button"
                    onClick={() => setNewSvcImageUrl('')}
                    className="min-h-[36px] px-2.5 rounded-lg text-xs text-stone-500 hover:text-rose-600 cursor-pointer"
                  >
                    {tr('Clear Image', 'مسح الصورة')}
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <Plus className="w-4 h-4" /> {tr('Add Service', 'إضافة خدمة')}
              </button>
            </form>
          </section>
          )}

          {/* Staff & Barber Schedules */}
          {(serviceSectionFilter === 'all' || serviceSectionFilter === 'team') && (
          <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                {tr('Staff & Individual Schedules', 'الحلاقون وجداول الدوام')}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {tr(
                  "Set shift hours and tap days to mark a barber's weekly days off.",
                  'حدد ساعات المناوبة واضغط على الأيام لتحديد أيام الإجازة الأسبوعية لكل حلاق.'
                )}
              </p>
            </div>
            <div className="space-y-3">
              {settings.staff.map((m) => {
                const localizedBarber = localizeStaff(m.id, m.name, m.role, m.specialty);
                return (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                          {localizedBarber.name}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-stone-400">
                          {localizedBarber.role}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={tr(`Remove ${m.name}`, `حذف ${localizedBarber.name}`)}
                        onClick={() => handleRemoveStaff(m.id)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Personal shift hours */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-stone-500 mb-1">
                          {tr('Shift Start', 'بداية الدوام')}
                        </label>
                        <input
                          type="time"
                          value={m.shiftStart || settings.openingHours.start}
                          onChange={(e) =>
                            handleUpdateBarberShift(m.id, 'shiftStart', e.target.value)
                          }
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-base sm:text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-stone-500 mb-1">
                          {tr('Shift End', 'نهاية الدوام')}
                        </label>
                        <input
                          type="time"
                          value={m.shiftEnd || settings.openingHours.end}
                          onChange={(e) =>
                            handleUpdateBarberShift(m.id, 'shiftEnd', e.target.value)
                          }
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-base sm:text-xs tabular-nums"
                        />
                      </div>
                    </div>

                    {/* Weekly days off */}
                    <div>
                      <p className="text-[11px] font-medium text-stone-500 mb-1.5">
                        {tr('Days Off (tap to toggle)', 'أيام الإجازة (اضغط للتبديل)')}
                      </p>
                      <div className="grid grid-cols-7 gap-1">
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, idx) => {
                          const isOff = (m.offDays || []).includes(idx);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() => handleToggleBarberOffDay(m.id, idx)}
                              className={`min-h-[32px] rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                                isOff
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300'
                              }`}
                            >
                              {localizeWeekdayShort(day)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddStaff} className="pt-2 space-y-2.5 border-t border-stone-100 dark:border-stone-800">
              <p className="text-xs font-semibold text-stone-600 dark:text-stone-400">
                {tr('Add Staff Member', 'إضافة حلاق جديد')}
              </p>
              <input
                type="text"
                placeholder={tr('Barber name', 'اسم الحلاق')}
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
              />
              <input
                type="text"
                placeholder={tr('Role (e.g. Master Barber)', 'المسمى الوظيفي (مثال: حلاق محترف أول)')}
                value={newStaffRole}
                onChange={(e) => setNewStaffRole(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-[40px] px-3 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-700 dark:text-stone-200 hover:border-amber-500 inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-amber-600" />
                  <span>
                    {newStaffImageUploading
                      ? tr('Uploading Portrait...', 'جاري رفع الصورة...')
                      : newStaffImageUrl
                      ? tr('Portrait Photo Attached', 'تم إرفاق الصورة')
                      : tr('Upload Barber Photo (optional)', 'رفع صورة الحلاق (اختياري)')}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleCompressAndApplySingleImage(
                        file,
                        'new-barber',
                        (url) => setNewStaffImageUrl(url),
                        setNewStaffImageUploading
                      );
                    }}
                    className="sr-only"
                  />
                </label>
                {newStaffImageUrl && (
                  <button
                    type="button"
                    onClick={() => setNewStaffImageUrl('')}
                    className="min-h-[36px] px-2.5 rounded-lg text-xs text-stone-500 hover:text-rose-600 cursor-pointer"
                  >
                    {tr('Clear Photo', 'مسح الصورة')}
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <Plus className="w-4 h-4" /> {tr('Add Staff', 'إضافة حلاق')}
              </button>
            </form>
          </section>
          )}

          {/* Barber Portfolio Multi-Photo Manager */}
          {(serviceSectionFilter === 'all' || serviceSectionFilter === 'team') && (
          <section className="lg:col-span-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Camera className="w-5 h-5 text-amber-500" />
                  <span>{tr('Barber Portfolio Gallery', 'معرض أعمال الحلاقين')}</span>
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {tr(
                    'Upload multiple photos of your best cuts per barber — shown as a swipeable gallery when clients pick their barber.',
                    'ارفع عدة صور لأفضل القصات لكل حلاق — تظهر كمعرض صور عند اختيار العميل لحلاقه.'
                  )}
                </p>
              </div>
            </div>

            {settings.staff.length > 0 && activePortfolioBarber && (
              <>
                {/* Barber selector pills */}
                <div className="flex flex-wrap gap-1.5">
                  {settings.staff.map((barber) => {
                    const count = (barber.portfolio || []).length;
                    const selected = activePortfolioBarber.id === barber.id;
                    const locBarber = localizeStaff(barber.id, barber.name, barber.role, barber.specialty);
                    return (
                      <button
                        key={barber.id}
                        type="button"
                        onClick={() => setPortfolioBarberId(barber.id)}
                        className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-amber-500 text-stone-950 font-bold'
                            : 'bg-stone-100 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        {locBarber.name} ({count})
                      </button>
                    );
                  })}
                </div>

                {/* Upload Controls */}
                <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 space-y-3">
                  {portfolioError && (
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {portfolioError}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      placeholder={tr('Photo caption (e.g. Razor Skin Fade & Beard)', 'وصف الصورة (مثال: تدريج بالموس ولحية)')}
                      value={portfolioCaption}
                      onChange={(e) => setPortfolioCaption(e.target.value)}
                      className="min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm"
                    />
                    <input
                      type="text"
                      placeholder={tr('Style tag (e.g. Taper Fade, Executive Cut)', 'وسم القصة (مثال: تدريج، قصة تنفيذية)')}
                      value={portfolioTag}
                      onChange={(e) => setPortfolioTag(e.target.value)}
                      className="min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <label className="min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-bold bg-amber-500 hover:bg-amber-400 text-stone-950 inline-flex items-center justify-center gap-2 cursor-pointer shrink-0">
                      <Upload className="w-4 h-4" />
                      <span>
                        {portfolioUploading
                          ? tr('Uploading Photos...', 'جاري رفع الصور...')
                          : tr(
                              `Upload Photos for ${localizeStaff(activePortfolioBarber.id, activePortfolioBarber.name, activePortfolioBarber.role, activePortfolioBarber.specialty).name.split(' ')[0]}`,
                              `رفع صور لـ ${localizeStaff(activePortfolioBarber.id, activePortfolioBarber.name, activePortfolioBarber.role, activePortfolioBarber.specialty).name.split(' ')[0]}`
                            )}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={portfolioUploading}
                        onChange={(e) => {
                          void handleUploadPortfolioFiles(e.target.files);
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>

                    <form onSubmit={handleAddPortfolioUrl} className="flex-1 flex gap-2">
                      <input
                        type="url"
                        dir="ltr"
                        placeholder={tr('Or paste photo URL (https://...)', 'أو الصق رابط الصورة (https://...)')}
                        value={portfolioImageUrl}
                        onChange={(e) => setPortfolioImageUrl(e.target.value)}
                        className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm"
                      />
                      <button
                        type="submit"
                        className="min-h-[44px] px-4 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-amber-500 cursor-pointer shrink-0"
                      >
                        {tr('Add URL', 'إضافة رابط')}
                      </button>
                    </form>
                  </div>
                </div>

                {/* Portfolio Grid for Selected Barber */}
                {(activePortfolioBarber.portfolio || []).length === 0 ? (
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {tr(
                      `No portfolio photos uploaded yet for ${activePortfolioBarber.name}. Upload one or more photos above.`,
                      `لم يتم رفع صور أعمال لـ ${localizeStaff(activePortfolioBarber.id, activePortfolioBarber.name, activePortfolioBarber.role, activePortfolioBarber.specialty).name} بعد. ارفع صورة أو أكثر أعلاه.`
                    )}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {(activePortfolioBarber.portfolio || []).map((photo) => {
                      const locBarber = localizeStaff(activePortfolioBarber.id, activePortfolioBarber.name, activePortfolioBarber.role, activePortfolioBarber.specialty);
                      return (
                        <div
                          key={photo.id}
                          className="rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 flex flex-col"
                        >
                          <div className="relative aspect-[4/3] bg-stone-900">
                            <img
                              src={photo.imageUrl}
                              alt={photo.caption || locBarber.name}
                              className="w-full h-full object-cover"
                            />
                            {photo.styleTag && (
                              <span className="absolute top-2 start-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/75 text-amber-300">
                                {photo.styleTag}
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label={`Delete portfolio photo ${photo.caption || photo.id}`}
                              onClick={() =>
                                handleRemovePortfolioItem(activePortfolioBarber.id, photo.id)
                              }
                              className="absolute top-2 end-2 w-7 h-7 rounded-full bg-black/70 text-white hover:bg-rose-600 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="p-2.5">
                            <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 line-clamp-1">
                              {photo.caption || tr('Master Work', 'عمل احترافي')}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
          )}

          {/* Promo Codes & Off-Peak Discounts */}
          {(serviceSectionFilter === 'all' || serviceSectionFilter === 'growth') && (
          <section className="lg:col-span-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-amber-600" />
                  <span>{tr('Promo Codes & Off-Peak Discounts', 'أكواد الخصم وعروض منتصف الأسبوع')}</span>
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {tr(
                    'Customers can apply active codes at checkout. Referral codes (SC-REF-*) also work automatically.',
                    'يمكن للعملاء تطبيق الأكواد الفعالة عند الدفع، وتعمل أكواد الإحالة (SC-REF-*) تلقائياً.'
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(settings.promoCodes || []).map((promo) => (
                <div
                  key={promo.code}
                  className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-mono font-bold text-stone-900 dark:text-stone-100">
                      {promo.code}{' '}
                      <span className="font-sans text-xs font-semibold text-amber-700 dark:text-amber-400 ms-1 tabular-nums">
                        {tr(`${promo.discountPercent}% off`, `خصم ${promo.discountPercent}%`)}
                      </span>
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                      {promo.description}
                      {promo.weekdaysOnly ? tr(' · Mon–Thu only', ' · الإثنين–الخميس فقط') : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePromoActive(promo.code)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                        promo.active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      {promo.active ? tr('Active', 'نشط') : tr('Paused', 'متوقف')}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete promo ${promo.code}`}
                      onClick={() => handleRemovePromo(promo.code)}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center text-stone-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddPromo}
              className="pt-3 border-t border-stone-100 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <input
                type="text"
                dir="ltr"
                placeholder={tr('Code (e.g. RIYADH20)', 'الكود (مثال: RIYADH20)')}
                value={newPromoCode}
                onChange={(e) => setNewPromoCode(e.target.value)}
                className="sm:col-span-3 min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm uppercase"
              />
              <input
                type="number"
                min={1}
                max={90}
                placeholder={tr('% Off', '% خصم')}
                value={newPromoDiscount}
                onChange={(e) => setNewPromoDiscount(e.target.value)}
                className="sm:col-span-2 min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm tabular-nums"
              />
              <input
                type="text"
                placeholder={tr('Short description', 'وصف قصير للعرض')}
                value={newPromoDesc}
                onChange={(e) => setNewPromoDesc(e.target.value)}
                className="sm:col-span-4 min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm"
              />
              <label className="sm:col-span-3 flex items-center gap-2 text-xs text-stone-600 dark:text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newPromoWeekdaysOnly}
                  onChange={(e) => setNewPromoWeekdaysOnly(e.target.checked)}
                  className="rounded border-stone-300 text-amber-600"
                />
                <span>{tr('Mon–Thu only', 'الإثنين–الخميس فقط')}</span>
              </label>
              <button
                type="submit"
                className="sm:col-span-12 min-h-[44px] rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <Plus className="w-4 h-4" /> {tr('Add Promo Code', 'إضافة كود خصم')}
              </button>
            </form>
          </section>
          )}

          {/* Optional Service Add-Ons Manager */}
          {(serviceSectionFilter === 'all' || serviceSectionFilter === 'menu') && (
          <section className="lg:col-span-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                {tr('Optional Service Add-Ons', 'الإضافات الاختيارية للخدمة')}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {tr(
                  'Clients can tick these upgrades during booking to add extra treatments and update their final price live.',
                  'يمكن للعملاء تحديد هذه الإضافات أثناء الحجز لإضافة علاجات وتحديث السعر النهائي فوراً.'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(settings.addOns ?? BRAND.addOns).map((addon) => {
                const locAddon = localizeAddon(addon.id, addon.name, addon.description);
                return (
                  <div
                    key={addon.id}
                    className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {locAddon.name}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                        +{BRAND.currencySymbol}
                        {addon.price.toLocaleString()} · {tr(`+${addon.durationMinutes} mins`, `+${addon.durationMinutes} د`)}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove add-on ${locAddon.name}`}
                      onClick={() => handleRemoveAddon(addon.id)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center text-stone-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleAddAddon}
              className="pt-3 border-t border-stone-100 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <input
                type="text"
                placeholder={tr('Add-on name (e.g. Beard Trim)', 'اسم الإضافة (مثال: تحديد اللحية)')}
                value={newAddonName}
                onChange={(e) => setNewAddonName(e.target.value)}
                className="sm:col-span-5 min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm"
              />
              <input
                type="number"
                min={0}
                placeholder={tr('Price (SAR)', 'السعر (ر.س)')}
                value={newAddonPrice}
                onChange={(e) => setNewAddonPrice(e.target.value)}
                className="sm:col-span-3 min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm tabular-nums"
              />
              <input
                type="number"
                min={5}
                placeholder={tr('Mins', 'دقائق')}
                value={newAddonDuration}
                onChange={(e) => setNewAddonDuration(e.target.value)}
                className="sm:col-span-2 min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm tabular-nums"
              />
              <button
                type="submit"
                className="sm:col-span-2 min-h-[44px] rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <Plus className="w-4 h-4" /> {tr('Add', 'إضافة')}
              </button>
            </form>
          </section>
          )}

          {/* Loyalty Points & Referral Program Rules */}
          {(serviceSectionFilter === 'all' || serviceSectionFilter === 'growth') && (
          <section className="lg:col-span-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                {tr('Loyalty Points & Referral Program', 'برنامج نقاط الولاء والإحالات')}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {tr(
                  'Control how customers earn loyalty points, redeem discounts, and earn friend referral credits.',
                  'تحكم في طريقة كسب النقاط واستبدال الخصومات ومكافآت دعوة الأصدقاء.'
                )}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1">
                  {tr(`Points Earned per ${BRAND.currencySymbol}1,000`, `النقاط المكتسبة لكل ${BRAND.currencySymbol}1,000`)}
                </label>
                <input
                  type="number"
                  min={1}
                  value={settings.loyaltyConfig?.pointsPer1000Ngn ?? BRAND.loyalty.pointsPer1000Ngn}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      loyaltyConfig: {
                        pointsPer1000Ngn: Math.max(1, Number(e.target.value) || 1),
                        nairaPer100Points:
                          settings.loyaltyConfig?.nairaPer100Points ?? BRAND.loyalty.nairaPer100Points,
                        minRedeemPoints:
                          settings.loyaltyConfig?.minRedeemPoints ?? BRAND.loyalty.minRedeemPoints,
                        referralRewardNgn:
                          settings.loyaltyConfig?.referralRewardNgn ?? BRAND.loyalty.referralRewardNgn,
                      },
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1">
                  {tr(`Discount per 100 Points (${BRAND.currencySymbol.trim()})`, `الخصم لكل 100 نقطة (${BRAND.currencySymbol.trim()})`)}
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={settings.loyaltyConfig?.nairaPer100Points ?? BRAND.loyalty.nairaPer100Points}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      loyaltyConfig: {
                        pointsPer1000Ngn:
                          settings.loyaltyConfig?.pointsPer1000Ngn ?? BRAND.loyalty.pointsPer1000Ngn,
                        nairaPer100Points: Math.max(1, Number(e.target.value) || 1),
                        minRedeemPoints:
                          settings.loyaltyConfig?.minRedeemPoints ?? BRAND.loyalty.minRedeemPoints,
                        referralRewardNgn:
                          settings.loyaltyConfig?.referralRewardNgn ?? BRAND.loyalty.referralRewardNgn,
                      },
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1">
                  {tr('Min Redeem Points', 'الحد الأدنى لاستبدال النقاط')}
                </label>
                <input
                  type="number"
                  min={50}
                  step={50}
                  value={settings.loyaltyConfig?.minRedeemPoints ?? BRAND.loyalty.minRedeemPoints}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      loyaltyConfig: {
                        pointsPer1000Ngn:
                          settings.loyaltyConfig?.pointsPer1000Ngn ?? BRAND.loyalty.pointsPer1000Ngn,
                        nairaPer100Points:
                          settings.loyaltyConfig?.nairaPer100Points ?? BRAND.loyalty.nairaPer100Points,
                        minRedeemPoints: Math.max(50, Number(e.target.value) || 50),
                        referralRewardNgn:
                          settings.loyaltyConfig?.referralRewardNgn ?? BRAND.loyalty.referralRewardNgn,
                      },
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1">
                  {tr(`Referral Reward (${BRAND.currencySymbol.trim()})`, `مكافأة الإحالة (${BRAND.currencySymbol.trim()})`)}
                </label>
                <input
                  type="number"
                  min={5}
                  step={5}
                  value={settings.loyaltyConfig?.referralRewardNgn ?? BRAND.loyalty.referralRewardNgn}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      loyaltyConfig: {
                        pointsPer1000Ngn:
                          settings.loyaltyConfig?.pointsPer1000Ngn ?? BRAND.loyalty.pointsPer1000Ngn,
                        nairaPer100Points:
                          settings.loyaltyConfig?.nairaPer100Points ?? BRAND.loyalty.nairaPer100Points,
                        minRedeemPoints:
                          settings.loyaltyConfig?.minRedeemPoints ?? BRAND.loyalty.minRedeemPoints,
                        referralRewardNgn: Math.max(5, Number(e.target.value) || 5),
                      },
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm tabular-nums"
                />
              </div>
            </div>
          </section>
          )}

          {/* Digital Gift Cards & Cut Vouchers Manager */}
          {(serviceSectionFilter === 'all' || serviceSectionFilter === 'growth') && featureFlags.giftCards && (
            <section className="lg:col-span-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Gift className="w-4 h-4 text-amber-600" />
                  <span>{tr('Digital Gift Cards & Cut Vouchers', 'بطاقات الهدايا والقسائم الرقمية')}</span>
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {tr(
                    'Issue prepaid vouchers that deduct balance automatically across one or more bookings.',
                    'أصدر قسائم مسبقة الدفع تُخصم من رصيدها تلقائياً عبر حجز واحد أو أكثر.'
                  )}
                </p>
              </div>

              {(settings.giftCards || []).length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {tr('No digital gift cards issued yet.', 'لم يتم إصدار أي بطاقات هدايا رقمية بعد.')}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(settings.giftCards || []).map((card) => (
                    <div
                      key={card.code}
                      className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-mono font-bold text-stone-900 dark:text-stone-100">
                          {card.code}{' '}
                          <span className="font-sans text-xs font-semibold text-emerald-700 dark:text-emerald-400 ms-1 tabular-nums">
                            {BRAND.currencySymbol}
                            {card.remainingBalance.toLocaleString()} {tr('left', 'متبقي')}
                          </span>
                        </p>
                        <p className="text-xs text-stone-500 dark:text-stone-400 truncate tabular-nums">
                          {tr('Issued:', 'قيمة الإصدار:')} {BRAND.currencySymbol}
                          {card.initialBalance.toLocaleString()}
                          {card.recipientName ? ` · ${tr('For', 'لـ')} ${card.recipientName}` : ''}
                          {card.senderName ? ` · ${tr('By', 'من')} ${card.senderName}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleGiftCardActive(card.code)}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                            card.active
                              ? 'bg-emerald-600 text-white'
                              : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          {card.active ? tr('Active', 'نشطة') : tr('Paused', 'موقفة')}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete gift card ${card.code}`}
                          onClick={() => handleRemoveGiftCard(card.code)}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center text-stone-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={handleOwnerCreateGiftCard}
                className="pt-3 border-t border-stone-100 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
              >
                <input
                  type="text"
                  placeholder={tr('Recipient name (optional)', 'اسم المستلم (اختياري)')}
                  value={newGiftRecipient}
                  onChange={(e) => setNewGiftRecipient(e.target.value)}
                  className="sm:col-span-6 min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm"
                />
                <input
                  type="number"
                  min={25}
                  step={25}
                  placeholder={tr('Amount (SAR)', 'المبلغ (ر.س)')}
                  value={newGiftAmount}
                  onChange={(e) => setNewGiftAmount(e.target.value)}
                  className="sm:col-span-3 min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm tabular-nums"
                />
                <button
                  type="submit"
                  className="sm:col-span-3 min-h-[44px] rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ background: settings.accentColor || BRAND.colors.accent }}
                >
                  <Plus className="w-4 h-4" /> {tr('Issue Voucher', 'إصدار القسيمة')}
                </button>
              </form>
            </section>
          )}

          {/* Frequently Asked Questions (Booking Flow FAQ Accordion) */}
          {(serviceSectionFilter === 'all' || serviceSectionFilter === 'faqs') && (
          <section className="lg:col-span-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-amber-600" />
                <span>{tr('Booking FAQ Accordion', 'الأسئلة الشائعة في صفحة الحجز')}</span>
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {tr(
                  'Manage questions and answers displayed inside the booking flow FAQ accordion.',
                  'إدارة الأسئلة والأجوبة المعروضة للعملاء في قائمة الأسئلة الشائعة.'
                )}
              </p>
            </div>

            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {(settings.faqs || []).map((faq) => {
                const isActive = faq.active !== false;
                const locFaq = localizeFaq(faq);
                return (
                  <div
                    key={faq.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-stone-900 dark:text-stone-100">
                        {locFaq.question}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                        {locFaq.answer}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            faqs: (settings.faqs || []).map((item) =>
                              item.id === faq.id ? { ...item, active: !isActive } : item
                            ),
                          })
                        }
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                          isActive
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
                        }`}
                      >
                        {isActive ? tr('Visible', 'مرئي') : tr('Hidden', 'مخفي')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            faqs: (settings.faqs || []).filter((item) => item.id !== faq.id),
                          })
                        }
                        aria-label={`Delete FAQ ${locFaq.question}`}
                        className="p-2 text-stone-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {(settings.faqs || []).length === 0 && (
                <p className="py-2 text-xs text-stone-500 dark:text-stone-400">
                  {tr(
                    'No FAQs configured yet. Add one below to show it in the booking flow.',
                    'لا توجد أسئلة شائعة بعد. أضف سؤالاً أدناه لعرضه في صفحة الحجز.'
                  )}
                </p>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = newFaqQuestion.trim();
                const a = newFaqAnswer.trim();
                if (!q || !a) return;
                const nextFaq: FaqItem = {
                  id: `faq-${Date.now()}`,
                  question: q,
                  answer: a,
                  active: true,
                };
                onUpdateSettings({
                  ...settings,
                  faqs: [...(settings.faqs || []), nextFaq],
                });
                setNewFaqQuestion('');
                setNewFaqAnswer('');
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-stone-100 dark:border-stone-800"
            >
              <input
                type="text"
                required
                placeholder={tr('FAQ question (e.g. Do I need an account to book?)', 'السؤال (مثال: هل أحتاج لحساب للحجز؟)')}
                value={newFaqQuestion}
                onChange={(e) => setNewFaqQuestion(e.target.value)}
                className="sm:col-span-5 min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm"
              />
              <input
                type="text"
                required
                placeholder={tr('Clear answer shown when expanded', 'الإجابة الواضحة عند الفتح')}
                value={newFaqAnswer}
                onChange={(e) => setNewFaqAnswer(e.target.value)}
                className="sm:col-span-5 min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm"
              />
              <button
                type="submit"
                className="sm:col-span-2 min-h-[44px] rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <Plus className="w-4 h-4" /> {tr('Add FAQ', 'إضافة سؤال')}
              </button>
            </form>
          </section>
          )}
        </div>
      )}

      {/* TAB 3B: MODULAR FEATURE CONTROLS (ON/OFF SWITCHBOARD) */}
      {activeTab === 'features' && (
        <section className="space-y-5">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div>
              <h2 className="font-display text-xl font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Sliders className="w-5 h-5 text-amber-600" />
                <span>{tr('Modular Feature Controls', 'التحكم المعياري بالميزات')}</span>
              </h2>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-1">
                {tr(
                  'Turn any capability ON or PAUSED independently. Paused modules stay hidden from clients until you decide to activate them later — ',
                  'فعّل أو أوقف أي ميزة بشكل مستقل. الميزات المتوقفة تبقى مخفية عن العملاء حتى تفعلها لاحقاً — '
                )}
                <strong className="text-stone-800 dark:text-stone-200 tabular-nums">
                  {tr(
                    `${activeFeatureCount} of ${FEATURE_CATALOG.length} active`,
                    `${activeFeatureCount} من ${FEATURE_CATALOG.length} مفعّلة`
                  )}
                </strong>
                .
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleApplyFeaturePreset(DEFAULT_FEATURE_FLAGS)}
                className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                {tr('Enable All Modules', 'تفعيل جميع الميزات')}
              </button>
              <button
                type="button"
                onClick={() => handleApplyFeaturePreset(ESSENTIAL_ONLY_FLAGS)}
                className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer whitespace-nowrap"
              >
                {tr('Essential Booking Only', 'الحجز الأساسي فقط')}
              </button>
            </div>
          </div>

          {(
            [
              ['Booking Upgrades', tr('Booking Upgrades', 'ترقيات الحجز')],
              ['Loyalty & Growth', tr('Loyalty & Growth', 'الولاء والنمو')],
              ['Chair & Client Care', tr('Chair & Client Care', 'الكرسي وخدمة العملاء')],
            ] as const
          ).map(([category, categoryLabel]) => {
            const items = FEATURE_CATALOG.filter((item) => item.category === category);
            return (
              <div
                key={category}
                className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-3 shadow-xs"
              >
                <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                  {categoryLabel}
                </h3>
                <div className="divide-y divide-stone-100 dark:divide-stone-800">
                  {items.map((item) => {
                    const enabled = featureFlags[item.key];
                    const locFeature = localizeFeature(item);
                    return (
                      <div
                        key={item.key}
                        className="py-3.5 first:pt-1 last:pb-1 flex items-start sm:items-center justify-between gap-4"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                            {locFeature.title}
                          </p>
                          <p className="text-xs text-stone-500 dark:text-stone-400">
                            {locFeature.description}
                          </p>
                          {!enabled && (
                            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                              {tr('Paused:', 'متوقف:')} {locFeature.pausedNote}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Toggle ${locFeature.title}`}
                          onClick={() => handleToggleFeature(item.key)}
                          className={`min-h-[40px] min-w-[84px] px-3.5 rounded-xl text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                            enabled
                              ? 'bg-emerald-600 text-white'
                              : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {enabled ? tr('Active', 'نشط') : tr('Paused', 'متوقف')}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* TAB 4: HOURS & BLOCKED DAYS */}
      {activeTab === 'hours' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Quick Section Filter Pills */}
          <div
            role="group"
            aria-label={tr('Filter hours and deposit settings', 'تصفية إعدادات الساعات والعربون')}
            data-testid="hours-section-pills"
            className="lg:col-span-2 flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                ['all', tr('All Settings', 'كل الإعدادات')],
                ['schedule', tr('Hours & Holidays', 'الساعات والإجازات')],
                ['payments', tr('Payments & Deposits', 'المدفوعات والعربون')],
                ['connect', tr('Social & Contact', 'التواصل والروابط')],
                ['security', tr('Access & Security', 'الصلاحيات والأمان')],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={hoursSectionFilter === key}
                onClick={() => setHoursSectionFilter(key)}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  hoursSectionFilter === key
                    ? 'bg-stone-900 text-white dark:bg-amber-500 dark:text-stone-950 font-bold'
                    : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:border-amber-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {(hoursSectionFilter === 'all' || hoursSectionFilter === 'schedule') && (
          <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
              {tr('Opening Hours', 'ساعات العمل')}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-500 mb-1">{tr('Open', 'الافتتاح')}</label>
                <input
                  type="time"
                  value={settings.openingHours.start}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      openingHours: { ...settings.openingHours, start: e.target.value },
                    })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-500 mb-1">{tr('Close', 'الإغلاق')}</label>
                <input
                  type="time"
                  value={settings.openingHours.end}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      openingHours: { ...settings.openingHours, end: e.target.value },
                    })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm"
                />
              </div>
            </div>
          </section>
          )}

          {(hoursSectionFilter === 'all' || hoursSectionFilter === 'payments') && (
          <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
              {tr('Deposits, Payments & Branding', 'العربون والمدفوعات والهوية')}
            </h2>
            <div className="space-y-4">
              {/* Initial Booking Deposit & Percentage Control */}
              <div className="space-y-3 pb-4 border-b border-stone-100 dark:border-stone-800">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                      <DollarSign className="w-4 h-4 text-amber-600" />
                      <span>{tr('Initial Booking Deposit & Percentage', 'عربون الحجز المسبق والنسبة')}</span>
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {(settings.depositEnabled ?? true) &&
                      (settings.depositType === 'fixed'
                        ? (settings.depositFixedAmount ?? 20) > 0
                        : settings.depositPercentage > 0)
                        ? tr(
                            'Clients pay an upfront deposit when confirming a new booking',
                            'يدفع العملاء عربوناً مقدماً عند تأكيد الحجز الجديد'
                          )
                        : tr(
                            `No deposit percentage active — clients confirm with ${BRAND.currencySymbol}0 upfront`,
                            `لا يوجد عربون مفعّل — يؤكد العملاء بـ ${BRAND.currencySymbol}0 مقدماً`
                          )}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Toggle initial booking deposit"
                    aria-checked={settings.depositEnabled ?? true}
                    onClick={() => {
                      const nextEnabled = !(settings.depositEnabled ?? true);
                      onUpdateSettings({
                        ...settings,
                        depositEnabled: nextEnabled,
                        depositPercentage:
                          nextEnabled &&
                          (settings.depositType ?? 'percentage') === 'percentage' &&
                          settings.depositPercentage <= 0
                            ? BRAND.depositPercentage
                            : settings.depositPercentage,
                      });
                    }}
                    className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                      (settings.depositEnabled ?? true)
                        ? 'bg-emerald-600 text-white'
                        : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    {(settings.depositEnabled ?? true) ? tr('Active', 'مفعّل') : tr('Inactive', 'معطّل')}
                  </button>
                </div>

                {(settings.depositEnabled ?? true) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-stone-500 mb-1">
                        {tr('Deposit Mode', 'نوع العربون')}
                      </label>
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-stone-950">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              depositType: 'percentage',
                              depositPercentage:
                                settings.depositPercentage > 0
                                  ? settings.depositPercentage
                                  : BRAND.depositPercentage,
                            })
                          }
                          className={`min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                            (settings.depositType ?? 'percentage') === 'percentage'
                              ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                              : 'text-stone-600 dark:text-stone-400'
                          }`}
                        >
                          {tr('Percentage (%)', 'نسبة مئوية (%)')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ ...settings, depositType: 'fixed' })}
                          className={`min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                            settings.depositType === 'fixed'
                              ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                              : 'text-stone-600 dark:text-stone-400'
                          }`}
                        >
                          {tr(`Fixed (${BRAND.currencySymbol.trim()})`, `مبلغ ثابت (${BRAND.currencySymbol.trim()})`)}
                        </button>
                      </div>
                    </div>

                    {(settings.depositType ?? 'percentage') === 'percentage' ? (
                      <div>
                        <label
                          htmlFor="owner-deposit-pct"
                          className="block text-[11px] font-medium text-stone-500 mb-1"
                        >
                          {tr('Deposit Percentage (%)', 'نسبة العربون (%)')}
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id="owner-deposit-pct"
                            type="number"
                            min={0}
                            max={100}
                            value={settings.depositPercentage}
                            onChange={(e) => {
                              const pct = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                              onUpdateSettings({
                                ...settings,
                                depositEnabled: pct > 0,
                                depositPercentage: pct,
                              });
                            }}
                            className="w-full min-h-[40px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSettings({
                                ...settings,
                                depositEnabled: false,
                                depositPercentage: 0,
                              })
                            }
                            className="min-h-[40px] px-3 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {tr('Remove %', 'إزالة %')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor="owner-deposit-fixed"
                          className="block text-[11px] font-medium text-stone-500 mb-1"
                        >
                          {tr(`Fixed Deposit Amount (${BRAND.currencySymbol.trim()})`, `مبلغ العربون الثابت (${BRAND.currencySymbol.trim()})`)}
                        </label>
                        <input
                          id="owner-deposit-fixed"
                          type="number"
                          min={0}
                          step={5}
                          value={settings.depositFixedAmount ?? 20}
                          onChange={(e) =>
                            onUpdateSettings({
                              ...settings,
                              depositFixedAmount: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full min-h-[40px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Accepted Payment Methods */}
              <div className="space-y-3 pb-3 border-b border-stone-100 dark:border-stone-800">
                <div>
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-amber-600" />
                    <span>{tr('Accepted Payment Methods', 'طرق الدفع المقبولة')}</span>
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {tr(
                      'Choose which payment channels customers can select at checkout.',
                      'اختر قنوات الدفع التي يمكن للعملاء اختيارها عند إتمام الحجز.'
                    )}
                  </p>
                </div>

                {paymentMethodNotice && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {paymentMethodNotice}
                  </p>
                )}

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {tr('Online Payment (Card / Paystack)', 'الدفع الإلكتروني (بطاقة / مدى)')}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {tr('Cards, Apple Pay, and instant online confirmation', 'البطاقات البنكية وتأكيد الحجز الفوري عبر الإنترنت')}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Toggle Paystack online payment"
                      aria-checked={paymentMethods.paystack}
                      onClick={() => {
                        const nextPaystack = !paymentMethods.paystack;
                        if (
                          !nextPaystack &&
                          !paymentMethods.payOnArrival &&
                          !paymentMethods.bankTransfer
                        ) {
                          setPaymentMethodNotice(tr('Keep at least one payment method enabled.', 'أبقِ طريقة دفع واحدة على الأقل مفعّلة.'));
                          setTimeout(() => setPaymentMethodNotice(null), 3000);
                          return;
                        }
                        setPaymentMethodNotice(null);
                        onUpdateSettings({
                          ...settings,
                          paymentMethods: {
                            ...paymentMethods,
                            paystack: nextPaystack,
                          },
                        });
                      }}
                      className={`min-h-[34px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        paymentMethods.paystack
                          ? 'bg-emerald-600 text-white'
                          : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {paymentMethods.paystack ? tr('Enabled', 'مفعّل') : tr('Disabled', 'معطّل')}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {tr('Pay on Arrival (Cash / Shop POS)', 'الدفع عند الوصول (نقداً / شبكة)')}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {tr(
                          'Let customers confirm now and pay at the shop or home session',
                          'اسمح للعملاء بتأكيد الحجز الآن والدفع في الصالون أو الجلسة المنزلية'
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Toggle pay on arrival"
                      aria-checked={paymentMethods.payOnArrival}
                      onClick={() => {
                        const nextArrival = !paymentMethods.payOnArrival;
                        if (
                          !nextArrival &&
                          !paymentMethods.paystack &&
                          !paymentMethods.bankTransfer
                        ) {
                          setPaymentMethodNotice(tr('Keep at least one payment method enabled.', 'أبقِ طريقة دفع واحدة على الأقل مفعّلة.'));
                          setTimeout(() => setPaymentMethodNotice(null), 3000);
                          return;
                        }
                        setPaymentMethodNotice(null);
                        onUpdateSettings({
                          ...settings,
                          allowPayOnArrival: nextArrival,
                          paymentMethods: {
                            ...paymentMethods,
                            payOnArrival: nextArrival,
                          },
                        });
                      }}
                      className={`min-h-[34px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        paymentMethods.payOnArrival
                          ? 'bg-emerald-600 text-white'
                          : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {paymentMethods.payOnArrival ? tr('Enabled', 'مفعّل') : tr('Disabled', 'معطّل')}
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-amber-600" />
                          <span>{tr('Direct Bank Transfer', 'التحويل البنكي المباشر')}</span>
                        </p>
                        <p className="text-xs text-stone-500 dark:text-stone-400">
                          {tr('Show your salon bank account for direct transfers', 'اعرض حساب الصالون البنكي للتحويل المباشر')}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-label="Toggle direct bank transfer"
                        aria-checked={paymentMethods.bankTransfer}
                        onClick={() => {
                          const nextBank = !paymentMethods.bankTransfer;
                          if (
                            !nextBank &&
                            !paymentMethods.paystack &&
                            !paymentMethods.payOnArrival
                          ) {
                            setPaymentMethodNotice(tr('Keep at least one payment method enabled.', 'أبقِ طريقة دفع واحدة على الأقل مفعّلة.'));
                            setTimeout(() => setPaymentMethodNotice(null), 3000);
                            return;
                          }
                          setPaymentMethodNotice(null);
                          onUpdateSettings({
                            ...settings,
                            paymentMethods: {
                              ...paymentMethods,
                              bankTransfer: nextBank,
                            },
                          });
                        }}
                        className={`min-h-[34px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                          paymentMethods.bankTransfer
                            ? 'bg-emerald-600 text-white'
                            : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        {paymentMethods.bankTransfer ? tr('Enabled', 'مفعّل') : tr('Disabled', 'معطّل')}
                      </button>
                    </div>

                    {paymentMethods.bankTransfer && (
                      <div>
                        <label
                          htmlFor="owner-bank-details"
                          className="block text-[11px] font-medium text-stone-500 mb-1"
                        >
                          {tr('Bank Account Details Shown to Clients', 'بيانات الحساب البنكي المعروضة للعملاء')}
                        </label>
                        <input
                          id="owner-bank-details"
                          type="text"
                          value={paymentMethods.bankAccountDetails}
                          onChange={(e) =>
                            onUpdateSettings({
                              ...settings,
                              paymentMethods: {
                                ...paymentMethods,
                                bankAccountDetails: e.target.value,
                              },
                            })
                          }
                          placeholder={tr(
                            'e.g. Smartcuts Barbershop · Al Rajhi Bank · SA03 8000 0000 6080 1016 7519',
                            'مثال: حلاق قصات الشعر الأنيقة · مصرف الراجحي · SA03 8000 0000 6080 1016 7519'
                          )}
                          className="w-full min-h-[40px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Home Service Requests Config */}
              <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                      <Home className="w-4 h-4 text-amber-600" />
                      <span>{tr('Home Service Requests', 'طلبات الخدمة المنزلية')}</span>
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {tr(
                        'Allow clients to request mobile barbing at their home or office',
                        'اسمح للعملاء بطلب حلاق منزلي في المنزل أو المكتب'
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={featureFlags.homeService}
                    onClick={() => handleToggleFeature('homeService')}
                    className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      featureFlags.homeService
                        ? 'bg-emerald-600 text-white'
                        : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    {featureFlags.homeService ? tr('Enabled', 'مفعّل') : tr('Disabled', 'معطّل')}
                  </button>
                </div>

                {featureFlags.homeService && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-stone-500 mb-1">
                        {tr(`Home Call-Out Fee (${BRAND.currencySymbol.trim()})`, `رسوم الزيارة المنزلية (${BRAND.currencySymbol.trim()})`)}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={settings.homeServiceFee ?? BRAND.homeService.fee}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            homeServiceFee: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full min-h-[40px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-stone-500 mb-1">
                        {tr('Covered Zones', 'الأحياء المغطاة')}
                      </label>
                      <input
                        type="text"
                        value={settings.homeServiceZones ?? (isAr ? BRAND.homeService.zonesAr : BRAND.homeService.zones)}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            homeServiceZones: e.target.value,
                          })
                        }
                        className="w-full min-h-[40px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 mb-2">
                  {tr('App Theme Gradient Presets', 'تدرجات ألوان التطبيق')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    [tr('Amber Gold', 'الذهبي الكهرماني'), 'linear-gradient(135deg, #f59e0b 0%, #b45309 100%)'],
                    [tr('Emerald Mint', 'الأخضر الزمردي'), 'linear-gradient(135deg, #10b981 0%, #047857 100%)'],
                    [tr('Royal Indigo', 'النيلي الملكي'), 'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)'],
                    [tr('Crimson Rose', 'الوردي القرمزي'), 'linear-gradient(135deg, #f43f5e 0%, #be123c 100%)'],
                    [tr('Midnight Slate', 'الرمادي الليلي'), 'linear-gradient(135deg, #475569 0%, #0f172a 100%)'],
                  ].map(([label, grad]) => (
                    <button
                      key={grad}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, accentColor: grad })}
                      className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm transition-transform active:scale-95 ${
                        (settings.accentColor || BRAND.colors.accent) === grad
                          ? 'ring-2 ring-offset-2 ring-stone-900 dark:ring-stone-100'
                          : 'opacity-85 hover:opacity-100'
                      }`}
                      style={{ background: grad }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
          )}

          {(hoursSectionFilter === 'all' || hoursSectionFilter === 'connect') && (
          <section
            data-testid="owner-connect-links-card"
            className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4 lg:col-span-2"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Globe className="w-5 h-5 text-amber-600" />
                <span>{tr('Social Media, Google Reviews & Contact Links', 'وسائل التواصل وتقييمات جوجل وروابط الاتصال')}</span>
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                {tr(
                  'Shown in your Riyadh footer, Explore showcase, and Help & Connect hub so clients can follow your work, leave Google reviews, call, or message on WhatsApp.',
                  'تظهر في التذييل وصفحة الاستكشاف ومركز الدعم والتواصل ليتمكن العملاء من متابعة أعمالكم، ترك تقييم على جوجل، الاتصال أو المراسلة عبر واتساب.'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1">
                  {tr('Instagram Profile URL', 'رابط حساب إنستغرام')}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  placeholder="https://www.instagram.com/smartcuts.riyadh"
                  value={settings.connectLinks?.instagramUrl ?? BRAND.social.instagramUrl}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      connectLinks: {
                        ...settings.connectLinks,
                        instagramUrl: e.target.value,
                      },
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1">
                  {tr('TikTok Profile URL', 'رابط حساب تيك توك')}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  placeholder="https://www.tiktok.com/@smartcuts.riyadh"
                  value={settings.connectLinks?.tiktokUrl ?? BRAND.social.tiktokUrl}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      connectLinks: {
                        ...settings.connectLinks,
                        tiktokUrl: e.target.value,
                      },
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1">
                  {tr('Google My Business Reviews URL', 'رابط تقييمات جوجل ماب')}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  placeholder="https://maps.app.goo.gl/..."
                  value={settings.connectLinks?.googleBusinessUrl ?? BRAND.social.googleBusinessUrl}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      connectLinks: {
                        ...settings.connectLinks,
                        googleBusinessUrl: e.target.value,
                      },
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1">
                  {tr('Official Website URL', 'رابط الموقع الرسمي')}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  placeholder="https://www.fresha.com"
                  value={settings.connectLinks?.websiteUrl ?? BRAND.social.websiteUrl}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      connectLinks: {
                        ...settings.connectLinks,
                        websiteUrl: e.target.value,
                      },
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1 flex items-center gap-1">
                  <Phone className="w-3 h-3 text-emerald-500" />
                  <span>{tr('Shop Phone Number (Call)', 'رقم هاتف الاتصال المباشر')}</span>
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  placeholder="+966 58 284 0145"
                  value={settings.connectLinks?.phoneNumber ?? BRAND.social.phoneNumber}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      connectLinks: {
                        ...settings.connectLinks,
                        phoneNumber: e.target.value,
                      },
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-500 mb-1 flex items-center gap-1">
                  <MessageCircle className="w-3 h-3 text-emerald-500" />
                  <span>{tr('WhatsApp Number (Riyadh)', 'رقم الواتساب (الرياض)')}</span>
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  placeholder="+966582840145"
                  value={settings.connectLinks?.whatsappNumber ?? BRAND.social.whatsappNumber}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      connectLinks: {
                        ...settings.connectLinks,
                        whatsappNumber: e.target.value,
                      },
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                />
              </div>
            </div>
          </section>
          )}

          {(hoursSectionFilter === 'all' || hoursSectionFilter === 'schedule') && (
          <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
              {tr('Block Off Days', 'حظر أيام محددة')}
            </h2>
            <form onSubmit={handleBlockDate} className="flex gap-2">
              <input
                type="date"
                aria-label="Date to block"
                value={blockDateInput}
                onChange={(e) => setBlockDateInput(e.target.value)}
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-white"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                {tr('Block Day', 'حظر اليوم')}
              </button>
            </form>

            <div className="space-y-2">
              {settings.blockedDates.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-stone-400">{tr('No blocked dates.', 'لا توجد أيام محظورة.')}</p>
              ) : (
                settings.blockedDates.map((d) => (
                  <div
                    key={d}
                    className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800"
                  >
                    <span className="text-sm font-medium tabular-nums flex items-center gap-2">
                      <CalendarX className="w-4 h-4 text-red-500" />
                      {d}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUnblockDate(d)}
                      className="text-xs font-semibold text-stone-600 dark:text-stone-400 hover:text-stone-900 min-h-[44px] px-2"
                    >
                      {tr('Unblock', 'إلغاء الحظر')}
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
          )}

          {(hoursSectionFilter === 'all' || hoursSectionFilter === 'schedule') && (
          <HolidayDates
            holidayDates={settings.holidayDates}
            accentColor={settings.accentColor}
            onChange={(holidayDates) => onUpdateSettings({ ...settings, holidayDates })}
          />
          )}

          {(hoursSectionFilter === 'all' || hoursSectionFilter === 'security') && (
          <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                {tr('Owner Admins, Security PIN & Tester Passcodes', 'المدراء المعتمدون ورمز الحماية ورموز المعاينة')}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                {tr(
                  'Manage authorized admin emails, update your owner security PIN, or issue revocable passcodes for clients testing the dashboard.',
                  'أدر عناوين بريد المدراء المعتمدين، حدّث رمز حماية المالك، أو أنشئ رموز معاينة قابلة للإلغاء للعملاء.'
                )}
              </p>
            </div>

            {isTesterSession ? (
              <div
                data-testid="tester-security-locked-notice"
                className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-start gap-3"
              >
                <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-bold text-stone-900 dark:text-stone-100">
                    {tr('Owner Security Controls Locked in Tester Preview', 'إعدادات أمان المالك مقفلة في وضع المعاينة')}
                  </p>
                  <p className="text-stone-600 dark:text-stone-300">
                    {tr(
                      'Only the primary shop owner can view or modify authorized admin emails, the owner security PIN, or client tester passcodes.',
                      'يمكن للمالك الرئيسي فقط عرض أو تعديل بريد المدراء المعتمدين أو رمز الحماية أو رموز المعاينة للعملاء.'
                    )}
                  </p>
                </div>
              </div>
            ) : (
              <>
            {/* Admin Email Access Manager */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                {tr(
                  `Authorized Admin Emails (${(settings.adminEmails || [BRAND.ownerEmail]).length})`,
                  `بريد المدراء المعتمدين (${(settings.adminEmails || [BRAND.ownerEmail]).length})`
                )}
              </p>
              <div className="space-y-1.5">
                {(settings.adminEmails || [BRAND.ownerEmail]).map((adminEmail) => {
                  const isPrimary =
                    adminEmail.trim().toLowerCase() === BRAND.ownerEmail.trim().toLowerCase();
                  return (
                    <div
                      key={adminEmail}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <UserCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="text-xs sm:text-sm font-medium text-stone-900 dark:text-stone-100 truncate" dir="ltr">
                          {adminEmail}
                        </span>
                      </div>
                      {isPrimary ? (
                        <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                          {tr('Primary Owner', 'المالك الرئيسي')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Remove admin ${adminEmail}`}
                          onClick={() => {
                            const remaining = (settings.adminEmails || [BRAND.ownerEmail]).filter(
                              (e) => e.toLowerCase() !== adminEmail.toLowerCase()
                            );
                            onUpdateSettings({ ...settings, adminEmails: remaining });
                            setAdminEmailNotice(tr(`Removed ${adminEmail} from admins.`, `تمت إزالة ${adminEmail} من المدراء.`));
                            setTimeout(() => setAdminEmailNotice(null), 3000);
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {tr('Remove', 'إزالة')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newAdminEmail.trim().toLowerCase();
                  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
                    setAdminEmailNotice(tr('Enter a valid email address.', 'أدخل عنوان بريد إلكتروني صحيحاً.'));
                    return;
                  }
                  const current = settings.adminEmails || [BRAND.ownerEmail.toLowerCase()];
                  if (current.some((em) => em.toLowerCase() === clean)) {
                    setAdminEmailNotice(tr('This email already has admin access.', 'هذا البريد يمتلك صلاحية الإدارة بالفعل.'));
                    return;
                  }
                  onUpdateSettings({ ...settings, adminEmails: [...current, clean] });
                  setNewAdminEmail('');
                  setAdminEmailNotice(tr(`Added ${clean} as admin.`, `تمت إضافة ${clean} كمدير.`));
                  setTimeout(() => setAdminEmailNotice(null), 3000);
                }}
                className="flex flex-col sm:flex-row gap-2 pt-1"
              >
                <input
                  type="email"
                  dir="ltr"
                  aria-label="New admin email address"
                  placeholder={tr('Add admin email (e.g. manager@smartcuts.sa)', 'إضافة بريد مدير (مثال: manager@smartcuts.sa)')}
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold text-white shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ background: settings.accentColor || BRAND.colors.accent }}
                >
                  <Plus className="w-4 h-4" />
                  {tr('Add Admin', 'إضافة مدير')}
                </button>
              </form>
              {adminEmailNotice && (
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {adminEmailNotice}
                </p>
              )}
            </div>

            <div className="pt-4 border-t border-stone-100 dark:border-stone-800 space-y-2.5">
              <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                {tr('Security PIN', 'رمز الحماية (PIN)')}
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (newOwnerPin.trim().length < 4) return;
                  onUpdateSettings({ ...settings, ownerPin: newOwnerPin.trim() });
                  setNewOwnerPin('');
                  setPinSavedNotice(tr('Security PIN updated.', 'تم تحديث رمز الحماية.'));
                  setTimeout(() => setPinSavedNotice(null), 3000);
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="password"
                  inputMode="numeric"
                  minLength={4}
                  aria-label="New owner security PIN"
                  placeholder={tr('Enter new PIN (min 4 digits)', 'أدخل رمزاً جديداً (4 أرقام على الأقل)')}
                  value={newOwnerPin}
                  onChange={(e) => setNewOwnerPin(e.target.value)}
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm tabular-nums"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-white shrink-0 cursor-pointer"
                  style={{ background: settings.accentColor || BRAND.colors.accent }}
                >
                  {tr('Update PIN', 'تحديث الرمز')}
                </button>
              </form>
              {pinSavedNotice && (
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {pinSavedNotice}
                </p>
              )}
            </div>

            {/* Client & Tester Passcodes Manager */}
            <div
              data-testid="tester-passcodes-manager"
              className="pt-4 border-t border-stone-100 dark:border-stone-800 space-y-3.5"
            >
              <div>
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-500" />
                  <p className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100">
                    {tr(
                      `Client & Tester Passcodes (${(settings.testerPasscodes || []).length})`,
                      `رموز معاينة العملاء والمختبرين (${(settings.testerPasscodes || []).length})`
                    )}
                  </p>
                </div>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  {tr(
                    'Generate an individual passcode per client or reviewer. Clients can enter the Admin Preview without your email, password, or PIN, and you can pause or revoke access anytime.',
                    'أنشئ رمزاً خاصاً لكل عميل أو مراجع لتجربة لوحة الإدارة دون استخدام بريدك أو كلمة مرورك أو رمز PIN، مع إمكانية الإيقاف أو الإلغاء في أي وقت.'
                  )}
                </p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const cleanLabel = testerPasscodeLabel.trim();
                  if (!cleanLabel) {
                    setTesterPasscodeNotice(
                      tr(
                        'Enter a client or reviewer name (e.g. Acme Client Review).',
                        'أدخل اسم العميل أو المراجع (مثال: مراجعة عميل الرياض).'
                      )
                    );
                    return;
                  }
                  setTesterCreating(true);
                  setTesterPasscodeNotice(null);
                  try {
                    const daysNum = Number(testerPasscodeExpiryDays);
                    const { record, plaintextCode } = await createTesterPasscodeRecord({
                      label: cleanLabel,
                      expiresInDays: Number.isFinite(daysNum) && daysNum > 0 ? daysNum : null,
                    });
                    const nextPasscodes = [record, ...(settings.testerPasscodes || [])];
                    onUpdateSettings({ ...settings, testerPasscodes: nextPasscodes });
                    setGeneratedPasscodeReveal({
                      id: record.id,
                      label: record.label,
                      plaintextCode,
                      expiresAt: record.expiresAt,
                    });
                    setTesterPasscodeLabel('');
                    setTesterCopiedState(null);
                  } finally {
                    setTesterCreating(false);
                  }
                }}
                className="space-y-2"
              >
                <input
                  type="text"
                  data-testid="tester-passcode-label-input"
                  aria-label={tr('Client or tester label', 'اسم العميل أو المختبر')}
                  placeholder={tr('Client label (e.g. Acme Review)', 'اسم العميل (مثال: مراجعة عميل)')}
                  value={testerPasscodeLabel}
                  onChange={(e) => setTesterPasscodeLabel(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                />
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label={tr('Passcode expiration', 'صلاحية الرمز')}
                    data-testid="tester-passcode-expiry-select"
                    value={testerPasscodeExpiryDays}
                    onChange={(e) => setTesterPasscodeExpiryDays(e.target.value)}
                    className="flex-1 min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs sm:text-sm text-stone-800 dark:text-stone-200"
                  >
                    <option value="1">{tr('Expires in 24h', 'صالح لـ 24 ساعة')}</option>
                    <option value="7">{tr('Expires in 7 days', 'صالح لـ 7 أيام')}</option>
                    <option value="30">{tr('Expires in 30 days', 'صالح لـ 30 يوماً')}</option>
                    <option value="0">{tr('No expiration', 'بدون انتهاء')}</option>
                  </select>
                  <button
                    type="submit"
                    data-testid="generate-tester-passcode-btn"
                    disabled={testerCreating}
                    className="min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold text-white shrink-0 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    style={{ background: settings.accentColor || BRAND.colors.accent }}
                  >
                    <Plus className="w-4 h-4" />
                    <span>{tr('Generate Passcode', 'إنشاء رمز')}</span>
                  </button>
                </div>
              </form>

              {generatedPasscodeReveal && (
                <div
                  data-testid="generated-passcode-banner"
                  className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        {tr('Passcode Ready for', 'تم إنشاء رمز المعاينة لـ')}{' '}
                        {generatedPasscodeReveal.label}
                      </p>
                      <p className="text-[11px] text-stone-600 dark:text-stone-300 mt-0.5">
                        {tr(
                          'Copy and share this code now—only a salted hash is saved, so it will not be shown in full again.',
                          'انسخ هذا الرمز وشاركه الآن — يُحفظ الرمز مشفراً فقط ولن يظهر كاملاً مرة أخرى.'
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={tr('Dismiss passcode reveal', 'إغلاق')}
                      onClick={() => setGeneratedPasscodeReveal(null)}
                      className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 p-1 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <code
                      data-testid="generated-passcode-value"
                      dir="ltr"
                      className="px-3.5 py-2 rounded-lg bg-white dark:bg-stone-950 border border-emerald-500/30 font-mono text-sm sm:text-base font-bold tracking-wider whitespace-nowrap shrink-0 text-stone-900 dark:text-stone-100 select-all"
                    >
                      {generatedPasscodeReveal.plaintextCode}
                    </code>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="copy-generated-passcode-btn"
                        onClick={() => {
                          if (navigator.clipboard?.writeText) {
                            void navigator.clipboard
                              .writeText(generatedPasscodeReveal.plaintextCode)
                              .catch(() => {});
                          }
                          setTesterCopiedState('code');
                          setTimeout(() => setTesterCopiedState(null), 2500);
                        }}
                        className="min-h-[36px] px-3 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {testerCopiedState === 'code' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {testerCopiedState === 'code'
                            ? tr('Copied!', 'تم النسخ!')
                            : tr('Copy Code', 'نسخ الرمز')}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-testid="copy-tester-invite-btn"
                        onClick={() => {
                          const inviteUrl =
                            typeof window !== 'undefined'
                              ? `${window.location.origin}/?tester=1`
                              : '/?tester=1';
                          const text = buildTesterInviteText({
                            shopName,
                            label: generatedPasscodeReveal.label,
                            plaintextCode: generatedPasscodeReveal.plaintextCode,
                            inviteUrl,
                            expiresAt: generatedPasscodeReveal.expiresAt,
                          });
                          if (navigator.clipboard?.writeText) {
                            void navigator.clipboard.writeText(text).catch(() => {});
                          }
                          setTesterCopiedState('invite');
                          setTimeout(() => setTesterCopiedState(null), 2500);
                        }}
                        className="min-h-[36px] px-3 rounded-lg text-xs font-semibold border border-emerald-600/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/15 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {testerCopiedState === 'invite' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {testerCopiedState === 'invite'
                            ? tr('Invite Copied!', 'تم نسخ الدعوة!')
                            : tr('Copy Invite & Link', 'نسخ الدعوة والرابط')}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {testerPasscodeNotice && (
                <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                  {testerPasscodeNotice}
                </p>
              )}

              {(settings.testerPasscodes || []).length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {tr(
                    'No client tester passcodes yet. Create one above to share preview access safely.',
                    'لا توجد رموز معاينة للعملاء حتى الآن. أنشئ رمزاً أعلاه لمشاركة المعاينة بأمان.'
                  )}
                </p>
              ) : (
                <div data-testid="tester-passcodes-list" className="space-y-2">
                  {(settings.testerPasscodes || []).map((item) => {
                    const status = getTesterPasscodeStatus(item);
                    const badgeClass =
                      status === 'active'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : status === 'paused'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
                    const statusLabel =
                      status === 'active'
                        ? tr('Active', 'نشط')
                        : status === 'paused'
                        ? tr('Paused', 'متوقف مؤقتاً')
                        : status === 'expired'
                        ? tr('Expired', 'منتهي')
                        : tr('Revoked', 'ملغى');

                    return (
                      <div
                        key={item.id}
                        data-testid="tester-passcode-row"
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                              {item.label}
                            </span>
                            <code
                              dir="ltr"
                              className="text-[11px] font-mono px-2 py-0.5 rounded bg-stone-200/70 dark:bg-stone-800 text-stone-700 dark:text-stone-300"
                            >
                              {item.codeHint}
                            </code>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeClass}`}>
                              {statusLabel}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400">
                            {tr('Created', 'أُنشئ')}: {new Date(item.createdAt).toLocaleDateString()}
                            {item.expiresAt
                              ? ` · ${tr('Expires', 'ينتهي')}: ${new Date(item.expiresAt).toLocaleDateString()}`
                              : ` · ${tr('No expiry', 'بدون انتهاء')}`}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {status !== 'revoked' && status !== 'expired' && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = toggleTesterPasscodeActive(
                                  settings.testerPasscodes,
                                  item.id
                                );
                                onUpdateSettings({ ...settings, testerPasscodes: next });
                              }}
                              className="min-h-[32px] px-2.5 rounded-lg text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              {item.active ? (
                                <>
                                  <Pause className="w-3 h-3" />
                                  <span>{tr('Pause', 'إيقاف')}</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3" />
                                  <span>{tr('Resume', 'استئناف')}</span>
                                </>
                              )}
                            </button>
                          )}

                          {status !== 'revoked' ? (
                            <button
                              type="button"
                              data-testid="revoke-tester-passcode-btn"
                              onClick={() => {
                                const next = revokeTesterPasscode(settings.testerPasscodes, item.id);
                                onUpdateSettings({ ...settings, testerPasscodes: next });
                                setTesterPasscodeNotice(
                                  tr(`Revoked passcode for ${item.label}.`, `تم إلغاء رمز المعاينة لـ ${item.label}.`)
                                );
                                setTimeout(() => setTesterPasscodeNotice(null), 3000);
                              }}
                              className="min-h-[32px] px-2.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>{tr('Revoke', 'إلغاء')}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                const next = deleteTesterPasscode(settings.testerPasscodes, item.id);
                                onUpdateSettings({ ...settings, testerPasscodes: next });
                              }}
                              className="min-h-[32px] px-2.5 rounded-lg text-xs font-semibold text-stone-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{tr('Remove', 'حذف')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
              </>
            )}
          </section>
          )}
        </div>
      )}

      {/* TAB 5: SMART REMINDERS & ATTENDANCE AUTOMATION */}
      {activeTab === 'reminders' && (
        <OwnerRemindersCenter
          reminders={reminders}
          notificationLogs={notificationLogs}
          bookings={bookings}
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          onMarkReminderSent={onMarkReminderSent}
          onBatchMarkRemindersSent={onBatchMarkRemindersSent}
          onNotificationLogsSynced={onNotificationLogsSynced}
        />
      )}

      {/* TAB 10: DATA & ACCOUNT GOVERNANCE */}
      {activeTab === 'data' && (
        <OwnerDataAccount
          bookings={bookings}
          members={members}
          waitlist={waitlist}
          queueEntries={queueEntries}
          chatMessages={chatMessages}
          reminders={reminders}
          settings={settings}
          monthlySummaries={monthlySummaries}
          activityLogs={activityLogs}
          notificationLogs={notificationLogs}
          soundConfig={resolvedSoundConfig}
          softDeleteBackup={softDeleteBackup}
          accentStyle={settings.accentColor || BRAND.colors.accent}
          isTesterSession={isTesterSession}
          testerLabel={testerLabel}
          onUpdateSoundConfig={handleSoundConfigChange}
          onTestSoundAlert={
            onTestSoundAlert ||
            (() => ({ soundPlayed: false, vibrated: false }))
          }
          onOpenNotificationBoard={() => setShowOwnerNotifications(true)}
          onLogActivity={onLogActivity || (() => {})}
          onRefreshAppData={onRefreshAppData || (async () => {})}
          onArchiveBookings={onArchiveBookings || (async () => {})}
          onAnonymizeCustomer={
            onAnonymizeCustomer || (async () => ({ anonRefCode: 'ANON-USER' }))
          }
          onSoftResetAccount={onSoftResetAccount || (async () => {})}
          onRestoreSoftReset={onRestoreSoftReset || (async () => {})}
          onPurgeSoftReset={onPurgeSoftReset || (async () => {})}
        />
      )}

      {/* Walk-in Booking Modal */}
      {showWalkInModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                {tr('Add Walk-In Customer', 'إضافة عميل حضوري (بدون موعد)')}
              </h3>
              <button
                type="button"
                aria-label={tr('Close modal', 'إغلاق')}
                onClick={() => setShowWalkInModal(false)}
                className="text-stone-400 hover:text-stone-600 p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateWalkIn} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  {tr('Customer Name', 'اسم العميل')}
                </label>
                <input
                  type="text"
                  required
                  placeholder={tr('e.g. Abdullah Al-Harbi', 'مثال: عبدالله الحربي')}
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  {tr('Phone Number (Optional)', 'رقم الجوال (اختياري)')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  placeholder="+966 50 000 0000"
                  value={walkInPhone}
                  onChange={(e) => setWalkInPhone(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    {tr('Service', 'الخدمة')}
                  </label>
                  <select
                    value={walkInServiceId}
                    onChange={(e) => setWalkInServiceId(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs"
                  >
                    {settings.services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {localizeService(s.id, s.name, s.description).name} ({BRAND.currencySymbol}{s.price.toLocaleString()})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    {tr('Barber', 'الحلاق')}
                  </label>
                  <select
                    value={walkInBarberId}
                    onChange={(e) => setWalkInBarberId(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs"
                  >
                    {settings.staff.map((m) => (
                      <option key={m.id} value={m.id}>
                        {localizeStaff(m.id, m.name, m.role, m.specialty).name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  {tr(`Time Slot (${filterDate})`, `وقت الموعد (${filterDate})`)}
                </label>
                <input
                  type="time"
                  value={walkInTime}
                  onChange={(e) => setWalkInTime(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl font-semibold text-xs text-white"
                  style={{ background: settings.accentColor || BRAND.colors.accent }}
                >
                  {tr('Save Walk-In Booking', 'حفظ الحجز الحضوري')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowWalkInModal(false)}
                  className="min-h-[44px] px-4 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700"
                >
                  {tr('Cancel', 'إلغاء')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barber <-> Customer Chat Modal */}
      {chatBookingId && activeChatBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <span>{tr(`Chat with ${activeChatBooking.customerName}`, `محادثة مع ${activeChatBooking.customerName}`)}</span>
                  <span className="text-xs font-mono text-stone-400">({activeChatBooking.code})</span>
                </h3>
                <p className="text-xs text-stone-500">
                  {activeChatBooking.serviceName} · {tr('Barber:', 'الحلاق:')} {activeChatBooking.barberName}
                </p>
              </div>
              <button
                type="button"
                aria-label={tr('Close chat', 'إغلاق المحادثة')}
                onClick={() => setChatBookingId(null)}
                className="text-stone-400 hover:text-stone-600 p-1"
              >
                ✕
              </button>
            </div>

            <BookingChat
              bookingId={activeChatBooking.id}
              bookingCode={activeChatBooking.code}
              customerName={activeChatBooking.customerName}
              barberName={activeChatBooking.barberName}
              senderRole="barber"
              senderDisplayName={`${activeChatBooking.barberName} (${tr('Barber', 'الحلاق')})`}
              messages={chatMessages}
              onSendMessage={(msg) => onSendMessage?.(msg)}
              onMarkRead={onMarkMessagesRead}
              accentColor={settings.accentColor}
            />
          </div>
        </div>
      )}

      {/* Booking QR Check-In Pass Generator Modal */}
      {qrBookingId && activeQrBooking && (
        <div
          data-testid="owner-qr-pass-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div className="w-full max-w-sm bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-2xl text-center space-y-4">
            <div className="flex items-start justify-between gap-2 text-start">
              <div>
                <h3 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-amber-500" />
                  <span>{tr('Check-In QR Pass', 'بطاقة QR لتسجيل الوصول')}</span>
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {activeQrBooking.customerName} · {activeQrBooking.code}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close QR pass modal"
                onClick={() => setQrBookingId(null)}
                className="text-stone-400 hover:text-stone-600 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-stone-200 inline-flex flex-col items-center gap-2 mx-auto">
              <QRCodeSVG
                value={`SC-CHECKIN:${activeQrBooking.code}`}
                size={188}
                level="M"
              />
              <span className="font-mono text-xs font-bold text-stone-700" dir="ltr">
                SC-CHECKIN:{activeQrBooking.code}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-300 space-y-0.5 tabular-nums">
              <p className="font-semibold text-stone-900 dark:text-stone-100">
                {activeQrBooking.serviceName} ({tr(`${activeQrBooking.durationMinutes} mins`, `${activeQrBooking.durationMinutes} د`)})
              </p>
              <p>
                {tr(
                  `${activeQrBooking.date} at ${activeQrBooking.time} · Barber: ${activeQrBooking.barberName}`,
                  `${activeQrBooking.date} الساعة ${activeQrBooking.time} · الحلاق: ${activeQrBooking.barberName}`
                )}
              </p>
            </div>

            {onCheckInBooking && !activeQrBooking.checkedInAt && activeQrBooking.status === 'confirmed' && (
              <button
                type="button"
                onClick={() => {
                  onCheckInBooking(activeQrBooking.id);
                  setQrBookingId(null);
                }}
                className="w-full min-h-[42px] rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{tr('Mark Checked In Now', 'تأكيد الحضور الآن')}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Owner Staff QR Check-In Scanner Modal */}
      {showQrScanner && (
        <QrCheckInScanner
          bookings={bookings}
          onCheckInBooking={(id) => {
            if (onCheckInBooking) {
              onCheckInBooking(id);
            } else {
              onUpdateBookingStatus(id, 'confirmed');
            }
          }}
          onClose={() => setShowQrScanner(false)}
          accentColor={settings.accentColor}
        />
      )}

      {/* Decline Refund Modal */}
      {declineTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-xl space-y-4">
            <h3 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
              {tr('Decline Refund Request', 'رفض طلب الاسترداد')}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {tr(
                'Provide an optional explanation to the customer (e.g. appointment completed, outside cancellation window).',
                'اكتب سبباً اختيارياً يظهر للعميل (مثال: تم تنفيذ الموعد أو تجاوز مهلة الإلغاء).'
              )}
            </p>
            <textarea
              rows={3}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder={tr('Reason for declining refund...', 'سبب رفض طلب الاسترداد...')}
              className="w-full p-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs text-stone-900 dark:text-stone-100"
            />
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onResolveRefund?.(declineTargetId, 'rejected', declineReason.trim() || undefined);
                  setDeclineTargetId(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl font-semibold text-xs bg-rose-600 text-white"
              >
                {tr('Confirm Decline', 'تأكيد الرفض')}
              </button>
              <button
                type="button"
                onClick={() => setDeclineTargetId(null)}
                className="min-h-[44px] px-4 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700"
              >
                {tr('Cancel', 'إلغاء')}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Customer Cut Formula Note Modal */}
      {noteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleSaveCutNote}
            className="w-full max-w-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-xl space-y-4"
          >
            <div>
              <h3 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                {tr(`Haircut Memory — ${noteTarget.customerName}`, `سجل القصة — ${noteTarget.customerName}`)}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                {noteTarget.customerPhone} · {tr('Saved for future visits & shown on their Member Pass', 'يُحفظ للزيارات القادمة ويظهر في بطاقة العضو')}
              </p>
            </div>
            <textarea
              rows={3}
              value={noteFormulaInput}
              onChange={(e) => setNoteFormulaInput(e.target.value)}
              placeholder={tr(
                'e.g. 0.5 mid skin fade, sharp razor front line, keep #2.5 on top, cool balm finish...',
                'مثال: تدريج منتصف 0.5، تحديد حاد بالموس، رقم 2.5 للأعلى، بلسم مهدئ...'
              )}
              className="w-full p-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm text-stone-900 dark:text-stone-100"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl font-semibold text-xs text-white cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                {tr('Save Cut Formula', 'حفظ تفاصيل القصة')}
              </button>
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                className="min-h-[44px] px-4 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 cursor-pointer"
              >
                {tr('Cancel', 'إلغاء')}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Owner Notification Board Modal */}
      {showOwnerNotifications && (
        <NotificationBoard
          mode="owner"
          notifications={ownerNotifications}
          onMarkRead={(ids) => onMarkNotificationsRead?.(ids)}
          onMarkAllRead={() =>
            onMarkNotificationsRead?.(
              ownerNotifications.filter((n) => !n.readAt).map((n) => n.id)
            )
          }
          onClose={() => setShowOwnerNotifications(false)}
          onSelectBooking={(bookingCode, eventType) => {
            setShowOwnerNotifications(false);
            if (eventType === 'chat_message') {
              const matched = bookings.find((b) => b.code === bookingCode);
              if (matched) {
                setChatBookingId(matched.id);
                return;
              }
            }
            if (eventType === 'refund_requested' || eventType === 'refund_approved' || eventType === 'refund_rejected') {
              handleSelectOwnerTab('refunds');
              return;
            }
            const matched = bookings.find((b) => b.code === bookingCode);
            if (matched) {
              setFilterDate(matched.date);
              setStatusFilter('all');
              setBookingSearchQuery(matched.code);
            }
            handleSelectOwnerTab('bookings');
          }}
        />
      )}
    </div>
  );
}
