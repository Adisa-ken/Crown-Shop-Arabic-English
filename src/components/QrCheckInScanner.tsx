import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  QrCode,
  ScanLine,
  Upload,
  UserCheck,
  X,
  AlertCircle,
} from 'lucide-react';
import { BRAND } from '../brand';
import { useI18n } from '../i18n';
import type { Booking } from '../types';
import { parseCheckInQrPayload, playNotificationChime } from '../utils/booking';

interface QrCheckInScannerProps {
  bookings: Booking[];
  onCheckInBooking: (bookingId: string) => void;
  onClose: () => void;
  accentColor?: string;
}

export function QrCheckInScanner({
  bookings,
  onCheckInBooking,
  onClose,
  accentColor,
}: QrCheckInScannerProps) {
  const { tr, localizeService, localizeStaff } = useI18n();
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [scanResult, setScanResult] = useState<{
    type: 'success' | 'already' | 'error';
    message: string;
    booking?: Booking;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastHandledRef = useRef<string>('');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleDecodedPayload = useCallback(
    (rawPayload: string) => {
      const code = parseCheckInQrPayload(rawPayload);
      if (!code) {
        setScanResult({
          type: 'error',
          message: tr(
            'QR code does not contain a valid booking code (e.g. SC-2041).',
            'رمز الاستجابة السريعة لا يحتوي على رمز حجز صالح (مثال: SC-2041).'
          ),
        });
        return;
      }

      const matched = bookings.find(
        (b) => b.code.trim().toUpperCase() === code || b.id.trim().toUpperCase() === code
      );
      if (!matched) {
        setScanResult({
          type: 'error',
          message: tr(
            `No booking found matching code "${code}".`,
            `لا يوجد حجز يطابق الرمز "${code}".`
          ),
        });
        return;
      }

      if (matched.status === 'cancelled') {
        setScanResult({
          type: 'error',
          message: tr(
            `Booking ${matched.code} (${matched.customerName}) was cancelled and cannot be checked in.`,
            `تم إلغاء الحجز ${matched.code} (${matched.customerName}) ولا يمكن تسجيل الوصول له.`
          ),
          booking: matched,
        });
        return;
      }

      if (matched.checkedInAt) {
        setScanResult({
          type: 'already',
          message: tr(
            `${matched.customerName} (${matched.code}) is already checked in.`,
            `${matched.customerName} (${matched.code}) مسجل وصوله مسبقاً.`
          ),
          booking: matched,
        });
        return;
      }

      onCheckInBooking(matched.id);
      playNotificationChime();
      const locService = localizeService(matched.serviceId, matched.serviceName, '').name;
      const locBarber = localizeStaff(matched.barberId, matched.barberName, '').name;
      setScanResult({
        type: 'success',
        message: tr(
          `Checked in ${matched.customerName} for ${locService} with ${locBarber}.`,
          `تم تسجيل وصول ${matched.customerName} لخدمة ${locService} مع ${locBarber}.`
        ),
        booking: { ...matched, checkedInAt: new Date().toISOString() },
      });
    },
    [bookings, onCheckInBooking, tr, localizeService, localizeStaff]
  );

  const startCamera = async () => {
    setCameraError(null);
    setScanResult(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        tr(
          'Camera scanning is unavailable in this browser context. Upload a QR screenshot or enter the booking code below.',
          'المسح عبر الكاميرا غير متاح في هذا المتصفح. ارفع صورة رمز QR أو أدخل رمز الحجز أدناه.'
        )
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        void videoRef.current.play().catch(() => {});

        const tick = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || !streamRef.current) return;

          if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (decoded?.data && decoded.data !== lastHandledRef.current) {
                lastHandledRef.current = decoded.data;
                handleDecodedPayload(decoded.data);
                stopCamera();
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      });
    } catch {
      setCameraError(
        tr(
          'Camera permission was denied or no camera was found. You can upload a QR image or type the booking code below.',
          'تم رفض إذن الكاميرا أو لم يتم العثور على كاميرا. يمكنك رفع صورة QR أو كتابة رمز الحجز أدناه.'
        )
      );
      stopCamera();
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded?.data) {
          handleDecodedPayload(decoded.data);
        } else {
          setScanResult({
            type: 'error',
            message: tr(
              'Could not detect a QR code in that image. Try a clearer crop or enter the code manually.',
              'تعذر التعرف على رمز QR في تلك الصورة. جرّب صورة أوضح أو أدخل الرمز يدوياً.'
            ),
          });
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleDecodedPayload(manualInput);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('QR Check-In Scanner', 'ماسح تسجيل الوصول QR')}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
    >
      <div className="w-full max-w-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ background: accentColor || BRAND.colors.accent }}
            >
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                {tr('Staff QR Check-In Scanner', 'ماسح تسجيل الوصول السريع للطاقم')}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {tr(
                  "Scan a customer's booking pass to mark them Waiting in Shop.",
                  'امسح بطاقة حجز العميل لتأكيد حضوره في صالة الانتظار.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={tr('Close QR scanner', 'إغلاق ماسح QR')}
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Camera Viewfinder */}
        <div className="rounded-2xl bg-stone-950 border border-stone-800 overflow-hidden relative">
          {cameraActive ? (
            <div className="relative aspect-[4/3] w-full bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-48 h-48 rounded-2xl border-2 border-amber-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] flex items-center justify-center">
                  <ScanLine className="w-8 h-8 text-amber-400 animate-pulse" />
                </div>
              </div>
              <button
                type="button"
                onClick={stopCamera}
                className="absolute bottom-3 end-3 px-3 py-1.5 rounded-xl bg-stone-900/90 text-white text-xs font-semibold border border-stone-700 cursor-pointer"
              >
                {tr('Stop Camera', 'إيقاف الكاميرا')}
              </button>
            </div>
          ) : (
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-stone-900 border border-stone-800 flex items-center justify-center mx-auto text-amber-400">
                <Camera className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-stone-100">
                  {tr('Ready to Scan Customer Pass', 'جاهز لمسح بطاقة العميل')}
                </p>
                <p className="text-xs text-stone-400">
                  {tr(
                    'Use your device camera or upload a screenshot of their QR code.',
                    'استخدم كاميرا الجهاز أو ارفع لقطة شاشة لرمز QR الخاص بالعميل.'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="min-h-[40px] px-4 rounded-xl text-xs font-bold text-stone-950 bg-amber-500 hover:bg-amber-400 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{tr('Open Camera', 'فتح الكاميرا')}</span>
                </button>
                <label className="min-h-[40px] px-4 rounded-xl text-xs font-semibold border border-stone-700 text-stone-200 hover:border-amber-500 inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-amber-400" />
                  <span>{tr('Upload QR Image', 'رفع صورة QR')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          )}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        {cameraError && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{cameraError}</span>
          </div>
        )}

        {/* Manual / Direct Code Check-In Fallback */}
        <form onSubmit={handleManualSubmit} className="space-y-2">
          <label
            htmlFor="qr-manual-code"
            className="block text-xs font-semibold text-stone-600 dark:text-stone-400"
          >
            {tr('Or Check In by Booking Code / QR Payload', 'أو سجل الوصول برمز الحجز / محتوى QR')}
          </label>
          <div className="flex gap-2">
            <input
              id="qr-manual-code"
              type="text"
              dir="ltr"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder={tr('e.g. SC-2041', 'مثال: SC-2041')}
              className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-sm font-mono uppercase text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="submit"
              disabled={!manualInput.trim()}
              className="min-h-[42px] px-4 rounded-xl text-xs font-bold text-white disabled:opacity-45 cursor-pointer shrink-0 inline-flex items-center gap-1.5"
              style={{ background: accentColor || BRAND.colors.accent }}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{tr('Check In', 'تسجيل الوصول')}</span>
            </button>
          </div>
        </form>

        {/* Scan Feedback Banner */}
        {scanResult && (
          <div
            className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
              scanResult.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : scanResult.type === 'already'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
            }`}
          >
            <p className="font-bold flex items-center gap-1.5">
              {scanResult.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{scanResult.message}</span>
            </p>
            {scanResult.booking && (
              <p className="text-[11px] opacity-85 tabular-nums ps-5">
                {scanResult.booking.code} · {scanResult.booking.date}{' '}
                {tr('at', 'الساعة')} {scanResult.booking.time} ·{' '}
                {scanResult.booking.durationMinutes} {tr('mins', 'دقيقة')}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
