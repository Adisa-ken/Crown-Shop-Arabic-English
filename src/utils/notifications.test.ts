import test from 'node:test';
import assert from 'node:assert/strict';
import type { MemberProfile, NotificationLogEntry } from '../types';
import {
  filterNotificationsForCustomer,
  filterNotificationsForOwner,
  getNotificationEventLabel,
  getUnreadNotificationCount,
  mergeNotificationLogs,
} from './notifications';

const MEMBER: MemberProfile = {
  id: 'mem-101',
  fullName: 'Tobi Adeyemi',
  email: 'tobi@example.com',
  phone: '0801 234 5678',
  preferredBarberId: 'b1',
  createdAt: '2026-11-01T10:00:00Z',
};

const SAMPLE_LOGS: NotificationLogEntry[] = [
  {
    id: 'n-owner-1',
    eventType: 'new_booking',
    channel: 'In-App',
    recipientType: 'owner',
    recipientLabel: 'Shop Owner',
    title: 'New Booking · CB-1001',
    bookingId: 'bk-1',
    bookingCode: 'CB-1001',
    actorRole: 'customer',
    message: 'Tobi booked Signature Skin Fade',
    status: 'sent',
    createdAt: '2026-11-15T09:00:00Z',
  },
  {
    id: 'n-cust-id',
    eventType: 'booking_completed',
    channel: 'In-App',
    recipientType: 'customer',
    recipientLabel: 'Tobi Adeyemi',
    title: 'Cut Completed · CB-1001',
    bookingId: 'bk-1',
    bookingCode: 'CB-1001',
    customerId: 'mem-101',
    actorRole: 'owner',
    message: 'Thanks for visiting Crown & Blade!',
    status: 'sent',
    createdAt: '2026-11-15T10:00:00Z',
  },
  {
    id: 'n-cust-email',
    eventType: 'refund_approved',
    channel: 'In-App',
    recipientType: 'customer',
    recipientLabel: 'Tobi Adeyemi',
    title: 'Refund Approved',
    customerEmail: 'TOBI@EXAMPLE.COM',
    actorRole: 'owner',
    message: 'Your deposit refund was approved.',
    status: 'sent',
    createdAt: '2026-11-15T11:00:00Z',
    readAt: '2026-11-15T11:05:00Z',
  },
  {
    id: 'n-cust-code',
    eventType: 'booking_checked_in',
    channel: 'In-App',
    recipientType: 'customer',
    recipientLabel: 'Guest',
    bookingCode: 'cb-2002',
    message: 'Checked in at chair.',
    status: 'sent',
    createdAt: '2026-11-15T12:00:00Z',
  },
  {
    id: 'n-cust-phone',
    eventType: 'queue_called',
    channel: 'In-App',
    recipientType: 'customer',
    recipientLabel: 'Tobi',
    customerPhone: '+234 801 234 5678',
    message: 'Your chair is ready now!',
    status: 'sent',
    createdAt: '2026-11-15T13:00:00Z',
  },
  {
    id: 'n-other-cust',
    eventType: 'new_booking',
    channel: 'In-App',
    recipientType: 'customer',
    recipientLabel: 'Chinedu',
    customerId: 'mem-999',
    customerEmail: 'other@example.com',
    customerPhone: '08099998888',
    bookingId: 'bk-999',
    bookingCode: 'CB-9999',
    message: 'Another customer alert',
    status: 'sent',
    createdAt: '2026-11-15T14:00:00Z',
  },
];

test('mergeNotificationLogs deduplicates by id, preserves readAt, and sorts newest first', () => {
  const existing: NotificationLogEntry[] = [
    { ...SAMPLE_LOGS[0], readAt: '2026-11-15T09:10:00Z' },
    SAMPLE_LOGS[1],
  ];
  const incoming: NotificationLogEntry[] = [
    { ...SAMPLE_LOGS[0], readAt: undefined },
    SAMPLE_LOGS[4],
  ];

  const merged = mergeNotificationLogs(incoming, existing);
  assert.equal(merged.length, 3);
  assert.deepEqual(
    merged.map((m) => m.id),
    ['n-cust-phone', 'n-cust-id', 'n-owner-1']
  );
  // Preserves existing readAt when incoming snapshot lacks readAt
  assert.equal(merged[2].readAt, '2026-11-15T09:10:00Z');
});

test('filterNotificationsForOwner isolates owner notifications newest first', () => {
  const ownerLogs = filterNotificationsForOwner(SAMPLE_LOGS);
  assert.equal(ownerLogs.length, 1);
  assert.equal(ownerLogs[0].id, 'n-owner-1');
});

test('filterNotificationsForCustomer matches memberId, email, bookingId, bookingCode, and phone tail while excluding owner & unrelated customer alerts', () => {
  const matched = filterNotificationsForCustomer(SAMPLE_LOGS, {
    member: MEMBER,
    savedBookingIds: [],
    customerBookingCodes: ['CB-2002'],
  });
  assert.deepEqual(
    matched.map((m) => m.id),
    ['n-cust-phone', 'n-cust-code', 'n-cust-email', 'n-cust-id']
  );

  // Guest without member profile can still match via bookingId and savedPhone
  const guestMatched = filterNotificationsForCustomer(SAMPLE_LOGS, {
    member: null,
    savedBookingIds: ['bk-1'],
    savedPhone: '08012345678',
    customerBookingCodes: [],
  });
  assert.deepEqual(
    guestMatched.map((m) => m.id),
    ['n-cust-phone', 'n-cust-id']
  );
});

test('getUnreadNotificationCount and getNotificationEventLabel return accurate counts and human labels', () => {
  assert.equal(getUnreadNotificationCount(SAMPLE_LOGS), 5);
  assert.equal(
    getUnreadNotificationCount(SAMPLE_LOGS.filter((l) => Boolean(l.readAt))),
    0
  );
  assert.equal(getNotificationEventLabel('booking_completed'), 'Cut Completed');
  assert.equal(getNotificationEventLabel('refund_requested'), 'Refund Requested');
  assert.equal(getNotificationEventLabel('queue_called'), 'Chair Ready');
});
