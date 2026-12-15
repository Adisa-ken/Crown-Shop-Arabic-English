import type {
  Booking,
  BookingLocation,
  CustomerCutNote,
  CustomerMarketingContact,
  GiftCard,
  HolidayDate,
  LoyaltyConfig,
  MemberProfile,
  MonthlyArchiveSummary,
  OpeningHours,
  PromoCode,
  QueueEntry,
  ReminderAutomationConfig,
  ReminderLog,
  Service,
  ServiceAddon,
  ServiceTier,
  ShopSettings,
  StaffMember,
  StyleGalleryItem,
  WaitlistEntry,
  WaitlistTimeWindow,
} from '../types';

export const DEFAULT_LOYALTY_CONFIG: LoyaltyConfig = {
  pointsPer1000Ngn: 10,
  nairaPer100Points: 1000,
  minRedeemPoints: 100,
  referralRewardNgn: 2000,
};

/**
 * Converts "HH:MM" into total minutes from midnight.
 */
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Converts total minutes from midnight into "HH:MM".
 */
export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Computes base service price (Standard vs VIP), optional add-ons, and optional Home Service fee.
 */
export function getServicePricingBreakdown(
  service: Pick<Service, 'price' | 'vipPrice' | 'isVipOnly'>,
  tier: ServiceTier,
  bookingLocation: BookingLocation,
  homeServiceFee = 0,
  addOns: Pick<ServiceAddon, 'price' | 'durationMinutes'>[] = []
): {
  basePrice: number;
  vipPrice: number;
  homeFee: number;
  addOnsTotal: number;
  addOnsDuration: number;
  subtotal: number;
  isVipApplied: boolean;
} {
  const fallbackVip = Math.round(service.price * 1.5);
  const vipPrice = service.vipPrice && service.vipPrice > 0 ? service.vipPrice : fallbackVip;
  const isVipApplied = tier === 'vip' || Boolean(service.isVipOnly);
  const basePrice = isVipApplied ? vipPrice : service.price;
  const homeFee = bookingLocation === 'home' ? Math.max(0, homeServiceFee) : 0;
  const addOnsTotal = addOns.reduce((sum, item) => sum + Math.max(0, item.price), 0);
  const addOnsDuration = addOns.reduce((sum, item) => sum + Math.max(0, item.durationMinutes), 0);

  return {
    basePrice,
    vipPrice,
    homeFee,
    addOnsTotal,
    addOnsDuration,
    subtotal: basePrice + homeFee + addOnsTotal,
    isVipApplied,
  };
}

/**
 * Calculates the upfront deposit amount based on shop settings.
 * Supports active/inactive toggle and percentage vs fixed deposit modes.
 */
