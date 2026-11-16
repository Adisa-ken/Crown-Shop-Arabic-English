import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCustomHoliday,
  addStyleGalleryEntry,
  buildBookingsCsvContent,
  buildMailtoBccHref,
  buildReferralUrl,
  buildWhatsAppUrl,
  calculateBookingPointsEarned,
  calculateDeposit,
  calculateLoyaltyRedemption,
  enrichReminderQueue,
  findHolidayForDate,
  isDateClosed,
  isSlotBookedForBarber,
  findAvailableBarber,
  generateTimeSlots,
  buildReminderLogs,
  evaluateGiftCard,
  evaluatePromoOrReferral,
  extractCustomerMarketingContacts,
  filterMarketingContacts,
  filterOwnerBookings,
  findMatchingWaitlistNotifications,
  findNextOpenSlotForBarber,
  formatDurationSummary,
  formatPhoneForWhatsApp,
  generateBookingICSContent,
  generateGiftCardCode,
  generateQueueTicketCode,
  getBarberRatingsMap,
  getBookingPlanningInsights,
  getBookingsPerBarberData,
  getBookingTrendsData,
  getDailyRevenueTrend30Days,
  getDefaultTabForPillar,
  getExpectedEndTime,
  getLiveQueueSummary,
  getMemberLoyaltySummary,
  getMemberTierProgress,
  getMonthlyBookingTrendsData,
  getMonthlyRevenueGrowth,
  getMonthlySummaryRevenueTrendData,
  getNextRecommendedCutDate,
  getNextUpcomingBookingForMember,
  getPeakHoursDistribution,
  getPillarForOwnerTab,
  getPopularServicesData,
  getServicePricingBreakdown,
  matchesHolidayDate,
  OWNER_PILLAR_CONFIG,
  parseCheckInQrPayload,
  removeCustomHoliday,
  removeStyleGalleryEntry,
  renderCampaignEmailText,
  resolvePaymentMethods,
  resolveServiceVisualStyle,
  validateBookingDateAvailability,
} from './booking';
import { BRAND } from '../brand';
import { DEFAULT_FEATURE_FLAGS, resolveFeatureFlags } from './features';
import {
  buildOwnerAlertMessage,
  evaluateDueScheduledReminders,
  renderBookingNotificationMessage,
  zonedDateTimeToUtcMs,
} from './reminderLogic';
import { buildBarberShopJsonLd, generateSitemapXml } from './seo';
import {
  buildBookingRecordsCsvContent,
  buildBookingRecordsLedger,
  DEFAULT_SOUND_NOTIFICATION_CONFIG,
  dispatchBookingAlertFeedback,
  getVibrationPatternForEvent,
  isBookingAlertEvent,
  isCompleteBookingEvent,
} from './notifications';
import type {
  Booking,
  GiftCard,
  HolidayDate,
  MemberProfile,
  MonthlyArchiveSummary,
  NotificationLogEntry,
  PromoCode,
  QueueEntry,
  ReminderLog,
  ShopSettings,
  StaffMember,
  WaitlistEntry,
} from '../types';

const STAFF: StaffMember[] = [
  { id: 'b1', name: 'Tunde', role: 'Master Barber', specialty: 'Fades' },
  { id: 'b2', name: 'Chidi', role: 'Stylist', specialty: 'Beards' },
];

const EXISTING_BOOKINGS: Booking[] = [
  {
    id: 'bk-1',
    code: 'CB-1001',
    serviceId: 'svc-1',
    serviceName: 'Skin Fade',
    servicePrice: 8000,
    durationMinutes: 45,
    barberId: 'b1',
    barberName: 'Tunde',
    date: '2026-11-11',
    time: '10:00',
    customerName: 'Ade',
    customerPhone: '08012345678',
    depositAmount: 2400,
    paystackRef: 'PSK-123',
    status: 'confirmed',
    createdAt: '2026-11-10T10:00:00Z',
  },
];

test('calculateDeposit computes percentage, fixed capped, and inactive modes', () => {
  assert.equal(calculateDeposit(8000, 30), 2400);
  assert.equal(calculateDeposit(5500, 25), 1375);
  assert.equal(calculateDeposit(5000, 0), 0);
  assert.equal(calculateDeposit(8000, 30, { enabled: false }), 0);
  assert.equal(calculateDeposit(8000, 30, { enabled: true, type: 'fixed', fixedAmount: 2000 }), 2000);
  assert.equal(calculateDeposit(5000, 30, { enabled: true, type: 'fixed', fixedAmount: 9000 }), 5000);
});

test('isDateClosed respects closedDays and blockedDates', () => {
  // 2026-11-15 is a Sunday (day 0)
  assert.equal(isDateClosed('2026-11-15', [0], []), true);
  // 2026-11-11 is a Wednesday (day 3), not closed unless blocked
  assert.equal(isDateClosed('2026-11-11', [0], []), false);
  assert.equal(isDateClosed('2026-11-11', [0], ['2026-11-11']), true);
});

test('isSlotBookedForBarber prevents double-booking overlapping slots', () => {
  // b1 is booked 10:00 - 10:45
  assert.equal(isSlotBookedForBarber('b1', '2026-11-11', '10:00', 30, EXISTING_BOOKINGS), true);
  assert.equal(isSlotBookedForBarber('b1', '2026-11-11', '10:30', 30, EXISTING_BOOKINGS), true);
  // 11:00 is free for b1
  assert.equal(isSlotBookedForBarber('b1', '2026-11-11', '11:00', 30, EXISTING_BOOKINGS), false);
  // 10:00 is free for b2
  assert.equal(isSlotBookedForBarber('b2', '2026-11-11', '10:00', 30, EXISTING_BOOKINGS), false);
});

test('findAvailableBarber assigns free barber for "any" option', () => {
  const assigned = findAvailableBarber('any', '2026-11-11', '10:00', 30, STAFF, EXISTING_BOOKINGS);
  assert.equal(assigned?.id, 'b2');
});

test('generateTimeSlots disables booked slots for specific barber', () => {
  const slots = generateTimeSlots(
    '2026-11-11',
    30,
    'b1',
    { start: '09:00', end: '12:00', slotIntervalMinutes: 30 },
    [0],
    [],
    STAFF,
    EXISTING_BOOKINGS
  );
  const slot1000 = slots.find((s) => s.time === '10:00');
  const slot1030 = slots.find((s) => s.time === '10:30');
  const slot1100 = slots.find((s) => s.time === '11:00');
  assert.equal(slot1000?.available, false);
  assert.equal(slot1030?.available, false);
  assert.equal(slot1100?.available, true);
});

test('buildReminderLogs creates 24h, 2h, and thank-you reminders', () => {
  const logs = buildReminderLogs(EXISTING_BOOKINGS[0], 'Crown & Blade', 'WhatsApp');
  assert.equal(logs.length, 3);
  assert.equal(logs[0].type, '24h_before');
  assert.equal(logs[1].type, '2h_before');
  assert.equal(logs[2].type, 'thank_you');
  assert.ok(logs[0].message.includes('Crown & Blade'));
});

test('barber offDays and shift hours restrict availability cleanly', () => {
  const scheduledStaff: StaffMember[] = [
    {
      id: 'b1',
      name: 'Tunde',
      role: 'Master Barber',
      specialty: 'Fades',
      offDays: [3], // Wednesday off (2026-11-11 is Wednesday)
      shiftStart: '10:00',
      shiftEnd: '17:00',
    },
    {
      id: 'b2',
      name: 'Chidi',
      role: 'Stylist',
      specialty: 'Beards',
      shiftStart: '11:00',
      shiftEnd: '18:00',
    },
  ];
  assert.equal(findAvailableBarber('b1', '2026-11-11', '12:00', 30, scheduledStaff, []), null);
  assert.equal(findAvailableBarber('b2', '2026-11-11', '09:30', 30, scheduledStaff, []), null);
  assert.equal(findAvailableBarber('b2', '2026-11-11', '11:00', 30, scheduledStaff, [])?.id, 'b2');
});

test('evaluatePromoOrReferral validates midweek codes and referral codes', () => {
  const promos: PromoCode[] = [
    { code: 'MIDWEEK20', discountPercent: 20, description: 'Mon-Thu off-peak', active: true, weekdaysOnly: true },
  ];
  // 2026-11-11 is Wednesday -> allowed
  const wedResult = evaluatePromoOrReferral('midweek20', 10000, '2026-11-11', promos);
  assert.equal(wedResult.valid, true);
  assert.equal(wedResult.discountAmount, 2000);

  // 2026-11-14 is Saturday -> blocked
  const satResult = evaluatePromoOrReferral('MIDWEEK20', 10000, '2026-11-14', promos);
  assert.equal(satResult.valid, false);

  // Friend referral code
  const refResult = evaluatePromoOrReferral('CB-REF-TOB412', 8000, '2026-11-14', promos, 'CB-REF-OWN100');
  assert.equal(refResult.valid, true);
  assert.equal(refResult.discountAmount, 2000);
});

