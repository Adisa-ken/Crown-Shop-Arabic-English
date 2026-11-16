import { ExternalLink, Globe, MapPin, MessageCircle, Phone, Star } from 'lucide-react';
import { useI18n } from '../i18n';
import type { ShopConnectLinks } from '../types';
import { resolveConnectLinks } from '../utils/connectLinks';

interface ConnectFooterSectionProps {
  connectLinks?: ShopConnectLinks;
  compact?: boolean;
  onOpenExplore?: () => void;
  onOpenHelp?: () => void;
}

function InstagramIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function TikTokIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.2a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.73a8.19 8.19 0 0 0 4.76 1.52V6.8a4.82 4.82 0 0 1-1-.11z" />
    </svg>
  );
}

export function ConnectFooterSection({
  connectLinks,
  compact = false,
}: ConnectFooterSectionProps) {
  const { tr, shopName, shopAddress, shopHoursSummary } = useI18n();
  const links = resolveConnectLinks(connectLinks);

  return (
    <footer
      data-testid="shop-connect-footer"
      className={`border-t border-slate-200/80 dark:border-white/[0.07] bg-white/75 dark:bg-[#0e1422]/85 backdrop-blur-md transition-colors ${
        compact ? 'py-6 px-4' : 'py-7 px-4 sm:px-6'
      }`}
    >
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 text-center md:text-start">
            <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              {shopName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-center md:justify-start gap-x-2 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#f06449] shrink-0" />
                <span>{shopAddress}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>{shopHoursSummary}</span>
            </p>
          </div>

          {/* Direct Contact: Call & WhatsApp */}
          <div className="flex flex-wrap items-center justify-center md:justify-end gap-2">
            {links.phoneHref && (
              <a
                href={links.phoneHref}
                data-testid="footer-call-link"
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#161d2f] hover:border-[#f06449]/60 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span dir="ltr">{links.phoneNumber}</span>
              </a>
            )}
            {links.whatsappHref && (
              <a
                href={links.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="footer-whatsapp-link"
                className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{tr('WhatsApp', 'واتساب')}</span>
              </a>
            )}
          </div>
        </div>

        {/* Social Media Showcase, Google Reviews & Website */}
        <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            {links.instagramUrl && (
              <a
                href={links.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="footer-instagram-link"
                className="min-h-[38px] px-3 rounded-xl bg-slate-100/80 dark:bg-[#161d2f] hover:bg-slate-200/80 dark:hover:bg-[#1e273e] border border-slate-200/80 dark:border-white/[0.07] text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <InstagramIcon className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                <span>{tr('Instagram', 'إنستقرام')}</span>
              </a>
            )}
            {links.tiktokUrl && (
              <a
                href={links.tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="footer-tiktok-link"
                className="min-h-[38px] px-3 rounded-xl bg-slate-100/80 dark:bg-[#161d2f] hover:bg-slate-200/80 dark:hover:bg-[#1e273e] border border-slate-200/80 dark:border-white/[0.07] text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <TikTokIcon className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400 shrink-0" />
                <span>{tr('TikTok', 'تيك توك')}</span>
              </a>
            )}
            {links.googleBusinessUrl && (
              <a
                href={links.googleBusinessUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="footer-google-reviews-link"
                className="min-h-[38px] px-3 rounded-xl bg-slate-100/80 dark:bg-[#161d2f] hover:bg-slate-200/80 dark:hover:bg-[#1e273e] border border-slate-200/80 dark:border-white/[0.07] text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                <span>{tr('Google Reviews (4.6 ★)', 'تقييمات قوقل (4.6 ★)')}</span>
              </a>
            )}
            {links.websiteUrl && (
              <a
                href={links.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="footer-website-link"
                className="min-h-[38px] px-3 rounded-xl bg-slate-100/80 dark:bg-[#161d2f] hover:bg-slate-200/80 dark:hover:bg-[#1e273e] border border-slate-200/80 dark:border-white/[0.07] text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span>{tr('Website', 'الموقع الرسمي')}</span>
                <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
              </a>
            )}
          </div>

          <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center sm:text-end">
            {tr('Ghirnatah · Riyadh, Saudi Arabia', 'غرناطة · الرياض، المملكة العربية السعودية')}
          </p>
        </div>
      </div>
    </footer>
  );
}
