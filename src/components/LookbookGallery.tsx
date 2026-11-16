import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { BRAND } from '../brand';
import { useI18n } from '../i18n';
import type { BookingLocation, Service, ServiceTier, StaffMember } from '../types';
import { getServicePricingBreakdown } from '../utils/booking';

interface LookbookItem {
  id: string;
  title: string;
  titleAr: string;
  caption: string;
  captionAr: string;
  category: 'standard' | 'vip';
  preferredLocation?: BookingLocation;
  serviceId: string;
  barberId: string;
  emblem: string;
  gradientClass: string;
}

const LOOKBOOK_ITEMS: LookbookItem[] = [
  {
    id: 'look-fade',
    title: 'Low Drop Skin Fade',
    titleAr: 'تدريج جلد منخفض متقن',
    caption: 'Clean drop fade with razor-sharp line-up.',
    captionAr: 'تدريج سلس متقن مع تحديد حاد بالموس.',
    category: 'standard',
    serviceId: 'svc-fade',
    barberId: 'barber-tunde',
    emblem: '✂️',
    gradientClass: 'from-amber-600/80 via-amber-800/70 to-stone-900',
  },
  {
    id: 'look-beard',
    title: 'Executive Cut & Beard Sculpt',
    titleAr: 'قصة تنفيذية ونحت اللحية',
    caption: 'Boardroom-ready cut with sculpted beard.',
    captionAr: 'إطلالة تنفيذية متوازنة مع نحت دقيق للحية.',
    category: 'standard',
    serviceId: 'svc-cut-beard',
    barberId: 'barber-chidi',
    emblem: '🧔',
    gradientClass: 'from-blue-500/85 via-blue-700/75 to-stone-900',
  },
  {
    id: 'look-waves',
    title: 'Crisp Texture & Edge-Up',
    titleAr: 'تصفيف متناسق وتحديد حاد',
    caption: 'Balanced texture, polished edges, fresh finish.',
    captionAr: 'كثافة متوازنة وحواف محددة بدقة ولمسة نهائية منتعشة.',
    category: 'standard',
    serviceId: 'svc-beard',
    barberId: 'barber-chidi',
    emblem: '🌊',
    gradientClass: 'from-purple-500/85 via-violet-700/75 to-stone-900',
  },
  {
    id: 'look-royal',
    title: 'The Royal Steam Experience',
    titleAr: 'تجربة البخار الملكية الكاملة',
    caption: 'Full royal ritual in the VIP lounge.',
    captionAr: 'طقوس العناية الملكية المتكاملة في جناح VIP.',
    category: 'vip',
    serviceId: 'svc-vip',
    barberId: 'barber-malik',
    emblem: '👑',
    gradientClass: 'from-rose-600/85 via-red-800/75 to-stone-900',
  },
  {
    id: 'look-vip-afro',
    title: 'VIP Burst Taper & Razor Suite',
    titleAr: 'جناح VIP وتدريج الصدغ الخاص',
    caption: 'Burst taper, private suite, premium finish.',
    captionAr: 'تدريج جانبي احترافي داخل مقصورة خاصة وعناية فاخرة.',
    category: 'vip',
    serviceId: 'svc-vip-executive',
    barberId: 'barber-tunde',
    emblem: '💎',
    gradientClass: 'from-emerald-500/85 via-teal-800/75 to-stone-900',
  },
  {
    id: 'look-vip-home',
    title: 'VIP Private Home Call Grooming',
    titleAr: 'حلاقة منزلية خاصة VIP في الرياض',
    caption: 'Master barber comes to you — VIP at home.',
    captionAr: 'يصلك حلاقنا المحترف إلى منزلك أو مكتبك في الرياض.',
    category: 'vip',
    preferredLocation: 'home',
    serviceId: 'svc-cut-beard',
    barberId: 'barber-tunde',
    emblem: '🏠',
    gradientClass: 'from-amber-500/85 via-yellow-800/75 to-stone-900',
  },
];

