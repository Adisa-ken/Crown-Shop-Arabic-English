import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { BRAND } from './brand';
import type { FaqItem, NotificationEventType } from './types';
import type { FeatureDescriptor } from './utils/features';
import { getNotificationEventLabel } from './utils/notifications';

export type Language = 'en' | 'ar';

const LANG_STORAGE_KEY = 'wl_lang';

interface I18nContextValue {
  lang: Language;
  isAr: boolean;
  dir: 'ltr' | 'rtl';
  setLang: (next: Language) => void;
  toggleLang: () => void;
  tr: (en: string, ar: string) => string;
  shopName: string;
  shopTagline: string;
  shopAddress: string;
  shopPlusCode: string;
  shopHoursSummary: string;
  shopZones: string;
  localizeService: (id: string, fallbackName: string, fallbackDesc: string) => { name: string; description: string };
  localizeAddon: (id: string, fallbackName: string, fallbackDesc?: string) => { name: string; description?: string };
  localizeStaff: (id: string, fallbackName: string, fallbackRole: string, fallbackSpecialty?: string) => {
    name: string;
    role: string;
    specialty?: string;
  };
  localizeStyle: (id: string, fallbackName: string, fallbackDesc: string) => { name: string; description: string };
  localizeFaq: (faq: FaqItem) => { question: string; answer: string };
  localizeTier: (tier: string) => string;
  localizeBookingStatus: (status: string) => string;
  localizeSlotLabel: (label: string) => string;
  localizeWeekdayShort: (dayShort: string) => string;
  localizeMonthShort: (monthShort: string) => string;
  localizeFeature: (item: FeatureDescriptor) => {
    title: string;
    description: string;
    pausedNote: string;
    category: string;
  };
  localizeNotificationEvent: (eventType: NotificationEventType | string) => string;
}

const SERVICE_AR: Record<string, { name: string; description: string }> = {
  'svc-fade': {
    name: 'قصة وتدريج دقيق',
    description: 'تحديد بالموس، تدريج متقن، وغسيل بالشامبو.',
  },
  'svc-cut-beard': {
    name: 'قصة شعر ونحت اللحية',
    description: 'قصة كاملة مع تحديد اللحية بالمنشفة الساخنة.',
  },
  'svc-beard': {
    name: 'نحت اللحية والمنشفة الساخنة',
    description: 'زيت اللحية، بخار دافئ، وتحديد حاد بالموس.',
  },
  'svc-kids': {
    name: 'قصة أنيقة للصغار (أقل من 12)',
    description: 'قصة مرتبة ومريحة مع تسريح لطيف.',
  },
  'svc-vip': {
    name: 'الجلسة الملكية الكاملة VIP',
    description: 'قصة شعر، حلاقة لحية، تدليك فروة الرأس، وعناية بالبشرة.',
  },
  'svc-vip-executive': {
    name: 'جناح التنفيذيين VIP (منطقة خاصة)',
    description: 'جلسة عناية متكاملة في مقصورة خاصة بالمنشفة الساخنة والقهوة العربية الفاخرة.',
  },
};

const ADDON_AR: Record<string, { name: string; description: string }> = {
  'addon-beard-trim': {
    name: 'تحديد اللحية والشارب',
    description: 'تشذيب دقيق للشارب وتحديد الحواف بالموس',
  },
  'addon-hot-towel': {
    name: 'بخار المنشفة الساخنة والزيت',
    description: 'منشفة دافئة مع زيت الأركان المهدئ للبشرة',
  },
  'addon-black-mask': {
    name: 'قناع الفحم المنقي للبشرة',
    description: 'تنظيف عميق للمسام وإزالة الرؤوس السوداء',
  },
  'addon-hair-dye': {
    name: 'صبغة وتغطية طبيعية للشعر',
    description: 'لون طبيعي متدرج يخفي الشيب بلمسة نظيفة',
  },
  'addon-lineup': {
    name: 'تحديد سريع بالموس والرقبة',
    description: 'تجديد حاد لخط الجبهة ومحيط الأذنين والرقبة',
  },
};

const STAFF_AR: Record<string, { name: string; role: string; specialty: string }> = {
  'barber-tunde': {
    name: 'فهد القحطاني',
    role: 'حلاق محترف أول',
    specialty: 'تدريج البشرة وتحديد الموس الدقيق',
  },
  'barber-chidi': {
    name: 'بلال أحمد',
    role: 'مصمم شعر خبير',
    specialty: 'نحت اللحية وتنسيق الكثافة',
  },
  'barber-malik': {
    name: 'عثمان رضا',
    role: 'حلاق محترف',
    specialty: 'التدريج الكلاسيكي والقصات التنفيذية',
  },
};

