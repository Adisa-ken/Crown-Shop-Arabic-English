import { useEffect, useState, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  BellRing,
  Building2,
  Calendar,
  CalendarX,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Crown,
  Download,
  Gift,
  Heart,
  Home,
  Link2,
  MapPin,
  QrCode,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Star,
  Store,
  Tag,
  User,
  Users,
  Wallet,
  X,
  ZoomIn,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { BRAND } from '../brand';
import type {
  Booking,
  BookingLocation,
  GiftCard,
  MemberProfile,
  QueueEntry,
  Service,
  ServiceTier,
  ShopSettings,
  StyleGalleryItem,
  WaitlistEntry,
  WaitlistTimeWindow,
} from '../types';
import { BarberPortfolioCarousel } from './BarberPortfolioCarousel';
import { LookbookGallery } from './LookbookGallery';
import { TestimonialSlider } from './TestimonialSlider';
import { FAQ } from './FAQ';
import { QrCheckInScanner } from './QrCheckInScanner';
import {
  calculateBookingPointsEarned,
  calculateDeposit,
  calculateLoyaltyRedemption,
  DEFAULT_LOYALTY_CONFIG,
  evaluateGiftCard,
  evaluatePromoOrReferral,
  findAvailableBarber,
  findHolidayForDate,
  findNextOpenSlotForBarber,
  formatDurationSummary,
  generateBookingCode,
  generateBookingICSContent,
  generateGiftCardCode,
  generateQueueTicketCode,
  generateTimeSlots,
  getBarberRatingsMap,
  getExpectedEndTime,
  getLiveQueueSummary,
  getMemberLoyaltySummary,
  getNextRecommendedCutDate,
  getServicePricingBreakdown,
  isDateClosed,
  resolvePaymentMethods,
  resolveServiceVisualStyle,
  validateBookingDateAvailability,
} from '../utils/booking';
import { resolveFeatureFlags } from '../utils/features';
import {
  DEFAULT_SHOP_TIMEZONE,
  enablePushNotificationsOnDevice,
  loadSavedDevicePushToken,
} from '../utils/notifications';
import { useI18n } from '../i18n';
import {
  getSavedBookingIds,
  getSavedCustomerPhone,
  getSavedWaitlistIds,
  rememberBookingId,
  saveCustomerPhone,
} from '../utils/storage';

export interface BookingPresetSelection {
  id: number;
  service?: Service;
  barberId?: string;
  tier?: ServiceTier;
  styleTitle?: string;
  preferredLocation?: BookingLocation;
}

interface BookingFlowProps {
  settings: ShopSettings;
  bookings: Booking[];
  queueEntries?: QueueEntry[];
  waitlist?: WaitlistEntry[];
  currentMember?: MemberProfile | null;
  pendingReferralCode?: string;
  presetSelection?: BookingPresetSelection | null;
  onClearPendingReferral?: () => void;
  onCreateBooking: (booking: Booking) => void;
  onCheckInBooking?: (bookingId: string) => void;
  onJoinQueue?: (entry: QueueEntry) => void;
  onJoinWaitlist?: (entry: WaitlistEntry) => void;
  onClaimWaitlistSlot?: (waitlistId: string) => void;
  onIssueGiftCard?: (card: GiftCard) => void;
  onSetRecutCycle?: (bookingId: string, cycleDays: number) => void;
  onOpenManage: (code: string) => void;
  onOpenSignUp?: () => void;
}

type Step = 1 | 2 | 3 | 4 | 5 | 6;

export function BookingFlow({
  settings,
  bookings,
  queueEntries = [],
  waitlist = [],
  currentMember,
  pendingReferralCode = '',
  presetSelection = null,
  onClearPendingReferral,
  onCreateBooking,
  onCheckInBooking,
  onJoinQueue,
  onJoinWaitlist,
  onClaimWaitlistSlot,
  onIssueGiftCard,
  onSetRecutCycle,
  onOpenManage,
  onOpenSignUp,
}: BookingFlowProps) {
  const {
    isAr,
    tr,
    shopName,
    shopAddress,
    shopZones,
    localizeService,
    localizeAddon,
    localizeStaff,
    localizeStyle,
    localizeSlotLabel,
    localizeWeekdayShort,
    localizeMonthShort,
  } = useI18n();
  const formatDurationUi = (mins: number) =>
    isAr ? `${mins} دقيقة` : formatDurationSummary(mins);
  const featureFlags = useMemo(() => resolveFeatureFlags(settings), [settings]);
  const [step, setStep] = useState<Step>(1);
  const [exploreTab, setExploreTab] = useState<'lookbook' | 'reviews' | 'faq'>(() =>
    featureFlags.lookbookGallery ? 'lookbook' : 'reviews'
  );
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedTier, setSelectedTier] = useState<ServiceTier>('standard');
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [bookingLocation, setBookingLocation] = useState<BookingLocation>('shop');
  const [homeAddress, setHomeAddress] = useState<string>('');
  const [homeLandmark, setHomeLandmark] = useState<string>('');
  const [selectedStyleTitle, setSelectedStyleTitle] = useState<string>('');
  const [selectedBarberId, setSelectedBarberId] = useState<string>(
    () => currentMember?.preferredBarberId || 'any'
  );
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [customerName, setCustomerName] = useState(() => currentMember?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(
    () => currentMember?.phone || getSavedCustomerPhone()
  );
  const [customerEmail, setCustomerEmail] = useState(() => currentMember?.email || '');
  const [customerNotes, setCustomerNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'deposit' | 'arrival' | 'bank_transfer'>('deposit');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountAmount: number;
    label: string;
    isReferral?: boolean;
  } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [referralDismissed, setReferralDismissed] = useState(false);
  const [pointsToRedeemInput, setPointsToRedeemInput] = useState(0);
  const [applyReferralCredits, setApplyReferralCredits] = useState(false);
  const [giftCardInput, setGiftCardInput] = useState('');
  const [appliedGiftCardCode, setAppliedGiftCardCode] = useState<string>('');
  const [giftCardError, setGiftCardError] = useState<string | null>(null);
  const [tipAmount, setTipAmount] = useState<number>(0);
  const [customTipInput, setCustomTipInput] = useState<string>('');
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [queueServiceId, setQueueServiceId] = useState<string>(settings.services[0]?.id || '');
  const [queueBarberId, setQueueBarberId] = useState<string>('any');
  const [queueName, setQueueName] = useState(() => currentMember?.fullName || '');
  const [queuePhone, setQueuePhone] = useState(
    () => currentMember?.phone || getSavedCustomerPhone()
  );
  const [myQueueTicketCode, setMyQueueTicketCode] = useState<string>('');
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [giftRecipient, setGiftRecipient] = useState('');
  const [giftAmount, setGiftAmount] = useState(100);
  const [giftNote, setGiftNote] = useState('');
  const [issuedGiftCard, setIssuedGiftCard] = useState<GiftCard | null>(null);
  const [copiedGiftCode, setCopiedGiftCode] = useState(false);
  const [copiedConfirmReferral, setCopiedConfirmReferral] = useState<'link' | 'code' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const submittingBookingRef = useRef(false);
  const submittingQueueRef = useRef(false);
  const submittingWaitlistRef = useRef(false);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [showQrScanner, setShowQrScanner] = useState(false);

  // Service style preview & resilient fallback state
  const [previewService, setPreviewService] = useState<Service | null>(null);
  const [previewGalleryItem, setPreviewGalleryItem] = useState<StyleGalleryItem | null>(null);
  const [brokenServiceImgIds, setBrokenServiceImgIds] = useState<Record<string, boolean>>({});
  const [brokenBarberImgIds, setBrokenBarberImgIds] = useState<Record<string, boolean>>({});

  // Slot Waitlist state (when barber slots are fully booked or client wants automated alert)
  const [showWaitlistDrawer, setShowWaitlistDrawer] = useState(false);
  const [waitlistTimeWindow, setWaitlistTimeWindow] = useState<WaitlistTimeWindow>('any');
  const [waitlistNotifyMe, setWaitlistNotifyMe] = useState(true);
  const [waitlistName, setWaitlistName] = useState(() => currentMember?.fullName || '');
  const [waitlistPhone, setWaitlistPhone] = useState(
    () => currentMember?.phone || getSavedCustomerPhone()
  );
  const [waitlistEmail, setWaitlistEmail] = useState(() => currentMember?.email || '');
  const [waitlistMarketingOptIn, setWaitlistMarketingOptIn] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);
  const [waitlistConfirmed, setWaitlistConfirmed] = useState<WaitlistEntry | null>(null);

  // Customer reminder channel preferences at booking
  const [reminderPrefPush, setReminderPrefPush] = useState(true);
  const [reminderPrefEmail, setReminderPrefEmail] = useState(() => Boolean(currentMember?.email));
  const [reminderPrefWhatsapp, setReminderPrefWhatsapp] = useState(false);
  const [customerPushToken, setCustomerPushToken] = useState(() => loadSavedDevicePushToken());
  const [customerPushFeedback, setCustomerPushFeedback] = useState<string | null>(null);
  const [browserNotifStatus, setBrowserNotifStatus] = useState<
    'granted' | 'denied' | 'default' | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const loyaltyConfig = settings.loyaltyConfig ?? DEFAULT_LOYALTY_CONFIG;
  const loyalty = useMemo(
    () => getMemberLoyaltySummary(currentMember, bookings, loyaltyConfig, undefined, 'SC'),
    [currentMember, bookings, loyaltyConfig]
  );
  const queueSummary = useMemo(
    () => getLiveQueueSummary(queueEntries, settings.staff.length),
    [queueEntries, settings.staff.length]
  );
  const barberRatings = useMemo(() => getBarberRatingsMap(bookings), [bookings]);

  const notifiedWaitlistEntries = useMemo(() => {
    const savedWaitlistIds = getSavedWaitlistIds();
    const memberEmailLower = (currentMember?.email || '').trim().toLowerCase();
    const memberDigits = (currentMember?.phone || getSavedCustomerPhone())
      .replace(/\D/g, '')
      .slice(-10);
    return waitlist.filter((w) => {
      if (w.status !== 'notified' || !w.notifiedSlot) return false;
      if (savedWaitlistIds.includes(w.id)) return true;
      if (currentMember?.id && w.memberId === currentMember.id) return true;
      if (memberEmailLower && w.customerEmail && w.customerEmail.trim().toLowerCase() === memberEmailLower) {
        return true;
      }
      const wDigits = (w.customerPhone || '').replace(/\D/g, '').slice(-10);
      return memberDigits.length >= 7 && wDigits === memberDigits;
    });
  }, [waitlist, currentMember]);

  // Detect most recent non-cancelled booking for 1-tap "Rebook My Usual"
  const lastUsualBooking = useMemo(() => {
    const savedIds = getSavedBookingIds();
    const memberDigits = (currentMember?.phone || getSavedCustomerPhone())
      .replace(/\D/g, '')
      .slice(-10);
    const memberNameLower = (currentMember?.fullName || '').trim().toLowerCase();

    return (
      bookings.find((b) => {
        if (b.status === 'cancelled') return false;
        if (currentMember?.id && b.memberId === currentMember.id) return true;
        if (savedIds.includes(b.id)) return true;
        const bDigits = b.customerPhone.replace(/\D/g, '').slice(-10);
        if (memberDigits.length >= 7 && bDigits === memberDigits) return true;
        return Boolean(memberNameLower) && b.customerName.trim().toLowerCase() === memberNameLower;
      }) || null
    );
  }, [bookings, currentMember]);

  // Live next open chair for hero & barber selection
  const nextShopOpen = useMemo(
    () =>
      findNextOpenSlotForBarber(
        'any',
        settings.services[0]?.durationMinutes || 30,
        settings.openingHours,
        settings.closedDays,
        settings.blockedDates,
        settings.staff,
        bookings,
        undefined,
        settings.holidayDates
      ),
    [settings, bookings]
  );

  const barberNextSlots = useMemo(() => {
    const duration = selectedService?.durationMinutes || 30;
    const map: Record<string, string | null> = {
      any: findNextOpenSlotForBarber(
        'any',
        duration,
        settings.openingHours,
        settings.closedDays,
        settings.blockedDates,
        settings.staff,
        bookings,
        undefined,
        settings.holidayDates
      )?.label || null,
    };
    for (const member of settings.staff) {
      map[member.id] =
        findNextOpenSlotForBarber(
          member.id,
          duration,
          settings.openingHours,
          settings.closedDays,
          settings.blockedDates,
          settings.staff,
          bookings,
          undefined,
          settings.holidayDates
        )?.label || null;
    }
    return map;
  }, [selectedService, settings, bookings]);

  useEffect(() => {
    if (!currentMember) return;
    setCustomerName((prev) => prev || currentMember.fullName);
    setCustomerPhone((prev) => prev || currentMember.phone);
    setCustomerEmail((prev) => prev || currentMember.email || '');
    setWaitlistName((prev) => prev || currentMember.fullName);
    setWaitlistPhone((prev) => prev || currentMember.phone);
    setWaitlistEmail((prev) => prev || currentMember.email || '');
    if (currentMember.preferredBarberId) {
      setSelectedBarberId(currentMember.preferredBarberId);
    }
  }, [currentMember]);

  useEffect(() => {
    if (!presetSelection) return;
    setConfirmedBooking(null);
    if (presetSelection.service) {
      setSelectedService(presetSelection.service);
      setStep(2);
    }
    if (presetSelection.barberId) {
      setSelectedBarberId(presetSelection.barberId);
    }
    if (presetSelection.tier) {
      setSelectedTier(presetSelection.tier);
    }
    if (presetSelection.styleTitle !== undefined) {
      setSelectedStyleTitle(presetSelection.styleTitle);
    }
    if (presetSelection.preferredLocation) {
      setBookingLocation(presetSelection.preferredLocation);
    }
    setSelectedTime('');
  }, [presetSelection]);

  const upcomingDays = useMemo(() => {
    const days: {
      dateStr: string;
      dayName: string;
      dayNum: string;
      month: string;
      closed: boolean;
      holidayName: string | null;
    }[] = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${day}`;
      const holiday = findHolidayForDate(dateStr, settings.holidayDates);
      days.push({
        dateStr,
        dayName:
          i === 0
            ? localizeWeekdayShort('Today')
            : localizeWeekdayShort(d.toLocaleDateString('en-US', { weekday: 'short' })),
        dayNum: String(d.getDate()),
        month: localizeMonthShort(d.toLocaleDateString('en-US', { month: 'short' })),
        closed: isDateClosed(
          dateStr,
          settings.closedDays,
          settings.blockedDates,
          settings.holidayDates
        ),
        holidayName: holiday?.name || null,
      });
    }
    return days;
  }, [settings.closedDays, settings.blockedDates, settings.holidayDates, isAr]);

  useEffect(() => {
    const currentDay = upcomingDays.find((d) => d.dateStr === selectedDate);
    if (currentDay && currentDay.closed && !selectedTime) {
      const firstOpen = upcomingDays.find((d) => !d.closed);
      if (firstOpen) {
        setSelectedDate(firstOpen.dateStr);
      }
    }
  }, [upcomingDays, selectedDate, selectedTime]);

  const selectedDateAvailability = useMemo(
    () =>
      validateBookingDateAvailability(
        selectedDate,
        settings.closedDays,
        settings.blockedDates,
        settings.holidayDates
      ),
    [selectedDate, settings.closedDays, settings.blockedDates, settings.holidayDates]
  );

  const availableAddOns = useMemo(
    () => (featureFlags.serviceAddOns ? settings.addOns ?? BRAND.addOns : []),
    [featureFlags.serviceAddOns, settings.addOns]
  );

  const selectedAddOns = useMemo(
    () => availableAddOns.filter((a) => selectedAddonIds.includes(a.id)),
    [availableAddOns, selectedAddonIds]
  );

  const homeServiceEnabled =
    featureFlags.homeService && (settings.homeServiceEnabled ?? BRAND.homeService.enabled);
  const homeServiceFeeSetting = settings.homeServiceFee ?? BRAND.homeService.fee;
  const homeServiceZones = isAr ? shopZones : settings.homeServiceZones ?? shopZones;
  const effectiveTierForPricing: ServiceTier = featureFlags.vipPricing ? selectedTier : 'standard';
  const effectiveLocationForPricing: BookingLocation = homeServiceEnabled ? bookingLocation : 'shop';

  const pricingBreakdown = useMemo(() => {
    if (!selectedService) {
      return {
        basePrice: 0,
        vipPrice: 0,
        homeFee: 0,
        addOnsTotal: 0,
        addOnsDuration: 0,
        subtotal: 0,
        isVipApplied: false,
      };
    }
    return getServicePricingBreakdown(
      selectedService,
      effectiveTierForPricing,
      effectiveLocationForPricing,
      homeServiceEnabled ? homeServiceFeeSetting : 0,
      selectedAddOns
    );
  }, [
    selectedService,
    effectiveTierForPricing,
    effectiveLocationForPricing,
    homeServiceEnabled,
    homeServiceFeeSetting,
    selectedAddOns,
  ]);

  const totalDurationMinutes =
    (selectedService?.durationMinutes || 30) + pricingBreakdown.addOnsDuration;

  const timeSlots = useMemo(() => {
    if (!selectedService) return [];
    return generateTimeSlots(
      selectedDate,
      totalDurationMinutes,
      selectedBarberId,
      settings.openingHours,
      settings.closedDays,
      settings.blockedDates,
      settings.staff,
      bookings,
      undefined,
      settings.holidayDates
    );
  }, [selectedService, totalDurationMinutes, selectedDate, selectedBarberId, settings, bookings]);

  const toggleAddon = (addonId: string) => {
    const nextIds = selectedAddonIds.includes(addonId)
      ? selectedAddonIds.filter((id) => id !== addonId)
      : [...selectedAddonIds, addonId];
    setSelectedAddonIds(nextIds);

    if (appliedPromo && selectedService) {
      const nextAddOns = availableAddOns.filter((a) => nextIds.includes(a.id));
      const nextPricing = getServicePricingBreakdown(
        selectedService,
        selectedTier,
        bookingLocation,
        homeServiceEnabled ? homeServiceFeeSetting : 0,
        nextAddOns
      );
      const reEvaluated = evaluatePromoOrReferral(
        appliedPromo.code,
        nextPricing.subtotal,
        selectedDate,
        settings.promoCodes,
        loyalty.referralCode,
        loyaltyConfig.referralRewardNgn
      );
      if (reEvaluated.valid && reEvaluated.code) {
        setAppliedPromo({
          code: reEvaluated.code,
          discountAmount: reEvaluated.discountAmount,
          label: reEvaluated.label || reEvaluated.code,
          isReferral: reEvaluated.isReferral,
        });
      }
    }
  };

  // Auto-apply pending referral link (?ref=CB-REF-XXXX) at checkout if valid
  useEffect(() => {
    if (
      !featureFlags.referralProgram ||
      !selectedService ||
      !pendingReferralCode ||
      appliedPromo ||
      referralDismissed ||
      pendingReferralCode.toUpperCase() === loyalty.referralCode.toUpperCase()
    ) {
      return;
    }
    const res = evaluatePromoOrReferral(
      pendingReferralCode,
      pricingBreakdown.subtotal,
      selectedDate,
      settings.promoCodes,
      loyalty.referralCode,
      loyaltyConfig.referralRewardNgn
    );
    if (res.valid && res.code) {
      setPromoInput(res.code);
      setAppliedPromo({
        code: res.code,
        discountAmount: res.discountAmount,
        label: res.label || 'Friend Referral Discount',
        isReferral: true,
      });
    }
  }, [
    featureFlags.referralProgram,
    selectedService,
    pendingReferralCode,
    appliedPromo,
    referralDismissed,
    loyalty.referralCode,
    pricingBreakdown.subtotal,
    selectedDate,
    settings.promoCodes,
    loyaltyConfig.referralRewardNgn,
  ]);

  const discountAmount = appliedPromo?.discountAmount || 0;
  const remainingAfterPromo = Math.max(0, pricingBreakdown.subtotal - discountAmount);
  const loyaltyRedemption = useMemo(
    () =>
      featureFlags.loyaltyPoints
        ? calculateLoyaltyRedemption(
            pointsToRedeemInput,
            loyalty.availablePoints,
            remainingAfterPromo,
            loyaltyConfig
          )
        : { pointsToRedeem: 0, discountAmount: 0, maxUsablePoints: 0 },
    [
      featureFlags.loyaltyPoints,
      pointsToRedeemInput,
      loyalty.availablePoints,
      remainingAfterPromo,
      loyaltyConfig,
    ]
  );
  const pointsRedeemed = loyaltyRedemption.pointsToRedeem;
  const loyaltyDiscountAmount = loyaltyRedemption.discountAmount;
  const remainingAfterLoyalty = Math.max(0, remainingAfterPromo - loyaltyDiscountAmount);
  const referralCreditUsed =
    featureFlags.referralProgram && applyReferralCredits
      ? Math.min(loyalty.availableReferralCredits, remainingAfterLoyalty)
      : 0;
  const remainingAfterReferral = Math.max(0, remainingAfterLoyalty - referralCreditUsed);
  const giftCardEval = useMemo(() => {
    if (!featureFlags.giftCards || !appliedGiftCardCode) {
      return { valid: false, appliedAmount: 0, card: undefined };
    }
    return evaluateGiftCard(appliedGiftCardCode, remainingAfterReferral, settings.giftCards || []);
  }, [featureFlags.giftCards, appliedGiftCardCode, remainingAfterReferral, settings.giftCards]);
  const giftCardAmountUsed = giftCardEval.valid ? giftCardEval.appliedAmount : 0;
  const finalServicePrice = selectedService
    ? Math.max(0, remainingAfterReferral - giftCardAmountUsed)
    : 0;
  const activeTipAmount = featureFlags.barberTipping ? Math.max(0, Math.round(tipAmount)) : 0;
  const depositEnabled = settings.depositEnabled ?? true;
  const depositType = settings.depositType ?? 'percentage';
  const depositFixedAmount = settings.depositFixedAmount ?? 20;
  const depositAmount = selectedService
    ? calculateDeposit(finalServicePrice, settings.depositPercentage, {
        enabled: depositEnabled,
        type: depositType,
        fixedAmount: depositFixedAmount,
      })
    : 0;
  const isDepositRequired = depositEnabled && depositAmount > 0;
  const paymentMethodsConfig = resolvePaymentMethods(settings);
  const paystackChargeAmount = isDepositRequired
    ? depositAmount
    : finalServicePrice + activeTipAmount;

  const effectivePaymentMethod: 'deposit' | 'arrival' | 'bank_transfer' = (() => {
    if (isDepositRequired) {
      if (paymentMethod === 'deposit' && paymentMethodsConfig.paystack) return 'deposit';
      if (paymentMethod === 'bank_transfer' && paymentMethodsConfig.bankTransfer) {
        return 'bank_transfer';
      }
      if (paymentMethod === 'arrival' && paymentMethodsConfig.payOnArrival) return 'arrival';
      if (paymentMethodsConfig.paystack) return 'deposit';
      if (paymentMethodsConfig.bankTransfer) return 'bank_transfer';
      return 'arrival';
    }
    if (paymentMethod === 'bank_transfer' && paymentMethodsConfig.bankTransfer) {
      return 'bank_transfer';
    }
    if (paymentMethod === 'deposit' && paymentMethodsConfig.paystack) {
      return 'deposit';
    }
    return 'arrival';
  })();

  const estimatedPointsEarned =
    selectedService && featureFlags.loyaltyPoints
      ? calculateBookingPointsEarned(finalServicePrice, loyaltyConfig)
      : 0;

  const handleApplyPromo = () => {
    if (!selectedService) return;
    setPromoError(null);
    const trimmed = promoInput.trim().toUpperCase();
    const isReferralPrefix = /^(SC|CB)-REF-/i.test(trimmed);
    if (isReferralPrefix && !featureFlags.referralProgram) {
      setPromoError(tr('Referral codes are currently paused by the shop.', 'أكواد الإحالة متوقفة حالياً من قِبل الصالون.'));
      return;
    }
    if (!isReferralPrefix && !featureFlags.promoCodes) {
      setPromoError(tr('Promo codes are currently paused by the shop.', 'أكواد الخصم متوقفة حالياً من قِبل الصالون.'));
      return;
    }
    const res = evaluatePromoOrReferral(
      promoInput,
      pricingBreakdown.subtotal,
      selectedDate,
      settings.promoCodes,
      loyalty.referralCode,
      loyaltyConfig.referralRewardNgn
    );
    if (!res.valid || !res.code) {
      setPromoError(res.error || tr('Invalid promo code.', 'كود الخصم غير صالح.'));
      return;
    }
    setAppliedPromo({
      code: res.code,
      discountAmount: res.discountAmount,
      label: res.label || res.code,
      isReferral: res.isReferral,
    });
  };

  const handleApplyGiftCard = () => {
    setGiftCardError(null);
    const res = evaluateGiftCard(
      giftCardInput,
      remainingAfterReferral,
      settings.giftCards || []
    );
    if (!res.valid || !res.card) {
      setGiftCardError(res.error || tr('Invalid gift card code.', 'رمز بطاقة الهدية غير صالح.'));
      return;
    }
    setAppliedGiftCardCode(res.card.code);
  };

  const handlePaystackCheckout = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submittingBookingRef.current || isPaying) return;
    setFormError(null);

    if (!customerName.trim() || customerName.trim().length < 2) {
      setFormError(tr('Please enter your full name.', 'يرجى إدخال اسمك الكامل.'));
      setStep(4);
      return;
    }
    if (!customerPhone.trim() || customerPhone.trim().length < 7) {
      setFormError(tr('Please enter a valid phone number for reminders.', 'يرجى إدخال رقم جوال صحيح للتنبيهات.'));
      setStep(4);
      return;
    }
    if (bookingLocation === 'home' && homeAddress.trim().length < 6) {
      setFormError(tr('Please enter your street address for the Home Service visit.', 'يرجى إدخال عنوانك التفصيلي للزيارة المنزلية.'));
      setStep(4);
      return;
    }
    if (reminderPrefEmail && (!customerEmail.trim() || !customerEmail.includes('@'))) {
      setFormError(tr('Please enter a valid email address for Email reminders, or uncheck Email.', 'يرجى إدخال بريد إلكتروني صحيح أو إلغاء تحديد تنبيهات البريد.'));
      setStep(4);
      return;
    }
    if (!selectedDateAvailability.bookable) {
      setFormError(
        selectedDateAvailability.reason ||
          tr(`Bookings cannot be finalized on ${selectedDate}. Please choose another date.`, `لا يمكن إتمام الحجز في ${selectedDate}. يرجى اختيار تاريخ آخر.`)
      );
      setSelectedTime('');
      setStep(3);
      return;
    }
    if (!selectedService || !selectedTime) {
      setFormError(tr('Please select a service and time slot.', 'يرجى اختيار الخدمة والوقت.'));
      setStep(1);
      return;
    }

    // Re-check availability right before payment to prevent double bookings
    const assignedBarber = findAvailableBarber(
      selectedBarberId,
      selectedDate,
      selectedTime,
      totalDurationMinutes,
      settings.staff,
      bookings
    );

    if (!assignedBarber) {
      setFormError(tr('Sorry, that slot was just booked. Please pick another time.', 'عذراً، تم حجز هذا الموعد للتو. يرجى اختيار وقت آخر.'));
      setStep(3);
      return;
    }

    submittingBookingRef.current = true;
    setIsPaying(true);

    const completeBooking = (paystackRef: string) => {
      const code = generateBookingCode('SC');

      const effectiveTier: ServiceTier = pricingBreakdown.isVipApplied ? 'vip' : 'standard';
      const newBooking: Booking = {
        id: `bk-${Date.now()}`,
        code,
        serviceId: selectedService.id,
        serviceName: selectedService.name,
        servicePrice: pricingBreakdown.subtotal,
        serviceTier: effectiveTier,
        bookingLocation: effectiveLocationForPricing,
        ...(effectiveLocationForPricing === 'home'
          ? {
              homeAddress: homeAddress.trim(),
              homeServiceFee: pricingBreakdown.homeFee,
              ...(homeLandmark.trim() ? { homeLandmark: homeLandmark.trim() } : {}),
            }
          : {}),
        ...(selectedStyleTitle ? { styleReference: selectedStyleTitle } : {}),
        ...(selectedAddOns.length > 0
          ? { addOns: selectedAddOns, addOnsTotal: pricingBreakdown.addOnsTotal }
          : {}),
        durationMinutes: totalDurationMinutes,
        barberId: assignedBarber.id,
        barberName: assignedBarber.name,
        date: selectedDate,
        time: selectedTime,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        ...(customerEmail.trim() ? { customerEmail: customerEmail.trim().toLowerCase() } : {}),
        ...(customerNotes.trim() ? { customerNotes: customerNotes.trim() } : {}),
        depositAmount: paystackChargeAmount,
        paystackRef,
        paymentMethodUsed: 'paystack',
        status: 'confirmed',
        ...(appliedPromo ? { promoCode: appliedPromo.code, discountAmount } : {}),
        ...(appliedPromo?.isReferral ? { referralCodeUsed: appliedPromo.code } : {}),
        ...(referralCreditUsed > 0 ? { referralCreditUsed } : {}),
        ...(estimatedPointsEarned > 0 ? { pointsEarned: estimatedPointsEarned } : {}),
        ...(pointsRedeemed > 0 ? { pointsRedeemed, loyaltyDiscountAmount } : {}),
        ...(giftCardAmountUsed > 0 && appliedGiftCardCode
          ? { giftCardCodeUsed: appliedGiftCardCode, giftCardAmountUsed }
          : {}),
        ...(activeTipAmount > 0 ? { tipAmount: activeTipAmount } : {}),
        ...(currentMember?.id ? { memberId: currentMember.id } : {}),
        reminderChannels: {
          push: reminderPrefPush,
          email: Boolean(reminderPrefEmail && customerEmail.trim()),
          whatsapp: Boolean(featureFlags.whatsappCloudReminders && reminderPrefWhatsapp),
        },
        ...(reminderPrefPush && customerPushToken ? { customerPushToken } : {}),
        reminder30Sent: false,
        reminder24Sent: false,
        createdAt: new Date().toISOString(),
      };

      onCreateBooking(newBooking);
      if (appliedPromo?.isReferral && pendingReferralCode) {
        onClearPendingReferral?.();
      }
      rememberBookingId(newBooking.id);
      saveCustomerPhone(newBooking.customerPhone);
      setConfirmedBooking(newBooking);
      setIsPaying(false);
      submittingBookingRef.current = false;
      setStep(6);
    };

    const paystackWin = window as unknown as {
      PaystackPop?: {
        setup: (opts: Record<string, unknown>) => { openIframe: () => void };
      };
    };

    const hasRealKey =
      BRAND.paystackPublicKey &&
      !BRAND.paystackPublicKey.includes('replace_with_owner_paystack_key');

    if (hasRealKey && paystackWin.PaystackPop) {
      const handler = paystackWin.PaystackPop.setup({
        key: BRAND.paystackPublicKey,
        email: `${customerPhone.replace(/\D/g, '') || 'customer'}@smartcuts.sa`,
        amount: paystackChargeAmount * 100,
        currency: BRAND.currency,
        ref: `PSK-${Date.now()}`,
        callback: (response: { reference: string }) => {
          completeBooking(response.reference);
        },
        onClose: () => {
          submittingBookingRef.current = false;
          setIsPaying(false);
        },
      });
      handler.openIframe();
      return;
    }

    // Fallback simulated checkout when placeholder key is used
    setTimeout(() => {
      completeBooking(`PSK-${Date.now().toString().slice(-6)}`);
    }, 650);
  };

  const handlePayOnArrivalCheckout = () => {
    if (submittingBookingRef.current || isPaying) return;
    setFormError(null);
    if (!customerName.trim() || customerName.trim().length < 2) {
      setFormError(tr('Please enter your full name.', 'يرجى إدخال اسمك الكامل.'));
      setStep(4);
      return;
    }
    if (!customerPhone.trim() || customerPhone.trim().length < 7) {
      setFormError(tr('Please enter a valid phone number for reminders.', 'يرجى إدخال رقم جوال صحيح للتنبيهات.'));
      setStep(4);
      return;
    }
    if (bookingLocation === 'home' && homeAddress.trim().length < 6) {
      setFormError(tr('Please enter your street address for the Home Service visit.', 'يرجى إدخال عنوانك التفصيلي للزيارة المنزلية.'));
      setStep(4);
      return;
    }
    if (reminderPrefEmail && (!customerEmail.trim() || !customerEmail.includes('@'))) {
      setFormError(tr('Please enter a valid email address for Email reminders, or uncheck Email.', 'يرجى إدخال بريد إلكتروني صحيح أو إلغاء تحديد تنبيهات البريد.'));
      setStep(4);
      return;
    }
    if (!selectedDateAvailability.bookable) {
      setFormError(
        selectedDateAvailability.reason ||
          tr(`Bookings cannot be finalized on ${selectedDate}. Please choose another date.`, `لا يمكن إتمام الحجز في ${selectedDate}. يرجى اختيار تاريخ آخر.`)
      );
      setSelectedTime('');
      setStep(3);
      return;
    }
    if (!selectedService || !selectedTime) {
      setFormError(tr('Please select a service and time slot.', 'يرجى اختيار الخدمة والوقت.'));
      setStep(1);
      return;
    }

    const assignedBarber = findAvailableBarber(
      selectedBarberId,
      selectedDate,
      selectedTime,
      totalDurationMinutes,
      settings.staff,
      bookings
    );

    if (!assignedBarber) {
      setFormError(tr('Sorry, that slot was just booked. Please pick another time.', 'عذراً، تم حجز هذا الموعد للتو. يرجى اختيار وقت آخر.'));
      setStep(3);
      return;
    }

    submittingBookingRef.current = true;
    setIsPaying(true);
    const code = generateBookingCode('SC');

    const effectiveTier: ServiceTier = pricingBreakdown.isVipApplied ? 'vip' : 'standard';
    const newBooking: Booking = {
      id: `bk-${Date.now()}`,
      code,
      serviceId: selectedService.id,
      serviceName: selectedService.name,
      servicePrice: pricingBreakdown.subtotal,
      serviceTier: effectiveTier,
      bookingLocation: effectiveLocationForPricing,
      ...(effectiveLocationForPricing === 'home'
        ? {
            homeAddress: homeAddress.trim(),
            homeServiceFee: pricingBreakdown.homeFee,
            ...(homeLandmark.trim() ? { homeLandmark: homeLandmark.trim() } : {}),
          }
        : {}),
      ...(selectedStyleTitle ? { styleReference: selectedStyleTitle } : {}),
      ...(selectedAddOns.length > 0
        ? { addOns: selectedAddOns, addOnsTotal: pricingBreakdown.addOnsTotal }
        : {}),
      durationMinutes: totalDurationMinutes,
      barberId: assignedBarber.id,
      barberName: assignedBarber.name,
      date: selectedDate,
      time: selectedTime,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      ...(customerEmail.trim() ? { customerEmail: customerEmail.trim().toLowerCase() } : {}),
      ...(customerNotes.trim() ? { customerNotes: customerNotes.trim() } : {}),
      depositAmount: effectivePaymentMethod === 'bank_transfer' && isDepositRequired ? depositAmount : 0,
      paystackRef: effectivePaymentMethod === 'bank_transfer' ? 'BANK-TRANSFER' : 'PAY-ON-ARRIVAL',
      paymentMethodUsed: effectivePaymentMethod === 'bank_transfer' ? 'bank_transfer' : 'arrival',
      status: 'confirmed',
      ...(appliedPromo ? { promoCode: appliedPromo.code, discountAmount } : {}),
      ...(appliedPromo?.isReferral ? { referralCodeUsed: appliedPromo.code } : {}),
      ...(referralCreditUsed > 0 ? { referralCreditUsed } : {}),
      ...(estimatedPointsEarned > 0 ? { pointsEarned: estimatedPointsEarned } : {}),
      ...(pointsRedeemed > 0 ? { pointsRedeemed, loyaltyDiscountAmount } : {}),
      ...(giftCardAmountUsed > 0 && appliedGiftCardCode
        ? { giftCardCodeUsed: appliedGiftCardCode, giftCardAmountUsed }
        : {}),
      ...(activeTipAmount > 0 ? { tipAmount: activeTipAmount } : {}),
      ...(currentMember?.id ? { memberId: currentMember.id } : {}),
      reminderChannels: {
        push: reminderPrefPush,
        email: Boolean(reminderPrefEmail && customerEmail.trim()),
        whatsapp: Boolean(featureFlags.whatsappCloudReminders && reminderPrefWhatsapp),
      },
      ...(reminderPrefPush && customerPushToken ? { customerPushToken } : {}),
      reminder30Sent: false,
      reminder24Sent: false,
      createdAt: new Date().toISOString(),
    };

    onCreateBooking(newBooking);
    if (appliedPromo?.isReferral && pendingReferralCode) {
      onClearPendingReferral?.();
    }
    rememberBookingId(newBooking.id);
    saveCustomerPhone(newBooking.customerPhone);
    setConfirmedBooking(newBooking);
    setIsPaying(false);
    submittingBookingRef.current = false;
    setStep(6);
  };

  const resetFlow = () => {
    setStep(1);
    setSelectedService(null);
    setSelectedTier('standard');
    setSelectedAddonIds([]);
    setBookingLocation('shop');
    setHomeAddress('');
    setHomeLandmark('');
    setSelectedStyleTitle('');
    setSelectedBarberId(currentMember?.preferredBarberId || 'any');
    setSelectedTime('');
    setCustomerName(currentMember?.fullName || '');
    setCustomerPhone(currentMember?.phone || getSavedCustomerPhone());
    setCustomerEmail(currentMember?.email || '');
    setCustomerNotes('');
    setPaymentMethod('deposit');
    setPromoInput('');
    setAppliedPromo(null);
    setPromoError(null);
    setPointsToRedeemInput(0);
    setApplyReferralCredits(false);
    setGiftCardInput('');
    setAppliedGiftCardCode('');
    setGiftCardError(null);
    setTipAmount(0);
    setCustomTipInput('');
    setConfirmedBooking(null);
    setIsPaying(false);
    submittingBookingRef.current = false;
    submittingQueueRef.current = false;
    submittingWaitlistRef.current = false;
    setFormError(null);
  };

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
      {/* Step Header & Progress Stepper (Steps 1-5) */}
      {step < 6 && (
        <div className="mb-5">
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <div>
              <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                {tr('Book your cut', 'احجز موعد حلاقتك')}
              </h1>
              {step === 1 && nextShopOpen && (
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span>{shopAddress}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {tr('Next open:', 'أقرب موعد متاح:')} {localizeSlotLabel(nextShopOpen.label)}
                  </span>
                  {onOpenSignUp && currentMember && featureFlags.loyaltyPoints && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={onOpenSignUp}
                        className="font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer tabular-nums"
                      >
                        {loyalty.availablePoints.toLocaleString()} {tr('pts', 'نقطة')}
                      </button>
                    </>
                  )}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onCheckInBooking && (
                <button
                  type="button"
                  data-testid="booking-qr-scanner-btn"
                  onClick={() => setShowQrScanner(true)}
                  className="min-h-[34px] px-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:border-amber-500 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <QrCode className="w-3.5 h-3.5 text-amber-600" />
                  <span>{tr('QR Check-In', 'تسجيل الوصول QR')}</span>
                </button>
              )}
              <span className="text-xs font-medium text-stone-500 dark:text-stone-400 whitespace-nowrap shrink-0 tabular-nums">
                {tr(`Step ${step} of 5`, `الخطوة ${step} من 5`)}
              </span>
            </div>
          </div>
          <div className="h-1.5 w-full bg-stone-200 dark:bg-stone-800 rounded-full overflow-hidden">
            <div
              className="h-full transition-all duration-300 rounded-full bg-amber-500"
              style={{
                width: `${(step / 5) * 100}%`,
                background: settings.accentColor || BRAND.colors.accent,
              }}
            />
          </div>
        </div>
      )}

      {/* Back Button */}
      {step > 1 && step < 6 && (
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setStep((s) => (s - 1) as Step);
          }}
          className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 min-h-[44px] px-2 -ms-2 rounded-lg cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          {tr('Back', 'رجوع')}
        </button>
      )}

      {/* Waitlist Opened Automated Alert Banner */}
      {step < 6 && notifiedWaitlistEntries.length > 0 && (
        <div className="mb-5 space-y-2">
          {notifiedWaitlistEntries.map((entry) => (
            <div
              key={entry.id}
              className="p-4 rounded-2xl bg-emerald-500/10 dark:bg-emerald-950/35 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0">
                  <BellRing className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    {tr('Waitlist Slot Opened For You', 'تم فتح موعد في قائمة الانتظار لك')}
                  </p>
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 mt-0.5">
                    {localizeService(entry.serviceId, entry.serviceName, '').name}{' '}
                    {tr('with', 'مع')}{' '}
                    {localizeStaff(entry.barberId, entry.barberName, '').name}{' '}
                    {tr('on', 'يوم')}{' '}
                    <span className="tabular-nums">
                      {entry.date} {tr('at', 'الساعة')} {entry.notifiedSlot}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const svc =
                    settings.services.find((s) => s.id === entry.serviceId) ||
                    settings.services[0];
                  if (svc) setSelectedService(svc);
                  setSelectedBarberId(entry.barberId || 'any');
                  setSelectedDate(entry.date);
                  const entryAvailability = validateBookingDateAvailability(
                    entry.date,
                    settings.closedDays,
                    settings.blockedDates,
                    settings.holidayDates
                  );
                  if (!entryAvailability.bookable) {
                    setSelectedTime('');
                    setFormError(entryAvailability.reason || null);
                    setStep(3);
                    return;
                  }
                  setSelectedTime(entry.notifiedSlot || '');
                  onClaimWaitlistSlot?.(entry.id);
                  setStep(4);
                }}
                className="min-h-[42px] px-4 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shrink-0 cursor-pointer whitespace-nowrap"
              >
                {tr(`Claim ${entry.notifiedSlot} Slot →`, `احجز موعد ${entry.notifiedSlot} ←`)}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* STEP 1: CHOOSE SERVICE */}
      {step === 1 && (
        <section aria-label={tr('Choose a service', 'اختر الخدمة')} className="space-y-5">
          {featureFlags.referralProgram &&
            pendingReferralCode &&
            pendingReferralCode.toUpperCase() !== loyalty.referralCode.toUpperCase() && (
              <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-800/70 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
                <div className="flex items-center gap-2 min-w-0">
                  <Gift className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="truncate">
                    {tr('Friend invite', 'دعوة صديق')} <strong className="font-mono" dir="ltr">{pendingReferralCode}</strong>{' '}
                    {tr('active —', 'مفعّلة — خصم')}{' '}
                    {BRAND.currencySymbol}
                    {loyaltyConfig.referralRewardNgn.toLocaleString()}{' '}
                    {tr('discount applies at checkout.', 'سيتم تطبيقه عند الدفع.')}
                  </span>
                </div>
              </div>
            )}

          {/* Live Chair Queue & Walk-In Waitlist Card */}
          {featureFlags.liveChairQueue && (
            <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141210] border border-stone-200/90 dark:border-stone-800/90 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
                    {tr('Live Shop Chair Queue', 'طابور الانتظار المباشر في الصالون')}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 tabular-nums">
                    {isAr
                      ? `${queueSummary.inChairCount} على الكرسي · ${queueSummary.waitingCount} في الانتظار · وقت الانتظار التقريبي ~${queueSummary.estimatedWaitMinutes} دقيقة`
                      : `${queueSummary.inChairCount} in chair · ${queueSummary.waitingCount} waiting · Est. walk-in wait ~${queueSummary.estimatedWaitMinutes} mins`}
                  </p>
                  {myQueueTicketCode && (
                    <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                      {tr('Your Walk-In Ticket:', 'تذكرة الدخول المباشر:')}{' '}
                      <span className="font-mono" dir="ltr">{myQueueTicketCode}</span>{' '}
                      {tr("(We'll call you next!)", '(سنناديك قريباً!)')}
                    </p>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {tr('Live', 'مباشر')}
                </span>
              </div>

              {onJoinQueue && (
                <button
                  type="button"
                  onClick={() => setShowQueueDrawer((prev) => !prev)}
                  className="w-full min-h-[46px] px-4 rounded-2xl text-sm font-bold text-stone-950 bg-amber-500 hover:bg-amber-400 transition-colors cursor-pointer shadow-xs"
                >
                  {showQueueDrawer
                    ? tr('Close Walk-In Form', 'إغلاق نموذج الحضور المباشر')
                    : tr('Join Express Walk-In Queue', 'انضم لطابور الحضور المباشر السريع')}
                </button>
              )}

              {showQueueDrawer && onJoinQueue && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (submittingQueueRef.current) return;
                    if (!queueName.trim() || !queuePhone.trim()) return;
                    const normalizedPhone = queuePhone.trim().replace(/\D/g, '').slice(-10);
                    const duplicateTicket = queueEntries.find(
                      (q) =>
                        (q.status === 'waiting' || q.status === 'in-chair') &&
                        q.customerPhone.replace(/\D/g, '').slice(-10) === normalizedPhone &&
                        normalizedPhone.length >= 7
                    );
                    if (duplicateTicket) {
                      setMyQueueTicketCode(duplicateTicket.ticketCode);
                      setShowQueueDrawer(false);
                      return;
                    }
                    submittingQueueRef.current = true;
                    const svc =
                      settings.services.find((s) => s.id === queueServiceId) || settings.services[0];
                    const barber =
                      queueBarberId === 'any'
                        ? null
                        : settings.staff.find((b) => b.id === queueBarberId);
                    const ticketCode = generateQueueTicketCode(queueEntries);
                    onJoinQueue({
                      id: `q-${Date.now()}`,
                      ticketCode,
                      customerName: queueName.trim(),
                      customerPhone: queuePhone.trim(),
                      serviceId: svc?.id || 'walk-in',
                      serviceName: svc?.name || 'Haircut',
                      barberId: barber?.id || 'any',
                      barberName: barber?.name || 'Any Available Barber',
                      status: 'waiting',
                      estimatedMinutes: svc?.durationMinutes || 30,
                      ...(currentMember?.id ? { memberId: currentMember.id } : {}),
                      joinedAt: new Date().toISOString(),
                    });
                    setMyQueueTicketCode(ticketCode);
                    setShowQueueDrawer(false);
                    setTimeout(() => {
                      submittingQueueRef.current = false;
                    }, 350);
                  }}
                  className="pt-3 border-t border-stone-100 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                >
                  <input
                    type="text"
                    required
                    placeholder={tr('Your full name', 'اسمك الكامل')}
                    value={queueName}
                    onChange={(e) => setQueueName(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    placeholder={tr('Phone number (+966 5...)', 'رقم الجوال (+966 5...)')}
                    value={queuePhone}
                    onChange={(e) => setQueuePhone(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-start"
                  />
                  <select
                    value={queueServiceId}
                    onChange={(e) => setQueueServiceId(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                  >
                    {settings.services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {localizeService(s.id, s.name, s.description).name} ({s.durationMinutes}{tr('m', ' د')})
                      </option>
                    ))}
                  </select>
                  <select
                    value={queueBarberId}
                    onChange={(e) => setQueueBarberId(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                  >
                    <option value="any">{tr('First Available Barber', 'أقرب حلاق متاح')}</option>
                    {settings.staff.map((b) => (
                      <option key={b.id} value={b.id}>
                        {localizeStaff(b.id, b.name, b.role).name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="sm:col-span-2 min-h-[42px] rounded-xl text-xs font-semibold text-white cursor-pointer"
                    style={{ background: settings.accentColor || BRAND.colors.accent }}
                  >
                    {tr('Get My Walk-In Queue Ticket', 'احصل على تذكرة الانتظار المباشر')}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* 1-Tap Rebook My Usual Shortcut */}
          {lastUsualBooking && (
            <div className="mb-4 p-4 rounded-2xl bg-white dark:bg-stone-900 border border-amber-500/30 dark:border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  {tr('Rebook your usual', 'إعادة حجز موعدك المعتاد')}
                </p>
                <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate mt-0.5">
                  {localizeService(lastUsualBooking.serviceId, lastUsualBooking.serviceName, '').name}{' '}
                  {tr('with', 'مع')}{' '}
                  {localizeStaff(lastUsualBooking.barberId, lastUsualBooking.barberName, '').name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const svc =
                    settings.services.find((s) => s.id === lastUsualBooking.serviceId) ||
                    settings.services[0];
                  if (!svc) return;
                  const barberExists = settings.staff.some(
                    (b) => b.id === lastUsualBooking.barberId
                  );
                  setSelectedService(svc);
                  setSelectedTier(
                    featureFlags.vipPricing ? lastUsualBooking.serviceTier || 'standard' : 'standard'
                  );
                  setBookingLocation(
                    homeServiceEnabled && lastUsualBooking.bookingLocation === 'home'
                      ? 'home'
                      : 'shop'
                  );
                  if (lastUsualBooking.homeAddress) {
                    setHomeAddress(lastUsualBooking.homeAddress);
                  }
                  setSelectedStyleTitle(lastUsualBooking.styleReference || '');
                  setSelectedBarberId(barberExists ? lastUsualBooking.barberId : 'any');
                  setSelectedTime('');
                  setStep(3);
                }}
                className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{tr('Rebook in 1 Tap', 'إعادة الحجز بضغطة')}</span>
              </button>
            </div>
          )}

          {/* Location Mode + VIP Tier Selectors */}
          {homeServiceEnabled && (
            <div className="space-y-2.5">
              <h2 className="font-display text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
                {tr('Appointment Location', 'مكان الموعد')}
              </h2>
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setBookingLocation('shop')}
                  className={`text-start p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer min-w-0 ${
                    bookingLocation === 'shop'
                      ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/25 ring-1 ring-amber-500/40'
                      : 'bg-white dark:bg-[#141210] border-stone-200/90 dark:border-stone-800/90 hover:border-stone-300 dark:hover:border-stone-700'
                  }`}
                >
                  <Store
                    className={`w-4 h-4 mb-2 ${
                      bookingLocation === 'shop'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-stone-500 dark:text-stone-400'
                    }`}
                  />
                  <p className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                    {tr('In-Shop', 'في الصالون')}
                  </p>
                  <p className="text-[11px] sm:text-xs text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-2">
                    {tr('Visit', 'زيارة')} {shopAddress.split(',')[0].split('،')[0]}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setBookingLocation('home')}
                  className={`text-start p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer min-w-0 ${
                    bookingLocation === 'home'
                      ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/25 ring-1 ring-amber-500/40'
                      : 'bg-white dark:bg-[#141210] border-stone-200/90 dark:border-stone-800/90 hover:border-stone-300 dark:hover:border-stone-700'
                  }`}
                >
                  <Home
                    className={`w-4 h-4 mb-2 ${
                      bookingLocation === 'home'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-stone-500 dark:text-stone-400'
                    }`}
                  />
                  <p className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                    {tr('Home Service', 'خدمة منزلية')}
                  </p>
                  <p className="text-[11px] sm:text-xs text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-2 tabular-nums">
                    +{BRAND.currencySymbol}
                    {homeServiceFeeSetting.toLocaleString()} — {tr('Master barber comes to you', 'يصل الحلاق المحترف إلى موقعك')}
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* Service Pricing Tier Segmented Pill Selector */}
          {featureFlags.vipPricing && (
            <div className="space-y-2.5">
              <h2 className="font-display text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
                {tr('Service Pricing Tier', 'مستوى باقة الخدمة')}
              </h2>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-stone-100 dark:bg-[#141210] border border-stone-200/90 dark:border-stone-800/90">
                <button
                  type="button"
                  onClick={() => setSelectedTier('standard')}
                  className={`min-h-[42px] px-4 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    selectedTier === 'standard'
                      ? 'bg-amber-500 text-stone-950 font-bold shadow-xs'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  {tr('Standard', 'الباقة القياسية')}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTier('vip')}
                  className={`min-h-[42px] px-4 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    selectedTier === 'vip'
                      ? 'bg-amber-500 text-stone-950 font-bold shadow-xs'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  {tr('VIP Lounge', 'جناح كبار الشخصيات VIP')}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
            <h2 className="font-display text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
              {tr('Choose Service', 'اختر الخدمة')}
            </h2>
            <div className="flex items-center gap-3 text-xs text-stone-500 dark:text-stone-400">
              <span>
                {effectiveTierForPricing === 'vip' ? tr('VIP Lounge', 'جناح VIP') : tr('Standard', 'قياسي')}
                {effectiveLocationForPricing === 'home'
                  ? ` · +${BRAND.currencySymbol}${homeServiceFeeSetting.toLocaleString()} ${tr('home', 'منزلي')}`
                  : ''}
              </span>
              {featureFlags.giftCards && onIssueGiftCard && (
                <button
                  type="button"
                  onClick={() => {
                    setIssuedGiftCard(null);
                    setShowGiftModal(true);
                  }}
                  className="font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>{tr('Gift Card', 'بطاقة هدية')}</span>
                </button>
              )}
            </div>
          </div>

          <div
            data-testid="service-selection-grid"
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            {settings.services
              .filter((svc) => featureFlags.vipPricing || !svc.isVipOnly)
              .map((svc, idx) => {
                const cardPricing = getServicePricingBreakdown(
                  svc,
                  effectiveTierForPricing,
                  'shop',
                  0
                );
                const visualStyle = resolveServiceVisualStyle(svc, settings.styleGallery || []);
                const locSvc = localizeService(svc.id, svc.name, svc.description);
                const locVisual = visualStyle.galleryItem && visualStyle.styleName
                  ? localizeStyle(
                      visualStyle.galleryItem.id,
                      visualStyle.styleName,
                      visualStyle.styleDescription || ''
                    )
                  : { name: visualStyle.styleName, description: visualStyle.styleDescription };
                const displayImage = visualStyle.imageUrl;
                const hasImage = Boolean(displayImage) && !brokenServiceImgIds[svc.id];
                return (
                  <div
                    key={svc.id}
                    className="group rounded-2xl bg-white dark:bg-[#141210] border border-stone-200/90 dark:border-stone-800/90 hover:border-amber-500/80 dark:hover:border-amber-500/80 transition-all hover:shadow-md overflow-hidden flex flex-col"
                  >
                    {/* Visual Style Frame */}
                    <div
                      data-testid={`service-style-frame-${svc.id}`}
                      className="relative aspect-[4/3] w-full bg-stone-100 dark:bg-stone-900 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedService(svc);
                          if (svc.isVipOnly && featureFlags.vipPricing) setSelectedTier('vip');
                          setSelectedStyleTitle(visualStyle.styleName || '');
                          setStep(2);
                        }}
                        aria-label={`${tr('Select', 'اختر')} ${locSvc.name}`}
                        className="w-full h-full block text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      >
                        {hasImage ? (
                          <img
                            src={displayImage}
                            alt={
                              locVisual.name
                                ? `${locSvc.name} — ${locVisual.name}`
                                : `${locSvc.name}`
                            }
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenServiceImgIds((prev) => ({ ...prev, [svc.id]: true }))
                            }
                            className="w-full h-full object-cover object-[50%_20%] transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-stone-200 via-stone-100 to-amber-100/60 dark:from-stone-900 dark:via-stone-900 dark:to-amber-950/40 flex flex-col items-center justify-center gap-2 p-4">
                            <div className="w-11 h-11 rounded-2xl bg-white/80 dark:bg-stone-800/90 border border-stone-200/80 dark:border-stone-700 flex items-center justify-center">
                              {cardPricing.isVipApplied ? (
                                <Crown className="w-5 h-5 text-amber-500" />
                              ) : (
                                <Scissors
                                  className={`w-5 h-5 ${
                                    idx % 2 === 0 ? 'text-amber-500' : 'text-amber-400'
                                  }`}
                                />
                              )}
                            </div>
                            <span className="text-xs font-medium text-stone-600 dark:text-stone-300 text-center">
                              {locSvc.name} · {tr('Style Frame', 'معاينة القصة')}
                            </span>
                          </div>
                        )}
                      </button>

                      {hasImage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewService(svc);
                          }}
                          aria-label={`${tr('Inspect', 'تكبير')} ${locSvc.name}`}
                          className="absolute bottom-2.5 end-2.5 min-h-[34px] px-2.5 rounded-lg bg-stone-950/75 hover:bg-stone-950/90 text-white text-[11px] font-semibold inline-flex items-center gap-1 backdrop-blur-xs cursor-pointer transition-colors"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          <span>{tr('Inspect', 'تكبير')}</span>
                        </button>
                      )}
                    </div>

                    {/* Service Details & Tap-to-Select Footer */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedService(svc);
                        if (svc.isVipOnly && featureFlags.vipPricing) setSelectedTier('vip');
                        setSelectedStyleTitle(visualStyle.styleName || '');
                        setStep(2);
                      }}
                      className="w-full text-start p-4 flex-1 flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-display font-bold text-base text-stone-900 dark:text-stone-100 leading-snug">
                          {locSvc.name}
                        </p>
                        {locVisual.name && (
                          <p
                            data-testid={`service-style-caption-${svc.id}`}
                            className="text-xs font-medium text-amber-700 dark:text-amber-400 mt-0.5 truncate"
                          >
                            {tr('Style:', 'الستايل:')} {locVisual.name}
                          </p>
                        )}
                        <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 line-clamp-2">
                          {locVisual.description || locSvc.description}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-stone-400 mt-2 tabular-nums">
                          {svc.durationMinutes} {tr('mins', 'دقيقة')}
                          {cardPricing.isVipApplied ? tr(' · VIP Lounge', ' · جناح VIP') : ''}
                        </p>
                      </div>
                      <div className="text-end shrink-0 tabular-nums">
                        <span className="font-display text-base font-bold text-stone-900 dark:text-stone-100 block">
                          {BRAND.currencySymbol}
                          {cardPricing.basePrice.toLocaleString()}
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })}
          </div>

          {/* Style Gallery Visual Cut Inspiration Strip (All Owner-Uploaded Haircut & Grooming Styles) */}
          {(settings.styleGallery || []).length > 0 && (
            <div
              data-testid="booking-style-gallery-strip"
              className="space-y-3 pt-2 border-t border-stone-200/80 dark:border-stone-800/80"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                    {tr('Style Gallery', 'معرض القصات')}
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {tr(
                      'Compare haircut and grooming styles visually — tap any look to inspect or pick it for your cut.',
                      'قارن قصات الشعر والعناية باللحية بصرياً — اضغط على أي إطلالة لمعاينتها أو اختيارها لحجزك.'
                    )}
                  </p>
                </div>
                {selectedStyleTitle && (
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    {tr('Selected look:', 'الإطلالة المختارة:')} {selectedStyleTitle}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(settings.styleGallery || []).map((item) => {
                  const locItem = localizeStyle(item.id, item.name, item.description);
                  const isPicked = selectedStyleTitle === item.name || selectedStyleTitle === locItem.name;
                  return (
                    <div
                      key={item.id}
                      data-testid={`style-gallery-card-${item.id}`}
                      className={`rounded-2xl bg-white dark:bg-[#141210] border overflow-hidden flex flex-col transition-all ${
                        isPicked
                          ? 'border-amber-500 ring-1 ring-amber-500/40'
                          : 'border-stone-200/90 dark:border-stone-800/90 hover:border-amber-500/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewGalleryItem(item)}
                        className="relative aspect-[4/3] w-full bg-stone-100 dark:bg-stone-900 overflow-hidden cursor-pointer block"
                      >
                        <img
                          src={item.imageUrl}
                          alt={locItem.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-[50%_20%]"
                        />
                      </button>
                      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <p className="font-display text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 leading-snug line-clamp-1">
                            {locItem.name}
                          </p>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-2 leading-snug">
                            {locItem.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const matchedSvc =
                              (item.linkedServiceId &&
                                settings.services.find((s) => s.id === item.linkedServiceId)) ||
                              settings.services[0];
                            setSelectedStyleTitle(item.name);
                            if (matchedSvc) {
                              setSelectedService(matchedSvc);
                              if (matchedSvc.isVipOnly && featureFlags.vipPricing) {
                                setSelectedTier('vip');
                              }
                              setStep(2);
                            }
                          }}
                          className="w-full min-h-[34px] px-2.5 rounded-xl text-[11px] font-semibold bg-stone-100 dark:bg-stone-900 hover:bg-amber-500 hover:text-stone-950 text-stone-800 dark:text-stone-200 transition-colors cursor-pointer"
                        >
                          {tr('Book This Look', 'احجز هذه الإطلالة')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Digital Gift Card Purchase Drawer */}
          {featureFlags.giftCards && showGiftModal && onIssueGiftCard && (
            <div className="mt-4 p-4 sm:p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Gift className="w-4 h-4 text-amber-600" />
                  <span>{tr('Send a Digital Cut Voucher', 'إرسال قسيمة حلاقة رقمية')}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGiftModal(false)}
                  className="text-xs font-semibold text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 cursor-pointer"
                >
                  {tr('Close', 'إغلاق')}
                </button>
              </div>

              {issuedGiftCard ? (
                <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5 text-sm">
                  <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                    {tr('Voucher ready for', 'القسيمة جاهزة لـ')} {issuedGiftCard.recipientName} ({BRAND.currencySymbol}
                    {issuedGiftCard.initialBalance.toLocaleString()})
                  </p>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700">
                    <span className="font-mono font-bold text-stone-900 dark:text-stone-100" dir="ltr">
                      {issuedGiftCard.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (navigator.clipboard?.writeText) {
                          void navigator.clipboard.writeText(issuedGiftCard.code).catch(() => {});
                        }
                        setCopiedGiftCode(true);
                        setTimeout(() => setCopiedGiftCode(false), 2000);
                      }}
                      className="text-xs font-semibold text-amber-700 dark:text-amber-400 cursor-pointer"
                    >
                      {copiedGiftCode ? tr('Copied', 'تم النسخ') : tr('Copy Code', 'نسخ الكود')}
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!giftRecipient.trim()) return;
                    const newCard: GiftCard = {
                      code: generateGiftCardCode('SC'),
                      initialBalance: Math.max(25, giftAmount),
                      remainingBalance: Math.max(25, giftAmount),
                      recipientName: giftRecipient.trim(),
                      senderName: currentMember?.fullName || tr('Smartcuts Guest', 'ضيف سمارت كتس'),
                      ...(giftNote.trim() ? { note: giftNote.trim() } : {}),
                      active: true,
                      createdAt: new Date().toISOString(),
                    };
                    onIssueGiftCard(newCard);
                    setIssuedGiftCard(newCard);
                    setGiftRecipient('');
                    setGiftNote('');
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  <input
                    type="text"
                    required
                    placeholder={tr('Recipient name', 'اسم المستلم')}
                    value={giftRecipient}
                    onChange={(e) => setGiftRecipient(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                  />
                  <select
                    value={giftAmount}
                    onChange={(e) => setGiftAmount(Number(e.target.value))}
                    className="min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm tabular-nums"
                  >
                    {[50, 100, 200, 350].map((amt) => (
                      <option key={amt} value={amt}>
                        {BRAND.currencySymbol}
                        {amt.toLocaleString()} {tr('Voucher', 'قسيمة')}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder={tr('Optional personal message', 'رسالة شخصية اختيارية')}
                    value={giftNote}
                    onChange={(e) => setGiftNote(e.target.value)}
                    className="sm:col-span-2 min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 min-h-[42px] rounded-xl text-xs font-semibold text-white cursor-pointer"
                    style={{ background: settings.accentColor || BRAND.colors.accent }}
                  >
                    {tr('Issue Digital Gift Card', 'إصدار بطاقة الهدية الرقمية')} ({BRAND.currencySymbol}
                    {giftAmount.toLocaleString()})
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Compact Explore Barbershop Switcher (Lookbook | Reviews | FAQ) */}
          <div className="space-y-4 pt-2 border-t border-stone-200/80 dark:border-stone-800/80">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100">
                  {tr('Explore', 'استكشف')} {shopName}
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {tr(
                    'Browse signature cuts, verified client reviews, or booking answers.',
                    'تصفح القصات المميزة، تقييمات العملاء الموثقة، أو إجابات الحجز.'
                  )}
                </p>
              </div>
              <div
                role="tablist"
                aria-label={tr('Explore shop showcase', 'استكشف عروض الصالون')}
                data-testid="booking-explore-tabs"
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-stone-900 border border-stone-200/60 dark:border-stone-800 self-start sm:self-auto"
              >
                {featureFlags.lookbookGallery && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={exploreTab === 'lookbook'}
                    onClick={() => setExploreTab('lookbook')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      exploreTab === 'lookbook'
                        ? 'bg-amber-500 text-stone-950 font-bold shadow-xs'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                    }`}
                  >
                    {tr('Lookbook', 'معرض القصات')}
                  </button>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={
                    exploreTab === 'reviews' || (!featureFlags.lookbookGallery && exploreTab === 'lookbook')
                  }
                  onClick={() => setExploreTab('reviews')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    exploreTab === 'reviews' || (!featureFlags.lookbookGallery && exploreTab === 'lookbook')
                      ? 'bg-amber-500 text-stone-950 font-bold shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  {tr('Reviews', 'التقييمات')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={exploreTab === 'faq'}
                  onClick={() => setExploreTab('faq')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    exploreTab === 'faq'
                      ? 'bg-amber-500 text-stone-950 font-bold shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  {tr('FAQ', 'الأسئلة الشائعة')}
                </button>
              </div>
            </div>

            {featureFlags.lookbookGallery && exploreTab === 'lookbook' && (
              <LookbookGallery
                services={settings.services}
                staff={settings.staff}
                homeServiceEnabled={homeServiceEnabled}
                onPickLook={(svc, barberId, tier, styleTitle, preferredLocation) => {
                  setSelectedService(svc);
                  setSelectedTier(featureFlags.vipPricing ? tier : 'standard');
                  setSelectedStyleTitle(styleTitle);
                  if (preferredLocation === 'home' && homeServiceEnabled) {
                    setBookingLocation('home');
                  }
                  setSelectedBarberId(barberId);
                  setSelectedTime('');
                  setStep(3);
                }}
              />
            )}

            {(exploreTab === 'reviews' || (!featureFlags.lookbookGallery && exploreTab === 'lookbook')) && (
              <TestimonialSlider
                services={settings.services}
                bookings={bookings}
                showCustomReviews={featureFlags.postCutReviews}
                accentStyle={settings.accentColor || BRAND.colors.accent}
                onSelectService={(svc) => {
                  setSelectedService(svc);
                  if (svc.isVipOnly && featureFlags.vipPricing) setSelectedTier('vip');
                  setStep(2);
                }}
              />
            )}

            {exploreTab === 'faq' && <FAQ faqs={settings.faqs || []} />}
          </div>
        </section>
      )}

      {/* STEP 2: ADD-ONS & CHOOSE BARBER */}
      {step === 2 && selectedService && (() => {
        const selectedLocSvc = localizeService(selectedService.id, selectedService.name, selectedService.description);
        return (
        <section aria-label={tr('Optional add-ons and choose a barber', 'الإضافات الاختيارية واختيار الحلاق')} className="space-y-6">
          {availableAddOns.length > 0 && (
            <div className="bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800/80 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-semibold text-stone-900 dark:text-stone-100">
                    {tr('Optional Service Add-Ons', 'إضافات الخدمة الاختيارية')}
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {tr(
                      `Customize ${selectedLocSvc.name} — total updates live before picking your barber.`,
                      `خصّص خدمة ${selectedLocSvc.name} — يتحدث الإجمالي والوقت تلقائياً قبل اختيار الحلاق.`
                    )}
                  </p>
                </div>
                <div className="text-end tabular-nums">
                  <span className="text-xs text-stone-500 dark:text-stone-400 block">
                    {tr('Total Duration:', 'المدة الإجمالية:')}{' '}
                    <strong className="text-stone-800 dark:text-stone-200">{formatDurationUi(totalDurationMinutes)}</strong>
                    {pricingBreakdown.addOnsDuration > 0
                      ? ` (${selectedService.durationMinutes}${tr('m', ' د')} + ${pricingBreakdown.addOnsDuration}${tr('m', ' د')} ${tr('add-ons', 'إضافات')})`
                      : ''}
                  </span>
                  <span className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                    {BRAND.currencySymbol}
                    {pricingBreakdown.subtotal.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {availableAddOns.map((addon) => {
                  const isChecked = selectedAddonIds.includes(addon.id);
                  const locAddon = localizeAddon(addon.id, addon.name, addon.description);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => toggleAddon(addon.id)}
                      className={`text-start p-3.5 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                        isChecked
                          ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 ring-1 ring-amber-500'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-950 hover:border-amber-500/60'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          isChecked
                            ? 'border-amber-600 bg-amber-600 text-white'
                            : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900'
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-semibold text-sm text-stone-900 dark:text-stone-100 truncate">
                            {locAddon.name}
                          </span>
                          <span className="text-xs font-bold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                            +{BRAND.currencySymbol}
                            {addon.price.toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-1">
                          {locAddon.description ? `${locAddon.description} · ` : ''}+{addon.durationMinutes} {tr('mins', 'دقيقة')}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#141210] border border-stone-200/80 dark:border-stone-800/80 rounded-2xl p-4 sm:p-6 space-y-5">
            {/* Header row: Select Barber + Any Barber switch */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100">
                  {tr('Select Barber', 'اختر الحلاق')}
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 truncate">
                  {selectedBarberId === 'any'
                    ? `${tr('Any Available Barber', 'أي حلاق متاح')}${
                        barberNextSlots.any ? ` · ${tr('Next open:', 'أقرب موعد:')} ${localizeSlotLabel(barberNextSlots.any)}` : ''
                      }`
                    : (() => {
                        const sb = settings.staff.find((s) => s.id === selectedBarberId);
                        const sbName = sb ? localizeStaff(sb.id, sb.name, sb.role, sb.specialty).name : tr('Barber', 'الحلاق');
                        return `${sbName}${
                          barberNextSlots[selectedBarberId]
                            ? ` · ${tr('Next open:', 'أقرب موعد:')} ${localizeSlotLabel(barberNextSlots[selectedBarberId]!)}`
                            : ''
                        }`;
                      })()}
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  {tr('Any Barber', 'أي حلاق')}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={selectedBarberId === 'any'}
                  aria-label={tr('Any available barber', 'أي حلاق متاح')}
                  onClick={() => {
                    const nextId =
                      selectedBarberId === 'any' ? settings.staff[0]?.id || 'any' : 'any';
                    setSelectedBarberId(nextId);
                    setSelectedTime('');
                  }}
                  className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    selectedBarberId === 'any'
                      ? 'bg-amber-500'
                      : 'bg-stone-300 dark:bg-stone-700'
                  }`}
                  style={
                    selectedBarberId === 'any' && settings.accentColor
                      ? { background: settings.accentColor }
                      : undefined
                  }
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                      selectedBarberId === 'any'
                        ? 'translate-x-6 rtl:-translate-x-6'
                        : 'translate-x-1 rtl:-translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Horizontal Row of Circular Barber Portraits + Name + 5-Star Rating */}
            <div
              data-testid="barber-circular-selector-row"
              className="grid grid-cols-3 sm:flex sm:flex-wrap sm:justify-around gap-3 sm:gap-6 pt-1"
            >
              {settings.staff.map((member) => {
                const nextSlot = barberNextSlots[member.id];
                const locMember = localizeStaff(member.id, member.name, member.role, member.specialty);
                const ratingInfo = featureFlags.postCutReviews ? barberRatings[member.id] : undefined;
                const filledStars = Math.max(
                  1,
                  Math.min(5, Math.round(ratingInfo?.average ?? 5))
                );
                const hasPortrait = Boolean(member.imageUrl) && !brokenBarberImgIds[member.id];
                const isSelected = selectedBarberId === member.id;
                const accentHex = settings.accentColor || BRAND.colors.accent;

                return (
                  <button
                    key={member.id}
                    data-testid={`barber-profile-card-${member.id}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedBarberId(member.id);
                      setSelectedTime('');
                    }}
                    className="group flex flex-col items-center text-center focus-visible:outline-none cursor-pointer min-w-0 py-1"
                  >
                    <div
                      className={`relative w-20 h-20 sm:w-24 sm:h-24 rounded-full p-[3px] transition-all ${
                        isSelected
                          ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#141210] shadow-md scale-[1.02]'
                          : 'border-2 border-stone-200 dark:border-stone-700 group-hover:border-amber-500/70'
                      }`}
                      style={
                        isSelected
                          ? { borderColor: accentHex, boxShadow: `0 0 0 2px ${accentHex}` }
                          : undefined
                      }
                    >
                      <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-br from-stone-100 to-stone-200 dark:from-stone-800 dark:to-stone-900 flex items-center justify-center text-stone-700 dark:text-stone-300 font-display font-bold text-lg">
                        {hasPortrait ? (
                          <img
                            src={member.imageUrl}
                            alt={locMember.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenBarberImgIds((prev) => ({ ...prev, [member.id]: true }))
                            }
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          locMember.name
                            .split(' ')
                            .map((n) => n[0])
                            .join('')
                            .slice(0, 2)
                        )}
                      </div>

                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-0.5 -end-0.5 w-6 h-6 rounded-full flex items-center justify-center text-white shadow-sm ring-2 ring-white dark:ring-[#141210]"
                          style={{ background: accentHex }}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-2.5 text-xs sm:text-sm font-semibold leading-tight line-clamp-1 max-w-full ${
                        isSelected
                          ? 'text-stone-950 dark:text-white'
                          : 'text-stone-800 dark:text-stone-200'
                      }`}
                    >
                      {locMember.name}
                    </p>

                    <div
                      className="mt-1 flex items-center justify-center gap-0.5"
                      aria-label={
                        ratingInfo
                          ? `${ratingInfo.average} out of 5 stars (${ratingInfo.count} reviews)`
                          : '5 out of 5 stars'
                      }
                      title={
                        ratingInfo
                          ? `${ratingInfo.average} (${ratingInfo.count})`
                          : '5.0'
                      }
                    >
                      {[1, 2, 3, 4, 5].map((starIdx) => (
                        <Star
                          key={starIdx}
                          className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${
                            starIdx <= filledStars
                              ? 'fill-amber-400 text-amber-400'
                              : 'fill-stone-200 text-stone-200 dark:fill-stone-800 dark:text-stone-800'
                          }`}
                        />
                      ))}
                    </div>

                    <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1 tabular-nums">
                      {nextSlot ? localizeSlotLabel(nextSlot) : locMember.role}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Selected Barber Summary + Primary Continue CTA */}
            <div className="pt-2 border-t border-stone-100 dark:border-stone-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-stone-600 dark:text-stone-400">
                {selectedBarberId === 'any' ? (
                  <span>
                    <strong className="text-stone-900 dark:text-stone-100">
                      {tr('Any Available Barber', 'أي حلاق متاح')}
                    </strong>
                    {' · '}
                    {tr('Fastest chair match', 'أسرع كرسي متاح')}
                    {barberNextSlots.any ? ` (${localizeSlotLabel(barberNextSlots.any)})` : ''}
                  </span>
                ) : (
                  (() => {
                    const chosen = settings.staff.find((s) => s.id === selectedBarberId);
                    if (!chosen) return null;
                    const locChosen = localizeStaff(chosen.id, chosen.name, chosen.role, chosen.specialty);
                    return (
                      <span>
                        <strong className="text-stone-900 dark:text-stone-100">{locChosen.name}</strong>
                        {' · '}
                        {locChosen.role}
                        {locChosen.specialty ? ` · ${locChosen.specialty}` : ''}
                      </span>
                    );
                  })()
                )}
              </div>
              <button
                type="button"
                data-testid="continue-to-date-time-btn"
                onClick={() => {
                  setSelectedTime('');
                  setStep(3);
                }}
                className="min-h-[46px] px-5 rounded-xl font-bold text-sm text-white bg-amber-600 flex items-center justify-center gap-2 transition-all hover:opacity-95 shadow-sm active:scale-[0.99] cursor-pointer shrink-0"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <span>
                  {tr('Continue with', 'المتابعة مع')}{' '}
                  {selectedBarberId === 'any'
                    ? tr('Any Barber', 'أي حلاق')
                    : (() => {
                        const sb = settings.staff.find((s) => s.id === selectedBarberId);
                        if (!sb) return tr('Barber', 'الحلاق');
                        return localizeStaff(sb.id, sb.name, sb.role).name.split(' ')[0];
                      })()}
                </span>
                <ChevronRight className="w-4 h-4 stroke-[2.5] rtl:rotate-180" />
              </button>
            </div>
          </div>

          <BarberPortfolioCarousel
            staff={settings.staff}
            selectedBarberId={selectedBarberId}
            accentColor={settings.accentColor}
            onSelectBarber={(barberId) => {
              setSelectedBarberId(barberId);
              setSelectedTime('');
              setStep(3);
            }}
          />
        </section>
        );
      })()}

      {/* STEP 3: CHOOSE DAY & TIME */}
      {step === 3 && (() => {
        const availableSlotsCount = timeSlots.filter((s) => s.available).length;
        const allBooked = availableSlotsCount === 0;
        const selectedHoliday = selectedDateAvailability.holiday;
        const chosenBarberObj = settings.staff.find((s) => s.id === selectedBarberId);
        const selectedBarberName =
          selectedBarberId === 'any'
            ? tr('Any Available Barber', 'أي حلاق متاح')
            : chosenBarberObj
            ? localizeStaff(chosenBarberObj.id, chosenBarberObj.name, chosenBarberObj.role).name
            : tr('Barber', 'الحلاق');
        const showWaitlistPanel = !selectedHoliday && (allBooked || showWaitlistDrawer);

        return (
          <section aria-label={tr('Choose date and time', 'اختر التاريخ والوقت')} className="space-y-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100 mb-3">
                {tr('Select Date', 'اختر التاريخ')}
              </h2>
              <div className="flex gap-2.5 overflow-x-auto pb-2">
                {upcomingDays.map((d) => {
                  const isHoliday = Boolean(d.holidayName);
                  const isRegularClosed = d.closed && !isHoliday;
                  const isSelected = selectedDate === d.dateStr;
                  return (
                    <button
                      key={d.dateStr}
                      type="button"
                      disabled={isRegularClosed}
                      title={
                        d.holidayName
                          ? `${tr('Holiday:', 'إجازة:')} ${d.holidayName}`
                          : d.closed
                          ? tr('Closed', 'مغلق')
                          : undefined
                      }
                      aria-label={
                        d.holidayName
                          ? `${d.dayName} ${d.dayNum} ${d.month}, ${tr('Holiday:', 'إجازة:')} ${d.holidayName}`
                          : d.closed
                          ? `${d.dayName} ${d.dayNum} ${d.month}, ${tr('Closed', 'مغلق')}`
                          : `${d.dayName} ${d.dayNum} ${d.month}`
                      }
                      onClick={() => {
                        setSelectedDate(d.dateStr);
                        setSelectedTime('');
                        setFormError(null);
                        setWaitlistConfirmed(null);
                      }}
                      className={`min-w-[72px] min-h-[68px] px-3 py-2 rounded-2xl border flex flex-col items-center justify-center shrink-0 transition-all ${
                        isRegularClosed
                          ? 'opacity-40 cursor-not-allowed bg-stone-100 dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-400'
                          : isHoliday && isSelected
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-200 ring-1 ring-amber-400/60 cursor-pointer'
                          : isHoliday
                          ? 'bg-amber-50/45 dark:bg-amber-950/15 border-amber-200/80 dark:border-amber-900/50 text-amber-800/85 dark:text-amber-300/85 hover:border-amber-400 cursor-pointer'
                          : isSelected
                          ? 'text-white border-transparent shadow-md bg-amber-600'
                          : 'card-gradient border-stone-200/80 dark:border-stone-800/80 text-stone-900 dark:text-stone-100 hover:border-amber-500/70 hover:shadow-xs cursor-pointer'
                      }`}
                      style={
                        isSelected && !d.closed
                          ? { background: settings.accentColor || BRAND.colors.accent }
                          : undefined
                      }
                    >
                      <span className="text-[11px] font-medium">{d.dayName}</span>
                      <span className="font-display text-lg font-bold tabular-nums leading-tight">
                        {d.dayNum}
                      </span>
                      <span className="text-[10px] opacity-80">
                        {d.holidayName ? tr('Holiday', 'إجازة') : d.closed ? tr('Closed', 'مغلق') : d.month}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedHoliday && (
              <div
                data-testid="booking-holiday-warning"
                role="alert"
                className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/85 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 flex items-start gap-3"
              >
                <CalendarX className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs sm:text-sm space-y-0.5">
                  <p className="font-semibold">
                    {tr('Shop Holiday:', 'إجازة الصالون:')} {selectedHoliday.name}
                  </p>
                  <p className="text-amber-800/90 dark:text-amber-300/90">
                    {selectedDateAvailability.reason}
                  </p>
                </div>
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
                    {tr('Select Time', 'اختر الوقت')}
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1.5 mt-0.5 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>
                      {tr('Expected session length:', 'المدة المتوقعة للجلسة:')}{' '}
                      <strong className="text-stone-800 dark:text-stone-200">{formatDurationUi(totalDurationMinutes)}</strong>
                      {selectedAddOns.length > 0
                        ? tr(
                            ` (includes ${selectedAddOns.length} add-on${selectedAddOns.length > 1 ? 's' : ''})`,
                            ` (تشمل ${selectedAddOns.length} إضافات)`
                          )
                        : ''}
                    </span>
                  </p>
                </div>
                <span className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  {selectedBarberName} · {availableSlotsCount}{' '}
                  {tr(availableSlotsCount === 1 ? 'slot open' : 'slots open', 'مواعيد متاحة')}
                </span>
              </div>

              {timeSlots.length === 0 ? (
                <div className="p-5 rounded-2xl card-gradient border border-stone-200/80 dark:border-stone-800/80 text-center text-sm text-stone-500 dark:text-stone-400 shadow-xs">
                  {selectedHoliday
                    ? tr(
                        `No booking slots are available on ${selectedDate} (${selectedHoliday.name}). Please choose an open date above.`,
                        `لا تتوفر مواعيد حجز بتاريخ ${selectedDate} (${selectedHoliday.name}). يرجى اختيار تاريخ مفتوح أعلاه.`
                      )
                    : tr(
                        `All barber slots are closed or booked on ${selectedDate}. Join the automated waitlist below to get notified first when a slot opens.`,
                        `جميع المواعيد مغلقة أو محجوزة بتاريخ ${selectedDate}. انضم لقائمة الانتظار الآلية أدناه لإشعارك فور توفر موعد.`
                      )}
                </div>
              ) : (
                <div className="space-y-3">
                  {allBooked && (
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-xs sm:text-sm text-amber-800 dark:text-amber-300 flex items-center gap-2.5">
                      <BellRing className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>
                        {tr(
                          `All ${selectedBarberName} time slots on ${selectedDate} are fully booked. Join the waitlist below for instant alert when a client cancels or reschedules.`,
                          `جميع مواعيد ${selectedBarberName} بتاريخ ${selectedDate} محجوزة بالكامل. انضم لقائمة الانتظار أدناه ليصلك تنبيه فوري عند إلغاء أي عميل.`
                        )}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {timeSlots.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => {
                          setSelectedTime(slot.time);
                          setStep(4);
                        }}
                        className={`min-h-[48px] rounded-xl text-sm font-semibold tabular-nums border transition-all ${
                          !slot.available
                            ? 'opacity-40 cursor-not-allowed bg-stone-100 dark:bg-stone-900 text-stone-400 border-stone-200 dark:border-stone-800 line-through'
                            : selectedTime === slot.time
                            ? 'text-white border-transparent shadow-md bg-amber-600'
                            : 'card-gradient text-stone-900 dark:text-stone-100 border-stone-200/80 dark:border-stone-800/80 hover:border-amber-500/70 hover:shadow-xs cursor-pointer'
                        }`}
                        style={
                          selectedTime === slot.time
                            ? { background: settings.accentColor || BRAND.colors.accent }
                            : undefined
                        }
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Waitlist Entry Card */}
              {!selectedHoliday && onJoinWaitlist && (
                <div className="mt-5">
                  {!allBooked && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowWaitlistDrawer((prev) => !prev);
                        setWaitlistError(null);
                      }}
                      className="w-full min-h-[44px] px-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#13110e] hover:border-amber-500/60 text-xs sm:text-sm font-semibold text-stone-700 dark:text-stone-300 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <BellRing className="w-4 h-4 text-amber-500" />
                        <span>{tr('Preferred time already taken? Join Waitlist', 'الوقت المفضل محجوز؟ انضم لقائمة الانتظار')}</span>
                      </span>
                      <span className="text-amber-600 dark:text-amber-400 text-xs font-bold">
                        {showWaitlistDrawer
                          ? tr('Hide', 'إخفاء')
                          : tr('Join Waitlist →', 'انضم للانتظار ←')}
                      </span>
                    </button>
                  )}

                  {showWaitlistPanel && (
                    <div className="mt-3 p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13110e] border border-amber-500/35 space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                            <BellRing className="w-4 h-4 text-amber-500" />
                            <span>
                              {allBooked
                                ? tr('Fully Booked — Join Waitlist', 'محجوز بالكامل — انضم لقائمة الانتظار')
                                : tr('Join Automated Slot Waitlist', 'الانضمام لقائمة الانتظار الآلية')}
                            </span>
                          </h3>
                          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                            {tr(
                              `Receive an automated notification the moment a matching slot opens on ${selectedDate} for ${selectedBarberName}.`,
                              `احصل على إشعار تلقائي فور توفر موعد مناسب بتاريخ ${selectedDate} لدى ${selectedBarberName}.`
                            )}
                          </p>
                        </div>
                      </div>

                      {waitlistConfirmed && waitlistConfirmed.date === selectedDate ? (
                        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 space-y-1.5">
                          <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                            <Check className="w-4 h-4" />
                            <span>
                              {tr(`You're on the Waitlist for ${waitlistConfirmed.date}!`, `تم تسجيلك في قائمة الانتظار ليوم ${waitlistConfirmed.date}!`)}
                            </span>
                          </p>
                          <p className="text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                            {tr(
                              `You'll be notified automatically in the app${waitlistConfirmed.customerEmail ? ` and via email (${waitlistConfirmed.customerEmail})` : ''} if ${waitlistConfirmed.preferredTimeWindow === 'any' ? 'any slot' : `a ${waitlistConfirmed.preferredTimeWindow} slot`} opens with ${waitlistConfirmed.barberName}.${waitlistConfirmed.customerPhone ? ` Manual WhatsApp follow-up to ${waitlistConfirmed.customerPhone} may also be sent if available.` : ''}`,
                              `سيصلك إشعار تلقائي داخل التطبيق${waitlistConfirmed.customerEmail ? ` وعبر البريد الإلكتروني (${waitlistConfirmed.customerEmail})` : ''} فور توفر موعد مع ${localizeStaff(waitlistConfirmed.barberId, waitlistConfirmed.barberName, '').name}.${waitlistConfirmed.customerPhone ? ` قد يتم التواصل عبر واتساب على ${waitlistConfirmed.customerPhone} عند التوفر.` : ''}`
                            )}
                          </p>
                        </div>
                      ) : (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (submittingWaitlistRef.current) return;
                            setWaitlistError(null);
                            if (!waitlistNotifyMe) {
                              setWaitlistError(tr('Enable "Notify me when a slot opens" to join the waitlist.', 'فعّل خيار "أشعرني عند توفر موعد" للانضمام لقائمة الانتظار.'));
                              return;
                            }
                            if (!waitlistName.trim() || waitlistName.trim().length < 2) {
                              setWaitlistError(tr('Please enter your name.', 'يرجى إدخال اسمك.'));
                              return;
                            }
                            const trimmedEmail = waitlistEmail.trim().toLowerCase();
                            if (trimmedEmail && !trimmedEmail.includes('@')) {
                              setWaitlistError(tr('Please enter a valid email address or leave email blank.', 'يرجى إدخال بريد إلكتروني صحيح أو تركه فارغاً.'));
                              return;
                            }
                            if (waitlistMarketingOptIn && !trimmedEmail) {
                              setWaitlistError(tr('Please enter an email address to receive marketing updates.', 'يرجى إدخال بريد إلكتروني لاستلام العروض والتحديثات.'));
                              return;
                            }

                            const alreadyWaiting = waitlist.find(
                              (w) =>
                                w.date === selectedDate &&
                                (w.status === 'waiting' || w.status === 'notified') &&
                                w.customerName.trim().toLowerCase() === waitlistName.trim().toLowerCase() &&
                                (w.barberId === (selectedBarberId || 'any'))
                            );
                            if (alreadyWaiting) {
                              setWaitlistConfirmed(alreadyWaiting);
                              return;
                            }

                            submittingWaitlistRef.current = true;
                            const svc = selectedService || settings.services[0];
                            const resolvedChannel: WaitlistEntry['notifyChannel'] = trimmedEmail
                              ? 'Email'
                              : 'App';
                            const entry: WaitlistEntry = {
                              id: `wl-${Date.now()}`,
                              date: selectedDate,
                              preferredTimeWindow: waitlistTimeWindow,
                              barberId: selectedBarberId || 'any',
                              barberName: selectedBarberName,
                              serviceId: svc?.id || 'svc-default',
                              serviceName: svc?.name || 'Haircut',
                              durationMinutes: totalDurationMinutes,
                              customerName: waitlistName.trim(),
                              customerPhone: waitlistPhone.trim(),
                              ...(trimmedEmail ? { customerEmail: trimmedEmail } : {}),
                              notifyChannel: resolvedChannel,
                              notifyMe: waitlistNotifyMe,
                              marketingEmailOptIn: waitlistMarketingOptIn,
                              status: 'waiting',
                              ...(currentMember?.id ? { memberId: currentMember.id } : {}),
                              createdAt: new Date().toISOString(),
                            };

                            if (entry.customerPhone) saveCustomerPhone(entry.customerPhone);
                            onJoinWaitlist(entry);
                            setWaitlistConfirmed(entry);
                            setTimeout(() => {
                              submittingWaitlistRef.current = false;
                            }, 350);
                          }}
                          className="space-y-3"
                        >
                          {waitlistError && (
                            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                              {waitlistError}
                            </p>
                          )}

                          <div>
                            <p className="text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
                              {tr('Preferred Time Window', 'الفترة الزمنية المفضلة')}
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {(
                                [
                                  ['any', tr('Any Time', 'أي وقت')],
                                  ['morning', tr('Morning (<12p)', 'صباحاً (<12م)')],
                                  ['afternoon', tr('Afternoon (12–5p)', 'ظهراً (12–5م)')],
                                  ['evening', tr('Evening (5p+)', 'مساءً (5م+)')],
                                ] as [WaitlistTimeWindow, string][]
                              ).map(([win, label]) => (
                                <button
                                  key={win}
                                  type="button"
                                  onClick={() => setWaitlistTimeWindow(win)}
                                  className={`min-h-[38px] px-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                                    waitlistTimeWindow === win
                                      ? 'bg-amber-500 text-stone-950 border-transparent font-bold'
                                      : 'bg-stone-50 dark:bg-stone-950 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
                                  }`}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <label
                            data-testid="waitlist-notify-me-option"
                            className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                              waitlistNotifyMe
                                ? 'bg-amber-500/10 border-amber-500/45'
                                : 'bg-stone-50 dark:bg-stone-950 border-stone-200 dark:border-stone-800'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={waitlistNotifyMe}
                              onChange={(e) => setWaitlistNotifyMe(e.target.checked)}
                              className="mt-0.5 h-4 w-4 accent-amber-500 rounded shrink-0"
                            />
                            <div className="min-w-0 space-y-0.5">
                              <span className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 block">
                                {tr('Notify me when a slot opens', 'أشعرني فور توفر موعد شاغر')}
                              </span>
                              <span className="text-xs text-stone-600 dark:text-stone-400 leading-snug block">
                                {tr(
                                  'Alerts are sent automatically in the app and by email (when email is added). Manual WhatsApp outreach may also be sent by our team if available, though not guaranteed.',
                                  'تُرسل التنبيهات تلقائياً داخل التطبيق وعبر البريد الإلكتروني، مع إمكانية التواصل اليدوي عبر واتساب عند التوفر.'
                                )}
                              </span>
                            </div>
                          </label>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              required
                              placeholder={tr('Your full name', 'اسمك الكامل')}
                              value={waitlistName}
                              onChange={(e) => setWaitlistName(e.target.value)}
                              className="sm:col-span-2 min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                            />
                            <input
                              type="email"
                              dir="ltr"
                              placeholder={tr('Email for automatic alerts (optional)', 'البريد الإلكتروني للتنبيه الآلي (اختياري)')}
                              value={waitlistEmail}
                              onChange={(e) => setWaitlistEmail(e.target.value)}
                              className="min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100 text-start"
                            />
                            <input
                              type="tel"
                              dir="ltr"
                              placeholder={tr('WhatsApp / phone (optional)', 'واتساب / جوال (اختياري)')}
                              value={waitlistPhone}
                              onChange={(e) => setWaitlistPhone(e.target.value)}
                              className="min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100 text-start"
                            />
                          </div>

                          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={waitlistMarketingOptIn}
                              onChange={(e) => setWaitlistMarketingOptIn(e.target.checked)}
                              className="mt-0.5 h-4 w-4 accent-amber-500 rounded shrink-0"
                            />
                            <span className="text-xs text-stone-600 dark:text-stone-300 leading-snug">
                              {tr(
                                `Opt in to marketing email updates, flash offers & grooming drops from ${shopName}`,
                                `الاشتراك في رسائل البريد الإلكتروني للعروض السريعة والأخبار من ${shopName}`
                              )}
                            </span>
                          </label>

                          <button
                            type="submit"
                            className="w-full min-h-[46px] rounded-xl text-sm font-bold text-stone-950 bg-amber-500 hover:bg-amber-400 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <BellRing className="w-4 h-4" />
                            <span>{tr('Notify Me & Join Waitlist', 'انضم لقائمة الانتظار وأشعرني')}</span>
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        );
      })()}

      {/* STEP 4: CONTACT INFORMATION */}
      {step === 4 && selectedService && (() => {
        const selectedLocSvc = localizeService(selectedService.id, selectedService.name, selectedService.description);
        const chosenBarberObj = settings.staff.find((s) => s.id === selectedBarberId);
        const chosenBarberName =
          selectedBarberId === 'any'
            ? tr('Any Available Barber', 'أي حلاق متاح')
            : chosenBarberObj
            ? localizeStaff(chosenBarberObj.id, chosenBarberObj.name, chosenBarberObj.role).name
            : tr('Barber', 'الحلاق');
        return (
        <section aria-label={tr('Enter contact details', 'أدخل بيانات التواصل')} className="space-y-6">
          {/* Quick Appointment Recap Card */}
          <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 bg-amber-600 shadow-xs"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <Scissors className="w-5 h-5" />
              </div>
              <div>
                <p className="font-semibold text-sm sm:text-base text-stone-900 dark:text-stone-100">
                  {selectedLocSvc.name} · {pricingBreakdown.isVipApplied ? tr('VIP Lounge', 'جناح VIP') : tr('Standard', 'قياسي')}
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {chosenBarberName}{' '}
                  · {formatDurationUi(totalDurationMinutes)} ·{' '}
                  {bookingLocation === 'home' ? tr('Home Service', 'خدمة منزلية') : tr('In-Shop', 'في الصالون')}
                  {selectedAddOns.length > 0 ? ` · +${selectedAddOns.length} ${tr('add-on', 'إضافات')}` : ''}
                  {selectedStyleTitle ? ` · ${selectedStyleTitle}` : ''}
                </p>
              </div>
            </div>
            <div className="text-start sm:text-end border-t sm:border-t-0 pt-2 sm:pt-0 border-stone-100 dark:border-stone-800">
              <p className="text-xs font-semibold uppercase text-stone-400">{tr('Selected Slot', 'الموعد المختار')}</p>
              <p className="text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums" dir="ltr">
                {selectedDate} · {selectedTime} – {getExpectedEndTime(selectedTime, totalDurationMinutes)}
              </p>
            </div>
          </div>

          {!selectedDateAvailability.bookable && (
            <div
              data-testid="booking-holiday-warning"
              role="alert"
              className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/85 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <CalendarX className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs sm:text-sm space-y-0.5">
                  <p className="font-semibold">
                    {selectedDateAvailability.holiday
                      ? `${tr('Shop Holiday:', 'إجازة الصالون:')} ${selectedDateAvailability.holiday.name}`
                      : tr('Shop Closed on Selected Date', 'الصالون مغلق في التاريخ المختار')}
                  </p>
                  <p className="text-amber-800/90 dark:text-amber-300/90">
                    {selectedDateAvailability.reason}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedTime('');
                  setFormError(null);
                  setStep(3);
                }}
                className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-900 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 shrink-0 cursor-pointer"
              >
                {tr('Choose Another Date', 'اختر تاريخاً آخر')}
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormError(null);
              if (!selectedDateAvailability.bookable) {
                setFormError(
                  selectedDateAvailability.reason ||
                    tr(`Bookings cannot be finalized on ${selectedDate}. Please choose another date.`, `لا يمكن إتمام الحجز بتاريخ ${selectedDate}. يرجى اختيار تاريخ آخر.`)
                );
                return;
              }
              if (!customerName.trim() || customerName.trim().length < 2) {
                setFormError(tr('Please enter your full name.', 'يرجى إدخال اسمك الكامل.'));
                return;
              }
              if (!customerPhone.trim() || customerPhone.trim().length < 7) {
                setFormError(tr('Please enter a valid phone number for appointment reminders.', 'يرجى إدخال رقم جوال صحيح لتنبيهات الموعد.'));
                return;
              }
              if (bookingLocation === 'home' && homeAddress.trim().length < 6) {
                setFormError(tr('Please enter your full street address for the Home Service visit.', 'يرجى إدخال عنوانك التفصيلي للزيارة المنزلية.'));
                return;
              }
              if (reminderPrefEmail && (!customerEmail.trim() || !customerEmail.includes('@'))) {
                setFormError(tr('Please enter a valid email address for Email reminders, or uncheck Email reminders.', 'يرجى إدخال بريد إلكتروني صحيح أو إلغاء تحديد تنبيهات البريد.'));
                return;
              }
              saveCustomerPhone(customerPhone.trim());
              setStep(5);
            }}
            className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-7 space-y-5"
          >
            <div>
              <h2 className="font-display text-xl font-bold text-stone-900 dark:text-stone-100">
                {tr('Your Contact Details', 'بيانات التواصل')}
              </h2>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-1">
                {tr(
                  'We use this information to send appointment reminders and link this booking to your device.',
                  'نستخدم هذه البيانات لإرسال تذكيرات الموعد وربط هذا الحجز بجهازك.'
                )}
              </p>
            </div>

            {formError && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
                {formError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="customer-name"
                  className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5"
                >
                  {tr('Full Name', 'الاسم الكامل')}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-stone-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="customer-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={tr('e.g. Saud Al-Mansour', 'مثال: سعود المنصور')}
                    className="w-full min-h-[48px] ps-10 pe-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="customer-phone"
                  className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5"
                >
                  {tr(`Phone Number (${BRAND.reminders.channel} reminders)`, 'رقم الجوال (لتنبيهات الموعد)')}
                </label>
                <input
                  id="customer-phone"
                  type="tel"
                  dir="ltr"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="e.g. +966 55 123 4567"
                  className="w-full min-h-[48px] px-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 text-base focus:outline-none focus:ring-2 focus:ring-amber-500 text-start"
                />
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5">
                  {tr(
                    "We'll send booking confirmation and 24h/2h reminders to this number.",
                    'سنرسل تأكيد الحجز والتذكيرات قبل الموعد إلى هذا الرقم.'
                  )}
                </p>
              </div>

              {bookingLocation === 'home' && (
                <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-4">
                  <div>
                    <label
                      htmlFor="home-address"
                      className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5"
                    >
                      {tr('Home / Office Street Address (Home Service)', 'عنوان المنزل / المكتب (للخدمة المنزلية)')}
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-amber-600 absolute start-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="home-address"
                        type="text"
                        required
                        value={homeAddress}
                        onChange={(e) => setHomeAddress(e.target.value)}
                        placeholder={tr('e.g. 2761 Abi Jafar Al Mansour St, Ghirnatah, Riyadh', 'مثال: حي غرناطة، شارع أبي جعفر المنصور، الرياض')}
                        className="w-full min-h-[48px] ps-10 pe-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                      {tr('Covered zones:', 'الأحياء المشمولة:')} {homeServiceZones} · {tr('Call-out fee:', 'رسوم التوصيل:')} {BRAND.currencySymbol}
                      {pricingBreakdown.homeFee.toLocaleString()}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="home-landmark"
                      className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5"
                    >
                      {tr('Building / Villa / Nearest Landmark (Optional)', 'رقم الفيلا / رمز الدخول / أقرب معلم (اختياري)')}
                    </label>
                    <input
                      id="home-landmark"
                      type="text"
                      value={homeLandmark}
                      onChange={(e) => setHomeLandmark(e.target.value)}
                      placeholder={tr('e.g. Villa 12, near Granada Mall', 'مثال: فيلا 12، بالقرب من غرناطة مول')}
                      className="w-full min-h-[48px] px-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="customer-email"
                  className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5"
                >
                  {tr('Email Address (Optional — receipts & special offers)', 'البريد الإلكتروني (اختياري — للإيصالات والعروض)')}
                </label>
                <input
                  id="customer-email"
                  type="email"
                  dir="ltr"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[48px] px-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 text-base focus:outline-none focus:ring-2 focus:ring-amber-500 text-start"
                />
              </div>

              <div>
                <label
                  htmlFor="customer-notes"
                  className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5"
                >
                  {tr('Customer Notes (Optional)', 'ملاحظات للحلاق (اختياري)')}
                </label>
                <textarea
                  id="customer-notes"
                  rows={3}
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  placeholder={tr('Share haircut preferences, sensitive skin, fade height, or special instructions for your barber...', 'شارك تفضيلات القصة، درجة التدريج، أو أي ملاحظات خاصة لحلاقك...')}
                  className="w-full p-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Customer Reminder Channel Selection */}
              <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 space-y-3">
                <div>
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <BellRing className="w-4 h-4 text-amber-500" />
                    <span>{tr('Booking Alerts & Reminders', 'تنبيهات وتذكيرات الموعد')}</span>
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {tr('Choose how to receive appointment updates · Shop time:', 'اختر طريقة استلام التحديثات · توقيت الصالون:')}{' '}
                    {settings.reminderConfig?.timezone || DEFAULT_SHOP_TIMEZONE}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={reminderPrefPush}
                        onChange={(e) => setReminderPrefPush(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-amber-500 rounded shrink-0 cursor-pointer"
                      />
                      <div>
                        <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 block">
                          {tr('In-App Alert Bar & Booking Sound', 'شريط التنبيهات داخل التطبيق والصوت')}
                        </span>
                        <span className="text-[11px] text-stone-500 dark:text-stone-400 block">
                          {tr('Shows live booking, reschedule, and status alerts inside the app.', 'يعرض تنبيهات الحجز وتحديثات الحالة مباشرة داخل التطبيق.')}
                          {browserNotifStatus === 'granted'
                            ? tr(' Browser pop-ups are also enabled on this device.', ' إشعارات المتصفح مفعّلة أيضاً على هذا الجهاز.')
                            : browserNotifStatus === 'denied'
                            ? tr(' Browser pop-ups are blocked by your browser or embedded view.', ' إشعارات المتصفح محظورة في الإعدادات الحالية.')
                            : ''}
                        </span>
                      </div>
                    </label>

                    {browserNotifStatus === 'default' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await enablePushNotificationsOnDevice({
                            role: 'customer',
                            customerPhone: customerPhone.trim(),
                          });
                          setBrowserNotifStatus(res.permission);
                          if (res.permission === 'granted') {
                            setReminderPrefPush(true);
                            if (res.token) setCustomerPushToken(res.token);
                            setCustomerPushFeedback(tr('Browser pop-ups enabled on this device.', 'تم تفعيل إشعارات المتصفح على هذا الجهاز.'));
                          } else {
                            setCustomerPushFeedback(
                              tr('Browser pop-ups unavailable in this view — in-app alerts remain active.', 'إشعارات المتصفح غير متاحة هنا — التنبيهات داخل التطبيق نشطة.')
                            );
                          }
                        }}
                        className="min-h-[34px] px-3 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 cursor-pointer shrink-0"
                      >
                        {tr('Enable Browser Pop-ups', 'تفعيل إشعارات المتصفح')}
                      </button>
                    )}

                    {browserNotifStatus === 'granted' && (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {tr('Browser Pop-ups Ready', 'إشعارات المتصفح جاهزة')}
                      </span>
                    )}
                  </div>

                  {customerPushFeedback && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 px-1">
                      {customerPushFeedback}
                    </p>
                  )}

                  <label className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reminderPrefEmail}
                      onChange={(e) => setReminderPrefEmail(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-amber-500 rounded shrink-0 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 block">
                        {tr('Email Confirmation & Reminder', 'تأكيد وتذكير بالبريد الإلكتروني')}{' '}
                        {customerEmail.trim() ? `(${customerEmail.trim()})` : tr('(Enter Email above)', '(أدخل البريد أعلاه)')}
                      </span>
                      <span className="text-[11px] text-stone-500 dark:text-stone-400">
                        {tr('Sends booking receipt and appointment reminder emails to your inbox.', 'يرسل إيصال الحجز ورسائل التذكير إلى بريدك الإلكتروني.')}
                      </span>
                    </div>
                  </label>

                  {featureFlags.whatsappCloudReminders && (
                    <label className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={reminderPrefWhatsapp}
                        onChange={(e) => setReminderPrefWhatsapp(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-amber-500 rounded shrink-0 cursor-pointer"
                      />
                      <div>
                        <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 block">
                          {tr('WhatsApp Utility Reminder', 'تنبيه واتساب التلقائي')} ({customerPhone.trim() || tr('Phone above', 'الرقم أعلاه')})
                        </span>
                        <span className="text-[11px] text-stone-500 dark:text-stone-400">
                          {tr('Sends WhatsApp reminder updates to your phone when enabled by the shop.', 'يرسل تحديثات التذكير عبر واتساب عند التفعيل من الصالون.')}
                        </span>
                      </div>
                    </label>
                  )}
                </div>
              </div>
            </div>

            {/* Prominent navigation button to Review & Payment */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={!selectedDateAvailability.bookable}
                className="w-full min-h-[52px] rounded-xl font-bold text-base text-white bg-amber-600 flex items-center justify-center gap-2 transition-all hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed shadow-md active:scale-[0.99] cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <span>{tr('Continue to Review & Payment', 'المتابعة للمراجعة والدفع')}</span>
                <ChevronRight className="w-5 h-5 stroke-[2.5] rtl:rotate-180" />
              </button>
            </div>
          </form>
        </section>
        );
      })()}

      {/* STEP 5: REVIEW & PAYMENT (DEDICATED STEP FOR PAYMENT & CHECKOUT CTA) */}
      {step === 5 && selectedService && (() => {
        const locSvc = localizeService(selectedService.id, selectedService.name, selectedService.description);
        const selStaff = settings.staff.find((s) => s.id === selectedBarberId);
        const locStaff = selStaff ? localizeStaff(selStaff.id, selStaff.name, selStaff.role, selStaff.specialty) : null;
        return (
        <section aria-label="Review booking and choose payment method" className="space-y-6">
          {!selectedDateAvailability.bookable && (
            <div
              data-testid="booking-holiday-warning"
              role="alert"
              className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/85 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <CalendarX className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs sm:text-sm space-y-0.5">
                  <p className="font-semibold">
                    {selectedDateAvailability.holiday
                      ? `${tr('Shop Holiday:', 'إجازة الصالون:')} ${selectedDateAvailability.holiday.name}`
                      : tr('Shop Closed on Selected Date', 'الصالون مغلق في التاريخ المختار')}
                  </p>
                  <p className="text-amber-800/90 dark:text-amber-300/90">
                    {selectedDateAvailability.reason}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedTime('');
                  setFormError(null);
                  setStep(3);
                }}
                className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-900 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 shrink-0 cursor-pointer"
              >
                {tr('Choose Another Date', 'اختر تاريخاً آخر')}
              </button>
            </div>
          )}

          {formError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          {/* 1. Complete Booking Summary */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
              <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
                {tr('Booking Summary', 'ملخص الحجز')}
              </h2>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="text-xs font-semibold text-amber-600 hover:underline cursor-pointer"
              >
                {tr('Edit Contact Details', 'تعديل بيانات التواصل')}
              </button>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-stone-500 dark:text-stone-400">{tr('Service', 'الخدمة')}</span>
                <span className="font-medium text-stone-900 dark:text-stone-100 text-end">
                  {locSvc.name} ({pricingBreakdown.isVipApplied ? tr('VIP Lounge', 'جناح VIP') : tr('Standard', 'القياسية')} ·{' '}
                  {formatDurationUi(totalDurationMinutes)})
                </span>
              </div>
              {selectedAddOns.length > 0 && (
                <div className="flex justify-between gap-3">
                  <span className="text-stone-500 dark:text-stone-400">{tr('Add-Ons', 'الإضافات')}</span>
                  <span className="font-medium text-stone-900 dark:text-stone-100 text-end">
                    {selectedAddOns.map((a) => localizeAddon(a.id, a.name, a.description).name).join('، ')}
                  </span>
                </div>
              )}
              {selectedStyleTitle && (
                <div className="flex justify-between gap-3">
                  <span className="text-stone-500 dark:text-stone-400">{tr('Lookbook Style', 'إطلالة المعرض')}</span>
                  <span className="font-medium text-stone-900 dark:text-stone-100 text-end">
                    {selectedStyleTitle}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <span className="text-stone-500 dark:text-stone-400">{tr('Location', 'الموقع')}</span>
                <span className="font-medium text-stone-900 dark:text-stone-100 text-end">
                  {bookingLocation === 'home'
                    ? `${tr('Home Service', 'خدمة منزلية')} (${homeAddress})`
                    : `${tr('In-Shop', 'في الصالون')} (${shopAddress})`}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-stone-500 dark:text-stone-400">{tr('Barber', 'الحلاق')}</span>
                <span className="font-medium text-stone-900 dark:text-stone-100 text-end">
                  {selectedBarberId === 'any'
                    ? tr('Any Available Barber', 'أي حلاق متاح')
                    : locStaff?.name}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-stone-500 dark:text-stone-400">{tr('Date & Time Window', 'التاريخ ووقت الموعد')}</span>
                <span dir="ltr" className="font-medium text-stone-900 dark:text-stone-100 tabular-nums text-end">
                  {selectedDate} · {selectedTime} – {getExpectedEndTime(selectedTime, totalDurationMinutes)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-stone-500 dark:text-stone-400">{tr('Total Expected Duration', 'المدة الإجمالية المتوقعة')}</span>
                <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums text-end">
                  {formatDurationUi(totalDurationMinutes)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-stone-500 dark:text-stone-400">{tr('Customer', 'العميل')}</span>
                <span className="font-medium text-stone-900 dark:text-stone-100 text-end">
                  {customerName} (<span dir="ltr">{customerPhone}</span>)
                </span>
              </div>
              {customerNotes.trim() && (
                <div className="flex justify-between gap-3 pt-1 border-t border-stone-100 dark:border-stone-800">
                  <span className="text-stone-500 dark:text-stone-400 shrink-0">{tr('Customer Notes', 'ملاحظات العميل')}</span>
                  <span className="font-medium text-stone-900 dark:text-stone-100 text-end">
                    {customerNotes.trim()}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 2. Payment Method Selector */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
              {isDepositRequired ? tr('Select Payment Method', 'اختر طريقة الدفع') : tr('Booking Payment', 'دفع الحجز')}
            </h2>

            {!isDepositRequired && (
              <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-1">
                <p className="font-semibold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-600" />
                  <span>{tr('No Initial Deposit Required — Pay at Appointment', 'لا يتطلب عربوناً مسبقاً — ادفع عند الموعد')}</span>
                </p>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  {tr('Initial booking deposits are currently waived. Pay', 'العربون المسبق مُعفى حالياً. يمكنك دفع')}{' '}
                  {BRAND.currencySymbol}
                  {(finalServicePrice + activeTipAmount).toLocaleString()}{' '}
                  {bookingLocation === 'home'
                    ? tr('at your home session.', 'عند الزيارة المنزلية.')
                    : tr('when you arrive at the shop.', 'عند وصولك للصالون.')}
                </p>
              </div>
            )}

            <div className="space-y-3">
              {/* Option A: Paystack Online */}
              {paymentMethodsConfig.paystack && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('deposit')}
                  className={`w-full text-start p-4 rounded-xl border transition-all flex items-start gap-3.5 cursor-pointer ${
                    effectivePaymentMethod === 'deposit'
                      ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 ring-1 ring-amber-500'
                      : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-stone-300'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                      effectivePaymentMethod === 'deposit'
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    {effectivePaymentMethod === 'deposit' && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm sm:text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-amber-600" />
                        {isDepositRequired
                          ? depositType === 'fixed'
                            ? tr(`Pay ${BRAND.currencySymbol}${depositAmount.toLocaleString()} Booking Deposit`, `دفع عربون الحجز ${BRAND.currencySymbol}${depositAmount.toLocaleString()}`)
                            : tr(`Pay ${settings.depositPercentage}% Deposit Now`, `دفع عربون ${settings.depositPercentage}% الآن`)
                          : tr('Pay Full Amount Online', 'الدفع الكامل إلكترونياً')}
                      </span>
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {tr('Instant Confirmation', 'تأكيد فوري')}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
                      {isDepositRequired
                        ? tr(
                            `Pay ${BRAND.currencySymbol}${depositAmount.toLocaleString()} online (Cards / Transfer). Remaining ${BRAND.currencySymbol}${Math.max(0, finalServicePrice - depositAmount).toLocaleString()} is paid ${bookingLocation === 'home' ? 'at your home session' : 'in the shop'}.`,
                            `ادفع ${BRAND.currencySymbol}${depositAmount.toLocaleString()} إلكترونياً، والمتبقي ${BRAND.currencySymbol}${Math.max(0, finalServicePrice - depositAmount).toLocaleString()} يُدفع ${bookingLocation === 'home' ? 'في المنزل' : 'في الصالون'}.`
                          )
                        : tr(
                            `Optionally settle the full ${BRAND.currencySymbol}${paystackChargeAmount.toLocaleString()} upfront online.`,
                            `يمكنك سداد كامل المبلغ ${BRAND.currencySymbol}${paystackChargeAmount.toLocaleString()} مقدماً إلكترونياً.`
                          )}
                    </p>
                  </div>
                </button>
              )}

              {/* Option B: Direct Bank Transfer */}
              {paymentMethodsConfig.bankTransfer && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('bank_transfer')}
                  className={`w-full text-start p-4 rounded-xl border transition-all flex items-start gap-3.5 cursor-pointer ${
                    effectivePaymentMethod === 'bank_transfer'
                      ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 ring-1 ring-amber-500'
                      : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-stone-300'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                      effectivePaymentMethod === 'bank_transfer'
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    {effectivePaymentMethod === 'bank_transfer' && (
                      <Check className="w-3 h-3 stroke-[3]" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm sm:text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-amber-600" />
                        {tr('Direct Bank Transfer', 'تحويل بنكي مباشر')}
                      </span>
                      <span className="text-xs font-semibold text-stone-600 dark:text-stone-400 shrink-0">
                        {tr('Verify at Desk', 'تأكيد في الاستقبال')}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
                      {tr('Transfer', 'حوّل')}{' '}
                      {isDepositRequired
                        ? `${BRAND.currencySymbol}${depositAmount.toLocaleString()} ${tr('deposit', 'عربون')}`
                        : `${BRAND.currencySymbol}${(finalServicePrice + activeTipAmount).toLocaleString()}`}{' '}
                      {tr('to', 'إلى')} <strong className="text-stone-800 dark:text-stone-200">{paymentMethodsConfig.bankAccountDetails}</strong>.
                    </p>
                  </div>
                </button>
              )}

              {/* Option C: Pay on Arrival */}
              {(paymentMethodsConfig.payOnArrival || !isDepositRequired) && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('arrival')}
                  className={`w-full text-start p-4 rounded-xl border transition-all flex items-start gap-3.5 cursor-pointer ${
                    effectivePaymentMethod === 'arrival'
                      ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 ring-1 ring-amber-500'
                      : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-stone-300'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                      effectivePaymentMethod === 'arrival'
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    {effectivePaymentMethod === 'arrival' && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm sm:text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-amber-600" />
                        {isDepositRequired
                          ? tr('Pay Full Amount on Arrival', 'الدفع كاملاً عند الوصول')
                          : tr('Pay at Appointment (No Upfront Deposit)', 'الدفع عند الموعد (بدون عربون)')}
                      </span>
                      <span className="text-xs font-semibold text-stone-600 dark:text-stone-400 shrink-0">
                        {bookingLocation === 'home' ? tr('Pay at Session', 'الدفع بالجلسة') : tr('Pay in Shop', 'الدفع بالصالون')}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
                      {tr('No upfront payment needed today. Pay', 'لا يلزم دفع مسبق اليوم. ادفع')} {BRAND.currencySymbol}
                      {(finalServicePrice + activeTipAmount).toLocaleString()}{' '}
                      {bookingLocation === 'home'
                        ? tr('via cash, Mada, or transfer when your barber arrives.', 'نقداً أو مدى أو تحويل عند وصول الحلاق.')
                        : tr('via cash, Mada, or transfer when you arrive.', 'نقداً أو مدى أو تحويل عند وصولك.')}
                    </p>
                  </div>
                </button>
              )}
            </div>
          </div>

          {/* 3. Promo or Referral Code */}
          {(featureFlags.promoCodes || featureFlags.referralProgram) && (
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Tag className="w-4 h-4 text-amber-600" />
                <span>
                  {featureFlags.promoCodes && featureFlags.referralProgram
                    ? tr('Promo or Referral Code', 'كود الخصم أو الإحالة')
                    : featureFlags.promoCodes
                    ? tr('Promo Code', 'كود الخصم')
                    : tr('Friend Referral Code', 'كود دعوة صديق')}
                </span>
              </h2>
              {featureFlags.promoCodes &&
                !appliedPromo &&
                (settings.promoCodes || []).some((p) => p.active) && (
                  <span className="text-xs text-stone-500 dark:text-stone-400">
                    {tr('Try', 'جرّب')}{' '}
                    {(settings.promoCodes || [])
                      .filter((p) => p.active)
                      .slice(0, 2)
                      .map((p) => p.code)
                      .join(' · ')}
                  </span>
                )}
            </div>

            {appliedPromo ? (
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 text-xs">
                <div>
                  <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300">
                    {appliedPromo.code}
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400 ms-2">
                    {appliedPromo.label} (-{BRAND.currencySymbol}
                    {appliedPromo.discountAmount.toLocaleString()})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedPromo(null);
                    setPromoInput('');
                    setPromoError(null);
                    setReferralDismissed(true);
                  }}
                  className="font-semibold text-stone-600 dark:text-stone-300 hover:underline cursor-pointer"
                >
                  {tr('Remove', 'إزالة')}
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  dir="ltr"
                  aria-label="Promo or referral code"
                  placeholder={featureFlags.promoCodes ? tr('Enter code (e.g. FIRSTCUT)', 'أدخل الكود (مثال: FIRSTCUT)') : tr('Enter SC-REF code', 'أدخل كود SC-REF')}
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm uppercase text-stone-900 dark:text-stone-100 text-start"
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  className="min-h-[44px] px-4 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {tr('Apply', 'تطبيق')}
                </button>
              </div>
            )}

            {promoError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{promoError}</p>
            )}
          </div>
          )}

          {/* 3a. Digital Gift Card / Cut Voucher */}
          {featureFlags.giftCards && (
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Gift className="w-4 h-4 text-amber-600" />
                  <span>{tr('Digital Gift Card / Voucher', 'بطاقة الهدية الرقمية')}</span>
                </h2>
                {giftCardEval.valid && giftCardEval.card && (
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {tr('Balance:', 'الرصيد:')} {BRAND.currencySymbol}
                    {giftCardEval.card.remainingBalance.toLocaleString()}
                  </span>
                )}
              </div>

              {giftCardEval.valid && giftCardEval.card ? (
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 text-xs">
                  <div>
                    <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300">
                      {giftCardEval.card.code}
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 ms-2 tabular-nums">
                      -{BRAND.currencySymbol}
                      {giftCardAmountUsed.toLocaleString()} {tr('applied', 'مخصومة')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedGiftCardCode('');
                      setGiftCardInput('');
                      setGiftCardError(null);
                    }}
                    className="font-semibold text-stone-600 dark:text-stone-300 hover:underline cursor-pointer"
                  >
                    {tr('Remove', 'إزالة')}
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    aria-label="Gift card code"
                    placeholder={tr('Enter SC-GIFT-XXXX', 'أدخل رمز SC-GIFT-XXXX')}
                    value={giftCardInput}
                    onChange={(e) => setGiftCardInput(e.target.value)}
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm uppercase text-stone-900 dark:text-stone-100 text-start"
                  />
                  <button
                    type="button"
                    onClick={handleApplyGiftCard}
                    className="min-h-[44px] px-4 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {tr('Redeem', 'استرداد')}
                  </button>
                </div>
              )}

              {giftCardError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{giftCardError}</p>
              )}
            </div>
          )}

          {/* 3b. Redeem Loyalty Points & Referral Credits */}
          {currentMember &&
            (featureFlags.loyaltyPoints ||
              (featureFlags.referralProgram && loyalty.availableReferralCredits > 0)) && (
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                    <Coins className="w-4 h-4 text-amber-600" />
                    <span>
                      {featureFlags.loyaltyPoints
                        ? tr('Redeem Loyalty Points & Credits', 'استبدال نقاط الولاء والرصيد')
                        : tr('Redeem Referral Credits', 'استخدام رصيد الإحالة')}
                    </span>
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                    {featureFlags.loyaltyPoints && (
                      <>
                        {tr('Balance:', 'الرصيد:')} <strong>{loyalty.availablePoints.toLocaleString()} {tr('pts', 'نقطة')}</strong> ({tr('worth', 'بقيمة')}{' '}
                        {BRAND.currencySymbol}
                        {loyalty.pointsWorthNgn.toLocaleString()})
                      </>
                    )}
                    {featureFlags.referralProgram && loyalty.availableReferralCredits > 0
                      ? `${featureFlags.loyaltyPoints ? ' · ' : ''}${BRAND.currencySymbol}${loyalty.availableReferralCredits.toLocaleString()} ${tr('referral credit', 'رصيد إحالة')}`
                      : ''}
                  </p>
                </div>
                {pointsRedeemed > 0 && (
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                    -{BRAND.currencySymbol}
                    {loyaltyDiscountAmount.toLocaleString()}
                  </span>
                )}
              </div>

              {featureFlags.loyaltyPoints &&
                (loyaltyRedemption.maxUsablePoints >= loyaltyConfig.minRedeemPoints ? (
                <div className="space-y-2">
                  <p className="text-xs text-stone-600 dark:text-stone-300">
                    {tr('Choose points to apply', 'اختر النقاط للتطبيق')} ({loyaltyConfig.minRedeemPoints} {tr('pts =', 'نقطة =')}{' '}
                    {BRAND.currencySymbol}
                    {Math.round(
                      (loyaltyConfig.minRedeemPoints * loyaltyConfig.nairaPer100Points) / 100
                    ).toLocaleString()}{' '}
                    {tr('off', 'خصم')}):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      0,
                      loyaltyConfig.minRedeemPoints,
                      loyaltyConfig.minRedeemPoints * 2,
                      loyaltyRedemption.maxUsablePoints,
                    ]
                      .filter(
                        (val, idx, arr) =>
                          (val === 0 ||
                            (val >= loyaltyConfig.minRedeemPoints &&
                              val <= loyaltyRedemption.maxUsablePoints)) &&
                          arr.indexOf(val) === idx
                      )
                      .map((ptsOption) => {
                        const previewOff = Math.min(
                          remainingAfterPromo,
                          Math.floor((ptsOption * loyaltyConfig.nairaPer100Points) / 100)
                        );
                        const isSelected = pointsRedeemed === ptsOption;
                        return (
                          <button
                            key={ptsOption}
                            type="button"
                            onClick={() => setPointsToRedeemInput(ptsOption)}
                            className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                              isSelected
                                ? 'bg-stone-900 dark:bg-amber-600 text-white border-transparent'
                                : 'bg-stone-50 dark:bg-stone-950 border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-200 hover:border-amber-500'
                            }`}
                          >
                            {ptsOption === 0
                              ? tr('Do not redeem', 'عدم الاستبدال')
                              : `${ptsOption.toLocaleString()} ${tr('pts', 'نقطة')} (-${BRAND.currencySymbol}${previewOff.toLocaleString()})`}
                          </button>
                        );
                      })}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  {loyalty.availablePoints < loyaltyConfig.minRedeemPoints
                    ? tr(
                        `Earn ${(loyaltyConfig.minRedeemPoints - loyalty.availablePoints).toLocaleString()} more points to unlock your next ${BRAND.currencySymbol}${Math.round(
                          (loyaltyConfig.minRedeemPoints * loyaltyConfig.nairaPer100Points) / 100
                        ).toLocaleString()} loyalty discount.`,
                        `اكسب ${(loyaltyConfig.minRedeemPoints - loyalty.availablePoints).toLocaleString()} نقطة إضافية لفتح خصم الولاء القادم بقيمة ${BRAND.currencySymbol}${Math.round(
                          (loyaltyConfig.minRedeemPoints * loyaltyConfig.nairaPer100Points) / 100
                        ).toLocaleString()}.`
                      )
                    : tr('Points cannot be redeemed on a zero-balance total.', 'لا يمكن استبدال النقاط على إجمالي صفري.')}
                </p>
              ))}

              {featureFlags.referralProgram && loyalty.availableReferralCredits > 0 && (
                <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                      {tr('Use Earned Referral Credits', 'استخدام رصيد الإحالة المكتسب')}
                    </p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                      {BRAND.currencySymbol}
                      {loyalty.availableReferralCredits.toLocaleString()} {tr('available from friend bookings', 'متاح من حجوزات الأصدقاء')}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={applyReferralCredits}
                    onClick={() => setApplyReferralCredits((prev) => !prev)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      applyReferralCredits
                        ? 'bg-emerald-600 text-white'
                        : 'border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {applyReferralCredits
                      ? `${tr('Applied', 'مُطبّق')} (-${BRAND.currencySymbol}${referralCreditUsed.toLocaleString()})`
                      : `${tr('Apply', 'تطبيق')} ${BRAND.currencySymbol}${Math.min(
                          loyalty.availableReferralCredits,
                          remainingAfterLoyalty
                        ).toLocaleString()}`}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 3c. Barber Appreciation Tip */}
          {featureFlags.barberTipping && (
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                    <Heart className="w-4 h-4 text-amber-600" />
                    <span>{tr('Barber Appreciation Tip', 'إكرامية تقدير للحلاق')}</span>
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {tr('Optional — 100% goes to', 'اختياري — تذهب 100% إلى')}{' '}
                    {selectedBarberId === 'any'
                      ? tr('your assigned barber', 'الحلاق المعيّن لك')
                      : locStaff?.name || tr('your barber', 'حلاقك')}
                    .
                  </p>
                </div>
                {activeTipAmount > 0 && (
                  <span className="text-xs font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                    +{BRAND.currencySymbol}
                    {activeTipAmount.toLocaleString()}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[0, 10, 20, 30].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setTipAmount(amt);
                      setCustomTipInput('');
                    }}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer tabular-nums ${
                      activeTipAmount === amt && !customTipInput
                        ? 'bg-stone-900 dark:bg-amber-600 text-white border-transparent'
                        : 'bg-stone-50 dark:bg-stone-950 border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-200 hover:border-amber-500'
                    }`}
                  >
                    {amt === 0 ? tr('No Tip', 'بدون إكرامية') : `+${BRAND.currencySymbol}${amt.toLocaleString()}`}
                  </button>
                ))}
                <input
                  type="number"
                  min={0}
                  step={5}
                  placeholder={tr('Custom tip', 'مبلغ مخصص')}
                  value={customTipInput}
                  onChange={(e) => {
                    setCustomTipInput(e.target.value);
                    setTipAmount(Math.max(0, Math.round(Number(e.target.value) || 0)));
                  }}
                  className="w-28 min-h-[38px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-xs tabular-nums"
                />
              </div>
            </div>
          )}

          {/* 2b. Quick Optional Service Add-Ons Customizer */}
          {availableAddOns.length > 0 && (
            <div
              data-testid="checkout-addons-panel"
              className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6 space-y-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-stone-900 dark:text-stone-100">
                    {tr('Optional Service Add-Ons', 'إضافات الخدمة الاختيارية')}
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {tr('Add beard trims, hot towel care, or color — updates price & total duration live.', 'أضف تشذيب اللحية أو المنشفة الساخنة — يتم تحديث السعر والمدة مباشرة.')}
                  </p>
                </div>
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                  {selectedAddOns.length > 0
                    ? `${selectedAddOns.length} ${tr('selected', 'محددة')} (+${BRAND.currencySymbol}${pricingBreakdown.addOnsTotal.toLocaleString()} · +${pricingBreakdown.addOnsDuration}${tr('m', ' د')})`
                    : `${tr('Total time:', 'الوقت الكلي:')} ${formatDurationUi(totalDurationMinutes)}`}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {availableAddOns.map((addon) => {
                  const isChecked = selectedAddonIds.includes(addon.id);
                  const locAddon = localizeAddon(addon.id, addon.name, addon.description);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => toggleAddon(addon.id)}
                      className={`text-start p-3 rounded-xl border transition-all flex items-center justify-between gap-2.5 cursor-pointer ${
                        isChecked
                          ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 ring-1 ring-amber-500'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-950 hover:border-amber-500/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            isChecked
                              ? 'border-amber-600 bg-amber-600 text-white'
                              : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs sm:text-sm font-medium text-stone-900 dark:text-stone-100 block truncate">
                            {locAddon.name}
                          </span>
                          <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                            +{addon.durationMinutes} {tr('mins', 'دقيقة')}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                        +{BRAND.currencySymbol}
                        {addon.price.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Final Price Breakdown & Dedicated Checkout CTA Area */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6 space-y-5">
            <div className="space-y-2 text-sm border-b border-stone-100 dark:border-stone-800 pb-4">
              <div className="flex justify-between">
                <span className="text-stone-600 dark:text-stone-400">
                  {pricingBreakdown.isVipApplied ? tr('VIP Service Price', 'سعر خدمة VIP') : tr('Service Price', 'سعر الخدمة')}
                </span>
                <span className="font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                  {BRAND.currencySymbol}
                  {pricingBreakdown.basePrice.toLocaleString()}
                </span>
              </div>
              {selectedAddOns.length > 0 && (
                <div className="flex justify-between gap-3">
                  <span className="text-stone-600 dark:text-stone-400 truncate">
                    {tr('Add-Ons', 'الإضافات')} ({selectedAddOns.map((a) => localizeAddon(a.id, a.name, a.description).name).join('، ')})
                  </span>
                  <span className="font-semibold text-stone-900 dark:text-stone-100 tabular-nums shrink-0">
                    +{BRAND.currencySymbol}
                    {pricingBreakdown.addOnsTotal.toLocaleString()}
                  </span>
                </div>
              )}
              {pricingBreakdown.homeFee > 0 && (
                <div className="flex justify-between">
                  <span className="text-stone-600 dark:text-stone-400">{tr('Home Service Call-Out Fee', 'رسوم الخدمة المنزلية')}</span>
                  <span className="font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                    +{BRAND.currencySymbol}
                    {pricingBreakdown.homeFee.toLocaleString()}
                  </span>
                </div>
              )}
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>{tr('Discount', 'الخصم')} ({appliedPromo?.code})</span>
                  <span className="font-semibold tabular-nums">
                    -{BRAND.currencySymbol}{discountAmount.toLocaleString()}
                  </span>
                </div>
              )}
              {loyaltyDiscountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>{tr('Loyalty Points Redeemed', 'استبدال نقاط الولاء')} ({pointsRedeemed.toLocaleString()} {tr('pts', 'نقطة')})</span>
                  <span className="font-semibold tabular-nums">
                    -{BRAND.currencySymbol}{loyaltyDiscountAmount.toLocaleString()}
                  </span>
                </div>
              )}
              {referralCreditUsed > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>{tr('Referral Credits Applied', 'رصيد الإحالة المطبق')}</span>
                  <span className="font-semibold tabular-nums">
                    -{BRAND.currencySymbol}{referralCreditUsed.toLocaleString()}
                  </span>
                </div>
              )}
              {giftCardAmountUsed > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>{tr('Gift Card', 'بطاقة هدية')} ({appliedGiftCardCode})</span>
                  <span className="font-semibold tabular-nums">
                    -{BRAND.currencySymbol}{giftCardAmountUsed.toLocaleString()}
                  </span>
                </div>
              )}
              {activeTipAmount > 0 && (
                <div className="flex justify-between">
                  <span className="text-stone-600 dark:text-stone-400">{tr('Barber Tip (100% to barber)', 'إكرامية الحلاق (100% للحلاق)')}</span>
                  <span className="font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                    +{BRAND.currencySymbol}{activeTipAmount.toLocaleString()}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1 border-t border-stone-100 dark:border-stone-800">
                <span className="text-stone-600 dark:text-stone-400">{tr('Total Expected Duration', 'المدة المتوقعة الكلية')}</span>
                <span
                  data-testid="checkout-total-duration"
                  className="font-semibold text-stone-900 dark:text-stone-100 tabular-nums"
                >
                  {formatDurationUi(totalDurationMinutes)} (<span dir="ltr">{selectedTime} – {getExpectedEndTime(selectedTime, totalDurationMinutes)}</span>)
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-stone-100 dark:border-stone-800">
                <span className="font-semibold text-stone-900 dark:text-stone-100">{tr('Final Total', 'الإجمالي النهائي')}</span>
                <span
                  data-testid="checkout-final-total"
                  className="font-bold text-stone-900 dark:text-stone-100 tabular-nums"
                >
                  {BRAND.currencySymbol}
                  {(finalServicePrice + activeTipAmount).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-600 dark:text-stone-400">{tr('Due Today', 'المستحق اليوم')}</span>
                <span className="font-bold text-amber-600 tabular-nums">
                  {effectivePaymentMethod === 'deposit'
                    ? `${BRAND.currencySymbol}${paystackChargeAmount.toLocaleString()}`
                    : effectivePaymentMethod === 'bank_transfer' && isDepositRequired
                    ? `${BRAND.currencySymbol}${depositAmount.toLocaleString()}`
                    : `${BRAND.currencySymbol}0`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-600 dark:text-stone-400">
                  {effectiveLocationForPricing === 'home'
                    ? tr('Due at Home Session', 'المستحق في الزيارة المنزلية')
                    : tr('Due at the Shop', 'المستحق عند الوصول للصالون')}
                </span>
                <span className="font-medium text-stone-800 dark:text-stone-200 tabular-nums">
                  {effectivePaymentMethod === 'deposit'
                    ? `${BRAND.currencySymbol}${Math.max(0, finalServicePrice + activeTipAmount - paystackChargeAmount).toLocaleString()}`
                    : `${BRAND.currencySymbol}${(finalServicePrice + activeTipAmount).toLocaleString()}`}
                </span>
              </div>
              {estimatedPointsEarned > 0 && (
                <div className="flex justify-between pt-1 border-t border-stone-100 dark:border-stone-800 text-xs text-amber-700 dark:text-amber-400">
                  <span>{tr('Loyalty Points (unlocked on completion)', 'نقاط الولاء (تُضاف عند إتمام الزيارة)')}</span>
                  <span className="font-semibold tabular-nums">
                    +{estimatedPointsEarned.toLocaleString()} {tr('pts', 'نقطة')}
                  </span>
                </div>
              )}
            </div>

            {/* Single Prominent Checkout CTA Button */}
            {effectivePaymentMethod === 'deposit' ? (
              <button
                type="button"
                disabled={isPaying || !selectedDateAvailability.bookable}
                onClick={handlePaystackCheckout}
                className="w-full min-h-[54px] rounded-xl font-bold text-base text-white bg-amber-600 flex items-center justify-center gap-2 transition-all hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed shadow-md active:scale-[0.99] cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <CreditCard className="w-5 h-5" />
                {isPaying
                  ? tr('Verifying Payment...', 'جارٍ التحقق من الدفع...')
                  : !selectedDateAvailability.bookable
                  ? tr('Selected Date Closed (Choose Another Day)', 'التاريخ المختار مغلق (اختر يوماً آخر)')
                  : isDepositRequired
                  ? tr(`Pay ${BRAND.currencySymbol}${depositAmount.toLocaleString()} Deposit Online`, `ادفع العربون ${BRAND.currencySymbol}${depositAmount.toLocaleString()} الآن`)
                  : tr(`Pay ${BRAND.currencySymbol}${paystackChargeAmount.toLocaleString()} Online`, `ادفع ${BRAND.currencySymbol}${paystackChargeAmount.toLocaleString()} إلكترونياً`)}
              </button>
            ) : effectivePaymentMethod === 'bank_transfer' ? (
              <button
                type="button"
                disabled={isPaying || !selectedDateAvailability.bookable}
                onClick={handlePayOnArrivalCheckout}
                className="w-full min-h-[54px] rounded-xl font-bold text-base text-white bg-emerald-600 flex items-center justify-center gap-2 transition-all hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed shadow-md active:scale-[0.99] cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <Building2 className="w-5 h-5" />
                <span>
                  {!selectedDateAvailability.bookable
                    ? tr('Selected Date Closed (Choose Another Day)', 'التاريخ المختار مغلق (اختر يوماً آخر)')
                    : tr('Confirm Booking (Direct Bank Transfer)', 'تأكيد الحجز (تحويل بنكي مباشر)')}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isPaying || !selectedDateAvailability.bookable}
                onClick={handlePayOnArrivalCheckout}
                className="w-full min-h-[54px] rounded-xl font-bold text-base text-white bg-emerald-600 flex items-center justify-center gap-2 transition-all hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed shadow-md active:scale-[0.99] cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                <Check className="w-5 h-5 stroke-[2.5]" />
                {!selectedDateAvailability.bookable
                  ? tr('Selected Date Closed (Choose Another Day)', 'التاريخ المختار مغلق (اختر يوماً آخر)')
                  : isDepositRequired
                  ? tr('Confirm Appointment & Pay on Arrival', 'تأكيد الموعد والدفع عند الوصول')
                  : tr('Confirm Booking (No Deposit Required)', 'تأكيد الحجز (بدون عربون)')}
              </button>
            )}

            <p className="text-xs text-center text-stone-500 dark:text-stone-400 flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              {tr('Secured Checkout · 256-bit SSL ·', 'دفع آمن · تشفير 256-bit ·')}{' '}
              {[
                reminderPrefPush
                  ? browserNotifStatus === 'granted'
                    ? tr('In-App & Browser', 'التطبيق والمتصفح')
                    : tr('In-App', 'داخل التطبيق')
                  : null,
                reminderPrefEmail && customerEmail.trim() ? tr('Email', 'البريد') : null,
                featureFlags.whatsappCloudReminders && reminderPrefWhatsapp ? tr('WhatsApp', 'واتساب') : null,
              ]
                .filter(Boolean)
                .join(' & ') || BRAND.reminders.channel}{' '}
              {tr('Alerts', 'تنبيهات')}
            </p>
          </div>
        </section>
        );
      })()}

      {/* STEP 6: CONFIRMATION SCREEN */}
      {step === 6 && confirmedBooking && (() => {
        const confSvc = localizeService(confirmedBooking.serviceId, confirmedBooking.serviceName, '');
        const confBarber = localizeStaff(confirmedBooking.barberId, confirmedBooking.barberName, '');
        return (
        <section
          aria-label="Booking confirmed"
          className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 sm:p-8 text-center space-y-6"
        >
          <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <Check className="w-7 h-7" />
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              {tr('Booking Confirmed', 'تم تأكيد الحجز')}
            </p>
            <h2 className="font-display text-xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100 mt-1">
              {tr(
                `You're all set, ${confirmedBooking.customerName.split(' ')[0]}!`,
                `كل شيء جاهز يا ${confirmedBooking.customerName.split(' ')[0]}!`
              )}
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-400 mt-2">
              {tr('Your booking code is', 'رمز حجزك هو')}{' '}
              <strong dir="ltr" className="font-mono text-stone-900 dark:text-stone-100">
                {confirmedBooking.code}
              </strong>
              .{' '}
              {tr('Booking alerts', 'تنبيهات الموعد')} ({[
                confirmedBooking.reminderChannels?.push ? tr('In-App', 'داخل التطبيق') : null,
                confirmedBooking.reminderChannels?.email ? tr('Email', 'البريد') : null,
                confirmedBooking.reminderChannels?.whatsapp ? tr('WhatsApp', 'واتساب') : null,
              ]
                .filter(Boolean)
                .join(' + ') || BRAND.reminders.channel}) {tr('are active for your visit.', 'مفعّلة لزيارتك.')}
            </p>
          </div>

          <div className="bg-stone-50 dark:bg-stone-950 rounded-xl p-4 text-start space-y-2 text-sm border border-stone-100 dark:border-stone-800">
            <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
              <Scissors className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {confSvc.name}
                {confirmedBooking.serviceTier === 'vip' ? ` (${tr('VIP Lounge', 'جناح VIP')})` : ''} {tr('with', 'مع')}{' '}
                {confBarber.name}
              </span>
            </div>
            {confirmedBooking.addOns && confirmedBooking.addOns.length > 0 && (
              <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
                <Check className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {tr('Add-Ons:', 'الإضافات:')}{' '}
                  {confirmedBooking.addOns.map((a) => localizeAddon(a.id, a.name, a.description).name).join('، ')}
                </span>
              </div>
            )}
            {confirmedBooking.styleReference && (
              <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
                <Crown className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{tr('Style:', 'القصة:')} {confirmedBooking.styleReference}</span>
              </div>
            )}
            <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300 tabular-nums flex-wrap">
              <Calendar className="w-4 h-4 text-amber-600 shrink-0" />
              <span dir="ltr">{confirmedBooking.date}</span>
              <Clock className="w-4 h-4 text-amber-600 ms-2 shrink-0" />
              <span>
                <span dir="ltr">{confirmedBooking.time} – {getExpectedEndTime(confirmedBooking.time, confirmedBooking.durationMinutes)}</span> ({formatDurationUi(confirmedBooking.durationMinutes)})
              </span>
            </div>
            {confirmedBooking.bookingLocation === 'home' && confirmedBooking.homeAddress && (
              <div className="flex items-start gap-2 text-stone-700 dark:text-stone-300">
                <MapPin className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                <span>
                  {tr('Home Service:', 'الخدمة المنزلية:')} {confirmedBooking.homeAddress}
                  {confirmedBooking.homeLandmark ? ` (${confirmedBooking.homeLandmark})` : ''}
                </span>
              </div>
            )}
            <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
              <User className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {confirmedBooking.customerName} (<span dir="ltr">{confirmedBooking.customerPhone}</span>)
              </span>
            </div>
            {confirmedBooking.customerNotes && (
              <div className="flex items-start gap-2 text-stone-700 dark:text-stone-300">
                <Check className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                <span>{tr('Notes:', 'الملاحظات:')} {confirmedBooking.customerNotes}</span>
              </div>
            )}
            {(confirmedBooking.pointsEarned || confirmedBooking.pointsRedeemed) && (
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 tabular-nums">
                <Coins className="w-4 h-4 shrink-0" />
                <span>
                  {confirmedBooking.pointsEarned
                    ? `+${confirmedBooking.pointsEarned.toLocaleString()} ${tr('loyalty points earned', 'نقطة ولاء مكتسبة')}`
                    : ''}
                  {confirmedBooking.pointsRedeemed
                    ? `${confirmedBooking.pointsEarned ? ' · ' : ''}${confirmedBooking.pointsRedeemed.toLocaleString()} ${tr('pts redeemed', 'نقطة مستبدلة')} (-${BRAND.currencySymbol}${(confirmedBooking.loyaltyDiscountAmount || 0).toLocaleString()})`
                    : ''}
                </span>
              </div>
            )}
          </div>

          {/* Express QR Check-In Pass */}
          <div
            data-testid="booking-confirm-qr-pass"
            className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-start"
          >
            <div className="space-y-1">
              <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-amber-600" />
                <span>{tr('Express QR Check-In Pass', 'بطاقة QR السريعة لتسجيل الوصول')}</span>
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                {tr(
                  `Show this QR pass when you arrive at ${shopName} so your barber can scan and check you in immediately.`,
                  `أبرز رمز QR هذا عند وصولك إلى ${shopName} ليتمكن الحلاق من مسحه وتسجيل وصولك فوراً.`
                )}
              </p>
              <p dir="ltr" className="text-[11px] font-mono text-stone-500 dark:text-stone-400 text-start">
                SC-CHECKIN:{confirmedBooking.code}
              </p>
            </div>
            <div className="p-2.5 bg-white rounded-xl border border-stone-200 self-center sm:self-auto shrink-0">
              <QRCodeSVG value={`SC-CHECKIN:${confirmedBooking.code}`} size={104} level="M" />
            </div>
          </div>

          {/* Calendar Sync (.ics) & Fresh-Cut Cycle */}
          {featureFlags.calendarAndCycle && (
            <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/60 space-y-3 text-start">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                    {tr('Calendar & Fresh-Cut Cycle', 'التقويم ودورة التجديد الدورية')}
                  </p>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                    {confirmedBooking.recutCycleDays
                      ? `${tr('Recommended next cut:', 'الموعد المقترح القادم:')} ${getNextRecommendedCutDate(
                          confirmedBooking.date,
                          confirmedBooking.recutCycleDays
                        )}`
                      : tr('Add appointment to calendar or pick your usual re-cut cycle.', 'أضف الموعد إلى التقويم أو اختر دورتك المعتادة لتجديد القصة.')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const ics = generateBookingICSContent(
                      confirmedBooking,
                      shopName,
                      shopAddress
                    );
                    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${confirmedBooking.code.toLowerCase()}.ics`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-semibold text-stone-800 dark:text-stone-200 hover:border-amber-500 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-amber-600" />
                  <span>{tr('Add to Calendar (.ics)', 'إضافة للتقويم (.ics)')}</span>
                </button>
              </div>
              {onSetRecutCycle && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200/70 dark:border-stone-800">
                  <span className="text-[11px] text-stone-500 dark:text-stone-400">
                    {tr('Remind cycle:', 'تذكير التجدد:')}
                  </span>
                  {[
                    { days: 14, label: tr('2 Weeks', 'أسبوعين') },
                    { days: 21, label: tr('3 Weeks', '3 أسابيع') },
                    { days: 30, label: tr('Monthly', 'شهرياً') },
                  ].map((opt) => (
                    <button
                      key={opt.days}
                      type="button"
                      onClick={() => {
                        onSetRecutCycle(confirmedBooking.id, opt.days);
                        setConfirmedBooking((prev) =>
                          prev ? { ...prev, recutCycleDays: opt.days } : prev
                        );
                      }}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        confirmedBooking.recutCycleDays === opt.days
                          ? 'bg-stone-900 dark:bg-amber-600 text-white border-transparent'
                          : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-amber-500'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Share & Earn Instant Referral Link Card */}
          {featureFlags.referralProgram && (
          <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/60 space-y-3 text-start">
            <div>
              <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {tr(
                    `Give a friend ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} off, earn ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} credit`,
                    `امنح صديقك خصم ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} واحصل على رصيد ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()}`
                  )}
                </span>
              </p>
              <div className="mt-2 flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800">
                <Link2 className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                <span dir="ltr" className="text-xs font-mono text-stone-600 dark:text-stone-300 truncate">
                  {loyalty.referralLink}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(loyalty.referralLink).catch(() => {});
                  }
                  setCopiedConfirmReferral('link');
                  setTimeout(() => setCopiedConfirmReferral(null), 2500);
                }}
                className="min-h-[38px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {copiedConfirmReferral === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{tr('Link Copied', 'تم نسخ الرابط')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{tr('Copy Referral Link', 'نسخ رابط الدعوة')}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  const msg = tr(
                    `Book at ${shopName} and get ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} off with my link: ${loyalty.referralLink}`,
                    `احجز في ${shopName} واحصل على خصم ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} عبر رابطي: ${loyalty.referralLink}`
                  );
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(msg).catch(() => {});
                  }
                  setCopiedConfirmReferral('code');
                  setTimeout(() => setCopiedConfirmReferral(null), 2500);
                }}
                className="min-h-[38px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {copiedConfirmReferral === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{tr('Invite Message Copied', 'تم نسخ رسالة الدعوة')}</span>
                  </>
                ) : (
                  <span>{tr('Copy Invite Message', 'نسخ رسالة الدعوة')} ({loyalty.referralCode})</span>
                )}
              </button>
            </div>
          </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => onOpenManage(confirmedBooking.code)}
              className="flex-1 min-h-[48px] px-4 rounded-xl font-semibold text-sm border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer"
            >
              {tr('Manage / Reschedule / Cancel', 'إدارة / تعديل / إلغاء الموعد')}
            </button>
            <button
              type="button"
              onClick={resetFlow}
              className="flex-1 min-h-[48px] px-4 rounded-xl font-semibold text-sm text-white bg-amber-600 shadow-sm transition-all hover:opacity-95 cursor-pointer"
              style={{ background: settings.accentColor || BRAND.colors.accent }}
            >
              {tr('Book Another Cut', 'احجز موعداً آخر')}
            </button>
          </div>
        </section>
        );
      })()}
      {/* Staff QR Check-In Scanner Modal */}
      {showQrScanner && onCheckInBooking && (
        <QrCheckInScanner
          bookings={bookings}
          onCheckInBooking={onCheckInBooking}
          onClose={() => setShowQrScanner(false)}
          accentColor={settings.accentColor}
        />
      )}

      {/* Service Style Preview Lightbox Modal */}
      {previewService && (() => {
        const previewVisual = resolveServiceVisualStyle(previewService, settings.styleGallery || []);
        const previewImg = previewVisual.imageUrl;
        const locPreviewSvc = localizeService(previewService.id, previewService.name, previewService.description);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${locPreviewSvc.name} ${tr('style preview', 'معاينة الخدمة')}`}
            onClick={() => setPreviewService(null)}
            className="fixed inset-0 z-50 bg-stone-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-md w-full rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden shadow-2xl"
            >
              <div className="relative aspect-[4/3] bg-stone-950">
                {previewImg && !brokenServiceImgIds[previewService.id] ? (
                  <img
                    src={previewImg}
                    alt={previewVisual.styleName || locPreviewSvc.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-[50%_20%]"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-stone-400">
                    <Scissors className="w-10 h-10" />
                  </div>
                )}
                <button
                  type="button"
                  aria-label={tr('Close style preview', 'إغلاق المعاينة')}
                  onClick={() => setPreviewService(null)}
                  className="absolute top-3 end-3 min-w-[40px] min-h-[40px] rounded-full bg-stone-950/75 text-white flex items-center justify-center hover:bg-stone-950 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                    {locPreviewSvc.name}
                  </h3>
                  {previewVisual.styleName && (
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                      {previewVisual.styleName}
                    </p>
                  )}
                  <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 mt-1">
                    {locPreviewSvc.description || previewVisual.styleDescription}
                  </p>
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mt-2 tabular-nums">
                    {BRAND.currencySymbol}
                    {getServicePricingBreakdown(
                      previewService,
                      effectiveTierForPricing,
                      'shop',
                      0
                    ).basePrice.toLocaleString()}{' '}
                    · {formatDurationUi(previewService.durationMinutes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const svc = previewService;
                    setPreviewService(null);
                    setSelectedService(svc);
                    if (svc.isVipOnly && featureFlags.vipPricing) setSelectedTier('vip');
                    setSelectedStyleTitle(previewVisual.styleName || '');
                    setStep(2);
                  }}
                  className="w-full min-h-[44px] rounded-xl text-sm font-bold text-white cursor-pointer"
                  style={{ background: settings.accentColor || BRAND.colors.accent }}
                >
                  {tr(`Select ${locPreviewSvc.name}`, `اختر ${locPreviewSvc.name}`)}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {previewGalleryItem && (() => {
        const locItem = localizeStyle(previewGalleryItem.id, previewGalleryItem.name, previewGalleryItem.description);
        return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${locItem.name} ${tr('gallery preview', 'معاينة المعرض')}`}
          onClick={() => setPreviewGalleryItem(null)}
          className="fixed inset-0 z-50 bg-stone-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden shadow-2xl"
          >
            <div className="relative aspect-[4/3] bg-stone-950">
              <img
                src={previewGalleryItem.imageUrl}
                alt={locItem.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-[50%_20%]"
              />
              <button
                type="button"
                aria-label={tr('Close style gallery preview', 'إغلاق معاينة المعرض')}
                onClick={() => setPreviewGalleryItem(null)}
                className="absolute top-3 end-3 min-w-[40px] min-h-[40px] rounded-full bg-stone-950/75 text-white flex items-center justify-center hover:bg-stone-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <h3 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                  {locItem.name}
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 mt-1">
                  {locItem.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const item = previewGalleryItem;
                  const matchedSvc =
                    (item.linkedServiceId &&
                      settings.services.find((s) => s.id === item.linkedServiceId)) ||
                    settings.services[0];
                  setPreviewGalleryItem(null);
                  setSelectedStyleTitle(locItem.name);
                  if (matchedSvc) {
                    setSelectedService(matchedSvc);
                    if (matchedSvc.isVipOnly && featureFlags.vipPricing) setSelectedTier('vip');
                    setStep(2);
                  }
                }}
                className="w-full min-h-[44px] rounded-xl text-sm font-bold text-white cursor-pointer"
                style={{ background: settings.accentColor || BRAND.colors.accent }}
              >
                {tr(`Book ${locItem.name}`, `احجز ${locItem.name}`)}
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