test('findNextOpenSlotForBarber returns next open slot after current time', () => {
  const ref = new Date(2026, 10, 11, 10, 0); // Wed Nov 11 10:00
  const next = findNextOpenSlotForBarber(
    'b1',
    30,
    { start: '09:00', end: '17:00', slotIntervalMinutes: 30 },
    [0],
    [],
    STAFF,
    EXISTING_BOOKINGS,
    ref
  );
  assert.ok(next);
  assert.equal(next?.isToday, true);
  assert.equal(next?.time, '11:00');
});

test('getServicePricingBreakdown computes Standard, VIP, add-ons, and Home Service call-out fee', () => {
  const svc = { price: 8000, vipPrice: 14000, isVipOnly: false };
  const addOns = [
    { price: 3000, durationMinutes: 15 },
    { price: 2500, durationMinutes: 10 },
  ];
  const stdShop = getServicePricingBreakdown(svc, 'standard', 'shop', 5000);
  assert.equal(stdShop.basePrice, 8000);
  assert.equal(stdShop.addOnsTotal, 0);
  assert.equal(stdShop.homeFee, 0);
  assert.equal(stdShop.subtotal, 8000);

  const vipHomeWithAddOns = getServicePricingBreakdown(svc, 'vip', 'home', 5000, addOns);
  assert.equal(vipHomeWithAddOns.basePrice, 14000);
  assert.equal(vipHomeWithAddOns.addOnsTotal, 5500);
  assert.equal(vipHomeWithAddOns.addOnsDuration, 25);
  assert.equal(vipHomeWithAddOns.homeFee, 5000);
  assert.equal(vipHomeWithAddOns.subtotal, 24500);
  assert.equal(vipHomeWithAddOns.isVipApplied, true);
});

test('buildReferralUrl, points earned, and redemption calculate accurately', () => {
  const url = buildReferralUrl('CB-REF-TOBI123', 'https://crownandblade.app/');
  assert.equal(url, 'https://crownandblade.app/?ref=CB-REF-TOBI123');

  assert.equal(calculateBookingPointsEarned(12000), 120);
  assert.equal(calculateBookingPointsEarned(0), 0);

  // 250 pts available, ₦8,000 service -> max usable in 50pt increments is 250 pts (₦2,500 off)
  const redeemed = calculateLoyaltyRedemption(200, 250, 8000);
  assert.equal(redeemed.pointsToRedeem, 200);
  assert.equal(redeemed.discountAmount, 2000);
  assert.equal(redeemed.maxUsablePoints, 250);

  // Below minimum 100 pts -> 0 discount
  const tooLow = calculateLoyaltyRedemption(100, 80, 8000);
  assert.equal(tooLow.pointsToRedeem, 0);
  assert.equal(tooLow.discountAmount, 0);
});

test('getMemberLoyaltySummary computes points ledger and referral credits from successful bookings', () => {
  const member: MemberProfile = {
    id: 'mem-1',
    fullName: 'Tobi Adeyemi',
    email: 'tobi@example.com',
    phone: '+234 803 000 1111',
    preferredBarberId: 'b1',
    createdAt: '2026-11-01T10:00:00Z',
  };

  const baseSummary = getMemberLoyaltySummary(member, [], undefined, 'https://crown.app');
  assert.ok(baseSummary.referralCode.startsWith('CB-REF-TOBI'));
  assert.equal(baseSummary.referralLink, `https://crown.app/?ref=${baseSummary.referralCode}`);

  const sampleBookings: Booking[] = [
    // Member completed cut worth ₦12,000 -> 120 pts earned
    {
      id: 'm-1',
      code: 'CB-2001',
      serviceId: 'svc-2',
      serviceName: 'Haircut & Beard Sculpt',
      servicePrice: 12000,
      durationMinutes: 60,
      barberId: 'b1',
      barberName: 'Tunde',
      date: '2026-11-05',
      time: '11:00',
      customerName: 'Tobi Adeyemi',
      customerPhone: '+234 803 000 1111',
      memberId: 'mem-1',
      depositAmount: 3600,
      paystackRef: 'PSK-1',
      status: 'completed',
      pointsEarned: 120,
      createdAt: '2026-11-05T09:00:00Z',
    },
    // Member second booking redeemed 100 pts (₦1,000 off ₦8,000 = ₦7,000 -> 70 pts earned) and spent ₦2,000 referral credit
    {
      id: 'm-2',
      code: 'CB-2002',
      serviceId: 'svc-1',
      serviceName: 'Signature Skin Fade',
      servicePrice: 8000,
      durationMinutes: 45,
      barberId: 'b1',
      barberName: 'Tunde',
      date: '2026-11-10',
      time: '12:00',
      customerName: 'Tobi Adeyemi',
      customerPhone: '+234 803 000 1111',
      memberId: 'mem-1',
      depositAmount: 1500,
      paystackRef: 'PSK-2',
      status: 'confirmed',
      pointsEarned: 50,
      pointsRedeemed: 100,
      loyaltyDiscountAmount: 1000,
      referralCreditUsed: 2000,
      createdAt: '2026-11-10T09:00:00Z',
    },
    // Friend 1 successful booking using member's referral code -> +₦2,000 credit
    {
      id: 'f-1',
      code: 'CB-3001',
      serviceId: 'svc-1',
      serviceName: 'Signature Skin Fade',
      servicePrice: 8000,
      durationMinutes: 45,
      barberId: 'b2',
      barberName: 'Chidi',
      date: '2026-11-08',
      time: '14:00',
      customerName: 'Kola Friend',
      customerPhone: '+234 805 999 0000',
      depositAmount: 1800,
      paystackRef: 'PSK-3',
      status: 'completed',
      referralCodeUsed: baseSummary.referralCode,
      discountAmount: 2000,
      createdAt: '2026-11-08T09:00:00Z',
    },
    // Friend 2 successful confirmed booking -> +₦2,000 credit
    {
      id: 'f-2',
      code: 'CB-3002',
      serviceId: 'svc-1',
      serviceName: 'Signature Skin Fade',
      servicePrice: 8000,
      durationMinutes: 45,
      barberId: 'b2',
      barberName: 'Chidi',
      date: '2026-11-12',
      time: '15:00',
      customerName: 'Sola Friend',
      customerPhone: '+234 805 888 0000',
      depositAmount: 1800,
      paystackRef: 'PSK-4',
      status: 'confirmed',
      referralCodeUsed: baseSummary.referralCode,
      discountAmount: 2000,
      createdAt: '2026-11-12T09:00:00Z',
    },
    // Cancelled friend booking should NOT award referral credit
    {
      id: 'f-3',
      code: 'CB-3003',
      serviceId: 'svc-1',
      serviceName: 'Signature Skin Fade',
      servicePrice: 8000,
      durationMinutes: 45,
      barberId: 'b2',
      barberName: 'Chidi',
      date: '2026-11-13',
      time: '16:00',
      customerName: 'Cancelled Friend',
      customerPhone: '+234 805 777 0000',
      depositAmount: 1800,
      paystackRef: 'PSK-5',
      status: 'cancelled',
      referralCodeUsed: baseSummary.referralCode,
      discountAmount: 2000,
      createdAt: '2026-11-13T09:00:00Z',
    },
  ];

  const summary = getMemberLoyaltySummary(member, sampleBookings, undefined, 'https://crown.app');
  // Confirmed booking m-2 keeps 50 pts in pendingPoints until marked completed
  assert.equal(summary.totalPointsEarned, 120);
  assert.equal(summary.pendingPoints, 50);
  assert.equal(summary.totalPointsRedeemed, 100);
  assert.equal(summary.availablePoints, 20);
  assert.equal(summary.pointsWorthNgn, 200);
  assert.equal(summary.successfulReferrals, 2);
  assert.equal(summary.earnedReferralCredits, 4000);
  assert.equal(summary.spentReferralCredits, 2000);
  assert.equal(summary.availableReferralCredits, 2000);
  assert.equal(summary.pointTransactions.length, 2);

  // Once m-2 is completed, its 50 pending points unlock into available balance
  const completedBookings = sampleBookings.map((b) =>
    b.id === 'm-2' ? { ...b, status: 'completed' as const } : b
  );
  const completedSummary = getMemberLoyaltySummary(
    member,
    completedBookings,
    undefined,
    'https://crown.app'
  );
  assert.equal(completedSummary.totalPointsEarned, 170);
  assert.equal(completedSummary.pendingPoints, 0);
  assert.equal(completedSummary.availablePoints, 70);
  assert.equal(completedSummary.pointsWorthNgn, 700);
});

test('resolveFeatureFlags respects defaults, legacy homeServiceEnabled, and individual toggles', () => {
  const defaults = resolveFeatureFlags(undefined);
  assert.deepEqual(defaults, DEFAULT_FEATURE_FLAGS);
  assert.equal(defaults.giftCards, true);

  const partialSettings = {
    homeServiceEnabled: false,
    featureFlags: {
      ...DEFAULT_FEATURE_FLAGS,
      homeService: false,
      giftCards: false,
      barberTipping: false,
    },
  } as unknown as ShopSettings;

  const resolved = resolveFeatureFlags(partialSettings);
  assert.equal(resolved.homeService, false);
  assert.equal(resolved.giftCards, false);
  assert.equal(resolved.barberTipping, false);
  assert.equal(resolved.liveChairQueue, true);
});

