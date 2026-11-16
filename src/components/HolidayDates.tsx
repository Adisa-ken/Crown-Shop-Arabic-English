import { useState } from 'react';
import { CalendarX, Plus } from 'lucide-react';
import { BRAND } from '../brand';
import { useI18n } from '../i18n';
import type { HolidayDate } from '../types';
import { addCustomHoliday, removeCustomHoliday } from '../utils/booking';

interface HolidayDatesProps {
  holidayDates?: HolidayDate[];
  accentColor?: string;
  onChange: (nextHolidays: HolidayDate[]) => void;
}

export function HolidayDates({
  holidayDates = [],
  accentColor,
  onChange,
}: HolidayDatesProps) {
  const { tr } = useI18n();
  const [holidayDateInput, setHolidayDateInput] = useState('');
  const [holidayNameInput, setHolidayNameInput] = useState('');
  const [holidayRecurringInput, setHolidayRecurringInput] = useState(false);
  const [holidayError, setHolidayError] = useState<string | null>(null);

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    const result = addCustomHoliday(holidayDates, {
      date: holidayDateInput,
      name: holidayNameInput,
      recurringYearly: holidayRecurringInput,
    });
    if (result.error) {
      setHolidayError(result.error);
      return;
    }
    setHolidayError(null);
    onChange(result.holidays);
    setHolidayDateInput('');
    setHolidayNameInput('');
    setHolidayRecurringInput(false);
  };

  const handleRemoveHoliday = (holidayId: string) => {
    setHolidayError(null);
    onChange(removeCustomHoliday(holidayDates, holidayId));
  };

  return (
    <section
      data-testid="custom-holidays-section"
      className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div>
        <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
          {tr('Holiday Dates', 'تواريخ الإجازات والعطل')}
        </h2>
        <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
          {tr(
            'Add public or studio holidays. Booking availability is automatically blocked for every date listed here.',
            'أضف الإجازات الرسمية أو إجازات الصالون. يتم إغلاق الحجز تلقائياً لكل تاريخ مضاف هنا.'
          )}
        </p>
      </div>

      <form onSubmit={handleAddHoliday} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="custom-holiday-name"
              className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1"
            >
              {tr('Holiday Name', 'اسم الإجازة')}
            </label>
            <input
              id="custom-holiday-name"
              type="text"
              aria-label={tr('Holiday name', 'اسم الإجازة')}
              placeholder={tr('e.g. Eid Al-Fitr', 'مثال: إجازة عيد الفطر')}
              value={holidayNameInput}
              onChange={(e) => {
                setHolidayNameInput(e.target.value);
                if (holidayError) setHolidayError(null);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="custom-holiday-date"
              className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1"
            >
              {tr('Holiday Date', 'تاريخ الإجازة')}
            </label>
            <input
              id="custom-holiday-date"
              type="date"
              aria-label={tr('Holiday date', 'تاريخ الإجازة')}
              value={holidayDateInput}
              onChange={(e) => {
                setHolidayDateInput(e.target.value);
                if (holidayError) setHolidayError(null);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-base sm:text-sm dark:[color-scheme:dark]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 min-h-[44px] text-xs font-medium text-stone-700 dark:text-stone-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={holidayRecurringInput}
              onChange={(e) => setHolidayRecurringInput(e.target.checked)}
              className="w-4 h-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500"
            />
            {tr('Repeat every year', 'تكرار كل سنة')}
          </label>

          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            style={{ background: accentColor || BRAND.colors.accent }}
          >
            <Plus className="w-4 h-4" />
            {tr('Add Holiday', 'إضافة إجازة')}
          </button>
        </div>
      </form>

      {holidayError && (
        <p
          role="alert"
          className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl px-3 py-2"
        >
          {holidayError}
        </p>
      )}

      <div className="space-y-2">
        {holidayDates.length === 0 ? (
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {tr('No custom holiday dates configured.', 'لا توجد تواريخ إجازات مخصصة حالياً.')}
          </p>
        ) : (
          holidayDates.map((holiday) => (
            <div
              key={holiday.id}
              data-testid="custom-holiday-item"
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <CalendarX className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                    {holiday.name}
                  </span>
                  {holiday.recurringYearly && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      {tr('Annual', 'سنوية')}
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums mt-0.5 ps-6">
                  {holiday.date} · {tr('Shop Closed', 'الصالون مغلق')}
                </p>
              </div>
              <button
                type="button"
                aria-label={tr(`Remove ${holiday.name}`, `إزالة ${holiday.name}`)}
                onClick={() => handleRemoveHoliday(holiday.id)}
                className="text-xs font-semibold text-stone-600 dark:text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 min-h-[44px] px-2.5 shrink-0 cursor-pointer"
              >
                {tr('Remove', 'حذف')}
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
