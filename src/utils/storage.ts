import {
  EmailAuthProvider,
  reauthenticateWithCredential,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functionsInstance } from '../firebase';
import { BRAND } from '../brand';
import type {
  ActivityLogEntry,
  Booking,
  BookingStatus,
  ChatMessage,
  CustomerCutNote,
  HolidayDate,
  MemberProfile,
  MonthlyArchiveSummary,
  OwnerSessionInfo,
  QueueEntry,
  QueueStatus,
  ReminderLog,
  ShopSettings,
  SoftDeleteRecoveryRecord,
  SoftDeleteScopeKey,
  WaitlistEntry,
  WaitlistStatus,
} from '../types';
import { buildReminderLogs } from './booking';
import {
  anonymizeCustomerRecords,
  applySoftResetSelection,
  createActivityLogEntry,
  mergeBookingsIntoMonthlySummaries,
  restoreFromSoftResetBackup,
  runChunkedBatchOperation,
  type BatchProgressState,
  type CustomerDirectoryEntry,
} from './dataManagement';
import { DEFAULT_FEATURE_FLAGS } from './features';
import {
  getDefaultStyleGallery,
  hydrateServicesWithImages,
  hydrateStaffWithPortfolios,
  hydrateStyleGallery,
} from './portfolioDefaults';

const BOOKINGS_KEY = 'wl_barber_bookings_v2';
const SETTINGS_KEY = 'wl_barber_settings_v2';
const REMINDERS_KEY = 'wl_barber_reminders_v2';
const CHATS_KEY = 'wl_barber_chats_v2';
const QUEUE_KEY = 'wl_barber_queue_v1';
const WAITLIST_KEY = 'wl_barber_waitlist_v1';
const MY_BOOKINGS_KEY = 'wl_customer_saved_booking_ids';
const MY_WAITLIST_IDS_KEY = 'wl_customer_waitlist_ids';
const MY_PHONE_KEY = 'wl_customer_phone';

function getTodayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getSeedBookings(): Booking[] {
  const today = getTodayStr(0);
  const tomorrow = getTodayStr(1);
  return [
    {
      id: 'seed-1',
      code: 'SC-2041',
      serviceId: BRAND.services[0].id,
      serviceName: BRAND.services[0].name,
      servicePrice: BRAND.services[0].price,
      durationMinutes: BRAND.services[0].durationMinutes,
      barberId: BRAND.staff[0].id,
      barberName: BRAND.staff[0].name,
      date: today,
      time: '11:00',
      customerName: 'Saud Al-Mansour',
      customerPhone: '+966 55 441 9021',
      customerEmail: 'saud.mansour@example.com',
      customerNotes: 'Low drop skin fade on sides, leave top textured with crisp hairline.',
      depositAmount: Math.round((BRAND.services[0].price * BRAND.depositPercentage) / 100),
      paystackRef: 'PSK-SEED-2041',
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'seed-2',
      code: 'SC-3819',
      serviceId: BRAND.services[1].id,
      serviceName: BRAND.services[1].name,
      servicePrice: BRAND.services[1].price,
      durationMinutes: BRAND.services[1].durationMinutes,
      barberId: BRAND.staff[1].id,
      barberName: BRAND.staff[1].name,
      date: today,
      time: '14:00',
      customerName: 'Zaid Al-Dosari',
      customerPhone: '+966 50 112 3344',
      customerEmail: 'zaid.dosari@example.com',
      depositAmount: Math.round((BRAND.services[1].price * BRAND.depositPercentage) / 100),
      paystackRef: 'PSK-SEED-3819',
      status: 'completed',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'seed-3',
      code: 'SC-5512',
      serviceId: BRAND.services[0].id,
      serviceName: BRAND.services[0].name,
      servicePrice: BRAND.services[0].price,
      durationMinutes: BRAND.services[0].durationMinutes,
      barberId: BRAND.staff[2].id,
      barberName: BRAND.staff[2].name,
      date: tomorrow,
      time: '10:30',
      customerName: 'Hamza Siddiqui',
      customerPhone: '+966 54 778 9900',
      customerEmail: 'hamza.siddiqui@example.com',
      depositAmount: Math.round((BRAND.services[0].price * BRAND.depositPercentage) / 100),
      paystackRef: 'PSK-SEED-5512',
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    },
  ];
}