test('evaluateGiftCard validates balance, paused status, and caps redemption to subtotal', () => {
  const cards: GiftCard[] = [
    {
      code: 'CB-GIFT-1001',
      initialBalance: 15000,
      remainingBalance: 10000,
      recipientName: 'Tobi',
      senderName: 'Ade',
      active: true,
      createdAt: '2026-11-10T10:00:00Z',
    },
    {
      code: 'CB-GIFT-2002',
      initialBalance: 5000,
      remainingBalance: 5000,
      recipientName: 'Kola',
      senderName: 'Shop Desk',
      active: false,
      createdAt: '2026-11-10T10:00:00Z',
    },
  ];

  const validFull = evaluateGiftCard('cb-gift-1001', 12000, cards);
  assert.equal(validFull.valid, true);
  assert.equal(validFull.appliedAmount, 10000);

  const cappedToPrice = evaluateGiftCard('CB-GIFT-1001', 6500, cards);
  assert.equal(cappedToPrice.valid, true);
  assert.equal(cappedToPrice.appliedAmount, 6500);

  const pausedCard = evaluateGiftCard('CB-GIFT-2002', 8000, cards);
  assert.equal(pausedCard.valid, false);

  const unknownCard = evaluateGiftCard('CB-GIFT-9999', 8000, cards);
  assert.equal(unknownCard.valid, false);
});

test('generateQueueTicketCode and getLiveQueueSummary track walk-in queue accurately', () => {
  const entries: QueueEntry[] = [
    {
      id: 'q-1',
      ticketCode: 'Q-101',
      customerName: 'Dapo',
      customerPhone: '0801',
      serviceId: 'svc-1',
      serviceName: 'Skin Fade',
      barberId: 'b1',
      barberName: 'Tunde',
      estimatedMinutes: 30,
      status: 'in-chair',
      joinedAt: '2026-11-11T10:00:00Z',
    },
    {
      id: 'q-2',
      ticketCode: 'Q-102',
      customerName: 'Seyi',
      customerPhone: '0802',
      serviceId: 'svc-1',
      serviceName: 'Skin Fade',
      barberId: 'any',
      barberName: 'First Available',
      estimatedMinutes: 40,
      status: 'waiting',
      joinedAt: '2026-11-11T10:15:00Z',
    },
  ];

  assert.equal(generateQueueTicketCode(entries), 'Q-103');
  assert.equal(generateQueueTicketCode([]), 'Q-101');

  const summary = getLiveQueueSummary(entries, 2);
  assert.equal(summary.waitingCount, 1);
  assert.equal(summary.inChairCount, 1);
  assert.equal(summary.estimatedWaitMinutes, 30);
});

test('getBarberRatingsMap, getNextRecommendedCutDate, and generateBookingICSContent produce valid output', () => {
  const ratedBookings: Booking[] = [
    { ...EXISTING_BOOKINGS[0], id: 'r-1', status: 'completed', rating: 5 },
    { ...EXISTING_BOOKINGS[0], id: 'r-2', status: 'completed', rating: 4 },
    { ...EXISTING_BOOKINGS[0], id: 'r-3', status: 'cancelled', rating: 1 }, // ignored since cancelled
  ];
  const ratings = getBarberRatingsMap(ratedBookings);
  assert.equal(ratings.b1.average, 4.5);
  assert.equal(ratings.b1.count, 2);

  assert.equal(getNextRecommendedCutDate('2026-11-11', 14), '2026-11-25');

  const ics = generateBookingICSContent(EXISTING_BOOKINGS[0], 'Crown & Blade', 'Lekki Phase 1');
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('SUMMARY:Skin Fade at Crown & Blade'));
  assert.ok(ics.includes('DTSTART:20261111T100000'));
  assert.ok(ics.includes('END:VCALENDAR'));
});

test('buildBookingsCsvContent serializes bookings with proper headers, quotes, and completed points', () => {
  const rows: Booking[] = [
    {
      ...EXISTING_BOOKINGS[0],
      id: 'csv-1',
      code: 'CB-9001',
      customerName: 'Tobi "The King" Ade',
      serviceName: 'Fade, Sculpt & Hot Towel',
      status: 'completed',
      pointsEarned: 80,
      addOns: [{ id: 'a1', name: 'Beard Trim', price: 2500, durationMinutes: 15 }],
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'csv-2',
      code: 'CB-9002',
      customerName: 'Chinedu',
      status: 'confirmed',
      pointsEarned: 60,
    },
  ];
  const csv = buildBookingsCsvContent(rows);
  const lines = csv.split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('Code,Date,Time,Customer,Phone,Service,AddOns,'));
  assert.ok(lines[1].includes('"Tobi ""The King"" Ade"'));
  assert.ok(lines[1].includes('"Fade, Sculpt & Hot Towel"'));
  assert.ok(lines[1].includes('"Beard Trim"'));
  assert.ok(lines[1].includes('"80"'));
  assert.ok(lines[1].endsWith('"completed"'));
  assert.ok(lines[2].endsWith('"confirmed"'));
  // Confirmed booking exports 0 unlocked pointsEarned
  assert.ok(!lines[2].includes('"60"'));
});

test('getBookingTrendsData, getPeakHoursDistribution, and getPopularServicesData aggregate analytics accurately', () => {
  const sample: Booking[] = [
    {
      ...EXISTING_BOOKINGS[0],
      id: 'a-1',
      date: '2026-11-12',
      time: '10:00',
      serviceName: 'Signature Skin Fade',
      servicePrice: 8000,
      status: 'completed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'a-2',
      date: '2026-11-12',
      time: '10:30',
      serviceName: 'Signature Skin Fade',
      servicePrice: 8000,
      status: 'confirmed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'a-3',
      date: '2026-11-14',
      time: '14:00',
      serviceName: 'The Royal Grooming',
      servicePrice: 20000,
      status: 'completed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'a-4',
      date: '2026-11-14',
      time: '14:30',
      serviceName: 'The Royal Grooming',
      servicePrice: 20000,
      status: 'cancelled', // excluded
    },
  ];

  const refDate = new Date(2026, 10, 14);
  const trends = getBookingTrendsData(sample, '7d', refDate);
  assert.equal(trends.length, 7);
  const nov12 = trends.find((t) => t.date === '2026-11-12');
  assert.equal(nov12?.bookings, 2);
  assert.equal(nov12?.completed, 1);
  assert.equal(nov12?.revenue, 8000);
  const nov14 = trends.find((t) => t.date === '2026-11-14');
  assert.equal(nov14?.bookings, 1);
  assert.equal(nov14?.revenue, 20000);

  const hours = getPeakHoursDistribution(sample);
  assert.deepEqual(hours, [
    { hour: '10:00', bookings: 2, revenue: 16000 },
    { hour: '14:00', bookings: 1, revenue: 20000 },
  ]);

  const services = getPopularServicesData(sample);
  assert.equal(services.length, 2);
  assert.equal(services[0].name, 'Signature Skin Fade');
  assert.equal(services[0].bookings, 2);
  assert.equal(services[1].name, 'The Royal Grooming');
  assert.equal(services[1].bookings, 1);
});

test('resolvePaymentMethods respects custom toggles and safely falls back when all disabled', () => {
  const defaults = resolvePaymentMethods(undefined);
  assert.equal(defaults.paystack, true);
  assert.equal(defaults.payOnArrival, false);
  assert.equal(defaults.bankTransfer, false);

  const bankOnly = resolvePaymentMethods({
    allowPayOnArrival: false,
    paymentMethods: {
      paystack: false,
      payOnArrival: false,
      bankTransfer: true,
      bankAccountDetails: 'Crown & Blade · Zenith · 1010101010',
    },
  });
  assert.equal(bankOnly.paystack, false);
  assert.equal(bankOnly.bankTransfer, true);
  assert.equal(bankOnly.bankAccountDetails, 'Crown & Blade · Zenith · 1010101010');

  const allOffFallback = resolvePaymentMethods({
    paymentMethods: { paystack: false, payOnArrival: false, bankTransfer: false },
  });
  assert.equal(allOffFallback.payOnArrival, true);
});

