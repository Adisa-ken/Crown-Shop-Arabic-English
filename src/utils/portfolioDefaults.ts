import type { BarberPortfolioItem, Service, StaffMember, StyleGalleryItem } from '../types';
import skinFadeImg from '../assets/images/lookbook_skin_fade_1794592947597.jpg';
import beardSculptImg from '../assets/images/lookbook_beard_sculpt_1794592949184.jpg';
import wavesLineupImg from '../assets/images/lookbook_waves_lineup_1794592949427.jpg';
import royalGroomingImg from '../assets/images/lookbook_royal_grooming_1794592950133.jpg';
import vipAfroTaperImg from '../assets/images/lookbook_vip_afro_taper_1794594059447.jpg';
import vipHomeImg from '../assets/images/lookbook_vip_home_grooming_1794594059447.jpg';
import portraitImg from '../assets/images/african_haircut_portrait_1794530403068.jpg';
import beardHotTowelImg from '../assets/images/service_beard_hot_towel_1794735764479.jpg';
import juniorCutImg from '../assets/images/service_junior_cut_1794735764553.jpg';
import barberTundePortrait from '../assets/images/barber_portrait_tunde_1794735764459.jpg';
import barberChidiPortrait from '../assets/images/barber_portrait_chidi_clean_1794735781002.jpg';
import barberMalikPortrait from '../assets/images/barber_portrait_malik_1794735766043.jpg';

const DEFAULT_SERVICE_IMAGES: Record<string, string> = {
  'svc-fade': skinFadeImg,
  'svc-cut-beard': beardSculptImg,
  'svc-beard': beardHotTowelImg,
  'svc-kids': juniorCutImg,
  'svc-vip': royalGroomingImg,
  'svc-vip-executive': vipHomeImg,
};

const DEFAULT_BARBER_PORTRAITS: Record<string, string> = {
  'barber-tunde': barberTundePortrait,
  'barber-chidi': barberChidiPortrait,
  'barber-malik': barberMalikPortrait,
};

const DEFAULT_PORTFOLIOS: Record<string, BarberPortfolioItem[]> = {
  'barber-tunde': [
    {
      id: 'pf-tunde-1',
      imageUrl: skinFadeImg,
      caption: 'Low Drop Skin Fade & Razor Crisp Edge',
      styleTag: 'Skin Fade',
      addedAt: '2026-10-01T10:00:00.000Z',
    },
    {
      id: 'pf-tunde-2',
      imageUrl: vipAfroTaperImg,
      caption: 'Textured Crop & Burst Taper',
      styleTag: 'Burst Taper',
      addedAt: '2026-10-05T14:00:00.000Z',
    },
    {
      id: 'pf-tunde-3',
      imageUrl: vipHomeImg,
      caption: 'Private VIP Executive Trim',
      styleTag: 'VIP Finish',
      addedAt: '2026-10-12T16:00:00.000Z',
    },
  ],
  'barber-chidi': [
    {
      id: 'pf-chidi-1',
      imageUrl: beardSculptImg,
      caption: 'Sculpted Boardroom Beard & Steam Line',
      styleTag: 'Beard Sculpt',
      addedAt: '2026-10-02T11:00:00.000Z',
    },
    {
      id: 'pf-chidi-2',
      imageUrl: wavesLineupImg,
      caption: 'Crisp Crop & Sharp Temple Fade',
      styleTag: 'Temple Fade',
      addedAt: '2026-10-08T12:00:00.000Z',
    },
  ],
  'barber-malik': [
    {
      id: 'pf-malik-1',
      imageUrl: royalGroomingImg,
      caption: 'Royal Hot Towel & Detox Grooming',
      styleTag: 'Hot Towel',
      addedAt: '2026-10-03T13:00:00.000Z',
    },
    {
      id: 'pf-malik-2',
      imageUrl: portraitImg,
      caption: 'Clean Executive Temple Cut',
      styleTag: 'Classic Cut',
      addedAt: '2026-10-10T15:00:00.000Z',
    },
  ],
};

export function getDefaultPortfolioForBarber(barberId: string): BarberPortfolioItem[] {
  return DEFAULT_PORTFOLIOS[barberId] ? [...DEFAULT_PORTFOLIOS[barberId]] : [];
}