export function loadBookings(): Booking[] {
  try {
    const raw = localStorage.getItem(BOOKINGS_KEY);
    if (!raw) {
      const seed = getSeedBookings();
      localStorage.setItem(BOOKINGS_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw) as Booking[];
  } catch {
    return getSeedBookings();
  }
}

export function saveBookings(bookings: Booking[]): void {
  localStorage.setItem(BOOKINGS_KEY, JSON.stringify(bookings));
}

const DEFAULT_PROMO_CODES = [
  {
    code: 'FIRSTCUT',
    discountPercent: 15,
    description: 'Welcome 15% off first booking',
    active: true,
    weekdaysOnly: false,
  },
  {
    code: 'MIDWEEK20',
    discountPercent: 20,
    description: 'Mon–Thu off-peak special',
    active: true,
    weekdaysOnly: true,
  },
];

const DEFAULT_CUSTOMER_NOTES = {
  'tel:966554419021': {
    clientKey: 'tel:966554419021',
    customerName: 'Saud Al-Mansour',
    customerPhone: '+966 55 441 9021',
    formula: '0.5 low skin fade, razor crisp front line, #2.5 on top, cool aftershave balm.',
    updatedAt: new Date().toISOString(),
  },
};

function normalizeAdminEmails(raw?: string[]): string[] {
  const primary = BRAND.ownerEmail.trim().toLowerCase();
  const extra = (raw || [])
    .map((e) => e.trim().toLowerCase())
    .filter((e) => Boolean(e) && e.includes('@'));
  return Array.from(new Set([primary, ...extra]));
}

function getDefaultSettings(): ShopSettings {
  return {
    services: hydrateServicesWithImages(BRAND.services),
    addOns: BRAND.addOns,
    staff: hydrateStaffWithPortfolios(BRAND.staff),
    styleGallery: getDefaultStyleGallery(),
    openingHours: BRAND.openingHours,
    closedDays: BRAND.closedDays,
    blockedDates: [],
    holidayDates: [],
    depositEnabled: true,
    depositType: 'percentage',
    depositPercentage: BRAND.depositPercentage,
    depositFixedAmount: 20,
    allowPayOnArrival: BRAND.allowPayOnArrival,
    paymentMethods: {
      paystack: true,
      payOnArrival: BRAND.allowPayOnArrival,
      bankTransfer: false,
      bankAccountDetails: `${BRAND.businessName} · Al Rajhi Bank · SA03 8000 0000 6080 1016 7519`,
    },
    homeServiceEnabled: BRAND.homeService.enabled,
    homeServiceFee: BRAND.homeService.fee,
    homeServiceZones: BRAND.homeService.zones,
    loyaltyConfig: BRAND.loyalty,
    featureFlags: { ...DEFAULT_FEATURE_FLAGS },
    giftCards: [],
    faqs: BRAND.faqs,
    emailCampaigns: [],
    connectLinks: {
      instagramUrl: BRAND.social.instagramUrl,
      tiktokUrl: BRAND.social.tiktokUrl,
      googleBusinessUrl: BRAND.social.googleBusinessUrl,
      websiteUrl: BRAND.social.websiteUrl,
      whatsappNumber: BRAND.social.whatsappNumber,
      phoneNumber: BRAND.social.phoneNumber,
    },
    adminEmails: normalizeAdminEmails(),
    reminderTemplates: {
      before30m: BRAND.reminders.templates.before30m,
      before24h: BRAND.reminders.templates.before24h,
      before2h: BRAND.reminders.templates.before2h,
      thankYou: BRAND.reminders.templates.thankYou,
    },
    reminderConfig: {
      channel: BRAND.reminders.channel as 'WhatsApp' | 'SMS' | 'Email',
      timezone: BRAND.reminders.timezone || 'Asia/Riyadh',
      send30mBefore: true,
      shortLeadMinutes: 30,
      send24hBefore: true,
      longLeadHours: 24,
      send2hBefore: true,
      sendThankYouAfter: true,
      autoSkipCancelled: true,
      autoNotifyWaitlist: true,
      noShowRiskAlerts: true,
      whatsappTemplateName: BRAND.reminders.whatsappTemplateName || 'appointment_reminder',
      ownerAlertsEnabled: true,
      alertOnNewBooking: true,
      alertOnCancellation: true,
      alertOnRefundRequest: true,
      ownerAlertEmail: BRAND.ownerEmail,
    },
    soundNotificationConfig: {
      soundEnabled: true,
      vibrationEnabled: true,
      completeBookingSoundAndVibrate: true,
      pwaBarEnabled: true,
    },
    promoCodes: DEFAULT_PROMO_CODES,
    customerNotes: DEFAULT_CUSTOMER_NOTES,
  };
}

export function hydrateSettings(parsed: Partial<ShopSettings>): ShopSettings {
  const defaults = getDefaultSettings();
  const brandById = new Map(BRAND.services.map((s) => [s.id, s]));
  const hydratedServices = hydrateServicesWithImages(
    (parsed.services || BRAND.services).map((svc) => {
      const def = brandById.get(svc.id);
      return {
        ...svc,
        vipPrice: svc.vipPrice ?? def?.vipPrice ?? Math.round(svc.price * 1.5),
        isVipOnly: svc.isVipOnly ?? def?.isVipOnly,
        imageUrl: svc.imageUrl !== undefined ? svc.imageUrl : def?.imageUrl,
      };
    })
  );
  const homeEnabled =
    typeof parsed.featureFlags?.homeService === 'boolean'
      ? parsed.featureFlags.homeService
      : parsed.homeServiceEnabled ?? defaults.homeServiceEnabled;

  const payOnArrivalResolved =
    parsed.paymentMethods?.payOnArrival ??
    parsed.allowPayOnArrival ??
    defaults.paymentMethods?.payOnArrival ??
    false;

  const paymentMethods = {
    paystack: parsed.paymentMethods?.paystack ?? defaults.paymentMethods?.paystack ?? true,
    payOnArrival: payOnArrivalResolved,
    bankTransfer: parsed.paymentMethods?.bankTransfer ?? defaults.paymentMethods?.bankTransfer ?? false,
    bankAccountDetails:
      parsed.paymentMethods?.bankAccountDetails ??
      defaults.paymentMethods?.bankAccountDetails ??
      `${BRAND.businessName} · Al Rajhi Bank · SA03 8000 0000 6080 1016 7519`,
  };

  return {
    ...defaults,
    ...parsed,
    services: hydratedServices,
    addOns: parsed.addOns ?? defaults.addOns,
    staff: hydrateStaffWithPortfolios(parsed.staff ?? BRAND.staff),
    styleGallery: hydrateStyleGallery(parsed.styleGallery),
    blockedDates: Array.isArray(parsed.blockedDates) ? parsed.blockedDates : defaults.blockedDates,
    holidayDates: Array.isArray(parsed.holidayDates)
      ? parsed.holidayDates
          .filter(
            (h): h is HolidayDate =>
              Boolean(h && typeof h.date === 'string' && typeof h.name === 'string')
          )
          .map((h) => ({
            id: h.id || `hol-${h.date}`,
            date: h.date.trim(),
            name: h.name.trim(),
            recurringYearly: Boolean(h.recurringYearly),
          }))
      : defaults.holidayDates,
    depositEnabled: parsed.depositEnabled ?? defaults.depositEnabled,
    depositType: parsed.depositType ?? defaults.depositType,
    depositPercentage: parsed.depositPercentage ?? defaults.depositPercentage,
    depositFixedAmount: parsed.depositFixedAmount ?? defaults.depositFixedAmount,
    allowPayOnArrival: payOnArrivalResolved,
    paymentMethods,
    homeServiceEnabled: homeEnabled,
    homeServiceFee: parsed.homeServiceFee ?? defaults.homeServiceFee,
    homeServiceZones: parsed.homeServiceZones ?? defaults.homeServiceZones,
    loyaltyConfig: parsed.loyaltyConfig ?? defaults.loyaltyConfig,
    featureFlags: {
      ...DEFAULT_FEATURE_FLAGS,
      ...(parsed.featureFlags || {}),
      homeService: Boolean(homeEnabled),
    },
    giftCards: parsed.giftCards ?? defaults.giftCards,
    faqs: parsed.faqs && parsed.faqs.length > 0 ? parsed.faqs : defaults.faqs,
    emailCampaigns: parsed.emailCampaigns ?? defaults.emailCampaigns,
    connectLinks: {
      ...defaults.connectLinks,
      ...(parsed.connectLinks || {}),
    },
    adminEmails: normalizeAdminEmails(parsed.adminEmails),
    reminderTemplates: {
      ...defaults.reminderTemplates!,
      ...(parsed.reminderTemplates || {}),
    },
    reminderConfig: {
      ...defaults.reminderConfig!,
      ...(parsed.reminderConfig || {}),
    },
    soundNotificationConfig: {
      ...defaults.soundNotificationConfig!,
      ...(parsed.soundNotificationConfig || {}),
    },
    promoCodes: parsed.promoCodes ?? defaults.promoCodes,
    customerNotes: parsed.customerNotes ?? defaults.customerNotes,
  };
}

export function loadSettings(): ShopSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      const defaults = getDefaultSettings();
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw) as Partial<ShopSettings>;
    return hydrateSettings(parsed);
  } catch {
    return getDefaultSettings();
  }
}

export function saveSettings(settings: ShopSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadReminders(): ReminderLog[] {
  try {
    const raw = localStorage.getItem(REMINDERS_KEY);
    if (!raw) {
      const seedBookings = loadBookings();
      const logs = seedBookings.flatMap((b) =>
        buildReminderLogs(b, BRAND.businessName, BRAND.reminders.channel as 'WhatsApp' | 'SMS')
      );
      localStorage.setItem(REMINDERS_KEY, JSON.stringify(logs));
      return logs;
    }
    return JSON.parse(raw) as ReminderLog[];
  } catch {
    return [];
  }
}

export function saveReminders(logs: ReminderLog[]): void {
  localStorage.setItem(REMINDERS_KEY, JSON.stringify(logs));
}

// ============================================================================
// FIRESTORE REAL-TIME SYNC HELPERS
// ============================================================================

export function subscribeToBookings(
  onUpdate: (bookings: Booking[]) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, 'bookings'),
    (snapshot) => {
      if (snapshot.empty) {
        const hasArchiveOrReset =
          Object.keys(loadMonthlySummaries()).length > 0 || Boolean(loadSettings().activeSoftReset);
        if (!hasArchiveOrReset) return;
      }
      const items = snapshot.docs.map((d) => d.data() as Booking);
      saveBookings(items);
      onUpdate(items);
    },
    () => {
      // Fallback to localStorage if Firestore rules block unauthenticated reads
    }
  );
}

export function subscribeToSettings(
  onUpdate: (settings: ShopSettings) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    doc(db, 'settings', 'shop'),
    (snapshot) => {
      if (!snapshot.exists()) return;
      const hydrated = hydrateSettings(snapshot.data() as Partial<ShopSettings>);
      saveSettings(hydrated);
      onUpdate(hydrated);
    },
    () => {
      // Fallback to localStorage
    }
  );
}

export async function createBookingInFirestore(
  booking: Booking,
  reminders: ReminderLog[]
): Promise<void> {
  if (!db) return;
  const firestore = db;
  try {
    await setDoc(doc(firestore, 'bookings', booking.id), booking);
    await Promise.all(
      reminders.map((r) => setDoc(doc(firestore, 'reminders', r.id), r))
    );
  } catch {
    // Local cache already updated
  }
}

