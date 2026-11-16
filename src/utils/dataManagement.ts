import type {
  ActivityActionType,
  ActivityLogEntry,
  Booking,
  ChatMessage,
  CustomerCutNote,
  MemberProfile,
  MonthlyArchiveSummary,
  MonthlyBarberSummary,
  QueueEntry,
  ReminderLog,
  ShopSettings,
  SoftDeleteRecoveryRecord,
  SoftDeleteScopeKey,
  StaffMember,
  WaitlistEntry,
} from '../types';
import { getBookingNetServiceTotal } from './booking';

export type ArchivePreset = '3m' | '6m' | '12m' | 'custom';

export interface ArchiveRangeSpec {
  preset: ArchivePreset;
  customFromDate?: string;
  customToDate?: string;
}

export const SOFT_DELETE_RECOVERY_DAYS = 7;

export function formatIsoDate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getArchiveCutoffDate(
  preset: Exclude<ArchivePreset, 'custom'>,
  referenceDate: Date = new Date()
): string {
  const d = new Date(referenceDate);
  d.setHours(0, 0, 0, 0);
  const months = preset === '3m' ? 3 : preset === '6m' ? 6 : 12;
  d.setMonth(d.getMonth() - months);
  return formatIsoDate(d);
}

/**
 * Protects bookings that still have pending refunds or unsettled/unpaid deposits.
 */
export function isBookingProtectedFromArchive(booking: Booking): {
  protected: boolean;
  reason?: 'pending_refund' | 'unpaid_deposit';
} {
  if (booking.refundStatus === 'requested') {
    return { protected: true, reason: 'pending_refund' };
  }

  const ref = (booking.paystackRef || '').trim();
  const hasDepositDue = Number(booking.depositAmount || 0) > 0;

  if (hasDepositDue && !ref) {
    return { protected: true, reason: 'unpaid_deposit' };
  }

  const isArrivalOrPendingBank =
    booking.paymentMethodUsed === 'arrival' ||
    ref === 'PAY-ON-ARRIVAL' ||
    ref.startsWith('BANK-PENDING');

  if (
    hasDepositDue &&
    isArrivalOrPendingBank &&
    booking.status !== 'completed' &&
    booking.status !== 'cancelled'
  ) {
    return { protected: true, reason: 'unpaid_deposit' };
  }

  return { protected: false };
}

export function partitionBookingsForArchive(
  bookings: Booking[],
  range: ArchiveRangeSpec,
  referenceDate: Date = new Date()
): {
  eligible: Booking[];
  protectedSkipped: { booking: Booking; reason: 'pending_refund' | 'unpaid_deposit' }[];
  cutoffLabel: string;
  toDate: string;
  fromDate?: string;
} {
  let fromDate: string | undefined;
  let toDate: string;
  let cutoffLabel: string;

  if (range.preset === 'custom') {
    fromDate = range.customFromDate?.trim() || undefined;
    toDate = range.customToDate?.trim() || formatIsoDate(referenceDate);
    cutoffLabel = fromDate ? `${fromDate} to ${toDate}` : `On or before ${toDate}`;
  } else {
    toDate = getArchiveCutoffDate(range.preset, referenceDate);
    cutoffLabel = `On or before ${toDate}`;
  }

  const eligible: Booking[] = [];
  const protectedSkipped: { booking: Booking; reason: 'pending_refund' | 'unpaid_deposit' }[] = [];

  for (const booking of bookings) {
    if (!booking.date) continue;
    const inLowerBound = !fromDate || booking.date >= fromDate;
    const inUpperBound = booking.date <= toDate;
    if (!inLowerBound || !inUpperBound) continue;

    const protection = isBookingProtectedFromArchive(booking);
    if (protection.protected && protection.reason) {
      protectedSkipped.push({ booking, reason: protection.reason });
    } else {
      eligible.push(booking);
    }
  }

  return {
    eligible,
    protectedSkipped,
    cutoffLabel,
    toDate,
    ...(fromDate ? { fromDate } : {}),
  };
}

/**
 * Merges archived bookings into monthly summary buckets so All-Time analytics remain accurate.
 */