test('extractCustomerMarketingContacts pulls unique contacts from past bookings and members, segments, and renders emails', () => {
  const members: MemberProfile[] = [
    {
      id: 'mem-a',
      fullName: 'Amina Yusuf',
      email: 'amina@example.com',
      phone: '+234 801 111 2222',
      preferredBarberId: 'b1',
      createdAt: '2026-10-01T10:00:00Z',
    },
  ];
  const sampleBookings: Booking[] = [
    {
      id: 'bk-1',
      code: 'CB-1',
      serviceId: 'svc-1',
      serviceName: 'Signature Skin Fade',
      servicePrice: 8000,
      serviceTier: 'standard',
      durationMinutes: 45,
      barberId: 'b1',
      barberName: 'Tunde',
      date: '2026-11-10',
      time: '10:00',
      customerName: 'Amina Yusuf',
      customerPhone: '+234 801 111 2222',
      memberId: 'mem-a',
      depositAmount: 2400,
      paystackRef: 'PSK-1',
      status: 'completed',
      createdAt: '2026-11-10T09:00:00Z',
    },
    {
      id: 'bk-2',
      code: 'CB-2',
      serviceId: 'svc-2',
      serviceName: 'VIP Royal Grooming',
      servicePrice: 30000,
      serviceTier: 'vip',
      durationMinutes: 90,
      barberId: 'b1',
      barberName: 'Tunde',
      date: '2026-11-13',
      time: '14:00',
      customerName: 'Amina Yusuf',
      customerPhone: '+234 801 111 2222',
      customerEmail: 'amina@example.com',
      depositAmount: 9000,
      paystackRef: 'PSK-2',
      status: 'confirmed',
      createdAt: '2026-11-13T09:00:00Z',
    },
    {
      id: 'bk-3',
      code: 'CB-3',
      serviceId: 'svc-1',
      serviceName: 'Signature Skin Fade',
      servicePrice: 8000,
      serviceTier: 'standard',
      durationMinutes: 45,
      barberId: 'b2',
      barberName: 'Chidi',
      date: '2026-09-01',
      time: '12:00',
      customerName: 'Chuka Obi',
      customerPhone: '+234 809 888 7777',
      customerEmail: 'chuka@example.com',
      depositAmount: 2400,
      paystackRef: 'PSK-3',
      status: 'completed',
      createdAt: '2026-09-01T09:00:00Z',
    },
  ];

  const contacts = extractCustomerMarketingContacts(sampleBookings, members);
  assert.equal(contacts.length, 2);
  assert.equal(contacts[0].customerEmail, 'amina@example.com');
  assert.equal(contacts[0].totalBookings, 2);
  assert.equal(contacts[0].totalSpent, 38000);
  assert.equal(contacts[0].isVipClient, true);

  assert.equal(filterMarketingContacts(contacts, 'repeat').length, 1);
  assert.equal(filterMarketingContacts(contacts, 'vip').length, 1);
  assert.equal(filterMarketingContacts(contacts, 'recent', new Date('2026-11-14T12:00:00')).length, 1);

  const rendered = renderCampaignEmailText('Hi {name}, welcome to {shop}!', 'Amina Yusuf', 'Crown & Blade');
  assert.equal(rendered, 'Hi Amina, welcome to Crown & Blade!');

  const href = buildMailtoBccHref(['amina@example.com', 'chuka@example.com'], 'Offer', rendered);
  assert.ok(href.startsWith('mailto:?'));
  assert.ok(href.includes('bcc=amina%40example.com%2Cchuka%40example.com'));
});

test('findMatchingWaitlistNotifications detects newly opened slots when a booking is cancelled', () => {
  const waitlist: WaitlistEntry[] = [
    {
      id: 'wl-1',
      serviceId: 'svc-1',
      serviceName: 'Signature Skin Fade',
      durationMinutes: 60,
      barberId: 'b1',
      barberName: 'Tunde',
      date: '2026-11-16', // Monday
      preferredTimeWindow: 'morning',
      customerName: 'Kolawole Ade',
      customerPhone: '+2348035551111',
      notifyChannel: 'WhatsApp',
      status: 'waiting',
      createdAt: '2026-11-15T10:00:00Z',
    },
  ];
  const bookedOut: Booking[] = [
    {
      ...EXISTING_BOOKINGS[0],
      id: 'full-1',
      barberId: 'b1',
      date: '2026-11-16',
      time: '09:00',
      durationMinutes: 180,
      status: 'cancelled', // newly freed morning slot!
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'full-2',
      barberId: 'b1',
      date: '2026-11-16',
      time: '12:00',
      durationMinutes: 300,
      status: 'confirmed',
    },
  ];

  const matches = findMatchingWaitlistNotifications(
    waitlist,
    '2026-11-16',
    'b1',
    [STAFF[0]],
    { start: '09:00', end: '17:00', slotIntervalMinutes: 60 },
    [0],
    [],
    bookedOut,
    'Crown & Blade',
    new Date('2026-11-15T12:00:00')
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].openedSlot, '09:00');
  assert.ok(matches[0].message.includes('Kolawole'));
});

test('enrichReminderQueue prioritizes due items, auto-skips cancelled bookings, and formats WhatsApp URLs', () => {
  const bookingsForReminders: Booking[] = [
    {
      ...EXISTING_BOOKINGS[0],
      id: 'rem-b1',
      code: 'CB-101',
      status: 'confirmed',
      depositAmount: 0,
      paymentMethodUsed: 'arrival',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'rem-b2',
      code: 'CB-102',
      status: 'cancelled',
    },
  ];
  const logs: ReminderLog[] = [
    {
      id: 'r-upcoming',
      bookingId: 'rem-b1',
      bookingCode: 'CB-101',
      customerName: 'Tolu',
      customerPhone: '08031234567',
      type: '2h_before',
      channel: 'WhatsApp',
      message: 'Starts in 2h',
      scheduledFor: '2026-11-15T12:00:00.000Z',
      sent: false,
    },
    {
      id: 'r-due',
      bookingId: 'rem-b1',
      bookingCode: 'CB-101',
      customerName: 'Tolu',
      customerPhone: '08031234567',
      type: '24h_before',
      channel: 'WhatsApp',
      message: 'Reminder tomorrow',
      scheduledFor: '2026-11-14T10:00:00.000Z',
      sent: false,
    },
    {
      id: 'r-cancelled',
      bookingId: 'rem-b2',
      bookingCode: 'CB-102',
      customerName: 'Chidi',
      customerPhone: '+2348090000000',
      type: '24h_before',
      channel: 'WhatsApp',
      message: 'Should be skipped',
      scheduledFor: '2026-11-14T09:00:00.000Z',
      sent: false,
    },
  ];

  const queue = enrichReminderQueue(
    logs,
    bookingsForReminders,
    new Date('2026-11-14T11:00:00.000Z'),
    true
  );
  assert.equal(queue[0].log.id, 'r-due');
  assert.equal(queue[0].urgency, 'due_now');
  assert.equal(queue[0].riskLevel, 'needs_confirmation');
  assert.equal(queue[1].urgency, 'upcoming');
  assert.equal(queue[2].urgency, 'skipped');
  assert.ok(buildWhatsAppUrl('08031234567', 'Hi').startsWith('https://wa.me/2348031234567?text='));
});

test('getDailyRevenueTrend30Days and getBookingsPerBarberData aggregate 30-day revenue and barber performance', () => {
  const sample: Booking[] = [
    {
      ...EXISTING_BOOKINGS[0],
      id: 'rev-1',
      barberId: 'b1',
      barberName: 'Tunde',
      date: '2026-11-12',
      servicePrice: 8000,
      status: 'completed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'rev-2',
      barberId: 'b1',
      barberName: 'Tunde',
      date: '2026-11-14',
      servicePrice: 12000,
      status: 'confirmed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'rev-3',
      barberId: 'b2',
      barberName: 'Chidi',
      date: '2026-11-14',
      servicePrice: 6000,
      status: 'completed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'rev-4',
      barberId: 'b2',
      barberName: 'Chidi',
      date: '2026-11-14',
      servicePrice: 9000,
      status: 'cancelled',
    },
  ];

  const refDate = new Date(2026, 10, 14);
  const trend30 = getBookingTrendsData(sample, '30d', refDate);
  assert.equal(trend30.length, 30);

  const revenue30 = getDailyRevenueTrend30Days(sample, refDate);
  assert.equal(revenue30.length, 30);
  const nov12 = revenue30.find((r) => r.date === '2026-11-12');
  const nov14 = revenue30.find((r) => r.date === '2026-11-14');
  assert.equal(nov12?.completedRevenue, 8000);
  assert.equal(nov12?.totalIncome, 8000);
  assert.equal(nov14?.completedRevenue, 6000);
  assert.equal(nov14?.confirmedRevenue, 12000);
  assert.equal(nov14?.totalIncome, 18000);
  assert.equal(nov14?.bookings, 2);

  const perBarber = getBookingsPerBarberData(sample, STAFF);
  assert.equal(perBarber.length, 2);
  assert.equal(perBarber[0].name, 'Tunde');
  assert.equal(perBarber[0].totalBookings, 2);
  assert.equal(perBarber[0].completedCuts, 1);
  assert.equal(perBarber[0].confirmedBookings, 1);
  assert.equal(perBarber[0].revenue, 8000);
  assert.equal(perBarber[1].name, 'Chidi');
  assert.equal(perBarber[1].totalBookings, 1);
});

test('formatDurationSummary, getExpectedEndTime, and parseCheckInQrPayload handle formats accurately', () => {
  assert.equal(formatDurationSummary(45), '45 mins');
  assert.equal(formatDurationSummary(60), '60 mins (1h)');
  assert.equal(formatDurationSummary(75), '75 mins (1h 15m)');
  assert.equal(getExpectedEndTime('10:30', 45), '11:15');
  assert.equal(getExpectedEndTime('23:30', 45), '00:15');

  assert.equal(parseCheckInQrPayload('CB-CHECKIN:cb-2041'), 'CB-2041');
  assert.equal(parseCheckInQrPayload('{"code":"WK-109"}'), 'WK-109');
  assert.equal(parseCheckInQrPayload('https://crownandblade.app/?code=CB-9090#manage'), 'CB-9090');
  assert.equal(parseCheckInQrPayload('CB-7788'), 'CB-7788');
  assert.equal(parseCheckInQrPayload('random invalid string'), null);
});