export async function updateBookingStatusInFirestore(
  bookingId: string,
  status: BookingStatus
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), { status });
  } catch {
    // Local cache already updated
  }
}

export async function checkInBookingInFirestore(
  bookingId: string,
  checkedInAt: string
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), { checkedInAt });
  } catch {
    // Local cache already updated
  }
}

export async function rescheduleBookingInFirestore(
  bookingId: string,
  date: string,
  time: string
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), { date, time });
  } catch {
    // Local cache already updated
  }
}

export async function saveSettingsInFirestore(
  settings: ShopSettings
): Promise<void> {
  if (!db) return;
  try {
    await setDoc(doc(db, 'settings', 'shop'), settings);
  } catch {
    // Local cache already updated
  }
}

export async function markReminderSentInFirestore(
  reminderId: string
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'reminders', reminderId), {
      sent: true,
      sentAt: new Date().toISOString(),
    });
  } catch {
    // Local cache already updated
  }
}

export async function createReminderInFirestore(reminder: ReminderLog): Promise<void> {
  if (!db) return;
  try {
    await setDoc(doc(db, 'reminders', reminder.id), reminder);
  } catch {
    // Local cache already updated
  }
}

export async function seedFirestoreIfEmpty(): Promise<void> {
  if (!db) return;
  const firestore = db;
  try {
    const snap = await getDocs(collection(firestore, 'bookings'));
    if (snap.empty) {
      const seed = loadBookings();
      await Promise.all(seed.map((b) => setDoc(doc(firestore, 'bookings', b.id), b)));
    }
  } catch {
    // Ignore if rules require auth
  }
}

// ============================================================================
// CUSTOMER LOCAL DEVICE MEMORY (NO CODE NEEDED ON RETURN)
// ============================================================================

export function getSavedBookingIds(): string[] {
  try {
    const raw = localStorage.getItem(MY_BOOKINGS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function rememberBookingId(bookingId: string): void {
  try {
    const current = getSavedBookingIds();
    if (!current.includes(bookingId)) {
      current.unshift(bookingId);
      localStorage.setItem(MY_BOOKINGS_KEY, JSON.stringify(current));
    }
  } catch {
    // ignore
  }
}

export function getSavedCustomerPhone(): string {
  try {
    return localStorage.getItem(MY_PHONE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveCustomerPhone(phone: string): void {
  try {
    if (phone) localStorage.setItem(MY_PHONE_KEY, phone.trim());
  } catch {
    // ignore
  }
}

export function getSavedWaitlistIds(): string[] {
  try {
    const raw = localStorage.getItem(MY_WAITLIST_IDS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function rememberWaitlistId(waitlistId: string): void {
  try {
    const current = getSavedWaitlistIds();
    if (!current.includes(waitlistId)) {
      current.unshift(waitlistId);
      localStorage.setItem(MY_WAITLIST_IDS_KEY, JSON.stringify(current));
    }
  } catch {
    // ignore
  }
}

// ============================================================================
// REFUND WORKFLOW
// ============================================================================

export async function requestRefundInFirestore(
  bookingId: string,
  reason: string,
  bankDetails: string
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      refundStatus: 'requested',
      refundReason: reason,
      refundBankDetails: bankDetails,
      refundRequestedAt: new Date().toISOString(),
    });
  } catch {
    // Local cache updated
  }
}

export async function resolveRefundInFirestore(
  bookingId: string,
  status: 'refunded' | 'rejected',
  adminNote?: string
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      refundStatus: status,
      refundResolvedAt: new Date().toISOString(),
      ...(adminNote ? { refundAdminNote: adminNote } : {}),
      ...(status === 'refunded' ? { status: 'cancelled' } : {}),
    });
  } catch {
    // Local cache updated
  }
}

// ============================================================================
// REAL-TIME IN-APP CHAT (BARBER <-> CUSTOMER)
// ============================================================================

export function loadAllChatMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHATS_KEY);
    if (!raw) {
      const seed: ChatMessage[] = [
        {
          id: 'msg-seed-1',
          bookingId: 'seed-1',
          sender: 'barber',
          senderName: 'Fahad Al-Qahtani',
          text: 'Marhaba Saud! Looking forward to your Precision Skin Fade at Smartcuts Ghirnatah. Customer parking is right in front of the shop.',
          createdAt: new Date(Date.now() - 3600000).toISOString(),
        },
      ];
      localStorage.setItem(CHATS_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw) as ChatMessage[];
  } catch {
    return [];
  }
}

export function saveAllChatMessages(messages: ChatMessage[]): void {
  try {
    localStorage.setItem(CHATS_KEY, JSON.stringify(messages));
  } catch {
    // ignore
  }
}

export async function sendChatMessageInFirestore(message: ChatMessage): Promise<void> {
  if (!db) return;
  try {
    await setDoc(doc(db, 'messages', message.id), message);
  } catch {
    // Local cache updated
  }
}

export async function markChatMessagesReadInFirestore(
  messageIds: string[],
  readAt: string
): Promise<void> {
  if (!db || messageIds.length === 0) return;
  const firestore = db;
  try {
    await Promise.all(
      messageIds.map((id) => updateDoc(doc(firestore, 'messages', id), { readAt }))
    );
  } catch {
    // Local cache updated
  }
}

const TYPING_KEY_PREFIX = 'wl_barber_chat_typing_';

export function publishChatTypingState(
  bookingId: string,
  senderRole: 'customer' | 'barber',
  isTyping: boolean
): void {
  const key = `${TYPING_KEY_PREFIX}${bookingId}_${senderRole}`;
  const payload = isTyping ? JSON.stringify({ isTyping: true, updatedAt: Date.now() }) : '';
  try {
    if (isTyping) {
      localStorage.setItem(key, payload);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel('wl_barber_chat_typing');
      bc.postMessage({ bookingId, senderRole, isTyping, updatedAt: Date.now() });
      bc.close();
    } catch {
      // ignore BroadcastChannel errors
    }
  }
  if (db) {
    try {
      void setDoc(
        doc(db, 'chatTyping', `${bookingId}_${senderRole}`),
        {
          bookingId,
          senderRole,
          isTyping,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    } catch {
      // ignore
    }
  }
}

export function subscribeToChatTypingState(
  bookingId: string,
  watchRole: 'customer' | 'barber',
  onChange: (isTyping: boolean) => void
): () => void {
  const key = `${TYPING_KEY_PREFIX}${bookingId}_${watchRole}`;

  const evaluateLocal = () => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        onChange(false);
        return;
      }
      const parsed = JSON.parse(raw) as { isTyping?: boolean; updatedAt?: number };
      const fresh = Boolean(parsed.isTyping && parsed.updatedAt && Date.now() - parsed.updatedAt < 4000);
      onChange(fresh);
    } catch {
      onChange(false);
    }
  };

  evaluateLocal();

  const onStorage = (e: StorageEvent) => {
    if (e.key === key) evaluateLocal();
  };
  window.addEventListener('storage', onStorage);

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel('wl_barber_chat_typing');
      bc.onmessage = (ev: MessageEvent<{ bookingId?: string; senderRole?: string; isTyping?: boolean }>) => {
        if (ev.data?.bookingId === bookingId && ev.data?.senderRole === watchRole) {
          onChange(Boolean(ev.data.isTyping));
        }
      };
    } catch {
      bc = null;
    }
  }

  let unsubFirestore: Unsubscribe = () => {};
  if (db) {
    unsubFirestore = onSnapshot(
      doc(db, 'chatTyping', `${bookingId}_${watchRole}`),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as { isTyping?: boolean; updatedAt?: number };
        const fresh = Boolean(data.isTyping && data.updatedAt && Date.now() - data.updatedAt < 4500);
        onChange(fresh);
      },
      () => {}
    );
  }

  return () => {
    window.removeEventListener('storage', onStorage);
    if (bc) bc.close();
    unsubFirestore();
  };
}