const STYLE_AR: Record<string, { name: string; description: string }> = {
  'sg-skin-fade': {
    name: 'تدريج جلد منخفض متقن',
    description: 'تدرج سلس حول الصدغين مع خط جبهة محدد بدقة الموس.',
  },
  'sg-cut-beard': {
    name: 'قصة تنفيذية ونحت اللحية',
    description: 'قصة متوازنة لأعلى الرأس مع تحديد متناظر للوجنتين وخط الفك.',
  },
  'sg-hot-towel-beard': {
    name: 'نحت اللحية بالمنشفة الساخنة والموس',
    description: 'منشفة بخار دافئة مع بلسم مرطب وتحديد حاد بالموس المستقيم.',
  },
  'sg-junior-cut': {
    name: 'قصة أنيقة للصغار (تحت 12)',
    description: 'تدرج لطيف ومرتب بالماكينة مع تشذيب طبيعي للرقبة مخصص للصغار.',
  },
  'sg-royal-grooming': {
    name: 'طقوس العناية الملكية الكاملة',
    description: 'قصة شعر كاملة، تنظيف البشرة بالبخار، نحت اللحية ومنشفة دافئة.',
  },
  'sg-waves-lineup': {
    name: 'تموجات طبيعية وتدريج صدغ حاد',
    description: 'قصة متساوية تحافظ على انسيابية الشعر مع تحديد الصدغين والجبهة.',
  },
  'sg-afro-taper': {
    name: 'قصة كروب متدرجة الكثافة',
    description: 'ملمس حيوي متناسق لأعلى الشعر مع تدريج جانبي نظيف ومتوازن.',
  },
  'sg-vip-executive': {
    name: 'إطلالة جناح التنفيذيين VIP',
    description: 'جلسة عناية في مقعد خاص وتصفيف احترافي جاهز للمناسبات.',
  },
};

const FAQ_AR: Record<string, { question: string; answer: string }> = {
  'faq-1': {
    question: 'هل أحتاج إلى حساب مسبق للحجز؟',
    answer: 'لا. يمكنك الحجز كزائر خلال ثوانٍ أو تسجيل حساب لحفظ مواعيدك ونقاط الولاء ورمز إحالة الأصدقاء.',
  },
  'faq-2': {
    question: 'كم تبلغ قيمة العربون وماذا لو ألغيت الموعد؟',
    answer: 'يمكن تأكيد المواعيد بعربون يسير أو الدفع عند الوصول حسب إعدادات الصالون. عند الإلغاء قبل الموعد بوقت كافٍ يتم استرداد العربون خلال 3 إلى 5 أيام عمل.',
  },
  'faq-3': {
    question: 'ما هي ساعات عمل حلاق قصات الشعر الأنيقة بالرياض؟',
    answer: 'نفتح أبوابنا يومياً في حي غرناطة بالرياض من الساعة 10:00 صباحاً حتى 11:30 مساءً.',
  },
  'faq-4': {
    question: 'كيف أحصل على نقاط الولاء ومكافأة دعوة صديق؟',
    answer: 'تُضاف نقاط الولاء تلقائياً بعد إتمام زيارتك، وعند دعوة صديق برابطك يحصل على خصم فوري وتُضاف مكافأة في رصيدك بعد أول زيارة مكتملة له.',
  },
};

const TIER_AR: Record<string, string> = {
  Member: 'عضو',
  'Gold Chair': 'الكرسي الذهبي',
  'Crown VIP': 'كبار الشخصيات VIP',
};

const STATUS_AR: Record<string, string> = {
  confirmed: 'مؤكد',
  completed: 'مكتمل',
  cancelled: 'ملغي',
  'no-show': 'لم يحضر',
  waiting: 'في الانتظار',
  'in-chair': 'على الكرسي الآن',
  notified: 'تم الإشعار',
  booked: 'تم الحجز',
  expired: 'منتهي',
};

const WEEKDAY_AR: Record<string, string> = {
  Today: 'اليوم',
  Sun: 'الأحد',
  Mon: 'الإثنين',
  Tue: 'الثلاثاء',
  Wed: 'الأربعاء',
  Thu: 'الخميس',
  Fri: 'الجمعة',
  Sat: 'السبت',
};

