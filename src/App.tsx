import { useEffect, useMemo, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import { BRAND } from './brand';
import { auth } from './firebase';
import { useI18n } from './i18n';
import { Header, type AppView } from './components/Header';
import { BottomNavBar } from './components/BottomNavBar';
import { ConnectFooterSection } from './components/ConnectFooterSection';
import { CustomerHomeView } from './components/CustomerHomeView';
import { ExploreView } from './components/ExploreView';
import { HelpConnectView } from './components/HelpConnectView';
import { OfflineIndicator } from './components/PWAInstallPrompt';
import { PWANotificationsBar } from './components/PWANotificationsBar';
import { BookingFlow, type BookingPresetSelection } from './components/BookingFlow';
import { ManageBooking } from './components/ManageBooking';
import { NotificationBoard } from './components/NotificationBoard';
import { OwnerDashboard } from './components/OwnerDashboard';
import { SignUpPage } from './components/SignUpPage';
import type {
  ActivityLogEntry,
  Booking,
  BookingLocation,
  BookingStatus,
  ChatMessage,
  GiftCard,
  MemberProfile,
  MonthlyArchiveSummary,
  NotificationLogEntry,
  OwnerSessionInfo,
  QueueEntry,
  QueueStatus,
  ReminderLog,
  Service,
  ServiceTier,
  ShopSettings,
  SoftDeleteRecoveryRecord,
  SoftDeleteScopeKey,
  SoundNotificationConfig,
  WaitlistEntry,
  WaitlistStatus,
} from './types';
import {
  buildReminderLogs,
  findMatchingWaitlistNotifications,
} from './utils/booking';
import {
  type BatchProgressState,
  type CustomerDirectoryEntry,
  isRecoveryWindowExpired,
} from './utils/dataManagement';
import {
  appendNotificationLogs,
  buildOwnerAlertMessage,
  dispatchBookingAlertFeedback,
  enablePushNotificationsOnDevice,
  filterNotificationsForCustomer,
  filterNotificationsForOwner,
  getUnreadNotificationCount,
  isBookingAlertEvent,
  loadNotificationLogs,
  loadSoundNotificationConfig,
  markNotificationsAsRead,
  saveSoundNotificationConfig,
  subscribeToForegroundPush,
  subscribeToNotificationLogs,
} from './utils/notifications';
import { buildBarberShopJsonLd } from './utils/seo';
import {
  trackBookingCompleted,
  trackScreenNavigation,
} from './utils/analytics';
import {
  appendActivityLog,
  checkInBookingInFirestore,
  createBookingInFirestore,
  createReminderInFirestore,
  executeAnonymizeCustomer,
  executeArchiveOldBookings,
  executePurgeSoftReset,
  executeRestoreSoftReset,
  executeSoftResetAccount,
  getActiveOwnerActorEmail,
  getOwnerSessionInfo,
  getSavedBookingIds,
  getSavedCustomerPhone,
  isOwnerAuthenticated,
  loadActivityLogs,
  loadAllChatMessages,
  loadBookings,
  loadCurrentMember,
  loadKnownMembers,
  loadMonthlySummaries,
  loadPendingReferralCode,
  loadQueue,
  loadReminders,
  loadSettings,
  loadSoftDeleteBackup,
  loadWaitlist,
  markChatMessagesReadInFirestore,
  markReminderSentInFirestore,
  rememberWaitlistId,
  requestRefundInFirestore,
  rescheduleBookingInFirestore,
  resolveRefundInFirestore,
  saveAllChatMessages,
  saveBookings,
  savePendingReferralCode,
  saveQueue,
  saveReminders,
  saveSettings,
  saveSettingsInFirestore,
  saveSoftDeleteBackup,
  saveWaitlist,
  sendChatMessageInFirestore,
  setOwnerAuthenticated,
  subscribeToActivityLogs,
  subscribeToAllChatMessages,
  subscribeToBookings,
  subscribeToMembers,
  subscribeToMonthlySummaries,
  subscribeToQueue,
  subscribeToSettings,
  subscribeToWaitlist,
  updateBookingNotesInFirestore,
  updateBookingRecutCycleInFirestore,
  updateBookingReviewInFirestore,
  updateBookingStatusInFirestore,
  updateBookingTipInFirestore,
  updateQueueStatusInFirestore,
  updateWaitlistEntryInFirestore,
  upsertQueueEntryInFirestore,
  upsertWaitlistEntryInFirestore,
} from './utils/storage';

export default function App() {
  const { tr } = useI18n();
  const [currentMember, setCurrentMember] = useState<MemberProfile | null>(() =>
    loadCurrentMember()
  );
  const [isOwner, setIsOwner] = useState<boolean>(() => isOwnerAuthenticated());
  const [ownerSession, setOwnerSession] = useState<OwnerSessionInfo | null>(() =>
    getOwnerSessionInfo()
  );
  const isTesterSession = ownerSession?.role === 'tester';
  const [activeView, setActiveView] = useState<AppView>(() => {
    const authedOwner = isOwnerAuthenticated();
    const member = loadCurrentMember();
    if (!authedOwner && !member) {
      return 'signup';
    }
    const hash = window.location.hash.replace('#', '');
    if (authedOwner) {
      if (
        hash === 'book' ||
        hash === 'manage' ||
        hash === 'explore' ||
        hash === 'help' ||
        hash === 'owner'
      ) {
        return hash;
      }
      return 'owner';
    }
    if (
      hash === 'home' ||
      hash === 'book' ||
      hash === 'manage' ||
      hash === 'explore' ||
      hash === 'help' ||
      hash === 'profile' ||
      hash === 'signup'
    ) {
      return hash;
    }
    return 'home';
  });
  const [manageCode, setManageCode] = useState<string>('');
  const [pendingManageCode, setPendingManageCode] = useState<string>('');
  const [bookingPreset, setBookingPreset] = useState<BookingPresetSelection | null>(null);
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(() =>
    loadPendingReferralCode()
  );
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('wl_theme');
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  const [bookings, setBookings] = useState<Booking[]>(() => loadBookings());
  const [settings, setSettings] = useState<ShopSettings>(() => loadSettings());
  const [reminders, setReminders] = useState<ReminderLog[]>(() => loadReminders());
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => loadAllChatMessages());
  const [queueEntries, setQueueEntries] = useState<QueueEntry[]>(() => loadQueue());
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>(() => loadWaitlist());
  const [members, setMembers] = useState<MemberProfile[]>(() => loadKnownMembers());
  const [monthlySummaries, setMonthlySummaries] = useState<Record<string, MonthlyArchiveSummary>>(() =>
    loadMonthlySummaries()
  );
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>(() => loadActivityLogs());
  const [softDeleteBackup, setSoftDeleteBackup] = useState<SoftDeleteRecoveryRecord | null>(() =>
    loadSoftDeleteBackup()
  );
  const [notificationLogs, setNotificationLogs] = useState<NotificationLogEntry[]>(() =>
    loadNotificationLogs()
  );
  const [foregroundPushToast, setForegroundPushToast] = useState<{
    title: string;
    body: string;
  } | null>(null);
  const [showCustomerNotifications, setShowCustomerNotifications] = useState(false);
  const [showOwnerPwaBoard, setShowOwnerPwaBoard] = useState(false);
  const [activePwaAlert, setActivePwaAlert] = useState<NotificationLogEntry | null>(null);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const dispatchedNotifIdsRef = useRef<Set<string>>(new Set());

  const soundConfig = useMemo(
    () => loadSoundNotificationConfig(settings.soundNotificationConfig),
    [settings.soundNotificationConfig]
  );

  useEffect(() => {
    const unsubBookings = subscribeToBookings(setBookings);
    const unsubSettings = subscribeToSettings(setSettings);
    const signedIn = Boolean(currentMember) || isOwner;
    const unsubChats = signedIn ? subscribeToAllChatMessages(setChatMessages) : () => {};
    const unsubQueue = signedIn ? subscribeToQueue(setQueueEntries) : () => {};
    const unsubWaitlist = signedIn ? subscribeToWaitlist(setWaitlist) : () => {};
    const unsubMembers = isOwner ? subscribeToMembers(setMembers) : () => {};
    const unsubNotifLogs = isOwner
      ? subscribeToNotificationLogs(setNotificationLogs, { role: 'owner' })
      : currentMember
      ? subscribeToNotificationLogs(setNotificationLogs, {
          role: 'customer',
          member: currentMember,
        })
      : () => {};
    const unsubMonthly = isOwner ? subscribeToMonthlySummaries(setMonthlySummaries) : () => {};
    const unsubActivity = isOwner ? subscribeToActivityLogs(setActivityLogs) : () => {};
    const unsubPush = subscribeToForegroundPush((payload) => {
      setForegroundPushToast(payload);
      setTimeout(() => setForegroundPushToast(null), 6500);
    });
    return () => {
      unsubBookings();
      unsubSettings();
      unsubChats();
      unsubQueue();
      unsubWaitlist();
      unsubMembers();
      unsubNotifLogs();
      unsubMonthly();
      unsubActivity();
      unsubPush();
    };
  }, [currentMember, isOwner]);

  // Automatically clear expired local 7-day soft-delete snapshot if window passed
  useEffect(() => {
    if (softDeleteBackup && isRecoveryWindowExpired(softDeleteBackup.recoverUntil)) {
      saveSoftDeleteBackup(null);
      setSoftDeleteBackup(null);
      if (settings.activeSoftReset) {
        const nextSettings: ShopSettings = { ...settings, activeSoftReset: null };
        setSettings(nextSettings);
        saveSettings(nextSettings);
      }
    }
  }, [softDeleteBackup, settings]);

  useEffect(() => {
    const accent = settings.accentColor || BRAND.colors.accent;
    document.documentElement.style.setProperty('--brand-accent', accent);
  }, [settings.accentColor]);

  // Keep local JSON-LD structured data synchronized with shop settings
  useEffect(() => {
    const scriptEl = document.getElementById('barbershop-jsonld');
    if (!scriptEl) return;
    try {
      const jsonLd = buildBarberShopJsonLd(window.location.origin, settings);
      scriptEl.textContent = JSON.stringify(jsonLd);
    } catch {
      // ignore serialization errors
    }
  }, [settings]);

  // Real-time cross-tab synchronization when operating in local preview mode
  useEffect(() => {
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === 'wl_barber_chats_v2') {
        setChatMessages(loadAllChatMessages());
      } else if (e.key === 'wl_barber_bookings_v2') {
        setBookings(loadBookings());
      } else if (e.key === 'wl_barber_notification_logs_v1') {
        setNotificationLogs(loadNotificationLogs());
      }
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('wl_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Support deep-linking to ?code=SC-XXXX and ?ref=SC-REF-XXXX referral invite links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const ref = params.get('ref');
    if (ref && /^(SC|CB)-REF-/i.test(ref.trim())) {
      const normalizedRef = ref.trim().toUpperCase();
      setPendingReferralCode(normalizedRef);
      savePendingReferralCode(normalizedRef);
    }
    if (code) {
      if (currentMember || isOwner) {
        setManageCode(code);
        setActiveView('manage');
        window.location.hash = 'manage';
      } else {
        setPendingManageCode(code);
      }
    }
  }, [currentMember, isOwner]);

  const navigateTo = (view: AppView) => {
    if (!currentMember && !isOwner) {
      setActiveView('signup');
      window.location.hash = 'signup';
      return;
    }
    if (view === 'owner' && !isOwner) {
      setActiveView('home');
      window.location.hash = 'home';
      return;
    }
    setActiveView(view);
    window.location.hash = view;
  };

  const openBookingWithPreset = (preset?: {
    service?: Service;
    barberId?: string;
    tier?: ServiceTier;
    styleTitle?: string;
    preferredLocation?: BookingLocation;
  }) => {
    if (preset && (preset.service || preset.barberId || preset.tier || preset.styleTitle || preset.preferredLocation)) {
      setBookingPreset({
        id: Date.now(),
        ...preset,
      });
    }
    navigateTo('book');
  };

  const triggerWaitlistCheck = (
    freedDate: string,
    freedBarberId: string,
    nextBookings: Booking[]
  ) => {
    if (settings.reminderConfig?.autoNotifyWaitlist === false) return;
    const matches = findMatchingWaitlistNotifications(
      waitlist,
      freedDate,
      freedBarberId,
      settings.staff,
      settings.openingHours,
      settings.closedDays,
      settings.blockedDates,
      nextBookings,
      BRAND.businessName,
      undefined,
      settings.holidayDates
    );
    if (matches.length === 0) return;

    const matchMap = new Map(matches.map((m) => [m.entry.id, m]));
    const nowIso = new Date().toISOString();

    const nextWaitlist = waitlist.map((entry) => {
      const m = matchMap.get(entry.id);
      if (!m) return entry;
      return {
        ...entry,
        status: 'notified' as WaitlistStatus,
        notifiedSlot: m.openedSlot,
        notifiedAt: nowIso,
        notificationMessage: m.message,
      };
    });
    setWaitlist(nextWaitlist);
    saveWaitlist(nextWaitlist);

    const waitlistLogs: ReminderLog[] = matches.map((m, idx) => ({
      id: `rem-wl-${m.entry.id}-${Date.now()}-${idx}`,
      bookingId: m.entry.id,
      bookingCode: `WL-${m.entry.date.slice(5).replace('-', '')}`,
      customerName: m.entry.customerName,
      customerPhone: m.entry.customerPhone,
      channel:
        m.entry.notifyChannel === 'App'
          ? 'In-App'
          : m.entry.notifyChannel,
      type: 'waitlist_open',
      scheduledFor: nowIso,
      message: m.message,
      sent: false,
      appointmentDate: m.entry.date,
      appointmentTime: m.openedSlot,
      barberName: m.entry.barberName,
      serviceName: m.entry.serviceName,
    }));

    const nextReminders = [...waitlistLogs, ...reminders];
    setReminders(nextReminders);
    saveReminders(nextReminders);

    if (!isTesterSession) {
      for (const m of matches) {
        void updateWaitlistEntryInFirestore(m.entry.id, {
          status: 'notified',
          notifiedSlot: m.openedSlot,
          notifiedAt: nowIso,
          notificationMessage: m.message,
        });
      }
      for (const log of waitlistLogs) {
        void createReminderInFirestore(log);
      }
    }

    const boardEntries: NotificationLogEntry[] = matches.flatMap((m, idx) => [
      {
        id: `nlog-wl-open-cust-${m.entry.id}-${Date.now()}-${idx}`,
        eventType: 'waitlist_notified',
        channel: 'In-App',
        recipientType: 'customer',
        recipientLabel: m.entry.customerName,
        title: 'Waitlist Slot Opened!',
        bookingId: m.entry.id,
        bookingCode: `WL-${m.entry.date.slice(5).replace('-', '')}`,
        customerId: m.entry.memberId,
        customerEmail: m.entry.customerEmail,
        customerPhone: m.entry.customerPhone,
        actorRole: 'system',
        message: m.message,
        status: 'sent',
        createdAt: nowIso,
      },
      {
        id: `nlog-wl-open-owner-${m.entry.id}-${Date.now()}-${idx}`,
        eventType: 'waitlist_notified',
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: settings.reminderConfig?.ownerAlertEmail || BRAND.ownerEmail || 'Shop Owner',
        title: 'Waitlist Auto-Notified',
        bookingId: m.entry.id,
        bookingCode: `WL-${m.entry.date.slice(5).replace('-', '')}`,
        actorRole: 'system',
        message: `Auto-notified waitlisted client ${m.entry.customerName} about open slot ${m.openedSlot} on ${m.entry.date} with ${m.entry.barberName}.`,
        status: 'sent',
        createdAt: nowIso,
      },
    ]);
    void appendNotificationLogs(boardEntries).then(setNotificationLogs);
    const viewerMatch = boardEntries.find((e) =>
      isOwner ? e.recipientType === 'owner' : e.recipientType === 'customer'
    );
    if (viewerMatch) {
      for (const e of boardEntries) dispatchedNotifIdsRef.current.add(e.id);
      const fb = dispatchBookingAlertFeedback({
        eventType: viewerMatch.eventType,
        config: soundConfig,
        browserTitle: `${BRAND.businessName} · ${viewerMatch.title || 'Waitlist Alert'}`,
        browserBody: viewerMatch.message,
        tag: viewerMatch.bookingCode || viewerMatch.id,
      });
      setActivePwaAlert({
        ...viewerMatch,
        soundPlayed: fb.soundPlayed,
        vibrated: fb.vibrated,
        ...(fb.vibrationPattern.length > 0 ? { vibrationPattern: fb.vibrationPattern } : {}),
      });
    }
  };

  const makeNotifId = (prefix: string) =>
    `nlog-${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const ownerRecipientLabel = isTesterSession
    ? ownerSession?.label || 'Tester Preview'
    : settings.reminderConfig?.ownerAlertEmail || BRAND.ownerEmail || 'Shop Owner';

  const emitActionNotifications = (
    entries: NotificationLogEntry[],
    browserTitle?: string,
    browserBody?: string
  ) => {
    if (entries.length === 0) return;

    const viewerRole = isOwner ? 'owner' : 'customer';
    const primaryViewerEntry = entries.find((e) => e.recipientType === viewerRole);
    let enrichedEntries = entries;

    if (primaryViewerEntry && isBookingAlertEvent(primaryViewerEntry.eventType)) {
      const fb = dispatchBookingAlertFeedback({
        eventType: primaryViewerEntry.eventType,
        config: soundConfig,
        browserTitle:
          browserTitle ||
          `${BRAND.businessName} · ${primaryViewerEntry.title || 'Booking Alert'}`,
        browserBody: browserBody || primaryViewerEntry.message,
        tag: primaryViewerEntry.bookingCode || primaryViewerEntry.id,
      });

      enrichedEntries = entries.map((entry) =>
        entry.recipientType === viewerRole
          ? {
              ...entry,
              soundPlayed: fb.soundPlayed,
              vibrated: fb.vibrated,
              ...(fb.vibrationPattern.length > 0
                ? { vibrationPattern: fb.vibrationPattern }
                : {}),
            }
          : entry
      );
      const activeTarget =
        enrichedEntries.find((e) => e.id === primaryViewerEntry.id) || primaryViewerEntry;
      setActivePwaAlert(activeTarget);
    }

    for (const e of enrichedEntries) {
      dispatchedNotifIdsRef.current.add(e.id);
    }
    void appendNotificationLogs(enrichedEntries).then(setNotificationLogs);
  };

  const buildCustomerTargetsForBooking = (booking: Booking) => ({
    recipientLabel: booking.customerName,
    bookingId: booking.id,
    bookingCode: booking.code,
    ...(booking.memberId ? { customerId: booking.memberId } : {}),
    ...(booking.customerEmail ? { customerEmail: booking.customerEmail.toLowerCase() } : {}),
    ...(booking.customerPhone ? { customerPhone: booking.customerPhone } : {}),
  });

  const handleMarkNotificationsRead = (ids: string[]) => {
    if (ids.length === 0) return;
    void markNotificationsAsRead(ids).then(setNotificationLogs);
  };

  const recordOwnerAlert = (
    eventType: 'new_booking' | 'booking_cancelled' | 'refund_requested',
    booking: Booking
  ) => {
    const cfg = settings.reminderConfig;
    const alertsAllowed =
      cfg?.ownerAlertsEnabled !== false &&
      !(eventType === 'new_booking' && cfg?.alertOnNewBooking === false) &&
      !(eventType === 'booking_cancelled' && cfg?.alertOnCancellation === false) &&
      !(eventType === 'refund_requested' && cfg?.alertOnRefundRequest === false);

    const message = buildOwnerAlertMessage(eventType, booking, BRAND.currencySymbol);
    const nowIso = new Date().toISOString();
    const rawEntries: NotificationLogEntry[] = [
      {
        id: makeNotifId(`${eventType}-owner-${booking.id}`),
        eventType,
        channel: 'Push',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title:
          eventType === 'new_booking'
            ? 'New Appointment Booked'
            : eventType === 'booking_cancelled'
            ? 'Booking Cancelled'
            : 'Refund Request Received',
        bookingId: booking.id,
        bookingCode: booking.code,
        actorRole: isOwner ? 'owner' : 'customer',
        message,
        status: alertsAllowed ? 'sent' : 'simulated',
        createdAt: nowIso,
      },
    ];

    if (eventType === 'new_booking') {
      rawEntries.push({
        id: makeNotifId(`new-booking-cust-${booking.id}`),
        eventType: 'new_booking',
        channel: 'In-App',
        recipientType: 'customer',
        ...buildCustomerTargetsForBooking(booking),
        title: 'Booking Completed & Confirmed',
        actorRole: 'customer',
        message: `Your ${booking.serviceName} with ${booking.barberName} on ${booking.date} at ${booking.time} is confirmed (Code: ${booking.code}).`,
        status: 'sent',
        createdAt: nowIso,
      });
    } else if (eventType === 'booking_cancelled') {
      rawEntries.push({
        id: makeNotifId(`cancelled-cust-${booking.id}`),
        eventType: 'booking_cancelled',
        channel: 'In-App',
        recipientType: 'customer',
        ...buildCustomerTargetsForBooking(booking),
        title: 'Booking Cancelled',
        actorRole: isOwner ? 'owner' : 'customer',
        message: `Appointment ${booking.code} (${booking.serviceName} on ${booking.date} at ${booking.time}) has been cancelled.`,
        status: 'sent',
        createdAt: nowIso,
      });
    } else if (eventType === 'refund_requested') {
      rawEntries.push({
        id: makeNotifId(`refund-req-cust-${booking.id}`),
        eventType: 'refund_requested',
        channel: 'In-App',
        recipientType: 'customer',
        ...buildCustomerTargetsForBooking(booking),
        title: 'Refund Request Submitted',
        actorRole: 'customer',
        message: `Refund request for booking ${booking.code} (${BRAND.currencySymbol}${booking.depositAmount.toLocaleString()}) has been sent for shop review.`,
        status: 'sent',
        createdAt: nowIso,
      });
    }

    const viewerRole = isOwner ? 'owner' : 'customer';
    const primaryViewerEntry = rawEntries.find((e) => e.recipientType === viewerRole);
    let finalEntries = rawEntries;

    if (primaryViewerEntry && (isOwner ? alertsAllowed : true)) {
      const fb = dispatchBookingAlertFeedback({
        eventType,
        config: soundConfig,
        browserTitle: `${BRAND.businessName} · ${primaryViewerEntry.title || 'Booking Alert'}`,
        browserBody: primaryViewerEntry.message,
        tag: booking.code || booking.id,
      });
      finalEntries = rawEntries.map((entry) =>
        entry.recipientType === viewerRole
          ? {
              ...entry,
              ...(entry.recipientType === 'owner' && fb.systemShown ? { status: 'sent' as const } : {}),
              soundPlayed: fb.soundPlayed,
              vibrated: fb.vibrated,
              ...(fb.vibrationPattern.length > 0
                ? { vibrationPattern: fb.vibrationPattern }
                : {}),
            }
          : entry
      );
      const activeTarget =
        finalEntries.find((e) => e.id === primaryViewerEntry.id) || primaryViewerEntry;
      setActivePwaAlert(activeTarget);
    }

    for (const e of finalEntries) {
      dispatchedNotifIdsRef.current.add(e.id);
    }
    void appendNotificationLogs(finalEntries).then(setNotificationLogs);
  };

  const handleCreateBooking = (newBooking: Booking) => {
    if (bookings.some((b) => b.id === newBooking.id)) return;
    const bookingWithFlags: Booking = {
      ...newBooking,
      reminder30Sent: newBooking.reminder30Sent ?? false,
      reminder24Sent: newBooking.reminder24Sent ?? false,
    };
    const updatedBookings = [bookingWithFlags, ...bookings];
    setBookings(updatedBookings);
    saveBookings(updatedBookings);

    if (newBooking.giftCardCodeUsed && newBooking.giftCardAmountUsed && newBooking.giftCardAmountUsed > 0) {
      const usedCode = newBooking.giftCardCodeUsed.trim().toUpperCase();
      const updatedCards = (settings.giftCards || []).map((card) =>
        card.code.trim().toUpperCase() === usedCode
          ? {
              ...card,
              remainingBalance: Math.max(0, card.remainingBalance - (newBooking.giftCardAmountUsed || 0)),
            }
          : card
      );
      const nextSettings: ShopSettings = { ...settings, giftCards: updatedCards };
      setSettings(nextSettings);
      saveSettings(nextSettings);
      if (!isTesterSession) {
        void saveSettingsInFirestore(nextSettings);
      }
    }

    const phoneDigits = newBooking.customerPhone.replace(/\D/g, '').slice(-10);
    const matchingWaitlistIds = waitlist
      .filter((w) => {
        if (w.status !== 'notified' && w.status !== 'waiting') return false;
        if (w.date !== newBooking.date) return false;
        if (newBooking.memberId && w.memberId === newBooking.memberId) return true;
        const wDigits = w.customerPhone.replace(/\D/g, '').slice(-10);
        return phoneDigits.length >= 7 && wDigits === phoneDigits;
      })
      .map((w) => w.id);

    if (matchingWaitlistIds.length > 0) {
      const nextWaitlist = waitlist.map((w) =>
        matchingWaitlistIds.includes(w.id) ? { ...w, status: 'booked' as WaitlistStatus } : w
      );
      setWaitlist(nextWaitlist);
      saveWaitlist(nextWaitlist);
      if (!isTesterSession) {
        for (const id of matchingWaitlistIds) {
          void updateWaitlistEntryInFirestore(id, { status: 'booked' });
        }
      }
    }

    const channel = (settings.reminderConfig?.channel ??
      BRAND.reminders.channel) as 'WhatsApp' | 'SMS' | 'Email';
    const newLogs = buildReminderLogs(
      newBooking,
      BRAND.businessName,
      channel,
      settings.reminderTemplates,
      settings.reminderConfig
    );
    const updatedReminders = [...newLogs, ...reminders];
    setReminders(updatedReminders);
    saveReminders(updatedReminders);

    if (!isTesterSession) {
      void createBookingInFirestore(bookingWithFlags, newLogs);
    }
    recordOwnerAlert('new_booking', bookingWithFlags);
    trackBookingCompleted(bookingWithFlags, BRAND.currency);
  };

  const handleUpdateBookingStatus = (bookingId: string, status: BookingStatus) => {
    const target = bookings.find((b) => b.id === bookingId);
    if (!target || target.status === status) return;

    const updated = bookings.map((b) => (b.id === bookingId ? { ...b, status } : b));
    setBookings(updated);
    saveBookings(updated);
    if (!isTesterSession) {
      void updateBookingStatusInFirestore(bookingId, status);
    }

    if (status === 'cancelled') {
      triggerWaitlistCheck(target.date, target.barberId, updated);
      recordOwnerAlert('booking_cancelled', { ...target, status: 'cancelled' });
      return;
    }

    const nowIso = new Date().toISOString();
    if (status === 'completed') {
      emitActionNotifications([
        {
          id: makeNotifId(`completed-owner-${bookingId}`),
          eventType: 'booking_completed',
          channel: 'In-App',
          recipientType: 'owner',
          recipientLabel: ownerRecipientLabel,
          title: 'Appointment Completed',
          bookingId: target.id,
          bookingCode: target.code,
          actorRole: 'owner',
          message: `Marked ${target.customerName}'s ${target.serviceName} (${target.code}) with ${target.barberName} as completed.`,
          status: 'sent',
          createdAt: nowIso,
        },
        {
          id: makeNotifId(`completed-cust-${bookingId}`),
          eventType: 'booking_completed',
          channel: 'In-App',
          recipientType: 'customer',
          ...buildCustomerTargetsForBooking(target),
          title: 'Cut Completed — Thanks for Visiting!',
          actorRole: 'owner',
          message: `Your ${target.serviceName} (${target.code}) with ${target.barberName} is marked completed. You can now rate your cut or add a tip in Manage Booking.`,
          status: 'sent',
          createdAt: nowIso,
        },
      ]);
    } else if (status === 'no-show') {
      emitActionNotifications([
        {
          id: makeNotifId(`noshow-owner-${bookingId}`),
          eventType: 'booking_no_show',
          channel: 'In-App',
          recipientType: 'owner',
          recipientLabel: ownerRecipientLabel,
          title: 'Appointment Marked No-Show',
          bookingId: target.id,
          bookingCode: target.code,
          actorRole: 'owner',
          message: `Marked ${target.customerName} (${target.code}, ${target.date} ${target.time}) as no-show.`,
          status: 'sent',
          createdAt: nowIso,
        },
        {
          id: makeNotifId(`noshow-cust-${bookingId}`),
          eventType: 'booking_no_show',
          channel: 'In-App',
          recipientType: 'customer',
          ...buildCustomerTargetsForBooking(target),
          title: 'Missed Appointment Notice',
          actorRole: 'owner',
          message: `Your ${target.serviceName} appointment (${target.code}) on ${target.date} at ${target.time} was marked as no-show by ${BRAND.businessName}.`,
          status: 'sent',
          createdAt: nowIso,
        },
      ]);
    }
  };

  const handleReschedule = (bookingId: string, newDate: string, newTime: string) => {
    const previous = bookings.find((b) => b.id === bookingId);
    if (!previous || previous.status === 'cancelled') return;
    if (previous.date === newDate && previous.time === newTime) return;

    const updated = bookings.map((b) =>
      b.id === bookingId ? { ...b, date: newDate, time: newTime } : b
    );
    setBookings(updated);
    saveBookings(updated);
    if (!isTesterSession) {
      void rescheduleBookingInFirestore(bookingId, newDate, newTime);
    }
    triggerWaitlistCheck(previous.date, previous.barberId, updated);

    const nowIso = new Date().toISOString();
    emitActionNotifications([
      {
        id: makeNotifId(`resched-owner-${bookingId}`),
        eventType: 'booking_rescheduled',
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title: 'Appointment Rescheduled',
        bookingId: previous.id,
        bookingCode: previous.code,
        actorRole: 'customer',
        message: `${previous.customerName} (${previous.code}) rescheduled ${previous.serviceName} from ${previous.date} ${previous.time} to ${newDate} at ${newTime}.`,
        status: 'sent',
        createdAt: nowIso,
      },
      {
        id: makeNotifId(`resched-cust-${bookingId}`),
        eventType: 'booking_rescheduled',
        channel: 'In-App',
        recipientType: 'customer',
        ...buildCustomerTargetsForBooking(previous),
        title: 'Reschedule Confirmed',
        actorRole: 'customer',
        message: `Your ${previous.serviceName} (${previous.code}) with ${previous.barberName} moved to ${newDate} at ${newTime}.`,
        status: 'sent',
        createdAt: nowIso,
      },
    ]);
  };

  const handleCancel = (bookingId: string) => {
    handleUpdateBookingStatus(bookingId, 'cancelled');
  };

  const handleCheckIn = (bookingId: string) => {
    const target = bookings.find((b) => b.id === bookingId);
    if (!target || target.checkedInAt || target.status === 'cancelled') return;

    const timestamp = new Date().toISOString();
    const updated = bookings.map((b) =>
      b.id === bookingId ? { ...b, checkedInAt: timestamp } : b
    );
    setBookings(updated);
    saveBookings(updated);
    if (!isTesterSession) {
      void checkInBookingInFirestore(bookingId, timestamp);
    }

    emitActionNotifications([
      {
        id: makeNotifId(`checkin-owner-${bookingId}`),
        eventType: 'booking_checked_in',
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title: 'Customer Checked In',
        bookingId: target.id,
        bookingCode: target.code,
        actorRole: isOwner ? 'owner' : 'customer',
        message: `${target.customerName} (${target.code}) checked in for ${target.serviceName} with ${target.barberName}.`,
        status: 'sent',
        createdAt: timestamp,
      },
      {
        id: makeNotifId(`checkin-cust-${bookingId}`),
        eventType: 'booking_checked_in',
        channel: 'In-App',
        recipientType: 'customer',
        ...buildCustomerTargetsForBooking(target),
        title: 'Checked In at Shop',
        actorRole: isOwner ? 'owner' : 'customer',
        message: `You are checked in for ${target.serviceName} (${target.code}). ${target.barberName} has been notified.`,
        status: 'sent',
        createdAt: timestamp,
      },
    ]);
  };

  const handleRequestRefund = (bookingId: string, reason: string, bankDetails: string) => {
    const target = bookings.find((b) => b.id === bookingId);
    if (!target || target.refundStatus === 'requested' || target.refundStatus === 'refunded') {
      return;
    }

    const requestedAt = new Date().toISOString();
    const updated = bookings.map((b) =>
      b.id === bookingId
        ? {
            ...b,
            refundStatus: 'requested' as const,
            refundReason: reason,
            refundBankDetails: bankDetails,
            refundRequestedAt: requestedAt,
          }
        : b
    );
    setBookings(updated);
    saveBookings(updated);
    if (!isTesterSession) {
      void requestRefundInFirestore(bookingId, reason, bankDetails);
    }
    recordOwnerAlert('refund_requested', target);
  };

  const handleResolveRefund = (
    bookingId: string,
    status: 'refunded' | 'rejected',
    adminNote?: string
  ) => {
    const target = bookings.find((b) => b.id === bookingId);
    if (!target || target.refundStatus === status) return;

    const resolvedAt = new Date().toISOString();
    const updated = bookings.map((b) =>
      b.id === bookingId
        ? {
            ...b,
            refundStatus: status,
            refundResolvedAt: resolvedAt,
            ...(adminNote ? { refundAdminNote: adminNote } : {}),
            ...(status === 'refunded' ? { status: 'cancelled' as BookingStatus } : {}),
          }
        : b
    );
    setBookings(updated);
    saveBookings(updated);
    if (!isTesterSession) {
      void resolveRefundInFirestore(bookingId, status, adminNote);
    }
    if (status === 'refunded') {
      triggerWaitlistCheck(target.date, target.barberId, updated);
    }

    const evt = status === 'refunded' ? 'refund_approved' : 'refund_rejected';
    emitActionNotifications([
      {
        id: makeNotifId(`${evt}-owner-${bookingId}`),
        eventType: evt,
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title: status === 'refunded' ? 'Refund Approved' : 'Refund Declined',
        bookingId: target.id,
        bookingCode: target.code,
        actorRole: 'owner',
        message:
          status === 'refunded'
            ? `Approved refund of ${BRAND.currencySymbol}${target.depositAmount.toLocaleString()} for ${target.customerName} (${target.code}).`
            : `Declined refund request for ${target.customerName} (${target.code})${adminNote ? `: ${adminNote}` : '.'}`,
        status: 'sent',
        createdAt: resolvedAt,
      },
      {
        id: makeNotifId(`${evt}-cust-${bookingId}`),
        eventType: evt,
        channel: 'In-App',
        recipientType: 'customer',
        ...buildCustomerTargetsForBooking(target),
        title: status === 'refunded' ? 'Refund Approved' : 'Refund Request Declined',
        actorRole: 'owner',
        message:
          status === 'refunded'
            ? `Your deposit refund of ${BRAND.currencySymbol}${target.depositAmount.toLocaleString()} for ${target.code} was approved (3–5 business days).`
            : `Your refund request for ${target.code} was declined${adminNote ? `: ${adminNote}` : '.'}`,
        status: 'sent',
        createdAt: resolvedAt,
      },
    ]);
  };

  const handleSendMessage = (msg: ChatMessage) => {
    if (chatMessages.some((m) => m.id === msg.id)) return;
    const updated = [...chatMessages, msg];
    setChatMessages(updated);
    saveAllChatMessages(updated);
    if (!isTesterSession) {
      void sendChatMessageInFirestore(msg);
    }

    const target = bookings.find((b) => b.id === msg.bookingId);
    if (target) {
      const preview = msg.text.length > 80 ? `${msg.text.slice(0, 77)}…` : msg.text;
      if (msg.sender === 'customer') {
        emitActionNotifications([
          {
            id: makeNotifId(`chat-owner-${msg.id}`),
            eventType: 'chat_message',
            channel: 'In-App',
            recipientType: 'owner',
            recipientLabel: ownerRecipientLabel,
            title: `Message from ${msg.senderName}`,
            bookingId: target.id,
            bookingCode: target.code,
            actorRole: 'customer',
            message: `${msg.senderName} (${target.code}): "${preview}"`,
            status: 'sent',
            createdAt: msg.createdAt,
          },
        ]);
      } else {
        emitActionNotifications([
          {
            id: makeNotifId(`chat-cust-${msg.id}`),
            eventType: 'chat_message',
            channel: 'In-App',
            recipientType: 'customer',
            ...buildCustomerTargetsForBooking(target),
            title: `Reply from ${msg.senderName}`,
            actorRole: 'owner',
            message: `${msg.senderName} (${target.code}): "${preview}"`,
            status: 'sent',
            createdAt: msg.createdAt,
          },
        ]);
      }
    }
  };

  const handleMarkMessagesRead = (bookingId: string, readerRole: 'customer' | 'barber') => {
    const targetIds = chatMessages
      .filter((m) => m.bookingId === bookingId && m.sender !== readerRole && !m.readAt)
      .map((m) => m.id);
    if (targetIds.length === 0) return;

    const readAt = new Date().toISOString();
    const idSet = new Set(targetIds);
    const updated = chatMessages.map((m) => (idSet.has(m.id) ? { ...m, readAt } : m));
    setChatMessages(updated);
    saveAllChatMessages(updated);
    if (!isTesterSession) {
      void markChatMessagesReadInFirestore(targetIds, readAt);
    }
  };

  const handleUpdateSettings = (nextSettings: ShopSettings) => {
    const safeSettings: ShopSettings = isTesterSession
      ? {
          ...nextSettings,
          adminEmails: settings.adminEmails,
          ownerPin: settings.ownerPin,
          testerPasscodes: settings.testerPasscodes,
        }
      : nextSettings;
    setSettings(safeSettings);
    saveSettings(safeSettings);
    if (!isTesterSession) {
      void saveSettingsInFirestore(safeSettings);
    }
  };

  const handleUpdateSoundConfig = (nextSoundConfig: SoundNotificationConfig) => {
    saveSoundNotificationConfig(nextSoundConfig);
    handleUpdateSettings({
      ...settings,
      soundNotificationConfig: nextSoundConfig,
    });
  };

  const handleTestSoundAlert = (kind: 'alert' | 'complete') => {
    const eventType = kind === 'complete' ? 'booking_completed' : 'test_notification';
    const title =
      kind === 'complete'
        ? 'Complete Booking Sound & Vibration Test'
        : 'Booking Alert Sound & PWA Bar Test';
    const message =
      kind === 'complete'
        ? `Verified 4-note celebratory chime & haptic pulse for completed bookings at ${BRAND.businessName}.`
        : `Verified live PWA notifications bar alert chime for ${BRAND.businessName}.`;

    const fb = dispatchBookingAlertFeedback({
      eventType,
      config: soundConfig,
      browserTitle: `${BRAND.businessName} · ${title}`,
      browserBody: message,
      tag: `test-${kind}`,
    });

    const entry: NotificationLogEntry = {
      id: makeNotifId(`sound-test-${kind}`),
      eventType,
      channel: 'In-App',
      recipientType: isOwner ? 'owner' : 'customer',
      recipientLabel: isOwner ? ownerRecipientLabel : currentMember?.fullName || 'Guest',
      title,
      bookingCode: kind === 'complete' ? 'TEST-COMPLETE' : 'TEST-ALERT',
      actorRole: isOwner ? 'owner' : 'customer',
      message,
      status: 'sent',
      soundPlayed: fb.soundPlayed,
      vibrated: fb.vibrated,
      ...(fb.vibrationPattern.length > 0 ? { vibrationPattern: fb.vibrationPattern } : {}),
      createdAt: new Date().toISOString(),
    };
    dispatchedNotifIdsRef.current.add(entry.id);
    setActivePwaAlert(entry);
    void appendNotificationLogs([entry]).then(setNotificationLogs);
    return { soundPlayed: fb.soundPlayed, vibrated: fb.vibrated };
  };

  const handleEnablePushFromPwaBar = async () => {
    const res = await enablePushNotificationsOnDevice({
      role: isOwner ? 'owner' : 'customer',
      ownerEmail: ownerRecipientLabel,
      customerPhone: currentMember?.phone,
    });
    setPushPermission(res.permission);
  };

  const handleMarkReminderSent = (reminderId: string) => {
    const target = reminders.find((r) => r.id === reminderId);
    if (!target || target.sent) return;
    const sentAt = new Date().toISOString();
    const updated = reminders.map((r) =>
      r.id === reminderId ? { ...r, sent: true, sentAt } : r
    );
    setReminders(updated);
    saveReminders(updated);
    if (!isTesterSession) {
      void markReminderSentInFirestore(reminderId);
    }
  };

  const handleBatchMarkRemindersSent = (reminderIds: string[]) => {
    if (reminderIds.length === 0) return;
    const idSet = new Set(reminderIds);
    const sentAt = new Date().toISOString();
    const updated = reminders.map((r) =>
      idSet.has(r.id) ? { ...r, sent: true, sentAt } : r
    );
    setReminders(updated);
    saveReminders(updated);
    if (!isTesterSession) {
      for (const id of reminderIds) {
        void markReminderSentInFirestore(id);
      }
    }
  };

  const handleJoinWaitlist = (entry: WaitlistEntry) => {
    if (waitlist.some((w) => w.id === entry.id)) return;
    const updated = [entry, ...waitlist];
    setWaitlist(updated);
    saveWaitlist(updated);
    rememberWaitlistId(entry.id);
    if (!isTesterSession) {
      void upsertWaitlistEntryInFirestore(entry);
    }

    emitActionNotifications([
      {
        id: makeNotifId(`wl-join-owner-${entry.id}`),
        eventType: 'waitlist_joined',
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title: 'New Waitlist Request',
        bookingId: entry.id,
        bookingCode: `WL-${entry.date.slice(5).replace('-', '')}`,
        actorRole: 'customer',
        message: `${entry.customerName} joined the waitlist for ${entry.serviceName} (${entry.barberName}) on ${entry.date}.`,
        status: 'sent',
        createdAt: entry.createdAt,
      },
      {
        id: makeNotifId(`wl-join-cust-${entry.id}`),
        eventType: 'waitlist_joined',
        channel: 'In-App',
        recipientType: 'customer',
        recipientLabel: entry.customerName,
        title: 'Added to Waitlist',
        bookingId: entry.id,
        bookingCode: `WL-${entry.date.slice(5).replace('-', '')}`,
        ...(entry.memberId ? { customerId: entry.memberId } : {}),
        ...(entry.customerEmail ? { customerEmail: entry.customerEmail.toLowerCase() } : {}),
        ...(entry.customerPhone ? { customerPhone: entry.customerPhone } : {}),
        actorRole: 'customer',
        message: `You're on the waitlist for ${entry.serviceName} on ${entry.date}. We'll alert you the moment a slot opens.`,
        status: 'sent',
        createdAt: entry.createdAt,
      },
    ]);
  };

  const handleUpdateWaitlistStatus = (
    waitlistId: string,
    status: WaitlistStatus,
    extra?: { notifiedSlot?: string; notificationMessage?: string }
  ) => {
    const target = waitlist.find((w) => w.id === waitlistId);
    if (!target || target.status === status) return;

    const nowIso = new Date().toISOString();
    const updated = waitlist.map((w) =>
      w.id === waitlistId
        ? {
            ...w,
            status,
            ...(status === 'notified'
              ? {
                  notifiedAt: nowIso,
                  ...(extra?.notifiedSlot ? { notifiedSlot: extra.notifiedSlot } : {}),
                  ...(extra?.notificationMessage
                    ? { notificationMessage: extra.notificationMessage }
                    : {}),
                }
              : {}),
          }
        : w
    );
    setWaitlist(updated);
    saveWaitlist(updated);
    if (!isTesterSession) {
      void updateWaitlistEntryInFirestore(waitlistId, {
        status,
        ...(status === 'notified'
          ? {
              notifiedAt: nowIso,
              ...(extra?.notifiedSlot ? { notifiedSlot: extra.notifiedSlot } : {}),
              ...(extra?.notificationMessage
                ? { notificationMessage: extra.notificationMessage }
                : {}),
            }
          : {}),
      });
    }

    if (status === 'notified' && extra?.notificationMessage) {
      const log: ReminderLog = {
        id: `rem-wl-${target.id}-${Date.now()}`,
        bookingId: target.id,
        bookingCode: `WL-${target.date.slice(5).replace('-', '')}`,
        customerName: target.customerName,
        customerPhone: target.customerPhone,
        channel:
          target.notifyChannel === 'App'
            ? 'In-App'
            : target.notifyChannel,
        type: 'waitlist_open',
        scheduledFor: nowIso,
        message: extra.notificationMessage,
        sent: true,
        sentAt: nowIso,
        appointmentDate: target.date,
        appointmentTime: extra.notifiedSlot || '',
        barberName: target.barberName,
        serviceName: target.serviceName,
      };
      const nextReminders = [log, ...reminders];
      setReminders(nextReminders);
      saveReminders(nextReminders);
      if (!isTesterSession) {
        void createReminderInFirestore(log);
      }
    }

    const evt =
      status === 'notified'
        ? 'waitlist_notified'
        : status === 'booked'
        ? 'waitlist_booked'
        : 'waitlist_expired';

    emitActionNotifications([
      {
        id: makeNotifId(`${evt}-owner-${target.id}`),
        eventType: evt,
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title:
          status === 'notified'
            ? 'Waitlist Alert Sent'
            : status === 'booked'
            ? 'Waitlist Converted to Booking'
            : 'Waitlist Entry Dismissed',
        bookingId: target.id,
        bookingCode: `WL-${target.date.slice(5).replace('-', '')}`,
        actorRole: isOwner ? 'owner' : 'customer',
        message: `${target.customerName}'s waitlist request (${target.serviceName}, ${target.date}) updated to ${status}.`,
        status: 'sent',
        createdAt: nowIso,
      },
      {
        id: makeNotifId(`${evt}-cust-${target.id}`),
        eventType: evt,
        channel: 'In-App',
        recipientType: 'customer',
        recipientLabel: target.customerName,
        title:
          status === 'notified'
            ? 'Waitlist Slot Open!'
            : status === 'booked'
            ? 'Waitlist Slot Booked'
            : 'Waitlist Request Closed',
        bookingId: target.id,
        bookingCode: `WL-${target.date.slice(5).replace('-', '')}`,
        ...(target.memberId ? { customerId: target.memberId } : {}),
        ...(target.customerEmail ? { customerEmail: target.customerEmail.toLowerCase() } : {}),
        ...(target.customerPhone ? { customerPhone: target.customerPhone } : {}),
        actorRole: isOwner ? 'owner' : 'customer',
        message:
          extra?.notificationMessage ||
          `Your waitlist status for ${target.serviceName} on ${target.date} is now ${status}.`,
        status: 'sent',
        createdAt: nowIso,
      },
    ]);
  };

  const handleJoinQueue = (entry: QueueEntry) => {
    if (queueEntries.some((q) => q.id === entry.id)) return;
    const updated = [...queueEntries, entry];
    setQueueEntries(updated);
    saveQueue(updated);
    if (!isTesterSession) {
      void upsertQueueEntryInFirestore(entry);
    }

    emitActionNotifications([
      {
        id: makeNotifId(`queue-join-owner-${entry.id}`),
        eventType: 'queue_joined',
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title: 'Walk-In Ticket Issued',
        bookingId: entry.id,
        bookingCode: entry.ticketCode,
        actorRole: isOwner ? 'owner' : 'customer',
        message: `Queue ticket ${entry.ticketCode} issued for ${entry.customerName} (${entry.serviceName}).`,
        status: 'sent',
        createdAt: entry.joinedAt,
      },
      {
        id: makeNotifId(`queue-join-cust-${entry.id}`),
        eventType: 'queue_joined',
        channel: 'In-App',
        recipientType: 'customer',
        recipientLabel: entry.customerName,
        title: `Queue Ticket ${entry.ticketCode}`,
        bookingId: entry.id,
        bookingCode: entry.ticketCode,
        ...(entry.memberId ? { customerId: entry.memberId } : {}),
        ...(entry.customerPhone ? { customerPhone: entry.customerPhone } : {}),
        actorRole: isOwner ? 'owner' : 'customer',
        message: `You joined the express walk-in queue (${entry.ticketCode}) for ${entry.serviceName}. Estimated wait ~${entry.estimatedMinutes} mins.`,
        status: 'sent',
        createdAt: entry.joinedAt,
      },
    ]);
  };

  const handleUpdateQueueStatus = (entryId: string, status: QueueStatus) => {
    const target = queueEntries.find((q) => q.id === entryId);
    if (!target || target.status === status) return;

    const updated = queueEntries.map((q) => (q.id === entryId ? { ...q, status } : q));
    setQueueEntries(updated);
    saveQueue(updated);
    if (!isTesterSession) {
      void updateQueueStatusInFirestore(entryId, status);
    }

    const nowIso = new Date().toISOString();
    const evt =
      status === 'in-chair'
        ? 'queue_called'
        : status === 'completed'
        ? 'queue_completed'
        : 'queue_cancelled';

    emitActionNotifications([
      {
        id: makeNotifId(`${evt}-owner-${entryId}`),
        eventType: evt,
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title:
          status === 'in-chair'
            ? 'Walk-In Called to Chair'
            : status === 'completed'
            ? 'Walk-In Completed'
            : 'Walk-In Removed',
        bookingId: target.id,
        bookingCode: target.ticketCode,
        actorRole: 'owner',
        message: `Queue ticket ${target.ticketCode} (${target.customerName}) updated to ${status}.`,
        status: 'sent',
        createdAt: nowIso,
      },
      {
        id: makeNotifId(`${evt}-cust-${entryId}`),
        eventType: evt,
        channel: 'In-App',
        recipientType: 'customer',
        recipientLabel: target.customerName,
        title:
          status === 'in-chair'
            ? 'Your Chair is Ready!'
            : status === 'completed'
            ? 'Walk-In Visit Completed'
            : 'Queue Ticket Closed',
        bookingId: target.id,
        bookingCode: target.ticketCode,
        ...(target.memberId ? { customerId: target.memberId } : {}),
        ...(target.customerPhone ? { customerPhone: target.customerPhone } : {}),
        actorRole: 'owner',
        message:
          status === 'in-chair'
            ? `Ticket ${target.ticketCode}: ${target.barberName} is ready for you — please step up to the chair!`
            : status === 'completed'
            ? `Ticket ${target.ticketCode} (${target.serviceName}) is complete. Thanks for visiting!`
            : `Queue ticket ${target.ticketCode} has been removed from the queue.`,
        status: 'sent',
        createdAt: nowIso,
      },
    ]);
  };

  const handleSubmitReview = (bookingId: string, rating: number, reviewText: string) => {
    const target = bookings.find((b) => b.id === bookingId);
    if (!target || Boolean(target.rating)) return;

    const reviewedAt = new Date().toISOString();
    const updated = bookings.map((b) =>
      b.id === bookingId ? { ...b, rating, reviewText, reviewedAt } : b
    );
    setBookings(updated);
    saveBookings(updated);
    void updateBookingReviewInFirestore(bookingId, rating, reviewText, reviewedAt);

    emitActionNotifications([
      {
        id: makeNotifId(`review-owner-${bookingId}`),
        eventType: 'review_submitted',
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title: `${rating}★ Customer Review`,
        bookingId: target.id,
        bookingCode: target.code,
        actorRole: 'customer',
        message: `${target.customerName} rated ${target.barberName} ${rating}/5 for ${target.serviceName}: "${reviewText}"`,
        status: 'sent',
        createdAt: reviewedAt,
      },
      {
        id: makeNotifId(`review-cust-${bookingId}`),
        eventType: 'review_submitted',
        channel: 'In-App',
        recipientType: 'customer',
        ...buildCustomerTargetsForBooking(target),
        title: 'Review Published',
        actorRole: 'customer',
        message: `Thank you! Your ${rating}/5 review for ${target.barberName} is live.`,
        status: 'sent',
        createdAt: reviewedAt,
      },
    ]);
  };

  const handleAddBookingTip = (bookingId: string, tipAmount: number) => {
    const target = bookings.find((b) => b.id === bookingId);
    if (!target || tipAmount <= 0 || target.tipAmount === tipAmount) return;

    const updated = bookings.map((b) => (b.id === bookingId ? { ...b, tipAmount } : b));
    setBookings(updated);
    saveBookings(updated);
    void updateBookingTipInFirestore(bookingId, tipAmount);

    const nowIso = new Date().toISOString();
    emitActionNotifications([
      {
        id: makeNotifId(`tip-owner-${bookingId}`),
        eventType: 'tip_added',
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title: 'Barber Tip Received',
        bookingId: target.id,
        bookingCode: target.code,
        actorRole: 'customer',
        message: `${target.customerName} added a ${BRAND.currencySymbol}${tipAmount.toLocaleString()} tip for ${target.barberName} (${target.code}).`,
        status: 'sent',
        createdAt: nowIso,
      },
      {
        id: makeNotifId(`tip-cust-${bookingId}`),
        eventType: 'tip_added',
        channel: 'In-App',
        recipientType: 'customer',
        ...buildCustomerTargetsForBooking(target),
        title: 'Tip Recorded',
        actorRole: 'customer',
        message: `Added ${BRAND.currencySymbol}${tipAmount.toLocaleString()} appreciation tip for ${target.barberName} (${target.code}).`,
        status: 'sent',
        createdAt: nowIso,
      },
    ]);
  };

  const handleSetRecutCycle = (bookingId: string, cycleDays: number) => {
    const target = bookings.find((b) => b.id === bookingId);
    if (!target || target.recutCycleDays === cycleDays) return;

    const updated = bookings.map((b) =>
      b.id === bookingId ? { ...b, recutCycleDays: cycleDays } : b
    );
    setBookings(updated);
    saveBookings(updated);
    void updateBookingRecutCycleInFirestore(bookingId, cycleDays);

    const nowIso = new Date().toISOString();
    emitActionNotifications([
      {
        id: makeNotifId(`cycle-cust-${bookingId}`),
        eventType: 'recut_cycle_updated',
        channel: 'In-App',
        recipientType: 'customer',
        ...buildCustomerTargetsForBooking(target),
        title: 'Fresh-Cut Cycle Saved',
        actorRole: 'customer',
        message: `Trim reminder cadence for ${target.serviceName} (${target.code}) set to every ${cycleDays} days.`,
        status: 'sent',
        createdAt: nowIso,
      },
    ]);
  };

  const handleUpdateBookingNotes = (bookingId: string, customerNotes: string) => {
    const target = bookings.find((b) => b.id === bookingId);
    if (!target || (target.customerNotes || '').trim() === customerNotes.trim()) return;

    const updated = bookings.map((b) =>
      b.id === bookingId ? { ...b, customerNotes } : b
    );
    setBookings(updated);
    saveBookings(updated);
    void updateBookingNotesInFirestore(bookingId, customerNotes);

    const nowIso = new Date().toISOString();
    emitActionNotifications([
      {
        id: makeNotifId(`notes-owner-${bookingId}`),
        eventType: 'notes_updated',
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title: 'Booking Notes Updated',
        bookingId: target.id,
        bookingCode: target.code,
        actorRole: 'customer',
        message: `${target.customerName} updated customer notes on ${target.code}: "${customerNotes.trim()}"`,
        status: 'sent',
        createdAt: nowIso,
      },
      {
        id: makeNotifId(`notes-cust-${bookingId}`),
        eventType: 'notes_updated',
        channel: 'In-App',
        recipientType: 'customer',
        ...buildCustomerTargetsForBooking(target),
        title: 'Appointment Notes Saved',
        actorRole: 'customer',
        message: `Your styling notes for ${target.code} have been shared with ${target.barberName}.`,
        status: 'sent',
        createdAt: nowIso,
      },
    ]);
  };

  const handleIssueGiftCard = (card: GiftCard) => {
    const nextSettings: ShopSettings = {
      ...settings,
      giftCards: [card, ...(settings.giftCards || [])],
    };
    setSettings(nextSettings);
    saveSettings(nextSettings);
    if (!isTesterSession) {
      void saveSettingsInFirestore(nextSettings);
    }

    emitActionNotifications([
      {
        id: makeNotifId(`gift-owner-${card.code}`),
        eventType: 'gift_card_issued',
        channel: 'In-App',
        recipientType: 'owner',
        recipientLabel: ownerRecipientLabel,
        title: 'Gift Card Issued',
        bookingCode: card.code,
        actorRole: isOwner ? 'owner' : 'customer',
        message: `Gift card ${card.code} (${BRAND.currencySymbol}${card.initialBalance.toLocaleString()}) issued for ${card.recipientName} by ${card.senderName}.`,
        status: 'sent',
        createdAt: card.createdAt,
      },
    ]);
  };

  const customerNotifications = useMemo(() => {
    if (isOwner) return [];
    const savedBookingIds = getSavedBookingIds();
    const savedPhone = getSavedCustomerPhone();
    const memberEmailLower = currentMember?.email?.trim().toLowerCase();
    const memberPhoneTail = (currentMember?.phone || savedPhone || '').replace(/\D/g, '').slice(-10);
    const customerBookingCodes = bookings
      .filter((b) => {
        if (savedBookingIds.includes(b.id)) return true;
        if (currentMember?.id && b.memberId === currentMember.id) return true;
        if (memberEmailLower && b.customerEmail?.trim().toLowerCase() === memberEmailLower) return true;
        if (memberPhoneTail.length >= 7) {
          return b.customerPhone.replace(/\D/g, '').slice(-10) === memberPhoneTail;
        }
        return false;
      })
      .map((b) => b.code);

    return filterNotificationsForCustomer(notificationLogs, {
      member: currentMember,
      savedBookingIds,
      savedPhone,
      customerBookingCodes,
    });
  }, [isOwner, notificationLogs, currentMember, bookings]);

  const customerUnreadCount = useMemo(
    () => getUnreadNotificationCount(customerNotifications),
    [customerNotifications]
  );

  const ownerNotifications = useMemo(
    () => (isOwner ? filterNotificationsForOwner(notificationLogs) : []),
    [isOwner, notificationLogs]
  );

  const relevantNotifications = useMemo(
    () => (isOwner ? ownerNotifications : customerNotifications),
    [isOwner, ownerNotifications, customerNotifications]
  );

  const relevantUnreadCount = useMemo(
    () => getUnreadNotificationCount(relevantNotifications),
    [relevantNotifications]
  );

  const recentBookingAlertsCount = useMemo(
    () => relevantNotifications.filter((n) => isBookingAlertEvent(n.eventType)).length,
    [relevantNotifications]
  );

  const isAuthenticated = Boolean(currentMember) || isOwner;

  useEffect(() => {
    seenNotifIdsRef.current = null;
    setActivePwaAlert(null);
  }, [isOwner, currentMember?.id]);

  // Reactively trigger sound + vibration + PWA bar for incoming cross-tab / Firestore booking alerts
  useEffect(() => {
    if (!isAuthenticated) return;
    if (seenNotifIdsRef.current === null) {
      seenNotifIdsRef.current = new Set(relevantNotifications.map((n) => n.id));
      return;
    }

    const newlyArrived: NotificationLogEntry[] = [];
    for (const item of relevantNotifications) {
      if (!seenNotifIdsRef.current.has(item.id)) {
        seenNotifIdsRef.current.add(item.id);
        if (!dispatchedNotifIdsRef.current.has(item.id)) {
          newlyArrived.push(item);
        }
      }
    }

    const newestBookingAlert = newlyArrived.find((n) => isBookingAlertEvent(n.eventType));
    if (newestBookingAlert) {
      const fb = dispatchBookingAlertFeedback({
        eventType: newestBookingAlert.eventType,
        config: soundConfig,
        browserTitle: `${BRAND.businessName} · ${newestBookingAlert.title || 'Booking Alert'}`,
        browserBody: newestBookingAlert.message,
        tag: newestBookingAlert.bookingCode || newestBookingAlert.id,
      });
      setActivePwaAlert({
        ...newestBookingAlert,
        soundPlayed: newestBookingAlert.soundPlayed || fb.soundPlayed,
        vibrated: newestBookingAlert.vibrated || fb.vibrated,
        ...(fb.vibrationPattern.length > 0 ? { vibrationPattern: fb.vibrationPattern } : {}),
      });
    }
  }, [relevantNotifications, isAuthenticated, soundConfig]);

  const visibleView: AppView = !isAuthenticated
    ? 'signup'
    : activeView === 'owner' && !isOwner
    ? 'home'
    : activeView;

  useEffect(() => {
    trackScreenNavigation(visibleView, isOwner);
  }, [visibleView, isOwner]);

  return (
    <div
      className={`min-h-screen flex flex-col bg-transparent text-slate-900 dark:text-slate-100 transition-colors ${
        isAuthenticated ? 'pb-20 md:pb-0' : ''
      }`}
    >
      <OfflineIndicator />
      {foregroundPushToast && (
        <div
          role="status"
          className="fixed bottom-4 end-4 z-50 max-w-sm rounded-2xl bg-stone-900 text-stone-100 border border-amber-500/40 shadow-xl p-4 flex items-start justify-between gap-3"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-amber-400">{foregroundPushToast.title}</p>
            <p className="text-xs text-stone-200 leading-relaxed">{foregroundPushToast.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setForegroundPushToast(null)}
            aria-label={tr('Dismiss notification', 'إغلاق الإشعار')}
            className="text-stone-400 hover:text-white text-xs font-bold px-1.5 py-0.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
      <Header
        activeView={visibleView}
        onNavigate={navigateTo}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        memberName={currentMember?.fullName}
        isOwner={isOwner}
        unreadNotificationCount={customerUnreadCount}
        onOpenNotificationBoard={() => setShowCustomerNotifications(true)}
        onOwnerSignOut={() => {
          setOwnerAuthenticated(false);
          setIsOwner(false);
          setActiveView('signup');
          window.location.hash = 'signup';
          if (auth) {
            void signOut(auth).catch(() => {});
          }
        }}
      />

      {isAuthenticated && (
        <PWANotificationsBar
          isOwner={isOwner}
          activeAlert={activePwaAlert}
          unreadCount={relevantUnreadCount}
          recentBookingAlertsCount={recentBookingAlertsCount}
          soundConfig={soundConfig}
          pushPermission={pushPermission}
          onToggleSound={() =>
            handleUpdateSoundConfig({
              ...soundConfig,
              soundEnabled: !soundConfig.soundEnabled,
            })
          }
          onToggleVibration={() =>
            handleUpdateSoundConfig({
              ...soundConfig,
              vibrationEnabled: !soundConfig.vibrationEnabled,
            })
          }
          onEnablePush={() => void handleEnablePushFromPwaBar()}
          onOpenBoard={() => {
            if (isOwner) {
              setShowOwnerPwaBoard(true);
            } else {
              setShowCustomerNotifications(true);
            }
          }}
          onViewBookingRecord={(bookingCode) => {
            if (isOwner) {
              setShowOwnerPwaBoard(true);
              return;
            }
            if (!bookingCode.startsWith('WL-') && !bookingCode.startsWith('Q-')) {
              setManageCode(bookingCode);
              setActiveView('manage');
              window.location.hash = 'manage';
            }
          }}
          onDismissAlert={() => setActivePwaAlert(null)}
        />
      )}

      {showCustomerNotifications && !isOwner && (
        <NotificationBoard
          mode="customer"
          notifications={customerNotifications}
          onMarkRead={handleMarkNotificationsRead}
          onMarkAllRead={() =>
            handleMarkNotificationsRead(
              customerNotifications.filter((n) => !n.readAt).map((n) => n.id)
            )
          }
          onClose={() => setShowCustomerNotifications(false)}
          onSelectBooking={(bookingCode) => {
            setShowCustomerNotifications(false);
            if (!bookingCode.startsWith('WL-') && !bookingCode.startsWith('Q-')) {
              setManageCode(bookingCode);
              setActiveView('manage');
              window.location.hash = 'manage';
            }
          }}
        />
      )}

      {showOwnerPwaBoard && isOwner && (
        <NotificationBoard
          mode="owner"
          notifications={ownerNotifications}
          onMarkRead={handleMarkNotificationsRead}
          onMarkAllRead={() =>
            handleMarkNotificationsRead(
              ownerNotifications.filter((n) => !n.readAt).map((n) => n.id)
            )
          }
          onClose={() => setShowOwnerPwaBoard(false)}
          onSelectBooking={() => {
            setShowOwnerPwaBoard(false);
            setActiveView('owner');
            window.location.hash = 'owner';
          }}
        />
      )}

      <main className="flex-1">
        {visibleView === 'home' && (
          <CustomerHomeView
            currentMember={currentMember}
            bookings={bookings}
            queueEntries={queueEntries}
            settings={settings}
            unreadNotificationCount={customerUnreadCount}
            onBookNow={(service) => openBookingWithPreset(service ? { service } : undefined)}
            onOpenManage={(code) => {
              if (code) setManageCode(code);
              navigateTo('manage');
            }}
            onOpenExplore={() => navigateTo('explore')}
            onOpenHelp={() => navigateTo('help')}
            onOpenProfile={() => navigateTo('profile')}
            onOpenNotifications={() => setShowCustomerNotifications(true)}
          />
        )}

        {visibleView === 'book' && (
          <BookingFlow
            settings={settings}
            bookings={bookings}
            queueEntries={queueEntries}
            waitlist={waitlist}
            currentMember={currentMember}
            pendingReferralCode={pendingReferralCode}
            presetSelection={bookingPreset}
            onClearPendingReferral={() => {
              setPendingReferralCode('');
              savePendingReferralCode(null);
            }}
            onCreateBooking={handleCreateBooking}
            onCheckInBooking={handleCheckIn}
            onJoinQueue={handleJoinQueue}
            onJoinWaitlist={handleJoinWaitlist}
            onClaimWaitlistSlot={(waitlistId) => handleUpdateWaitlistStatus(waitlistId, 'booked')}
            onIssueGiftCard={handleIssueGiftCard}
            onSetRecutCycle={handleSetRecutCycle}
            onOpenManage={(code) => {
              setManageCode(code);
              setActiveView('manage');
              window.location.hash = 'manage';
            }}
            onOpenSignUp={() => {
              setActiveView('profile');
              window.location.hash = 'profile';
            }}
          />
        )}

        {visibleView === 'manage' && (
          <ManageBooking
            bookings={bookings}
            settings={settings}
            chatMessages={chatMessages}
            initialCode={manageCode}
            onReschedule={handleReschedule}
            onCancel={handleCancel}
            onCheckIn={handleCheckIn}
            onRequestRefund={handleRequestRefund}
            onSendMessage={handleSendMessage}
            onMarkMessagesRead={handleMarkMessagesRead}
            onSubmitReview={handleSubmitReview}
            onAddTip={handleAddBookingTip}
            onSetRecutCycle={handleSetRecutCycle}
            onUpdateNotes={handleUpdateBookingNotes}
            onBackToBook={() => {
              setActiveView('book');
              window.location.hash = 'book';
            }}
          />
        )}

        {visibleView === 'explore' && (
          <ExploreView
            settings={settings}
            bookings={bookings}
            queueEntries={queueEntries}
            onBookService={(service, barberId, tier, styleTitle, preferredLocation) =>
              openBookingWithPreset({
                service,
                barberId,
                tier,
                styleTitle,
                preferredLocation,
              })
            }
            onBookNow={() => navigateTo('book')}
          />
        )}

        {visibleView === 'help' && (
          <HelpConnectView
            settings={settings}
            onBookNow={() => navigateTo('book')}
            onOpenManage={() => navigateTo('manage')}
          />
        )}

        {(visibleView === 'signup' || visibleView === 'profile') && (
          <SignUpPage
            settings={settings}
            bookings={bookings}
            currentMember={currentMember}
            pendingReferralCode={pendingReferralCode}
            isDark={isDark}
            onToggleTheme={() => setIsDark((d) => !d)}
            onBackHome={() => navigateTo('home')}
            onOpenNotifications={() => setShowCustomerNotifications(true)}
            unreadNotificationCount={customerUnreadCount}
            onMemberChange={(m) => {
              setCurrentMember(m);
              setMembers(loadKnownMembers());
              if (!m) {
                setActiveView('signup');
                window.location.hash = 'signup';
              }
            }}
            onOwnerSuccess={() => {
              setOwnerSession(getOwnerSessionInfo());
              setIsOwner(true);
              setActiveView('owner');
              window.location.hash = 'owner';
            }}
            onBookNow={() => {
              if (pendingManageCode) {
                setManageCode(pendingManageCode);
                setPendingManageCode('');
                setActiveView('manage');
                window.location.hash = 'manage';
              } else {
                setActiveView('book');
                window.location.hash = 'book';
              }
            }}
            onOpenManage={() => {
              setActiveView('manage');
              window.location.hash = 'manage';
            }}
          />
        )}

        {visibleView === 'owner' && isOwner && (
          <OwnerDashboard
            bookings={bookings}
            members={members}
            settings={settings}
            ownerSession={ownerSession}
            reminders={reminders}
            notificationLogs={notificationLogs}
            chatMessages={chatMessages}
            queueEntries={queueEntries}
            waitlist={waitlist}
            monthlySummaries={monthlySummaries}
            activityLogs={activityLogs}
            softDeleteBackup={softDeleteBackup}
            onUpdateBookingStatus={handleUpdateBookingStatus}
            onCheckInBooking={handleCheckIn}
            onResolveRefund={handleResolveRefund}
            onSendMessage={handleSendMessage}
            onMarkMessagesRead={handleMarkMessagesRead}
            onCreateBooking={handleCreateBooking}
            onUpdateQueueStatus={handleUpdateQueueStatus}
            onJoinQueue={handleJoinQueue}
            onUpdateWaitlistStatus={handleUpdateWaitlistStatus}
            onUpdateSettings={handleUpdateSettings}
            onMarkReminderSent={handleMarkReminderSent}
            onBatchMarkRemindersSent={handleBatchMarkRemindersSent}
            onLogNotification={(entry) => {
              emitActionNotifications([entry]);
            }}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onNotificationLogsSynced={setNotificationLogs}
            soundConfig={soundConfig}
            onUpdateSoundConfig={handleUpdateSoundConfig}
            onTestSoundAlert={handleTestSoundAlert}
            onLogActivity={async (entry) => {
              if (isTesterSession) return;
              const updated = await appendActivityLog(entry);
              setActivityLogs(updated);
            }}
            onRefreshAppData={async () => {
              setBookings(loadBookings());
              setSettings(loadSettings());
              setReminders(loadReminders());
              setChatMessages(loadAllChatMessages());
              setQueueEntries(loadQueue());
              setWaitlist(loadWaitlist());
              setMembers(loadKnownMembers());
              setMonthlySummaries(loadMonthlySummaries());
            }}
            onArchiveBookings={async ({
              eligibleBookings,
              protectedSkippedCount,
              cutoffLabel,
              fromDate,
              toDate,
              onProgress,
            }: {
              eligibleBookings: Booking[];
              protectedSkippedCount: number;
              cutoffLabel: string;
              fromDate?: string;
              toDate: string;
              onProgress: (p: BatchProgressState) => void;
            }) => {
              if (isTesterSession) {
                throw new Error('Tester preview sessions cannot archive bookings.');
              }
              const res = await executeArchiveOldBookings({
                allBookings: bookings,
                eligibleBookings,
                protectedSkippedCount,
                cutoffLabel,
                fromDate,
                toDate,
                existingSummaries: monthlySummaries,
                actorEmail: getActiveOwnerActorEmail(),
                onProgress,
              });
              setBookings(res.nextBookings);
              setMonthlySummaries(res.nextSummaries);
              setActivityLogs((prev) => [res.logEntry, ...prev.filter((l) => l.id !== res.logEntry.id)]);
            }}
            onAnonymizeCustomer={async ({
              target,
              onProgress,
            }: {
              target: CustomerDirectoryEntry;
              onProgress: (p: BatchProgressState) => void;
            }) => {
              if (isTesterSession) {
                throw new Error('Tester preview sessions cannot anonymize customer data.');
              }
              const { result, logEntry } = await executeAnonymizeCustomer({
                target,
                bookings,
                members,
                waitlist,
                queueEntries,
                chatMessages,
                reminders,
                customerNotes: settings.customerNotes,
                actorEmail: getActiveOwnerActorEmail(),
                onProgress,
              });
              setBookings(result.nextBookings);
              setMembers(result.nextMembers);
              setWaitlist(result.nextWaitlist);
              setQueueEntries(result.nextQueue);
              setChatMessages(result.nextMessages);
              setReminders(result.nextReminders);
              if (result.removedNoteKeys.length > 0) {
                const nextSettings: ShopSettings = {
                  ...settings,
                  customerNotes: result.nextCustomerNotes,
                };
                setSettings(nextSettings);
                saveSettings(nextSettings);
                void saveSettingsInFirestore(nextSettings);
              }
              setActivityLogs((prev) => [logEntry, ...prev.filter((l) => l.id !== logEntry.id)]);
              return { anonRefCode: result.anonRefCode };
            }}
            onSoftResetAccount={async ({
              scopes,
              confirmShopName,
              csvExported,
              actorEmail,
              onProgress,
            }: {
              scopes: SoftDeleteScopeKey[];
              confirmShopName: string;
              csvExported: boolean;
              actorEmail: string;
              onProgress: (p: BatchProgressState) => void;
            }) => {
              if (isTesterSession) {
                throw new Error('Tester preview sessions cannot reset account data.');
              }
              const { outcome, logEntry } = await executeSoftResetAccount({
                scopes,
                confirmShopName,
                csvExported,
                bookings,
                members,
                waitlist,
                queueEntries,
                reminders,
                chatMessages,
                settings,
                actorEmail,
                onProgress,
              });
              setBookings(outcome.nextBookings);
              setMembers(outcome.nextMembers);
              setWaitlist(outcome.nextWaitlist);
              setQueueEntries(outcome.nextQueue);
              setReminders(outcome.nextReminders);
              setChatMessages(outcome.nextMessages);
              setSettings(outcome.nextSettings);
              setSoftDeleteBackup(outcome.backup);
              setActivityLogs((prev) => [logEntry, ...prev.filter((l) => l.id !== logEntry.id)]);
            }}
            onRestoreSoftReset={async ({
              backup,
              actorEmail,
              onProgress,
            }: {
              backup: SoftDeleteRecoveryRecord;
              actorEmail: string;
              onProgress: (p: BatchProgressState) => void;
            }) => {
              if (isTesterSession) {
                throw new Error('Tester preview sessions cannot restore account snapshots.');
              }
              const { restored, logEntry } = await executeRestoreSoftReset({
                backup,
                currentBookings: bookings,
                currentMembers: members,
                currentWaitlist: waitlist,
                currentQueue: queueEntries,
                currentReminders: reminders,
                currentMessages: chatMessages,
                currentSettings: settings,
                actorEmail,
                onProgress,
              });
              setBookings(restored.nextBookings);
              setMembers(restored.nextMembers);
              setWaitlist(restored.nextWaitlist);
              setQueueEntries(restored.nextQueue);
              setReminders(restored.nextReminders);
              setChatMessages(restored.nextMessages);
              setSettings(restored.nextSettings);
              setSoftDeleteBackup(null);
              setActivityLogs((prev) => [logEntry, ...prev.filter((l) => l.id !== logEntry.id)]);
            }}
            onPurgeSoftReset={async ({
              backupId,
              actorEmail,
            }: {
              backupId?: string;
              actorEmail: string;
            }) => {
              if (isTesterSession) {
                throw new Error('Tester preview sessions cannot purge account backups.');
              }
              const { nextSettings, logEntry } = await executePurgeSoftReset({
                backupId,
                settings,
                actorEmail,
              });
              setSettings(nextSettings);
              setSoftDeleteBackup(null);
              setActivityLogs((prev) => [logEntry, ...prev.filter((l) => l.id !== logEntry.id)]);
            }}
            onOwnerLogout={() => {
              setOwnerAuthenticated(false);
              setOwnerSession(null);
              setIsOwner(false);
              setActiveView('signup');
              window.location.hash = 'signup';
            }}
          />
        )}
      </main>

      <ConnectFooterSection connectLinks={settings.connectLinks} />

      {isAuthenticated && (
        <BottomNavBar
          activeView={visibleView}
          isOwner={isOwner}
          onNavigate={navigateTo}
        />
      )}
    </div>
  );
}