interface LookbookGalleryProps {
  services: Service[];
  staff: StaffMember[];
  homeServiceEnabled?: boolean;
  onPickLook: (
    service: Service,
    barberId: string,
    tier: ServiceTier,
    styleTitle: string,
    preferredLocation?: BookingLocation
  ) => void;
}

export function LookbookGallery({
  services,
  staff,
  homeServiceEnabled = true,
  onPickLook,
}: LookbookGalleryProps) {
  const { isAr, tr, localizeStaff } = useI18n();
  const [styleFilter, setStyleFilter] = useState<'all' | 'standard' | 'vip'>('all');

  if (services.length === 0) return null;

  const visibleItems = LOOKBOOK_ITEMS.filter((item) => {
    if (!homeServiceEnabled && item.preferredLocation === 'home') return false;
    if (styleFilter === 'all') return true;
    return item.category === styleFilter;
  });

  return (
    <section aria-label={tr('Style Lookbook', 'معرض القصات')} className="pt-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
            {tr('Style Lookbook & VIP Cuts', 'معرض القصات وإطلالات VIP')}
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {tr(
              'Pick a look to pre-fill the matching service, tier, and barber.',
              'اختر الإطلالة لتعبئة الخدمة والباقة والحلاق تلقائياً.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {(
            [
              ['all', tr('All Styles', 'الكل')],
              ['standard', tr('Standard', 'قياسي')],
              ['vip', tr('VIP Styles', 'باقات VIP')],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStyleFilter(key)}
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                styleFilter === key
                  ? 'bg-amber-500 text-stone-950 font-bold shadow-xs'
                  : 'bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {visibleItems.map((item) => {
          const matchedService =
            services.find((s) => s.id === item.serviceId) || services[0];
          const matchedBarber = staff.find((b) => b.id === item.barberId);
          const barberIdToUse = matchedBarber ? matchedBarber.id : 'any';
          const tierToUse: ServiceTier = item.category === 'vip' ? 'vip' : 'standard';
          const pricing = getServicePricingBreakdown(matchedService, tierToUse, 'shop', 0);
          const locTitle = isAr ? item.titleAr : item.title;
          const locCaption = isAr ? item.captionAr : item.caption;
          const locBarber = matchedBarber
            ? localizeStaff(matchedBarber.id, matchedBarber.name, matchedBarber.role).name
            : tr('Any Barber', 'أي حلاق متاح');

          return (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                onPickLook(
                  matchedService,
                  barberIdToUse,
                  tierToUse,
                  locTitle,
                  item.preferredLocation
                )
              }
              className="group text-start rounded-2xl overflow-hidden bg-white dark:bg-[#141210] border border-stone-200/90 dark:border-stone-800/90 hover:border-amber-500/80 dark:hover:border-amber-500/80 transition-all hover:shadow-md flex flex-col cursor-pointer min-w-0"
            >
              <div
                className={`h-24 sm:h-28 w-full bg-gradient-to-br ${item.gradientClass} flex items-center justify-center relative overflow-hidden`}
              >
                <span
                  aria-hidden="true"
                  className="text-3xl sm:text-4xl drop-shadow-sm group-hover:scale-110 transition-transform duration-300"
                >
                  {item.emblem}
                </span>
              </div>

              <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2.5 min-w-0">
                <div className="min-w-0">
                  <h3 className="font-display text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 leading-snug">
                    {locTitle}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-stone-500 dark:text-stone-400 mt-1 line-clamp-2 leading-snug">
                    {locCaption}
                  </p>
                </div>

                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                    {locBarber}
                  </p>
                  <p className="font-display text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                    {BRAND.currencySymbol}
                    {pricing.basePrice.toLocaleString()}
                  </p>
                  <p className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-amber-600 dark:text-amber-500">
                    <span>{tr('Pick Look', 'اختر القصة')}</span>
                    <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
