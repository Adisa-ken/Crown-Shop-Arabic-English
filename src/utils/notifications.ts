import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getToken, onMessage } from 'firebase/messaging';
import {
  db,
  firebasePublicConfig,
  firebaseVapidKey,
  functionsInstance,
  getFirebaseMessaging,
  isFirebaseConfigured,
} from '../firebase';
import type {
  Booking,
  MemberProfile,
  NotificationEventType,
  NotificationLogEntry,
  ShopSettings,
  SoundNotificationConfig,
} from '../types';
import {
  AVAILABLE_TIMEZONES,
  buildOwnerAlertMessage,
  DEFAULT_SHOP_TIMEZONE,
  evaluateDueScheduledReminders,
  renderBookingNotificationMessage,
  zonedDateTimeToUtcMs,
} from './reminderLogic';

export {
  AVAILABLE_TIMEZONES,
  buildOwnerAlertMessage,
  DEFAULT_SHOP_TIMEZONE,
  evaluateDueScheduledReminders,
  renderBookingNotificationMessage,
  zonedDateTimeToUtcMs,
};

const NOTIFICATION_LOGS_KEY = 'wl_barber_notification_logs_v1';
const DEVICE_PUSH_STATE_KEY = 'wl_barber_device_push_v1';
const SOUND_NOTIFICATION_CONFIG_KEY = 'wl_barber_sound_notif_cfg_v1';
const MAX_STORED_NOTIFICATIONS = 250;

export const DEFAULT_SOUND_NOTIFICATION_CONFIG: SoundNotificationConfig = {
  soundEnabled: true,
  vibrationEnabled: true,
  completeBookingSoundAndVibrate: true,
  pwaBarEnabled: true,
};

