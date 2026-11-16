import { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, Mail, Send, Sparkles, Users } from 'lucide-react';
import { BRAND } from '../brand';
import type { Booking, EmailCampaign, MemberProfile, ShopSettings, WaitlistEntry } from '../types';
import { useI18n } from '../i18n';
import {
  buildMailtoBccHref,
  extractCustomerMarketingContacts,
  filterMarketingContacts,
  renderCampaignEmailText,
} from '../utils/booking';

interface OwnerEmailMarketingProps {
  bookings: Booking[];
  members: MemberProfile[];
  waitlist?: WaitlistEntry[];
  settings: ShopSettings;
  onUpdateSettings: (settings: ShopSettings) => void;
}

type AudienceSegment = 'all' | 'repeat' | 'vip' | 'recent';

function getCampaignTemplates(isAr: boolean, currentShopName: string) {
  if (isAr) {
    return [
      {
        id: 'weekend-offer',
        label: 'عرض نهاية الأسبوع السريع',
        subject: `خصم 20% هذا الأسبوع في ${currentShopName} — احجز كرسيك الآن`,
        body: `مرحباً {name}،\n\nهل أنت مستعد لإطلالة جديدة متقنة؟ استمتع بأولوية الحجز وعروض منتصف الأسبوع الحصرية في {shop}.\n\nاستخدم كود الخصم MIDWEEK20 عند الدفع لتثبيت موعدك قبل نفاد المواعيد.\n\nنراك قريباً،\nفريق {shop}`,
      },
      {
        id: 'vip-upgrade',
        label: 'دعوة جناح VIP',
        subject: `جرّب تجربة جناح كبار الشخصيات في ${currentShopName}`,
        body: `مرحباً {name}،\n\nبصفتك أحد عملائنا المميزين، يسعدنا دعوتك لتجربة جناح كبار الشخصيات VIP — مع المناشف الساخنة، قناع الفحم المنقي، والضيافة العربية الفاخرة.\n\nافتح التطبيق واختر جناح VIP عند الحجز.\n\nمع أطيب التحيات،\n{shop}`,
      },
      {
        id: 'shop-news',
        label: 'أخبار الصالون والخدمة المنزلية',
        subject: `جديدنا: الحلاقة المنزلية ونقاط الولاء في ${currentShopName}`,
        body: `مرحباً {name}،\n\nتحديث جديد من {shop}! يمكنك الآن حجز حلاقينا المحترفين إلى منزلك أو مكتبك في الرياض عبر الخدمة المنزلية — مع كسب نقاط الولاء في كل زيارة مكتملة.\n\nافتح التطبيق في أي وقت لحجز موعدك أو متابعة نقاطك.\n\nتحياتنا،\nفريق {shop}`,
      },
    ];
  }
  return [
    {
      id: 'weekend-offer',
      label: 'Weekend Flash Offer',
      subject: `20% Off This Week at ${currentShopName} — Claim Your Chair`,
      body: `Hi {name},\n\nReady for a fresh cut? Enjoy priority booking and exclusive midweek perks at {shop} this week.\n\nUse promo code MIDWEEK20 at checkout to lock in your chair before weekend slots fill up.\n\nSee you soon,\n{shop} Grooming Team`,
    },
    {
      id: 'vip-upgrade',
      label: 'VIP Lounge Invite',
      subject: `Experience the VIP Lounge at ${currentShopName}`,
      body: `Hi {name},\n\nAs one of our valued clients, we'd love to invite you to try our private VIP Lounge grooming suite — featuring hot eucalyptus towels, charcoal detox care, and complimentary refreshments.\n\nTap Book Now in the app and switch your pricing tier to VIP Lounge.\n\nWarm regards,\n{shop}`,
    },
    {
      id: 'shop-news',
      label: 'Shop News & Home Service',
      subject: `Shop News: Home Service & Loyalty Rewards at ${currentShopName}`,
      body: `Hi {name},\n\nBig update from {shop}! You can now book our master barbers directly to your home or office via Home Service — plus earn loyalty points on every completed visit.\n\nOpen the app anytime to book your next session or check your points balance.\n\nBest,\n{shop} Team`,
    },
  ];
}