export function subscribeToAllChatMessages(
  onUpdate: (messages: ChatMessage[]) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, 'messages'),
    (snapshot) => {
      if (snapshot.empty) return;
      const items = snapshot.docs.map((d) => d.data() as ChatMessage);
      saveAllChatMessages(items);
      onUpdate(items);
    },
    () => {
      // Fallback to localStorage
    }
  );
}

// ============================================================================
// BOOKING REVIEWS, TIPS & RE-CUT CYCLE PERSISTENCE
// ============================================================================

export async function updateBookingReviewInFirestore(
  bookingId: string,
  rating: number,
  reviewText: string,
  reviewedAt: string
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      rating,
      reviewText,
      reviewedAt,
    });
  } catch {
    // Local cache already updated
  }
}

export async function updateBookingTipInFirestore(
  bookingId: string,
  tipAmount: number
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), { tipAmount });
  } catch {
    // Local cache already updated
  }
}

export async function updateBookingRecutCycleInFirestore(
  bookingId: string,
  recutCycleDays: number
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), { recutCycleDays });
  } catch {
    // Local cache already updated
  }
}

export async function updateBookingNotesInFirestore(
  bookingId: string,
  customerNotes: string
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), { customerNotes });
  } catch {
    // Local cache already updated
  }
}

// ============================================================================
// LIVE CHAIR QUEUE (WALK-IN WAITLIST)
// ============================================================================

export function loadQueue(): QueueEntry[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueueEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveQueue(entries: QueueEntry[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage errors
  }
}

export async function upsertQueueEntryInFirestore(entry: QueueEntry): Promise<void> {
  if (!db) return;
  try {
    await setDoc(doc(db, 'queue', entry.id), entry, { merge: true });
  } catch {
    // Local cache already updated
  }
}

export async function updateQueueStatusInFirestore(
  entryId: string,
  status: QueueStatus
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'queue', entryId), { status });
  } catch {
    // Local cache already updated
  }
}

export function subscribeToQueue(
  onUpdate: (entries: QueueEntry[]) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, 'queue'),
    (snapshot) => {
      if (snapshot.empty) return;
      const items = snapshot.docs.map((d) => d.data() as QueueEntry);
      saveQueue(items);
      onUpdate(items);
    },
    () => {
      // Fallback to localStorage
    }
  );
}

// ============================================================================
// SLOT WAITLIST (AUTOMATED OPENING ALERTS)
// ============================================================================

export function loadWaitlist(): WaitlistEntry[] {
  try {
    const raw = localStorage.getItem(WAITLIST_KEY);
    return raw ? (JSON.parse(raw) as WaitlistEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveWaitlist(entries: WaitlistEntry[]): void {
  try {
    localStorage.setItem(WAITLIST_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage errors
  }
}

export async function upsertWaitlistEntryInFirestore(entry: WaitlistEntry): Promise<void> {
  if (!db) return;
  try {
    await setDoc(doc(db, 'waitlist', entry.id), entry, { merge: true });
  } catch {
    // Local cache already updated
  }
}

export async function updateWaitlistEntryInFirestore(
  entryId: string,
  updates: Partial<{
    status: WaitlistStatus;
    notifiedSlot: string;
    notifiedAt: string;
    notificationMessage: string;
  }>
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'waitlist', entryId), updates);
  } catch {
    // Local cache already updated
  }
}

export function subscribeToWaitlist(
  onUpdate: (entries: WaitlistEntry[]) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, 'waitlist'),
    (snapshot) => {
      if (snapshot.empty) return;
      const items = snapshot.docs.map((d) => d.data() as WaitlistEntry);
      saveWaitlist(items);
      onUpdate(items);
    },
    () => {
      // Fallback to localStorage
    }
  );
}

// ============================================================================
// MEMBER SIGN-UP & PROFILE PERSISTENCE
// ============================================================================

const CURRENT_MEMBER_KEY = 'wl_barber_current_member_v1';
const MEMBERS_LIST_KEY = 'wl_barber_members_v1';
const PENDING_REFERRAL_KEY = 'wl_pending_referral_code';

export function loadPendingReferralCode(): string {
  try {
    return localStorage.getItem(PENDING_REFERRAL_KEY) || '';
  } catch {
    return '';
  }
}

export function savePendingReferralCode(code: string | null): void {
  try {
    if (!code || !code.trim()) {
      localStorage.removeItem(PENDING_REFERRAL_KEY);
    } else {
      localStorage.setItem(PENDING_REFERRAL_KEY, code.trim().toUpperCase());
    }
  } catch {
    // ignore storage errors
  }
}

interface StoredMemberRecord extends MemberProfile {
  passwordHash: string;
}

function encodePasscode(raw: string): string {
  // Simple deterministic client-side obfuscation for local demo fallback
  return btoa(unescape(encodeURIComponent(`cb_${raw}`)));
}

export function loadCurrentMember(): MemberProfile | null {
  try {
    const raw = localStorage.getItem(CURRENT_MEMBER_KEY);
    return raw ? (JSON.parse(raw) as MemberProfile) : null;
  } catch {
    return null;
  }
}

export function saveCurrentMember(member: MemberProfile | null): void {
  try {
    if (!member) {
      localStorage.removeItem(CURRENT_MEMBER_KEY);
    } else {
      localStorage.setItem(CURRENT_MEMBER_KEY, JSON.stringify(member));
      if (member.phone) saveCustomerPhone(member.phone);
    }
  } catch {
    // ignore storage errors
  }
}

function loadStoredMembers(): StoredMemberRecord[] {
  try {
    const raw = localStorage.getItem(MEMBERS_LIST_KEY);
    return raw ? (JSON.parse(raw) as StoredMemberRecord[]) : [];
  } catch {
    return [];
  }
}

export function loadKnownMembers(): MemberProfile[] {
  return loadStoredMembers().map(({ passwordHash: _ignored, ...rest }) => rest);
}

export function saveKnownMembers(members: MemberProfile[]): void {
  try {
    const existing = loadStoredMembers();
    const hashById = new Map(existing.map((m) => [m.id, m.passwordHash]));
    const nextRecords: StoredMemberRecord[] = members.map((m) => ({
      ...m,
      passwordHash: hashById.get(m.id) || '',
    }));
    localStorage.setItem(MEMBERS_LIST_KEY, JSON.stringify(nextRecords));
  } catch {
    // ignore storage errors
  }
}

export function subscribeToMembers(
  onUpdate: (members: MemberProfile[]) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, 'members'),
    (snapshot) => {
      if (snapshot.empty && !loadSettings().activeSoftReset) return;
      const items = snapshot.docs.map((d) => d.data() as MemberProfile);
      saveKnownMembers(items);
      onUpdate(items);
    },
    () => {
      // Fallback to localStorage
    }
  );
}

export function checkMemberEmailExists(email: string): boolean {
  const emailLower = email.trim().toLowerCase();
  if (!emailLower) return false;
  return loadStoredMembers().some((m) => m.email.toLowerCase() === emailLower);
}

export async function registerLocalMember(input: {
  fullName: string;
  email: string;
  phone: string;
  preferredBarberId: string;
  password: string;
  referredByCode?: string;
}): Promise<{ member?: MemberProfile; error?: string }> {
  const emailLower = input.email.trim().toLowerCase();
  const existing = loadStoredMembers();
  if (existing.some((m) => m.email.toLowerCase() === emailLower)) {
    return { error: 'An account with this email already exists. Try signing in instead.' };
  }

  const profile: MemberProfile = {
    id: `mem-${Date.now()}`,
    fullName: input.fullName.trim(),
    email: emailLower,
    phone: input.phone.trim(),
    preferredBarberId: input.preferredBarberId || 'any',
    ...(input.referredByCode?.trim()
      ? { referredByCode: input.referredByCode.trim().toUpperCase() }
      : {}),
    createdAt: new Date().toISOString(),
  };

  const record: StoredMemberRecord = {
    ...profile,
    passwordHash: encodePasscode(input.password),
  };

  try {
    localStorage.setItem(MEMBERS_LIST_KEY, JSON.stringify([record, ...existing]));
  } catch {
    // ignore
  }
  saveCurrentMember(profile);

  if (db) {
    try {
      await setDoc(doc(db, 'members', profile.id), profile);
    } catch {
      // local cache already updated
    }
  }

  return { member: profile };
}