export function mergeBookingsIntoMonthlySummaries(
  existingSummaries: Record<string, MonthlyArchiveSummary> = {},
  archivedBookings: Booking[],
  archivedAtIso: string = new Date().toISOString()
): Record<string, MonthlyArchiveSummary> {
  const next: Record<string, MonthlyArchiveSummary> = { ...existingSummaries };

  for (const booking of archivedBookings) {
    const month = (booking.date || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) continue;

    const current: MonthlyArchiveSummary = next[month]
      ? {
          ...next[month],
          byBarber: { ...(next[month].byBarber || {}) },
        }
      : {
          month,
          totalBookings: 0,
          completedCount: 0,
          noShowCount: 0,
          cancelledCount: 0,
          completedRevenue: 0,
          retainedDeposits: 0,
          tipsTotal: 0,
          archivedCount: 0,
          byBarber: {},
          archivedAt: archivedAtIso,
        };

    const netTotal = getBookingNetServiceTotal(booking);
    const tip = Number(booking.tipAmount || 0);
    const deposit = Number(booking.depositAmount || 0);

    current.totalBookings += 1;
    current.archivedCount += 1;
    current.archivedAt = archivedAtIso;

    if (booking.status === 'completed') {
      current.completedCount += 1;
      current.completedRevenue += netTotal;
    } else if (booking.status === 'no-show') {
      current.noShowCount += 1;
    } else if (booking.status === 'cancelled') {
      current.cancelledCount += 1;
    }

    if (booking.status !== 'cancelled' && booking.refundStatus !== 'refunded') {
      current.retainedDeposits += deposit;
    }
    if (booking.status !== 'cancelled') {
      current.tipsTotal += tip;
    }

    if (booking.barberId) {
      const existingBarber: MonthlyBarberSummary = current.byBarber?.[booking.barberId]
        ? { ...current.byBarber[booking.barberId] }
        : {
            barberId: booking.barberId,
            barberName: booking.barberName || 'Barber',
            totalBookings: 0,
            completedCuts: 0,
            revenue: 0,
            tips: 0,
          };

      if (booking.status !== 'cancelled') {
        existingBarber.totalBookings += 1;
        existingBarber.tips += tip;
      }
      if (booking.status === 'completed') {
        existingBarber.completedCuts += 1;
        existingBarber.revenue += netTotal;
      }
      current.byBarber![booking.barberId] = existingBarber;
    }

    next[month] = current;
  }

  return next;
}

