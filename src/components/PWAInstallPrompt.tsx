import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, QrCode, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { BRAND } from '../brand';
import { useI18n } from '../i18n';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { tr, shopName } = useI18n();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const installUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://smartcuts-riyadh-booking.web.app';

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        data-testid="pwa-install-btn"
        aria-label={isIOS ? tr('Install app on iPhone', 'تثبيت التطبيق على الآيفون') : tr('Install app', 'تثبيت التطبيق')}
        className="inline-flex items-center justify-center gap-1.5 min-h-[38px] min-w-[38px] sm:min-h-[42px] px-2 sm:px-3.5 rounded-xl border border-stone-200 dark:border-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-amber-500 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-amber-500" />
        <span className="hidden sm:inline">
          {isIOS ? tr('Add to iPhone', 'أضف للآيفون') : tr('Install App', 'تثبيت التطبيق')}
        </span>
      </button>

      {showGuideModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tr(`Install ${shopName} App`, `تثبيت تطبيق ${shopName}`)}
            data-testid="pwa-install-modal"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuideModal(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 overflow-y-auto"
          >
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#13110e] border border-stone-200 dark:border-stone-800 p-6 shadow-2xl space-y-5 my-auto">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ background: BRAND.colors.accent }}
                  >
                    <Smartphone className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                      {tr(`Install ${shopName} App`, `تثبيت تطبيق ${shopName}`)}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {tr(
                        '1-tap bookings, Express QR pass & instant notifications',
                        'حجز بنقرة واحدة، بطاقة دخول QR سريعة وإشعارات فورية'
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label={tr('Close install instructions', 'إغلاق تعليمات التثبيت')}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isInstallable && (
                <button
                  type="button"
                  onClick={() => void install().then((ok) => ok && setShowGuideModal(false))}
                  className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{tr('Install Now', 'تثبيت الآن')}</span>
                </button>
              )}

              <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 space-y-2.5">
                <p className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <Share className="w-3.5 h-3.5 text-amber-500" />
                  <span>{tr('iPhone / iPad (Safari)', 'آيفون / آيباد (سفاري)')}</span>
                </p>
                <ol className="text-xs text-stone-600 dark:text-stone-300 space-y-1.5 list-decimal list-inside">
                  <li>
                    {tr('Open this page in ', 'افتح هذه الصفحة في متصفح ')}
                    <strong>Safari</strong>
                    {tr(' and tap the ', ' واضغط على زر ')}
                    <strong>{tr('Share', 'مشاركة')}</strong>
                    {tr(' button at the bottom of your screen.', ' في أسفل الشاشة.')}
                  </li>
                  <li>
                    {tr('Scroll down and tap ', 'مرر للأسفل واختر ')}
                    <strong>{tr('Add to Home Screen', 'إضافة إلى الشاشة الرئيسية')}</strong>.
                  </li>
                  <li>
                    {tr('Tap ', 'اضغط ')}
                    <strong>{tr('Add', 'إضافة')}</strong>
                    {tr(' in the top-right corner.', ' في الزاوية العلوية.')}
                  </li>
                </ol>
              </div>

              <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 flex items-center gap-4">
                <div className="p-2 rounded-xl bg-white shrink-0">
                  <QRCodeSVG value={installUrl} size={84} />
                </div>
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-amber-500" />
                    <span>{tr('Install via Phone QR Code', 'التثبيت عبر رمز QR للجوال')}</span>
                  </p>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
                    {tr(
                      `Scan this QR code with any Android or iPhone camera to open and install ${shopName}.`,
                      `امسح رمز الاستجابة السريعة بكاميرا أندرويد أو آيفون لفتح وتثبيت ${shopName}.`
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function OfflineIndicator() {
  const { tr } = useI18n();
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 start-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-stone-950 shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>
        {tr(
          'Offline Mode — Cached bookings & passes available',
          'وضع عدم الاتصال — المواعيد والبطاقات المحفوظة متاحة'
        )}
      </span>
    </div>
  );
}
