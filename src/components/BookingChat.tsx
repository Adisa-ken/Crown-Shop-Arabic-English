import { useState, useRef, useEffect } from 'react';
import { Send, MessageSquare, Check, CheckCheck, Sparkles } from 'lucide-react';
import type { ChatMessage } from '../types';
import { BRAND } from '../brand';
import { useI18n } from '../i18n';
import { publishChatTypingState, subscribeToChatTypingState } from '../utils/storage';

interface BookingChatProps {
  bookingId: string;
  bookingCode: string;
  customerName: string;
  barberName: string;
  senderRole: 'customer' | 'barber';
  senderDisplayName: string;
  messages: ChatMessage[];
  onSendMessage: (msg: ChatMessage) => void;
  onMarkRead?: (bookingId: string, readerRole: 'customer' | 'barber') => void;
  accentColor?: string;
  compact?: boolean;
}

export function BookingChat({
  bookingId,
  bookingCode,
  customerName,
  barberName,
  senderRole,
  senderDisplayName,
  messages,
  onSendMessage,
  onMarkRead,
  accentColor,
  compact = false,
}: BookingChatProps) {
  const { tr, isAr, shopName } = useI18n();
  const [inputText, setInputText] = useState('');
  const [otherTyping, setOtherTyping] = useState(false);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const otherRole: 'customer' | 'barber' = senderRole === 'customer' ? 'barber' : 'customer';
  const otherLabel = senderRole === 'customer' ? barberName : customerName;

  const bookingMessages = messages
    .filter((m) => m.bookingId === bookingId)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const unreadFromOther = bookingMessages.filter(
    (m) => m.sender !== senderRole && !m.readAt
  );

  // Mark incoming messages from the other party as read when thread is open
  useEffect(() => {
    if (unreadFromOther.length > 0 && onMarkRead) {
      onMarkRead(bookingId, senderRole);
    }
  }, [bookingId, senderRole, unreadFromOther.length, onMarkRead]);

  // Subscribe to typing indicator from the other party
  useEffect(() => {
    const unsub = subscribeToChatTypingState(bookingId, otherRole, setOtherTyping);
    return () => {
      unsub();
      publishChatTypingState(bookingId, senderRole, false);
    };
  }, [bookingId, otherRole, senderRole]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [bookingMessages.length, otherTyping]);

  const handleInputChange = (val: string) => {
    setInputText(val);
    const hasText = val.trim().length > 0;
    publishChatTypingState(bookingId, senderRole, hasText);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (hasText) {
      typingTimerRef.current = setTimeout(() => {
        publishChatTypingState(bookingId, senderRole, false);
      }, 2500);
    }
  };

  const handleSend = (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text) return;

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    publishChatTypingState(bookingId, senderRole, false);

    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      bookingId,
      sender: senderRole,
      senderName: senderDisplayName,
      text,
      createdAt: new Date().toISOString(),
    };

    onSendMessage(newMsg);
    setInputText('');
  };

  const customerQuickChips = isAr
    ? [
        'أنا في طريقي إليكم!',
        'وصلت وجلست في صالة الانتظار',
        'قد أتأخر حوالي ١٠ دقائق',
        'هل تتوفر مواقف مجانية؟',
      ]
    : [
        "I'm on my way!",
        'Arrived and seated in waiting area',
        'Running about 10 mins late',
        'Is free parking available?',
      ];

  const barberQuickChips = isAr
    ? [
        'الكرسي جاهز لك الآن!',
        'نتأخر حوالي ٥ دقائق عن الموعد',
        'نراك قريباً! تواصل معنا إذا احتجت الوصف',
        'شكراً لإبلاغنا!',
      ]
    : [
        'Chair is ready for you!',
        'Running about 5 mins behind schedule',
        'See you soon! Call if you need directions',
        'Thanks for letting us know!',
      ];

  const activeChips = senderRole === 'customer' ? customerQuickChips : barberQuickChips;

  return (
    <div className="flex flex-col bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-2xl overflow-hidden">
      {/* Chat Header */}
      <div className="px-4 py-3 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
            style={{ background: accentColor || BRAND.colors.accent }}
          >
            <MessageSquare className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2 truncate">
              <span className="truncate">
                {senderRole === 'customer'
                  ? tr(`Chat with ${barberName}`, `محادثة مع ${barberName}`)
                  : tr(`Chat with ${customerName}`, `محادثة مع ${customerName}`)}
              </span>
              <span className="text-[10px] font-mono text-stone-400 dark:text-stone-500 uppercase shrink-0">
                {bookingCode}
              </span>
            </h4>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
              {otherTyping ? (
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  {tr(`${otherLabel} is typing...`, `${otherLabel} يكتب الآن...`)}
                </span>
              ) : senderRole === 'customer' ? (
                tr(
                  `Direct messaging with your barber at ${shopName}`,
                  `مراسلة مباشرة مع حلاقك في ${shopName}`
                )
              ) : (
                tr(`Direct appointment thread · ${bookingCode}`, `محادثة الموعد المباشرة · ${bookingCode}`)
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Message List */}
      <div
        className={`p-3.5 space-y-3 overflow-y-auto ${
          compact ? 'max-h-56 min-h-[160px]' : 'max-h-80 min-h-[220px]'
        }`}
      >
        {bookingMessages.length === 0 ? (
          <div className="h-32 flex flex-col items-center justify-center text-center text-stone-400 dark:text-stone-500 text-xs px-4">
            <MessageSquare className="w-6 h-6 mb-1.5 opacity-40" />
            <p className="font-medium text-stone-600 dark:text-stone-400">
              {tr('No messages yet', 'لا توجد رسائل بعد')}
            </p>
            <p className="text-[11px] mt-0.5">
              {tr(
                'Send a quick message about your appointment, timing, or special requests.',
                'أرسل رسالة سريعة حول موعدك أو توقيت الحضور أو أي طلبات خاصة.'
              )}
            </p>
          </div>
        ) : (
          bookingMessages.map((msg) => {
            const isMe = msg.sender === senderRole;
            const timeStr = new Date(msg.createdAt).toLocaleTimeString(isAr ? 'ar-SA' : [], {
              hour: '2-digit',
              minute: '2-digit',
            });
            const readTimeStr = msg.readAt
              ? new Date(msg.readAt).toLocaleTimeString(isAr ? 'ar-SA' : [], {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : null;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-baseline gap-1.5 mb-1 px-1">
                  <span className="text-[10px] font-semibold text-stone-500 dark:text-stone-400">
                    {msg.senderName}
                  </span>
                  <span className="text-[9px] text-stone-400 dark:text-stone-500 tabular-nums">
                    {timeStr}
                  </span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs sm:text-sm leading-relaxed shadow-xs ${
                    isMe
                      ? 'text-white rounded-se-xs'
                      : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-200 rounded-ss-xs'
                  }`}
                  style={isMe ? { background: accentColor || BRAND.colors.accent } : undefined}
                >
                  {msg.text}
                </div>
                {isMe && (
                  <div className="flex items-center gap-1 mt-0.5 px-1 text-[10px] tabular-nums">
                    {msg.readAt ? (
                      <span
                        className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-medium"
                        title={
                          readTimeStr
                            ? tr(`Read at ${readTimeStr}`, `قُرئت في ${readTimeStr}`)
                            : tr('Read', 'مقروءة')
                        }
                      >
                        <CheckCheck className="w-3 h-3" />
                        <span>{tr('Read', 'مقروءة')}{readTimeStr ? ` ${readTimeStr}` : ''}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 text-stone-400 dark:text-stone-500">
                        <Check className="w-3 h-3" />
                        <span>{tr('Sent', 'مُرسلة')}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {otherTyping && (
          <div className="flex items-start">
            <div className="rounded-2xl rounded-ss-xs px-3.5 py-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-xs text-stone-500 dark:text-stone-400 inline-flex items-center gap-2">
              <span className="inline-flex gap-1" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-bounce [animation-delay:300ms]" />
              </span>
              <span>{tr(`${otherLabel} is typing...`, `${otherLabel} يكتب الآن...`)}</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick suggestions chips */}
      <div className="px-3 py-2 bg-stone-100/60 dark:bg-stone-900/40 border-t border-stone-200/60 dark:border-stone-800/60 flex items-center gap-1.5 overflow-x-auto text-xs no-scrollbar">
        <Sparkles className="w-3 h-3 text-stone-400 shrink-0 ms-1 me-0.5" />
        {activeChips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => handleSend(chip)}
            className="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-amber-500 text-[11px] font-medium transition-colors cursor-pointer"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Input box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="p-2.5 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex gap-2 items-center"
      >
        <input
          type="text"
          aria-label={tr(`Message ${otherLabel}`, `مراسلة ${otherLabel}`)}
          value={inputText}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder={tr(`Type a message to ${otherLabel}...`, `اكتب رسالة إلى ${otherLabel}...`)}
          className="flex-1 min-h-[40px] px-3.5 text-base sm:text-sm rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
        <button
          type="submit"
          disabled={!inputText.trim()}
          className="min-h-[40px] px-3.5 rounded-xl text-white font-semibold text-xs flex items-center gap-1.5 disabled:opacity-40 transition-opacity shrink-0 cursor-pointer"
          style={{ background: accentColor || BRAND.colors.accent }}
        >
          <Send className="w-3.5 h-3.5 rtl:-scale-x-100" />
          <span className="hidden sm:inline">{tr('Send', 'إرسال')}</span>
        </button>
      </form>
    </div>
  );
}