export function signInLocalMember(
  email: string,
  password: string
): { member?: MemberProfile; error?: string } {
  const emailLower = email.trim().toLowerCase();
  const existing = loadStoredMembers();
  const match = existing.find((m) => m.email.toLowerCase() === emailLower);
  if (!match) {
    return { error: 'No member account found for that email. Please sign up first.' };
  }
  if (match.passwordHash !== encodePasscode(password)) {
    return { error: 'Incorrect password. Please try again.' };
  }
  const profile: MemberProfile = {
    id: match.id,
    fullName: match.fullName,
    email: match.email,
    phone: match.phone,
    preferredBarberId: match.preferredBarberId,
    ...(match.referredByCode ? { referredByCode: match.referredByCode } : {}),
    createdAt: match.createdAt,
  };
  saveCurrentMember(profile);
  return { member: profile };
}

export async function updateCurrentMemberProfile(
  memberId: string,
  updates: Partial<Pick<MemberProfile, 'fullName' | 'phone' | 'preferredBarberId'>>
): Promise<MemberProfile | null> {
  const current = loadCurrentMember();
  if (!current || current.id !== memberId) return null;
  const updatedMember: MemberProfile = {
    ...current,
    ...(updates.fullName !== undefined ? { fullName: updates.fullName.trim() || current.fullName } : {}),
    ...(updates.phone !== undefined ? { phone: updates.phone.trim() } : {}),
    ...(updates.preferredBarberId !== undefined ? { preferredBarberId: updates.preferredBarberId } : {}),
  };
  saveCurrentMember(updatedMember);

  try {
    const existing = loadStoredMembers();
    const nextRecords = existing.map((rec) =>
      rec.id === memberId ? { ...rec, ...updatedMember } : rec
    );
    localStorage.setItem(MEMBERS_LIST_KEY, JSON.stringify(nextRecords));
  } catch {
    // ignore storage errors
  }

  if (db) {
    try {
      await setDoc(doc(db, 'members', memberId), updatedMember, { merge: true });
    } catch {
      // local cache already updated
    }
  }

  return updatedMember;
}

export async function syncGoogleMemberProfile(input: {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  referredByCode?: string;
}): Promise<MemberProfile> {
  const emailLower = input.email.trim().toLowerCase();
  const existingList = loadStoredMembers();
  const existingMatch = existingList.find((m) => m.email.toLowerCase() === emailLower);
  const savedPhone = input.phone?.trim() || existingMatch?.phone || getSavedCustomerPhone();
  const referredByCode = existingMatch?.referredByCode || input.referredByCode?.trim().toUpperCase();

  const profile: MemberProfile = {
    id: input.uid,
    fullName: input.fullName.trim() || existingMatch?.fullName || 'Smartcuts Member',
    email: emailLower,
    phone: savedPhone,
    preferredBarberId: existingMatch?.preferredBarberId || 'any',
    ...(referredByCode ? { referredByCode } : {}),
    createdAt: existingMatch?.createdAt || new Date().toISOString(),
  };

  try {
    const updatedList: StoredMemberRecord[] = existingMatch
      ? existingList.map((m) =>
          m.email.toLowerCase() === emailLower
            ? { ...m, ...profile }
            : m
        )
      : [{ ...profile, passwordHash: '' }, ...existingList];
    localStorage.setItem(MEMBERS_LIST_KEY, JSON.stringify(updatedList));
  } catch {
    // ignore storage errors
  }

  saveCurrentMember(profile);

  if (db) {
    try {
      await setDoc(doc(db, 'members', profile.id), profile, { merge: true });
    } catch {
      // local cache already updated
    }
  }

  return profile;
}

// ============================================================================
// OWNER SESSION & CREDENTIAL VERIFICATION
// ============================================================================

const OWNER_AUTH_KEY = 'wl_owner_authed';
const OWNER_SESSION_INFO_KEY = 'wl_owner_session_info';

export function isOwnerEmail(email: string, adminEmails?: string[]): boolean {
  const target = email.trim().toLowerCase();
  if (!target) return false;
  return normalizeAdminEmails(adminEmails).includes(target);
}

export function isOwnerAuthenticated(): boolean {
  try {
    return sessionStorage.getItem(OWNER_AUTH_KEY) === 'true';
  } catch {
    return false;
  }
}

export function getOwnerSessionInfo(): OwnerSessionInfo | null {
  try {
    if (!isOwnerAuthenticated()) return null;
    const raw = sessionStorage.getItem(OWNER_SESSION_INFO_KEY);
    if (!raw) {
      return { role: 'owner', authenticatedAt: new Date().toISOString() };
    }
    const parsed = JSON.parse(raw) as OwnerSessionInfo;
    if (parsed && (parsed.role === 'owner' || parsed.role === 'tester')) {
      return parsed;
    }
    return { role: 'owner', authenticatedAt: new Date().toISOString() };
  } catch {
    return isOwnerAuthenticated()
      ? { role: 'owner', authenticatedAt: new Date().toISOString() }
      : null;
  }
}

export function isOwnerSessionTester(): boolean {
  return getOwnerSessionInfo()?.role === 'tester';
}

