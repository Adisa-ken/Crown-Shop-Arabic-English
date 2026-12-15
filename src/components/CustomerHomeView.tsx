import { useMemo, useState } from 'react';
import {
  Bell,
  CalendarCheck,
  Check,
  ChevronRight,
  Compass,
  Crown,
  Gift,
  Home,
  Plus,
  QrCode,
  Scissors,
  Sparkles,
  User,
} from 'lucide-react';
import { BRAND } from '../brand';
import { useI18n } from '../i18n';
import type {
  Booking,
  MemberProfile,
  QueueEntry,
  Service,
  ShopSettings,
} from '../types';
import {
  getLiveQueueSummary,
  getMemberLoyaltySummary,
  getMemberTierProgress,
  getNextUpcomingBookingForMember,
} from '../utils/booking';
import { resolveFeatureFlags } from '../utils/features';
import { resolveConnectLinks } from '../utils/connectLinks';
import { getSavedBookingIds } from '../utils/storage';

interface CustomerHomeViewProps {
  currentMember: MemberProfile | null;
  bookings: Booking[];
  queueEntries: QueueEntry[];
  settings: ShopSettings;
  unreadNotificationCount: number;
  onBookNow: (service?: Service) => void;
  onOpenManage: (code?: string) => void;
  onOpenExplore: () => void;
  onOpenHelp: () => void;
  onOpenProfile: () => void;
  onOpenNotifications: () => void;
}