export function OwnerEmailMarketing({
  bookings,
  members,
  waitlist = [],
  settings,
  onUpdateSettings,
}: OwnerEmailMarketingProps) {
  const { isAr, tr, shopName } = useI18n();
  const templates = useMemo(() => getCampaignTemplates(isAr, shopName), [isAr, shopName]);
  const allContacts = useMemo(
    () => extractCustomerMarketingContacts(bookings, members, waitlist),
    [bookings, members, waitlist]
  );

  const [segment, setSegment] = useState<AudienceSegment>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deselectedKeys, setDeselectedKeys] = useState<string[]>([]);
  const [subject, setSubject] = useState(() => getCampaignTemplates(false, BRAND.businessName)[0].subject);
  const [body, setBody] = useState(() => getCampaignTemplates(false, BRAND.businessName)[0].body);
  const [copiedEmails, setCopiedEmails] = useState(false);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [extraEmailsInput, setExtraEmailsInput] = useState('');

  const segmentedContacts = useMemo(
    () => filterMarketingContacts(allContacts, segment),
    [allContacts, segment]
  );

  const visibleContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return segmentedContacts;
    return segmentedContacts.filter(
      (c) =>
        c.customerName.toLowerCase().includes(q) ||
        (c.customerEmail || '').toLowerCase().includes(q) ||
        c.customerPhone.toLowerCase().includes(q)
    );
  }, [segmentedContacts, searchQuery]);

  const reachableContacts = useMemo(
    () => visibleContacts.filter((c) => Boolean(c.customerEmail)),
    [visibleContacts]
  );

  const selectedRecipients = useMemo(
    () => reachableContacts.filter((c) => !deselectedKeys.includes(c.key)),
    [reachableContacts, deselectedKeys]
  );

  const selectedEmails = useMemo(() => {
    const manualEmails = extraEmailsInput
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
    const combined = [...selectedRecipients.map((c) => c.customerEmail!), ...manualEmails];
    return combined.filter((email, idx, arr) => arr.indexOf(email) === idx);
  }, [selectedRecipients, extraEmailsInput]);

  const campaigns = settings.emailCampaigns || [];
  const totalReachableAll = allContacts.filter((c) => Boolean(c.customerEmail)).length;

  const previewSampleName = selectedRecipients[0]?.customerName || tr('Saud', 'سعود');
  const renderedPreview = renderCampaignEmailText(body, previewSampleName, shopName);
  const mailtoHref = buildMailtoBccHref(selectedEmails, subject, renderedPreview);

  const toggleRecipient = (key: string) => {
    setDeselectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSelectAllVisible = () => {
    const visibleKeys = reachableContacts.map((c) => c.key);
    setDeselectedKeys((prev) => prev.filter((k) => !visibleKeys.includes(k)));
  };

  const handleClearVisible = () => {
    const visibleKeys = reachableContacts.map((c) => c.key);
    setDeselectedKeys((prev) => Array.from(new Set([...prev, ...visibleKeys])));
  };

  const handleCopyEmails = () => {
    if (selectedEmails.length === 0) return;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(selectedEmails.join(', ')).catch(() => {});
    }
    setCopiedEmails(true);
    setTimeout(() => setCopiedEmails(false), 2500);
  };

  const handleSendCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim() || selectedEmails.length === 0) return;

    const newCampaign: EmailCampaign = {
      id: `camp-${Date.now()}`,
      subject: subject.trim(),
      body: body.trim(),
      segment,
      recipientEmails: selectedEmails,
      recipientCount: selectedEmails.length,
      sentAt: new Date().toISOString(),
    };

    onUpdateSettings({
      ...settings,
      emailCampaigns: [newCampaign, ...campaigns],
    });

    setSentNotice(
      tr(
        `Bulk promotional campaign "${newCampaign.subject}" dispatched to ${newCampaign.recipientCount} customer${newCampaign.recipientCount === 1 ? '' : 's'}.`,
        `تم إرسال الحملة الترويجية "${newCampaign.subject}" إلى ${newCampaign.recipientCount} عميل.`
      )
    );
    setTimeout(() => setSentNotice(null), 6000);
  };

  return (
    <section aria-label="Email Marketing" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100">
            {tr('Email Marketing & Promotions', 'التسويق عبر البريد والعروض الترويجية')}
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {tr(
              'Pull customer contacts from past bookings and send bulk promotional offers or shop news.',
              'استخرج جهات اتصال العملاء من الحجوزات السابقة وأرسل عروضاً ترويجية أو أخبار الصالون.'
            )}
          </p>
        </div>
      </div>

      {/* Audience Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            {tr('Past Booking Clients', 'عملاء الحجوزات السابقة')}
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 tabular-nums mt-1">
            {allContacts.length}
          </p>
        </div>
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            {tr('Reachable Email Contacts', 'جهات الاتصال البريدية المتاحة')}
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
            {totalReachableAll}
          </p>
        </div>
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-stone-500 dark:text-stone-400 font-medium">
            {tr('Campaigns Sent', 'الحملات المرسلة')}
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {campaigns.length}
          </p>
        </div>
      </div>

      {sentNotice && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          <span>{sentNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Audience Contacts Pulled From Past Bookings */}
        <div className="lg:col-span-5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-500" />
              <span>{tr('Customer Contacts', 'جهات اتصال العملاء')} ({reachableContacts.length})</span>
            </h3>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={handleSelectAllVisible}
                className="font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                {tr('Select All', 'تحديد الكل')}
              </button>
              <span className="text-stone-400">·</span>
              <button
                type="button"
                onClick={handleClearVisible}
                className="font-semibold text-stone-500 dark:text-stone-400 hover:underline cursor-pointer"
              >
                {tr('Clear', 'مسح')}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', tr('All Clients', 'كل العملاء')],
                ['repeat', tr('Repeat', 'المتكررين')],
                ['vip', tr('VIP', 'VIP')],
                ['recent', tr('Last 30d', 'آخر 30 يوم')],
              ] as [AudienceSegment, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSegment(key)}
                className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  segment === key
                    ? 'bg-amber-500 text-stone-950'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr('Filter by client name, email, or phone...', 'تصفية بالاسم أو البريد أو الجوال...')}
            className="w-full min-h-[42px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100"
          />

          <div className="max-h-[340px] overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800 pe-1">
            {visibleContacts.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-500 dark:text-stone-400">
                {tr('No past booking contacts match this segment yet.', 'لا توجد جهات اتصال مطابقة لهذه الشريحة بعد.')}
              </p>
            ) : (
              visibleContacts.map((contact) => {
                const hasEmail = Boolean(contact.customerEmail);
                const isSelected = hasEmail && !deselectedKeys.includes(contact.key);
                return (
                  <label
                    key={contact.key}
                    className={`py-3 flex items-start gap-3 ${
                      hasEmail ? 'cursor-pointer' : 'opacity-60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!hasEmail}
                      checked={isSelected}
                      onChange={() => toggleRecipient(contact.key)}
                      className="mt-1 h-4 w-4 rounded accent-amber-500 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {contact.customerName}
                        </p>
                        <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 tabular-nums shrink-0">
                          {contact.totalBookings} {contact.totalBookings === 1 ? tr('visit', 'زيارة') : tr('visits', 'زيارات')}
                        </span>
                      </div>
                      <p dir="ltr" className="text-xs text-amber-700 dark:text-amber-400 truncate mt-0.5 text-start">
                        {contact.customerEmail || tr('No email on booking', 'لا يوجد بريد بالحجز')}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums mt-0.5">
                        <span dir="ltr">{contact.customerPhone}</span> · {tr('Last:', 'الأخير:')} {contact.lastVisitDate} · {BRAND.currencySymbol}
                        {contact.totalSpent.toLocaleString()}
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Campaign Composer & Live Preview */}
        <form
          onSubmit={handleSendCampaign}
          className="lg:col-span-7 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Mail className="w-4 h-4 text-amber-500" />
              <span>{tr('Compose Bulk Campaign', 'إنشاء حملة بريدية')}</span>
            </h3>
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
              {selectedEmails.length} {tr(`selected recipient${selectedEmails.length === 1 ? '' : 's'}`, 'مستلم محدد')}
            </span>
          </div>

          {/* Quick Templates */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{tr('Load Promotional Template', 'تحميل قالب ترويجي جاهز')}</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setSubject(tpl.subject);
                    setBody(tpl.body);
                  }}
                  className="min-h-[34px] px-3 rounded-full text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-amber-500 cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="campaign-subject"
              className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1"
            >
              {tr('Email Subject Line', 'عنوان الرسالة')}
            </label>
            <input
              id="campaign-subject"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={tr(`e.g. Weekend 20% Off Special at ${shopName}`, `مثال: عرض 20% نهاية الأسبوع في ${shopName}`)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="campaign-body"
                className="text-xs font-medium text-stone-600 dark:text-stone-400"
              >
                {tr('Promotional Message', 'نص الرسالة الترويجية')}
              </label>
              <span className="text-[11px] text-stone-400">
                {tr('Supports', 'يدعم')} {'{name}'} &amp; {'{shop}'}
              </span>
            </div>
            <textarea
              id="campaign-body"
              rows={5}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={tr('Write your promotional offer or shop announcement...', 'اكتب عرضك الترويجي أو إعلان الصالون...')}
              className="w-full p-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100"
            />
          </div>

          <div>
            <label
              htmlFor="campaign-extra-emails"
              className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1"
            >
              {tr('Additional Recipient Emails (optional, comma-separated)', 'بريد مستلمين إضافيين (اختياري، مفصولة بفاصلة)')}
            </label>
            <input
              id="campaign-extra-emails"
              type="text"
              dir="ltr"
              value={extraEmailsInput}
              onChange={(e) => setExtraEmailsInput(e.target.value)}
              placeholder="e.g. vip.client@example.com, promo@example.com"
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100 text-start"
            />
          </div>

          {/* Live Preview */}
          <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              {tr('Live Preview', 'معاينة مباشرة')} ({previewSampleName})
            </p>
            <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">{subject}</p>
            <p className="text-xs text-stone-600 dark:text-stone-400 whitespace-pre-line leading-relaxed">
              {renderedPreview}
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="submit"
              disabled={selectedEmails.length === 0 || !subject.trim() || !body.trim()}
              className="flex-1 min-h-[46px] px-4 rounded-xl text-sm font-bold text-stone-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>{tr('Send Bulk Email', 'إرسال الحملة البريدية')} ({selectedEmails.length})</span>
            </button>

            <button
              type="button"
              disabled={selectedEmails.length === 0}
              onClick={handleCopyEmails}
              className="min-h-[46px] px-4 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:border-amber-500 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedEmails ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              <span>{copiedEmails ? tr('Copied Emails', 'تم نسخ العناوين') : tr('Copy List', 'نسخ القائمة')}</span>
            </button>

            <a
              href={selectedEmails.length > 0 ? mailtoHref : undefined}
              aria-disabled={selectedEmails.length === 0}
              className={`min-h-[46px] px-4 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:border-amber-500 inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                selectedEmails.length === 0 ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
              }`}
            >
              <Mail className="w-4 h-4 text-amber-500" />
              <span>{tr('Open Mail App', 'فتح تطبيق البريد')}</span>
            </a>
          </div>
        </form>
      </div>

      {/* Sent Campaigns History */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-3">
        <h3 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
          {tr('Sent Promotional Campaigns', 'سجل الحملات المرسلة')}
        </h3>
        {campaigns.length === 0 ? (
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {tr(
              'No promotional campaigns sent yet. Select recipients and dispatch your first campaign above.',
              'لم يتم إرسال حملات ترويجية بعد. اختر المستلمين وأرسل حملتك الأولى أعلاه.'
            )}
          </p>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {campaigns.map((camp) => (
              <div
                key={camp.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                    {camp.subject}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 truncate mt-0.5">
                    {camp.body.replace(/\n+/g, ' ')}
                  </p>
                </div>
                <div className="text-start sm:text-end shrink-0 tabular-nums">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {tr(`Sent to ${camp.recipientCount} client${camp.recipientCount === 1 ? '' : 's'}`, `أُرسلت إلى ${camp.recipientCount} عميل`)}
                  </p>
                  <p className="text-[11px] text-stone-400">
                    {new Date(camp.sentAt).toLocaleString(isAr ? 'ar-SA' : 'en-SA')} · {camp.segment.toUpperCase()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