export function getMergedAllTimeMetrics(
  liveBookings: Booking[],
  monthlySummaries: Record<string, MonthlyArchiveSummary> = {},
  staff: StaffMember[] = []
): {
  total: number;
  completedCount: number;
  noShowCount: number;
  cancelledCount: number;
  completedRevenue: number;
  retainedDeposits: number;
  totalTips: number;
  archivedCount: number;
  completionRate: number;
  noShowRate: number;
  barberBreakdown: Array<{
    id: string;
    name: string;
    role: string;
    totalBookings: number;
    completedCuts: number;
    revenue: number;
    tips: number;
  }>;
} {
  let total = liveBookings.length;
  let completedCount = 0;
  let noShowCount = 0;
  let cancelledCount = 0;
  let completedRevenue = 0;
  let retainedDeposits = 0;
  let totalTips = 0;
  let archivedCount = 0;

  const barberTotals = new Map<
    string,
    { id: string; name: string; role: string; totalBookings: number; completedCuts: number; revenue: number; tips: number }
  >();

  for (const s of staff) {
    barberTotals.set(s.id, {
      id: s.id,
      name: s.name,
      role: s.role,
      totalBookings: 0,
      completedCuts: 0,
      revenue: 0,
      tips: 0,
    });
  }

  for (const b of liveBookings) {
    const net = getBookingNetServiceTotal(b);
    const tip = Number(b.tipAmount || 0);
    if (b.status === 'completed') {
      completedCount += 1;
      completedRevenue += net;
    } else if (b.status === 'no-show') {
      noShowCount += 1;
    } else if (b.status === 'cancelled') {
      cancelledCount += 1;
    }
    if (b.status !== 'cancelled' && b.refundStatus !== 'refunded') {
      retainedDeposits += Number(b.depositAmount || 0);
    }
    if (b.status !== 'cancelled') {
      totalTips += tip;
    }
    if (b.barberId && b.status !== 'cancelled') {
      const prev = barberTotals.get(b.barberId) || {
        id: b.barberId,
        name: b.barberName || 'Barber',
        role: 'Barber',
        totalBookings: 0,
        completedCuts: 0,
        revenue: 0,
        tips: 0,
      };
      prev.totalBookings += 1;
      prev.tips += tip;
      if (b.status === 'completed') {
        prev.completedCuts += 1;
        prev.revenue += net;
      }
      barberTotals.set(b.barberId, prev);
    }
  }

  for (const summary of Object.values(monthlySummaries)) {
    total += summary.totalBookings || 0;
    completedCount += summary.completedCount || 0;
    noShowCount += summary.noShowCount || 0;
    cancelledCount += summary.cancelledCount || 0;
    completedRevenue += summary.completedRevenue || 0;
    retainedDeposits += summary.retainedDeposits || 0;
    totalTips += summary.tipsTotal || 0;
    archivedCount += summary.archivedCount || summary.totalBookings || 0;

    for (const bs of Object.values(summary.byBarber || {})) {
      const prev = barberTotals.get(bs.barberId) || {
        id: bs.barberId,
        name: bs.barberName || 'Barber',
        role: 'Barber',
        totalBookings: 0,
        completedCuts: 0,
        revenue: 0,
        tips: 0,
      };
      prev.totalBookings += bs.totalBookings || 0;
      prev.completedCuts += bs.completedCuts || 0;
      prev.revenue += bs.revenue || 0;
      prev.tips += bs.tips || 0;
      barberTotals.set(bs.barberId, prev);
    }
  }

  return {
    total,
    completedCount,
    noShowCount,
    cancelledCount,
    completedRevenue,
    retainedDeposits,
    totalTips,
    archivedCount,
    completionRate: total > 0 ? Math.round((completedCount / total) * 100) : 0,
    noShowRate: total > 0 ? Math.round((noShowCount / total) * 100) : 0,
    barberBreakdown: Array.from(barberTotals.values()),
  };
}

export interface CustomerDirectoryEntry {
  key: string;
  name: string;
  phone: string;
  email: string;
  bookingIds: string[];
  memberIds: string[];
  waitlistIds: string[];
  queueIds: string[];
  bookingCount: number;
  totalSpent: number;
  lastVisitDate: string;
}

function normalizePhoneTail(phone: string): string {
  return (phone || '').replace(/\D/g, '').slice(-10);
}

function isRedactedIdentity(name?: string, phone?: string, email?: string): boolean {
  const n = (name || '').trim().toLowerCase();
  const p = (phone || '').trim().toUpperCase();
  const e = (email || '').trim().toLowerCase();
  if (n === 'anonymized client' || p === 'REDACTED') return true;
  return !n && !p && !e;
}

