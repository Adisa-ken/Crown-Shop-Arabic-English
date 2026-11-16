import { useState, useMemo, useEffect, useRef } from 'react';
import {
  Calendar,
  Clock,
  Crown,
  Download,
  Heart,
  MapPin,
  Search,
  CheckCircle2,
  Star,
  XCircle,
  MessageSquare,
  DollarSign,
  AlertCircle,
  ChevronRight,
  FileText,
  User,
  ShieldCheck,
  RefreshCw,
  Phone,
  QrCode,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { BRAND } from '../brand';
import type { Booking, ChatMessage, ShopSettings } from '../types';
import {
  findHolidayForDate,
  formatDurationSummary,
  generateBookingICSContent,
  generateTimeSlots,
  getBookingNetServiceTotal,
  getExpectedEndTime,
  getNextRecommendedCutDate,
  isDateClosed,
} from '../utils/booking';
import { resolveFeatureFlags } from '../utils/features';
import { useI18n } from '../i18n';
import {
  getSavedBookingIds,
  getSavedCustomerPhone,
  rememberBookingId,
  saveCustomerPhone,
} from '../utils/storage';
import { BookingChat } from './BookingChat';

interface ManageBookingProps {
  bookings: Booking[];
  settings: ShopSettings;
  chatMessages: ChatMessage[];
  initialCode?: string;
  onReschedule: (bookingId: string, newDate: string, newTime: string) => void;
  onCancel: (bookingId: string) => void;
  onCheckIn?: (bookingId: string) => void;
  onRequestRefund?: (bookingId: string, reason: string, bankDetails: string) => void;
  onSendMessage?: (msg: ChatMessage) => void;
  onMarkMessagesRead?: (bookingId: string, readerRole: 'customer' | 'barber') => void;
  onSubmitReview?: (bookingId: string, rating: number, reviewText: string) => void;
  onAddTip?: (bookingId: string, tipAmount: number) => void;
  onSetRecutCycle?: (bookingId: string, cycleDays: number) => void;
  onUpdateNotes?: (bookingId: string, customerNotes: string) => void;
  onBackToBook: () => void;
}

export function ManageBooking({
  bookings,
  settings,
  chatMessages,
  initialCode = '',
  onReschedule,
  onCancel,
  onCheckIn,
  onRequestRefund,
  onSendMessage,
  onMarkMessagesRead,
  onSubmitReview,
  onAddTip,
  onSetRecutCycle,
  onUpdateNotes,
  onBackToBook,
}: ManageBookingProps) {
  const {
    isAr,
    tr,
    shopName,
    shopAddress,
    localizeService,
    localizeStaff,
    localizeAddon,
    localizeStyle,
    localizeBookingStatus,
  } = useI18n();
  const formatDurationUi = (mins: number) =>
    isAr ? `${mins} دقيقة` : formatDurationSummary(mins);
  const featureFlags = useMemo(() => resolveFeatureFlags(settings), [settings]);

  // Device memory: get saved booking IDs and phone
  const [savedIds, setSavedIds] = useState<string[]>(() => getSavedBookingIds());
  const [savedPhone, setSavedPhone] = useState<string>(() => getSavedCustomerPhone());

  // Search override for cross-device lookup
  const [searchQuery, setSearchQuery] = useState(initialCode);
  const [showManualLookup, setShowManualLookup] = useState(false);

  // Active selected booking ID
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);

  // Action states
  const [rescheduleMode, setRescheduleMode] = useState(false);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const rescheduleSectionRef = useRef<HTMLDivElement | null>(null);

  // Chat toggle
  const [showChat, setShowChat] = useState(false);

  // Review & Tip draft states
  const [draftRating, setDraftRating] = useState<number>(5);
  const [draftReview, setDraftReview] = useState<string>('');
  const [customTipInput, setCustomTipInput] = useState<string>('');
  const [draftCustomerNotes, setDraftCustomerNotes] = useState<string>('');

  // Refund modal / form state
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [refundReason, setRefundReason] = useState('Change of schedule / cannot attend');
  const [refundBankDetails, setRefundBankDetails] = useState('');
  const [refundError, setRefundError] = useState<string | null>(null);

  // Find all auto-recognized customer bookings (by remembered IDs or remembered phone)
  const myBookings = useMemo(() => {
    const list = bookings.filter((b) => {
      if (savedIds.includes(b.id)) return true;
      if (savedPhone && b.customerPhone.replace(/\D/g, '') === savedPhone.replace(/\D/g, '')) return true;
      return false;
    });

    // If query typed, also match code or phone
    const clean = searchQuery.trim().toUpperCase();
    if (clean) {
      const match = bookings.filter(
        (b) =>
          b.code.toUpperCase() === clean ||
          b.id === searchQuery.trim() ||
          b.customerPhone.replace(/\D/g, '').includes(clean.replace(/\D/g, ''))
      );
      for (const m of match) {
        if (!list.some((item) => item.id === m.id)) {
          list.push(m);
        }
      }
    }

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [bookings, savedIds, savedPhone, searchQuery]);

  // Set default selected booking
  useEffect(() => {
    if (initialCode) {
      const found = bookings.find(
        (b) => b.code.toUpperCase() === initialCode.trim().toUpperCase() || b.id === initialCode
      );
      if (found) {
        setSelectedBookingId(found.id);
        rememberBookingId(found.id);
        return;
      }
    }

    if (!selectedBookingId && myBookings.length > 0) {
      setSelectedBookingId(myBookings[0].id);
    }
  }, [initialCode, bookings, myBookings, selectedBookingId]);

  const activeBooking = useMemo(() => {
    return bookings.find((b) => b.id === selectedBookingId) || myBookings[0] || null;
  }, [bookings, selectedBookingId, myBookings]);

  useEffect(() => {
    setDraftCustomerNotes(activeBooking?.customerNotes || '');
    setRescheduleMode(false);
    setRescheduleError(null);
    setSelectedTime('');
  }, [activeBooking?.id, activeBooking?.customerNotes]);

  const upcomingDays = useMemo(() => {
    const days: {
      dateStr: string;
      label: string;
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
      const label = d.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      const holiday = findHolidayForDate(dateStr, settings.holidayDates);
      days.push({
        dateStr,
        label,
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

  const availableSlots = useMemo(() => {
    if (!activeBooking || !selectedDate) return [];
    return generateTimeSlots(
      selectedDate,
      activeBooking.durationMinutes,
      activeBooking.barberId,
      settings.openingHours,
      settings.closedDays,
      settings.blockedDates,
      settings.staff,
      bookings,
      activeBooking.id,
      settings.holidayDates
    );
  }, [activeBooking, selectedDate, settings, bookings]);

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchQuery.trim().toUpperCase();
    if (!clean) return;

    const found = bookings.find(
      (b) =>
        b.code.toUpperCase() === clean ||
        b.id === searchQuery.trim() ||
        b.customerPhone.replace(/\D/g, '') === clean.replace(/\D/g, '')
    );

    if (found) {
      rememberBookingId(found.id);
      saveCustomerPhone(found.customerPhone);
      setSavedIds(getSavedBookingIds());
      setSavedPhone(found.customerPhone);
      setSelectedBookingId(found.id);
      setFeedback(tr(`Found booking for ${found.customerName} (${found.code})`, `تم العثور على حجز ${found.customerName} (${found.code})`));
      setShowManualLookup(false);
    } else {
      setFeedback(tr(`No appointment found for "${searchQuery.trim()}". Check the phone or code.`, `لم يتم العثور على موعد لـ "${searchQuery.trim()}". تأكد من رقم الجوال أو رمز الحجز.`));
    }
  };

  const handleConfirmReschedule = () => {
    setRescheduleError(null);
    if (!activeBooking || !selectedDate || !selectedTime) {
      setRescheduleError(tr('Please select a new date and time slot.', 'يرجى اختيار تاريخ ووقت جديد.'));
      return;
    }
    if (activeBooking.date === selectedDate && activeBooking.time === selectedTime) {
      setRescheduleError(tr('Choose a different date or time slot from your current appointment.', 'يرجى اختيار تاريخ أو وقت مختلف عن موعدك الحالي.'));
      return;
    }
    onReschedule(activeBooking.id, selectedDate, selectedTime);
    setRescheduleMode(false);
    setSelectedTime('');
    setFeedback(tr(`Rescheduled ${activeBooking.code} to ${selectedDate} at ${selectedTime}!`, `تم تعديل الموعد ${activeBooking.code} إلى ${selectedDate} الساعة ${selectedTime}!`));
  };

  const handleCancelBooking = () => {
    if (!activeBooking || activeBooking.status === 'cancelled') return;
    onCancel(activeBooking.id);
    setRescheduleMode(false);
    setFeedback(tr(`Booking ${activeBooking.code} has been cancelled.`, `تم إلغاء الحجز ${activeBooking.code}.`));
  };

  const handleSubmitRefund = (e: React.FormEvent) => {
    e.preventDefault();
    setRefundError(null);
    if (!activeBooking || activeBooking.refundStatus === 'requested' || activeBooking.refundStatus === 'refunded') {
      setShowRefundModal(false);
      return;
    }
    if (!refundBankDetails.trim() || refundBankDetails.trim().length < 8) {
      setRefundError(tr('Please enter your Bank Name, IBAN / Account Number, and Account Name.', 'يرجى إدخال اسم البنك ورقم الآيبان واسم صاحب الحساب.'));
      return;
    }

    if (onRequestRefund) {
      onRequestRefund(activeBooking.id, refundReason, refundBankDetails.trim());
    }
    setShowRefundModal(false);
    setFeedback(
      tr(
        `Refund requested for ${BRAND.currencySymbol}${activeBooking.depositAmount.toLocaleString()}. The shop will review and process your refund within 3–5 business days.`,
        `تم إرسال طلب استرداد بمبلغ ${BRAND.currencySymbol}${activeBooking.depositAmount.toLocaleString()}. سيقوم الصالون بمراجعته ومعالجته خلال 3 إلى 5 أيام عمل.`
      )
    );
  };

  const notFoundPrefixEn = 'No appointment found';
  const notFoundPrefixAr = 'لم يتم العثور على موعد';

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-6 py-4 sm:py-10">
      {/* Top Header */}
      <div className="mb-5 sm:mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100">
            {tr('My Appointments', 'مواعيدي')}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400">
            {tr(
              'View your bookings, check in on arrival, message your barber, or request refunds.',
              'استعرض حجوزاتك، سجل وصولك عند الحضور، راسل حلاقك، أو اطلب استرداد المبلغ.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowManualLookup((prev) => !prev)}
          className="self-start sm:self-auto min-h-[40px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-900 transition-colors flex items-center gap-1.5"
        >
          <Search className="w-3.5 h-3.5" />
          {showManualLookup
            ? tr('Hide Search', 'إخفاء البحث')
            : tr('Find via Phone/Code', 'البحث برقم الجوال أو الكود')}
        </button>
      </div>

      {/* Cross-device manual search drawer */}
      {showManualLookup && (
        <form
          onSubmit={handleManualSearch}
          className="mb-6 p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-3"
        >
          <p className="text-xs font-medium text-stone-600 dark:text-stone-400">
            {tr(
              'Looking for a booking made on a different device or phone?',
              'هل تبحث عن حجز تم من جهاز أو رقم آخر؟'
            )}
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              dir="ltr"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('Enter your Phone Number or Booking Code (e.g. SC-2041)', 'أدخل رقم الجوال أو رمز الحجز (مثال: SC-2041)')}
              className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100 text-start"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl text-white text-xs font-semibold shrink-0"
              style={{ background: settings.accentColor || BRAND.colors.accent }}
            >
              {tr('Lookup', 'بحث')}
            </button>
          </div>
        </form>
      )}

      {/* Global Toast Feedback */}
      {feedback && (
        <div
          className={`mb-6 p-4 rounded-2xl border flex items-start gap-3 ${
            feedback.startsWith(notFoundPrefixEn) || feedback.startsWith(notFoundPrefixAr)
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          {feedback.startsWith(notFoundPrefixEn) || feedback.startsWith(notFoundPrefixAr) ? (
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          )}
          <p className="text-sm font-medium">{feedback}</p>
        </div>
      )}

      {/* Empty State: No appointments recognized on this device */}
      {myBookings.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 sm:p-12 text-center space-y-4">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center text-white mx-auto shadow-md"
            style={{ background: settings.accentColor || BRAND.colors.accent }}
          >
            <Calendar className="w-7 h-7" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-stone-900 dark:text-stone-100">
              {tr('No Appointments Found On This Device', 'لا توجد مواعيد محفوظة على هذا الجهاز')}
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-400 mt-1 max-w-md mx-auto">
              {tr(
                'When you book a haircut or grooming session, it automatically appears right here without needing any code.',
                'عند حجز موعدك سيظهر هنا تلقائياً دون الحاجة لإدخال أي رمز.'
              )}
            </p>
          </div>
          <div className="pt-2 flex flex-col sm:flex-row justify-center gap-3">
            <button
              type="button"
              onClick={onBackToBook}
              className="min-h-[48px] px-6 rounded-xl font-semibold text-sm text-white shadow-sm"
              style={{ background: settings.accentColor || BRAND.colors.accent }}
            >
              {tr('Book an Appointment', 'احجز موعداً')}
            </button>
            <button
              type="button"
              onClick={() => setShowManualLookup(true)}
              className="min-h-[48px] px-5 rounded-xl font-semibold text-sm border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300"
            >
              {tr('Look Up Existing Booking', 'البحث عن حجز حالي')}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Multiple Bookings Switcher Pill Row */}
          {myBookings.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {myBookings.map((b) => {
                const isSelected = activeBooking?.id === b.id;
                const pillSvc = localizeService(b.serviceId, b.serviceName, '').name;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setSelectedBookingId(b.id);
                      setRescheduleMode(false);
                      setShowChat(false);
                      setFeedback(null);
                    }}
                    className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-all ${
                      isSelected
                        ? 'text-white border-transparent shadow-sm'
                        : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:border-amber-500'
                    }`}
                    style={
                      isSelected
                        ? { background: settings.accentColor || BRAND.colors.accent }
                        : undefined
                    }
                  >
                    <span>{pillSvc}</span>
                    <span className="opacity-75 ms-1.5 tabular-nums">· {b.date}</span>
                  </button>
                );
              })}
            </div>
          )}

          {activeBooking && (() => {
            const locSvc = localizeService(activeBooking.serviceId, activeBooking.serviceName, '');
            const locBarber = localizeStaff(activeBooking.barberId, activeBooking.barberName, '');
            return (
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 sm:p-7 shadow-xs space-y-5 sm:space-y-6">
              {/* Card Top: Code, Status & Service Info */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-stone-100 dark:border-stone-800 pb-5">
                <div>
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className="font-mono text-xs font-bold text-stone-500 dark:text-stone-400 bg-stone-100 dark:bg-stone-800 px-2.5 py-0.5 rounded-md" dir="ltr">
                      {activeBooking.code}
                    </span>

                    {/* Status Pill */}
                    {activeBooking.status === 'confirmed' && (
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-md flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {localizeBookingStatus('confirmed')}
                      </span>
                    )}
                    {activeBooking.status === 'completed' && (
                      <span className="text-xs font-bold text-stone-600 dark:text-stone-400 bg-stone-100 dark:bg-stone-800 px-2.5 py-0.5 rounded-md">
                        {localizeBookingStatus('completed')}
                      </span>
                    )}
                    {activeBooking.status === 'no-show' && (
                      <span className="text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-md">
                        {localizeBookingStatus('no-show')}
                      </span>
                    )}
                    {activeBooking.status === 'cancelled' && (
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-2.5 py-0.5 rounded-md">
                        {localizeBookingStatus('cancelled')}
                      </span>
                    )}

                    {/* Refund Status Pill */}
                    {activeBooking.refundStatus === 'requested' && (
                      <span className="text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-950 px-2.5 py-0.5 rounded-md flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        {tr('Refund In Review', 'الاسترداد قيد المراجعة')}
                      </span>
                    )}
                    {activeBooking.refundStatus === 'refunded' && (
                      <span className="text-xs font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950 px-2.5 py-0.5 rounded-md">
                        {tr('Refunded', 'تم الاسترداد')}
                      </span>
                    )}
                    {activeBooking.refundStatus === 'rejected' && (
                      <span className="text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950 px-2.5 py-0.5 rounded-md">
                        {tr('Refund Declined', 'تم رفض الاسترداد')}
                      </span>
                    )}
                  </div>

                  <h2 className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100">
                    {locSvc.name}
                  </h2>
                  <p className="text-sm text-stone-600 dark:text-stone-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-stone-400" />
                    <span>
                      {tr('Barber:', 'الحلاق:')}{' '}
                      <strong className="text-stone-800 dark:text-stone-200">
                        {locBarber.name}
                      </strong>
                    </span>
                    {activeBooking.serviceTier === 'vip' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                          <Crown className="w-3.5 h-3.5" />
                          {tr('VIP Lounge', 'جناح VIP')}
                        </span>
                      </>
                    )}
                    {activeBooking.bookingLocation === 'home' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-stone-800 dark:text-stone-200">
                          <MapPin className="w-3.5 h-3.5 text-amber-600" />
                          {tr('Home Service', 'خدمة منزلية')}
                        </span>
                      </>
                    )}
                  </p>
                  {activeBooking.styleReference && (
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                      {tr('Requested Style:', 'القصة المطلوبة:')} {activeBooking.styleReference}
                    </p>
                  )}
                  {activeBooking.addOns && activeBooking.addOns.length > 0 && (
                    <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                      {tr('Add-Ons:', 'الإضافات:')}{' '}
                      {activeBooking.addOns
                        .map((a) => localizeAddon(a.id, a.name, a.description).name)
                        .join('، ')}
                    </p>
                  )}
                  {(activeBooking.pointsEarned ||
                    activeBooking.pointsRedeemed ||
                    activeBooking.referralCreditUsed) && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                      {activeBooking.pointsEarned
                        ? tr(
                            `Loyalty: +${activeBooking.pointsEarned.toLocaleString()} pts earned`,
                            `نقاط الولاء: +${activeBooking.pointsEarned.toLocaleString()} نقطة مكتسبة`
                          )
                        : ''}
                      {activeBooking.pointsRedeemed
                        ? `${activeBooking.pointsEarned ? ' · ' : tr('Loyalty: ', 'نقاط الولاء: ')}${activeBooking.pointsRedeemed.toLocaleString()} ${tr('pts redeemed', 'نقطة مستبدلة')} (-${BRAND.currencySymbol}${(activeBooking.loyaltyDiscountAmount || 0).toLocaleString()})`
                        : ''}
                      {activeBooking.referralCreditUsed
                        ? `${activeBooking.pointsEarned || activeBooking.pointsRedeemed ? ' · ' : ''}${tr('Referral credit:', 'رصيد الإحالة:')} -${BRAND.currencySymbol}${activeBooking.referralCreditUsed.toLocaleString()}`
                        : ''}
                    </p>
                  )}
                </div>

                <div className="text-start sm:text-end shrink-0">
                  <p className="text-lg font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                    {BRAND.currencySymbol}
                    {getBookingNetServiceTotal(activeBooking).toLocaleString()}
                  </p>
                  {activeBooking.tipAmount && activeBooking.tipAmount > 0 ? (
                    <p className="text-xs text-amber-700 dark:text-amber-400 tabular-nums">
                      +{BRAND.currencySymbol}
                      {activeBooking.tipAmount.toLocaleString()} {tr('barber tip', 'إكرامية الحلاق')}
                    </p>
                  ) : null}
                  {activeBooking.giftCardAmountUsed && activeBooking.giftCardAmountUsed > 0 ? (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {tr('Gift voucher', 'قسيمة هدية')} -{BRAND.currencySymbol}
                      {activeBooking.giftCardAmountUsed.toLocaleString()}
                    </p>
                  ) : null}
                  <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                    {tr('Deposit:', 'العربون:')} {BRAND.currencySymbol}
                    {activeBooking.depositAmount.toLocaleString()}{' '}
                    {activeBooking.depositAmount > 0
                      ? tr('(Paid)', '(مدفوع)')
                      : activeBooking.bookingLocation === 'home'
                      ? tr('(Pay at session)', '(الدفع عند الزيارة)')
                      : tr('(Pay in shop)', '(الدفع في الصالون)')}
                  </p>
                </div>
              </div>

              {activeBooking.bookingLocation === 'home' && activeBooking.homeAddress && (
                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 text-xs sm:text-sm text-stone-700 dark:text-stone-300 flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-stone-900 dark:text-stone-100">
                      {tr('Home Service Address', 'عنوان الخدمة المنزلية')}
                    </p>
                    <p className="mt-0.5">
                      {activeBooking.homeAddress}
                      {activeBooking.homeLandmark ? ` · ${tr('Landmark:', 'معلم قريب:')} ${activeBooking.homeLandmark}` : ''}
                    </p>
                  </div>
                </div>
              )}

              {/* Customer Notes Viewer & Editor */}
              {(activeBooking.customerNotes || (activeBooking.status !== 'cancelled' && onUpdateNotes)) && (
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="manage-customer-notes"
                      className="text-xs font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5 text-amber-500" />
                      <span>{tr('Customer Notes', 'ملاحظات العميل')}</span>
                    </label>
                    {activeBooking.customerNotes && (
                      <span className="text-[11px] text-stone-400">
                        {tr('Visible to your barber', 'ظاهرة للحلاق')}
                      </span>
                    )}
                  </div>
                  {activeBooking.status !== 'cancelled' && onUpdateNotes ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onUpdateNotes(activeBooking.id, draftCustomerNotes.trim());
                        setFeedback(tr('Customer notes updated for your barber.', 'تم تحديث الملاحظات لحلاقك.'));
                      }}
                      className="space-y-2"
                    >
                      <textarea
                        id="manage-customer-notes"
                        rows={2}
                        value={draftCustomerNotes}
                        onChange={(e) => setDraftCustomerNotes(e.target.value)}
                        placeholder={tr('Add fade preferences, styling notes, or special arrival instructions...', 'أضف تفاصيل القصة المطلوبة أو تعليمات الوصول...')}
                        className="w-full p-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={draftCustomerNotes.trim() === (activeBooking.customerNotes || '').trim()}
                          className="min-h-[38px] px-3.5 rounded-xl text-xs font-bold text-stone-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-45 cursor-pointer transition-colors"
                        >
                          {tr('Save Notes', 'حفظ الملاحظات')}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300">
                      {activeBooking.customerNotes}
                    </p>
                  )}
                </div>
              )}

              {/* Date & Time Big Tile */}
              <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ background: settings.accentColor || BRAND.colors.accent }}
                  >
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider">{tr('Date', 'التاريخ')}</p>
                    <p className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100 tabular-nums" dir="ltr">
                      {activeBooking.date}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ background: settings.accentColor || BRAND.colors.accent }}
                  >
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider">{tr('Time & Duration', 'الوقت والمدة')}</p>
                    <p className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100 tabular-nums" dir="ltr">
                      {activeBooking.time} – {getExpectedEndTime(activeBooking.time, activeBooking.durationMinutes)}
                    </p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                      {tr('Total duration:', 'المدة الإجمالية:')} {formatDurationUi(activeBooking.durationMinutes)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Scannable Shop QR Check-In Pass */}
              {activeBooking.status === 'confirmed' && (
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-amber-600" />
                      <span>{tr('Express QR Check-In Pass', 'بطاقة تسجيل الوصول السريع QR')}</span>
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                      {tr(
                        'Show this code to your barber or front desk on arrival for instant 1-scan check-in.',
                        'أبرز هذا الرمز عند وصولك للحلاق أو الاستقبال لتسجيل حضورك فوراً.'
                      )}
                    </p>
                    <p className="text-[11px] font-mono text-stone-500 dark:text-stone-400" dir="ltr">
                      Pass ID: SC-CHECKIN:{activeBooking.code}
                    </p>
                  </div>
                  <div className="p-2.5 bg-white rounded-xl border border-stone-200 self-start sm:self-auto shrink-0">
                    <QRCodeSVG value={`SC-CHECKIN:${activeBooking.code}`} size={88} level="M" />
                  </div>
                </div>
              )}

              {/* Refund Status Alert Banner */}
              {activeBooking.refundStatus === 'requested' && (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs sm:text-sm text-amber-800 dark:text-amber-200 flex items-start gap-3">
                  <RefreshCw className="w-4 h-4 text-amber-600 mt-0.5 shrink-0 animate-spin" />
                  <div>
                    <p className="font-semibold">{tr('Refund Request Submitted', 'تم إرسال طلب الاسترداد')}</p>
                    <p className="text-xs opacity-90 mt-0.5">
                      {tr(
                        `Your refund for ${BRAND.currencySymbol}${activeBooking.depositAmount.toLocaleString()} is currently under review by ${shopName}. Approved refunds are credited to your bank account within 3–5 business days.`,
                        `طلب استرداد مبلغ ${BRAND.currencySymbol}${activeBooking.depositAmount.toLocaleString()} قيد المراجعة الآن لدى ${shopName}. تُحوّل المبالغ المعتمدة إلى حسابك البنكي خلال 3 إلى 5 أيام عمل.`
                      )}
                    </p>
                    {activeBooking.refundReason && (
                      <p className="text-xs mt-1 font-mono text-stone-600 dark:text-stone-400">
                        {tr('Reason:', 'السبب:')} {activeBooking.refundReason}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {activeBooking.refundStatus === 'refunded' && (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200 flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold">{tr('Refund Completed', 'اكتمل الاسترداد')}</p>
                    <p className="text-xs opacity-90 mt-0.5">
                      {tr(
                        `Your deposit of ${BRAND.currencySymbol}${activeBooking.depositAmount.toLocaleString()} has been refunded.`,
                        `تم استرداد العربون البالغ ${BRAND.currencySymbol}${activeBooking.depositAmount.toLocaleString()}.`
                      )}
                    </p>
                  </div>
                </div>
              )}

              {activeBooking.refundStatus === 'rejected' && (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs sm:text-sm text-rose-800 dark:text-rose-200 flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold">{tr('Refund Request Declined', 'تم رفض طلب الاسترداد')}</p>
                    <p className="text-xs opacity-90 mt-0.5">
                      {activeBooking.refundAdminNote ||
                        tr(
                          'The shop was unable to process this refund under the deposit cancellation policy.',
                          'تعذر على الصالون معالجة هذا الاسترداد وفق سياسة إلغاء العربون.'
                        )}
                    </p>
                  </div>
                </div>
              )}

              {/* Presence Check-In Banner */}
              {activeBooking.status === 'confirmed' && (
                <div className="pt-1">
                  {activeBooking.checkedInAt ? (
                    <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm font-medium flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        {tr(
                          `Presence Confirmed! ${locBarber.name} has received notification that you are waiting.`,
                          `تم تأكيد حضورك! وصل إشعار إلى ${locBarber.name} بأنك في الانتظار.`
                        )}
                      </span>
                    </div>
                  ) : (
                    onCheckIn && (
                      <button
                        type="button"
                        onClick={() => {
                          onCheckIn(activeBooking.id);
                          setFeedback(
                            activeBooking.bookingLocation === 'home'
                              ? tr(
                                  `Confirmed! ${locBarber.name} knows your space is ready.`,
                                  `تم التأكيد! يعلم ${locBarber.name} أن الموقع جاهز.`
                                )
                              : tr(
                                  `You're checked in! ${locBarber.name} knows you're here.`,
                                  `تم تسجيل وصولك! يعلم ${locBarber.name} بوجودك في الصالون.`
                                )
                          );
                        }}
                        className="w-full min-h-[48px] px-4 rounded-2xl font-semibold text-sm bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center justify-center gap-2 shadow-xs"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {activeBooking.bookingLocation === 'home'
                          ? tr("Confirm I'm Ready at Home", 'تأكيد الجاهزية في المنزل')
                          : tr("Confirm I'm Here (Check-In Waiting Area)", 'تأكيد الحضور في الصالون')}
                      </button>
                    )
                  )}
                </div>
              )}

              {/* Core Action Hub: Chat, Reschedule, Cancel, Refund */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                {/* 1. Live Chat Toggle */}
                {featureFlags.barberChat && (
                  <button
                    type="button"
                    onClick={() => setShowChat((prev) => !prev)}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
                      showChat
                        ? 'bg-stone-900 text-white border-transparent dark:bg-stone-100 dark:text-stone-900'
                        : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-200 hover:border-amber-500'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
                    {showChat
                      ? tr('Close Chat', 'إغلاق المحادثة')
                      : tr(`Chat with ${locBarber.name}`, `محادثة مع ${locBarber.name}`)}
                  </button>
                )}

                {/* 2. Reschedule Button */}
                {activeBooking.status === 'confirmed' && (
                  <button
                    type="button"
                    aria-expanded={rescheduleMode}
                    onClick={() => {
                      if (rescheduleMode) {
                        setRescheduleMode(false);
                        setRescheduleError(null);
                        return;
                      }
                      const currentDayEntry = upcomingDays.find(
                        (d) => d.dateStr === activeBooking.date && !d.closed
                      );
                      const fallbackOpenDate =
                        currentDayEntry?.dateStr ||
                        upcomingDays.find((d) => !d.closed)?.dateStr ||
                        upcomingDays[0]?.dateStr ||
                        activeBooking.date;
                      setRescheduleMode(true);
                      setSelectedDate(fallbackOpenDate);
                      setSelectedTime('');
                      setRescheduleError(null);
                      setShowChat(false);
                      requestAnimationFrame(() => {
                        rescheduleSectionRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'nearest',
                        });
                      });
                    }}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                      rescheduleMode
                        ? 'bg-amber-500 text-stone-950 border-transparent font-bold'
                        : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-200 hover:border-amber-500'
                    }`}
                  >
                    <Calendar className={`w-3.5 h-3.5 ${rescheduleMode ? 'text-stone-950' : 'text-amber-600'}`} />
                    {rescheduleMode
                      ? tr('Close Reschedule', 'إغلاق تعديل الموعد')
                      : tr('Reschedule Time', 'تعديل الموعد')}
                  </button>
                )}

                {/* 3. Refund / Cancel Request Button */}
                {activeBooking.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeBooking.depositAmount > 0) {
                        setShowRefundModal(true);
                      } else {
                        handleCancelBooking();
                      }
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:border-rose-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {activeBooking.depositAmount > 0 ? (
                      <>
                        <DollarSign className="w-3.5 h-3.5 text-rose-500" />
                        {tr('Cancel / Request Refund', 'إلغاء / طلب استرداد')}
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5 text-rose-500" />
                        {tr('Cancel Booking', 'إلغاء الحجز')}
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Reschedule View */}
              {rescheduleMode && (
                <div
                  ref={rescheduleSectionRef}
                  data-testid="manage-reschedule-panel"
                  className="p-4 sm:p-5 rounded-2xl bg-stone-50 dark:bg-stone-950 border border-amber-500/40 dark:border-amber-700/60 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                        {tr('Pick a New Appointment Date & Time', 'اختر تاريخاً ووقتاً جديداً للموعد')}
                      </h3>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                        {tr('Current slot:', 'الموعد الحالي:')} {activeBooking.date} · {activeBooking.time}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleMode(false);
                        setRescheduleError(null);
                      }}
                      className="text-xs font-semibold text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 cursor-pointer"
                    >
                      {tr('Cancel', 'إلغاء')}
                    </button>
                  </div>

                  {rescheduleError && (
                    <div
                      role="alert"
                      className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-800 text-xs font-medium text-amber-800 dark:text-amber-200"
                    >
                      {rescheduleError}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-stone-500 mb-2">
                      {tr('Select Date', 'اختر التاريخ')}
                    </label>
                    <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
                      {upcomingDays.map((d) => (
                        <button
                          key={d.dateStr}
                          type="button"
                          disabled={d.closed}
                          title={d.holidayName ? `${tr('Closed:', 'مغلق:')} ${d.holidayName}` : d.closed ? tr('Closed', 'مغلق') : undefined}
                          onClick={() => {
                            setSelectedDate(d.dateStr);
                            setSelectedTime('');
                            setRescheduleError(null);
                          }}
                          className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                            d.closed
                              ? 'opacity-40 cursor-not-allowed bg-stone-100 dark:bg-stone-800 text-stone-400 border-stone-200 dark:border-stone-800'
                              : selectedDate === d.dateStr
                              ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 border-transparent shadow-xs'
                              : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-800 hover:border-amber-500'
                          }`}
                        >
                          {d.label}
                          {d.holidayName
                            ? tr(' · Holiday', ' · إجازة')
                            : d.closed
                            ? tr(' · Closed', ' · مغلق')
                            : ''}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-500 mb-2">
                      {tr('Select New Slot', 'اختر الوقت الجديد')}
                    </label>
                    {availableSlots.length === 0 ? (
                      <p className="text-xs text-stone-500">
                        {(() => {
                          const holiday = findHolidayForDate(selectedDate, settings.holidayDates);
                          return holiday
                            ? tr(`Shop is closed for ${holiday.name} on this date.`, `الصالون مغلق بمناسبة ${holiday.name} في هذا التاريخ.`)
                            : tr('Shop is closed on this date. Select another open day above.', 'الصالون مغلق في هذا التاريخ. اختر يوماً آخر متاحاً.');
                        })()}
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {availableSlots.map((slot) => {
                          const isCurrentSlot =
                            selectedDate === activeBooking.date && slot.time === activeBooking.time;
                          const isSlotDisabled = !slot.available || isCurrentSlot;
                          return (
                            <button
                              key={slot.time}
                              type="button"
                              disabled={isSlotDisabled}
                              onClick={() => {
                                setSelectedTime(slot.time);
                                setRescheduleError(null);
                              }}
                              className={`min-h-[42px] px-2 rounded-xl text-xs font-medium tabular-nums border transition-colors ${
                                isCurrentSlot
                                  ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 cursor-not-allowed'
                                  : !slot.available
                                  ? 'opacity-40 cursor-not-allowed bg-stone-100 dark:bg-stone-800 text-stone-400 line-through'
                                  : selectedTime === slot.time
                                  ? 'text-white border-transparent cursor-pointer font-bold shadow-xs'
                                  : 'bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-800 hover:border-amber-500 cursor-pointer'
                              }`}
                              style={
                                selectedTime === slot.time && !isSlotDisabled
                                  ? { background: settings.accentColor || BRAND.colors.accent }
                                  : undefined
                              }
                            >
                              {isCurrentSlot ? `${slot.time} · ${tr('Current', 'الحالي')}` : slot.time}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!selectedTime}
                      onClick={handleConfirmReschedule}
                      className="flex-1 min-h-[44px] rounded-xl font-semibold text-xs text-white disabled:opacity-40 cursor-pointer transition-opacity"
                      style={{ background: settings.accentColor || BRAND.colors.accent }}
                    >
                      {tr('Save New Appointment Time', 'حفظ الموعد الجديد')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleMode(false);
                        setRescheduleError(null);
                      }}
                      className="min-h-[44px] px-4 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 cursor-pointer"
                    >
                      {tr('Back', 'رجوع')}
                    </button>
                  </div>
                </div>
              )}

              {/* Calendar Sync (.ics) & Fresh-Cut Cycle Planner */}
              {featureFlags.calendarAndCycle && activeBooking.status !== 'cancelled' && (
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                        {tr('Calendar & Fresh-Cut Cycle', 'التقويم ودورة التجديد')}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                        {activeBooking.recutCycleDays
                          ? tr(
                              `Recommended next cut: ${getNextRecommendedCutDate(activeBooking.date, activeBooking.recutCycleDays)} (every ${activeBooking.recutCycleDays} days)`,
                              `الموعد المقترح القادم: ${getNextRecommendedCutDate(activeBooking.date, activeBooking.recutCycleDays)} (كل ${activeBooking.recutCycleDays} يوماً)`
                            )
                          : tr('Download calendar invite or choose your usual trim interval.', 'نزّل ملف التقويم أو اختر مدة تكرار القصة المعتادة.')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const ics = generateBookingICSContent(
                          activeBooking,
                          shopName,
                          shopAddress
                        );
                        const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${activeBooking.code.toLowerCase()}.ics`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setFeedback(tr('Calendar invite (.ics) downloaded.', 'تم تنزيل ملف التقويم (.ics).'));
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
                        {tr('Keep fresh every:', 'التذكير كل:')}
                      </span>
                      {[
                        { days: 14, label: tr('2 Weeks', 'أسبوعان') },
                        { days: 21, label: tr('3 Weeks', '3 أسابيع') },
                        { days: 30, label: tr('Monthly', 'شهرياً') },
                      ].map((opt) => (
                        <button
                          key={opt.days}
                          type="button"
                          onClick={() => {
                            onSetRecutCycle(activeBooking.id, opt.days);
                            setFeedback(
                              tr(
                                `Fresh-cut cycle set to ${opt.label} (next cut: ${getNextRecommendedCutDate(activeBooking.date, opt.days)}).`,
                                `تم ضبط التذكير على ${opt.label} (الموعد القادم: ${getNextRecommendedCutDate(activeBooking.date, opt.days)}).`
                              )
                            );
                          }}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            activeBooking.recutCycleDays === opt.days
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

              {/* Post-Cut Barber Appreciation Tip */}
              {featureFlags.barberTipping &&
                activeBooking.status !== 'cancelled' &&
                onAddTip && (
                  <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                          <Heart className="w-3.5 h-3.5 text-amber-600" />
                          <span>{tr(`Tip ${locBarber.name}`, `إكرامية لـ ${locBarber.name}`)}</span>
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          {tr('100% of your appreciation tip goes directly to your barber.', 'تذهب الإكرامية بالكامل مباشرة إلى حلاقك.')}
                        </p>
                      </div>
                      {activeBooking.tipAmount && activeBooking.tipAmount > 0 ? (
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {BRAND.currencySymbol}
                          {activeBooking.tipAmount.toLocaleString()} {tr('Added', 'مضافة')}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {[10, 20, 35, 50].map((amt) => {
                        const isSameTip = activeBooking.tipAmount === amt;
                        return (
                          <button
                            key={amt}
                            type="button"
                            disabled={isSameTip}
                            onClick={() => {
                              if (isSameTip) return;
                              onAddTip(activeBooking.id, amt);
                              setFeedback(
                                tr(
                                  `Thank you! Added ${BRAND.currencySymbol}${amt.toLocaleString()} tip for ${locBarber.name}.`,
                                  `شكراً لك! تمت إضافة إكرامية ${BRAND.currencySymbol}${amt.toLocaleString()} لـ ${locBarber.name}.`
                                )
                              );
                            }}
                            className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-colors tabular-nums ${
                              isSameTip
                                ? 'bg-stone-900 dark:bg-amber-600 text-white border-transparent cursor-default opacity-90'
                                : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:border-amber-500 cursor-pointer'
                            }`}
                          >
                            +{BRAND.currencySymbol}
                            {amt.toLocaleString()}
                          </button>
                        );
                      })}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={5}
                          step={5}
                          placeholder={tr('Custom', 'مبلغ مخصص')}
                          value={customTipInput}
                          onChange={(e) => setCustomTipInput(e.target.value)}
                          className="w-24 min-h-[36px] px-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = Math.max(0, Math.round(Number(customTipInput) || 0));
                            if (val <= 0 || val === activeBooking.tipAmount) return;
                            onAddTip(activeBooking.id, val);
                            setCustomTipInput('');
                            setFeedback(
                              tr(
                                `Thank you! Added ${BRAND.currencySymbol}${val.toLocaleString()} tip for ${locBarber.name}.`,
                                `شكراً لك! تمت إضافة إكرامية ${BRAND.currencySymbol}${val.toLocaleString()} لـ ${locBarber.name}.`
                              )
                            );
                          }}
                          className="min-h-[36px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-semibold text-stone-800 dark:text-stone-200 hover:border-amber-500 cursor-pointer"
                        >
                          {tr('Add', 'إضافة')}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

              {/* Post-Cut Star Rating & Verified Review */}
              {featureFlags.postCutReviews &&
                activeBooking.status === 'completed' &&
                onSubmitReview && (
                  <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 space-y-3">
                    <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                      {activeBooking.rating
                        ? tr(`Your Verified Review for ${locBarber.name}`, `تقييمك الموثق لـ ${locBarber.name}`)
                        : tr(`Rate Your Cut with ${locBarber.name}`, `قيّم تجربتك مع ${locBarber.name}`)}
                    </p>

                    {activeBooking.rating ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`w-4 h-4 ${
                                star <= activeBooking.rating!
                                  ? 'fill-amber-500 text-amber-500'
                                  : 'text-stone-300 dark:text-stone-700'
                              }`}
                            />
                          ))}
                          <span className="text-xs font-semibold text-stone-700 dark:text-stone-300 ms-1 tabular-nums">
                            {activeBooking.rating}/5
                          </span>
                        </div>
                        {activeBooking.reviewText && (
                          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                            “{activeBooking.reviewText}”
                          </p>
                        )}
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!draftReview.trim()) return;
                          onSubmitReview(activeBooking.id, draftRating, draftReview.trim());
                          setDraftReview('');
                          setFeedback(tr('Thank you! Your review is now live on our studio page.', 'شكراً لك! تم نشر تقييمك على صفحة الصالون.'));
                        }}
                        className="space-y-2.5"
                      >
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              aria-label={tr(`Rate ${star} stars`, `تقييم ${star} نجوم`)}
                              onClick={() => setDraftRating(star)}
                              className="p-1 cursor-pointer"
                            >
                              <Star
                                className={`w-5 h-5 transition-colors ${
                                  star <= draftRating
                                    ? 'fill-amber-500 text-amber-500'
                                    : 'text-stone-300 dark:text-stone-700 hover:text-amber-400'
                                }`}
                              />
                            </button>
                          ))}
                          <span className="text-xs text-stone-500 dark:text-stone-400 ms-1 tabular-nums">
                            {draftRating} / 5 {tr('stars', 'نجوم')}
                          </span>
                        </div>
                        <textarea
                          rows={2}
                          required
                          placeholder={tr(`How was your ${locSvc.name} with ${locBarber.name}?`, `كيف كانت تجربة ${locSvc.name} مع ${locBarber.name}؟`)}
                          value={draftReview}
                          onChange={(e) => setDraftReview(e.target.value)}
                          className="w-full p-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm"
                        />
                        <button
                          type="submit"
                          className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white cursor-pointer"
                          style={{ background: settings.accentColor || BRAND.colors.accent }}
                        >
                          {tr('Post Verified Review', 'نشر التقييم الموثق')}
                        </button>
                      </form>
                    )}
                  </div>
                )}

              {/* Real-time In-App Chat Drawer */}
              {featureFlags.barberChat && showChat && (
                <div className="pt-2 animate-in fade-in duration-200">
                  <BookingChat
                    bookingId={activeBooking.id}
                    bookingCode={activeBooking.code}
                    customerName={activeBooking.customerName}
                    barberName={locBarber.name}
                    senderRole="customer"
                    senderDisplayName={activeBooking.customerName}
                    messages={chatMessages}
                    onSendMessage={(msg) => onSendMessage?.(msg)}
                    onMarkRead={onMarkMessagesRead}
                    accentColor={settings.accentColor}
                  />
                </div>
              )}
            </div>
            );
          })()}
        </div>
      )}

      {/* Refund Request Modal */}
      {showRefundModal && activeBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 sm:p-7 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-stone-900 dark:text-stone-100">
                  {tr('Request Deposit Refund', 'طلب استرداد العربون')}
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  {tr('Deposit amount:', 'مبلغ العربون:')}{' '}
                  <strong className="text-stone-900 dark:text-stone-100 tabular-nums">
                    {BRAND.currencySymbol}
                    {activeBooking.depositAmount.toLocaleString()}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                aria-label={tr('Close', 'إغلاق')}
                onClick={() => setShowRefundModal(false)}
                className="text-stone-400 hover:text-stone-600 p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-400 space-y-1">
              <p className="font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                {tr('3 to 5 Business Days Refund Policy', 'سياسة الاسترداد خلال 3 إلى 5 أيام عمل')}
              </p>
              <p>
                {tr(
                  'Deposit refund requests are reviewed and sent via bank transfer or card reversal within 3 to 5 business days.',
                  'تتم مراجعة طلبات استرداد العربون وإرجاع المبلغ عبر التحويل البنكي أو البطاقة خلال 3 إلى 5 أيام عمل.'
                )}
              </p>
            </div>

            {refundError && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-xl border border-rose-200 dark:border-rose-900">
                {refundError}
              </p>
            )}

            <form onSubmit={handleSubmitRefund} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                  {tr('Reason for Cancellation / Refund', 'سبب الإلغاء / الاسترداد')}
                </label>
                <select
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                >
                  <option value="Change of schedule / cannot attend">{tr('Change of schedule / cannot attend', 'تغيير الجدول / تعذر الحضور')}</option>
                  <option value="Emergency or ill">{tr('Emergency or unwell', 'ظرف طارئ أو صحي')}</option>
                  <option value="Rescheduled elsewhere">{tr('Rescheduled elsewhere', 'تأجيل الموعد لمكان آخر')}</option>
                  <option value="Barber requested cancellation">{tr('Barber requested cancellation', 'طلب الإلغاء من الصالون')}</option>
                  <option value="Other reason">{tr('Other reason', 'سبب آخر')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                  {tr('Bank Payout Details (for transfer refund)', 'بيانات الحساب البنكي للتحويل')}
                </label>
                <textarea
                  rows={3}
                  value={refundBankDetails}
                  onChange={(e) => setRefundBankDetails(e.target.value)}
                  placeholder={tr('e.g. Al Rajhi Bank / IBAN SA038000... / Saud Al-Mansour', 'مثال: مصرف الراجحي / آيبان SA038000... / سعود المنصور')}
                  className="w-full p-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl font-semibold text-xs text-white"
                  style={{ background: settings.accentColor || BRAND.colors.accent }}
                >
                  {tr('Submit Refund Request', 'إرسال طلب الاسترداد')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowRefundModal(false)}
                  className="min-h-[44px] px-4 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300"
                >
                  {tr('Cancel', 'إلغاء')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
