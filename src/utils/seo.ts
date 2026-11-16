import type { ShopSettings } from '../types';

export interface SitemapRouteConfig {
  path: string;
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly';
  priority: number;
}

export const SITEMAP_CONFIG: {
  defaultHostname: string;
  routes: SitemapRouteConfig[];
} = {
  defaultHostname: 'https://smartcuts-riyadh-booking.web.app',
  routes: [
    { path: '/', changefreq: 'daily', priority: 1.0 },
    { path: '/#book', changefreq: 'daily', priority: 0.9 },
    { path: '/#manage', changefreq: 'weekly', priority: 0.7 },
    { path: '/#signup', changefreq: 'monthly', priority: 0.6 },
  ],
};

const DEFAULT_SEO_SHOP = {
  businessName: 'Smartcuts Barbershop',
  tagline: 'Precision cuts, hot towel shaves, and modern grooming in Riyadh.',
  address: '2761 Abi Jafar Al Mansour St, Ghirnatah, Riyadh 14232, Saudi Arabia',
  phone: '+966 58 284 0145',
  currency: 'SAR',
  currencySymbol: 'SAR ',
  closedDays: [] as number[],
  openingHours: { start: '10:00', end: '23:30' },
  services: [
    {
      name: 'Precision Skin Fade',
      description: 'Clean foil razor blend, tailored top trim, and conditioning wash.',
      price: 65,
      vipPrice: 110,
    },
    {
      name: 'Haircut & Beard Combo',
      description: 'Signature haircut plus sharp hot-towel beard sculpt & line-up.',
      price: 95,
      vipPrice: 150,
    },
    {
      name: 'Beard Sculpt & Hot Towel',
      description: 'Steam towel, conditioning beard oil, and crisp straight-razor line-up.',
      price: 45,
      vipPrice: 75,
    },
  ],
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates an XML Sitemap (sitemaps.org 0.9) for local search engine indexing.
 */
export function generateSitemapXml(
  baseUrl = SITEMAP_CONFIG.defaultHostname,
  lastmod = new Date().toISOString().slice(0, 10),
  routes: SitemapRouteConfig[] = SITEMAP_CONFIG.routes
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const urls = routes
    .map((route) => {
      const loc = route.path === '/' ? `${cleanBase}/` : `${cleanBase}${route.path}`;
      return [
        '  <url>',
        `    <loc>${escapeXml(loc)}</loc>`,
        `    <lastmod>${escapeXml(lastmod)}</lastmod>`,
        `    <changefreq>${route.changefreq}</changefreq>`,
        `    <priority>${route.priority.toFixed(1)}</priority>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    '</urlset>',
  ].join('\n');
}

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/**
 * Builds Schema.org BarberShop / LocalBusiness JSON-LD structured data
 * to improve local booking discoverability in Google Search & Maps.
 */
export function buildBarberShopJsonLd(
  baseUrl = SITEMAP_CONFIG.defaultHostname,
  settings?: Pick<ShopSettings, 'services' | 'openingHours' | 'closedDays' | 'connectLinks'>
): Record<string, unknown> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const services =
    settings?.services && settings.services.length > 0
      ? settings.services
      : DEFAULT_SEO_SHOP.services;
  const openingHours = settings?.openingHours ?? DEFAULT_SEO_SHOP.openingHours;
  const closedDays = settings?.closedDays ?? DEFAULT_SEO_SHOP.closedDays;
  const openDays = DAY_NAMES.filter((_, idx) => !closedDays.includes(idx));
  const prices = services.map((s) => s.price);
  const maxPrices = services.map((s) => s.vipPrice ?? s.price);
  const sameAs = [
    settings?.connectLinks?.instagramUrl || 'https://www.instagram.com/smartcuts.riyadh',
    settings?.connectLinks?.tiktokUrl || 'https://www.tiktok.com/@smartcuts.riyadh',
    settings?.connectLinks?.googleBusinessUrl ||
      'https://maps.google.com/?q=2761+Abi+Jafar+Al+Mansour+St,+Ghirnatah,+Riyadh+14232,+Saudi+Arabia',
    settings?.connectLinks?.websiteUrl || 'https://www.fresha.com',
  ].filter(Boolean);

  return {
    '@context': 'https://schema.org',
    '@type': 'BarberShop',
    name: DEFAULT_SEO_SHOP.businessName,
    description: DEFAULT_SEO_SHOP.tagline,
    url: `${cleanBase}/`,
    telephone: settings?.connectLinks?.phoneNumber || DEFAULT_SEO_SHOP.phone,
    sameAs,
    priceRange: `${DEFAULT_SEO_SHOP.currencySymbol}${Math.min(...prices).toLocaleString()} - ${DEFAULT_SEO_SHOP.currencySymbol}${Math.max(...maxPrices).toLocaleString()}`,
    currenciesAccepted: DEFAULT_SEO_SHOP.currency,
    paymentAccepted: 'Card, Bank Transfer, Cash',
    address: {
      '@type': 'PostalAddress',
      streetAddress: DEFAULT_SEO_SHOP.address,
      addressLocality: 'Riyadh',
      addressCountry: 'SA',
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: openDays,
        opens: openingHours.start,
        closes: openingHours.end,
      },
    ],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: `${DEFAULT_SEO_SHOP.businessName} Grooming Menu`,
      itemListElement: services.map((svc) => ({
        '@type': 'Offer',
        itemOffered: {
          '@type': 'Service',
          name: svc.name,
          description: svc.description,
        },
        price: String(svc.price),
        priceCurrency: DEFAULT_SEO_SHOP.currency,
      })),
    },
    potentialAction: {
      '@type': 'ReserveAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${cleanBase}/#book`,
        actionPlatform: [
          'http://schema.org/DesktopWebPlatform',
          'http://schema.org/MobileWebPlatform',
        ],
      },
      result: {
        '@type': 'Reservation',
        name: `Book Haircut or Grooming Session at ${DEFAULT_SEO_SHOP.businessName}`,
      },
    },
  };
}
