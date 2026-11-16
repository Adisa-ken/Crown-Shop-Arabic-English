import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Quote, Star } from 'lucide-react';
import { useI18n } from '../i18n';
import type { Booking, Service } from '../types';

export interface TestimonialItem {
  id: string;
  clientName: string;
  clientNameAr?: string;
  clientRole: string;
  clientRoleAr?: string;
  neighborhood: string;
  neighborhoodAr?: string;
  serviceId: string;
  serviceName: string;
  serviceNameAr?: string;
  barberName: string;
  barberNameAr?: string;
  visitFrequency: string;
  visitFrequencyAr?: string;
  rating?: number;
  quote: string;
  quoteAr?: string;
}

const TESTIMONIALS: TestimonialItem[] = [
  {
    id: 'rev-1',
    clientName: 'Turki Al-Harbi',
    clientNameAr: 'تركي الحربي',
    clientRole: 'Creative Director',
    clientRoleAr: 'مدير إبداعي',
    neighborhood: 'Ghirnatah',
    neighborhoodAr: 'غرناطة',
    serviceId: 'svc-fade',
    serviceName: 'Precision Skin Fade',
    serviceNameAr: 'قصة وتدريج دقيق',
    barberName: 'Fahad Al-Qahtani',
    barberNameAr: 'فهد القحطاني',
    visitFrequency: 'Bi-weekly client · 14 visits',
    visitFrequencyAr: 'عميل كل أسبوعين · 14 زيارة',
    quote:
      'I used to wait ages at busy walk-in shops in Riyadh. Now I book Fahad at 10:00 AM, get my reminder beforehand, and walk out with the cleanest skin fade in Ghirnatah in 30 minutes flat.',
    quoteAr:
      'كنت أنتظر طويلاً في محلات الحلاقة التقليدية بالرياض. الآن أحجز مع فهد في تمام الساعة 10 صباحاً، يصلني التذكير قبل الموعد، وأحصل على أنظف تدريج في غرناطة خلال 30 دقيقة بالضبط.',
  },
  {
    id: 'rev-2',
    clientName: 'Tariq Al-Otaibi',
    clientNameAr: 'طارق العتيبي',
    clientRole: 'Product Manager',
    clientRoleAr: 'مدير منتجات',
    neighborhood: 'Al Hamra',
    neighborhoodAr: 'الحمراء',
    serviceId: 'svc-cut-beard',
    serviceName: 'Haircut & Beard Combo',
    serviceNameAr: 'قصة شعر ونحت اللحية',
    barberName: 'Bilal Ahmed',
    barberNameAr: 'بلال أحمد',
    visitFrequency: 'Monthly client · 9 visits',
    visitFrequencyAr: 'عميل شهري · 9 زيارات',
    quote:
      'Bilal takes time to map the beard line properly with a straight razor and hot towel instead of rushing. Paying the 25% deposit locks my exact chair time with zero waiting when I arrive.',
    quoteAr:
      'بلال يأخذ وقته في رسم خط اللحية بدقة مع الموس والمنشفة الساخنة دون استعجال. دفع عربون 25% يضمن لي الكرسي في موعده المحدد دون أي انتظار عند الوصول.',
  },
  {
    id: 'rev-3',
    clientName: 'Omar Al-Zahrani',
    clientNameAr: 'عمر الزهراني',
    clientRole: 'Principal Architect',
    clientRoleAr: 'مهندس معماري أول',
    neighborhood: 'Al Olaya',
    neighborhoodAr: 'العليا',
    serviceId: 'svc-vip',
    serviceName: 'Full Royal Grooming Session',
    serviceNameAr: 'الجلسة الملكية الكاملة VIP',
    barberName: 'Usman Raza',
    barberNameAr: 'عثمان رضا',
    visitFrequency: 'Monthly client · 6 visits',
    visitFrequencyAr: 'عميل شهري · 6 زيارات',
    quote:
      'Booked the Full Royal Grooming Session ahead of a family wedding. Usman’s charcoal mask, scalp massage, and crisp taper had me completely refreshed with zero skin irritation.',
    quoteAr:
      'حجزت الجلسة الملكية الكاملة VIP قبل مناسبة زواج عائلية. قناع الفحم وتدليك فروة الرأس والتدريج المتقن بيد عثمان جعلني جاهزاً بأفضل إطلالة دون أي تهيج للبشرة.',
  },
  {
    id: 'rev-4',
    clientName: 'Faisal Khan',
    clientNameAr: 'فيصل خان',
    clientRole: 'Logistics Founder',
    clientRoleAr: 'مؤسس شركة لوجستية',
    neighborhood: 'Al Shuhada',
    neighborhoodAr: 'الشهداء',
    serviceId: 'svc-beard',
    serviceName: 'Beard Sculpt & Hot Towel',
    serviceNameAr: 'نحت اللحية والمنشفة الساخنة',
    barberName: 'Fahad Al-Qahtani',
    barberNameAr: 'فهد القحطاني',
    visitFrequency: 'Weekly client · 22 visits',
    visitFrequencyAr: 'عميل أسبوعي · 22 زيارة',
    quote:
      'Rescheduling when my Riyadh traffic was delayed took ten seconds from my booking link, and the in-app chat let me coordinate right away. Easily the cleanest barbershop on Abi Jafar Al Mansour St.',
    quoteAr:
      'تعديل الموعد عند تأخري في زحام الرياض استغرق عشر ثوانٍ من رابط حجزي، والمحادثة الفورية ساعدتني في التنسيق مباشرة. بلا شك أرقى حلاق في شارع أبي جعفر المنصور.',
  },
];

