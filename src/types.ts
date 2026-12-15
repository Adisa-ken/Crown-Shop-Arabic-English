export type BookingStatus = 'confirmed' | 'completed' | 'no-show' | 'cancelled';
export type ServiceTier = 'standard' | 'vip';
export type BookingLocation = 'shop' | 'home';

export type FeatureKey =
  | 'vipPricing'
  | 'homeService'
  | 'serviceAddOns'
  | 'lookbookGallery'
  | 'loyaltyPoints'
  | 'referralProgram'
  | 'promoCodes'
  | 'barberChat'
  | 'liveChairQueue'
  | 'barberTipping'
  | 'postCutReviews'
  | 'giftCards'
  | 'calendarAndCycle'
  | 'whatsappCloudReminders';

export type FeatureFlags = Record<FeatureKey, boolean>;

export interface Service {
  id: string;
  name: string;
  description: string;
  price: number;
  vipPrice?: number;
  isVipOnly?: boolean;
  durationMinutes: number;
  imageUrl?: string;
}

export interface StyleGalleryItem {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  linkedServiceId?: string;
  createdAt: string;
}

export interface ServiceAddon {
  id: string;
  name: string;
  description?: string;
  price: number;
  durationMinutes: number;
}

export interface BarberPortfolioItem {
  id: string;
  imageUrl: string;
  caption?: string;
  styleTag?: string;
  addedAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  specialty: string;
  imageUrl?: string;
  offDays?: number[]; // 0 = Sunday .. 6 = Saturday
  shiftStart?: string; // "HH:MM"
  shiftEnd?: string;   // "HH:MM"
  portfolio?: BarberPortfolioItem[];
}

export interface PromoCode {
  code: string;
  discountPercent: number;
  description: string;
  active: boolean;
  weekdaysOnly?: boolean; // Mon-Thu off-peak promo
}

export interface GiftCard {
  code: string;
  initialBalance: number;
  remainingBalance: number;
  recipientName: string;
  senderName: string;
  note?: string;
  active: boolean;
  createdAt: string;
}

export type QueueStatus = 'waiting' | 'in-chair' | 'completed' | 'cancelled';

export interface QueueEntry {
  id: string;
  ticketCode: string;
  customerName: string;
  customerPhone: string;
  serviceId: string;
  serviceName: string;
  barberId: string;
  barberName: string;
  status: QueueStatus;
  estimatedMinutes: number;
  memberId?: string;
  joinedAt: string;
}

export type WaitlistStatus = 'waiting' | 'notified' | 'booked' | 'expired';
export type WaitlistTimeWindow = 'any' | 'morning' | 'afternoon' | 'evening';

export interface WaitlistEntry {
  id: string;
  serviceId: string;
  serviceName: string;
  durationMinutes: number;
  barberId: string;
  barberName: string;
  date: string; // YYYY-MM-DD
  preferredTimeWindow: WaitlistTimeWindow;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  notifyChannel: 'App' | 'Email' | 'WhatsApp' | 'SMS';
  notifyMe?: boolean;
  marketingEmailOptIn?: boolean;
  status: WaitlistStatus;
  notifiedSlot?: string;
  notifiedAt?: string;
  notificationMessage?: string;
  memberId?: string;
  createdAt: string;
}

export interface CustomerCutNote {
  clientKey: string;
  customerName: string;
  customerPhone: string;
  formula: string;
  updatedAt: string;
}

export interface OpeningHours {
  start: string; // "09:00"
  end: string;   // "20:00"
  slotIntervalMinutes: number;
}

export interface LoyaltyConfig {
  pointsPer1000Ngn: number;
  nairaPer100Points: number;
  minRedeemPoints: number;
  referralRewardNgn: number;
}