export function buildCustomerDirectory(input: {
  bookings: Booking[];
  members: MemberProfile[];
  waitlist?: WaitlistEntry[];
  queueEntries?: QueueEntry[];
}): CustomerDirectoryEntry[] {
  const map = new Map<string, CustomerDirectoryEntry>();

  const getKey = (email?: string, phone?: string, name?: string) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (cleanEmail) return `email:${cleanEmail}`;
    const tail = normalizePhoneTail(phone || '');
    if (tail.length >= 7) return `tel:${tail}`;
    return `name:${(name || '').trim().toLowerCase()}`;
  };

  const ensureEntry = (email?: string, phone?: string, name?: string) => {
    const key = getKey(email, phone, name);
    const existing = map.get(key);
    if (existing) {
      if (!existing.email && email?.trim()) existing.email = email.trim().toLowerCase();
      if ((!existing.phone || existing.phone === 'Walk-in') && phone?.trim()) {
        existing.phone = phone.trim();
      }
      if (!existing.name && name?.trim()) existing.name = name.trim();
      return existing;
    }
    const created: CustomerDirectoryEntry = {
      key,
      name: (name || 'Customer').trim(),
      phone: (phone || '').trim(),
      email: (email || '').trim().toLowerCase(),
      bookingIds: [],
      memberIds: [],
      waitlistIds: [],
      queueIds: [],
      bookingCount: 0,
      totalSpent: 0,
      lastVisitDate: '',
    };
    map.set(key, created);
    return created;
  };

  for (const m of input.members) {
    if (isRedactedIdentity(m.fullName, m.phone, m.email)) continue;
    const entry = ensureEntry(m.email, m.phone, m.fullName);
    if (!entry.memberIds.includes(m.id)) entry.memberIds.push(m.id);
  }

  for (const b of input.bookings) {
    if (isRedactedIdentity(b.customerName, b.customerPhone, b.customerEmail)) continue;
    const entry = ensureEntry(b.customerEmail, b.customerPhone, b.customerName);
    entry.bookingIds.push(b.id);
    entry.bookingCount += 1;
    if (b.status !== 'cancelled') {
      entry.totalSpent += getBookingNetServiceTotal(b) + Number(b.tipAmount || 0);
    }
    if (!entry.lastVisitDate || b.date > entry.lastVisitDate) {
      entry.lastVisitDate = b.date;
    }
  }

  for (const w of input.waitlist || []) {
    if (isRedactedIdentity(w.customerName, w.customerPhone, w.customerEmail)) continue;
    const entry = ensureEntry(w.customerEmail, w.customerPhone, w.customerName);
    entry.waitlistIds.push(w.id);
  }

  for (const q of input.queueEntries || []) {
    if (isRedactedIdentity(q.customerName, q.customerPhone, '')) continue;
    const entry = ensureEntry('', q.customerPhone, q.customerName);
    entry.queueIds.push(q.id);
  }

  return Array.from(map.values()).sort(
    (a, b) => b.bookingCount - a.bookingCount || b.totalSpent - a.totalSpent || a.name.localeCompare(b.name)
  );
}

/**
 * Scrubs all personal data (name, phone, email, notes, addresses, bank details)
 * for a requested customer while keeping anonymous booking financial totals intact.
 */
