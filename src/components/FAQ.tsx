import { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { useI18n } from '../i18n';
import type { FaqItem } from '../types';

interface FAQProps {
  faqs: FaqItem[];
  title?: string;
  subtitle?: string;
}

export function FAQ({
  faqs,
  title,
  subtitle,
}: FAQProps) {
  const { tr, localizeFaq } = useI18n();
  const visibleFaqs = faqs.filter((item) => item.active !== false);
  const [openIds, setOpenIds] = useState<string[]>(() =>
    visibleFaqs[0] ? [visibleFaqs[0].id] : []
  );

  if (visibleFaqs.length === 0) return null;

  const toggleItem = (id: string) => {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const resolvedTitle = title || tr('Frequently Asked Questions', 'الأسئلة الشائعة');
  const resolvedSubtitle =
    subtitle ||
    tr(
      'Quick answers on deposits, rescheduling, home service, and rewards.',
      'إجابات سريعة حول العربون، تعديل الموعد، الحلاقة المنزلية، والمكافآت.'
    );

  return (
    <section
      aria-label={resolvedTitle}
      className="bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800/80 rounded-2xl p-4 sm:p-6 space-y-4"
    >
      <div className="flex items-start gap-2.5">
        <HelpCircle className="w-4 h-4 text-amber-600 mt-1 shrink-0" />
        <div>
          <h3 className="font-display text-base sm:text-lg font-semibold text-stone-900 dark:text-stone-100">
            {resolvedTitle}
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{resolvedSubtitle}</p>
        </div>
      </div>

      <div className="divide-y divide-stone-100 dark:divide-stone-800">
        {visibleFaqs.map((item) => {
          const isOpen = openIds.includes(item.id);
          const panelId = `faq-panel-${item.id}`;
          const loc = localizeFaq(item);
          return (
            <div key={item.id} className="py-1 first:pt-0 last:pb-0">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleItem(item.id)}
                className="w-full min-h-[44px] py-2.5 flex items-center justify-between gap-4 text-start cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 rounded-lg"
              >
                <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                  {loc.question}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-stone-400 shrink-0 transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-amber-600 dark:text-amber-400' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div
                  id={panelId}
                  className="pb-3 pe-6 text-xs sm:text-sm leading-relaxed text-stone-600 dark:text-stone-400"
                >
                  {loc.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
