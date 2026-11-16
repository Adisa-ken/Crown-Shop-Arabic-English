import type { ReactNode } from 'react';

interface ActionTooltipProps {
  title: string;
  description?: string;
  children: ReactNode;
  align?: 'center' | 'right' | 'left';
}

export function ActionTooltip({
  title,
  description,
  children,
  align = 'center',
}: ActionTooltipProps) {
  const alignClasses =
    align === 'right'
      ? 'end-0'
      : align === 'left'
      ? 'start-0'
      : 'start-1/2 -translate-x-1/2 rtl:translate-x-1/2';

  const arrowClasses =
    align === 'right'
      ? 'end-3'
      : align === 'left'
      ? 'start-3'
      : 'start-1/2 -translate-x-1/2 rtl:translate-x-1/2';

  return (
    <div
      className="relative inline-flex group/tooltip"
      title={description ? `${title} — ${description}` : title}
    >
      {children}
      <div
        role="tooltip"
        className={`hidden sm:block pointer-events-none absolute bottom-full mb-2 z-40 w-56 rounded-xl border border-stone-700/80 dark:border-stone-700 bg-stone-900 dark:bg-stone-950 text-stone-100 px-3 py-2 text-start shadow-xl opacity-0 translate-y-1 transition-all duration-150 group-hover/tooltip:opacity-100 group-hover/tooltip:translate-y-0 group-focus-within/tooltip:opacity-100 group-focus-within/tooltip:translate-y-0 ${alignClasses}`}
      >
        <p className="text-[11px] font-bold text-amber-400 leading-tight">{title}</p>
        {description && (
          <p className="text-[11px] text-stone-300 leading-snug mt-0.5">{description}</p>
        )}
        <span
          aria-hidden="true"
          className={`absolute top-full -mt-1 w-2 h-2 rotate-45 bg-stone-900 dark:bg-stone-950 border-r border-b border-stone-700/80 ${arrowClasses}`}
        />
      </div>
    </div>
  );
}