export function anonymizeCustomerRecords(input: {
  target: CustomerDirectoryEntry;
  bookings: Booking[];
  members: MemberProfile[];
  waitlist: WaitlistEntry[];
  queueEntries: QueueEntry[];
  chatMessages: ChatMessage[];
  reminders: ReminderLog[];
  customerNotes?: Record<string, CustomerCutNote>;
  nowIso?: string;
}): {
  nextBookings: Booking[];
  updatedBookingIds: string[];
  nextMembers: MemberProfile[];
  removedMemberIds: string[];
  nextWaitlist: WaitlistEntry[];
  updatedWaitlistIds: string[];
  nextQueue: QueueEntry[];
  updatedQueueIds: string[];
  nextMessages: ChatMessage[];
  updatedMessageIds: string[];
  nextReminders: ReminderLog[];
  updatedReminderIds: string[];
  nextCustomerNotes: Record<string, CustomerCutNote>;
  removedNoteKeys: string[];
  anonRefCode: string;
} {
  const nowIso = input.nowIso || new Date().toISOString();
  const targetEmailLower = input.target.email.trim().toLowerCase();
  const targetPhoneTail = normalizePhoneTail(input.target.phone);
  const bookingIdSet = new Set(input.target.bookingIds);
  const memberIdSet = new Set(input.target.memberIds);
  const waitlistIdSet = new Set(input.target.waitlistIds);
  const queueIdSet = new Set(input.target.queueIds);

  const matchesIdentity = (name?: string, phone?: string, email?: string, memberId?: string) => {
    if (memberId && memberIdSet.has(memberId)) return true;
    const e = (email || '').trim().toLowerCase();
    if (targetEmailLower && e && e === targetEmailLower) return true;
    const tail = normalizePhoneTail(phone || '');
    if (targetPhoneTail.length >= 7 && tail && tail === targetPhoneTail) return true;
    if (!targetEmailLower && targetPhoneTail.length < 7 && name) {
      return name.trim().toLowerCase() === input.target.name.trim().toLowerCase();
    }
    return false;
  };

  const updatedBookingIds: string[] = [];
  const nextBookings = input.bookings.map((b) => {
    const matched =
      bookingIdSet.has(b.id) ||
      matchesIdentity(b.customerName, b.customerPhone, b.customerEmail, b.memberId);
    if (!matched) return b;
    updatedBookingIds.push(b.id);
    return {
      ...b,
      customerName: 'Anonymized Client',
      customerPhone: 'REDACTED',
      customerEmail: '',
      customerNotes: '',
      homeAddress: '',
      homeLandmark: '',
      refundBankDetails: '',
      customerPushToken: '',
      memberId: '',
      anonymizedAt: nowIso,
    };
  });

  const matchedBookingSet = new Set(updatedBookingIds);

  const removedMemberIds: string[] = [];
  const nextMembers = input.members.filter((m) => {
    const matched =
      memberIdSet.has(m.id) || matchesIdentity(m.fullName, m.phone, m.email, m.id);
    if (matched) {
      removedMemberIds.push(m.id);
      return false;
    }
    return true;
  });

  const updatedWaitlistIds: string[] = [];
  const nextWaitlist = input.waitlist.map((w) => {
    const matched =
      waitlistIdSet.has(w.id) ||
      matchesIdentity(w.customerName, w.customerPhone, w.customerEmail, w.memberId);
    if (!matched) return w;
    updatedWaitlistIds.push(w.id);
    return {
      ...w,
      customerName: 'Anonymized Client',
      customerPhone: 'REDACTED',
      customerEmail: '',
      memberId: '',
    };
  });

  const updatedQueueIds: string[] = [];
  const nextQueue = input.queueEntries.map((q) => {
    const matched =
      queueIdSet.has(q.id) || matchesIdentity(q.customerName, q.customerPhone, '', q.memberId);
    if (!matched) return q;
    updatedQueueIds.push(q.id);
    return {
      ...q,
      customerName: 'Anonymized Client',
      customerPhone: 'REDACTED',
      memberId: '',
    };
  });

  const updatedMessageIds: string[] = [];
  const nextMessages = input.chatMessages.map((msg) => {
    if (!matchedBookingSet.has(msg.bookingId) || msg.sender !== 'customer') return msg;
    updatedMessageIds.push(msg.id);
    return {
      ...msg,
      senderName: 'Anonymized Client',
    };
  });

  const updatedReminderIds: string[] = [];
  const nextReminders = input.reminders.map((r) => {
    const matched =
      matchedBookingSet.has(r.bookingId) || matchesIdentity(r.customerName, r.customerPhone, '');
    if (!matched) return r;
    updatedReminderIds.push(r.id);
    return {
      ...r,
      customerName: 'Anonymized Client',
      customerPhone: 'REDACTED',
      message: '[Customer details anonymized]',
    };
  });

  const nextCustomerNotes: Record<string, CustomerCutNote> = { ...(input.customerNotes || {}) };
  const removedNoteKeys: string[] = [];
  for (const [noteKey, note] of Object.entries(nextCustomerNotes)) {
    if (matchesIdentity(note.customerName, note.customerPhone, '')) {
      delete nextCustomerNotes[noteKey];
      removedNoteKeys.push(noteKey);
    }
  }

  const anonRefCode = `ANON-${Math.abs(
    Array.from(input.target.key).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7)
  )
    .toString(36)
    .toUpperCase()
    .slice(0, 6)}`;

  return {
    nextBookings,
    updatedBookingIds,
    nextMembers,
    removedMemberIds,
    nextWaitlist,
    updatedWaitlistIds,
    nextQueue,
    updatedQueueIds,
    nextMessages,
    updatedMessageIds,
    nextReminders,
    updatedReminderIds,
    nextCustomerNotes,
    removedNoteKeys,
    anonRefCode,
  };
}

export function isRecoveryWindowExpired(recoverUntilIso: string, now: Date = new Date()): boolean {
  const expiry = new Date(recoverUntilIso).getTime();
  if (Number.isNaN(expiry)) return true;
  return now.getTime() > expiry;
}

