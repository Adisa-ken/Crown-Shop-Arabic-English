import { logEvent } from 'firebase/analytics';
import { getFirebaseAnalytics } from '../firebase';
import type { Booking } from '../types';
import { getBookingNetServiceTotal } from './booking';

export type AnalyticsParams = Record<string, string | number | boolean | undefined>;

export interface AnalyticsDispatcher {
  send: (eventName: string, params?: AnalyticsParams) => Promise<void> | void;
}

function sanitizeParams(params?: AnalyticsParams): Record<string, string | number | boolean> | undefined {
  if (!params) return undefined;
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      clean[key] = value;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

const defaultDispatcher: AnalyticsDispatcher = {
  async send(eventName, params) {
    try {
      const instance = await getFirebaseAnalytics();
      if (!instance) return;
      logEvent(instance, eventName, sanitizeParams(params));
    } catch {
      // Never let analytics failures interrupt user flows
    }
  },
};

let activeDispatcher: AnalyticsDispatcher = defaultDispatcher;

export function setAnalyticsDispatcherForTest(dispatcher: AnalyticsDispatcher | null): void {
  activeDispatcher = dispatcher ?? defaultDispatcher;
}

export function buildBookingAnalyticsParams(
  booking: Booking,
  currency = 'NGN'
): AnalyticsParams {
  return {
    transaction_id: booking.code,
    value: getBookingNetServiceTotal(booking),
    currency,
    service_id: booking.serviceId,
    service_name: booking.serviceName,
    barber_name: booking.barberName,
    service_tier: booking.serviceTier || 'standard',
    booking_location: booking.bookingLocation || 'shop',
    payment_method: booking.paymentMethodUsed || 'paystack',
    has_promo: Boolean(booking.promoCode),
  };
}

export function buildSignUpAnalyticsParams(
  method: 'email' | 'google',
  role: 'customer' | 'owner' = 'customer',
  hasReferral = false
): AnalyticsParams {
  return {
    method,
    user_role: role,
    has_referral: hasReferral,
  };
}

export function buildSignInAnalyticsParams(
  method: 'email' | 'google' | 'owner_pin' | 'tester_passcode',
  role: 'customer' | 'owner' | 'tester' = 'customer'
): AnalyticsParams {
  return {
    method,
    user_role: role,
  };
}

export function buildNavigationAnalyticsParams(
  screenName: string,
  isOwner: boolean
): AnalyticsParams {
  return {
    screen_name: screenName,
    user_role: isOwner ? 'owner' : 'customer',
  };
}

export function buildOwnerTabAnalyticsParams(tabName: string): AnalyticsParams {
  return {
    tab_name: tabName,
    screen_name: `owner_${tabName}`,
  };
}

export async function trackAnalyticsEvent(
  eventName: string,
  params?: AnalyticsParams
): Promise<void> {
  try {
    await activeDispatcher.send(eventName, sanitizeParams(params));
  } catch {
    // Graceful no-op
  }
}

export function trackBookingCompleted(booking: Booking, currency = 'NGN'): void {
  const params = buildBookingAnalyticsParams(booking, currency);
  void trackAnalyticsEvent('booking_completed', params);
  void trackAnalyticsEvent('purchase', params);
}

export function trackUserSignUp(
  method: 'email' | 'google',
  role: 'customer' | 'owner' = 'customer',
  hasReferral = false
): void {
  void trackAnalyticsEvent('sign_up', buildSignUpAnalyticsParams(method, role, hasReferral));
}

export function trackUserSignIn(
  method: 'email' | 'google' | 'owner_pin' | 'tester_passcode',
  role: 'customer' | 'owner' | 'tester' = 'customer'
): void {
  void trackAnalyticsEvent('login', buildSignInAnalyticsParams(method, role));
}

export function trackScreenNavigation(screenName: string, isOwner: boolean): void {
  void trackAnalyticsEvent('screen_view', buildNavigationAnalyticsParams(screenName, isOwner));
}

export function trackOwnerTabNavigation(tabName: string): void {
  void trackAnalyticsEvent('owner_tab_navigation', buildOwnerTabAnalyticsParams(tabName));
}

export function trackActivityLogExport(exportedCount: number, actionFilter: string): void {
  void trackAnalyticsEvent('activity_log_export_csv', {
    exported_count: exportedCount,
    action_filter: actionFilter,
  });
}