test('generateSitemapXml and buildBarberShopJsonLd produce valid SEO output', () => {
  const xml = generateSitemapXml('https://crownandblade.ng/', '2026-11-14');
  assert.ok(xml.includes('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<loc>https://crownandblade.ng/</loc>'));
  assert.ok(xml.includes('<loc>https://crownandblade.ng/#book</loc>'));
  assert.ok(xml.includes('<lastmod>2026-11-14</lastmod>'));

  const jsonLd = buildBarberShopJsonLd('https://crownandblade.ng');
  assert.equal(jsonLd['@type'], 'BarberShop');
  assert.equal(jsonLd.url, 'https://crownandblade.ng/');
  assert.ok(Array.isArray(jsonLd.openingHoursSpecification));
  assert.ok(jsonLd.hasOfferCatalog);
  assert.ok(jsonLd.potentialAction);
});

test('whatsappCloudReminders defaults to OFF and opted-in waitlist contacts are extracted', () => {
  assert.equal(DEFAULT_FEATURE_FLAGS.whatsappCloudReminders, false);
  assert.equal(resolveFeatureFlags(undefined).whatsappCloudReminders, false);

  const wl: WaitlistEntry[] = [
    {
      id: 'wl-optin',
      serviceId: 'svc-1',
      serviceName: 'Skin Fade',
      durationMinutes: 45,
      barberId: 'b1',
      barberName: 'Tunde',
      date: '2026-11-16',
      preferredTimeWindow: 'morning',
      customerName: 'Ngozi',
      customerPhone: '+2348021112222',
      customerEmail: 'ngozi@example.com',
      notifyChannel: 'WhatsApp',
      marketingEmailOptIn: true,
      status: 'waiting',
      createdAt: '2026-11-14T10:00:00Z',
    },
    {
      id: 'wl-nooptin',
      serviceId: 'svc-1',
      serviceName: 'Skin Fade',
      durationMinutes: 45,
      barberId: 'b1',
      barberName: 'Tunde',
      date: '2026-11-16',
      preferredTimeWindow: 'morning',
      customerName: 'Bayo',
      customerPhone: '+2348034445555',
      customerEmail: 'bayo@example.com',
      notifyChannel: 'Email',
      marketingEmailOptIn: false,
      status: 'waiting',
      createdAt: '2026-11-14T10:05:00Z',
    },
  ];

  const contacts = extractCustomerMarketingContacts([], [], wl);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].customerEmail, 'ngozi@example.com');
});

test('Africa/Lagos timezone scheduler selects confirmed 30m/24h bookings and prevents double-sending', () => {
  // Africa/Lagos is UTC+1 -> 2026-11-16 14:00 Lagos == 2026-11-16T13:00:00.000Z
  const utcMs = zonedDateTimeToUtcMs('2026-11-16', '14:00', 'Africa/Lagos');
  assert.equal(utcMs, Date.parse('2026-11-16T13:00:00.000Z'));

  const nowMs = Date.parse('2026-11-16T12:30:00.000Z'); // 13:30 Lagos (30m before 14:00)

  const candidates: Booking[] = [
    {
      ...EXISTING_BOOKINGS[0],
      id: 'due-30m',
      code: 'CB-301',
      date: '2026-11-16',
      time: '14:00',
      status: 'confirmed',
      reminder30Sent: false,
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'already-sent',
      code: 'CB-302',
      date: '2026-11-16',
      time: '14:00',
      status: 'confirmed',
      reminder30Sent: true,
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'cancelled-skip',
      code: 'CB-303',
      date: '2026-11-16',
      time: '14:00',
      status: 'cancelled',
      reminder30Sent: false,
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'completed-skip',
      code: 'CB-304',
      date: '2026-11-16',
      time: '14:00',
      status: 'completed',
      reminder30Sent: false,
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'due-24h',
      code: 'CB-305',
      date: '2026-11-17',
      time: '13:30',
      status: 'confirmed',
      reminder24Sent: false,
    },
  ];

  const due = evaluateDueScheduledReminders(candidates, nowMs, {
    timezone: 'Africa/Lagos',
    send30m: true,
    shortLeadMinutes: 30,
    send24h: true,
    longLeadHours: 24,
  });

  assert.equal(due.length, 2);
  assert.equal(due[0].booking.id, 'due-30m');
  assert.equal(due[0].stage, 'reminder_30m');
  assert.equal(due[1].booking.id, 'due-24h');
  assert.equal(due[1].stage, 'reminder_24h');

  const ownerAlert = buildOwnerAlertMessage('new_booking', candidates[0]);
  assert.ok(ownerAlert.includes('New booking: Ade, Skin Fade, Tunde, 2026-11-16 at 14:00.'));

  const rendered = renderBookingNotificationMessage(
    'Hi {name}, your {service} with {barber} at {shop} starts at {time}. See you soon!',
    candidates[0],
    'Crown & Blade'
  );
  assert.equal(
    rendered,
    'Hi Ade, your Skin Fade with Tunde at Crown & Blade starts at 14:00. See you soon!'
  );
});

test('filterOwnerBookings filters by date, status, and customer name or booking code', () => {
  const sample: Booking[] = [
    {
      ...EXISTING_BOOKINGS[0],
      id: 'f-1',
      code: 'CB-2041',
      customerName: 'Damilola Peters',
      date: '2026-11-15',
      time: '14:00',
      status: 'confirmed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'f-2',
      code: 'CB-3819',
      customerName: 'Kelechi Nwosu',
      date: '2026-11-15',
      time: '11:00',
      status: 'completed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'f-3',
      code: 'CB-9900',
      customerName: 'Tolu Adeyemi',
      date: '2026-11-16',
      time: '10:00',
      status: 'confirmed',
    },
  ];

  // Sorted chronologically for the date
  const allNov15 = filterOwnerBookings(sample, '2026-11-15', 'all', '');
  assert.deepEqual(
    allNov15.map((b) => b.code),
    ['CB-3819', 'CB-2041']
  );

  // Filter by customer name (case-insensitive, trimmed)
  const byName = filterOwnerBookings(sample, '2026-11-15', 'all', '  damilola ');
  assert.deepEqual(
    byName.map((b) => b.code),
    ['CB-2041']
  );

  // Filter by booking code (case-insensitive partial match)
  const byCode = filterOwnerBookings(sample, '2026-11-15', 'all', 'cb-3819');
  assert.deepEqual(
    byCode.map((b) => b.code),
    ['CB-3819']
  );

  // Respects status filter in combination with search
  const statusMismatch = filterOwnerBookings(sample, '2026-11-15', 'confirmed', 'CB-3819');
  assert.equal(statusMismatch.length, 0);
});

test('custom holiday dates validate, recur yearly, remove cleanly, and mark shop closed', () => {
  // Validation failures
  const missingDate = addCustomHoliday([], { date: '', name: 'Founders Day' });
  assert.ok(missingDate.error);
  assert.equal(missingDate.holidays.length, 0);

  const missingName = addCustomHoliday([], { date: '2026-12-25', name: '   ' });
  assert.ok(missingName.error);

  // Add non-recurring + recurring holidays out of chronological order -> sorted chronologically
  const first = addCustomHoliday([], {
    date: '2026-12-25',
    name: 'Christmas Day',
    recurringYearly: true,
  });
  assert.equal(first.error, undefined);
  assert.equal(first.holidays.length, 1);

  const second = addCustomHoliday(first.holidays, {
    date: '2026-11-18',
    name: 'Founders Day',
    recurringYearly: false,
  });
  assert.equal(second.error, undefined);
  assert.deepEqual(
    second.holidays.map((h) => h.name),
    ['Founders Day', 'Christmas Day']
  );

  // Duplicate / annual conflict check
  const duplicateExact = addCustomHoliday(second.holidays, {
    date: '2026-11-18',
    name: 'Another Event',
  });
  assert.ok(duplicateExact.error);

  const duplicateAnnual = addCustomHoliday(second.holidays, {
    date: '2027-12-25',
    name: 'Xmas Next Year',
    recurringYearly: true,
  });
  assert.ok(duplicateAnnual.error);

  // Exact match only applies to exact year when recurringYearly is false
  const founders = second.holidays[0];
  assert.equal(matchesHolidayDate('2026-11-18', founders), true);
  assert.equal(matchesHolidayDate('2027-11-18', founders), false);

  // Annual match applies across years when recurringYearly is true
  const xmas = second.holidays[1];
  assert.equal(matchesHolidayDate('2026-12-25', xmas), true);
  assert.equal(matchesHolidayDate('2028-12-25', xmas), true);
  assert.equal(findHolidayForDate('2028-12-25', second.holidays)?.name, 'Christmas Day');

  // Shop closure propagation across isDateClosed, generateTimeSlots, and findNextOpenSlotForBarber
  const holidays: HolidayDate[] = second.holidays;
  assert.equal(isDateClosed('2026-11-18', [0], [], holidays), true); // Wednesday holiday -> closed
  assert.equal(isDateClosed('2026-11-19', [0], [], holidays), false); // Thursday -> open
  assert.equal(isDateClosed('2027-12-25', [0], [], holidays), true); // Recurring Xmas -> closed

  const holidaySlots = generateTimeSlots(
    '2026-11-18',
    30,
    'any',
    { start: '09:00', end: '17:00', slotIntervalMinutes: 30 },
    [0],
    [],
    STAFF,
    [],
    undefined,
    holidays
  );
  assert.equal(holidaySlots.length, 0);

  // Next open slot skips holiday 2026-11-18 and picks 2026-11-19
  const nextOpen = findNextOpenSlotForBarber(
    'any',
    30,
    { start: '09:00', end: '17:00', slotIntervalMinutes: 30 },
    [0],
    [],
    STAFF,
    [],
    new Date(2026, 10, 18, 9, 0),
    holidays
  );
  assert.equal(nextOpen?.date, '2026-11-19');
  assert.equal(nextOpen?.time, '09:00');

  // Removal re-opens the date
  const afterRemove = removeCustomHoliday(holidays, founders.id);
  assert.equal(isDateClosed('2026-11-18', [0], [], afterRemove), false);
});

