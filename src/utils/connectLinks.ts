import { BRAND } from '../brand';
import type { ShopConnectLinks } from '../types';

export interface ResolvedConnectLinks {
  instagramUrl: string;
  tiktokUrl: string;
  googleBusinessUrl: string;
  websiteUrl: string;
  phoneNumber: string;
  phoneHref: string;
  whatsappNumber: string;
  whatsappHref: string;
}

function normalizeHttpUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

function normalizePhoneDigits(raw?: string): string {
  return (raw || '').replace(/[^\d]/g, '');
}

export function resolveConnectLinks(
  links?: ShopConnectLinks,
  prefillMessage = 'Hello Smartcuts Barbershop Riyadh! I would like to inquire about an appointment.'
): ResolvedConnectLinks {
  const instagramUrl = normalizeHttpUrl(
    links?.instagramUrl ?? BRAND.social.instagramUrl
  );
  const tiktokUrl = normalizeHttpUrl(
    links?.tiktokUrl ?? BRAND.social.tiktokUrl
  );
  const googleBusinessUrl = normalizeHttpUrl(
    links?.googleBusinessUrl ?? BRAND.social.googleBusinessUrl
  );
  const websiteUrl = normalizeHttpUrl(
    links?.websiteUrl ?? BRAND.social.websiteUrl
  );

  const phoneNumber = (
    links?.phoneNumber ?? BRAND.social.phoneNumber ?? BRAND.phone
  ).trim();
  const cleanTel = phoneNumber.replace(/[^\d+]/g, '');
  const phoneHref = cleanTel ? `tel:${cleanTel}` : '';

  const whatsappNumber = (
    links?.whatsappNumber ?? BRAND.social.whatsappNumber ?? phoneNumber
  ).trim();
  const waDigits = normalizePhoneDigits(whatsappNumber);
  const whatsappHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(prefillMessage)}`
    : '';

  return {
    instagramUrl,
    tiktokUrl,
    googleBusinessUrl,
    websiteUrl,
    phoneNumber,
    phoneHref,
    whatsappNumber,
    whatsappHref,
  };
}
