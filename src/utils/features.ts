import type { FeatureFlags, FeatureKey, ShopSettings } from '../types';

export interface FeatureDescriptor {
  key: FeatureKey;
  title: string;
  category: 'Booking Upgrades' | 'Loyalty & Growth' | 'Chair & Client Care';
  description: string;
  pausedNote: string;
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  vipPricing: true,
  homeService: true,
  serviceAddOns: true,
  lookbookGallery: true,
  loyaltyPoints: true,
  referralProgram: true,
  promoCodes: true,
  barberChat: true,
  liveChairQueue: true,
  barberTipping: true,
  postCutReviews: true,
  giftCards: true,
  calendarAndCycle: true,
  whatsappCloudReminders: false,
};

export const ESSENTIAL_ONLY_FLAGS: FeatureFlags = {
  vipPricing: false,
  homeService: false,
  serviceAddOns: false,
  lookbookGallery: false,
  loyaltyPoints: false,
  referralProgram: false,
  promoCodes: false,
  barberChat: false,
  liveChairQueue: false,
  barberTipping: false,
  postCutReviews: false,
  giftCards: false,
  calendarAndCycle: false,
  whatsappCloudReminders: false,
};

export const FEATURE_CATALOG: FeatureDescriptor[] = [
  {
    key: 'vipPricing',
    title: 'VIP Lounge Pricing & Exclusive Cuts',
    category: 'Booking Upgrades',
    description: 'Let clients switch between Standard and VIP Lounge rates or book VIP-only executive cuts.',
    pausedNote: 'Shows only Standard pricing across the booking menu.',
  },
  {
    key: 'homeService',
    title: 'Home Service (Mobile Barber)',
    category: 'Booking Upgrades',
    description: 'Let clients request a barber at their home or office with automatic call-out fee.',
    pausedNote: 'Booking is restricted to In-Shop appointments only.',
  },
  {
    key: 'serviceAddOns',
    title: 'Optional Service Add-Ons',
    category: 'Booking Upgrades',
    description: 'Offer beard trims, charcoal shampoo, hot towels, and masks that update total & duration live.',
    pausedNote: 'Clients go straight from service selection to barber & time.',
  },
  {
    key: 'lookbookGallery',
    title: 'Style Lookbook Gallery',
    category: 'Booking Upgrades',
    description: 'Display visual fade/cut inspiration cards that pre-fill the matching service and barber.',
    pausedNote: 'Hides the Style Lookbook gallery from the booking screen.',
  },
  {
    key: 'loyaltyPoints',
    title: 'Loyalty Points & Rewards',
    category: 'Loyalty & Growth',
    description: 'Award points on bookings and let members redeem points for discounts at checkout.',
    pausedNote: 'Hides points earning, member wallet points, and checkout redemption.',
  },
  {
    key: 'referralProgram',
    title: 'Friend Referral Links & Credits',
    category: 'Loyalty & Growth',
    description: 'Give each member a unique invite link to earn credits when friends book.',
    pausedNote: 'Hides referral sharing links and friend credit discounts.',
  },
  {
    key: 'promoCodes',
    title: 'Promo & Off-Peak Codes',
    category: 'Loyalty & Growth',
    description: 'Allow percentage discount codes (like FIRSTCUT or MIDWEEK20) at checkout.',
    pausedNote: 'Hides the promo code box during checkout.',
  },
  {
    key: 'giftCards',
    title: 'Digital Gift Cards & Cut Vouchers',
    category: 'Loyalty & Growth',
    description: 'Issue and redeem prepaid SC-GIFT-* voucher balances that carry over remaining credit.',
    pausedNote: 'Hides gift voucher purchase and voucher redemption at checkout.',
  },
  {
    key: 'liveChairQueue',
    title: 'Live Chair Queue & Walk-In Waitlist',
    category: 'Chair & Client Care',
    description: 'Show real-time shop wait time and let walk-in clients join the live queue ticket board.',
    pausedNote: 'Disables the live wait-time ticker and walk-in queue signup.',
  },
  {
    key: 'barberTipping',
    title: 'Barber Appreciation Tipping',
    category: 'Chair & Client Care',
    description: 'Let clients add an optional 100% barber tip during checkout or after a completed cut.',
    pausedNote: 'Hides tipping options at checkout and in Manage Booking.',
  },
  {
    key: 'postCutReviews',
    title: 'Post-Cut Star Ratings & Reviews',
    category: 'Chair & Client Care',
    description: 'Let clients rate completed cuts 1–5 stars and display verified reviews on the booking page.',
    pausedNote: 'Hides the post-cut rating prompt and custom submitted reviews.',
  },
  {
    key: 'barberChat',
    title: 'In-App Barber Chat',
    category: 'Chair & Client Care',
    description: 'Enable direct real-time chat between clients and barbers inside Manage Booking & Dashboard.',
    pausedNote: 'Hides the Chat with Barber drawer for clients and staff.',
  },
  {
    key: 'calendarAndCycle',
    title: 'Calendar Sync (.ics) & Re-Cut Cycle',
    category: 'Chair & Client Care',
    description: 'Provide 1-tap .ics calendar downloads and a 2/3/4-week next-cut reminder planner.',
    pausedNote: 'Hides the Add to Calendar download and fresh-cut cycle planner.',
  },
  {
    key: 'whatsappCloudReminders',
    title: 'Official WhatsApp Cloud API Reminders',
    category: 'Chair & Client Care',
    description: 'Enable approved WhatsApp utility template reminders (30m & 24h before appointment) alongside Web Push & Email.',
    pausedNote: 'WhatsApp automated reminders are paused (off by default); customers receive Web Push or Email reminders.',
  },
];

export function resolveFeatureFlags(settings?: ShopSettings | null): FeatureFlags {
  const raw = settings?.featureFlags || {};
  const homeEnabled =
    typeof raw.homeService === 'boolean'
      ? raw.homeService
      : settings?.homeServiceEnabled ?? DEFAULT_FEATURE_FLAGS.homeService;

  return {
    ...DEFAULT_FEATURE_FLAGS,
    ...raw,
    homeService: homeEnabled,
  };
}