/**
 * Performs a selective soft reset with a 7-day recovery backup.
 * Always preserves services, staff, portfolios, branding, opening hours, deposit rules, and feature settings.
 */
export function applySoftResetSelection(input: {
  scopes: SoftDeleteScopeKey[];
  bookings: Booking[];
  members: MemberProfile[];
  waitlist: WaitlistEntry[];
  queueEntries: QueueEntry[];
  reminders: ReminderLog[];
  chatMessages: ChatMessage[];
  settings: ShopSettings;
  actorEmail: string;
  now?: Date;
}): {
  backup: SoftDeleteRecoveryRecord;
  nextBookings: Booking[];
  nextMembers: MemberProfile[];
  nextWaitlist: WaitlistEntry[];
  nextQueue: QueueEntry[];
  nextReminders: ReminderLog[];
  nextMessages: ChatMessage[];
  nextSettings: ShopSettings;
} {
  const now = input.now || new Date();
  const createdAt = now.toISOString();
  const recoverUntil = new Date(
    now.getTime() + SOFT_DELETE_RECOVERY_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  const backupId = `reset-${now.getTime()}`;

  const eraseBookings = input.scopes.includes('bookings');
  const eraseCustomers = input.scopes.includes('customers');
  const eraseLoyalty = input.scopes.includes('loyalty');
  const erasePromos = input.scopes.includes('promos');

  const backup: SoftDeleteRecoveryRecord = {
    id: backupId,
    createdAt,
    recoverUntil,
    actorEmail: input.actorEmail,
    scopes: [...input.scopes],
    counts: {
      bookings: eraseBookings ? input.bookings.length : 0,
      members: eraseCustomers ? input.members.length : 0,
      waitlist: eraseCustomers ? input.waitlist.length : 0,
      queue: eraseCustomers ? input.queueEntries.length : 0,
      reminders: eraseBookings ? input.reminders.length : 0,
      messages: eraseBookings ? input.chatMessages.length : 0,
      promos: erasePromos ? (input.settings.promoCodes || []).length : 0,
      customerNotes: eraseCustomers ? Object.keys(input.settings.customerNotes || {}).length : 0,
      giftCards: eraseLoyalty ? (input.settings.giftCards || []).length : 0,
    },
    ...(eraseBookings || eraseLoyalty ? { bookingsSnapshot: [...input.bookings] } : {}),
    ...(eraseCustomers ? { membersSnapshot: [...input.members] } : {}),
    ...(eraseCustomers ? { waitlistSnapshot: [...input.waitlist] } : {}),
    ...(eraseCustomers ? { queueSnapshot: [...input.queueEntries] } : {}),
    ...(eraseBookings ? { remindersSnapshot: [...input.reminders] } : {}),
    ...(eraseBookings ? { messagesSnapshot: [...input.chatMessages] } : {}),
    ...(erasePromos ? { promoCodesSnapshot: [...(input.settings.promoCodes || [])] } : {}),
    ...(eraseCustomers
      ? { customerNotesSnapshot: { ...(input.settings.customerNotes || {}) } }
      : {}),
    ...(eraseLoyalty ? { giftCardsSnapshot: [...(input.settings.giftCards || [])] } : {}),
  };

  let nextBookings = eraseBookings ? [] : [...input.bookings];
  if (!eraseBookings && eraseLoyalty) {
    nextBookings = nextBookings.map((b) => ({
      ...b,
      pointsEarned: 0,
      pointsRedeemed: 0,
      loyaltyDiscountAmount: 0,
      referralCreditUsed: 0,
    }));
  }

  const nextMembers = eraseCustomers ? [] : [...input.members];
  const nextWaitlist = eraseCustomers ? [] : [...input.waitlist];
  const nextQueue = eraseCustomers ? [] : [...input.queueEntries];
  const nextReminders = eraseBookings ? [] : [...input.reminders];
  const nextMessages = eraseBookings ? [] : [...input.chatMessages];

  const nextSettings: ShopSettings = {
    ...input.settings,
    ...(erasePromos ? { promoCodes: [] } : {}),
    ...(eraseCustomers ? { customerNotes: {} } : {}),
    ...(eraseLoyalty ? { giftCards: [] } : {}),
    activeSoftReset: {
      id: backupId,
      resetAt: createdAt,
      recoverUntil,
      scopes: [...input.scopes],
      actorEmail: input.actorEmail,
    },
  };

  return {
    backup,
    nextBookings,
    nextMembers,
    nextWaitlist,
    nextQueue,
    nextReminders,
    nextMessages,
    nextSettings,
  };
}

export function restoreFromSoftResetBackup(input: {
  backup: SoftDeleteRecoveryRecord;
  currentBookings: Booking[];
  currentMembers: MemberProfile[];
  currentWaitlist: WaitlistEntry[];
  currentQueue: QueueEntry[];
  currentReminders: ReminderLog[];
  currentMessages: ChatMessage[];
  currentSettings: ShopSettings;
  now?: Date;
}): {
  ok: boolean;
  error?: string;
  nextBookings: Booking[];
  nextMembers: MemberProfile[];
  nextWaitlist: WaitlistEntry[];
  nextQueue: QueueEntry[];
  nextReminders: ReminderLog[];
  nextMessages: ChatMessage[];
  nextSettings: ShopSettings;
} {
  if (isRecoveryWindowExpired(input.backup.recoverUntil, input.now)) {
    return {
      ok: false,
      error: 'The 7-day soft-delete recovery window has expired.',
      nextBookings: input.currentBookings,
      nextMembers: input.currentMembers,
      nextWaitlist: input.currentWaitlist,
      nextQueue: input.currentQueue,
      nextReminders: input.currentReminders,
      nextMessages: input.currentMessages,
      nextSettings: { ...input.currentSettings, activeSoftReset: null },
    };
  }

  const nextBookings =
    input.backup.bookingsSnapshot &&
    (input.backup.scopes.includes('bookings') || input.backup.scopes.includes('loyalty'))
      ? mergeById(input.backup.bookingsSnapshot, input.currentBookings)
      : input.currentBookings;

  const nextMembers =
    input.backup.membersSnapshot && input.backup.scopes.includes('customers')
      ? mergeById(input.backup.membersSnapshot, input.currentMembers)
      : input.currentMembers;

  const nextWaitlist =
    input.backup.waitlistSnapshot && input.backup.scopes.includes('customers')
      ? mergeById(input.backup.waitlistSnapshot, input.currentWaitlist)
      : input.currentWaitlist;

  const nextQueue =
    input.backup.queueSnapshot && input.backup.scopes.includes('customers')
      ? mergeById(input.backup.queueSnapshot, input.currentQueue)
      : input.currentQueue;

  const nextReminders =
    input.backup.remindersSnapshot && input.backup.scopes.includes('bookings')
      ? mergeById(input.backup.remindersSnapshot, input.currentReminders)
      : input.currentReminders;

  const nextMessages =
    input.backup.messagesSnapshot && input.backup.scopes.includes('bookings')
      ? mergeById(input.backup.messagesSnapshot, input.currentMessages)
      : input.currentMessages;

  const nextSettings: ShopSettings = {
    ...input.currentSettings,
    ...(input.backup.promoCodesSnapshot && input.backup.scopes.includes('promos')
      ? { promoCodes: input.backup.promoCodesSnapshot }
      : {}),
    ...(input.backup.customerNotesSnapshot && input.backup.scopes.includes('customers')
      ? {
          customerNotes: {
            ...input.backup.customerNotesSnapshot,
            ...(input.currentSettings.customerNotes || {}),
          },
        }
      : {}),
    ...(input.backup.giftCardsSnapshot && input.backup.scopes.includes('loyalty')
      ? { giftCards: input.backup.giftCardsSnapshot }
      : {}),
    activeSoftReset: null,
  };

  return {
    ok: true,
    nextBookings,
    nextMembers,
    nextWaitlist,
    nextQueue,
    nextReminders,
    nextMessages,
    nextSettings,
  };
}

function mergeById<T extends { id: string }>(restored: T[], current: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of restored) map.set(item.id, item);
  for (const item of current) map.set(item.id, item);
  return Array.from(map.values());
}

