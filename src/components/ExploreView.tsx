import {
  ChevronRight,
  Clock,
  Crown,
  ExternalLink,
  Gift,
  Globe,
  Home,
  Scissors,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { BRAND } from '../brand';
import { useI18n } from '../i18n';
import type {
  Booking,
  BookingLocation,
  QueueEntry,
  Service,
  ServiceTier,
  ShopSettings,
} from '../types';
import { getLiveQueueSummary } from '../utils/booking';
import { resolveConnectLinks } from '../utils/connectLinks';
import { resolveFeatureFlags } from '../utils/features';
import { LookbookGallery } from './LookbookGallery';
import { TestimonialSlider } from './TestimonialSlider';

interface ExploreViewProps {
  settings: ShopSettings;
  bookings: Booking[];
  queueEntries: QueueEntry[];
  onBookService: (
    service: Service,
    barberId?: string,
    tier?: ServiceTier,
    styleTitle?: string,
    preferredLocation?: BookingLocation
  ) => void;
  onBookNow: () => void;
}

export function ExploreView({
  settings,
  bookings,
  queueEntries,
  onBookService,
  onBookNow,
}: ExploreViewProps) {
  const { tr, localizeService, localizeStaff } = useI18n();
  const featureFlags = resolveFeatureFlags(settings);
  const queueStats = getLiveQueueSummary(queueEntries, settings.staff.length);
  const links = resolveConnectLinks(settings.connectLinks);

  return (
    <div
      data-testid="explore-view"
      className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-7"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
            {tr('Explore Smartcuts Riyadh', 'استكشف خدمات وإطلالات صالوننا')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {tr(
              'Browse our grooming menu, master barbers, lookbook cuts, and Riyadh social showcase.',
              'تصفح قائمة الخدمات، الحلاقين المحترفين، معرض القصات وحساباتنا في الرياض.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onBookNow}
          className="self-start sm:self-auto min-h-[42px] px-5 rounded-xl bg-[#f06449] hover:bg-[#e1553b] text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors whitespace-nowrap"
        >
          {tr('Book Session', 'احجز جلسة')}
        </button>
      </div>

      {/* Feature Highlights Grid (IMG_0458 Explore cards) */}
      <section className="space-y-2.5">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
          {tr('Studio Highlights', 'مميزات الصالون')}
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={onBookNow}
            className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-[#f06449]/60 p-4 text-start space-y-2.5 cursor-pointer transition-all"
          >
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
              <Clock className="w-4.5 h-4.5" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {tr('Live Chair Queue', 'الطابور المباشر')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {tr(
                  `${queueStats.waitingCount} waiting · ~${queueStats.estimatedWaitMinutes}m wait`,
                  `${queueStats.waitingCount} بالانتظار · ~${queueStats.estimatedWaitMinutes} دقيقة`
                )}
              </p>
            </div>
          </button>

          {featureFlags.vipPricing && (
            <button
              type="button"
              onClick={() => onBookService(settings.services[0], 'any', 'vip')}
              className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-[#f06449]/60 p-4 text-start space-y-2.5 cursor-pointer transition-all"
            >
              <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                <Crown className="w-4.5 h-4.5" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tr('VIP Executive Suite', 'جناح كبار الشخصيات')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tr('Private lounge, Arabic coffee & steam treatment.', 'مقصورة خاصة مع ضيافة عربية وعناية متكاملة.')}
                </p>
              </div>
            </button>
          )}

          {featureFlags.homeService && settings.homeServiceEnabled && (
            <button
              type="button"
              onClick={() => onBookService(settings.services[0], 'any', 'standard', undefined, 'home')}
              className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-[#f06449]/60 p-4 text-start space-y-2.5 cursor-pointer transition-all"
            >
              <span className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
                <Home className="w-4.5 h-4.5" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tr('Riyadh Home Service', 'حلاقة منزلية')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {tr(
                    `Barber visits your location (+${BRAND.currencySymbol}${settings.homeServiceFee ?? BRAND.homeService.fee})`,
                    `يصلك الحلاق لموقعك (+${BRAND.currencySymbol}${settings.homeServiceFee ?? BRAND.homeService.fee})`
                  )}
                </p>
              </div>
            </button>
          )}

          {featureFlags.giftCards && (
            <button
              type="button"
              onClick={onBookNow}
              className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-[#f06449]/60 p-4 text-start space-y-2.5 cursor-pointer transition-all"
            >
              <span className="w-9 h-9 rounded-xl bg-[#f06449]/15 text-[#f06449] flex items-center justify-center">
                <Gift className="w-4.5 h-4.5" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tr('Gift Cards & Promos', 'بطاقات الهدايا والعروض')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tr('Send grooming gift credit or apply FIRSTCUT.', 'أهدِ قسائم الحلاقة أو استخدم أكواد الخصم.')}
                </p>
              </div>
            </button>
          )}
        </div>
      </section>

      {/* Grouped Services Menu List (IMG_0456 Payments-style vertical card menu) */}
      <section className="space-y-2.5">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
          {tr('Services & Pricing', 'قائمة الخدمات والأسعار')}
        </h2>
        <div className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] divide-y divide-slate-200/70 dark:divide-white/[0.06] overflow-hidden">
          {settings.services.map((svc, idx) => {
            const loc = localizeService(svc.id, svc.name, svc.description);
            const iconColors = [
              'bg-[#f06449]',
              'bg-emerald-500',
              'bg-sky-500',
              'bg-violet-500',
              'bg-amber-500',
              'bg-rose-500',
            ];
            return (
              <button
                key={svc.id}
                type="button"
                onClick={() => onBookService(svc)}
                className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 ${
                      iconColors[idx % iconColors.length]
                    }`}
                  >
                    {svc.isVipOnly ? <Crown className="w-4 h-4" /> : <Scissors className="w-4 h-4" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {loc.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {loc.description}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {BRAND.currencySymbol}
                    {svc.price.toLocaleString()}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Master Barbers in Riyadh */}
      <section className="space-y-2.5">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
          <Users className="w-4 h-4 text-[#f06449]" />
          <span>{tr('Meet Our Riyadh Barbers', 'فريق الحلاقين في الرياض')}</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {settings.staff.map((barber) => {
            const loc = localizeStaff(barber.id, barber.name, barber.role, barber.specialty);
            return (
              <button
                key={barber.id}
                type="button"
                onClick={() => onBookService(settings.services[0], barber.id)}
                className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-[#f06449]/60 p-4 flex items-center justify-between gap-3 text-start cursor-pointer transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {barber.imageUrl ? (
                    <img
                      src={barber.imageUrl}
                      alt={loc.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-full object-cover border border-white/10 shrink-0"
                    />
                  ) : (
                    <span className="w-11 h-11 rounded-full bg-[#f06449]/15 text-[#f06449] font-display font-bold text-sm flex items-center justify-center shrink-0">
                      {loc.name.slice(0, 2)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {loc.name}
                    </p>
                    <p className="text-xs text-[#f06449] font-medium truncate">{loc.role}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {loc.specialty}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Lookbook Gallery */}
      {featureFlags.lookbookGallery && (
        <LookbookGallery
          services={settings.services}
          staff={settings.staff}
          homeServiceEnabled={featureFlags.homeService && settings.homeServiceEnabled !== false}
          onPickLook={(svc, barberId, tier, title, loc) =>
            onBookService(svc, barberId, tier, title, loc)
          }
        />
      )}

      {/* Riyadh Social Media & Google My Business Review Cards */}
      <section className="space-y-2.5">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-[#f06449]" />
          <span>{tr('Follow Smartcuts Riyadh & Reviews', 'تابع أعمالنا في الرياض والتقييمات')}</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {links.instagramUrl && (
            <a
              href={links.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-pink-500/60 p-4 flex items-center justify-between gap-3 transition-all"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tr('Instagram', 'إنستقرام')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {tr('View latest Riyadh fades', 'شاهد أحدث القصات')}
                </p>
              </div>
              <ExternalLink className="w-4 h-4 text-pink-500 shrink-0" />
            </a>
          )}
          {links.tiktokUrl && (
            <a
              href={links.tiktokUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-cyan-400/60 p-4 flex items-center justify-between gap-3 transition-all"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tr('TikTok', 'تيك توك')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {tr('Daily cut transformation reels', 'مقاطع قصات يومية')}
                </p>
              </div>
              <ExternalLink className="w-4 h-4 text-cyan-500 shrink-0" />
            </a>
          )}
          {links.googleBusinessUrl && (
            <a
              href={links.googleBusinessUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-amber-500/60 p-4 flex items-center justify-between gap-3 transition-all"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1">
                  <span>{tr('Google Reviews', 'تقييمات قوقل')}</span>
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {tr('4.6 ★ from 563 clients', 'تقييم 4.6 ★ (563 عميل)')}
                </p>
              </div>
              <ExternalLink className="w-4 h-4 text-amber-500 shrink-0" />
            </a>
          )}
          {links.websiteUrl && (
            <a
              href={links.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-sky-500/60 p-4 flex items-center justify-between gap-3 transition-all"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tr('Official Website', 'الموقع الرسمي')}
                </p>
                <p dir="ltr" className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {links.websiteUrl.replace(/^https?:\/\//, '')}
                </p>
              </div>
              <Globe className="w-4 h-4 text-sky-500 shrink-0" />
            </a>
          )}
        </div>
      </section>

      {/* Client Reviews Carousel */}
      <TestimonialSlider
        services={settings.services}
        bookings={bookings}
        showCustomReviews={featureFlags.postCutReviews}
        onSelectService={(svc) => onBookService(svc)}
        accentStyle={settings.accentColor}
      />
    </div>
  );
}