export interface Booking {
  id: string;
  code: string;
  serviceId: string;
  serviceName: string;
  servicePrice: number;
  serviceTier?: ServiceTier;
  bookingLocation?: BookingLocation;
  homeAddress?: string;
  homeLandmark?: string;
  homeServiceFee?: number;
  styleReference?: string;
  addOns?: ServiceAddon[];
  addOnsTotal?: number;
  durationMinutes: number;
  barberId: string;
  barberName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerNotes?: string;
  depositAmount: number;
  paystackRef: string;
  status: BookingStatus;
  checkedInAt?: string;
  promoCode?: string;
  discountAmount?: number;
  memberId?: string;
  referralCodeUsed?: string;
  referralCreditUsed?: number;
  pointsEarned?: number;
  pointsRedeemed?: number;
  loyaltyDiscountAmount?: number;
  giftCardCodeUsed?: string;
  giftCardAmountUsed?: number;
  tipAmount?: number;
  rating?: number;
  reviewText?: string;
  reviewedAt?: string;
  recutCycleDays?: number;
  refundStatus?: 'none' | 'requested' | 'refunded' | 'rejected';
  refundReason?: string;
  refundBankDetails?: string;
  refundRequestedAt?: string;
  refundResolvedAt?: string;
  refundAdminNote?: string;
  paymentMethodUsed?: 'paystack' | 'arrival' | 'bank_transfer';
  reminderChannels?: {
    push: boolean;
    email: boolean;
    whatsapp: boolean;
  };
  customerPushToken?: string;
  reminder30Sent?: boolean;
  reminder30SentAt?: string;
  reminder24Sent?: boolean;
  reminder24SentAt?: string;
  archivedAt?: string;
  anonymizedAt?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  bookingId: string;
  sender: 'customer' | 'barber';
  senderName: string;
  text: string;
  createdAt: string;
  readAt?: string;
}

export interface ReminderLog {
  id: string;
  bookingId: string;
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  type: '24h_before' | '2h_before' | 'thank_you' | 'waitlist_open' | 'recut_nudge';
  channel: 'WhatsApp' | 'SMS' | 'Email' | 'In-App';
  message: string;
  scheduledFor: string;
  sent: boolean;
  sentAt?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  barberName?: string;
  serviceName?: string;
}

export interface ReminderTemplates {
  before30m?: string;
  before24h: string;
  before2h: string;
  thankYou: string;
}

export interface ReminderAutomationConfig {
  channel: 'WhatsApp' | 'SMS' | 'Email';
  timezone?: string;
  send30mBefore?: boolean;
  shortLeadMinutes?: number;
  send24hBefore: boolean;
  longLeadHours?: number;
  send2hBefore: boolean;
  sendThankYouAfter: boolean;
  autoSkipCancelled: boolean;
  autoNotifyWaitlist: boolean;
  noShowRiskAlerts: boolean;
  whatsappTemplateName?: string;
  ownerAlertsEnabled?: boolean;
  alertOnNewBooking?: boolean;
  alertOnCancellation?: boolean;
  alertOnRefundRequest?: boolean;
  ownerAlertEmail?: string;
}

export type NotificationEventType =
  | 'new_booking'
  | 'booking_completed'
  | 'booking_no_show'
  | 'booking_cancelled'
  | 'booking_rescheduled'
  | 'booking_checked_in'
  | 'refund_requested'
  | 'refund_approved'
  | 'refund_rejected'
  | 'chat_message'
  | 'queue_joined'
  | 'queue_called'
  | 'queue_completed'
  | 'queue_cancelled'
  | 'waitlist_joined'
  | 'waitlist_notified'
  | 'waitlist_booked'
  | 'waitlist_expired'
  | 'review_submitted'
  | 'tip_added'
  | 'notes_updated'
  | 'recut_cycle_updated'
  | 'gift_card_issued'
  | 'settings_updated'
  | 'reminder_30m'
  | 'reminder_24h'
  | 'test_notification';

export interface NotificationLogEntry {
  id: string;
  eventType: NotificationEventType;
  channel: 'Push' | 'Email' | 'WhatsApp' | 'SMS' | 'In-App';
  recipientType: 'owner' | 'customer';
  recipientLabel: string;
  title?: string;
  bookingId?: string;
  bookingCode?: string;
  customerId?: string;
  customerEmail?: string;
  customerPhone?: string;
  actorRole?: 'owner' | 'customer' | 'system';
  message: string;
  status: 'sent' | 'retried_sent' | 'error' | 'skipped' | 'simulated';
  error?: string;
  retried?: boolean;
  readAt?: string;
  soundPlayed?: boolean;
  vibrated?: boolean;
  vibrationPattern?: number[];
  createdAt: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  active?: boolean;
}

export interface PaymentMethodsConfig {
  paystack: boolean;
  payOnArrival: boolean;
  bankTransfer: boolean;
  bankAccountDetails?: string;
}

export interface ShopConnectLinks {
  instagramUrl?: string;
  tiktokUrl?: string;
  googleBusinessUrl?: string;
  websiteUrl?: string;
  whatsappNumber?: string;
  phoneNumber?: string;
}

export interface CustomerMarketingContact {
  key: string;
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  totalBookings: number;
  completedBookings: number;
  totalSpent: number;
  lastVisitDate: string;
  lastServiceName: string;
  isVipClient: boolean;
}