export function calculateDeposit(
  price: number,
  depositPercentage: number,
  options?: {
    enabled?: boolean;
    type?: 'percentage' | 'fixed';
    fixedAmount?: number;
  }
): number {
  if (options?.enabled === false || price <= 0) return 0;
  if (options?.type === 'fixed') {
    const fixed = Math.max(0, Math.round(options.fixedAmount ?? 0));
    return Math.min(price, fixed);
  }
  if (depositPercentage <= 0) return 0;
  return Math.round((price * depositPercentage) / 100);
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns true if a YYYY-MM-DD date string matches a custom holiday entry
 * (exact date match, or matching MM-DD when recurringYearly is true).
 */
export function matchesHolidayDate(
  dateStr: string,
  holiday: Pick<HolidayDate, 'date' | 'recurringYearly'>
): boolean {
  if (!ISO_DATE_REGEX.test(dateStr) || !ISO_DATE_REGEX.test(holiday.date)) {
    return false;
  }
  if (holiday.date === dateStr) return true;
  if (holiday.recurringYearly) {
    return dateStr.slice(5) === holiday.date.slice(5);
  }
  return false;
}

/**
 * Finds the matching custom holiday entry for a given YYYY-MM-DD date, if any.
 */
export function findHolidayForDate(
  dateStr: string,
  holidayDates: HolidayDate[] = []
): HolidayDate | null {
  if (!holidayDates || holidayDates.length === 0) return null;
  return holidayDates.find((h) => matchesHolidayDate(dateStr, h)) || null;
}

/**
 * Validates and adds a custom holiday entry, returning a chronologically sorted list.
 */
export function addCustomHoliday(
  existing: HolidayDate[],
  input: { date: string; name: string; recurringYearly?: boolean }
): { holidays: HolidayDate[]; added?: HolidayDate; error?: string } {
  const date = input.date.trim();
  const name = input.name.trim();
  const recurringYearly = Boolean(input.recurringYearly);

  if (!ISO_DATE_REGEX.test(date)) {
    return { holidays: existing, error: 'Please select a valid holiday date.' };
  }
  if (!name) {
    return { holidays: existing, error: 'Please enter a holiday name (e.g. Founders Day).' };
  }

  const conflict = existing.find((h) => {
    if (h.date === date) return true;
    if ((recurringYearly || h.recurringYearly) && h.date.slice(5) === date.slice(5)) {
      return true;
    }
    return false;
  });

  if (conflict) {
    return {
      holidays: existing,
      error: `Date conflicts with existing holiday "${conflict.name}" (${conflict.date}).`,
    };
  }

  const added: HolidayDate = {
    id: `hol-${date}-${Date.now()}`,
    date,
    name,
    recurringYearly,
  };

  const holidays = [...existing, added].sort((a, b) => a.date.localeCompare(b.date));
  return { holidays, added };
}

/**
 * Removes a custom holiday entry by ID.
 */
export function removeCustomHoliday(existing: HolidayDate[], holidayId: string): HolidayDate[] {
  return existing.filter((h) => h.id !== holidayId);
}

/**
 * Checks if a date (YYYY-MM-DD) is closed due to weekly closedDays, owner blockedDates, or custom holidays.
 */
export function isDateClosed(
  dateStr: string,
  closedDays: number[],
  blockedDates: string[],
  holidayDates: HolidayDate[] = []
): boolean {
  if (blockedDates.includes(dateStr)) return true;
  if (findHolidayForDate(dateStr, holidayDates)) return true;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dayOfWeek = new Date(y, m - 1, d).getDay();
  return closedDays.includes(dayOfWeek);
}

export interface BookingDateAvailability {
  bookable: boolean;
  closed: boolean;
  holiday: HolidayDate | null;
  reason?: string;
}

/**
 * Validates whether a YYYY-MM-DD date is open for finalizing a booking.
 * Returns structured holiday/closure metadata and a user-facing warning message.
 */
export function validateBookingDateAvailability(
  dateStr: string,
  closedDays: number[],
  blockedDates: string[],
  holidayDates: HolidayDate[] = []
): BookingDateAvailability {
  const holiday = findHolidayForDate(dateStr, holidayDates);
  if (holiday) {
    return {
      bookable: false,
      closed: true,
      holiday,
      reason: `The shop is closed on ${dateStr} for ${holiday.name}. Bookings cannot be finalized on holiday dates — please select another open date.`,
    };
  }
  if (isDateClosed(dateStr, closedDays, blockedDates, holidayDates)) {
    return {
      bookable: false,
      closed: true,
      holiday: null,
      reason: `The shop is closed on ${dateStr}. Bookings cannot be finalized on closed days — please select another open date.`,
    };
  }
  return {
    bookable: true,
    closed: false,
    holiday: null,
  };
}

/**
 * Checks if an individual barber is working on the given date and time window.
 */
export function isBarberWorkingAtSlot(
  member: StaffMember,
  date: string,
  slotTime: string,
  durationMinutes: number
): boolean {
  if (member.offDays && member.offDays.length > 0) {
    const [y, m, d] = date.split('-').map(Number);
    const dayOfWeek = new Date(y, m - 1, d).getDay();
    if (member.offDays.includes(dayOfWeek)) return false;
  }

  const slotStart = timeToMinutes(slotTime);
  const slotEnd = slotStart + durationMinutes;

  if (member.shiftStart) {
    const shiftStart = timeToMinutes(member.shiftStart);
    if (slotStart < shiftStart) return false;
  }
  if (member.shiftEnd) {
    const shiftEnd = timeToMinutes(member.shiftEnd);
    if (slotEnd > shiftEnd) return false;
  }

  return true;
}

/**
 * Checks if a candidate slot [slotStart, slotStart + duration) overlaps with
 * any existing confirmed/completed booking for the same barber on that date.
 */
export function isSlotBookedForBarber(
  barberId: string,
  date: string,
  slotTime: string,
  durationMinutes: number,
  bookings: Booking[],
  excludeBookingId?: string
): boolean {
  const slotStart = timeToMinutes(slotTime);
  const slotEnd = slotStart + durationMinutes;

  return bookings.some((b) => {
    if (excludeBookingId && b.id === excludeBookingId) return false;
    if (b.status === 'cancelled' || b.status === 'no-show') return false;
    if (b.date !== date || b.barberId !== barberId) return false;

    const bStart = timeToMinutes(b.time);
    const bEnd = bStart + b.durationMinutes;
    return slotStart < bEnd && slotEnd > bStart;
  });
}

/**
 * Resolves "any" barber to the first available staff member for the given slot,
 * respecting individual off-days and shift hours, or returns null if none are free.
 */
export function findAvailableBarber(
  requestedBarberId: string,
  date: string,
  slotTime: string,
  durationMinutes: number,
  staff: StaffMember[],
  bookings: Booking[],
  excludeBookingId?: string
): StaffMember | null {
  if (requestedBarberId !== 'any') {
    const chosen = staff.find((s) => s.id === requestedBarberId);
    if (!chosen) return null;
    if (!isBarberWorkingAtSlot(chosen, date, slotTime, durationMinutes)) return null;
    const busy = isSlotBookedForBarber(
      chosen.id,
      date,
      slotTime,
      durationMinutes,
      bookings,
      excludeBookingId
    );
    return busy ? null : chosen;
  }

  for (const member of staff) {
    if (!isBarberWorkingAtSlot(member, date, slotTime, durationMinutes)) continue;
    const busy = isSlotBookedForBarber(
      member.id,
      date,
      slotTime,
      durationMinutes,
      bookings,
      excludeBookingId
    );
    if (!busy) return member;
  }
  return null;
}

export interface TimeSlotOption {
  time: string;
  available: boolean;
}

/**
 * Generates all time slots for a given date, marking each as available or disabled.
 */
export function generateTimeSlots(
  date: string,
  durationMinutes: number,
  requestedBarberId: string,
  openingHours: OpeningHours,
  closedDays: number[],
  blockedDates: string[],
  staff: StaffMember[],
  bookings: Booking[],
  excludeBookingId?: string,
  holidayDates: HolidayDate[] = []
): TimeSlotOption[] {
  if (isDateClosed(date, closedDays, blockedDates, holidayDates) || staff.length === 0) {
    return [];
  }

  const startMin = timeToMinutes(openingHours.start);
  const endMin = timeToMinutes(openingHours.end);
  const interval = openingHours.slotIntervalMinutes || 30;
  const slots: TimeSlotOption[] = [];

  for (let t = startMin; t + durationMinutes <= endMin; t += interval) {
    const timeStr = minutesToTime(t);
    const availableBarber = findAvailableBarber(
      requestedBarberId,
      date,
      timeStr,
      durationMinutes,
      staff,
      bookings,
      excludeBookingId
    );
    slots.push({
      time: timeStr,
      available: availableBarber !== null,
    });
  }

  return slots;
}

/**
 * Finds the next open date & time slot within the upcoming 7 days for live availability indicators.
 */
export function findNextOpenSlotForBarber(
  requestedBarberId: string,
  durationMinutes: number,
  openingHours: OpeningHours,
  closedDays: number[],
  blockedDates: string[],
  staff: StaffMember[],
  bookings: Booking[],
  referenceDate?: Date,
  holidayDates: HolidayDate[] = []
): { date: string; time: string; isToday: boolean; label: string } | null {
  const base = referenceDate ? new Date(referenceDate) : new Date();
  const nowMinutes = base.getHours() * 60 + base.getMinutes();

  for (let offset = 0; offset < 7; offset++) {
    const d = new Date(base);
    d.setDate(base.getDate() + offset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${day}`;

    const slots = generateTimeSlots(
      dateStr,
      durationMinutes,
      requestedBarberId,
      openingHours,
      closedDays,
      blockedDates,
      staff,
      bookings,
      undefined,
      holidayDates
    );

    const openSlot = slots.find((s) => {
      if (!s.available) return false;
      if (offset === 0) {
        return timeToMinutes(s.time) >= nowMinutes + 15;
      }
      return true;
    });

    if (openSlot) {
      const dayLabel =
        offset === 0
          ? 'Today'
          : offset === 1
          ? 'Tomorrow'
          : d.toLocaleDateString('en-US', { weekday: 'short' });
      return {
        date: dateStr,
        time: openSlot.time,
        isToday: offset === 0,
        label: `${dayLabel} ${openSlot.time}`,
      };
    }
  }

  return null;
}

/**
 * Normalizes a customer phone or name into a consistent lookup key for haircut notes.
 */
export function getClientNoteKey(phoneOrName: string): string {
  const digits = phoneOrName.replace(/\D/g, '');
  if (digits.length >= 7) return `tel:${digits.slice(-10)}`;
  return `name:${phoneOrName.trim().toLowerCase()}`;
}

export function findCustomerCutNote(
  notes: Record<string, CustomerCutNote> | undefined,
  phone: string,
  name?: string
): CustomerCutNote | null {
  if (!notes) return null;
  if (phone) {
    const byPhone = notes[getClientNoteKey(phone)];
    if (byPhone) return byPhone;
  }
  if (name) {
    const byName = notes[getClientNoteKey(name)];
    if (byName) return byName;
  }
  return null;
}

/**
 * Builds a unique shareable referral URL for a member.
 */
export function buildReferralUrl(referralCode: string, origin?: string): string {
  const baseOrigin =
    origin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://smartcuts-riyadh-booking.web.app');
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  return `${cleanOrigin}/?ref=${encodeURIComponent(referralCode)}`;
}

/**
 * Calculates loyalty points earned for a booking based on final payable amount.
 */
export function calculateBookingPointsEarned(
  payableAmount: number,
  config?: Partial<LoyaltyConfig>
): number {
  const rate = config?.pointsPer1000Ngn ?? DEFAULT_LOYALTY_CONFIG.pointsPer1000Ngn;
  if (payableAmount <= 0 || rate <= 0) return 0;
  return Math.floor((payableAmount * rate) / 1000);
}

/**
 * Computes valid redeemable loyalty points and Naira discount capped to the booking subtotal.
 */
export function calculateLoyaltyRedemption(
  requestedPoints: number,
  availablePoints: number,
  remainingSubtotalNgn: number,
  config?: Partial<LoyaltyConfig>
): {
  pointsToRedeem: number;
  discountAmount: number;
  maxUsablePoints: number;
} {
  const minRedeem = config?.minRedeemPoints ?? DEFAULT_LOYALTY_CONFIG.minRedeemPoints;
  const nairaPer100 = config?.nairaPer100Points ?? DEFAULT_LOYALTY_CONFIG.nairaPer100Points;
  if (nairaPer100 <= 0 || remainingSubtotalNgn <= 0 || availablePoints < minRedeem) {
    return { pointsToRedeem: 0, discountAmount: 0, maxUsablePoints: 0 };
  }

  const maxPointsForPrice = Math.floor((remainingSubtotalNgn * 100) / nairaPer100);
  // Snap maxUsablePoints down to clean 50-point increments when above minRedeem
  const rawMax = Math.min(availablePoints, maxPointsForPrice);
  const maxUsablePoints = rawMax >= minRedeem ? Math.floor(rawMax / 50) * 50 : 0;

  if (requestedPoints < minRedeem || maxUsablePoints < minRedeem) {
    return { pointsToRedeem: 0, discountAmount: 0, maxUsablePoints };
  }

  const clampedPoints = Math.min(Math.floor(requestedPoints / 50) * 50, maxUsablePoints);
  if (clampedPoints < minRedeem) {
    return { pointsToRedeem: 0, discountAmount: 0, maxUsablePoints };
  }

  const discountAmount = Math.min(
    remainingSubtotalNgn,
    Math.floor((clampedPoints * nairaPer100) / 100)
  );
  return {
    pointsToRedeem: clampedPoints,
    discountAmount,
    maxUsablePoints,
  };
}

/**
 * Evaluates a promo or referral code against service price and selected booking date.
 */
export function evaluatePromoOrReferral(
  rawCode: string,
  servicePrice: number,
  bookingDate: string,
  promoCodes: PromoCode[] = [],
  ownReferralCode?: string,
  referralRewardNgn = DEFAULT_LOYALTY_CONFIG.referralRewardNgn
): {
  valid: boolean;
  code?: string;
  discountAmount: number;
  label?: string;
  isReferral?: boolean;
  error?: string;
} {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { valid: false, discountAmount: 0, error: 'Enter a promo or referral code.' };
  }

  // Friend Referral Codes (SC-REF-XXXX or CB-REF-XXXX give referralRewardNgn discount, capped at 50% of service)
  if (code.startsWith('SC-REF-') || code.startsWith('CB-REF-')) {
    if (ownReferralCode && code === ownReferralCode.toUpperCase()) {
      return {
        valid: false,
        discountAmount: 0,
        error: 'Share this referral link with a friend — you cannot apply your own code.',
      };
    }
    const discountAmount = Math.min(referralRewardNgn, Math.round(servicePrice * 0.5));
    return {
      valid: true,
      code,
      discountAmount,
      label: 'Friend Referral Discount',
      isReferral: true,
    };
  }

  const matched = promoCodes.find((p) => p.code.trim().toUpperCase() === code);
  if (!matched) {
    return { valid: false, discountAmount: 0, error: 'Promo code not recognized.' };
  }
  if (!matched.active) {
    return { valid: false, discountAmount: 0, error: 'This promo code is currently paused.' };
  }
  if (matched.weekdaysOnly && bookingDate) {
    const [y, m, d] = bookingDate.split('-').map(Number);
    const dayOfWeek = new Date(y, m - 1, d).getDay(); // 0=Sun, 5=Fri, 6=Sat
    if (dayOfWeek === 0 || dayOfWeek === 5 || dayOfWeek === 6) {
      return {
        valid: false,
        discountAmount: 0,
        error: `${matched.code} is valid Monday–Thursday only.`,
      };
    }
  }

  const discountAmount = Math.round((servicePrice * matched.discountPercent) / 100);
  return {
    valid: true,
    code: matched.code.toUpperCase(),
    discountAmount,
    label: `${matched.discountPercent}% Off (${matched.description})`,
  };
}

export interface LoyaltyTransactionItem {
  id: string;
  date: string;
  bookingCode: string;
  serviceName: string;
  pointsEarned: number;
  pointsRedeemed: number;
  referralCreditUsed: number;
  status: Booking['status'];
}

/**
 * Generates deterministic member referral code/link, computes loyalty stamp progress,
 * loyalty points balance, and referral credits earned from successful friend bookings.
 */
export function getMemberLoyaltySummary(
  member: MemberProfile | null | undefined,
  bookings: Booking[],
  config?: Partial<LoyaltyConfig>,
  origin?: string,
  referralPrefix = 'CB'
): {
  completedCuts: number;
  stampsInCycle: number;
  rewardReady: boolean;
  tierLabel: string;
  referralCode: string;
  referralLink: string;
  successfulReferrals: number;
  earnedReferralCredits: number;
  spentReferralCredits: number;
  availableReferralCredits: number;
  totalPointsEarned: number;
  pendingPoints: number;
  totalPointsRedeemed: number;
  availablePoints: number;
  pointsWorthNgn: number;
  pointTransactions: LoyaltyTransactionItem[];
} {
  const nairaPer100 = config?.nairaPer100Points ?? DEFAULT_LOYALTY_CONFIG.nairaPer100Points;
  const referralRewardNgn = config?.referralRewardNgn ?? DEFAULT_LOYALTY_CONFIG.referralRewardNgn;

  const cleanPrefix = referralPrefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4) || 'CB';
  const cleanName = (member?.fullName || 'SMART')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(3, 'X');
  const seedNum = (member?.email || member?.id || 'guest')
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const referralCode = `${cleanPrefix}-REF-${cleanName}${String((seedNum % 900) + 100)}`;
  const referralLink = buildReferralUrl(referralCode, origin);

  if (!member) {
    return {
      completedCuts: 0,
      stampsInCycle: 0,
      rewardReady: false,
      tierLabel: 'Guest',
      referralCode,
      referralLink,
      successfulReferrals: 0,
      earnedReferralCredits: 0,
      spentReferralCredits: 0,
      availableReferralCredits: 0,
      totalPointsEarned: 0,
      pendingPoints: 0,
      totalPointsRedeemed: 0,
      availablePoints: 0,
      pointsWorthNgn: 0,
      pointTransactions: [],
    };
  }

  const memberDigits = member.phone.replace(/\D/g, '').slice(-10);
  const memberNameLower = member.fullName.trim().toLowerCase();

  const isMembersBooking = (b: Booking): boolean => {
    if (b.memberId && b.memberId === member.id) return true;
    const bDigits = b.customerPhone.replace(/\D/g, '').slice(-10);
    if (memberDigits.length >= 7 && bDigits === memberDigits) return true;
    return Boolean(memberNameLower) && b.customerName.trim().toLowerCase() === memberNameLower;
  };

  const memberActiveBookings = bookings.filter(
    (b) => b.status !== 'cancelled' && b.status !== 'no-show' && isMembersBooking(b)
  );

  const completedCuts = memberActiveBookings.filter((b) => b.status === 'completed').length;

  const rewardReady = completedCuts > 0 && completedCuts % 5 === 0;
  const stampsInCycle = rewardReady ? 5 : completedCuts % 5;

  let totalPointsEarned = 0;
  let pendingPoints = 0;
  let totalPointsRedeemed = 0;
  let spentReferralCredits = 0;

  const pointTransactions: LoyaltyTransactionItem[] = memberActiveBookings
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((b) => {
      const netPaid = Math.max(
        0,
        b.servicePrice -
          (b.discountAmount || 0) -
          (b.loyaltyDiscountAmount || 0) -
          (b.referralCreditUsed || 0) -
          (b.giftCardAmountUsed || 0)
      );
      const calculatedPoints = b.pointsEarned ?? calculateBookingPointsEarned(netPaid, config);
      const earned = b.status === 'completed' ? calculatedPoints : 0;
      const pending = b.status === 'confirmed' ? calculatedPoints : 0;
      const redeemed = b.pointsRedeemed || 0;
      const refCredit = b.referralCreditUsed || 0;

      totalPointsEarned += earned;
      pendingPoints += pending;
      totalPointsRedeemed += redeemed;
      spentReferralCredits += refCredit;

      return {
        id: b.id,
        date: b.date,
        bookingCode: b.code,
        serviceName: b.serviceName,
        pointsEarned: earned,
        pointsRedeemed: redeemed,
        referralCreditUsed: refCredit,
        status: b.status,
      };
    });

  const availablePoints = Math.max(0, totalPointsEarned - totalPointsRedeemed);
  const pointsWorthNgn = Math.floor((availablePoints * nairaPer100) / 100);

  // Successful referrals: non-cancelled, non-no-show friend bookings using this member's code
  const successfulReferrals = bookings.filter((b) => {
    if (b.status === 'cancelled' || b.status === 'no-show') return false;
    if (!b.referralCodeUsed) return false;
    return b.referralCodeUsed.trim().toUpperCase() === referralCode.toUpperCase();
  }).length;

  const earnedReferralCredits = successfulReferrals * referralRewardNgn;
  const availableReferralCredits = Math.max(0, earnedReferralCredits - spentReferralCredits);

  const tierLabel =
    completedCuts >= 5 || totalPointsEarned >= 500
      ? 'Crown VIP'
      : completedCuts >= 3 || totalPointsEarned >= 250
      ? 'Gold Chair'
      : 'Member';

  return {
    completedCuts,
    stampsInCycle,
    rewardReady,
    tierLabel,
    referralCode,
    referralLink,
    successfulReferrals,
    earnedReferralCredits,
    spentReferralCredits,
    availableReferralCredits,
    totalPointsEarned,
    pendingPoints,
    totalPointsRedeemed,
    availablePoints,
    pointsWorthNgn,
    pointTransactions,
  };
}

/**
 * Generates a short human-readable booking code (e.g. CB-4829).
 */
export function generateBookingCode(prefix = 'CB'): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4) || 'CB';
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${cleanPrefix}-${num}`;
}

/**
 * Builds the 3 automated reminder messages (24h before, 2h before, thank-you after)
 * for a confirmed booking.
 */
export function buildReminderLogs(
  booking: Booking,
  businessName: string,
  channel: 'WhatsApp' | 'SMS' | 'Email',
  templates?: { before24h: string; before2h: string; thankYou: string },
  config?: Partial<ReminderAutomationConfig>
): ReminderLog[] {
  const [y, m, d] = booking.date.split('-').map(Number);
  const [hh, mm] = booking.time.split(':').map(Number);
  const apptDate = new Date(y, m - 1, d, hh, mm);

  const r24 = new Date(apptDate.getTime() - 24 * 60 * 60 * 1000);
  const r2 = new Date(apptDate.getTime() - 2 * 60 * 60 * 1000);
  const rAfter = new Date(apptDate.getTime() + (booking.durationMinutes + 30) * 60 * 1000);

  const fill = (tpl: string) =>
    tpl
      .replace(/\{name\}/g, booking.customerName)
      .replace(/\{service\}/g, booking.serviceName)
      .replace(/\{barber\}/g, booking.barberName)
      .replace(/\{time\}/g, booking.time)
      .replace(/\{code\}/g, booking.code)
      .replace(/\{shop\}/g, businessName);

  const tpl24 =
    templates?.before24h ||
    `Hi {name}, reminder from {shop}: your {service} with {barber} is tomorrow at {time}.`;
  const tpl2 =
    templates?.before2h ||
    `Hi {name}, your {service} at {shop} starts in 2 hours ({time}) with {barber}. See you soon!`;
  const tplThanks =
    templates?.thankYou ||
    `Thanks for visiting {shop}, {name}! Hope you love your fresh cut. Book anytime!`;

  const logs: ReminderLog[] = [];
  const commonMeta = {
    appointmentDate: booking.date,
    appointmentTime: booking.time,
    barberName: booking.barberName,
    serviceName: booking.serviceName,
  };

  if (config?.send24hBefore !== false) {
    logs.push({
      id: `${booking.id}-24h`,
      bookingId: booking.id,
      bookingCode: booking.code,
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      type: '24h_before',
      channel,
      message: fill(tpl24),
      scheduledFor: r24.toISOString(),
      sent: false,
      ...commonMeta,
    });
  }

  if (config?.send2hBefore !== false) {
    logs.push({
      id: `${booking.id}-2h`,
      bookingId: booking.id,
      bookingCode: booking.code,
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      type: '2h_before',
      channel,
      message: fill(tpl2),
      scheduledFor: r2.toISOString(),
      sent: false,
      ...commonMeta,
    });
  }

  if (config?.sendThankYouAfter !== false) {
    logs.push({
      id: `${booking.id}-thankyou`,
      bookingId: booking.id,
      bookingCode: booking.code,
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      type: 'thank_you',
      channel,
      message: fill(tplThanks),
      scheduledFor: rAfter.toISOString(),
      sent: false,
      ...commonMeta,
    });
  }

  return logs;
}

/**
 * Computes net payable service amount after promo, loyalty, referral, and gift card deductions.
 */
export function getBookingNetServiceTotal(b: Booking): number {
  return Math.max(
    0,
    b.servicePrice -
      (b.discountAmount || 0) -
      (b.loyaltyDiscountAmount || 0) -
      (b.referralCreditUsed || 0) -
      (b.giftCardAmountUsed || 0)
  );
}

/**
 * Generates a unique digital gift card code (e.g. "CB-GIFT-4821").
 */
export function generateGiftCardCode(prefix = 'CB'): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4) || 'CB';
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${cleanPrefix}-GIFT-${num}`;
}

/**
 * Validates and calculates discount amount for a digital gift card or cut voucher.
 */
export function evaluateGiftCard(
  rawCode: string,
  remainingSubtotalNgn: number,
  giftCards: GiftCard[] = []
): {
  valid: boolean;
  card?: GiftCard;
  appliedAmount: number;
  error?: string;
} {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { valid: false, appliedAmount: 0, error: 'Enter a gift card code (e.g. SC-GIFT-1234).' };
  }
  const matched = giftCards.find((g) => g.code.trim().toUpperCase() === code);
  if (!matched) {
    return { valid: false, appliedAmount: 0, error: 'Gift card code not found.' };
  }
  if (!matched.active) {
    return { valid: false, appliedAmount: 0, error: 'This gift card is currently paused.' };
  }
  if (matched.remainingBalance <= 0) {
    return { valid: false, appliedAmount: 0, error: 'This gift card has 0 balance remaining.' };
  }
  const appliedAmount = Math.min(Math.max(0, remainingSubtotalNgn), matched.remainingBalance);
  return {
    valid: true,
    card: matched,
    appliedAmount,
  };
}

/**
 * Generates sequential live walk-in queue ticket code (e.g. "Q-101").
 */
export function generateQueueTicketCode(existing: QueueEntry[] = []): string {
  const numbers = existing
    .map((q) => Number(q.ticketCode.replace(/\D/g, '')))
    .filter((n) => !Number.isNaN(n) && n >= 100);
  const next = numbers.length > 0 ? Math.max(...numbers) + 1 : 101;
  return `Q-${next}`;
}

/**
 * Summarizes active walk-in queue counts and estimated wait time in minutes.
 */
export function getLiveQueueSummary(
  entries: QueueEntry[],
  staffCount: number
): {
  waitingCount: number;
  inChairCount: number;
  estimatedWaitMinutes: number;
} {
  const activeChairs = Math.max(1, staffCount);
  const waiting = entries.filter((e) => e.status === 'waiting');
  const inChair = entries.filter((e) => e.status === 'in-chair');
  const waitingMinutes = waiting.reduce((sum, e) => sum + Math.max(15, e.estimatedMinutes || 30), 0);
  const inChairBuffer = inChair.length > 0 ? Math.round(20 / activeChairs) : 0;
  const estimatedWaitMinutes =
    waiting.length === 0 ? inChairBuffer : Math.max(10, Math.round(waitingMinutes / activeChairs) + inChairBuffer);

  return {
    waitingCount: waiting.length,
    inChairCount: inChair.length,
    estimatedWaitMinutes,
  };
}

/**
 * Aggregates real completed booking star ratings per barberId.
 */
export function getBarberRatingsMap(
  bookings: Booking[]
): Record<string, { average: number; count: number }> {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const b of bookings) {
    if (b.status !== 'completed' || !b.rating || b.rating < 1 || b.rating > 5) continue;
    const prev = totals.get(b.barberId) || { sum: 0, count: 0 };
    prev.sum += b.rating;
    prev.count += 1;
    totals.set(b.barberId, prev);
  }
  const result: Record<string, { average: number; count: number }> = {};
  for (const [barberId, { sum, count }] of totals.entries()) {
    result[barberId] = {
      average: Math.round((sum / count) * 10) / 10,
      count,
    };
  }
  return result;
}

/**
 * Computes YYYY-MM-DD for recommended next grooming session after cycleDays.
 */
export function getNextRecommendedCutDate(dateStr: string, cycleDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + Math.max(1, cycleDays));
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Generates an RFC 5545 .ics calendar file string for 1-tap client calendar sync.
 */
export function generateBookingICSContent(
  booking: Booking,
  businessName: string,
  shopAddress: string
): string {
  const [y, m, d] = booking.date.split('-').map(Number);
  const [hh, mm] = booking.time.split(':').map(Number);
  const start = new Date(y, m - 1, d, hh, mm, 0);
  const end = new Date(start.getTime() + (booking.durationMinutes || 30) * 60000);

  const fmt = (dt: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(
      dt.getHours()
    )}${pad(dt.getMinutes())}00`;
  };

  const escapeText = (val: string) =>
    val.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  const location =
    booking.bookingLocation === 'home' && booking.homeAddress
      ? `Home Service: ${booking.homeAddress}`
      : `${businessName}, ${shopAddress}`;

  const addOnSummary =
    booking.addOns && booking.addOns.length > 0
      ? `Add-ons: ${booking.addOns.map((a) => a.name).join(', ')}. `
      : '';

  const description = `${addOnSummary}Booking Code: ${booking.code}. Barber: ${booking.barberName}.`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Smartcuts Barbershop//Booking//EN',
    'BEGIN:VEVENT',
    `UID:${booking.id}@smartcuts`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${escapeText(`${booking.serviceName} at ${businessName}`)}`,
    `DESCRIPTION:${escapeText(description)}`,
    `LOCATION:${escapeText(location)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

/**
 * Serializes all bookings into an RFC 4180 CSV report for owner reporting.
 */
export function buildBookingsCsvContent(bookings: Booking[]): string {
  const headers = [
    'Code',
    'Date',
    'Time',
    'Customer',
    'Phone',
    'Service',
    'AddOns',
    'Tier',
    'Location',
    'HomeAddress',
    'Barber',
    'Subtotal',
    'Discount',
    'LoyaltyDiscount',
    'ReferralCreditUsed',
    'GiftCardCode',
    'GiftCardUsed',
    'NetTotal',
    'TipAmount',
    'PointsEarned',
    'Deposit',
    'PromoCode',
    'ReferralCodeUsed',
    'Rating',
    'Status',
  ];

  const escapeCell = (val: string | number | undefined) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };

  const lines = [
    headers.join(','),
    ...bookings.map((b) =>
      [
        b.code,
        b.date,
        b.time,
        b.customerName,
        b.customerPhone,
        b.serviceName,
        b.addOns && b.addOns.length > 0 ? b.addOns.map((a) => a.name).join('; ') : '',
        b.serviceTier || 'standard',
        b.bookingLocation || 'shop',
        b.homeAddress || '',
        b.barberName,
        b.servicePrice,
        b.discountAmount || 0,
        b.loyaltyDiscountAmount || 0,
        b.referralCreditUsed || 0,
        b.giftCardCodeUsed || '',
        b.giftCardAmountUsed || 0,
        getBookingNetServiceTotal(b),
        b.tipAmount || 0,
        b.status === 'completed' ? b.pointsEarned || 0 : 0,
        b.depositAmount,
        b.promoCode || '',
        b.referralCodeUsed || '',
        b.rating || '',
        b.status,
      ]
        .map(escapeCell)
        .join(',')
    ),
  ];

  return lines.join('\n');
}

/**
 * Triggers a browser CSV download of all bookings.
 */
export function triggerBookingsCsvDownload(
  bookings: Booking[],
  filenamePrefix = 'smartcuts-bookings'
): void {
  const csv = buildBookingsCsvContent(bookings);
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

export type AnalyticsTimeframe = '7d' | '30d' | 'all';

/**
 * Filters bookings to a rolling date window (7d, 30d, or all) based on booking.date (YYYY-MM-DD).
 */
export function filterBookingsByTimeframe(
  bookings: Booking[],
  timeframe: AnalyticsTimeframe,
  referenceDate?: Date
): Booking[] {
  if (timeframe === 'all') return bookings;
  const days = timeframe === '7d' ? 7 : 30;
  const ref = referenceDate ? new Date(referenceDate) : new Date();
  ref.setHours(0, 0, 0, 0);
  const start = new Date(ref);
  start.setDate(ref.getDate() - (days - 1));
  const y = start.getFullYear();
  const m = String(start.getMonth() + 1).padStart(2, '0');
  const d = String(start.getDate()).padStart(2, '0');
  const minDate = `${y}-${m}-${d}`;
  return bookings.filter((b) => b.date >= minDate);
}

/**
 * Builds chronological booking trend points (count, completed count, net revenue) for Recharts.
 */
export function getBookingTrendsData(
  bookings: Booking[],
  timeframe: AnalyticsTimeframe = '30d',
  referenceDate?: Date
): { date: string; label: string; bookings: number; completed: number; revenue: number }[] {
  const filtered = filterBookingsByTimeframe(bookings, timeframe, referenceDate).filter(
    (b) => b.status !== 'cancelled'
  );

  const byDate = new Map<string, { bookings: number; completed: number; revenue: number }>();
  for (const b of filtered) {
    const prev = byDate.get(b.date) || { bookings: 0, completed: 0, revenue: 0 };
    prev.bookings += 1;
    if (b.status === 'completed') {
      prev.completed += 1;
      prev.revenue += getBookingNetServiceTotal(b);
    }
    byDate.set(b.date, prev);
  }

  const formatShort = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  if (timeframe === '7d' || timeframe === '30d') {
    const days = timeframe === '7d' ? 7 : 30;
    const ref = referenceDate ? new Date(referenceDate) : new Date();
    ref.setHours(0, 0, 0, 0);
    const series: { date: string; label: string; bookings: number; completed: number; revenue: number }[] = [];

    // Include observed future dates inside the list as well if present
    const windowDates = new Set<string>();
    for (let i = days - 1; i >= 0; i--) {
      const dt = new Date(ref);
      dt.setDate(ref.getDate() - i);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate()
      ).padStart(2, '0')}`;
      windowDates.add(iso);
    }
    for (const dateKey of byDate.keys()) {
      windowDates.add(dateKey);
    }

    for (const dateStr of Array.from(windowDates).sort()) {
      const entry = byDate.get(dateStr) || { bookings: 0, completed: 0, revenue: 0 };
      series.push({
        date: dateStr,
        label: formatShort(dateStr),
        bookings: entry.bookings,
        completed: entry.completed,
        revenue: entry.revenue,
      });
    }
    return series;
  }

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateStr, entry]) => ({
      date: dateStr,
      label: formatShort(dateStr),
      bookings: entry.bookings,
      completed: entry.completed,
      revenue: entry.revenue,
    }));
}

/**
 * Aggregates booking density and revenue by hour of day for Peak Hours bar charts.
 */
export function getPeakHoursDistribution(
  bookings: Booking[]
): { hour: string; bookings: number; revenue: number }[] {
  const buckets = new Map<string, { bookings: number; revenue: number }>();
  for (const b of bookings) {
    if (b.status === 'cancelled') continue;
    const hourPrefix = b.time.slice(0, 2);
    if (!/^\d{2}$/.test(hourPrefix)) continue;
    const hour = `${hourPrefix}:00`;
    const prev = buckets.get(hour) || { bookings: 0, revenue: 0 };
    prev.bookings += 1;
    prev.revenue += getBookingNetServiceTotal(b);
    buckets.set(hour, prev);
  }
  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hour, data]) => ({
      hour,
      bookings: data.bookings,
      revenue: data.revenue,
    }));
}

export interface MonthlySummaryRevenuePoint {
  month: string; // YYYY-MM
  label: string; // e.g. "Oct '26"
  completedRevenue: number;
  retainedDeposits: number;
  tipsTotal: number;
  totalRevenue: number; // completedRevenue + tipsTotal
  archivedCount: number;
  completedCount: number;
  noShowCount: number;
  cancelledCount: number;
}

/**
 * Formats Firestore `monthlySummaries` archive records into a chronological series
 * for the Recharts Monthly Revenue Trend LineChart.
 */
export function getMonthlySummaryRevenueTrendData(
  monthlySummaries: Record<string, MonthlyArchiveSummary> = {}
): MonthlySummaryRevenuePoint[] {
  return Object.entries(monthlySummaries)
    .filter(([monthKey, summary]) => Boolean(summary) && /^\d{4}-\d{2}$/.test(monthKey))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, summary]) => {
      const [y, m] = monthKey.split('-').map(Number);
      const dt = new Date(y, m - 1, 1);
      const monthShort = dt.toLocaleDateString('en-US', { month: 'short' });
      const yearShort = String(y).slice(-2);
      const completedRevenue = Math.max(0, summary.completedRevenue || 0);
      const retainedDeposits = Math.max(0, summary.retainedDeposits || 0);
      const tipsTotal = Math.max(0, summary.tipsTotal || 0);
      return {
        month: monthKey,
        label: `${monthShort} '${yearShort}`,
        completedRevenue,
        retainedDeposits,
        tipsTotal,
        totalRevenue: completedRevenue + tipsTotal,
        archivedCount: summary.archivedCount || summary.totalBookings || 0,
        completedCount: summary.completedCount || 0,
        noShowCount: summary.noShowCount || 0,
        cancelledCount: summary.cancelledCount || 0,
      };
    });
}

