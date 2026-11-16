import {
  Bell,
  BellRing,
  CheckCircle2,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type {
  NotificationEventType,
  NotificationLogEntry,
  SoundNotificationConfig,
} from '../types';
import { isCompleteBookingEvent } from '../utils/notifications';

interface PWANotificationsBarProps {
  isOwner: boolean;
  activeAlert: NotificationLogEntry | null;
  unreadCount: number;
  recentBookingAlertsCount: number;
  soundConfig: SoundNotificationConfig;
  pushPermission: NotificationPermission | 'unsupported';
  onToggleSound: () => void;
  onToggleVibration: () => void;
  onEnablePush: () => void;
  onOpenBoard: () => void;
  onViewBookingRecord?: (bookingCode: string, eventType: NotificationEventType) => void;
  onDismissAlert: () => void;
}

export function PWANotificationsBar({
  isOwner,
  activeAlert,
  unreadCount,
  recentBookingAlertsCount,
  soundConfig,
  pushPermission,
  onToggleSound,
  onToggleVibration,
  onEnablePush,
  onOpenBoard,
  onViewBookingRecord,
  onDismissAlert,
}: PWANotificationsBarProps) {
  const { tr, isAr, localizeNotificationEvent } = useI18n();

  if (!soundConfig.pwaBarEnabled && !activeAlert) {
    return null;
  }

  const isComplete = activeAlert ? isCompleteBookingEvent(activeAlert.eventType) : false;
  const isDanger = activeAlert
    ? ['booking_cancelled', 'booking_no_show', 'refund_rejected'].includes(activeAlert.eventType)
    : false;

  const bannerToneClasses = isComplete
    ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-900 dark:text-emerald-100'
    : isDanger
    ? 'bg-rose-500/12 border-rose-500/40 text-rose-900 dark:text-rose-100'
    : 'bg-amber-500/12 border-amber-500/40 text-stone-900 dark:text-stone-100';

  const badgeToneClasses = isComplete
    ? 'bg-emerald-500 text-stone-950'
    : isDanger
    ? 'bg-rose-500 text-white'
    : 'bg-amber-500 text-stone-950';

  return (
    <div
      data-testid="pwa-notifications-bar"
      className="border-b border-stone-200/80 dark:border-stone-800/80 bg-white/95 dark:bg-[#110f0d]/95 backdrop-blur-md transition-colors"
    >
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2 space-y-2">
        {/* Compact Persistent PWA Notification Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold shrink-0">
              <BellRing className="w-3.5 h-3.5" />
              <span>{tr('PWA Alerts', 'تنبيهات التطبيق')}</span>
            </span>
            <span className="text-stone-600 dark:text-stone-300 truncate font-medium">
              {isOwner
                ? tr(
                    `${recentBookingAlertsCount} booking alert${recentBookingAlertsCount === 1 ? '' : 's'} logged`,
                    `${recentBookingAlertsCount} تنبيهات حجز مسجلة`
                  )
                : tr(
                    `${recentBookingAlertsCount} live booking update${recentBookingAlertsCount === 1 ? '' : 's'}`,
                    `${recentBookingAlertsCount} تحديثات حجز مباشرة`
                  )}
              {unreadCount > 0
                ? isAr
                  ? ` · ${unreadCount} غير مقروء`
                  : ` · ${unreadCount} unread`
                : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="pwa-bar-sound-toggle"
              onClick={onToggleSound}
              title={
                soundConfig.soundEnabled
                  ? tr('Mute booking alert sounds', 'كتم أصوات التنبيهات')
                  : tr('Enable booking alert sounds', 'تفعيل أصوات التنبيهات')
              }
              className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                soundConfig.soundEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              {soundConfig.soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>
                {soundConfig.soundEnabled ? tr('Sound On', 'الصوت مفعّل') : tr('Muted', 'مكتوم')}
              </span>
            </button>

            <button
              type="button"
              data-testid="pwa-bar-vibrate-toggle"
              onClick={onToggleVibration}
              title={
                soundConfig.vibrationEnabled
                  ? tr('Disable haptic vibration on alerts', 'إيقاف الاهتزاز عند التنبيهات')
                  : tr('Enable haptic vibration on alerts', 'تفعيل الاهتزاز عند التنبيهات')
              }
              className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                soundConfig.vibrationEnabled
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>
                {soundConfig.vibrationEnabled
                  ? tr('Vibrate On', 'الاهتزاز مفعّل')
                  : tr('Vibrate Off', 'الاهتزاز متوقف')}
              </span>
            </button>

            {pushPermission === 'default' && (
              <button
                type="button"
                data-testid="pwa-bar-enable-push"
                onClick={onEnablePush}
                className="min-h-[30px] px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Bell className="w-3 h-3" />
                <span>{tr('Enable Push', 'تفعيل الإشعارات')}</span>
              </button>
            )}

            <button
              type="button"
              data-testid="pwa-bar-open-board"
              onClick={onOpenBoard}
              className="min-h-[30px] px-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:border-amber-500 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Bell className="w-3 h-3 text-amber-500" />
              <span>{tr('Records', 'السجل')} ({recentBookingAlertsCount})</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-stone-950 text-[10px] font-bold leading-none tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Live Highlighted Booking Alert Banner */}
        {activeAlert && (
          <div
            role="status"
            data-testid="pwa-active-booking-alert"
            className={`rounded-xl border px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${bannerToneClasses}`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${badgeToneClasses}`}
              >
                {isComplete ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <BellRing className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold">
                    {isAr
                      ? localizeNotificationEvent(activeAlert.eventType)
                      : activeAlert.title || localizeNotificationEvent(activeAlert.eventType)}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${badgeToneClasses}`}
                  >
                    {isComplete
                      ? tr('Complete Booking', 'حجز مكتمل')
                      : localizeNotificationEvent(activeAlert.eventType)}
                  </span>
                  {activeAlert.bookingCode && (
                    <span className="font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      {activeAlert.bookingCode}
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-700 dark:text-stone-200 leading-snug">
                  {activeAlert.message}
                </p>
                {(activeAlert.soundPlayed || activeAlert.vibrated) && (
                  <div
                    data-testid="pwa-bar-feedback-badges"
                    className="flex flex-wrap items-center gap-1.5 pt-0.5"
                  >
                    {activeAlert.soundPlayed && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                        <Volume2 className="w-3 h-3" />
                        <span>{tr('Sound Played', 'تم تشغيل الصوت')}</span>
                      </span>
                    )}
                    {activeAlert.vibrated && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                        <Smartphone className="w-3 h-3" />
                        <span>{tr('Vibrated', 'تم الاهتزاز')}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
              {onViewBookingRecord &&
                activeAlert.bookingCode &&
                activeAlert.bookingCode !== 'TEST-001' && (
                  <button
                    type="button"
                    data-testid="pwa-bar-view-record"
                    onClick={() =>
                      onViewBookingRecord(activeAlert.bookingCode!, activeAlert.eventType)
                    }
                    className="min-h-[30px] px-2.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 text-[11px] font-bold cursor-pointer hover:opacity-90"
                  >
                    {tr('View Record', 'عرض السجل')}
                  </button>
                )}
              <button
                type="button"
                aria-label={tr('Dismiss booking alert', 'إخفاء التنبيه')}
                data-testid="pwa-bar-dismiss-alert"
                onClick={onDismissAlert}
                className="min-w-[30px] min-h-[30px] rounded-lg flex items-center justify-center border border-stone-300/70 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
