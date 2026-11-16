import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { Booking, MemberProfile, ShopSettings } from '../types';
import {
  anonymizeCustomerRecords,
  applySoftResetSelection,
  buildActivityLogsCsvContent,
  buildCustomerDirectory,
  getArchiveCutoffDate,
  getMergedAllTimeMetrics,
  isBookingProtectedFromArchive,
  isRecoveryWindowExpired,
  mergeBookingsIntoMonthlySummaries,
  partitionBookingsForArchive,
  restoreFromSoftResetBackup,
  runChunkedBatchOperation,
} from './dataManagement';

function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'bk-1',
    code: 'CB-1001',
    serviceId: 'svc-1',
    serviceName: 'Skin Fade',
    servicePrice: 8000,
    durationMinutes: 45,
    barberId: 'barber-1',
    barberName: 'Tunde',
    date: '2025-05-10',
    time: '12:00',
    customerName: 'Ade Johnson',
    customerPhone: '+234 803 111 2233',
    customerEmail: 'ade@example.com',
    depositAmount: 2000,
    paystackRef: 'PSK-123',
    status: 'completed',
    createdAt: '2025-05-09T10:00:00.000Z',
    ...overrides,
  };
}

function makeSettings(): ShopSettings {
  return {
    services: [
      { id: 'svc-1', name: 'Skin Fade', description: 'Clean skin fade', price: 8000, durationMinutes: 45 },
    ],
    staff: [{ id: 'barber-1', name: 'Tunde', role: 'Master Barber', specialty: 'Skin Fades' }],
    openingHours: { start: '09:00', end: '20:00', slotIntervalMinutes: 30 },
    closedDays: [0],
    blockedDates: [],
    depositEnabled: true,
    depositPercentage: 25,
    allowPayOnArrival: false,
    promoCodes: [{ code: 'FIRSTCUT', discountPercent: 15, description: 'Welcome', active: true }],
    giftCards: [
      {
        code: 'CB-GIFT-1',
        initialBalance: 10000,
        remainingBalance: 5000,
        recipientName: 'Ade Johnson',
        senderName: 'Shop Owner',
        active: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    customerNotes: {
      'tel:8031112233': {
        clientKey: 'tel:8031112233',
        customerName: 'Ade Johnson',
        customerPhone: '+234 803 111 2233',
        formula: '#1 low fade',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    },
  };
}

test('archive cutoff & protection rules skip pending refunds and unpaid deposits', () => {
  const refDate = new Date('2026-06-15T12:00:00Z');
  assert.equal(getArchiveCutoffDate('6m', refDate), '2025-12-15');
  assert.equal(getArchiveCutoffDate('3m', refDate), '2026-03-15');

  const safeOld = makeBooking({ id: 'old-ok', date: '2025-10-01', status: 'completed' });
  const pendingRefund = makeBooking({
    id: 'old-refund',
    date: '2025-10-02',
    status: 'cancelled',
    refundStatus: 'requested',
  });
  const unpaidArrival = makeBooking({
    id: 'old-unpaid',
    date: '2025-10-03',
    status: 'confirmed',
    depositAmount: 2000,
    paystackRef: 'PAY-ON-ARRIVAL',
    paymentMethodUsed: 'arrival',
  });
  const missingRef = makeBooking({
    id: 'old-missing-ref',
    date: '2025-10-04',
    status: 'confirmed',
    depositAmount: 2000,
    paystackRef: '',
  });
  const recentBooking = makeBooking({ id: 'recent', date: '2026-06-01' });

  assert.equal(isBookingProtectedFromArchive(pendingRefund).reason, 'pending_refund');
  assert.equal(isBookingProtectedFromArchive(unpaidArrival).reason, 'unpaid_deposit');
  assert.equal(isBookingProtectedFromArchive(missingRef).reason, 'unpaid_deposit');
  assert.equal(isBookingProtectedFromArchive(safeOld).protected, false);

  const partition = partitionBookingsForArchive(
    [safeOld, pendingRefund, unpaidArrival, missingRef, recentBooking],
    { preset: '6m' },
    refDate
  );

  assert.deepEqual(
    partition.eligible.map((b) => b.id),
    ['old-ok']
  );
  assert.deepEqual(
    partition.protectedSkipped.map((p) => p.booking.id),
    ['old-refund', 'old-unpaid', 'old-missing-ref']
  );
});

test('custom date range archive preserves monthly summaries so All-Time analytics stay exact', () => {
  const archived1 = makeBooking({
    id: 'a1',
    date: '2025-08-10',
    servicePrice: 10000,
    depositAmount: 2500,
    tipAmount: 1000,
    barberId: 'barber-1',
    barberName: 'Tunde',
    status: 'completed',
  });
  const archived2 = makeBooking({
    id: 'a2',
    date: '2025-08-22',
    servicePrice: 6000,
    depositAmount: 1500,
    barberId: 'barber-2',
    barberName: 'Chidi',
    status: 'no-show',
  });
  const liveBooking = makeBooking({
    id: 'live-1',
    date: '2026-06-01',
    servicePrice: 8000,
    depositAmount: 2000,
    barberId: 'barber-1',
    barberName: 'Tunde',
    status: 'completed',
  });

  const before = getMergedAllTimeMetrics([archived1, archived2, liveBooking], {}, [
    { id: 'barber-1', name: 'Tunde', role: 'Master Barber', specialty: 'Fades' },
    { id: 'barber-2', name: 'Chidi', role: 'Senior Barber', specialty: 'Beards' },
  ]);

  const summaries = mergeBookingsIntoMonthlySummaries({}, [archived1, archived2]);
  const after = getMergedAllTimeMetrics([liveBooking], summaries, [
    { id: 'barber-1', name: 'Tunde', role: 'Master Barber', specialty: 'Fades' },
    { id: 'barber-2', name: 'Chidi', role: 'Senior Barber', specialty: 'Beards' },
  ]);

  assert.equal(after.total, before.total);
  assert.equal(after.completedRevenue, before.completedRevenue);
  assert.equal(after.retainedDeposits, before.retainedDeposits);
  assert.equal(after.totalTips, before.totalTips);
  assert.equal(after.noShowCount, before.noShowCount);
  assert.equal(after.archivedCount, 2);

  const b1Before = before.barberBreakdown.find((b) => b.id === 'barber-1')!;
  const b1After = after.barberBreakdown.find((b) => b.id === 'barber-1')!;
  assert.equal(b1After.revenue, b1Before.revenue);
  assert.equal(b1After.completedCuts, b1Before.completedCuts);
});

test('customer personal data removal scrubs PII while keeping financial totals intact', () => {
  const b1 = makeBooking({
    id: 'b1',
    customerName: 'Ade Johnson',
    customerPhone: '+234 803 111 2233',
    customerEmail: 'ade@example.com',
    homeAddress: '14 Admiralty Way, Lekki',
    refundBankDetails: 'GTBank 0123456789',
    servicePrice: 12000,
    tipAmount: 1500,
    memberId: 'mem-1',
  });
  const member: MemberProfile = {
    id: 'mem-1',
    fullName: 'Ade Johnson',
    email: 'ade@example.com',
    phone: '+234 803 111 2233',
    preferredBarberId: 'barber-1',
    createdAt: '2025-01-01T00:00:00.000Z',
  };
  const settings = makeSettings();

  const directory = buildCustomerDirectory({
    bookings: [b1],
    members: [member],
    waitlist: [],
    queueEntries: [],
  });
  assert.equal(directory.length, 1);

  const scrubbed = anonymizeCustomerRecords({
    target: directory[0],
    bookings: [b1],
    members: [member],
    waitlist: [],
    queueEntries: [],
    chatMessages: [
      {
        id: 'm1',
        bookingId: 'b1',
        sender: 'customer',
        senderName: 'Ade Johnson',
        text: 'Running 5m late',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    reminders: [],
    customerNotes: settings.customerNotes,
  });

  assert.equal(scrubbed.nextMembers.length, 0);
  assert.equal(scrubbed.nextBookings[0].customerName, 'Anonymized Client');
  assert.equal(scrubbed.nextBookings[0].customerPhone, 'REDACTED');
  assert.equal(scrubbed.nextBookings[0].customerEmail, '');
  assert.equal(scrubbed.nextBookings[0].homeAddress, '');
  assert.equal(scrubbed.nextBookings[0].refundBankDetails, '');
  assert.equal(scrubbed.nextBookings[0].servicePrice, 12000);
  assert.equal(scrubbed.nextBookings[0].tipAmount, 1500);
  assert.equal(scrubbed.nextMessages[0].senderName, 'Anonymized Client');
  assert.equal(Object.keys(scrubbed.nextCustomerNotes).length, 0);
  assert.ok(scrubbed.anonRefCode.startsWith('ANON-'));
});

test('soft account reset preserves services/staff/branding and restores cleanly within 7 days', () => {
  const settings = makeSettings();
  const b1 = makeBooking({ id: 'b1', pointsEarned: 100 });
  const now = new Date('2026-06-01T10:00:00.000Z');

  const resetOutcome = applySoftResetSelection({
    scopes: ['bookings', 'customers', 'loyalty', 'promos'],
    bookings: [b1],
    members: [
      {
        id: 'm1',
        fullName: 'Ade Johnson',
        email: 'ade@example.com',
        phone: '+2348031112233',
        preferredBarberId: 'barber-1',
        createdAt: '2025-01-01T00:00:00.000Z',
      },
    ],
    waitlist: [],
    queueEntries: [],
    reminders: [],
    chatMessages: [],
    settings,
    actorEmail: 'kadisa2030@gmail.com',
    now,
  });

  assert.equal(resetOutcome.nextBookings.length, 0);
  assert.equal(resetOutcome.nextMembers.length, 0);
  assert.equal(resetOutcome.nextSettings.promoCodes?.length, 0);
  // Preserved shop config:
  assert.equal(resetOutcome.nextSettings.services.length, 1);
  assert.equal(resetOutcome.nextSettings.staff.length, 1);
  assert.equal(resetOutcome.nextSettings.depositPercentage, 25);
  assert.equal(isRecoveryWindowExpired(resetOutcome.backup.recoverUntil, new Date('2026-06-07T10:00:00.000Z')), false);
  assert.equal(isRecoveryWindowExpired(resetOutcome.backup.recoverUntil, new Date('2026-06-09T10:00:00.000Z')), true);

  const restored = restoreFromSoftResetBackup({
    backup: resetOutcome.backup,
    currentBookings: resetOutcome.nextBookings,
    currentMembers: resetOutcome.nextMembers,
    currentWaitlist: resetOutcome.nextWaitlist,
    currentQueue: resetOutcome.nextQueue,
    currentReminders: resetOutcome.nextReminders,
    currentMessages: resetOutcome.nextMessages,
    currentSettings: resetOutcome.nextSettings,
    now: new Date('2026-06-04T10:00:00.000Z'),
  });

  assert.equal(restored.ok, true);
  assert.equal(restored.nextBookings.length, 1);
  assert.equal(restored.nextMembers.length, 1);
  assert.equal(restored.nextSettings.promoCodes?.length, 1);
  assert.equal(restored.nextSettings.activeSoftReset, null);
});

test('chunked batch runner splits work sequentially and reports progress', async () => {
  const items = Array.from({ length: 25 }, (_, i) => i);
  const progressEvents: number[] = [];
  const res = await runChunkedBatchOperation({
    items,
    chunkSize: 10,
    onProgress: (p) => progressEvents.push(p.percent),
    processChunk: async () => {},
  });
  assert.equal(res.processed, 25);
  assert.equal(res.totalBatches, 3);
  assert.deepEqual(progressEvents, [40, 80, 100]);
});

test('firestore.rules enforces owner-only delete, verified email, and immutable activityLogs', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\}[\s\S]*allow read, write: if false;/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /match \/bookings\/\{bookingId\}[\s\S]*allow delete: if isOwner\(\);/);
  assert.match(rules, /match \/monthlySummaries\/\{monthId\}[\s\S]*allow read: if isOwner\(\);/);
  assert.match(rules, /match \/softDeleteBackups\/\{backupId\}[\s\S]*allow read, create, update, delete: if isOwner\(\)/);
  assert.match(rules, /match \/activityLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
});

test('buildActivityLogsCsvContent serializes headers and escapes commas, quotes, and newlines', () => {
  const csv = buildActivityLogsCsvContent([
    {
      id: 'act-1',
      actorEmail: 'owner@crownandblade.ng',
      actorRole: 'owner',
      action: 'archive_old_bookings',
      summary: 'Archived 12 bookings, "kept" 2 safe\nDone',
      affectedCount: 12,
      status: 'success',
      createdAt: '2026-11-14T12:00:00.000Z',
    },
    {
      id: 'act-2',
      actorEmail: 'owner@crownandblade.ng',
      actorRole: 'owner',
      action: 'refresh_app_data',
      summary: 'Attempted refresh',
      affectedCount: 0,
      status: 'error',
      error: 'Network, timeout',
      createdAt: '2026-11-14T12:05:00.000Z',
    },
  ]);

  const lines = csv.split('\n');
  assert.equal(
    lines[0],
    'ID,Created At,Action,Status,Actor Email,Actor Role,Affected Count,Summary,Error'
  );
  assert.ok(csv.includes('"Archived 12 bookings, ""kept"" 2 safe\nDone"'));
  assert.ok(csv.includes('"Network, timeout"'));
});