test('getMonthlyBookingTrendsData and getBookingPlanningInsights aggregate live + archived months and peak planning metrics', () => {
  const archivedSummaries: Record<string, MonthlyArchiveSummary> = {
    '2026-08': {
      month: '2026-08',
      totalBookings: 12,
      completedCount: 10,
      noShowCount: 1,
      cancelledCount: 1,
      completedRevenue: 95000,
      retainedDeposits: 28000,
      tipsTotal: 4000,
      archivedCount: 12,
      archivedAt: '2026-10-01T00:00:00Z',
    },
  };

  const liveBookings: Booking[] = [
    {
      ...EXISTING_BOOKINGS[0],
      id: 'm-1',
      date: '2026-10-12',
      time: '14:00',
      servicePrice: 12000,
      status: 'completed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'm-2',
      date: '2026-11-05',
      time: '14:00',
      servicePrice: 10000,
      status: 'completed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'm-3',
      date: '2026-11-10',
      time: '11:00',
      servicePrice: 8000,
      status: 'confirmed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'm-4',
      date: '2026-11-12',
      time: '14:00',
      servicePrice: 25000,
      status: 'cancelled', // excluded
    },
  ];

  const refDate = new Date(2026, 10, 14); // Nov 2026
  const monthly6 = getMonthlyBookingTrendsData(liveBookings, archivedSummaries, 6, refDate);
  assert.equal(monthly6.length, 6);
  assert.equal(monthly6[0].month, '2026-06');
  assert.equal(monthly6[5].month, '2026-11');

  const aug = monthly6.find((m) => m.month === '2026-08');
  assert.equal(aug?.bookings, 11); // 12 total - 1 cancelled
  assert.equal(aug?.revenue, 95000);

  const nov = monthly6.find((m) => m.month === '2026-11');
  assert.equal(nov?.bookings, 2);
  assert.equal(nov?.completed, 1);
  assert.equal(nov?.revenue, 10000);
  assert.equal(nov?.projectedRevenue, 18000);

  const monthly12 = getMonthlyBookingTrendsData(liveBookings, archivedSummaries, 12, refDate);
  assert.equal(monthly12.length, 12);
  assert.equal(monthly12[0].month, '2025-12');

  const hours = getPeakHoursDistribution(liveBookings);
  const insights = getBookingPlanningInsights(monthly6, hours);
  assert.equal(insights.peakMonth?.month, '2026-08');
  assert.equal(insights.peakHour?.hour, '14:00');
  assert.equal(insights.peakSeason?.name, 'Q3 (Jul–Sep)');
});

test('validateBookingDateAvailability blocks holiday dates and returns clear warning metadata', () => {
  const holidays: HolidayDate[] = [
    { id: 'h-1', date: '2026-11-18', name: 'Founders Day', recurringYearly: false },
    { id: 'h-2', date: '2025-12-25', name: 'Christmas Day', recurringYearly: true },
  ];

  const holidayResult = validateBookingDateAvailability('2026-11-18', [0], [], holidays);
  assert.equal(holidayResult.bookable, false);
  assert.equal(holidayResult.closed, true);
  assert.equal(holidayResult.holiday?.name, 'Founders Day');
  assert.ok(holidayResult.reason?.includes('Founders Day'));
  assert.ok(holidayResult.reason?.includes('Bookings cannot be finalized'));

  const recurringHolidayResult = validateBookingDateAvailability('2026-12-25', [0], [], holidays);
  assert.equal(recurringHolidayResult.bookable, false);
  assert.equal(recurringHolidayResult.holiday?.name, 'Christmas Day');

  const closedDayResult = validateBookingDateAvailability('2026-11-15', [0], [], holidays); // Sunday
  assert.equal(closedDayResult.bookable, false);
  assert.equal(closedDayResult.closed, true);
  assert.equal(closedDayResult.holiday, null);

  const openDayResult = validateBookingDateAvailability('2026-11-19', [0], [], holidays);
  assert.equal(openDayResult.bookable, true);
  assert.equal(openDayResult.closed, false);
  assert.equal(openDayResult.holiday, null);
  assert.equal(openDayResult.reason, undefined);
});

test('getMonthlyRevenueGrowth compares current month revenue against previous month accurately', () => {
  const up = getMonthlyRevenueGrowth([
    { month: '2026-10', label: "Oct '26", bookings: 2, completed: 2, revenue: 20000, projectedRevenue: 20000 },
    { month: '2026-11', label: "Nov '26", bookings: 3, completed: 2, revenue: 18000, projectedRevenue: 25000 },
  ]);
  assert.equal(up.direction, 'up');
  assert.equal(up.growthPercent, 25);
  assert.equal(up.formattedPercent, '+25%');
  assert.equal(up.hasPreviousBaseline, true);

  const down = getMonthlyRevenueGrowth([
    { month: '2026-10', label: "Oct '26", bookings: 4, completed: 4, revenue: 40000, projectedRevenue: 40000 },
    { month: '2026-11', label: "Nov '26", bookings: 3, completed: 3, revenue: 35000, projectedRevenue: 35000 },
  ]);
  assert.equal(down.direction, 'down');
  assert.equal(down.growthPercent, -12.5);
  assert.equal(down.formattedPercent, '-12.5%');

  const flat = getMonthlyRevenueGrowth([
    { month: '2026-10', label: "Oct '26", bookings: 1, completed: 1, revenue: 10000, projectedRevenue: 10000 },
    { month: '2026-11', label: "Nov '26", bookings: 1, completed: 1, revenue: 10000, projectedRevenue: 10000 },
  ]);
  assert.equal(flat.direction, 'flat');
  assert.equal(flat.formattedPercent, '0%');

  const noPrev = getMonthlyRevenueGrowth([
    { month: '2026-10', label: "Oct '26", bookings: 0, completed: 0, revenue: 0, projectedRevenue: 0 },
    { month: '2026-11', label: "Nov '26", bookings: 2, completed: 1, revenue: 8000, projectedRevenue: 18000 },
  ]);
  assert.equal(noPrev.direction, 'up');
  assert.equal(noPrev.hasPreviousBaseline, false);
  assert.equal(noPrev.formattedPercent, '+100%');

  const zeroBoth = getMonthlyRevenueGrowth([
    { month: '2026-10', label: "Oct '26", bookings: 0, completed: 0, revenue: 0, projectedRevenue: 0 },
    { month: '2026-11', label: "Nov '26", bookings: 0, completed: 0, revenue: 0, projectedRevenue: 0 },
  ]);
  assert.equal(zeroBoth.direction, 'flat');
  assert.equal(zeroBoth.formattedPercent, '0%');
});

test('Owner dashboard pillar helpers map every tab to one pillar and restore remembered tabs safely', () => {
  assert.equal(getPillarForOwnerTab('bookings'), 'operations');
  assert.equal(getPillarForOwnerTab('messages'), 'operations');
  assert.equal(getPillarForOwnerTab('refunds'), 'operations');
  assert.equal(getPillarForOwnerTab('marketing'), 'growth');
  assert.equal(getPillarForOwnerTab('reminders'), 'growth');
  assert.equal(getPillarForOwnerTab('analytics'), 'analytics');
  assert.equal(getPillarForOwnerTab('services'), 'setup');
  assert.equal(getPillarForOwnerTab('hours'), 'setup');
  assert.equal(getPillarForOwnerTab('features'), 'setup');
  assert.equal(getPillarForOwnerTab('data'), 'setup');

  assert.equal(getDefaultTabForPillar('setup'), 'services');
  assert.equal(getDefaultTabForPillar('setup', { setup: 'hours' }), 'hours');
  assert.equal(getDefaultTabForPillar('setup', { setup: 'bookings' }), 'services'); // ignores mismatched tab
  assert.equal(OWNER_PILLAR_CONFIG.setup.tabs.includes('data'), true);
});