export interface MonthlyBookingTrendPoint {
  month: string; // YYYY-MM
  label: string; // e.g. "Nov '26"
  bookings: number;
  completed: number;
  revenue: number;
  projectedRevenue: number;
}

/**
 * Aggregates monthly booking counts and revenue across live bookings and archived monthly summaries
 * over the trailing `monthsCount` months (default 6) for Booking Trends planning charts.
 */
export function getMonthlyBookingTrendsData(
  bookings: Booking[],
  monthlySummaries: Record<string, MonthlyArchiveSummary> = {},
  monthsCount = 6,
  referenceDate?: Date
): MonthlyBookingTrendPoint[] {
  const safeCount = Math.max(1, Math.min(24, Math.round(monthsCount)));
  const ref = referenceDate ? new Date(referenceDate) : new Date();
  const buckets = new Map<
    string,
    { bookings: number; completed: number; revenue: number; projectedRevenue: number }
  >();

  // Pre-seed trailing N calendar months so the monthly timeline is continuous
  for (let i = safeCount - 1; i >= 0; i--) {
    const dt = new Date(ref.getFullYear(), ref.getMonth() - i, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    buckets.set(key, { bookings: 0, completed: 0, revenue: 0, projectedRevenue: 0 });
  }

  // Merge archived monthly summaries first
  for (const [monthKey, summary] of Object.entries(monthlySummaries)) {
    if (!buckets.has(monthKey)) continue;
    const prev = buckets.get(monthKey)!;
    const activeArchived = Math.max(0, (summary.totalBookings || 0) - (summary.cancelledCount || 0));
    prev.bookings += activeArchived;
    prev.completed += summary.completedCount || 0;
    prev.revenue += summary.completedRevenue || 0;
    prev.projectedRevenue += summary.completedRevenue || 0;
  }

  // Merge live bookings
  for (const b of bookings) {
    if (b.status === 'cancelled') continue;
    const monthKey = b.date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthKey) || !buckets.has(monthKey)) continue;
    const prev = buckets.get(monthKey)!;
    const net = getBookingNetServiceTotal(b);
    prev.bookings += 1;
    prev.projectedRevenue += net;
    if (b.status === 'completed') {
      prev.completed += 1;
      prev.revenue += net;
    }
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, stats]) => {
      const [y, m] = month.split('-').map(Number);
      const dt = new Date(y, m - 1, 1);
      const monthShort = dt.toLocaleDateString('en-US', { month: 'short' });
      const yearShort = String(y).slice(-2);
      return {
        month,
        label: `${monthShort} '${yearShort}`,
        bookings: stats.bookings,
        completed: stats.completed,
        revenue: stats.revenue,
        projectedRevenue: stats.projectedRevenue,
      };
    });
}