export function setOwnerAuthenticated(
  authed: boolean,
  sessionInfo?: OwnerSessionInfo
): void {
  try {
    if (authed) {
      sessionStorage.setItem(OWNER_AUTH_KEY, 'true');
      const nextInfo: OwnerSessionInfo = sessionInfo || {
        role: 'owner',
        authenticatedAt: new Date().toISOString(),
      };
      sessionStorage.setItem(OWNER_SESSION_INFO_KEY, JSON.stringify(nextInfo));
    } else {
      sessionStorage.removeItem(OWNER_AUTH_KEY);
      sessionStorage.removeItem(OWNER_SESSION_INFO_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function verifyOwnerSignIn(
  email: string,
  password: string,
  pin: string,
  customPin?: string,
  adminEmails?: string[]
): { ok: boolean; error?: string } {
  if (!isOwnerEmail(email, adminEmails)) {
    return { ok: false, error: 'This email is not authorized for owner access.' };
  }
  if (password !== BRAND.ownerPassword) {
    return { ok: false, error: 'Incorrect owner password.' };
  }
  const expectedPin = (customPin || BRAND.ownerPin).trim();
  if (pin.trim() !== expectedPin) {
    return { ok: false, error: 'Incorrect security PIN.' };
  }
  setOwnerAuthenticated(true, {
    role: 'owner',
    authenticatedAt: new Date().toISOString(),
  });
  return { ok: true };
}

// ============================================================================
// DATA & ACCOUNT PERSISTENCE (MONTHLY SUMMARIES, AUDIT LOGS, 7-DAY BACKUP)
// ============================================================================

const MONTHLY_SUMMARIES_KEY = 'wl_barber_monthly_summaries_v1';
const ACTIVITY_LOGS_KEY = 'wl_barber_activity_logs_v1';
const SOFT_RESET_BACKUP_KEY = 'wl_barber_soft_reset_backup_v1';

export function loadMonthlySummaries(): Record<string, MonthlyArchiveSummary> {
  try {
    const raw = localStorage.getItem(MONTHLY_SUMMARIES_KEY);
    if (raw) {
      return JSON.parse(raw) as Record<string, MonthlyArchiveSummary>;
    }
    const settingsSummaries = loadSettings().monthlySummaries;
    return settingsSummaries || {};
  } catch {
    return {};
  }
}

export function saveMonthlySummaries(summaries: Record<string, MonthlyArchiveSummary>): void {
  try {
    localStorage.setItem(MONTHLY_SUMMARIES_KEY, JSON.stringify(summaries));
  } catch {
    // ignore storage errors
  }
}

export function subscribeToMonthlySummaries(
  onUpdate: (summaries: Record<string, MonthlyArchiveSummary>) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, 'monthlySummaries'),
    (snapshot) => {
      if (snapshot.empty) return;
      const map: Record<string, MonthlyArchiveSummary> = {};
      snapshot.docs.forEach((d) => {
        map[d.id] = d.data() as MonthlyArchiveSummary;
      });
      saveMonthlySummaries(map);
      onUpdate(map);
    },
    () => {
      // Fallback to local cache
    }
  );
}

export function loadActivityLogs(): ActivityLogEntry[] {
  try {
    const raw = localStorage.getItem(ACTIVITY_LOGS_KEY);
    return raw ? (JSON.parse(raw) as ActivityLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveActivityLogs(logs: ActivityLogEntry[]): void {
  try {
    localStorage.setItem(ACTIVITY_LOGS_KEY, JSON.stringify(logs.slice(0, 200)));
  } catch {
    // ignore storage errors
  }
}

export async function appendActivityLog(entry: ActivityLogEntry): Promise<ActivityLogEntry[]> {
  const next = [entry, ...loadActivityLogs()].slice(0, 200);
  saveActivityLogs(next);
  if (db) {
    try {
      await setDoc(doc(db, 'activityLogs', entry.id), entry);
    } catch {
      // Local cache already updated
    }
  }
  return next;
}

export function subscribeToActivityLogs(
  onUpdate: (logs: ActivityLogEntry[]) => void
): Unsubscribe {
  if (!db) return () => {};
  const q = query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) return;
      const items = snapshot.docs.map((d) => d.data() as ActivityLogEntry);
      saveActivityLogs(items);
      onUpdate(items);
    },
    () => {
      // Fallback to localStorage
    }
  );
}

export function loadSoftDeleteBackup(): SoftDeleteRecoveryRecord | null {
  try {
    const raw = localStorage.getItem(SOFT_RESET_BACKUP_KEY);
    return raw ? (JSON.parse(raw) as SoftDeleteRecoveryRecord) : null;
  } catch {
    return null;
  }
}

export function saveSoftDeleteBackup(backup: SoftDeleteRecoveryRecord | null): void {
  try {
    if (!backup) {
      localStorage.removeItem(SOFT_RESET_BACKUP_KEY);
    } else {
      localStorage.setItem(SOFT_RESET_BACKUP_KEY, JSON.stringify(backup));
    }
  } catch {
    // ignore storage errors
  }
}

export function getActiveOwnerActorEmail(): string {
  const sessionInfo = getOwnerSessionInfo();
  if (sessionInfo?.role === 'tester') {
    return `tester:${sessionInfo.label || 'preview'}`;
  }
  const firebaseEmail = auth?.currentUser?.email?.trim().toLowerCase();
  if (firebaseEmail) return firebaseEmail;
  return BRAND.ownerEmail;
}

export async function verifyOwnerReauth(input: {
  password: string;
  pin: string;
  customPin?: string;
}): Promise<{ ok: boolean; actorEmail: string; error?: string }> {
  const actorEmail = getActiveOwnerActorEmail();
  const expectedPin = (input.customPin || BRAND.ownerPin).trim();
  if (input.pin.trim() !== expectedPin) {
    return { ok: false, actorEmail, error: 'Incorrect security PIN.' };
  }

  const user = auth?.currentUser;
  const usesPasswordProvider = Boolean(
    user?.email && user.providerData.some((p) => p.providerId === 'password')
  );

  if (usesPasswordProvider && user?.email) {
    try {
      const cred = EmailAuthProvider.credential(user.email, input.password);
      await reauthenticateWithCredential(user, cred);
      return { ok: true, actorEmail: user.email.toLowerCase() };
    } catch {
      if (input.password !== BRAND.ownerPassword) {
        return { ok: false, actorEmail, error: 'Incorrect owner password.' };
      }
    }
  } else if (input.password !== BRAND.ownerPassword) {
    return { ok: false, actorEmail, error: 'Incorrect owner password.' };
  }

  return { ok: true, actorEmail };
}

function canCallCloudFunctionsAsOwner(): boolean {
  return Boolean(functionsInstance && auth?.currentUser?.emailVerified);
}

export async function executeArchiveOldBookings(input: {
  allBookings: Booking[];
  eligibleBookings: Booking[];
  protectedSkippedCount: number;
  cutoffLabel: string;
  fromDate?: string;
  toDate: string;
  existingSummaries: Record<string, MonthlyArchiveSummary>;
  actorEmail: string;
  onProgress?: (progress: BatchProgressState) => void;
}): Promise<{
  nextBookings: Booking[];
  nextSummaries: Record<string, MonthlyArchiveSummary>;
  logEntry: ActivityLogEntry;
}> {
  const nowIso = new Date().toISOString();
  const nextSummaries = mergeBookingsIntoMonthlySummaries(
    input.existingSummaries,
    input.eligibleBookings,
    nowIso
  );
  const eligibleIds = new Set(input.eligibleBookings.map((b) => b.id));
  const nextBookings = input.allBookings.filter((b) => !eligibleIds.has(b.id));

  let usedCloudFn = false;
  if (canCallCloudFunctionsAsOwner() && functionsInstance) {
    try {
      const callable = httpsCallable(functionsInstance, 'archiveAndDeleteBookings');
      const totalBatches = Math.max(1, Math.ceil(input.eligibleBookings.length / 100));
      await runChunkedBatchOperation({
        items: input.eligibleBookings,
        chunkSize: 100,
        onProgress: input.onProgress,
        processChunk: async (chunk, batchIndex) => {
          await callable({
            bookingIds: chunk.map((b) => b.id),
            fromDate: input.fromDate,
            toDate: input.toDate,
            csvExported: true,
            cutoffLabel: input.cutoffLabel,
            writeAuditLog: batchIndex === totalBatches,
          });
        },
      });
      usedCloudFn = true;
    } catch (err) {
      if (!isLocalOrNetworkFallbackAllowed(err)) {
        throw err;
      }
    }
  }

  if (!usedCloudFn) {
    await runChunkedBatchOperation({
      items: input.eligibleBookings,
      chunkSize: 100,
      onProgress: input.onProgress,
      processChunk: async (chunk) => {
        if (db && auth?.currentUser?.emailVerified) {
          const batch = writeBatch(db);
          chunk.forEach((b) => batch.delete(doc(db!, 'bookings', b.id)));
          Object.entries(nextSummaries).forEach(([month, summary]) => {
            batch.set(doc(db!, 'monthlySummaries', month), summary, { merge: true });
          });
          await batch.commit();
        }
      },
    });
  }

  saveBookings(nextBookings);
  saveMonthlySummaries(nextSummaries);

  const logEntry = createActivityLogEntry({
    actorEmail: input.actorEmail,
    action: 'archive_old_bookings',
    summary: `Archived & deleted ${input.eligibleBookings.length} bookings (${input.cutoffLabel}); preserved ${Object.keys(nextSummaries).length} monthly total(s); protected ${input.protectedSkippedCount} booking(s).`,
    affectedCount: input.eligibleBookings.length,
    metadata: { protectedSkipped: input.protectedSkippedCount },
  });

  if (!usedCloudFn) {
    await appendActivityLog(logEntry);
  } else {
    saveActivityLogs([logEntry, ...loadActivityLogs()]);
  }

  return { nextBookings, nextSummaries, logEntry };
}

export async function executeAnonymizeCustomer(input: {
  target: CustomerDirectoryEntry;
  bookings: Booking[];
  members: MemberProfile[];
  waitlist: WaitlistEntry[];
  queueEntries: QueueEntry[];
  chatMessages: ChatMessage[];
  reminders: ReminderLog[];
  customerNotes?: Record<string, CustomerCutNote>;
  actorEmail: string;
  onProgress?: (progress: BatchProgressState) => void;
}): Promise<{
  result: ReturnType<typeof anonymizeCustomerRecords>;
  logEntry: ActivityLogEntry;
}> {
  const result = anonymizeCustomerRecords({
    target: input.target,
    bookings: input.bookings,
    members: input.members,
    waitlist: input.waitlist,
    queueEntries: input.queueEntries,
    chatMessages: input.chatMessages,
    reminders: input.reminders,
    customerNotes: input.customerNotes,
  });

  const allOperationsCount =
    result.updatedBookingIds.length +
    result.removedMemberIds.length +
    result.updatedWaitlistIds.length +
    result.updatedQueueIds.length +
    result.updatedMessageIds.length +
    result.updatedReminderIds.length +
    (result.removedNoteKeys.length > 0 ? 1 : 0);

  const syntheticOps: Array<{ kind: string; id: string }> = [
    ...result.updatedBookingIds.map((id) => ({ kind: 'booking', id })),
    ...result.removedMemberIds.map((id) => ({ kind: 'member', id })),
    ...result.updatedWaitlistIds.map((id) => ({ kind: 'waitlist', id })),
    ...result.updatedQueueIds.map((id) => ({ kind: 'queue', id })),
    ...result.updatedMessageIds.map((id) => ({ kind: 'message', id })),
    ...result.updatedReminderIds.map((id) => ({ kind: 'reminder', id })),
  ];

  let usedCloudFn = false;
  if (canCallCloudFunctionsAsOwner() && functionsInstance) {
    try {
      const callable = httpsCallable(functionsInstance, 'anonymizeCustomerData');
      const totalBatches = Math.max(1, Math.ceil(syntheticOps.length / 100));
      await runChunkedBatchOperation({
        items: syntheticOps.length > 0 ? syntheticOps : [{ kind: 'notes', id: 'settings' }],
        chunkSize: 100,
        onProgress: input.onProgress,
        processChunk: async (chunk, batchIndex) => {
          await callable({
            bookingIds: chunk.filter((o) => o.kind === 'booking').map((o) => o.id),
            memberIds: chunk.filter((o) => o.kind === 'member').map((o) => o.id),
            waitlistIds: chunk.filter((o) => o.kind === 'waitlist').map((o) => o.id),
            queueIds: chunk.filter((o) => o.kind === 'queue').map((o) => o.id),
            messageIds: chunk.filter((o) => o.kind === 'message').map((o) => o.id),
            reminderIds: chunk.filter((o) => o.kind === 'reminder').map((o) => o.id),
            noteKeys: batchIndex === 1 ? result.removedNoteKeys : [],
            anonRefCode: result.anonRefCode,
            writeAuditLog: batchIndex === totalBatches,
          });
        },
      });
      usedCloudFn = true;
    } catch (err) {
      if (!isLocalOrNetworkFallbackAllowed(err)) {
        throw err;
      }
    }
  }

  if (!usedCloudFn) {
    await runChunkedBatchOperation({
      items: syntheticOps,
      chunkSize: 100,
      onProgress: input.onProgress,
      processChunk: async (chunk) => {
        if (db && auth?.currentUser?.emailVerified) {
          const batch = writeBatch(db);
          for (const op of chunk) {
            if (op.kind === 'booking') {
              batch.update(doc(db!, 'bookings', op.id), {
                customerName: 'Anonymized Client',
                customerPhone: 'REDACTED',
                customerEmail: '',
                customerNotes: '',
                homeAddress: '',
                homeLandmark: '',
                refundBankDetails: '',
                customerPushToken: '',
                memberId: '',
              });
            } else if (op.kind === 'member') {
              batch.delete(doc(db!, 'members', op.id));
            } else if (op.kind === 'waitlist') {
              batch.update(doc(db!, 'waitlist', op.id), {
                customerName: 'Anonymized Client',
                customerPhone: 'REDACTED',
                customerEmail: '',
                memberId: '',
              });
            } else if (op.kind === 'queue') {
              batch.update(doc(db!, 'queue', op.id), {
                customerName: 'Anonymized Client',
                customerPhone: 'REDACTED',
                memberId: '',
              });
            } else if (op.kind === 'message') {
              batch.update(doc(db!, 'messages', op.id), { senderName: 'Anonymized Client' });
            } else if (op.kind === 'reminder') {
              batch.update(doc(db!, 'reminders', op.id), {
                customerName: 'Anonymized Client',
                customerPhone: 'REDACTED',
                message: '[Customer details anonymized]',
              });
            }
          }
          await batch.commit();
        }
      },
    });
  }

  saveBookings(result.nextBookings);
  saveKnownMembers(result.nextMembers);
  saveWaitlist(result.nextWaitlist);
  saveQueue(result.nextQueue);
  saveAllChatMessages(result.nextMessages);
  saveReminders(result.nextReminders);

  const logEntry = createActivityLogEntry({
    actorEmail: input.actorEmail,
    action: 'anonymize_customer',
    summary: `Scrubbed personal data for ${result.anonRefCode} across ${result.updatedBookingIds.length} booking(s) & ${result.removedMemberIds.length} member profile(s); anonymous totals retained.`,
    affectedCount: Math.max(1, allOperationsCount),
    metadata: { anonRefCode: result.anonRefCode },
  });

  if (!usedCloudFn) {
    await appendActivityLog(logEntry);
  } else {
    saveActivityLogs([logEntry, ...loadActivityLogs()]);
  }

  return { result, logEntry };
}

export async function executeSoftResetAccount(input: {
  scopes: SoftDeleteScopeKey[];
  confirmShopName: string;
  csvExported: boolean;
  bookings: Booking[];
  members: MemberProfile[];
  waitlist: WaitlistEntry[];
  queueEntries: QueueEntry[];
  reminders: ReminderLog[];
  chatMessages: ChatMessage[];
  settings: ShopSettings;
  actorEmail: string;
  onProgress?: (progress: BatchProgressState) => void;
}): Promise<{
  outcome: ReturnType<typeof applySoftResetSelection>;
  logEntry: ActivityLogEntry;
}> {
  const outcome = applySoftResetSelection({
    scopes: input.scopes,
    bookings: input.bookings,
    members: input.members,
    waitlist: input.waitlist,
    queueEntries: input.queueEntries,
    reminders: input.reminders,
    chatMessages: input.chatMessages,
    settings: input.settings,
    actorEmail: input.actorEmail,
  });

  const totalCount =
    outcome.backup.counts.bookings +
    outcome.backup.counts.members +
    outcome.backup.counts.waitlist +
    outcome.backup.counts.queue +
    outcome.backup.counts.reminders +
    outcome.backup.counts.messages +
    outcome.backup.counts.promos +
    outcome.backup.counts.customerNotes +
    outcome.backup.counts.giftCards;

  const progressSteps = Array.from({ length: Math.max(1, Math.min(5, Math.ceil(totalCount / 5))) }, (_, i) => i);

  let usedCloudFn = false;
  if (canCallCloudFunctionsAsOwner() && functionsInstance) {
    try {
      const callable = httpsCallable(functionsInstance, 'softResetAccount');
      input.onProgress?.({ processed: 1, total: 2, batchIndex: 1, totalBatches: 2, percent: 50 });
      const res = await callable({
        scopes: input.scopes,
        confirmShopName: input.confirmShopName,
        csvExported: input.csvExported,
      });
      const data = res.data as { backupId?: string; recoverUntil?: string } | undefined;
      if (data?.backupId) {
        outcome.backup.id = data.backupId;
        if (outcome.nextSettings.activeSoftReset) {
          outcome.nextSettings.activeSoftReset.id = data.backupId;
        }
      }
      if (data?.recoverUntil) {
        outcome.backup.recoverUntil = data.recoverUntil;
        if (outcome.nextSettings.activeSoftReset) {
          outcome.nextSettings.activeSoftReset.recoverUntil = data.recoverUntil;
        }
      }
      input.onProgress?.({ processed: 2, total: 2, batchIndex: 2, totalBatches: 2, percent: 100 });
      usedCloudFn = true;
    } catch (err) {
      if (!isLocalOrNetworkFallbackAllowed(err)) {
        throw err;
      }
    }
  }

  if (!usedCloudFn) {
    await runChunkedBatchOperation({
      items: progressSteps,
      chunkSize: 1,
      onProgress: input.onProgress,
      processChunk: async (chunk) => {
        if (chunk[0] === 0 && db && auth?.currentUser?.emailVerified) {
          await setDoc(doc(db, 'softDeleteBackups', outcome.backup.id), outcome.backup);
        }
      },
    });
  }

  saveSoftDeleteBackup(outcome.backup);
  saveBookings(outcome.nextBookings);
  saveKnownMembers(outcome.nextMembers);
  saveWaitlist(outcome.nextWaitlist);
  saveQueue(outcome.nextQueue);
  saveReminders(outcome.nextReminders);
  saveAllChatMessages(outcome.nextMessages);
  saveSettings(outcome.nextSettings);
  if (!usedCloudFn) {
    await saveSettingsInFirestore(outcome.nextSettings);
  }

  const logEntry = createActivityLogEntry({
    actorEmail: input.actorEmail,
    action: 'soft_reset_account',
    summary: `Soft-reset scopes (${input.scopes.join(', ')}) with 7-day recovery window until ${outcome.backup.recoverUntil.slice(0, 10)}. Services, staff, branding & settings preserved.`,
    affectedCount: totalCount,
    metadata: { backupId: outcome.backup.id },
  });

  if (!usedCloudFn) {
    await appendActivityLog(logEntry);
  } else {
    saveActivityLogs([logEntry, ...loadActivityLogs()]);
  }

  return { outcome, logEntry };
}

export async function executeRestoreSoftReset(input: {
  backup: SoftDeleteRecoveryRecord;
  currentBookings: Booking[];
  currentMembers: MemberProfile[];
  currentWaitlist: WaitlistEntry[];
  currentQueue: QueueEntry[];
  currentReminders: ReminderLog[];
  currentMessages: ChatMessage[];
  currentSettings: ShopSettings;
  actorEmail: string;
  onProgress?: (progress: BatchProgressState) => void;
}): Promise<{
  restored: ReturnType<typeof restoreFromSoftResetBackup>;
  logEntry: ActivityLogEntry;
}> {
  const restored = restoreFromSoftResetBackup(input);
  if (!restored.ok) {
    throw new Error(restored.error || 'Could not restore soft-delete snapshot.');
  }

  let usedCloudFn = false;
  if (canCallCloudFunctionsAsOwner() && functionsInstance) {
    try {
      const callable = httpsCallable(functionsInstance, 'restoreSoftReset');
      input.onProgress?.({ processed: 1, total: 2, batchIndex: 1, totalBatches: 2, percent: 50 });
      await callable({ backupId: input.backup.id });
      input.onProgress?.({ processed: 2, total: 2, batchIndex: 2, totalBatches: 2, percent: 100 });
      usedCloudFn = true;
    } catch (err) {
      if (!isLocalOrNetworkFallbackAllowed(err)) {
        throw err;
      }
    }
  }

  if (!usedCloudFn) {
    const items: Array<{ col: string; id: string; data: unknown }> = [
      ...restored.nextBookings.map((x) => ({ col: 'bookings', id: x.id, data: x as unknown })),
      ...restored.nextMembers.map((x) => ({ col: 'members', id: x.id, data: x as unknown })),
      ...restored.nextWaitlist.map((x) => ({ col: 'waitlist', id: x.id, data: x as unknown })),
      ...restored.nextQueue.map((x) => ({ col: 'queue', id: x.id, data: x as unknown })),
    ];
    await runChunkedBatchOperation({
      items:
        items.length > 0
          ? items
          : [{ col: 'settings', id: 'shop', data: restored.nextSettings as unknown }],
      chunkSize: 100,
      onProgress: input.onProgress,
      processChunk: async (chunk) => {
        if (db && auth?.currentUser?.emailVerified) {
          const batch = writeBatch(db);
          for (const item of chunk) {
            batch.set(doc(db!, item.col, item.id), item.data as Record<string, unknown>, {
              merge: true,
            });
          }
          await batch.commit();
        }
      },
    });
    if (db && auth?.currentUser?.emailVerified) {
      await deleteDoc(doc(db, 'softDeleteBackups', input.backup.id)).catch(() => {});
    }
  }

  saveSoftDeleteBackup(null);
  saveBookings(restored.nextBookings);
  saveKnownMembers(restored.nextMembers);
  saveWaitlist(restored.nextWaitlist);
  saveQueue(restored.nextQueue);
  saveReminders(restored.nextReminders);
  saveAllChatMessages(restored.nextMessages);
  saveSettings(restored.nextSettings);
  if (!usedCloudFn) {
    await saveSettingsInFirestore(restored.nextSettings);
  }

  const totalRestored =
    (input.backup.counts.bookings || 0) +
    (input.backup.counts.members || 0) +
    (input.backup.counts.waitlist || 0) +
    (input.backup.counts.queue || 0) +
    (input.backup.counts.promos || 0) +
    (input.backup.counts.giftCards || 0);

  const logEntry = createActivityLogEntry({
    actorEmail: input.actorEmail,
    action: 'restore_account_data',
    summary: `Restored ${totalRestored} records from 7-day recovery snapshot (${input.backup.id}).`,
    affectedCount: totalRestored,
    metadata: { backupId: input.backup.id },
  });

  if (!usedCloudFn) {
    await appendActivityLog(logEntry);
  } else {
    saveActivityLogs([logEntry, ...loadActivityLogs()]);
  }

  return { restored, logEntry };
}

export async function executePurgeSoftReset(input: {
  backupId?: string;
  settings: ShopSettings;
  actorEmail: string;
}): Promise<{ nextSettings: ShopSettings; logEntry: ActivityLogEntry }> {
  let usedCloudFn = false;
  if (canCallCloudFunctionsAsOwner() && functionsInstance) {
    try {
      const callable = httpsCallable(functionsInstance, 'purgeExpiredSoftResets');
      await callable({ backupId: input.backupId });
      usedCloudFn = true;
    } catch (err) {
      if (!isLocalOrNetworkFallbackAllowed(err)) {
        throw err;
      }
    }
  }

  if (!usedCloudFn && db && auth?.currentUser?.emailVerified) {
    if (input.backupId) {
      await deleteDoc(doc(db, 'softDeleteBackups', input.backupId)).catch(() => {});
    }
    await updateDoc(doc(db, 'settings', 'shop'), {
      activeSoftReset: deleteField(),
    }).catch(() => {});
  }

  saveSoftDeleteBackup(null);
  const nextSettings: ShopSettings = { ...input.settings, activeSoftReset: null };
  saveSettings(nextSettings);

  const logEntry = createActivityLogEntry({
    actorEmail: input.actorEmail,
    action: 'purge_expired_backup',
    summary: `Permanently purged soft-delete recovery snapshot${input.backupId ? ` (${input.backupId})` : ''}.`,
    affectedCount: 1,
  });

  if (!usedCloudFn) {
    await appendActivityLog(logEntry);
  } else {
    saveActivityLogs([logEntry, ...loadActivityLogs()]);
  }

  return { nextSettings, logEntry };
}

function isLocalOrNetworkFallbackAllowed(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  // Allow clean fallback when Cloud Functions aren't deployed yet in preview or browser is offline
  return (
    code === '' ||
    code.includes('not-found') ||
    code.includes('unavailable') ||
    code.includes('internal') ||
    code.includes('unimplemented')
  );
}