test('getNextUpcomingBookingForMember returns earliest upcoming confirmed booking for the signed-in member', () => {
  const member: MemberProfile = {
    id: 'mem-upcoming',
    fullName: 'Tolu Adeyemi',
    email: 'tolu@example.com',
    phone: '+2348031112222',
    preferredBarberId: 'b1',
    createdAt: '2026-10-01T10:00:00Z',
  };

  const sampleBookings: Booking[] = [
    {
      ...EXISTING_BOOKINGS[0],
      id: 'b-past',
      code: 'CB-100',
      memberId: 'mem-upcoming',
      customerName: 'Tolu Adeyemi',
      customerPhone: '+2348031112222',
      date: '2026-11-10',
      time: '09:00',
      status: 'confirmed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'b-later',
      code: 'CB-102',
      memberId: 'mem-upcoming',
      customerName: 'Tolu Adeyemi',
      customerPhone: '+2348031112222',
      date: '2026-11-20',
      time: '15:00',
      status: 'confirmed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'b-soonest',
      code: 'CB-101',
      memberId: 'mem-upcoming',
      customerName: 'Tolu Adeyemi',
      customerPhone: '+2348031112222',
      date: '2026-11-16',
      time: '11:00',
      status: 'confirmed',
    },
    {
      ...EXISTING_BOOKINGS[0],
      id: 'b-cancelled',
      code: 'CB-103',
      memberId: 'mem-upcoming',
      customerName: 'Tolu Adeyemi',
      customerPhone: '+2348031112222',
      date: '2026-11-15',
      time: '10:00',
      status: 'cancelled',
    },
  ];

  const refNow = new Date(2026, 10, 15, 9, 0);
  const next = getNextUpcomingBookingForMember(member, sampleBookings, refNow);
  assert.equal(next?.id, 'b-soonest');
  assert.equal(next?.code, 'CB-101');
  assert.equal(getNextUpcomingBookingForMember(null, sampleBookings, refNow), null);
});

test('getMemberTierProgress computes cuts needed for Gold Chair and Crown VIP and lists exclusive VIP perks', () => {
  const zero = getMemberTierProgress(0, 0);
  assert.equal(zero.currentTier, 'Member');
  assert.equal(zero.nextTier, 'Gold Chair');
  assert.equal(zero.cutsToNextTier, 3);
  assert.equal(zero.cutsToVip, 5);
  assert.equal(zero.progressPercent, 0);
  assert.equal(zero.isVip, false);
  assert.ok(zero.exclusiveVipPerks.some((p) => p.toLowerCase().includes('priority booking')));
  assert.ok(zero.exclusiveVipPerks.some((p) => p.toLowerCase().includes('holiday calendar')));

  const two = getMemberTierProgress(2, 160);
  assert.equal(two.currentTier, 'Member');
  assert.equal(two.cutsToNextTier, 1);
  assert.equal(two.cutsToVip, 3);
  assert.equal(two.progressPercent, 40);

  const gold = getMemberTierProgress(3, 240);
  assert.equal(gold.currentTier, 'Gold Chair');
  assert.equal(gold.nextTier, 'Crown VIP');
  assert.equal(gold.cutsToNextTier, 2);
  assert.equal(gold.cutsToVip, 2);
  assert.equal(gold.progressPercent, 60);

  const vip = getMemberTierProgress(5, 450);
  assert.equal(vip.currentTier, 'Crown VIP');
  assert.equal(vip.nextTier, null);
  assert.equal(vip.cutsToVip, 0);
  assert.equal(vip.progressPercent, 100);
  assert.equal(vip.isVip, true);
});

test('findMatchingWaitlistNotifications supports App notifyMe entries without phone or email', () => {
  const waitlist: WaitlistEntry[] = [
    {
      id: 'wl-app-only',
      serviceId: 'svc-1',
      serviceName: 'Signature Skin Fade',
      durationMinutes: 60,
      barberId: 'b1',
      barberName: 'Tunde',
      date: '2026-11-16',
      preferredTimeWindow: 'any',
      customerName: 'Seyi Balogun',
      customerPhone: '',
      customerEmail: undefined,
      notifyChannel: 'App',
      notifyMe: true,
      status: 'waiting',
      createdAt: '2026-11-15T10:00:00Z',
    },
  ];

  const freedBookings: Booking[] = [
    {
      ...EXISTING_BOOKINGS[0],
      id: 'freed-1',
      barberId: 'b1',
      date: '2026-11-16',
      time: '09:00',
      durationMinutes: 60,
      status: 'cancelled',
    },
  ];

  const matches = findMatchingWaitlistNotifications(
    waitlist,
    '2026-11-16',
    'b1',
    [STAFF[0]],
    { start: '09:00', end: '17:00', slotIntervalMinutes: 60 },
    [0],
    [],
    freedBookings,
    'Crown & Blade',
    new Date('2026-11-15T12:00:00')
  );

  assert.equal(matches.length, 1);
  assert.equal(matches[0].entry.notifyChannel, 'App');
  assert.equal(matches[0].entry.notifyMe, true);
  assert.equal(matches[0].openedSlot, '09:00');
  assert.ok(matches[0].message.includes('Seyi'));
  assert.equal(formatPhoneForWhatsApp(matches[0].entry.customerPhone), '');
});

test('addStyleGalleryEntry, removeStyleGalleryEntry, and resolveServiceVisualStyle manage gallery items cleanly', () => {
  const missingName = addStyleGalleryEntry([], {
    name: '   ',
    description: 'Clean drop fade',
    imageUrl: 'data:image/png;base64,AAA',
  });
  assert.ok(missingName.error);
  assert.equal(missingName.styleGallery.length, 0);

  const missingImage = addStyleGalleryEntry([], {
    name: 'Low Drop Fade',
    description: 'Clean drop fade',
    imageUrl: '',
  });
  assert.ok(missingImage.error);

  const first = addStyleGalleryEntry([], {
    name: 'Low Drop Fade',
    description: 'Tight skin drop around the ear with textured crop top.',
    imageUrl: 'https://example.com/drop-fade.jpg',
    linkedServiceId: 'svc-1',
  });
  assert.equal(first.error, undefined);
  assert.equal(first.styleGallery.length, 1);
  assert.equal(first.added?.name, 'Low Drop Fade');

  const second = addStyleGalleryEntry(first.styleGallery, {
    name: 'Sharp Beard Sculpt',
    description: '',
    imageUrl: 'https://example.com/beard.jpg',
  });
  assert.equal(second.styleGallery.length, 2);
  // Prepends new items
  assert.equal(second.styleGallery[0].name, 'Sharp Beard Sculpt');
  assert.ok(second.styleGallery[0].description.includes('Sharp Beard Sculpt'));

  const visualLinked = resolveServiceVisualStyle(
    { id: 'svc-1', name: 'Skin Fade', description: 'Fallback desc', price: 8000, durationMinutes: 45, imageUrl: 'fallback.jpg' },
    second.styleGallery
  );
  assert.equal(visualLinked.imageUrl, 'https://example.com/drop-fade.jpg');
  assert.equal(visualLinked.styleName, 'Low Drop Fade');

  const visualFallback = resolveServiceVisualStyle(
    { id: 'svc-99', name: 'Hot Towel Shave', description: 'Classic shave', price: 6000, durationMinutes: 30, imageUrl: 'shave.jpg' },
    second.styleGallery
  );
  assert.equal(visualFallback.imageUrl, 'shave.jpg');
  assert.equal(visualFallback.styleName, undefined);

  const afterRemove = removeStyleGalleryEntry(second.styleGallery, first.added!.id);
  assert.equal(afterRemove.length, 1);
  assert.equal(afterRemove[0].name, 'Sharp Beard Sculpt');
});

test('getMonthlySummaryRevenueTrendData sorts YYYY-MM chronologically, calculates totalRevenue, and skips invalid keys', () => {
  assert.deepEqual(getMonthlySummaryRevenueTrendData({}), []);

  const summaries: Record<string, MonthlyArchiveSummary> = {
    '2026-10': {
      month: '2026-10',
      archivedCount: 14,
      totalBookings: 14,
      completedCount: 11,
      cancelledCount: 2,
      noShowCount: 1,
      completedRevenue: 142000,
      retainedDeposits: 12000,
      tipsTotal: 8000,
      archivedAt: '2026-11-01T00:00:00Z',
    },
    'invalid-key': {
      month: 'invalid-key',
      archivedCount: 99,
      totalBookings: 99,
      completedCount: 99,
      cancelledCount: 0,
      noShowCount: 0,
      completedRevenue: 999999,
      retainedDeposits: 0,
      tipsTotal: 0,
      archivedAt: '2026-11-01T00:00:00Z',
    },
    '2026-08': {
      month: '2026-08',
      archivedCount: 8,
      totalBookings: 8,
      completedCount: 7,
      cancelledCount: 1,
      noShowCount: 0,
      completedRevenue: 95000,
      retainedDeposits: 4000,
      tipsTotal: 5000,
      archivedAt: '2026-09-01T00:00:00Z',
    },
    '2026-09': {
      month: '2026-09',
      archivedCount: 10,
      totalBookings: 10,
      completedCount: 9,
      cancelledCount: 1,
      noShowCount: 0,
      completedRevenue: -500,
      retainedDeposits: 2500,
      tipsTotal: 3000,
      archivedAt: '2026-10-01T00:00:00Z',
    },
  };

  const series = getMonthlySummaryRevenueTrendData(summaries);
  assert.equal(series.length, 3);
  assert.deepEqual(
    series.map((p) => p.month),
    ['2026-08', '2026-09', '2026-10']
  );

  assert.equal(series[0].label, "Aug '26");
  assert.equal(series[0].completedRevenue, 95000);
  assert.equal(series[0].tipsTotal, 5000);
  assert.equal(series[0].totalRevenue, 100000);
  assert.equal(series[0].retainedDeposits, 4000);

  // Clamps negative values safely to 0
  assert.equal(series[1].completedRevenue, 0);
  assert.equal(series[1].totalRevenue, 3000);

  assert.equal(series[2].label, "Oct '26");
  assert.equal(series[2].completedRevenue, 142000);
  assert.equal(series[2].totalRevenue, 150000);
  assert.equal(series[2].completedCount, 11);
  assert.equal(series[2].noShowCount, 1);
  assert.equal(series[2].cancelledCount, 2);
});