/**
 * Derives peak month, busiest hour, and peak season planning insights from monthly + hourly trends.
 */
export function getBookingPlanningInsights(
  monthlyData: MonthlyBookingTrendPoint[],
  peakHoursData: { hour: string; bookings: number; revenue: number }[]
): {
  peakMonth: MonthlyBookingTrendPoint | null;
  peakHour: { hour: string; bookings: number; revenue: number } | null;
  peakSeason: { name: string; bookings: number; revenue: number } | null;
} {
  const nonEmptyMonths = monthlyData.filter((m) => m.bookings > 0 || m.revenue > 0);
  const peakMonth =
    nonEmptyMonths.length > 0
      ? [...nonEmptyMonths].sort(
          (a, b) => b.bookings - a.bookings || b.revenue - a.revenue || b.projectedRevenue - a.projectedRevenue
        )[0]
      : null;

  const nonEmptyHours = peakHoursData.filter((h) => h.bookings > 0);
  const peakHour =
    nonEmptyHours.length > 0
      ? [...nonEmptyHours].sort((a, b) => b.bookings - a.bookings || b.revenue - a.revenue)[0]
      : null;

  const seasonDefs = [
    { name: 'Q1 (Jan–Mar)', months: new Set([1, 2, 3]) },
    { name: 'Q2 (Apr–Jun)', months: new Set([4, 5, 6]) },
    { name: 'Q3 (Jul–Sep)', months: new Set([7, 8, 9]) },
    { name: 'Q4 (Oct–Dec)', months: new Set([10, 11, 12]) },
  ];

  const seasonTotals = seasonDefs
    .map((def) => {
      let bookings = 0;
      let revenue = 0;
      for (const m of monthlyData) {
        const monthNum = Number(m.month.slice(5, 7));
        if (def.months.has(monthNum)) {
          bookings += m.bookings;
          revenue += m.projectedRevenue;
        }
      }
      return { name: def.name, bookings, revenue };
    })
    .filter((s) => s.bookings > 0);

  const peakSeason =
    seasonTotals.length > 0
      ? [...seasonTotals].sort((a, b) => b.bookings - a.bookings || b.revenue - a.revenue)[0]
      : null;

  return { peakMonth, peakHour, peakSeason };
}