const MONTH_AR: Record<string, string> = {
  Jan: 'يناير',
  Feb: 'فبراير',
  Mar: 'مارس',
  Apr: 'أبريل',
  May: 'مايو',
  Jun: 'يونيو',
  Jul: 'يوليو',
  Aug: 'أغسطس',
  Sep: 'سبتمبر',
  Oct: 'أكتوبر',
  Nov: 'نوفمبر',
  Dec: 'ديسمبر',
};

const FEATURE_AR: Record<
  string,
  { title: string; description: string; pausedNote: string; category: string }
> = {
  vipPricing: {
    title: 'باقات الأسعار القياسية و VIP',
    description: 'تقديم خيار الجلسة القياسية وجناح كبار الشخصيات مع رسوم واضحة لكل خدمة.',
    pausedNote: 'يتم عرض الأسعار القياسية فقط حالياً.',
    category: 'ترقيات الحجز',
  },
  homeService: {
    title: 'الحلاقة المنزلية والزيارات الخاصة',
    description: 'السماح للعملاء بطلب حلاق محترف إلى المنزل أو المكتب في الرياض مع رسوم التوصيل.',
    pausedNote: 'تظهر الحجوزات داخل الصالون فقط.',
    category: 'ترقيات الحجز',
  },
  serviceAddOns: {
    title: 'الإضافات الاختيارية للخدمات',
    description: 'اختيار إضافات مثل المنشفة الساخنة وقناع الفحم وتحديث السعر والمدة تلقائياً.',
    pausedNote: 'تظهر قائمة الخدمات الأساسية فقط.',
    category: 'ترقيات الحجز',
  },
  lookbookGallery: {
    title: 'معرض القصات التفاعلي',
    description: 'عرض قصات وتصفيفات احترافية تتيح للعميل اختيار القصة والحلاق بنقرة واحدة.',
    pausedNote: 'يتم إخفاء تبويب المعرض في شاشة الحجز.',
    category: 'ترقيات الحجز',
  },
  loyaltyPoints: {
    title: 'نقاط الولاء واستبدال الخصومات',
    description: 'كسب نقاط تلقائياً على كل زيارة مكتملة واستبدالها بخصم مباشر عند الدفع.',
    pausedNote: 'يتم إخفاء رصيد النقاط ومربع الاستبدال مؤقتاً.',
    category: 'الولاء والنمو',
  },
  referralProgram: {
    title: 'مكافآت دعوة الأصدقاء',
    description: 'مشاركة روابط دعوة تمنح الصديق خصماً فورياً ورصيداً لصاحب الدعوة.',
    pausedNote: 'يتم إيقاف روابط الدعوة وتبويب الإحالات.',
    category: 'الولاء والنمو',
  },
  promoCodes: {
    title: 'أكواد الخصم وعروض منتصف الأسبوع',
    description: 'إنشاء وتفعيل أكواد خصم وتطبيقها في خطوة المراجعة والدفع.',
    pausedNote: 'حقل كود الخصم لا يقبل إلا أكواد الإحالة.',
    category: 'الولاء والنمو',
  },
  giftCards: {
    title: 'بطاقات الهدايا الرقمية',
    description: 'إصدار بطاقات هدايا مسبقة الدفع للعملاء لتقديمها لأصدقائهم وعائلاتهم.',
    pausedNote: 'يتم إخفاء زر شراء واسترداد بطاقات الهدايا.',
    category: 'الولاء والنمو',
  },
  liveChairQueue: {
    title: 'طابور الانتظار المباشر في الصالون',
    description: 'عرض عدد الكراسي المشغولة وتقدير وقت الانتظار مع تذاكر فورية للزوار دون موعد.',
    pausedNote: 'يتم إخفاء لوحة الانتظار المباشر.',
    category: 'إدارة الكراسي والعملاء',
  },
  barberChat: {
    title: 'المحادثة الفورية مع الحلاق',
    description: 'تواصل ثنائي مباشر بين العميل والحلاق داخل صفحة إدارة الحجز وصندوق المالك.',
    pausedNote: 'يتم إخفاء أزرار المحادثة وإشعارات الرسائل.',
    category: 'إدارة الكراسي والعملاء',
  },
  barberTipping: {
    title: 'إكرامية التقدير للحلاق',
    description: 'إمكانية إضافة إكرامية اختيارية للحلاق أثناء الدفع أو بعد إتمام الجلسة.',
    pausedNote: 'تُخفى أزرار الإكرامية في الدفع وإدارة الحجز.',
    category: 'إدارة الكراسي والعملاء',
  },
  postCutReviews: {
    title: 'تقييمات النجوم والآراء الموثقة',
    description: 'إتاحة التقييم للعملاء بعد انتهاء القصة وعرض التقييمات بجانب كل حلاق.',
    pausedNote: 'يتم إيقاف جمع التقييمات في شاشة إدارة الحجز.',
    category: 'إدارة الكراسي والعملاء',
  },
  calendarAndCycle: {
    title: 'التقويم (.ics) وتذكير القصة القادمة',
    description: 'تنزيل ملف التقويم وتحديد دورة التجديد المفضلة (أسبوعين، 3 أسابيع، شهرياً).',
    pausedNote: 'تُخفى أدوات تنزيل التقويم وجدولة التكرار.',
    category: 'إدارة الكراسي والعملاء',
  },
  whatsappCloudReminders: {
    title: 'تنبيهات واتساب الآلية للعملاء',
    description: 'إتاحة خيار إشعارات واتساب الآلية عبر Cloud API للعملاء (يتطلب مفاتيح Meta).',
    pausedNote: 'يظهر خيار التنبيهات داخل التطبيق والبريد فقط (الافتراضي الموصى به).',
    category: 'إدارة الكراسي والعملاء',
  },
};