test('isCompleteBookingEvent, isBookingAlertEvent, and getVibrationPatternForEvent cover complete booking alerts', () => {
  assert.equal(isCompleteBookingEvent('new_booking'), true);
  assert.equal(isCompleteBookingEvent('booking_completed'), true);
  assert.equal(isCompleteBookingEvent('booking_cancelled'), false);

  assert.equal(isBookingAlertEvent('new_booking'), true);
  assert.equal(isBookingAlertEvent('booking_completed'), true);
  assert.equal(isBookingAlertEvent('booking_rescheduled'), true);
  assert.equal(isBookingAlertEvent('settings_updated'), false);

  assert.deepEqual(getVibrationPatternForEvent('booking_completed'), [140, 70, 180, 70, 260]);
  assert.deepEqual(getVibrationPatternForEvent('new_booking'), [140, 70, 180, 70, 260]);
  assert.deepEqual(getVibrationPatternForEvent('booking_cancelled'), [220, 80, 220]);
  assert.deepEqual(getVibrationPatternForEvent('booking_checked_in'), [100, 50, 120]);
});

test('dispatchBookingAlertFeedback invokes navigator.vibrate for complete bookings and respects config flags', () => {
  const originalNavigator = globalThis.navigator;
  const vibrateCalls: unknown[] = [];

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      vibrate: (pattern: unknown) => {
        vibrateCalls.push(pattern);
        return true;
      },
    },
  });

  try {
    const completeRes = dispatchBookingAlertFeedback({
      eventType: 'booking_completed',
      config: DEFAULT_SOUND_NOTIFICATION_CONFIG,
    });
    assert.equal(completeRes.vibrated, true);
    assert.deepEqual(completeRes.vibrationPattern, [140, 70, 180, 70, 260]);
    assert.deepEqual(vibrateCalls[0], [140, 70, 180, 70, 260]);

    const mutedRes = dispatchBookingAlertFeedback({
      eventType: 'booking_completed',
      config: {
        ...DEFAULT_SOUND_NOTIFICATION_CONFIG,
        completeBookingSoundAndVibrate: false,
      },
    });
    assert.equal(mutedRes.vibrated, false);
    assert.equal(mutedRes.soundPlayed, false);
    assert.deepEqual(mutedRes.vibrationPattern, []);
    assert.equal(vibrateCalls.length, 1);
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
  }
});

test('buildBookingRecordsLedger and buildBookingRecordsCsvContent pair every booking with alert, sound, and vibration records', () => {
  const bookingsList: Booking[] = [
    ...EXISTING_BOOKINGS,
    {
      id: 'bk-2',
      code: 'CB-2099',
      serviceId: 'svc-2',
      serviceName: 'Royal Shave',
      servicePrice: 6000,
      durationMinutes: 30,
      barberId: 'b2',
      barberName: 'Chidi',
      date: '2026-11-12',
      time: '14:00',
      customerName: 'Tobi',
      customerPhone: '08098765432',
      depositAmount: 2000,
      tipAmount: 1000,
      paystackRef: 'PSK-2099',
      status: 'completed',
      createdAt: '2026-11-11T09:00:00Z',
    },
  ];

  const logs: NotificationLogEntry[] = [
    {
      id: 'n1',
      eventType: 'new_booking',
      channel: 'Push',
      recipientType: 'owner',
      recipientLabel: 'owner@shop.com',
      title: 'New Appointment Booked',
      bookingId: 'bk-2',
      bookingCode: 'CB-2099',
      message: 'Tobi booked Royal Shave',
      status: 'sent',
      soundPlayed: true,
      vibrated: true,
      createdAt: '2026-11-11T09:01:00Z',
    },
    {
      id: 'n2',
      eventType: 'booking_completed',
      channel: 'In-App',
      recipientType: 'owner',
      recipientLabel: 'owner@shop.com',
      title: 'Appointment Completed',
      bookingId: 'bk-2',
      bookingCode: 'CB-2099',
      message: 'Marked Tobi Royal Shave completed',
      status: 'sent',
      soundPlayed: true,
      vibrated: true,
      createdAt: '2026-11-12T14:40:00Z',
    },
  ];

  const ledger = buildBookingRecordsLedger(bookingsList, logs);
  assert.equal(ledger.length, 2);
  // Sorted newest createdAt first
  assert.equal(ledger[0].bookingCode, 'CB-2099');
  assert.equal(ledger[0].totalAmount, 7000);
  assert.equal(ledger[0].alertCount, 2);
  assert.equal(ledger[0].soundAlertCount, 2);
  assert.equal(ledger[0].vibratedCount, 2);
  assert.equal(ledger[0].hasCompletionRecord, true);
  assert.equal(ledger[0].latestAlert?.id, 'n2');

  assert.equal(ledger[1].bookingCode, 'CB-1001');
  assert.equal(ledger[1].alertCount, 0);

  const csv = buildBookingRecordsCsvContent(ledger);
  assert.ok(csv.includes('CB-2099'));
  assert.ok(csv.includes('Cut Completed: Marked Tobi Royal Shave completed'));
  assert.ok(csv.includes('CB-1001'));
});

test('Smartcuts Barbershop Riyadh BRAND config enforces bilingual Riyadh location, Saudi/Pakistani staff, and SAR defaults', () => {
  assert.equal(BRAND.businessName, 'Smartcuts Barbershop');
  assert.equal(BRAND.businessNameAr, 'حلاق قصات الشعر الأنيقة');
  assert.ok(BRAND.address.includes('2761 Abi Jafar Al Mansour St'));
  assert.ok(BRAND.address.includes('Ghirnatah, Riyadh 14232'));
  assert.equal(BRAND.plusCode, 'QPVX+J5 Ghirnatah, Riyadh Saudi Arabia');
  assert.equal(BRAND.phone, '+966 58 284 0145');
  assert.equal(BRAND.currency, 'SAR');
  assert.equal(BRAND.currencySymbol, 'SAR ');
  assert.equal(BRAND.openingHours.start, '10:00');
  assert.equal(BRAND.openingHours.end, '23:30');
  assert.equal(BRAND.reminders.timezone, 'Asia/Riyadh');

  const barberNames = BRAND.staff.map((s) => s.name);
  assert.deepEqual(barberNames, ['Fahad Al-Qahtani', 'Bilal Ahmed', 'Usman Raza']);

  // Realistic Riyadh SAR pricing & deposit calculation
  const skinFade = BRAND.services.find((s) => s.id === 'svc-fade');
  assert.ok(skinFade);
  assert.equal(skinFade.price, 65);
  assert.equal(calculateDeposit(skinFade.price, BRAND.depositPercentage), 16);
});

test('Smartcuts SC- prefixes work across QR check-in, gift cards, referrals, and SAR loyalty calculations', () => {
  assert.equal(parseCheckInQrPayload('SC-CHECKIN:SC-4012'), 'SC-4012');
  assert.equal(parseCheckInQrPayload('CB-CHECKIN:CB-2041'), 'CB-2041');

  const scGiftCode = generateGiftCardCode('SC');
  assert.match(scGiftCode, /^SC-GIFT-\d{4}$/);

  const refPromo = evaluatePromoOrReferral(
    'SC-REF-2211',
    95,
    '2026-11-18',
    [],
    undefined,
    BRAND.loyalty.referralRewardNgn
  );
  assert.equal(refPromo.valid, true);
  assert.equal(refPromo.isReferral, true);
  assert.equal(refPromo.discountAmount, 25);

  // SAR loyalty: 100 pts per SAR 1,000 -> 160 SAR session earns 16 pts; 200 pts -> SAR 20 off
  assert.equal(calculateBookingPointsEarned(160, BRAND.loyalty), 16);
  const redemption = calculateLoyaltyRedemption(200, 250, 95, BRAND.loyalty);
  assert.equal(redemption.pointsToRedeem, 200);
  assert.equal(redemption.discountAmount, 20);

  // Asia/Riyadh timezone wall-clock (UTC+3) -> 2026-11-16 14:00 Riyadh == 2026-11-16T11:00:00.000Z
  const riyadhUtcMs = zonedDateTimeToUtcMs('2026-11-16', '14:00', 'Asia/Riyadh');
  assert.equal(riyadhUtcMs, Date.parse('2026-11-16T11:00:00.000Z'));

  const alertMsg = buildOwnerAlertMessage('refund_requested', {
    customerName: 'Abdullah Al-Harbi',
    serviceName: 'Precision Skin Fade',
    barberName: 'Fahad Al-Qahtani',
    date: '2026-11-16',
    time: '14:00',
    code: 'SC-4012',
    depositAmount: 25,
  });
  assert.ok(alertMsg.includes('SAR 25'));
});