export interface BatchProgressState {
  processed: number;
  total: number;
  batchIndex: number;
  totalBatches: number;
  percent: number;
}

/**
 * Executes chunked operations sequentially with deterministic progress updates and error surfacing.
 */
export async function runChunkedBatchOperation<T>(input: {
  items: T[];
  chunkSize?: number;
  processChunk: (chunk: T[], batchIndex: number, totalBatches: number) => Promise<void>;
  onProgress?: (progress: BatchProgressState) => void;
}): Promise<{ processed: number; totalBatches: number }> {
  const chunkSize = Math.max(1, Math.min(400, input.chunkSize || 100));
  const total = input.items.length;
  if (total === 0) {
    input.onProgress?.({
      processed: 0,
      total: 0,
      batchIndex: 0,
      totalBatches: 0,
      percent: 100,
    });
    return { processed: 0, totalBatches: 0 };
  }

  const totalBatches = Math.ceil(total / chunkSize);
  let processed = 0;

  for (let i = 0; i < totalBatches; i++) {
    const chunk = input.items.slice(i * chunkSize, (i + 1) * chunkSize);
    await input.processChunk(chunk, i + 1, totalBatches);
    processed += chunk.length;
    input.onProgress?.({
      processed,
      total,
      batchIndex: i + 1,
      totalBatches,
      percent: Math.round((processed / total) * 100),
    });
  }

  return { processed, totalBatches };
}

