import type { Booking } from '../types';

export const DEFAULT_SHOP_TIMEZONE = 'Asia/Riyadh';

export const AVAILABLE_TIMEZONES = [
  'Asia/Riyadh',
  'Asia/Dubai',
  'Asia/Qatar',
  'Asia/Kuwait',
  'Africa/Lagos',
  'Africa/Accra',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
];

/**
 * Pure timezone helper: converts a YYYY-MM-DD + HH:MM wall-clock string in a given IANA timezone
 * into UTC epoch milliseconds (zero external dependencies).
 */
export function zonedDateTimeToUtcMs(
  dateStr: string,
  timeStr: string,
  timeZone: string = DEFAULT_SHOP_TIMEZONE
): number | null {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return null;

  const naiveUtc = Date.UTC(y, m - 1, d, hh, mm, 0);
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = dtf.formatToParts(new Date(naiveUtc));
    const map: Record<string, number> = {};
    for (const part of parts) {
      if (part.type !== 'literal') {
        map[part.type] = Number(part.value);
      }
    }
    const tzWallAsUtc = Date.UTC(
      map.year,
      map.month - 1,
      map.day,
      map.hour === 24 ? 0 : map.hour,
      map.minute,
      map.second
    );
    const offsetMs = tzWallAsUtc - naiveUtc;
    return naiveUtc - offsetMs;
  } catch {
    return naiveUtc - 60 * 60 * 1000;
  }
}

export function renderBookingNotificationMessage(
  template: string,
  booking: Pick<Booking, 'customerName' | 'serviceName' | 'barberName' | 'date' | 'time' | 'code'>,
  shopName: string
): string {
  return template
    .replace(/\{name\}/g, booking.customerName)
    .replace(/\{service\}/g, booking.serviceName)
    .replace(/\{barber\}/g, booking.barberName)
    .replace(/\{time\}/g, booking.time)
    .replace(/\{date\}/g, booking.date)
    .replace(/\{code\}/g, booking.code)
    .replace(/\{shop\}/g, shopName);
}

export function buildOwnerAlertMessage(
  eventType: 'new_booking' | 'booking_cancelled' | 'refund_requested',
  booking: Pick<
    Booking,
    'customerName' | 'serviceName' | 'barberName' | 'date' | 'time' | 'code' | 'depositAmount'
  >,
  currencySymbol = 'SAR '
): string {
  if (eventType === 'new_booking') {
    return `New booking: ${booking.customerName}, ${booking.serviceName}, ${booking.barberName}, ${booking.date} at ${booking.time}.`;
  }
  if (eventType === 'booking_cancelled') {
    return `Booking cancelled: ${booking.customerName} (${booking.code}) — ${booking.serviceName} on ${booking.date} at ${booking.time}.`;
  }
  return `Refund requested: ${booking.customerName} (${booking.code}) — ${currencySymbol}${Number(
    booking.depositAmount || 0
  ).toLocaleString()}.`;
}

/**
 * Pure helper mirroring the 5-minute scheduler selection rules:
 * - Only status === 'confirmed' (skips completed, cancelled, no-show)
 * - Checks short lead window (default 30 mins) when !reminder30Sent
 * - Checks optional 24h lead window when !reminder24Sent
 */
export function evaluateDueScheduledReminders(
  bookings: Booking[],
  nowMs: number,
  options?: {
    timezone?: string;
    send30m?: boolean;
    shortLeadMinutes?: number;
    send24h?: boolean;
    longLeadHours?: number;
  }
): { booking: Booking; stage: 'reminder_30m' | 'reminder_24h' }[] {
  const tz = options?.timezone || DEFAULT_SHOP_TIMEZONE;
  const send30m = options?.send30m !== false;
  const shortLead = options?.shortLeadMinutes ?? 30;
  const send24h = options?.send24h !== false;
  const longHours = options?.longLeadHours ?? 24;

  const due: { booking: Booking; stage: 'reminder_30m' | 'reminder_24h' }[] = [];

  for (const booking of bookings) {
    if (booking.status !== 'confirmed') continue;
    const apptMs = zonedDateTimeToUtcMs(booking.date, booking.time, tz);
    if (!apptMs) continue;

    const minsUntil = (apptMs - nowMs) / (60 * 1000);
    if (
      send30m &&
      booking.reminder30Sent !== true &&
      minsUntil <= shortLead + 5 &&
      minsUntil >= -5
    ) {
      due.push({ booking, stage: 'reminder_30m' });
    }
    if (
      send24h &&
      booking.reminder24Sent !== true &&
      minsUntil <= longHours * 60 + 5 &&
      minsUntil > longHours * 60 - 20
    ) {
      due.push({ booking, stage: 'reminder_24h' });
    }
  }

  return due;
}
