import { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  MessageSquare,
  Scissors,
  Smartphone,
  Sparkles,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { NotificationEventType, NotificationLogEntry } from '../types';
import { getUnreadNotificationCount } from '../utils/notifications';

interface NotificationBoardProps {
  mode: 'owner' | 'customer';
  notifications: NotificationLogEntry[];
  onMarkRead: (ids: string[]) => void;
  onMarkAllRead: () => void;
  onClose: () => void;
  onSelectBooking?: (bookingCode: string, eventType: NotificationEventType) => void;
}

type BoardCategory = 'all' | 'unread' | 'bookings' | 'payments' | 'queue' | 'messages';

function matchesCategory(entry: NotificationLogEntry, category: BoardCategory): boolean {
  if (category === 'all') return true;
  if (category === 'unread') return !entry.readAt;
  if (category === 'bookings') {
    return [
      'new_booking',
      'booking_completed',
      'booking_no_show',
      'booking_cancelled',
      'booking_rescheduled',
      'booking_checked_in',
      'review_submitted',
      'notes_updated',
      'recut_cycle_updated',
      'reminder_30m',
      'reminder_24h',
    ].includes(entry.eventType);
  }
  if (category === 'payments') {
    return ['refund_requested', 'refund_approved', 'refund_rejected', 'tip_added', 'gift_card_issued'].includes(
      entry.eventType
    );
  }
  if (category === 'queue') {
    return [
      'queue_joined',
      'queue_called',
      'queue_completed',
      'queue_cancelled',
      'waitlist_joined',
      'waitlist_notified',
      'waitlist_booked',
      'waitlist_expired',
    ].includes(entry.eventType);
  }
  if (category === 'messages') {
    return entry.eventType === 'chat_message';
  }
  return true;
}

function getEventIcon(eventType: NotificationEventType) {
  if (eventType === 'chat_message') return MessageSquare;
  if (
    ['refund_requested', 'refund_approved', 'refund_rejected', 'tip_added', 'gift_card_issued'].includes(
      eventType
    )
  ) {
    return CreditCard;
  }
  if (
    [
      'queue_joined',
      'queue_called',
      'queue_completed',
      'queue_cancelled',
      'waitlist_joined',
      'waitlist_notified',
      'waitlist_booked',
      'waitlist_expired',
    ].includes(eventType)
  ) {
    return Users;
  }
  if (eventType === 'booking_completed' || eventType === 'booking_checked_in') {
    return CheckCircle2;
  }
  if (eventType === 'review_submitted' || eventType === 'settings_updated') {
    return Sparkles;
  }
  if (eventType === 'test_notification') return BellRing;
  return eventType === 'new_booking' ? Scissors : Calendar;
}

function getToneClasses(eventType: NotificationEventType): string {
  if (['booking_cancelled', 'booking_no_show', 'refund_rejected', 'queue_cancelled'].includes(eventType)) {
    return 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
  }
  if (
    [
      'booking_completed',
      'booking_checked_in',
      'refund_approved',
      'tip_added',
      'waitlist_booked',
      'queue_completed',
    ].includes(eventType)
  ) {
    return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
  }
  return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
}

export function NotificationBoard({
  mode,
  notifications,
  onMarkRead,
  onMarkAllRead,
  onClose,
  onSelectBooking,
}: NotificationBoardProps) {
  const { tr, isAr, localizeNotificationEvent } = useI18n();
  const [category, setCategory] = useState<BoardCategory>('all');

  const unreadCount = useMemo(
    () => getUnreadNotificationCount(notifications),
    [notifications]
  );

  const filtered = useMemo(
    () => notifications.filter((item) => matchesCategory(item, category)),
    [notifications, category]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === 'owner'
          ? tr('Owner Notification Board', 'لوحة إشعارات المالك')
          : tr('Customer Notification Board', 'لوحة إشعارات العميل')
      }
      data-testid={`notification-board-${mode}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[88vh] bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Bell className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100 truncate">
                  {mode === 'owner'
                    ? tr('Shop Notification Board', 'لوحة إشعارات الصالون')
                    : tr('My Notification Board', 'لوحة إشعاراتي')}
                </h2>
                {unreadCount > 0 && (
                  <span
                    data-testid="notification-board-unread-badge"
                    className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500 text-stone-950 tabular-nums"
                  >
                    {unreadCount} {tr('new', 'جديد')}
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-snug">
                {mode === 'owner'
                  ? tr(
                      'Live alerts for bookings, status changes, queue, waitlist, tips & refunds.',
                      'تنبيهات مباشرة للحجوزات، تغيرات الحالة، الطابور، قائمة الانتظار، الإكراميات والاسترداد.'
                    )
                  : tr(
                      'Real-time updates for your appointments, check-ins, barbers & refunds.',
                      'تحديثات فورية لمواعيدك، تسجيل الوصول، الحلاقين وطلبات الاسترداد.'
                    )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                data-testid="notification-board-mark-all-read"
                onClick={onMarkAllRead}
                className="min-h-[34px] px-2.5 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-amber-500 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5 text-amber-600" />
                <span className="hidden sm:inline">{tr('Mark all read', 'تحديد الكل كمقروء')}</span>
              </button>
            )}
            <button
              type="button"
              aria-label={tr('Close notification board', 'إغلاق لوحة الإشعارات')}
              data-testid="notification-board-close"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Filter Bar */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-stone-100 dark:border-stone-800 flex items-center sm:flex-wrap gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              ['all', `${tr('All', 'الكل')} (${notifications.length})`],
              ['unread', `${tr('Unread', 'غير مقروء')} (${unreadCount})`],
              ['bookings', tr('Bookings', 'الحجوزات')],
              ['payments', tr('Refunds & Tips', 'الاسترداد والإكراميات')],
              ['queue', tr('Queue & Waitlist', 'الطابور والانتظار')],
              ['messages', tr('Messages', 'الرسائل')],
            ] as [BoardCategory, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategory(key)}
              className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                category === key
                  ? 'bg-amber-500 text-stone-950 font-bold'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-stone-100 dark:bg-stone-800 text-stone-400 flex items-center justify-center mx-auto">
                <Bell className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                {category === 'unread'
                  ? tr('All caught up!', 'قرأت جميع الإشعارات!')
                  : tr('No notifications yet', 'لا توجد إشعارات بعد')}
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-xs mx-auto">
                {mode === 'owner'
                  ? tr(
                      'Actions taken by customers or staff (bookings, cancellations, check-ins, reviews, tips & refunds) will appear here automatically.',
                      'ستظهر هنا تلقائياً جميع إجراءات العملاء والطاقم (الحجوزات، الإلغاء، تسجيل الوصول، التقييمات، الإكراميات والاسترداد).'
                    )
                  : tr(
                      'Alerts when your bookings are confirmed, checked in, updated, messaged, or refunded will appear right here.',
                      'ستظهر هنا تنبيهات تأكيد مواعيدك وتسجيل الوصول والتحديثات والرسائل وطلبات الاسترداد.'
                    )}
              </p>
            </div>
          ) : (
            filtered.map((entry) => {
              const Icon = getEventIcon(entry.eventType);
              const unread = !entry.readAt;
              const eventLabel = localizeNotificationEvent(entry.eventType);

              return (
                <div
                  key={entry.id}
                  data-testid={`notification-item-${entry.id}`}
                  className={`p-3.5 rounded-2xl border transition-colors ${
                    unread
                      ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-400/60 dark:border-amber-700/60'
                      : 'bg-stone-50 dark:bg-stone-950 border-stone-200/80 dark:border-stone-800'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${getToneClasses(
                        entry.eventType
                      )}`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-stone-900 dark:text-stone-100">
                            {isAr ? eventLabel : entry.title || eventLabel}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-stone-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                            {eventLabel}
                          </span>
                          {entry.bookingCode && (
                            <span className="font-mono text-[10px] font-bold text-amber-700 dark:text-amber-400">
                              {entry.bookingCode}
                            </span>
                          )}
                          {entry.soundPlayed && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                              <Volume2 className="w-2.5 h-2.5" />
                              <span>{tr('Sound', 'صوت')}</span>
                            </span>
                          )}
                          {entry.vibrated && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                              <Smartphone className="w-2.5 h-2.5" />
                              <span>{tr('Vibrated', 'اهتزاز')}</span>
                            </span>
                          )}
                          {unread && (
                            <span
                              aria-label={tr('Unread alert', 'تنبيه غير مقروء')}
                              className="w-2 h-2 rounded-full bg-amber-500 inline-block"
                            />
                          )}
                        </div>
                        <span className="text-[11px] text-stone-400 tabular-nums">
                          {new Date(entry.createdAt).toLocaleString(isAr ? 'ar-SA' : [], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <p className="text-xs text-stone-700 dark:text-stone-200 leading-relaxed">
                        {entry.message}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-stone-500 dark:text-stone-400">
                          {entry.channel} · {entry.recipientLabel}
                        </span>
                        <div className="flex items-center gap-2">
                          {entry.bookingCode &&
                            entry.bookingCode !== 'TEST-001' &&
                            onSelectBooking && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (unread) onMarkRead([entry.id]);
                                  onSelectBooking(entry.bookingCode!, entry.eventType);
                                }}
                                className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                              >
                                {tr('View Booking', 'عرض الحجز')}
                              </button>
                            )}
                          {unread && (
                            <button
                              type="button"
                              onClick={() => onMarkRead([entry.id])}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>{tr('Mark read', 'تحديد كمقروء')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