export interface EmailCampaign {
  id: string;
  subject: string;
  body: string;
  segment: 'all' | 'repeat' | 'vip' | 'recent';
  recipientEmails: string[];
  recipientCount: number;
  sentAt: string;
}

export interface HolidayDate {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  recurringYearly: boolean;
}

export interface SoundNotificationConfig {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  completeBookingSoundAndVibrate: boolean;
  pwaBarEnabled: boolean;
}

export interface TesterPasscode {
  id: string;
  label: string;
  codeHint: string;
  codeHash: string;
  salt: string;
  active: boolean;
  createdAt: string;
  expiresAt?: string;
  lastUsedAt?: string;
  revokedAt?: string;
}

export interface OwnerSessionInfo {
  role: 'owner' | 'tester';
  passcodeId?: string;
  label?: string;
  authenticatedAt: string;
}

export interface ShopSettings {
  services: Service[];
  addOns?: ServiceAddon[];
  staff: StaffMember[];
  styleGallery?: StyleGalleryItem[];
  openingHours: OpeningHours;
  closedDays: number[];
  blockedDates: string[]; // YYYY-MM-DD
  holidayDates?: HolidayDate[];
  depositEnabled?: boolean;
  depositType?: 'percentage' | 'fixed';
  depositPercentage: number;
  depositFixedAmount?: number;
  allowPayOnArrival?: boolean;
  paymentMethods?: PaymentMethodsConfig;
  homeServiceEnabled?: boolean;
  homeServiceFee?: number;
  homeServiceZones?: string;
  loyaltyConfig?: LoyaltyConfig;
  featureFlags?: Partial<FeatureFlags>;
  giftCards?: GiftCard[];
  faqs?: FaqItem[];
  emailCampaigns?: EmailCampaign[];
  connectLinks?: ShopConnectLinks;
  accentColor?: string;
  ownerPin?: string;
  adminEmails?: string[];
  testerPasscodes?: TesterPasscode[];
  reminderTemplates?: ReminderTemplates;
  reminderConfig?: ReminderAutomationConfig;
  soundNotificationConfig?: SoundNotificationConfig;
  promoCodes?: PromoCode[];
  customerNotes?: Record<string, CustomerCutNote>;
  monthlySummaries?: Record<string, MonthlyArchiveSummary>;
  activeSoftReset?: {
    id: string;
    resetAt: string;
    recoverUntil: string;
    scopes: SoftDeleteScopeKey[];
    actorEmail: string;
  } | null;
}

export interface MonthlyBarberSummary {
  barberId: string;
  barberName: string;
  totalBookings: number;
  completedCuts: number;
  revenue: number;
  tips: number;
}

export interface MonthlyArchiveSummary {
  month: string; // YYYY-MM
  totalBookings: number;
  completedCount: number;
  noShowCount: number;
  cancelledCount: number;
  completedRevenue: number;
  retainedDeposits: number;
  tipsTotal: number;
  archivedCount: number;
  byBarber?: Record<string, MonthlyBarberSummary>;
  archivedAt: string;
}

export type SoftDeleteScopeKey = 'bookings' | 'customers' | 'loyalty' | 'promos';

export interface SoftDeleteRecoveryRecord {
  id: string;
  createdAt: string;
  recoverUntil: string;
  actorEmail: string;
  scopes: SoftDeleteScopeKey[];
  counts: {
    bookings: number;
    members: number;
    waitlist: number;
    queue: number;
    reminders: number;
    messages: number;
    promos: number;
    customerNotes: number;
    giftCards: number;
  };
  bookingsSnapshot?: Booking[];
  membersSnapshot?: MemberProfile[];
  waitlistSnapshot?: WaitlistEntry[];
  queueSnapshot?: QueueEntry[];
  remindersSnapshot?: ReminderLog[];
  messagesSnapshot?: ChatMessage[];
  promoCodesSnapshot?: PromoCode[];
  customerNotesSnapshot?: Record<string, CustomerCutNote>;
  giftCardsSnapshot?: GiftCard[];
}

export type ActivityActionType =
  | 'refresh_app_data'
  | 'archive_old_bookings'
  | 'anonymize_customer'
  | 'soft_reset_account'
  | 'restore_account_data'
  | 'purge_expired_backup';

export interface ActivityLogEntry {
  id: string;
  actorEmail: string;
  actorRole: 'owner' | 'system';
  action: ActivityActionType;
  summary: string;
  affectedCount: number;
  status: 'success' | 'partial' | 'error';
  error?: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface MemberProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  preferredBarberId: string;
  referredByCode?: string;
  createdAt: string;
}