export interface MonthlyRevenueGrowth {
  currentMonth: MonthlyBookingTrendPoint | null;
  previousMonth: MonthlyBookingTrendPoint | null;
  currentRevenue: number;
  previousRevenue: number;
  growthPercent: number;
  hasPreviousBaseline: boolean;
  direction: 'up' | 'down' | 'flat';
  formattedPercent: string;
}

/**
 * Compares the current (latest) month's revenue against the immediately preceding month
 * from a chronological MonthlyBookingTrendPoint series.
 */
export function getMonthlyRevenueGrowth(
  monthlyData: MonthlyBookingTrendPoint[]
): MonthlyRevenueGrowth {
  if (monthlyData.length === 0) {
    return {
      currentMonth: null,
      previousMonth: null,
      currentRevenue: 0,
      previousRevenue: 0,
      growthPercent: 0,
      hasPreviousBaseline: false,
      direction: 'flat',
      formattedPercent: '0%',
    };
  }

  const currentMonth = monthlyData[monthlyData.length - 1];
  const previousMonth = monthlyData.length >= 2 ? monthlyData[monthlyData.length - 2] : null;
  const currentRevenue = currentMonth.projectedRevenue;
  const previousRevenue = previousMonth ? previousMonth.projectedRevenue : 0;

  if (previousRevenue > 0) {
    const rawPct = ((currentRevenue - previousRevenue) / previousRevenue) * 100;
    const growthPercent = Math.round(rawPct * 10) / 10;
    const direction: 'up' | 'down' | 'flat' =
      growthPercent > 0 ? 'up' : growthPercent < 0 ? 'down' : 'flat';
    const absLabel = Number.isInteger(growthPercent)
      ? `${growthPercent}%`
      : `${growthPercent.toFixed(1)}%`;
    return {
      currentMonth,
      previousMonth,
      currentRevenue,
      previousRevenue,
      growthPercent,
      hasPreviousBaseline: true,
      direction,
      formattedPercent: growthPercent > 0 ? `+${absLabel}` : absLabel,
    };
  }

  if (currentRevenue > 0) {
    return {
      currentMonth,
      previousMonth,
      currentRevenue,
      previousRevenue: 0,
      growthPercent: 100,
      hasPreviousBaseline: false,
      direction: 'up',
      formattedPercent: '+100%',
    };
  }

  return {
    currentMonth,
    previousMonth,
    currentRevenue: 0,
    previousRevenue: 0,
    growthPercent: 0,
    hasPreviousBaseline: false,
    direction: 'flat',
    formattedPercent: '0%',
  };
}

/**
 * Aggregates service popularity and net revenue for horizontal Recharts bar charts.
 */
