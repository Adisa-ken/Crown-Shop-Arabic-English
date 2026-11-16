import assert from 'node:assert/strict';
import test from 'node:test';
import type { Booking } from '../types';
import {
  buildBookingAnalyticsParams,
  buildNavigationAnalyticsParams,
  buildOwnerTabAnalyticsParams,
  buildSignUpAnalyticsParams,
  setAnalyticsDispatcherForTest,
  trackActivityLogExport,
  trackAnalyticsEvent,
  trackBookingCompleted,
  trackOwnerTabNavigation,
  trackScreenNavigation,
  trackUserSignIn,
  trackUserSignUp,
  type AnalyticsParams,
} from './analytics';

function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'bk-1',
    code: 'CB-2041',
    serviceId: 'svc-fade',
    serviceName: 'Signature Skin Fade',
    servicePrice: 8000,
    durationMinutes: 45,
    barberId: 'barber-1',
    barberName: 'Tunde',
    date: '2026-11-15',
    time: '11:00',
    customerName: 'Damilola Peters',
    customerPhone: '+234 803 441 9021',
    depositAmount: 2400,
    paystackRef: 'PSK-123',
    status: 'confirmed',
    createdAt: '2026-11-14T10:00:00.000Z',
    ...overrides,
  };
}

test('analytics param builders format booking, signup, and navigation metadata cleanly', () => {
  const bookingParams = buildBookingAnalyticsParams(
    makeBooking({
      servicePrice: 12000,
      discountAmount: 2000,
      serviceTier: 'vip',
      bookingLocation: 'home',
      paymentMethodUsed: 'paystack',
      promoCode: 'FIRSTCUT',
    })
  );

  assert.equal(bookingParams.transaction_id, 'CB-2041');
  assert.equal(bookingParams.value, 10000);
  assert.equal(bookingParams.currency, 'NGN');
  assert.equal(bookingParams.service_tier, 'vip');
  assert.equal(bookingParams.booking_location, 'home');
  assert.equal(bookingParams.has_promo, true);

  const signupParams = buildSignUpAnalyticsParams('email', 'customer', true);
  assert.deepEqual(signupParams, {
    method: 'email',
    user_role: 'customer',
    has_referral: true,
  });

  assert.deepEqual(buildNavigationAnalyticsParams('owner', true), {
    screen_name: 'owner',
    user_role: 'owner',
  });

  assert.deepEqual(buildOwnerTabAnalyticsParams('data'), {
    tab_name: 'data',
    screen_name: 'owner_data',
  });
});

test('track helpers dispatch sanitized events and handle dispatcher errors safely', async () => {
  const captured: Array<{ eventName: string; params?: AnalyticsParams }> = [];
  setAnalyticsDispatcherForTest({
    send(eventName, params) {
      captured.push({ eventName, params });
    },
  });

  trackUserSignUp('google', 'customer', false);
  trackUserSignIn('owner_pin', 'owner');
  trackScreenNavigation('manage', false);
  trackOwnerTabNavigation('analytics');
  trackActivityLogExport(4, 'all');
  trackBookingCompleted(makeBooking());

  await trackAnalyticsEvent('custom_event', { empty: '', undef: undefined, ok: 1 });

  await new Promise((r) => setTimeout(r, 10));

  const names = captured.map((e) => e.eventName);
  assert.ok(names.includes('sign_up'));
  assert.ok(names.includes('login'));
  assert.ok(names.includes('screen_view'));
  assert.ok(names.includes('owner_tab_navigation'));
  assert.ok(names.includes('activity_log_export_csv'));
  assert.ok(names.includes('booking_completed'));
  assert.ok(names.includes('purchase'));

  const customEvt = captured.find((e) => e.eventName === 'custom_event');
  assert.deepEqual(customEvt?.params, { ok: 1 });

  // Verify dispatcher exceptions never throw
  setAnalyticsDispatcherForTest({
    send() {
      throw new Error('Analytics blocked');
    },
  });
  await trackAnalyticsEvent('should_not_throw', { a: 1 });

  setAnalyticsDispatcherForTest(null);
});