interface TestimonialSliderProps {
  services: Service[];
  bookings?: Booking[];
  showCustomReviews?: boolean;
  onSelectService?: (service: Service) => void;
  accentStyle?: string;
}

export function TestimonialSlider({
  services,
  bookings = [],
  showCustomReviews = true,
  onSelectService,
  accentStyle,
}: TestimonialSliderProps) {
  const { isAr, dir, tr, localizeService, localizeStaff } = useI18n();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const items = useMemo<TestimonialItem[]>(() => {
    if (!showCustomReviews) return TESTIMONIALS;
    const customerSubmitted: TestimonialItem[] = bookings
      .filter((b) => b.status === 'completed' && b.rating && b.reviewText?.trim())
      .slice(0, 4)
      .map((b) => ({
        id: `booking-rev-${b.id}`,
        clientName: b.customerName,
        clientRole: b.serviceTier === 'vip' ? tr('VIP Lounge Guest', 'ضيف جناح VIP') : tr('Verified Client', 'عميل موثق'),
        neighborhood:
          b.bookingLocation === 'home'
            ? tr('Home Service', 'خدمة منزلية')
            : tr('Ghirnatah Studio', 'فرع غرناطة، الرياض'),
        serviceId: b.serviceId,
        serviceName: localizeService(b.serviceId, b.serviceName, '').name,
        barberName: localizeStaff(b.barberId, b.barberName, '').name,
        visitFrequency: `${b.rating}/5 ★ · ${b.date}`,
        rating: b.rating,
        quote: b.reviewText!.trim(),
      }));
    return [...customerSubmitted, ...TESTIMONIALS];
  }, [bookings, showCustomReviews, isAr]);

  const total = items.length;

  useEffect(() => {
    if (activeIndex >= total) {
      setActiveIndex(0);
    }
  }, [activeIndex, total]);

  const goTo = (index: number) => {
    setActiveIndex(((index % total) + total) % total);
  };

  useEffect(() => {
    if (isPaused || total <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [isPaused, total]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    setIsPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    if (Math.abs(delta) > 40) {
      goTo(delta < 0 ? activeIndex + 1 : activeIndex - 1);
    }
    touchStartX.current = null;
    setIsPaused(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goTo(isAr ? activeIndex - 1 : activeIndex + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goTo(isAr ? activeIndex + 1 : activeIndex - 1);
    }
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label={tr('Client reviews', 'آراء العملاء')}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onKeyDown={handleKeyDown}
      className="mt-10 pt-8 border-t border-stone-200/80 dark:border-stone-800/80"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-semibold text-stone-900 dark:text-stone-100">
            {tr('Verified Client Reviews', 'آراء العملاء الموثقة')}
          </h2>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-2 tabular-nums">
            <span>{tr('4.6 / 5 average rating', 'تقييم 4.6 / 5 على خرائط قوقل')}</span>
            <span aria-hidden="true">·</span>
            <span>{tr('560+ verified reviews in Ghirnatah, Riyadh', 'أكثر من 560 تقييماً في غرناطة، الرياض')}</span>
          </p>
        </div>

        {/* Navigation Controls */}
        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <span
            className="text-xs font-medium text-stone-500 dark:text-stone-400 tabular-nums me-1"
            aria-live="polite"
          >
            {activeIndex + 1} / {total}
          </span>
          <button
            type="button"
            onClick={() => goTo(activeIndex - 1)}
            aria-label={tr('Previous review', 'التقييم السابق')}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:border-amber-500/70 hover:text-stone-950 dark:hover:text-stone-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
          </button>
          <button
            type="button"
            onClick={() => goTo(activeIndex + 1)}
            aria-label={tr('Next review', 'التقييم التالي')}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:border-amber-500/70 hover:text-stone-950 dark:hover:text-stone-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <ChevronRight className="w-4 h-4 rtl:rotate-180" />
          </button>
        </div>
      </div>

      {/* Sliding Track Viewport (always dir="ltr" on flex track, inner slide keeps active dir) */}
      <div
        dir="ltr"
        className="rounded-3xl card-gradient border border-stone-200/80 dark:border-stone-800/80 overflow-hidden"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="flex transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${activeIndex * 100}%)` }}
        >
          {items.map((item, idx) => {
            const matchedService = services.find((s) => s.id === item.serviceId);
            const displayName = (isAr && item.clientNameAr) || item.clientName;
            const displayRole = (isAr && item.clientRoleAr) || item.clientRole;
            const displayNeighborhood = (isAr && item.neighborhoodAr) || item.neighborhood;
            const displayService = (isAr && item.serviceNameAr) || item.serviceName;
            const displayBarber = (isAr && item.barberNameAr) || item.barberName;
            const displayFreq = (isAr && item.visitFrequencyAr) || item.visitFrequency;
            const displayQuote = (isAr && item.quoteAr) || item.quote;
            const initials = displayName
              .split(' ')
              .map((part) => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();

            return (
              <article
                key={item.id}
                dir={dir}
                aria-hidden={idx !== activeIndex}
                className="w-full shrink-0 p-4 sm:p-8 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <Quote
                      className="w-5 h-5 text-amber-600/75 dark:text-amber-400/75"
                      aria-hidden="true"
                    />
                    {item.rating && (
                      <div className="flex items-center gap-0.5 text-amber-500" aria-label={`${item.rating} / 5`}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-3.5 h-3.5 ${
                              star <= item.rating! ? 'fill-amber-500 text-amber-500' : 'text-stone-300 dark:text-stone-700'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <blockquote className="text-sm sm:text-lg leading-relaxed text-stone-800 dark:text-stone-100">
                    “{displayQuote}”
                  </blockquote>
                </div>

                <div className="mt-6 pt-5 border-t border-stone-200/80 dark:border-stone-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl bg-amber-600 flex items-center justify-center text-white font-display text-sm font-bold shrink-0"
                      style={{ background: accentStyle || undefined }}
                    >
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {displayName}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span>{displayRole}</span>
                        <span aria-hidden="true">·</span>
                        <span>{displayNeighborhood}</span>
                        <span aria-hidden="true">·</span>
                        <span>{displayFreq}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="text-xs text-stone-500 dark:text-stone-400">
                      {displayService} · {displayBarber}
                    </span>
                    {matchedService && onSelectService && (
                      <button
                        type="button"
                        tabIndex={idx === activeIndex ? 0 : -1}
                        onClick={() => onSelectService(matchedService)}
                        className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] px-1"
                      >
                        {tr('Book this cut', 'احجز هذه القصة')}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Slide Progress Tabs */}
      <div
        className="mt-4 grid gap-2"
        style={{ gridTemplateColumns: `repeat(${Math.min(items.length, 6)}, minmax(0, 1fr))` }}
        role="tablist"
        aria-label={tr('Select client review', 'اختر رأي العميل')}
      >
        {items.slice(0, 6).map((item, idx) => {
          const isActive = idx === activeIndex;
          const displayName = (isAr && item.clientNameAr) || item.clientName;
          const displayNeighborhood = (isAr && item.neighborhoodAr) || item.neighborhood;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={tr(`Review by ${displayName}`, `تقييم ${displayName}`)}
              onClick={() => goTo(idx)}
              className="group py-2 flex flex-col items-start gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-md"
            >
              <span
                className={`h-1 w-full rounded-full transition-colors ${
                  isActive
                    ? 'bg-amber-600 dark:bg-amber-500'
                    : 'bg-stone-200 dark:bg-stone-800 group-hover:bg-stone-300 dark:group-hover:bg-stone-700'
                }`}
              />
              <span
                className={`hidden sm:block text-xs truncate max-w-full transition-colors ${
                  isActive
                    ? 'font-semibold text-stone-900 dark:text-stone-100'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                {displayName.split(' ')[0]} · {displayNeighborhood}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
