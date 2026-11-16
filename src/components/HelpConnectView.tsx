import { useMemo, useState } from 'react';
import {
  ChevronRight,
  ExternalLink,
  Globe,
  Headphones,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Star,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { ShopSettings } from '../types';
import { resolveConnectLinks } from '../utils/connectLinks';
import { FAQ } from './FAQ';

interface HelpConnectViewProps {
  settings: ShopSettings;
  onBookNow: () => void;
  onOpenManage: () => void;
}

export function HelpConnectView({
  settings,
  onBookNow,
  onOpenManage,
}: HelpConnectViewProps) {
  const { tr, shopAddress, shopHoursSummary, shopPlusCode, localizeFaq } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const links = resolveConnectLinks(settings.connectLinks);

  const visibleFaqs = useMemo(() => {
    const active = (settings.faqs || []).filter((f) => f.active !== false);
    if (!searchQuery.trim()) return active;
    const q = searchQuery.trim().toLowerCase();
    return active.filter((item) => {
      const loc = localizeFaq(item);
      return (
        loc.question.toLowerCase().includes(q) ||
        loc.answer.toLowerCase().includes(q)
      );
    });
  }, [settings.faqs, searchQuery, localizeFaq]);

  const quickFaqCards = visibleFaqs.slice(0, 3);

  return (
    <div
      data-testid="help-connect-view"
      className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6"
    >
      {/* Hero Icon + Title + Search Input (IMG_0459 style) */}
      <div className="text-center space-y-4">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#161d2f] dark:bg-[#1a2236] border border-slate-200/20 dark:border-white/[0.08] flex items-center justify-center shadow-md">
          <Headphones className="w-7 h-7 text-[#f06449]" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50 text-balance">
            {tr('How Can We Help You?', 'كيف يمكننا مساعدتك؟')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {tr(
              'Search quick answers or contact Smartcuts Barbershop Riyadh directly.',
              'ابحث في الأسئلة الشائعة أو تواصل مع حلاق قصات الشعر الأنيقة في الرياض مباشرة.'
            )}
          </p>
        </div>

        <div className="relative max-w-xl mx-auto">
          <Search
            className="w-4 h-4 text-slate-400 absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={tr('Search or ask a question', 'ابحث أو اطرح سؤالاً')}
            placeholder={tr('Search or ask a question', 'ابحث أو اطرح سؤالاً...')}
            className="w-full min-h-[46px] ps-11 pe-4 rounded-2xl bg-white dark:bg-[#161d2f] border border-slate-200/80 dark:border-white/[0.08] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f06449]/70"
          />
        </div>
      </div>

      {/* Horizontal Frequently Asked Cards */}
      {quickFaqCards.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              {tr('Frequently asked', 'الأكثر شيوعاً')}
            </h2>
            <span className="text-xs font-semibold text-[#f06449]">
              {visibleFaqs.length} {tr('topics', 'مواضيع')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {quickFaqCards.map((item) => {
              const loc = localizeFaq(item);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.06] p-3.5 space-y-1.5"
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {loc.question}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-3 leading-relaxed">
                    {loc.answer}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Grouped Direct Contact, Social Media & Google Review List (IMG_0459 grouped inset card) */}
      <section className="space-y-2.5">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
          {tr('Contact, Social Media & Reviews', 'التواصل، السوشيال ميديا والتقييمات')}
        </h2>

        <div className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] divide-y divide-slate-200/70 dark:divide-white/[0.06] overflow-hidden">
          {links.phoneHref && (
            <a
              href={links.phoneHref}
              className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <Phone className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tr('Call Shop Desk', 'اتصال هاتفي مباشر')}
                  </p>
                  <p dir="ltr" className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {links.phoneNumber} · {shopHoursSummary}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
            </a>
          )}

          {links.whatsappHref && (
            <a
              href={links.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#25D366] text-white flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tr('WhatsApp Message', 'مراسلة واتساب')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {tr('Chat directly for Riyadh chair availability & home service', 'تواصل فوري لحجوزات الصالون والخدمة المنزلية')}
                  </p>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>
          )}

          {links.googleBusinessUrl && (
            <a
              href={links.googleBusinessUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                  <Star className="w-4 h-4 fill-slate-950" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tr('Google My Business Reviews', 'صفحة تقييمات قوقل')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {tr('4.6 ★ (563 reviews) — Read or leave a review', 'تقييم 4.6 ★ (563 تقييم) — اقرأ أو أضف تقييمك')}
                  </p>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>
          )}

          {links.instagramUrl && (
            <a
              href={links.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 via-pink-500 to-violet-600 text-white flex items-center justify-center shrink-0 font-bold text-xs">
                  IG
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tr('Instagram Showcase', 'حساب إنستقرام')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {tr('Fresh skin fades, beard work & Riyadh transformations', 'أحدث قصات التدريج ونحت اللحية في الرياض')}
                  </p>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>
          )}

          {links.tiktokUrl && (
            <a
              href={links.tiktokUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-black border border-white/15 text-cyan-400 flex items-center justify-center shrink-0 font-bold text-xs">
                  TT
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tr('TikTok Barber Reels', 'حساب تيك توك')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {tr('Watch short grooming reels from Ghirnatah', 'شاهد مقاطع الحلاقة اليومية من فرع غرناطة')}
                  </p>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>
          )}

          {links.websiteUrl && (
            <a
              href={links.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-sky-500 text-white flex items-center justify-center shrink-0">
                  <Globe className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tr('Official Website', 'الموقع الرسمي')}
                  </p>
                  <p dir="ltr" className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {links.websiteUrl}
                  </p>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>
          )}

          <a
            href={links.googleBusinessUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#f06449] text-white flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tr('Riyadh Shop Directions', 'موقع الصالون في الرياض')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {shopAddress} · <span dir="ltr">{shopPlusCode}</span>
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
          </a>
        </div>
      </section>

      {/* Expandable Full FAQ List */}
      {visibleFaqs.length > 0 ? (
        <FAQ faqs={visibleFaqs} />
      ) : (
        <div className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {tr('No matching FAQ found', 'لم يتم العثور على أسئلة مطابقة')}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('Message us on WhatsApp or call the desk directly above.', 'راسلنا عبر واتساب أو اتصل بنا مباشرة أعلاه.')}
          </p>
        </div>
      )}

      {/* Quick Action Buttons */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onBookNow}
          className="min-h-[46px] px-4 rounded-2xl bg-[#f06449] hover:bg-[#e1553b] text-white text-sm font-bold cursor-pointer transition-colors"
        >
          {tr('Book Appointment', 'احجز موعداً')}
        </button>
        <button
          type="button"
          onClick={onOpenManage}
          className="min-h-[46px] px-4 rounded-2xl border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-[#161d2f] text-slate-800 dark:text-slate-100 text-sm font-semibold cursor-pointer transition-colors"
        >
          {tr('Manage My Booking', 'إدارة حجزي')}
        </button>
      </div>
    </div>
  );
}