export function getDefaultPortraitForBarber(barberId: string): string | undefined {
  return DEFAULT_BARBER_PORTRAITS[barberId];
}

export function getDefaultImageForService(serviceId: string): string | undefined {
  return DEFAULT_SERVICE_IMAGES[serviceId];
}

export function hydrateServicesWithImages(services: Service[]): Service[] {
  return services.map((svc) => ({
    ...svc,
    imageUrl: svc.imageUrl !== undefined ? svc.imageUrl : DEFAULT_SERVICE_IMAGES[svc.id],
  }));
}

export function hydrateStaffWithPortfolios(staff: StaffMember[]): StaffMember[] {
  return staff.map((member) => ({
    ...member,
    imageUrl:
      member.imageUrl !== undefined
        ? member.imageUrl
        : DEFAULT_BARBER_PORTRAITS[member.id],
    portfolio:
      member.portfolio !== undefined
        ? member.portfolio
        : getDefaultPortfolioForBarber(member.id),
  }));
}

const DEFAULT_STYLE_GALLERY: StyleGalleryItem[] = [
  {
    id: 'sg-skin-fade',
    name: 'Low Drop Skin Fade',
    description: 'Seamless skin gradient around the temples with a razor-crisp hairline.',
    imageUrl: skinFadeImg,
    linkedServiceId: 'svc-fade',
    createdAt: '2026-10-01T09:00:00.000Z',
  },
  {
    id: 'sg-cut-beard',
    name: 'Executive Taper & Beard Sculpt',
    description: 'Balanced crown taper paired with sharp symmetrical cheek and jawline sculpting.',
    imageUrl: beardSculptImg,
    linkedServiceId: 'svc-cut-beard',
    createdAt: '2026-10-02T09:00:00.000Z',
  },
  {
    id: 'sg-hot-towel-beard',
    name: 'Hot Towel & Straight-Razor Beard',
    description: 'Warm eucalyptus steam towel finish with conditioning balm and straight-edge detail.',
    imageUrl: beardHotTowelImg,
    linkedServiceId: 'svc-beard',
    createdAt: '2026-10-03T09:00:00.000Z',
  },
  {
    id: 'sg-junior-cut',
    name: 'Classic Junior Taper',
    description: 'Gentle clipper fade and tidy natural neckline tailored for under-12 clients.',
    imageUrl: juniorCutImg,
    linkedServiceId: 'svc-kids',
    createdAt: '2026-10-04T09:00:00.000Z',
  },
  {
    id: 'sg-royal-grooming',
    name: 'The Royal Grooming Ritual',
    description: 'Full haircut, steam facial detox, beard sculpting, and warm towel finish.',
    imageUrl: royalGroomingImg,
    linkedServiceId: 'svc-vip',
    createdAt: '2026-10-05T09:00:00.000Z',
  },
  {
    id: 'sg-waves-lineup',
    name: 'Crisp Crop & Sharp Temple Fade',
    description: 'Even grain cut preserving natural crown flow with sharp temple blend and line-up.',
    imageUrl: wavesLineupImg,
    createdAt: '2026-10-06T09:00:00.000Z',
  },
  {
    id: 'sg-afro-taper',
    name: 'Textured Crop & Burst Taper',
    description: 'Defined crown texture balanced by a clean tapered side profile.',
    imageUrl: vipAfroTaperImg,
    createdAt: '2026-10-07T09:00:00.000Z',
  },
  {
    id: 'sg-vip-executive',
    name: 'VIP Executive Lounge Finish',
    description: 'Private-chair executive cut and camera-ready event grooming experience.',
    imageUrl: vipHomeImg,
    linkedServiceId: 'svc-vip-executive',
    createdAt: '2026-10-08T09:00:00.000Z',
  },
];

export function getDefaultStyleGallery(): StyleGalleryItem[] {
  return DEFAULT_STYLE_GALLERY.map((item) => ({ ...item }));
}

export function hydrateStyleGallery(items?: StyleGalleryItem[]): StyleGalleryItem[] {
  if (!Array.isArray(items)) {
    return getDefaultStyleGallery();
  }
  return items
    .filter(
      (item): item is StyleGalleryItem =>
        Boolean(item && typeof item.name === 'string' && typeof item.imageUrl === 'string')
    )
    .map((item) => ({
      ...item,
      name: item.name.trim(),
      description: (item.description || '').trim(),
    }));
}