export function getPopularServicesData(
  bookings: Booking[],
  limit = 6
): { name: string; shortName: string; bookings: number; revenue: number }[] {
  const counts = new Map<string, { bookings: number; revenue: number }>();
  for (const b of bookings) {
    if (b.status === 'cancelled') continue;
    const prev = counts.get(b.serviceName) || { bookings: 0, revenue: 0 };
    prev.bookings += 1;
    prev.revenue += getBookingNetServiceTotal(b);
    counts.set(b.serviceName, prev);
  }
  return Array.from(counts.entries())
    .map(([name, stats]) => ({
      name,
      shortName: name.length > 24 ? `${name.slice(0, 22)}…` : name,
      bookings: stats.bookings,
      revenue: stats.revenue,
    }))
    .sort((a, b) => b.bookings - a.bookings || b.revenue - a.revenue)
    .slice(0, limit);
}

/**
 * Resolves owner-configured accepted payment methods with safe fallback if all are toggled off.
 */
export function resolvePaymentMethods(
  settings?: Pick<ShopSettings, 'paymentMethods' | 'allowPayOnArrival'>
): {
  paystack: boolean;
  payOnArrival: boolean;
  bankTransfer: boolean;
  bankAccountDetails: string;
} {
  const paystack = settings?.paymentMethods?.paystack ?? true;
  const payOnArrival = settings?.paymentMethods?.payOnArrival ?? settings?.allowPayOnArrival ?? false;
  const bankTransfer = settings?.paymentMethods?.bankTransfer ?? false;
  const bankAccountDetails =
    settings?.paymentMethods?.bankAccountDetails?.trim() ||
    'Smartcuts Barbershop · Al Rajhi Bank · SA03 8000 0000 6080 1016 7519';

  if (!paystack && !payOnArrival && !bankTransfer) {
    return {
      paystack: false,
      payOnArrival: true,
      bankTransfer: false,
      bankAccountDetails,
    };
  }

  return {
    paystack,
    payOnArrival,
    bankTransfer,
    bankAccountDetails,
  };
}

/**
 * Pulls deduplicated customer contact profiles from past bookings and optional registered members
 * for Owner Email Marketing campaigns.
 */
export function extractCustomerMarketingContacts(
  bookings: Booking[],
  members: MemberProfile[] = [],
  waitlist: WaitlistEntry[] = []
): CustomerMarketingContact[] {
  const memberById = new Map<string, MemberProfile>();
  const memberByPhone = new Map<string, MemberProfile>();
  const memberByName = new Map<string, MemberProfile>();

  for (const m of members) {
    if (m.id) memberById.set(m.id, m);
    const digits = m.phone.replace(/\D/g, '').slice(-10);
    if (digits.length >= 7) memberByPhone.set(digits, m);
    const normName = m.fullName.trim().toLowerCase();
    if (normName) memberByName.set(normName, m);
  }

  const byKey = new Map<string, CustomerMarketingContact>();

  for (const b of bookings) {
    const phoneDigits = b.customerPhone.replace(/\D/g, '').slice(-10);
    const normName = b.customerName.trim().toLowerCase();
    const matchedMember =
      (b.memberId ? memberById.get(b.memberId) : undefined) ||
      (phoneDigits.length >= 7 ? memberByPhone.get(phoneDigits) : undefined) ||
      (normName ? memberByName.get(normName) : undefined);

    const resolvedEmail = (b.customerEmail || matchedMember?.email || '').trim().toLowerCase();
    const contactKey = resolvedEmail
      ? `email:${resolvedEmail}`
      : phoneDigits.length >= 7
      ? `tel:${phoneDigits}`
      : `name:${normName || b.id}`;

    const isCancelled = b.status === 'cancelled';
    const netSpend = isCancelled ? 0 : getBookingNetServiceTotal(b);
    const isCompleted = b.status === 'completed';

    const existing = byKey.get(contactKey);
    if (!existing) {
      byKey.set(contactKey, {
        key: contactKey,
        customerName: b.customerName.trim() || matchedMember?.fullName || 'Client',
        ...(resolvedEmail ? { customerEmail: resolvedEmail } : {}),
        customerPhone: b.customerPhone.trim(),
        totalBookings: isCancelled ? 0 : 1,
        completedBookings: isCompleted ? 1 : 0,
        totalSpent: netSpend,
        lastVisitDate: b.date,
        lastServiceName: b.serviceName,
        isVipClient: b.serviceTier === 'vip',
      });
    } else {
      if (!existing.customerEmail && resolvedEmail) {
        existing.customerEmail = resolvedEmail;
      }
      if (!existing.customerPhone && b.customerPhone.trim()) {
        existing.customerPhone = b.customerPhone.trim();
      }
      if (!isCancelled) {
        existing.totalBookings += 1;
        existing.totalSpent += netSpend;
      }
      if (isCompleted) {
        existing.completedBookings += 1;
      }
      if (b.serviceTier === 'vip') {
        existing.isVipClient = true;
      }
      if (b.date >= existing.lastVisitDate) {
        existing.lastVisitDate = b.date;
        existing.lastServiceName = b.serviceName;
      }
    }
  }

  for (const w of waitlist) {
    if (!w.marketingEmailOptIn || !w.customerEmail) continue;
    const resolvedEmail = w.customerEmail.trim().toLowerCase();
    if (!resolvedEmail.includes('@')) continue;
    const contactKey = `email:${resolvedEmail}`;
    if (!byKey.has(contactKey)) {
      byKey.set(contactKey, {
        key: contactKey,
        customerName: w.customerName.trim() || 'Waitlist Subscriber',
        customerEmail: resolvedEmail,
        customerPhone: w.customerPhone.trim(),
        totalBookings: 0,
        completedBookings: 0,
        totalSpent: 0,
        lastVisitDate: w.date,
        lastServiceName: `${w.serviceName} (Waitlist Opt-In)`,
        isVipClient: false,
      });
    }
  }

  return Array.from(byKey.values()).sort(
    (a, b) => b.lastVisitDate.localeCompare(a.lastVisitDate) || b.totalBookings - a.totalBookings
  );
}

export function filterMarketingContacts(
  contacts: CustomerMarketingContact[],
  segment: 'all' | 'repeat' | 'vip' | 'recent',
  referenceDate?: Date
): CustomerMarketingContact[] {
  const ref = referenceDate ? new Date(referenceDate) : new Date();
  ref.setHours(0, 0, 0, 0);
  const cutoff = new Date(ref);
  cutoff.setDate(cutoff.getDate() - 30);

  return contacts.filter((c) => {
    if (segment === 'repeat') return c.totalBookings >= 2;
    if (segment === 'vip') return c.isVipClient;
    if (segment === 'recent') {
      const [y, m, d] = c.lastVisitDate.split('-').map(Number);
      if (!y || !m || !d) return false;
      const dt = new Date(y, m - 1, d);
      return dt.getTime() >= cutoff.getTime();
    }
    return true;
  });
}

export function renderCampaignEmailText(
  template: string,
  contactName: string,
  shopName: string
): string {
  const firstName = (contactName || 'Valued Client').trim().split(' ')[0] || 'Valued Client';
  return template
    .replaceAll('{name}', firstName)
    .replaceAll('{shop}', shopName);
}

export function buildMailtoBccHref(
  emails: string[],
  subject: string,
  body: string
): string {
  const cleanEmails = Array.from(
    new Set(emails.map((e) => e.trim().toLowerCase()).filter((e) => e.includes('@')))
  );
  const params = new URLSearchParams();
  if (cleanEmails.length > 0) {
    params.set('bcc', cleanEmails.join(','));
  }
  if (subject.trim()) {
    params.set('subject', subject.trim());
  }
  if (body.trim()) {
    params.set('body', body.trim());
  }
  return `mailto:?${params.toString().replace(/\+/g, '%20')}`;
}

// ============================================================================
// SLOT WAITLIST & INTELLIGENT REMINDERS
// ============================================================================

export function matchesWaitlistWindow(time: string, window: WaitlistTimeWindow): boolean {
  if (window === 'any') return true;
  const mins = timeToMinutes(time);
  if (window === 'morning') return mins < 12 * 60;
  if (window === 'afternoon') return mins >= 12 * 60 && mins < 17 * 60;
  if (window === 'evening') return mins >= 17 * 60;
  return true;
}

export interface WaitlistSlotMatch {
  entry: WaitlistEntry;
  openedSlot: string;
  message: string;
}

/**
 * Checks waiting waitlist entries against newly opened slots on a given date/barber
 * (e.g. after a booking cancellation or reschedule) and builds automated notification copy.
 */