export function loadSoundNotificationConfig(
  settingsConfig?: Partial<SoundNotificationConfig>
): SoundNotificationConfig {
  try {
    const raw = localStorage.getItem(SOUND_NOTIFICATION_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SoundNotificationConfig>;
      return {
        ...DEFAULT_SOUND_NOTIFICATION_CONFIG,
        ...(settingsConfig || {}),
        ...parsed,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    ...DEFAULT_SOUND_NOTIFICATION_CONFIG,
    ...(settingsConfig || {}),
  };
}

export function saveSoundNotificationConfig(config: SoundNotificationConfig): void {
  try {
    localStorage.setItem(SOUND_NOTIFICATION_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function isCompleteBookingEvent(eventType: NotificationEventType): boolean {
  return eventType === 'booking_completed' || eventType === 'new_booking';
}

export function isBookingAlertEvent(eventType: NotificationEventType): boolean {
  return [
    'new_booking',
    'booking_completed',
    'booking_no_show',
    'booking_cancelled',
    'booking_rescheduled',
    'booking_checked_in',
    'refund_requested',
    'refund_approved',
    'refund_rejected',
    'review_submitted',
    'tip_added',
    'notes_updated',
    'recut_cycle_updated',
    'waitlist_notified',
    'waitlist_booked',
    'chat_message',
    'test_notification',
  ].includes(eventType);
}

export function getVibrationPatternForEvent(eventType: NotificationEventType): number[] {
  if (isCompleteBookingEvent(eventType)) {
    return [140, 70, 180, 70, 260];
  }
  if (
    eventType === 'booking_cancelled' ||
    eventType === 'booking_no_show' ||
    eventType === 'refund_rejected'
  ) {
    return [220, 80, 220];
  }
  return [100, 50, 120];
}

export function triggerNotificationVibration(pattern: number[]): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  try {
    return Boolean(navigator.vibrate(pattern));
  } catch {
    return false;
  }
}

export function playBookingNotificationSound(kind: 'alert' | 'complete' = 'alert'): boolean {
  if (typeof window === 'undefined') return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (
      freq: number,
      startOffset: number,
      duration: number,
      peakGain = 0.16,
      type: OscillatorType = 'triangle'
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    if (kind === 'complete') {
      // Celebratory ascending 4-note chord chime for completed bookings
      playTone(523.25, 0, 0.16, 0.16, 'triangle');
      playTone(659.25, 0.1, 0.16, 0.16, 'triangle');
      playTone(783.99, 0.2, 0.18, 0.18, 'triangle');
      playTone(1046.5, 0.3, 0.32, 0.2, 'sine');
    } else {
      playTone(880, 0, 0.16, 0.15, 'sine');
      playTone(1174.66, 0.12, 0.22, 0.15, 'sine');
    }

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
    return true;
  } catch {
    return false;
  }
}

export interface BookingAlertFeedbackResult {
  soundPlayed: boolean;
  vibrated: boolean;
  vibrationPattern: number[];
  systemShown: boolean;
}

export function dispatchBookingAlertFeedback(input: {
  eventType: NotificationEventType;
  config: SoundNotificationConfig;
  browserTitle?: string;
  browserBody?: string;
  tag?: string;
}): BookingAlertFeedbackResult {
  const isComplete = isCompleteBookingEvent(input.eventType);
  const pattern = getVibrationPatternForEvent(input.eventType);

  const allowSound =
    input.config.soundEnabled &&
    (!isComplete || input.config.completeBookingSoundAndVibrate);
  const allowVibrate =
    input.config.vibrationEnabled &&
    (!isComplete || input.config.completeBookingSoundAndVibrate);

  const soundPlayed = allowSound
    ? playBookingNotificationSound(isComplete ? 'complete' : 'alert')
    : false;
  const vibrated = allowVibrate ? triggerNotificationVibration(pattern) : false;

  const systemShown =
    input.browserTitle && input.browserBody
      ? showBrowserNotificationIfGranted(input.browserTitle, input.browserBody, {
          vibrate: allowVibrate ? pattern : undefined,
          tag: input.tag,
        })
      : false;

  return {
    soundPlayed,
    vibrated,
    vibrationPattern: allowVibrate ? pattern : [],
    systemShown,
  };
}

export function loadNotificationLogs(): NotificationLogEntry[] {
  try {
    const raw = localStorage.getItem(NOTIFICATION_LOGS_KEY);
    return raw ? (JSON.parse(raw) as NotificationLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveNotificationLogs(logs: NotificationLogEntry[]): void {
  try {
    localStorage.setItem(
      NOTIFICATION_LOGS_KEY,
      JSON.stringify(logs.slice(0, MAX_STORED_NOTIFICATIONS))
    );
  } catch {
    // ignore storage errors
  }
}

export function mergeNotificationLogs(
  incoming: NotificationLogEntry[],
  existing: NotificationLogEntry[] = []
): NotificationLogEntry[] {
  const map = new Map<string, NotificationLogEntry>();
  for (const item of existing) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of incoming) {
    if (!item?.id) continue;
    const prev = map.get(item.id);
    map.set(item.id, prev?.readAt && !item.readAt ? { ...item, readAt: prev.readAt } : item);
  }
  return Array.from(map.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_STORED_NOTIFICATIONS);
}

export async function appendNotificationLogs(
  entries: NotificationLogEntry[]
): Promise<NotificationLogEntry[]> {
  if (entries.length === 0) return loadNotificationLogs();
  const existing = loadNotificationLogs();
  const next = mergeNotificationLogs(entries, existing);
  saveNotificationLogs(next);

  const firestore = db;
  if (firestore) {
    await Promise.all(
      entries.map(async (entry) => {
        try {
          await setDoc(doc(firestore, 'notificationLogs', entry.id), entry, { merge: true });
        } catch {
          // local cache already updated
        }
      })
    );
  }
  return next;
}

export async function appendNotificationLog(
  entry: NotificationLogEntry
): Promise<NotificationLogEntry[]> {
  return appendNotificationLogs([entry]);
}

export async function markNotificationsAsRead(
  ids: string[],
  readAt: string = new Date().toISOString()
): Promise<NotificationLogEntry[]> {
  if (ids.length === 0) return loadNotificationLogs();
  const idSet = new Set(ids);
  const existing = loadNotificationLogs();
  const next = existing.map((item) =>
    idSet.has(item.id) && !item.readAt ? { ...item, readAt } : item
  );
  saveNotificationLogs(next);

  const firestore = db;
  if (firestore) {
    await Promise.all(
      ids.map(async (id) => {
        try {
          await updateDoc(doc(firestore, 'notificationLogs', id), { readAt });
        } catch {
          // local cache already updated
        }
      })
    );
  }
  return next;
}

export interface CustomerNotificationMatchContext {
  member?: MemberProfile | null;
  savedBookingIds?: string[];
  savedPhone?: string;
  customerBookingCodes?: string[];
}

export function filterNotificationsForOwner(
  logs: NotificationLogEntry[]
): NotificationLogEntry[] {
  return logs
    .filter((entry) => entry.recipientType === 'owner')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function filterNotificationsForCustomer(
  logs: NotificationLogEntry[],
  ctx: CustomerNotificationMatchContext
): NotificationLogEntry[] {
  const memberId = ctx.member?.id;
  const memberEmail = ctx.member?.email?.trim().toLowerCase();
  const phoneTail = (ctx.member?.phone || ctx.savedPhone || '').replace(/\D/g, '').slice(-10);
  const bookingIdSet = new Set(ctx.savedBookingIds || []);
  const bookingCodeSet = new Set(
    (ctx.customerBookingCodes || []).map((c) => c.trim().toUpperCase()).filter(Boolean)
  );

  return logs
    .filter((entry) => {
      if (entry.recipientType !== 'customer') return false;
      if (memberId && entry.customerId && entry.customerId === memberId) return true;
      if (memberEmail && entry.customerEmail && entry.customerEmail.toLowerCase() === memberEmail) {
        return true;
      }
      if (entry.bookingId && bookingIdSet.has(entry.bookingId)) return true;
      if (entry.bookingCode && bookingCodeSet.has(entry.bookingCode.trim().toUpperCase())) {
        return true;
      }
      if (phoneTail.length >= 7 && entry.customerPhone) {
        const entryTail = entry.customerPhone.replace(/\D/g, '').slice(-10);
        if (entryTail === phoneTail) return true;
      }
      return false;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getUnreadNotificationCount(logs: NotificationLogEntry[]): number {
  return logs.filter((entry) => !entry.readAt).length;
}

export function getNotificationEventLabel(eventType: NotificationEventType): string {
  switch (eventType) {
    case 'new_booking':
      return 'New Booking';
    case 'booking_completed':
      return 'Cut Completed';
    case 'booking_no_show':
      return 'Marked No-Show';
    case 'booking_cancelled':
      return 'Booking Cancelled';
    case 'booking_rescheduled':
      return 'Rescheduled';
    case 'booking_checked_in':
      return 'Checked In';
    case 'refund_requested':
      return 'Refund Requested';
    case 'refund_approved':
      return 'Refund Approved';
    case 'refund_rejected':
      return 'Refund Declined';
    case 'chat_message':
      return 'New Message';
    case 'queue_joined':
      return 'Walk-In Queue';
    case 'queue_called':
      return 'Chair Ready';
    case 'queue_completed':
      return 'Queue Completed';
    case 'queue_cancelled':
      return 'Queue Removed';
    case 'waitlist_joined':
      return 'Waitlist Joined';
    case 'waitlist_notified':
      return 'Slot Opened';
    case 'waitlist_booked':
      return 'Waitlist Booked';
    case 'waitlist_expired':
      return 'Waitlist Dismissed';
    case 'review_submitted':
      return 'New Review';
    case 'tip_added':
      return 'Tip Received';
    case 'notes_updated':
      return 'Notes Updated';
    case 'recut_cycle_updated':
      return 'Re-Cut Cycle';
    case 'gift_card_issued':
      return 'Gift Card';
    case 'settings_updated':
      return 'Shop Updated';
    case 'reminder_30m':
      return '30m Reminder';
    case 'reminder_24h':
      return '24h Reminder';
    case 'test_notification':
      return 'Test Alert';
    default:
      return 'Alert';
  }
}

export function subscribeToNotificationLogs(
  onUpdate: (logs: NotificationLogEntry[]) => void,
  options?: { role: 'owner' | 'customer'; member?: MemberProfile | null }
): Unsubscribe {
  if (!db) return () => {};
  const role = options?.role ?? 'owner';

  if (role === 'customer') {
    const memberId = options?.member?.id;
    if (!memberId) return () => {};
    const q = query(
      collection(db, 'notificationLogs'),
      where('recipientType', '==', 'customer'),
      where('customerId', '==', memberId)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const remote = snapshot.docs.map((d) => d.data() as NotificationLogEntry);
        const merged = mergeNotificationLogs(remote, loadNotificationLogs());
        saveNotificationLogs(merged);
        onUpdate(merged);
      },
      () => {
        // Fallback to localStorage
      }
    );
  }

  return onSnapshot(
    collection(db, 'notificationLogs'),
    (snapshot) => {
      const remote = snapshot.docs.map((d) => d.data() as NotificationLogEntry);
      if (remote.length > 0) {
        const merged = mergeNotificationLogs(remote, loadNotificationLogs());
        saveNotificationLogs(merged);
        onUpdate(merged);
      }
    },
    () => {
      // Fallback to localStorage
    }
  );
}

export interface DevicePushStatus {
  permission: NotificationPermission | 'unsupported';
  token?: string;
  role?: 'owner' | 'customer';
  mode: 'fcm' | 'browser_local' | 'blocked' | 'unsupported';
  message: string;
}

export function loadSavedDevicePushToken(): string {
  try {
    const raw = localStorage.getItem(DEVICE_PUSH_STATE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { token?: string };
    return parsed.token || '';
  } catch {
    return '';
  }
}

export async function enablePushNotificationsOnDevice(input: {
  role: 'owner' | 'customer';
  ownerEmail?: string;
  customerPhone?: string;
}): Promise<DevicePushStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      permission: 'unsupported',
      mode: 'unsupported',
      message: 'This browser does not support web push notifications.',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
  }

  if (permission === 'denied') {
    return {
      permission: 'denied',
      mode: 'blocked',
      message: 'Notifications are blocked in browser settings. Enable site notifications and retry.',
    };
  }

  if (permission !== 'granted') {
    return {
      permission,
      mode: 'blocked',
      message: 'Notification permission was dismissed.',
    };
  }

  let fcmToken = '';
  if (isFirebaseConfigured && firebaseVapidKey && 'serviceWorker' in navigator) {
    try {
      const encodedConfig = encodeURIComponent(JSON.stringify(firebasePublicConfig));
      const swReg = await navigator.serviceWorker.register(
        `/firebase-messaging-sw.js?firebaseConfig=${encodedConfig}`
      );
      if (swReg.active) {
        swReg.active.postMessage({ type: 'INIT_FCM', config: firebasePublicConfig });
      }
      const messaging = await getFirebaseMessaging();
      if (messaging) {
        fcmToken = await getToken(messaging, {
          vapidKey: firebaseVapidKey,
          serviceWorkerRegistration: swReg,
        });
      }
    } catch {
      // Gracefully fall back to browser notification readiness below
    }
  }

  const finalToken =
    fcmToken ||
    (input.role === 'owner' ? 'local-browser-owner-ready' : `local-browser-${Date.now()}`);

  try {
    localStorage.setItem(
      DEVICE_PUSH_STATE_KEY,
      JSON.stringify({
        token: finalToken,
        role: input.role,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch {
    // ignore storage error
  }

  if (db && fcmToken) {
    try {
      const tokenId = `${input.role}_${fcmToken.slice(-24)}`;
      await setDoc(
        doc(db, 'notificationTokens', tokenId),
        {
          id: tokenId,
          role: input.role,
          token: fcmToken,
          enabled: true,
          ...(input.ownerEmail ? { ownerEmail: input.ownerEmail } : {}),
          ...(input.customerPhone ? { customerPhone: input.customerPhone } : {}),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch {
      // ignore offline error
    }
  }

  if (fcmToken) {
    return {
      permission: 'granted',
      token: fcmToken,
      role: input.role,
      mode: 'fcm',
      message: 'Device enrolled for Firebase Cloud Messaging push alerts.',
    };
  }

  return {
    permission: 'granted',
    token: finalToken,
    role: input.role,
    mode: 'browser_local',
    message:
      'Browser notifications enabled! Add VITE_FIREBASE_VAPID_KEY to receive background FCM pushes when the tab is closed.',
  };
}

export function subscribeToForegroundPush(
  onPayload: (payload: { title: string; body: string }) => void
): () => void {
  let active = true;
  let unsub: (() => void) | undefined;

  void getFirebaseMessaging().then((messaging) => {
    if (!active || !messaging) return;
    unsub = onMessage(messaging, (payload) => {
      onPayload({
        title: payload.notification?.title || payload.data?.title || 'Smartcuts Barbershop',
        body: payload.notification?.body || payload.data?.body || 'New appointment update',
      });
    });
  });

  return () => {
    active = false;
    unsub?.();
  };
}

export function showBrowserNotificationIfGranted(
  title: string,
  body: string,
  options?: { vibrate?: number[]; tag?: string; url?: string }
): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const notifOptions: NotificationOptions & { vibrate?: number[] } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    ...(options?.tag ? { tag: options.tag } : {}),
    ...(options?.vibrate ? { vibrate: options.vibrate } : {}),
    ...(options?.url ? { data: { url: options.url } } : {}),
  };

  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg && typeof reg.showNotification === 'function') {
          return reg.showNotification(title, notifOptions);
        }
        return undefined;
      })
      .catch(() => {
        // fallback handled below if needed
      });
  }

  try {
    new Notification(title, notifOptions);
    return true;
  } catch {
    return false;
  }
}

export interface BookingRecordSummary {
  bookingId: string;
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  barberName: string;
  date: string;
  time: string;
  status: Booking['status'];
  totalAmount: number;
  depositAmount: number;
  createdAt: string;
  alerts: NotificationLogEntry[];
  alertCount: number;
  soundAlertCount: number;
  vibratedCount: number;
  hasCompletionRecord: boolean;
  latestAlert: NotificationLogEntry | null;
}

export function buildBookingRecordsLedger(
  bookings: Booking[],
  notificationLogs: NotificationLogEntry[]
): BookingRecordSummary[] {
  const logsByBookingKey = new Map<string, NotificationLogEntry[]>();

  for (const log of notificationLogs) {
    const key = log.bookingId || log.bookingCode;
    if (!key) continue;
    const list = logsByBookingKey.get(key) || [];
    list.push(log);
    logsByBookingKey.set(key, list);
    if (log.bookingId && log.bookingCode && log.bookingCode !== log.bookingId) {
      const codeList = logsByBookingKey.get(log.bookingCode) || [];
      codeList.push(log);
      logsByBookingKey.set(log.bookingCode, codeList);
    }
  }

  return [...bookings]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((booking) => {
      const rawMatches = [
        ...(logsByBookingKey.get(booking.id) || []),
        ...(logsByBookingKey.get(booking.code) || []),
      ];
      const dedupedMap = new Map<string, NotificationLogEntry>();
      for (const item of rawMatches) {
        dedupedMap.set(item.id, item);
      }
      const alerts = Array.from(dedupedMap.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );

      const netService = Math.max(
        0,
        booking.servicePrice +
          (booking.addOnsTotal || 0) +
          (booking.homeServiceFee || 0) -
          (booking.discountAmount || 0) -
          (booking.loyaltyDiscountAmount || 0) -
          (booking.referralCreditUsed || 0)
      );

      return {
        bookingId: booking.id,
        bookingCode: booking.code,
        customerName: booking.customerName,
        customerPhone: booking.customerPhone,
        serviceName: booking.serviceName,
        barberName: booking.barberName,
        date: booking.date,
        time: booking.time,
        status: booking.status,
        totalAmount: netService + (booking.tipAmount || 0),
        depositAmount: booking.depositAmount,
        createdAt: booking.createdAt,
        alerts,
        alertCount: alerts.length,
        soundAlertCount: alerts.filter((a) => a.soundPlayed).length,
        vibratedCount: alerts.filter((a) => a.vibrated).length,
        hasCompletionRecord:
          booking.status === 'completed' ||
          alerts.some((a) => a.eventType === 'booking_completed' || a.eventType === 'new_booking'),
        latestAlert: alerts[0] || null,
      };
    });
}

export function buildBookingRecordsCsvContent(records: BookingRecordSummary[]): string {
  const esc = (v: string | number | boolean | undefined) => {
    const str = String(v ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const header = [
    'Booking Code',
    'Customer',
    'Phone',
    'Service',
    'Barber',
    'Date',
    'Time',
    'Status',
    'Total Amount',
    'Deposit',
    'Alert Records',
    'Sound Alerts',
    'Vibrations',
    'Latest Alert',
    'Recorded At',
  ].join(',');

  const rows = records.map((r) =>
    [
      esc(r.bookingCode),
      esc(r.customerName),
      esc(r.customerPhone),
      esc(r.serviceName),
      esc(r.barberName),
      esc(r.date),
      esc(r.time),
      esc(r.status),
      esc(r.totalAmount),
      esc(r.depositAmount),
      esc(r.alertCount),
      esc(r.soundAlertCount),
      esc(r.vibratedCount),
      esc(r.latestAlert ? `${getNotificationEventLabel(r.latestAlert.eventType)}: ${r.latestAlert.message}` : 'Booked'),
      esc(r.latestAlert?.createdAt || r.createdAt),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

export function triggerBookingRecordsCsvDownload(records: BookingRecordSummary[]): void {
  if (typeof window === 'undefined' || records.length === 0) return;
  const csv = buildBookingRecordsCsvContent(records);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `smartcuts-booking-records-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function dispatchTestNotification(input: {
  settings: ShopSettings;
  shopName: string;
}): Promise<{
  ok: boolean;
  statusText: string;
  log: NotificationLogEntry;
  logs: NotificationLogEntry[];
}> {
  const sampleMessage = `Test Alert from ${input.shopName}: New booking check — Push, Email backup & ${
    input.settings.reminderConfig?.timezone || DEFAULT_SHOP_TIMEZONE
  } reminders are active.`;

  let cloudDispatched = false;
  let errorDetail: string | undefined;

  if (functionsInstance) {
    try {
      const fn = httpsCallable(functionsInstance, 'sendTestNotification');
      await fn({ message: sampleMessage });
      cloudDispatched = true;
    } catch (err) {
      errorDetail = err instanceof Error ? err.message : 'Cloud Function call skipped locally.';
    }
  }

  const localShown = showBrowserNotificationIfGranted(`${input.shopName} — Test Alert`, sampleMessage);

  const log: NotificationLogEntry = {
    id: `nlog-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    eventType: 'test_notification',
    channel: 'Push',
    recipientType: 'owner',
    recipientLabel: input.settings.reminderConfig?.ownerAlertEmail || 'Owner Device',
    title: 'Test Alert Verified',
    bookingCode: 'TEST-001',
    actorRole: 'owner',
    message: sampleMessage,
    status: cloudDispatched ? 'sent' : localShown ? 'sent' : 'simulated',
    ...(errorDetail && !cloudDispatched ? { error: errorDetail } : {}),
    createdAt: new Date().toISOString(),
  };

  const logs = await appendNotificationLog(log);

  if (cloudDispatched) {
    return {
      ok: true,
      statusText: 'Test push + backup email dispatched via Firebase Cloud Functions.',
      log,
      logs,
    };
  }
  if (localShown) {
    return {
      ok: true,
      statusText: 'Browser test notification triggered & logged in Delivery History.',
      log,
      logs,
    };
  }
  return {
    ok: true,
    statusText:
      'Test alert recorded in Notification Log. Enable browser notifications above (or deploy Cloud Functions) for live device push.',
    log,
    logs,
  };
}