const NOTIFICATION_EVENT_AR: Record<string, string> = {
  new_booking: 'حجز جديد',
  booking_completed: 'اكتملت الحلاقة',
  booking_no_show: 'لم يحضر العميل',
  booking_cancelled: 'تم إلغاء الحجز',
  booking_rescheduled: 'تعديل الموعد',
  booking_checked_in: 'تم تسجيل الوصول',
  refund_requested: 'طلب استرداد',
  refund_approved: 'تمت الموافقة على الاسترداد',
  refund_rejected: 'تم رفض الاسترداد',
  chat_message: 'رسالة جديدة',
  queue_joined: 'طابور الانتظار',
  queue_called: 'الكرسي جاهز',
  queue_completed: 'انتهت خدمة الطابور',
  queue_cancelled: 'أُزيل من الطابور',
  waitlist_joined: 'انضمام لقائمة الانتظار',
  waitlist_notified: 'توفر موعد شاغر',
  waitlist_booked: 'تم حجز موعد الانتظار',
  waitlist_expired: 'انتهى عرض الانتظار',
  review_submitted: 'تقييم جديد',
  tip_added: 'تم استلام إكرامية',
  notes_updated: 'تحديث الملاحظات',
  recut_cycle_updated: 'دورة القصة القادمة',
  gift_card_issued: 'بطاقة هدية',
  settings_updated: 'تحديث إعدادات الصالون',
  reminder_30m: 'تذكير قبل 30 دقيقة',
  reminder_24h: 'تذكير قبل 24 ساعة',
  test_notification: 'تنبيه تجريبي',
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'ar' || saved === 'en') return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  useEffect(() => {
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const isAr = lang === 'ar';
  const dir: 'ltr' | 'rtl' = isAr ? 'rtl' : 'ltr';
  const setLang = (next: Language) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'en' ? 'ar' : 'en'));
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const shopName = isAr
    ? BRAND.businessNameAr || 'حلاق قصات الشعر الأنيقة'
    : BRAND.businessName || 'Smartcuts Barbershop';
  const shopTagline = isAr
    ? BRAND.taglineAr || 'قصات دقيقة، حلاقة بالمنشفة الساخنة، وعناية رجالية حديثة في الرياض.'
    : BRAND.tagline;
  const shopAddress = isAr
    ? BRAND.addressAr || '2761 شارع أبي جعفر المنصور، غرناطة، الرياض 14232، المملكة العربية السعودية'
    : BRAND.address;
  const shopPlusCode = isAr
    ? BRAND.plusCodeAr || 'QPVX+J5 غرناطة، الرياض المملكة العربية السعودية'
    : BRAND.plusCode || 'QPVX+J5 Ghirnatah, Riyadh Saudi Arabia';
  const shopHoursSummary = isAr ? 'يومياً · 10:00 ص – 11:30 م' : 'Daily · 10:00 AM – 11:30 PM';
  const shopZones = isAr
    ? BRAND.homeService.zonesAr || 'غرناطة، الحمراء، الشهداء، العليا والملقا — الرياض'
    : BRAND.homeService.zones;

  const localizeService = (id: string, fallbackName: string, fallbackDesc: string) => {
    if (!isAr) return { name: fallbackName, description: fallbackDesc };
    const mapped = SERVICE_AR[id];
    if (mapped) return mapped;
    return {
      name: fallbackName,
      description: fallbackDesc === 'Custom salon service' ? 'خدمة صالون مخصصة' : fallbackDesc,
    };
  };

  const localizeAddon = (id: string, fallbackName: string, fallbackDesc?: string) => {
    if (!isAr) return { name: fallbackName, description: fallbackDesc };
    const mapped = ADDON_AR[id];
    if (mapped) return mapped;
    return { name: fallbackName, description: fallbackDesc };
  };

  const localizeStaff = (
    id: string,
    fallbackName: string,
    fallbackRole: string,
    fallbackSpecialty?: string
  ) => {
    if (!isAr) {
      return { name: fallbackName, role: fallbackRole, specialty: fallbackSpecialty };
    }
    const mapped = STAFF_AR[id];
    if (mapped) return mapped;
    // Also match by English name in case owner didn't change default
    const norm = fallbackName.trim().toLowerCase();
    if (norm.includes('fahad')) return STAFF_AR['barber-tunde'];
    if (norm.includes('bilal')) return STAFF_AR['barber-chidi'];
    if (norm.includes('usman')) return STAFF_AR['barber-malik'];
    return {
      name: fallbackName,
      role: fallbackRole === 'Barber' ? 'حلاق' : fallbackRole === 'Master Barber' ? 'حلاق محترف أول' : fallbackRole,
      specialty: fallbackSpecialty === 'All cuts' ? 'جميع القصات' : fallbackSpecialty,
    };
  };

  const localizeStyle = (id: string, fallbackName: string, fallbackDesc: string) => {
    if (!isAr) return { name: fallbackName, description: fallbackDesc };
    return STYLE_AR[id] || { name: fallbackName, description: fallbackDesc };
  };

  const localizeFaq = (faq: FaqItem) => {
    if (!isAr) return { question: faq.question, answer: faq.answer };
    return FAQ_AR[faq.id] || { question: faq.question, answer: faq.answer };
  };

  const localizeTier = (tier: string) => {
    if (!isAr) return tier;
    return TIER_AR[tier] || tier;
  };

  const localizeBookingStatus = (status: string) => {
    if (!isAr) return status;
    return STATUS_AR[status] || status;
  };

  const localizeWeekdayShort = (dayShort: string) => {
    if (!isAr) return dayShort;
    return WEEKDAY_AR[dayShort] || dayShort;
  };

  const localizeMonthShort = (monthShort: string) => {
    if (!isAr) return monthShort;
    return MONTH_AR[monthShort] || monthShort;
  };

  const localizeSlotLabel = (label: string) => {
    if (!isAr) return label;
    return label
      .replace(/^Today\b/, 'اليوم')
      .replace(/^Tomorrow\b/, 'غداً')
      .replace(/^Next\b/, 'الأقرب')
      .replace(/\bClosed\b/g, 'مغلق');
  };

  const localizeFeature = (item: FeatureDescriptor) => {
    if (!isAr) {
      return {
        title: item.title,
        description: item.description,
        pausedNote: item.pausedNote,
        category: item.category,
      };
    }
    return (
      FEATURE_AR[item.key] || {
        title: item.title,
        description: item.description,
        pausedNote: item.pausedNote,
        category: item.category,
      }
    );
  };

  const localizeNotificationEvent = (eventType: NotificationEventType | string) => {
    if (!isAr) return getNotificationEventLabel(eventType as NotificationEventType);
    return NOTIFICATION_EVENT_AR[eventType] || 'تنبيه';
  };

  return (
    <I18nContext.Provider
      value={{
        lang,
        isAr,
        dir,
        setLang,
        toggleLang,
        tr,
        shopName,
        shopTagline,
        shopAddress,
        shopPlusCode,
        shopHoursSummary,
        shopZones,
        localizeService,
        localizeAddon,
        localizeStaff,
        localizeStyle,
        localizeFaq,
        localizeTier,
        localizeBookingStatus,
        localizeSlotLabel,
        localizeWeekdayShort,
        localizeMonthShort,
        localizeFeature,
        localizeNotificationEvent,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within a LanguageProvider');
  }
  return ctx;
}
