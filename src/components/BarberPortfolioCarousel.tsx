import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Camera, Maximize2, X, Check } from 'lucide-react';
import { useI18n } from '../i18n';
import type { BarberPortfolioItem, StaffMember } from '../types';

interface BarberPortfolioCarouselProps {
  staff: StaffMember[];
  selectedBarberId: string;
  accentColor?: string;
  onSelectBarber?: (barberId: string) => void;
}

interface FlattenedPortfolioItem extends BarberPortfolioItem {
  barberId: string;
  barberName: string;
  barberRole: string;
}

const CAPTION_AR: Record<string, string> = {
  'Low Drop Skin Fade & Razor Line': 'تدريج جلد منخفض وتحديد بالموس',
  'Sharp Beard Sculpt & Hot Towel Contour': 'نحت اللحية وتحديد بالمنشفة الساخنة',
  'Crisp Crop & Sharp Temple Fade': 'قصة مرتبة وتدريج صدغ حاد',
  'Textured Crop & Burst Taper': 'قصة عصرية متناسقة وتدريج جانبي',
  'Executive Royal Grooming Finish': 'إطلالة الجلسة الملكية للتنفيذيين',
  'Junior Gentleman Taper': 'تدريج أنيق ومرتب للصغار',
};

const TAG_AR: Record<string, string> = {
  'Skin Fade': 'تدريج جلد',
  'Beard Sculpt': 'نحت اللحية',
  'Classic Cut': 'قصة كلاسيكية',
  'Taper Fade': 'تدريج جانبي',
  'VIP Royal': 'ملكي VIP',
  Junior: 'أطفال',
};

