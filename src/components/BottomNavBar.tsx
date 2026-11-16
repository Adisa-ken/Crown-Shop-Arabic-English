import {
  CalendarCheck,
  Compass,
  HelpCircle,
  Home,
  LayoutDashboard,
  Scissors,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { AppView } from './Header';

interface BottomNavBarProps {
  activeView: AppView;
  isOwner: boolean;
  onNavigate: (view: AppView) => void;
}

export function BottomNavBar({
  activeView,
  isOwner,
  onNavigate,
}: BottomNavBarProps) {
  const { tr } = useI18n();

  const items: Array<{
    id: AppView;
    label: string;
    icon: typeof Home;
  }> = isOwner
    ? [
        { id: 'owner', label: tr('Desk', 'الإدارة'), icon: LayoutDashboard },
        { id: 'book', label: tr('Book', 'احجز'), icon: Scissors },
        { id: 'manage', label: tr('Bookings', 'الحجوزات'), icon: CalendarCheck },
        { id: 'explore', label: tr('Explore', 'استكشف'), icon: Compass },
        { id: 'help', label: tr('Help', 'المساعدة'), icon: HelpCircle },
      ]
    : [
        { id: 'home', label: tr('Home', 'الرئيسية'), icon: Home },
        { id: 'book', label: tr('Book', 'احجز'), icon: Scissors },
        { id: 'manage', label: tr('Bookings', 'حجوزاتي'), icon: CalendarCheck },
        { id: 'explore', label: tr('Explore', 'استكشف'), icon: Compass },
        { id: 'help', label: tr('Help', 'المساعدة'), icon: HelpCircle },
      ];

  return (
    <nav
      aria-label={tr('Bottom navigation', 'شريط التنقل السفلي')}
      data-testid="bottom-nav-bar"
      className="fixed bottom-0 inset-x-0 z-40 md:hidden glass-bottom-nav backdrop-blur-md border-t border-slate-200/80 dark:border-white/[0.08]"
    >
      <div className="grid grid-cols-5 items-center h-[62px] px-1 max-w-lg mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`bottom-nav-${item.id}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#f06449] dark:text-[#ff785a]'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'stroke-[2.3]' : 'stroke-[1.8]'}`} />
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap leading-none">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