/**
 * Clears browser Cache Storage and Service Worker caches cleanly without touching booking data.
 */
export async function refreshLocalAppDataCache(): Promise<{
  cachesCleared: number;
  serviceWorkersRefreshed: number;
}> {
  let cachesCleared = 0;
  let serviceWorkersRefreshed = 0;

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(
        keys.map(async (key) => {
          const deleted = await window.caches.delete(key);
          if (deleted) cachesCleared += 1;
        })
      );
    } catch {
      // Ignore cache storage restrictions
    }
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (reg) => {
          serviceWorkersRefreshed += 1;
          await reg.update().catch(() => {});
          await reg.unregister().catch(() => false);
        })
      );
    } catch {
      // Ignore SW errors in unsupported browsers
    }
  }

  // Only remove transient UI/typing keys; never delete bookings, settings, summaries, or logs
  if (typeof localStorage !== 'undefined') {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('wl_barber_chat_typing_')) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        localStorage.removeItem(k);
      }
    } catch {
      // ignore storage errors
    }
  }

  return { cachesCleared, serviceWorkersRefreshed };
}

export function createActivityLogEntry(input: {
  actorEmail: string;
  actorRole?: 'owner' | 'system';
  action: ActivityActionType;
  summary: string;
  affectedCount: number;
  status?: 'success' | 'partial' | 'error';
  error?: string;
  metadata?: Record<string, string | number | boolean>;
}): ActivityLogEntry {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorEmail: input.actorEmail || 'Owner',
    actorRole: input.actorRole || 'owner',
    action: input.action,
    summary: input.summary,
    affectedCount: input.affectedCount,
    status: input.status || 'success',
    ...(input.error ? { error: input.error } : {}),
    ...(input.metadata ? { metadata: input.metadata } : {}),
    createdAt: new Date().toISOString(),
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Serializes owner governance activity logs to RFC-4180 CSV format.
 */
export function buildActivityLogsCsvContent(logs: ActivityLogEntry[]): string {
  const headers = [
    'ID',
    'Created At',
    'Action',
    'Status',
    'Actor Email',
    'Actor Role',
    'Affected Count',
    'Summary',
    'Error',
  ];

  const rows = logs.map((entry) => [
    entry.id,
    entry.createdAt,
    entry.action,
    entry.status,
    entry.actorEmail,
    entry.actorRole,
    entry.affectedCount,
    entry.summary,
    entry.error || '',
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

/**
 * Triggers a browser CSV download of owner governance activity logs.
 */
export function triggerActivityLogsCsvDownload(
  logs: ActivityLogEntry[],
  filenamePrefix = 'smartcuts-activity-log'
): void {
  const csv = buildActivityLogsCsvContent(logs);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