export function BarberPortfolioCarousel({
  staff,
  selectedBarberId,
  accentColor,
  onSelectBarber,
}: BarberPortfolioCarouselProps) {
  const { isAr, dir, tr, localizeStaff } = useI18n();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [filterBarberId, setFilterBarberId] = useState<string>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxItem, setLightboxItem] = useState<FlattenedPortfolioItem | null>(null);

  const effectiveFilter =
    selectedBarberId && selectedBarberId !== 'any' && filterBarberId === 'all'
      ? 'all'
      : filterBarberId;

  const allItems = useMemo<FlattenedPortfolioItem[]>(() => {
    const out: FlattenedPortfolioItem[] = [];
    for (const member of staff) {
      const photos = member.portfolio || [];
      const loc = localizeStaff(member.id, member.name, member.role, member.specialty);
      for (const item of photos) {
        out.push({
          ...item,
          barberId: member.id,
          barberName: loc.name,
          barberRole: loc.role,
        });
      }
    }
    return out;
  }, [staff, isAr]);

  const visibleItems = useMemo(() => {
    if (effectiveFilter === 'all') return allItems;
    return allItems.filter((item) => item.barberId === effectiveFilter);
  }, [allItems, effectiveFilter]);

  if (allItems.length === 0) return null;

  const barbersWithPhotos = staff.filter((m) => (m.portfolio || []).length > 0);

  const scrollByCard = (direction: -1 | 1) => {
    const container = scrollRef.current;
    if (!container) return;
    const cardWidth = Math.max(240, Math.round(container.clientWidth * 0.72));
    container.scrollBy({ left: direction * cardWidth, behavior: 'smooth' });
  };

  const handleScroll = () => {
    const container = scrollRef.current;
    if (!container || visibleItems.length === 0) return;
    const maxScroll = Math.max(1, container.scrollWidth - container.clientWidth);
    const ratio = container.scrollLeft / maxScroll;
    const idx = Math.min(
      visibleItems.length - 1,
      Math.max(0, Math.round(ratio * (visibleItems.length - 1)))
    );
    setActiveIndex(idx);
  };

  const getCaption = (raw?: string) => {
    const text = raw || 'Master Cut & Finish';
    return isAr ? CAPTION_AR[text] || text : text;
  };

  const getTag = (raw?: string) => {
    if (!raw) return '';
    return isAr ? TAG_AR[raw] || raw : raw;
  };

  return (
    <section
      aria-label={tr('Barber Portfolio Gallery', 'معرض أعمال الحلاقين')}
      className="bg-white dark:bg-[#13110e] border border-stone-200/80 dark:border-stone-800/90 rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Camera className="w-4 h-4 text-amber-500" />
            <span>{tr('Barber Portfolio', 'معرض أعمال الحلاقين')}</span>
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {tr(
              'Swipe recent cuts & beard work from our barbers before choosing your chair.',
              'استعرض أحدث القصات وأعمال نحت اللحية لحلاقينا قبل اختيار الكرسي.'
            )}
          </p>
        </div>

        {visibleItems.length > 1 && (
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              aria-label={tr('Previous portfolio photo', 'الصورة السابقة')}
              onClick={() => scrollByCard(-1)}
              className="w-8 h-8 rounded-full border border-stone-200 dark:border-stone-700 flex items-center justify-center text-stone-600 dark:text-stone-300 hover:border-amber-500 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
            </button>
            <button
              type="button"
              aria-label={tr('Next portfolio photo', 'الصورة التالية')}
              onClick={() => scrollByCard(1)}
              className="w-8 h-8 rounded-full border border-stone-200 dark:border-stone-700 flex items-center justify-center text-stone-600 dark:text-stone-300 hover:border-amber-500 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        )}
      </div>

      {/* Filter by barber */}
      {barbersWithPhotos.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => {
              setFilterBarberId('all');
              setActiveIndex(0);
              scrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
            }}
            className={`min-h-[32px] px-3 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
              filterBarberId === 'all'
                ? 'bg-amber-500 text-stone-950'
                : 'bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            {tr('All Barbers', 'كل الحلاقين')} ({allItems.length})
          </button>
          {barbersWithPhotos.map((m) => {
            const loc = localizeStaff(m.id, m.name, m.role);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setFilterBarberId(m.id);
                  setActiveIndex(0);
                  scrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                }}
                className={`min-h-[32px] px-3 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                  filterBarberId === m.id
                    ? 'bg-amber-500 text-stone-950'
                    : 'bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {loc.name.split(' ')[0]} ({(m.portfolio || []).length})
              </button>
            );
          })}
        </div>
      )}

      {/* Horizontal Touch-Swipeable Snap Gallery */}
      <div
        ref={scrollRef}
        dir="ltr"
        onScroll={handleScroll}
        className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar pb-1"
      >
        {visibleItems.map((item) => {
          const isChosen = selectedBarberId === item.barberId;
          const displayCaption = getCaption(item.caption);
          const displayTag = getTag(item.styleTag);
          return (
            <div
              key={item.id}
              dir={dir}
              className="snap-start shrink-0 w-[235px] sm:w-[260px] rounded-2xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 flex flex-col"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-900 group">
                <img
                  src={item.imageUrl}
                  alt={displayCaption}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none" />
                {displayTag && (
                  <span className="absolute top-2.5 start-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black/70 text-amber-300 border border-amber-500/30 backdrop-blur-xs">
                    {displayTag}
                  </span>
                )}
                <button
                  type="button"
                  aria-label={tr(`Inspect photo ${displayCaption}`, `تكبير الصورة ${displayCaption}`)}
                  onClick={() => setLightboxItem(item)}
                  className="absolute top-2.5 end-2.5 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/85 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-stone-900 dark:text-stone-100 line-clamp-1">
                    {displayCaption}
                  </p>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    {isAr ? `${item.barberName} · ${item.barberRole}` : `By ${item.barberName} · ${item.barberRole}`}
                  </p>
                </div>

                {onSelectBarber && (
                  <button
                    type="button"
                    onClick={() => onSelectBarber(item.barberId)}
                    className={`w-full min-h-[34px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      isChosen
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500 hover:text-stone-950'
                    }`}
                    style={
                      !isChosen && accentColor
                        ? undefined
                        : undefined
                    }
                  >
                    {isChosen ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>{tr('Selected', 'تم الاختيار')}</span>
                      </>
                    ) : (
                      <span>{tr(`Book ${item.barberName.split(' ')[0]} →`, `احجز مع ${item.barberName.split(' ')[0]} ←`)}</span>
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Swipe dot indicator */}
      {visibleItems.length > 1 && (
        <div className="flex items-center justify-center gap-1.5 pt-0.5" aria-hidden="true">
          {visibleItems.map((item, idx) => (
            <span
              key={item.id}
              className={`h-1.5 rounded-full transition-all ${
                idx === activeIndex
                  ? 'w-5 bg-amber-500'
                  : 'w-1.5 bg-stone-300 dark:bg-stone-700'
              }`}
            />
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tr('Portfolio Photo Preview', 'معاينة الصورة')}
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl overflow-hidden bg-stone-950 border border-stone-800 shadow-2xl"
          >
            <div className="relative aspect-[4/3] w-full bg-black">
              <img
                src={lightboxItem.imageUrl}
                alt={getCaption(lightboxItem.caption)}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                aria-label={tr('Close preview', 'إغلاق المعاينة')}
                onClick={() => setLightboxItem(null)}
                className="absolute top-3 end-3 w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">
                  {getCaption(lightboxItem.caption)}
                </p>
                <p className="text-xs text-stone-400">
                  {lightboxItem.barberName} · {lightboxItem.barberRole}
                </p>
              </div>
              {onSelectBarber && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectBarber(lightboxItem.barberId);
                    setLightboxItem(null);
                  }}
                  className="min-h-[40px] px-4 rounded-xl text-xs font-bold bg-amber-500 text-stone-950 hover:bg-amber-400 shrink-0 cursor-pointer"
                >
                  {tr(`Book ${lightboxItem.barberName.split(' ')[0]}`, `احجز مع ${lightboxItem.barberName.split(' ')[0]}`)}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