export function findMatchingWaitlistNotifications(
  waitlist: WaitlistEntry[],
  freedDate: string,
  freedBarberId: string,
  staff: StaffMember[],
  openingHours: OpeningHours,
  closedDays: number[],
  blockedDates: string[],
  updatedBookings: Booking[],
  businessName: string,
  referenceNow?: Date,
  holidayDates: HolidayDate[] = []
): WaitlistSlotMatch[] {
  const candidates = waitlist
    .filter(
      (entry) =>
        entry.status === 'waiting' &&
        entry.date === freedDate &&
        (entry.barberId === 'any' || entry.barberId === freedBarberId)
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  if (candidates.length === 0) return [];

  const matches: WaitlistSlotMatch[] = [];
  for (const entry of candidates) {
    const slots = generateTimeSlots(
      entry.date,
      entry.durationMinutes,
      entry.barberId,
      openingHours,
      closedDays,
      blockedDates,
      staff,
      updatedBookings,
      undefined,
      holidayDates
    );
    const refNow = referenceNow || new Date();
    const todayStr = `${refNow.getFullYear()}-${String(refNow.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(refNow.getDate()).padStart(2, '0')}`;
    const nowMinutes = refNow.getHours() * 60 + refNow.getMinutes();

    const openSlot = slots.find((s) => {
      if (!s.available) return false;
      if (entry.date === todayStr && timeToMinutes(s.time) < nowMinutes) return false;
      return matchesWaitlistWindow(s.time, entry.preferredTimeWindow);
    });
    if (!openSlot) continue;

    const firstName = entry.customerName.trim().split(' ')[0] || entry.customerName;
    const message = `Good news ${firstName}! A ${entry.serviceName} slot just opened at ${businessName} on ${entry.date} at ${openSlot.time} (${entry.barberName}). Open the app to claim it before it fills up!`;
    matches.push({
      entry,
      openedSlot: openSlot.time,
      message,
    });
  }

  return matches;
}

export function formatPhoneForWhatsApp(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) return cleaned.slice(1);
  if (/^05\d{8}$/.test(cleaned)) {
    return `966${cleaned.slice(1)}`;
  }
  if (cleaned.startsWith('0') && cleaned.length >= 10) {
    return `234${cleaned.slice(1)}`;
  }
  return cleaned;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = formatPhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export type ReminderUrgency = 'due_now' | 'upcoming' | 'sent' | 'skipped';
export type ReminderRiskLevel = 'secured' | 'needs_confirmation' | 'checked_in' | 'cancelled';

export interface EnrichedReminder {
  log: ReminderLog;
  booking?: Booking;
  urgency: ReminderUrgency;
  riskLevel: ReminderRiskLevel;
  hoursUntilScheduled: number;
  whatsappUrl: string;
}

/**
 * Enriches raw ReminderLogs with booking state, urgency classification,
 * no-show risk level, auto-suppression for cancelled bookings, and WhatsApp links.
 */
export function enrichReminderQueue(
  reminders: ReminderLog[],
  bookings: Booking[],
  now: Date = new Date(),
  autoSkipCancelled = true
): EnrichedReminder[] {
  const bookingById = new Map(bookings.map((b) => [b.id, b]));
  const nowMs = now.getTime();

  const items: EnrichedReminder[] = reminders.map((log) => {
    const booking = bookingById.get(log.bookingId);
    const schedMs = new Date(log.scheduledFor).getTime();
    const hoursUntilScheduled = Number.isNaN(schedMs)
      ? 0
      : Math.round(((schedMs - nowMs) / 3600000) * 10) / 10;

    const isCancelledOrNoShow =
      booking?.status === 'cancelled' || booking?.status === 'no-show';

    let riskLevel: ReminderRiskLevel = 'secured';
    if (isCancelledOrNoShow) {
      riskLevel = 'cancelled';
    } else if (booking?.checkedInAt || booking?.status === 'completed') {
      riskLevel = 'checked_in';
    } else if (booking && (booking.depositAmount === 0 || booking.paymentMethodUsed === 'arrival')) {
      riskLevel = 'needs_confirmation';
    }

    let urgency: ReminderUrgency;
    if (log.sent) {
      urgency = 'sent';
    } else if (autoSkipCancelled && isCancelledOrNoShow) {
      urgency = 'skipped';
    } else if (log.type === 'waitlist_open' || schedMs <= nowMs + 30 * 60 * 1000) {
      urgency = 'due_now';
    } else {
      urgency = 'upcoming';
    }

    return {
      log,
      booking,
      urgency,
      riskLevel,
      hoursUntilScheduled,
      whatsappUrl: buildWhatsAppUrl(log.customerPhone, log.message),
    };
  });

  const rank: Record<ReminderUrgency, number> = {
    due_now: 0,
    upcoming: 1,
    sent: 2,
    skipped: 3,
  };

  return items.sort((a, b) => {
    const rDiff = rank[a.urgency] - rank[b.urgency];
    if (rDiff !== 0) return rDiff;
    if (a.urgency === 'sent') {
      return b.log.scheduledFor.localeCompare(a.log.scheduledFor);
    }
    return a.log.scheduledFor.localeCompare(b.log.scheduledFor);
  });
}

// ============================================================================
// BARBER ANALYTICS, 30-DAY DAILY REVENUE, DURATION & QR CHECK-IN HELPERS
// ============================================================================

export interface DailyRevenuePoint {
  date: string;
  label: string;
  completedRevenue: number;
  confirmedRevenue: number;
  totalIncome: number;
  bookings: number;
}

/**
 * Builds a strict 30-day chronological daily income series from non-cancelled bookings
 * for Recharts revenue trend visualization.
 */
export function getDailyRevenueTrend30Days(
  bookings: Booking[],
  referenceDate?: Date
): DailyRevenuePoint[] {
  const ref = referenceDate ? new Date(referenceDate) : new Date();
  ref.setHours(0, 0, 0, 0);

  const byDate = new Map<
    string,
    { completedRevenue: number; confirmedRevenue: number; bookings: number }
  >();

  for (const b of bookings) {
    if (b.status === 'cancelled' || b.status === 'no-show') continue;
    const net = getBookingNetServiceTotal(b);
    const prev = byDate.get(b.date) || {
      completedRevenue: 0,
      confirmedRevenue: 0,
      bookings: 0,
    };
    prev.bookings += 1;
    if (b.status === 'completed') {
      prev.completedRevenue += net;
    } else if (b.status === 'confirmed') {
      prev.confirmedRevenue += net;
    }
    byDate.set(b.date, prev);
  }

  const series: DailyRevenuePoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const dt = new Date(ref);
    dt.setDate(ref.getDate() - i);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
    const label = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const entry = byDate.get(iso) || {
      completedRevenue: 0,
      confirmedRevenue: 0,
      bookings: 0,
    };
    series.push({
      date: iso,
      label,
      completedRevenue: entry.completedRevenue,
      confirmedRevenue: entry.confirmedRevenue,
      totalIncome: entry.completedRevenue + entry.confirmedRevenue,
      bookings: entry.bookings,
    });
  }

  return series;
}

export interface BarberBookingStat {
  id: string;
  name: string;
  shortName: string;
  role: string;
  totalBookings: number;
  completedCuts: number;
  confirmedBookings: number;
  revenue: number;
  tips: number;
}

/**
 * Aggregates booking volume and revenue per barber for Recharts peak-performance visualization.
 */
export function getBookingsPerBarberData(
  bookings: Booking[],
  staff: StaffMember[]
): BarberBookingStat[] {
  const rows: BarberBookingStat[] = staff.map((member) => {
    const memberBookings = bookings.filter(
      (b) => b.barberId === member.id && b.status !== 'cancelled'
    );
    const completed = memberBookings.filter((b) => b.status === 'completed');
    const confirmed = memberBookings.filter((b) => b.status === 'confirmed');
    const revenue = completed.reduce((sum, b) => sum + getBookingNetServiceTotal(b), 0);
    const tips = memberBookings.reduce((sum, b) => sum + (b.tipAmount || 0), 0);
    const firstName = member.name.trim().split(' ')[0] || member.name;

    return {
      id: member.id,
      name: member.name,
      shortName: firstName,
      role: member.role,
      totalBookings: memberBookings.length,
      completedCuts: completed.length,
      confirmedBookings: confirmed.length,
      revenue,
      tips,
    };
  });

  return rows.sort(
    (a, b) => b.totalBookings - a.totalBookings || b.revenue - a.revenue || b.completedCuts - a.completedCuts
  );
}

/**
 * Formats total expected duration in minutes into a customer-friendly string (e.g. "65 mins (1h 5m)").
 */
export function formatDurationSummary(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 60) return `${safe} mins`;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return mins === 0 ? `${safe} mins (${hours}h)` : `${safe} mins (${hours}h ${mins}m)`;
}

/**
 * Computes expected finish time ("HH:MM") given a start time ("HH:MM") and duration in minutes.
 */
export function getExpectedEndTime(startTime: string, durationMinutes: number): string {
  if (!/^\d{1,2}:\d{2}$/.test(startTime.trim())) return '';
  const startMins = timeToMinutes(startTime.trim());
  const endMins = (startMins + Math.max(0, Math.round(durationMinutes))) % (24 * 60);
  return minutesToTime(endMins);
}

/**
 * Extracts a normalized booking code (e.g. "CB-2041" or "WK-1022") from scanned QR payloads.
 * Supports "CB-CHECKIN:CB-2041", JSON {"code":"CB-2041"}, URLs with ?code=CB-2041, or bare codes.
 */
export function parseCheckInQrPayload(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const prefixMatch = trimmed.match(/^(?:SC|CB)-CHECKIN:([A-Z0-9&-]+)/i);
  if (prefixMatch?.[1]) {
    return prefixMatch[1].toUpperCase();
  }

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { code?: unknown; bookingCode?: unknown };
      const codeVal =
        typeof parsed.code === 'string'
          ? parsed.code
          : typeof parsed.bookingCode === 'string'
          ? parsed.bookingCode
          : '';
      if (codeVal.trim()) return codeVal.trim().toUpperCase();
    } catch {
      // Fall through to URL/regex matching
    }
  }

  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const url = new URL(trimmed);
      const codeParam = url.searchParams.get('code');
      if (codeParam?.trim()) return codeParam.trim().toUpperCase();
    }
  } catch {
    // ignore URL parse error
  }

  const codeMatch = trimmed.match(/(?:^|\s)([A-Z0-9&]{2,4}-\d{3,6})(?=$|\s)/i);
  if (codeMatch?.[1]) {
    return codeMatch[1].toUpperCase();
  }

  return null;
}

/**
 * Plays a gentle two-tone chime using the Web Audio API for real-time barber chat alerts.
 */
export function playNotificationChime(): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.14, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    playTone(880, 0, 0.16);
    playTone(1174.66, 0.12, 0.22);

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore autoplay restriction errors when user hasn't interacted yet
  }
}

/**
 * Filters owner bookings by selected date, optional status, and search query
 * matching customer name or booking code (case-insensitive), sorted chronologically.
 */