export function CustomerHomeView({
  currentMember,
  bookings,
  queueEntries,
  settings,
  unreadNotificationCount,
  onBookNow,
  onOpenManage,
  onOpenExplore,
  onOpenHelp,
  onOpenProfile,
  onOpenNotifications,
}: CustomerHomeViewProps) {
  const { isAr, tr, shopName, localizeService, localizeStaff } = useI18n();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const featureFlags = useMemo(
    () => resolveFeatureFlags(settings),
    [settings]
  );
  const links = resolveConnectLinks(settings.connectLinks);
  const queueStats = useMemo(
    () => getLiveQueueSummary(queueEntries, settings.staff.length),
    [queueEntries, settings.staff.length]
  );

  const loyalty = useMemo(
    () =>
      currentMember
        ? getMemberLoyaltySummary(currentMember, bookings, settings.loyaltyConfig)
        : null,
    [currentMember, bookings, settings.loyaltyConfig]
  );

  const tierProgress = useMemo(
    () =>
      getMemberTierProgress(
        loyalty?.completedCuts ?? 0,
        loyalty?.totalPointsEarned ?? 0
      ),
    [loyalty?.completedCuts, loyalty?.totalPointsEarned]
  );

  const nextUpcoming = useMemo(
    () => getNextUpcomingBookingForMember(currentMember, bookings),
    [currentMember, bookings]
  );

  const recentBookings = useMemo(() => {
    const savedIds = new Set(getSavedBookingIds());
    const memberEmail = currentMember?.email?.toLowerCase();
    const memberDigits = currentMember?.phone?.replace(/\D/g, '').slice(-9) || '';

    const mine = bookings.filter((b) => {
      if (currentMember && b.memberId === currentMember.id) return true;
      if (memberEmail && b.customerEmail?.toLowerCase() === memberEmail) return true;
      if (memberDigits.length >= 7 && b.customerPhone.replace(/\D/g, '').slice(-9) === memberDigits) {
        return true;
      }
      return savedIds.has(b.id);
    });

    const source = mine.length > 0 ? mine : bookings.slice(0, 3);
    return [...source]
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
      .slice(0, 3);
  }, [bookings, currentMember]);

  const tierLabelAr: Record<string, string> = {
    Member: 'عضو',
    'Gold Chair': 'الكرسي الذهبي',
    'Crown VIP': 'كبار الشخصيات VIP',
  };

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedCode(text);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const referralCode = loyalty?.referralCode || 'SC-REF-RIYADH';
  const referralReward = settings.loyaltyConfig?.referralRewardNgn ?? BRAND.loyalty.referralRewardNgn;
  const activePromo = (settings.promoCodes || []).find((p) => p.active);

  return (
    <div
      data-testid="customer-home-view"
      className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6"
    >
      {/* Top Balance / Account Bar (IMG_0454 top header layout) */}
      <section className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {shopName} ·{' '}
            <span>
              {isAr
                ? tierLabelAr[tierProgress.currentTier] || tierProgress.currentTier
                : tierProgress.currentTier}
            </span>
          </p>
          <h1 className="font-display text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-50 truncate">
            {currentMember
              ? tr(`Welcome, ${currentMember.fullName.split(' ')[0]}`, `أهلاً، ${currentMember.fullName.split(' ')[0]}`)
              : tr('Main Account', 'الحساب الرئيسي')}
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2">
            <span>
              {BRAND.currencySymbol}
              {(loyalty?.availableReferralCredits ?? 0).toLocaleString()} {tr('credit', 'رصيد')}
            </span>
            {featureFlags.loyaltyPoints && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#f06449] dark:text-[#ff785a]">
                  {(loyalty?.availablePoints ?? 0).toLocaleString()} {tr('pts', 'نقطة')}
                </span>
              </>
            )}
          </p>
        </div>

        {/* Top-Right Notification Bell + Profile Icon (IMG_0454) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="home-notifications-btn"
            onClick={onOpenNotifications}
            aria-label={tr('Open notifications', 'فتح الإشعارات')}
            className="relative w-11 h-11 rounded-2xl bg-white dark:bg-[#161d2f] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-[#f06449]/60 transition-colors cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationCount > 0 && (
              <span className="absolute top-2.5 end-2.5 w-2 h-2 rounded-full bg-[#f06449]" />
            )}
          </button>
          <button
            type="button"
            data-testid="home-profile-btn"
            onClick={onOpenProfile}
            aria-label={tr('Account & Profile Settings', 'حسابي والإعدادات')}
            className="w-11 h-11 rounded-2xl bg-white dark:bg-[#161d2f] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-[#f06449]/60 transition-colors cursor-pointer"
          >
            <User className="w-5 h-5" />
          </button>
        </div>
      </section>

      {/* 3 Moderate Quick-Action Tiles (IMG_0454: Add Money / Transfer / Pay Bills -> Book / Check-In / Explore) */}
      <section aria-label={tr('Quick actions', 'إجراءات سريعة')} className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <button
          type="button"
          data-testid="quick-action-book"
          onClick={() => onBookNow()}
          className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-[#f06449]/60 py-4 px-2 sm:p-5 flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer group"
        >
          <span className="w-9 h-9 rounded-xl bg-[#f06449]/15 text-[#f06449] flex items-center justify-center group-hover:scale-105 transition-transform">
            <Plus className="w-5 h-5" />
          </span>
          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {tr('Book Cut', 'احجز قصة')}
          </span>
        </button>

        <button
          type="button"
          data-testid="quick-action-manage"
          onClick={() => onOpenManage(nextUpcoming?.code)}
          className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-[#f06449]/60 py-4 px-2 sm:p-5 flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer group"
        >
          <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center group-hover:scale-105 transition-transform">
            <QrCode className="w-5 h-5" />
          </span>
          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {tr('QR & Manage', 'إدارة الموعد')}
          </span>
        </button>

        <button
          type="button"
          data-testid="quick-action-explore"
          onClick={onOpenExplore}
          className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-[#f06449]/60 py-4 px-2 sm:p-5 flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer group"
        >
          <span className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center group-hover:scale-105 transition-transform">
            <Compass className="w-5 h-5" />
          </span>
          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {tr('Explore Styles', 'استكشف')}
          </span>
        </button>
      </section>

      {/* Desktop 2-Column Balance: Spotlight Carousel + Next Appointment / Recent Bookings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column (7 cols): Horizontal Featured Cards + Digital Pass Card */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {/* Swipeable / Multi-Card Highlight Strip (IMG_0454 banner style) */}
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 snap-x">
            {/* Highlight 1: VIP / Signature Cut Banner */}
            <div className="min-w-[285px] sm:min-w-[320px] flex-1 snap-start rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] overflow-hidden flex flex-col justify-between">
              <div className="px-4 py-3 bg-gradient-to-r from-[#1d273f] to-[#283350] text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-xs font-bold truncate">
                    {tr('Smartcuts Riyadh VIP Lounge', 'جناح كبار الشخصيات VIP — الرياض')}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-amber-300 whitespace-nowrap shrink-0 tabular-nums">
                  {queueStats.waitingCount} {tr('in queue', 'بالانتظار')}
                </span>
              </div>
              <div className="p-4 space-y-3">
                <div>
                  <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    {tr('Skip the wait on Abi Jafar Al Mansour St', 'احجز كرسيك في غرناطة خلال ثوانٍ')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {tr(
                      'Reserve Fahad, Bilal, or Usman with instant WhatsApp/app reminders.',
                      'احجز مع فهد أو بلال أو عثمان مع تذكيرات فورية ومواعيد مرنة.'
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onBookNow()}
                    className="min-h-[38px] px-4 rounded-xl bg-[#f06449] hover:bg-[#e1553b] text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    {tr('Book now', 'احجز الآن')}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenExplore}
                    className="text-xs font-semibold text-[#f06449] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {tr('View menu', 'عرض الخدمات')}
                  </button>
                </div>
              </div>
            </div>

            {/* Highlight 2: Referral / Promo Banner */}
            <div className="min-w-[270px] sm:min-w-[300px] flex-1 snap-start rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] overflow-hidden flex flex-col justify-between">
              <div className="px-4 py-3 bg-gradient-to-r from-[#2c1e26] to-[#3f2529] text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Gift className="w-4 h-4 text-[#f06449] shrink-0" />
                  <span className="text-xs font-bold truncate">
                    {featureFlags.referralProgram
                      ? tr(`Invite & Earn ${BRAND.currencySymbol}${referralReward}`, `ادعُ صديقك واربح ${BRAND.currencySymbol}${referralReward}`)
                      : tr('Member Promo Offer', 'عروض الأعضاء')}
                  </span>
                </div>
              </div>
              <div className="p-4 space-y-3">
                <div>
                  <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    {activePromo
                      ? tr(`${activePromo.discountPercent}% off with code ${activePromo.code}`, `خصم ${activePromo.discountPercent}% بكود ${activePromo.code}`)
                      : tr('Share your Smartcuts invite code', 'شارك رمز دعوتك مع أصدقائك')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {tr(
                      `Friends get ${BRAND.currencySymbol}${referralReward} off and you earn loyalty credits automatically.`,
                      `يحصل صديقك على خصم ${BRAND.currencySymbol}${referralReward} وتُضاف المكافأة لحسابك تلقائياً.`
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => handleCopy(activePromo?.code || referralCode)}
                    className="min-h-[38px] px-4 rounded-xl bg-slate-900 dark:bg-white/[0.08] hover:bg-slate-800 dark:hover:bg-white/[0.14] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    {copiedCode === (activePromo?.code || referralCode) ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{tr('Copied!', 'تم النسخ!')}</span>
                      </>
                    ) : (
                      <span>{tr(`Copy ${activePromo?.code || referralCode}`, `نسخ ${activePromo?.code || referralCode}`)}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="text-xs font-semibold text-[#f06449] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {tr('Rewards hub', 'مكافآتي')}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Digital Smartcuts Loyalty / VIP Card (IMG_0454 "Cards" section at bottom) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                {tr('Member Card & Loyalty', 'بطاقة العضوية والولاء')}
              </h2>
              <button
                type="button"
                onClick={onOpenProfile}
                className="text-xs font-semibold text-[#f06449] hover:underline cursor-pointer"
              >
                {tr('Open Profile', 'الملف الشخصي')}
              </button>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#f06449] via-[#e2553a] to-[#b83b24] text-white p-5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold opacity-90">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>{shopName} · {tr('Riyadh Member Pass', 'بطاقة عضو الرياض')}</span>
                </div>
                <p className="font-display text-lg sm:text-xl font-bold truncate">
                  {currentMember?.fullName || tr('Smartcuts Guest', 'ضيف حلاق قصات الشعر الأنيقة')}
                </p>
                <p className="text-xs opacity-90 tabular-nums">
                  {loyalty
                    ? tr(
                        `${loyalty.stampsInCycle}/5 stamps · ${loyalty.completedCuts} completed cuts`,
                        `${loyalty.stampsInCycle}/5 أختام · ${loyalty.completedCuts} زيارات مكتملة`
                      )
                    : tr('Earn loyalty stamps on every cut', 'اكسب أختام الولاء مع كل زيارة')}
                </p>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                <span className="text-xs font-mono font-bold tracking-wider bg-black/20 px-2.5 py-1 rounded-lg" dir="ltr">
                  {referralCode}
                </span>
                <button
                  type="button"
                  onClick={() => onBookNow()}
                  className="min-h-[38px] px-4 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
                >
                  {tr('Use Benefits', 'احجز بمزاياك')}
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column (5 cols): Recent Appointments (IMG_0454 "Recent Transactions") + Shop Quick Links */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                {tr('Recent & Upcoming Bookings', 'أحدث والمواعيد القادمة')}
              </h2>
              <button
                type="button"
                onClick={() => onOpenManage()}
                className="text-xs font-semibold text-[#f06449] hover:underline cursor-pointer"
              >
                {tr('View All', 'عرض الكل')}
              </button>
            </div>

            <div className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] divide-y divide-slate-200/70 dark:divide-white/[0.06] overflow-hidden">
              {recentBookings.length === 0 ? (
                <div className="p-5 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tr('No appointments yet', 'لا توجد حجوزات حتى الآن')}
                  </p>
                  <button
                    type="button"
                    onClick={() => onBookNow()}
                    className="text-xs font-bold text-[#f06449] hover:underline cursor-pointer"
                  >
                    {tr('Book your first Riyadh session', 'احجز جلستك الأولى الآن')}
                  </button>
                </div>
              ) : (
                recentBookings.map((b) => {
                  const locSvc = localizeService(b.serviceId, b.serviceName, '');
                  const locStaff = localizeStaff(b.barberId, b.barberName, '');
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onOpenManage(b.code)}
                      className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-[#f06449] shrink-0">
                          {b.bookingLocation === 'home' ? (
                            <Home className="w-4 h-4" />
                          ) : (
                            <Scissors className="w-4 h-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {locSvc.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                            {locStaff.name} · <span dir="ltr">{b.date} · {b.time}</span>
                          </p>
                        </div>
                      </div>

                      <div className="text-end shrink-0 tabular-nums">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {BRAND.currencySymbol}
                          {b.servicePrice.toLocaleString()}
                        </p>
                        <p
                          className={`text-[11px] font-semibold ${
                            b.status === 'completed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : b.status === 'cancelled'
                              ? 'text-rose-500'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {b.status === 'completed'
                            ? tr('Completed', 'مكتمل')
                            : b.status === 'cancelled'
                            ? tr('Cancelled', 'ملغى')
                            : tr('Confirmed', 'مؤكد')}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Quick Shop Info & Social Row */}
          <section className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <CalendarCheck className="w-4 h-4 text-[#f06449]" />
                <span>{tr('Need help or directions?', 'تحتاج مساعدة أو موقع الصالون؟')}</span>
              </p>
              <button
                type="button"
                onClick={onOpenHelp}
                className="text-xs font-semibold text-[#f06449] inline-flex items-center gap-0.5 cursor-pointer hover:underline"
              >
                <span>{tr('Support', 'الدعم')}</span>
                <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {links.whatsappHref && (
                <a
                  href={links.whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-500/25 transition-colors"
                >
                  <span>{tr('WhatsApp Chat', 'واتساب')}</span>
                </a>
              )}
              {links.instagramUrl && (
                <a
                  href={links.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 rounded-xl bg-pink-500/15 text-pink-700 dark:text-pink-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-pink-500/25 transition-colors"
                >
                  <span>{tr('Instagram', 'إنستقرام')}</span>
                </a>
              )}
              {links.tiktokUrl && (
                <a
                  href={links.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-cyan-500/25 transition-colors"
                >
                  <span>{tr('TikTok', 'تيك توك')}</span>
                </a>
              )}
              {links.googleBusinessUrl && (
                <a
                  href={links.googleBusinessUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-500/25 transition-colors"
                >
                  <span>{tr('Google 4.6 ★', 'تقييمات قوقل')}</span>
                </a>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