export function filterOwnerBookings(
  bookings: Booking[],
  filterDate: string,
  statusFilter: 'all' | Booking['status'],
  searchQuery = ''
): Booking[] {
  const query = searchQuery.trim().toLowerCase();
  return bookings
    .filter((b) => {
      if (filterDate && b.date !== filterDate) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!query) return true;
      const nameMatch = b.customerName.toLowerCase().includes(query);
      const codeMatch = b.code.toLowerCase().includes(query);
      return nameMatch || codeMatch;
    })
    .sort((a, b) => a.time.localeCompare(b.time));
}

export type OwnerTab =
  | 'bookings'
  | 'messages'
  | 'analytics'
  | 'marketing'
  | 'refunds'
  | 'services'
  | 'features'
  | 'hours'
  | 'reminders'
  | 'data';

export type OwnerPillar = 'operations' | 'growth' | 'analytics' | 'setup';

export interface OwnerPillarMeta {
  id: OwnerPillar;
  label: string;
  description: string;
  tabs: OwnerTab[];
}

export const OWNER_PILLAR_CONFIG: Record<OwnerPillar, OwnerPillarMeta> = {
  operations: {
    id: 'operations',
    label: 'Operations',
    description: 'Schedule, inbox & refunds',
    tabs: ['bookings', 'messages', 'refunds'],
  },
  growth: {
    id: 'growth',
    label: 'Clients & Growth',
    description: 'Email campaigns & reminders',
    tabs: ['marketing', 'reminders'],
  },
  analytics: {
    id: 'analytics',
    label: 'Analytics',
    description: 'Trends, revenue & barbers',
    tabs: ['analytics'],
  },
  setup: {
    id: 'setup',
    label: 'Shop Setup',
    description: 'Menu, hours, features & data',
    tabs: ['services', 'hours', 'features', 'data'],
  },
};

export const OWNER_PILLAR_ORDER: OwnerPillar[] = ['operations', 'growth', 'analytics', 'setup'];

export function getPillarForOwnerTab(tab: OwnerTab): OwnerPillar {
  for (const pillar of OWNER_PILLAR_ORDER) {
    if (OWNER_PILLAR_CONFIG[pillar].tabs.includes(tab)) {
      return pillar;
    }
  }
  return 'operations';
}

export function getDefaultTabForPillar(
  pillar: OwnerPillar,
  lastTabByPillar?: Partial<Record<OwnerPillar, OwnerTab>>
): OwnerTab {
  const allowed = OWNER_PILLAR_CONFIG[pillar].tabs;
  const remembered = lastTabByPillar?.[pillar];
  if (remembered && allowed.includes(remembered)) {
    return remembered;
  }
  return allowed[0];
}

export function getNextUpcomingBookingForMember(
  member: MemberProfile | null,
  bookings: Booking[],
  now: Date = new Date()
): Booking | null {
  if (!member) return null;
  const memberDigits = member.phone.replace(/\D/g, '').slice(-10);
  const memberNameLower = member.fullName.trim().toLowerCase();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  const matchingConfirmed = bookings.filter((b) => {
    if (b.status !== 'confirmed') return false;
    if (b.date < todayStr) return false;
    if (b.memberId && b.memberId === member.id) return true;
    const bDigits = b.customerPhone.replace(/\D/g, '').slice(-10);
    if (memberDigits.length >= 7 && bDigits === memberDigits) return true;
    return Boolean(memberNameLower) && b.customerName.trim().toLowerCase() === memberNameLower;
  });

  if (matchingConfirmed.length === 0) return null;

  return matchingConfirmed
    .slice()
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0];
}

export type LoyaltyTierName = 'Member' | 'Gold Chair' | 'Crown VIP';

export interface MemberTierMilestone {
  id: 'member' | 'gold' | 'vip';
  name: LoyaltyTierName;
  minCuts: number;
  unlocked: boolean;
  perkSummary: string;
}

export interface MemberTierProgress {
  currentTier: LoyaltyTierName;
  nextTier: LoyaltyTierName | null;
  completedCuts: number;
  goldThreshold: number;
  vipThreshold: number;
  cutsToNextTier: number;
  cutsToVip: number;
  progressPercent: number;
  isVip: boolean;
  milestones: MemberTierMilestone[];
  exclusiveVipPerks: string[];
}

export const GOLD_CHAIR_CUT_THRESHOLD = 3;
export const CROWN_VIP_CUT_THRESHOLD = 5;

export function getMemberTierProgress(
  completedCuts: number,
  totalPointsEarned = 0
): MemberTierProgress {
  const safeCuts = Math.max(0, Math.floor(completedCuts));
  const isVip = safeCuts >= CROWN_VIP_CUT_THRESHOLD || totalPointsEarned >= 500;
  const isGold = !isVip && (safeCuts >= GOLD_CHAIR_CUT_THRESHOLD || totalPointsEarned >= 250);

  const currentTier: LoyaltyTierName = isVip
    ? 'Crown VIP'
    : isGold
    ? 'Gold Chair'
    : 'Member';
  const nextTier: LoyaltyTierName | null = isVip
    ? null
    : isGold
    ? 'Crown VIP'
    : 'Gold Chair';

  const cutsToNextTier = isVip
    ? 0
    : isGold
    ? Math.max(0, CROWN_VIP_CUT_THRESHOLD - safeCuts)
    : Math.max(0, GOLD_CHAIR_CUT_THRESHOLD - safeCuts);
  const cutsToVip = isVip ? 0 : Math.max(0, CROWN_VIP_CUT_THRESHOLD - safeCuts);
  const progressPercent = isVip
    ? 100
    : Math.min(100, Math.round((safeCuts / CROWN_VIP_CUT_THRESHOLD) * 100));

  const exclusiveVipPerks = [
    'Priority booking slots during peak weekend hours',
    'Early access to holiday calendar slots',
    'Complimentary hot-towel & finish upgrade',
  ];

  const milestones: MemberTierMilestone[] = [
    {
      id: 'member',
      name: 'Member',
      minCuts: 0,
      unlocked: true,
      perkSummary: 'Saved barber preference & instant points earning',
    },
    {
      id: 'gold',
      name: 'Gold Chair',
      minCuts: GOLD_CHAIR_CUT_THRESHOLD,
      unlocked: isGold || isVip,
      perkSummary: 'Priority waitlist alerts & mid-cycle touch-up perks',
    },
    {
      id: 'vip',
      name: 'Crown VIP',
      minCuts: CROWN_VIP_CUT_THRESHOLD,
      unlocked: isVip,
      perkSummary: 'Priority booking slots & early holiday calendar access',
    },
  ];

  return {
    currentTier,
    nextTier,
    completedCuts: safeCuts,
    goldThreshold: GOLD_CHAIR_CUT_THRESHOLD,
    vipThreshold: CROWN_VIP_CUT_THRESHOLD,
    cutsToNextTier,
    cutsToVip,
    progressPercent,
    isVip,
    milestones,
    exclusiveVipPerks,
  };
}

/**
 * Validates and adds a Style Gallery item (name, description, imageUrl, optional linkedServiceId).
 */
export function addStyleGalleryEntry(
  existing: StyleGalleryItem[] = [],
  input: {
    name: string;
    description: string;
    imageUrl: string;
    linkedServiceId?: string;
  }
): { styleGallery: StyleGalleryItem[]; added?: StyleGalleryItem; error?: string } {
  const name = input.name.trim();
  const description = input.description.trim();
  const imageUrl = input.imageUrl.trim();
  const linkedServiceId = input.linkedServiceId?.trim() || undefined;

  if (!name) {
    return { styleGallery: existing, error: 'Please assign a style name (e.g. Low Drop Fade).' };
  }
  if (!imageUrl) {
    return { styleGallery: existing, error: 'Please upload a style image first.' };
  }

  const added: StyleGalleryItem = {
    id: `sg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    description: description || `${name} haircut and grooming reference style.`,
    imageUrl,
    ...(linkedServiceId ? { linkedServiceId } : {}),
    createdAt: new Date().toISOString(),
  };

  return {
    styleGallery: [added, ...existing],
    added,
  };
}

export function removeStyleGalleryEntry(
  existing: StyleGalleryItem[] = [],
  itemId: string
): StyleGalleryItem[] {
  return existing.filter((item) => item.id !== itemId);
}

/**
 * Resolves the primary visual style image, style name, and description for a service,
 * preferring any Style Gallery entry explicitly assigned to that service.
 */
export function resolveServiceVisualStyle(
  service: Service,
  styleGallery: StyleGalleryItem[] = []
): {
  imageUrl?: string;
  styleName?: string;
  styleDescription?: string;
  galleryItem?: StyleGalleryItem;
} {
  const linked = styleGallery.find((item) => item.linkedServiceId === service.id && item.imageUrl);
  if (linked) {
    return {
      imageUrl: linked.imageUrl,
      styleName: linked.name,
      styleDescription: linked.description,
      galleryItem: linked,
    };
  }
  return {
    imageUrl: service.imageUrl,
    styleName: undefined,
    styleDescription: undefined,
  };
}

/**
 * Summarizes the active walk-in queue for customer-facing queue indicators.
 * Only customers still waiting are counted; in-chair and finished entries are excluded.
 */
export function getQueueStats(queueEntries: QueueEntry[]): {
  waitingCount: number;
  estimatedWaitMinutes: number;
} {
  const waitingEntries = queueEntries.filter((entry) => entry.status === 'waiting');
  const estimatedWaitMinutes = waitingEntries.reduce(
    (total, entry) => total + Math.max(0, entry.estimatedMinutes || 0),
    0
  );

  return {
    waitingCount: waitingEntries.length,
    estimatedWaitMinutes,
  };
}
