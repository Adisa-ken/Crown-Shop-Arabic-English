import { useState } from 'react';
import { Bell, Globe, LogOut, Moon, Scissors, Sun, User } from 'lucide-react';
import { BRAND } from '../brand';
import { useI18n } from '../i18n';
import { PWAInstallButton } from './PWAInstallPrompt';

export type AppView =
  | 'home'
  | 'book'
  | 'manage'
  | 'explore'
  | 'help'
  | 'profile'
  | 'signup'
  | 'owner';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  memberName?: string;
  isOwner?: boolean;
  unreadNotificationCount?: number;
  onOpenNotificationBoard?: () => void;
  onOwnerSignOut?: () => void;
}

export function Header({
  activeView,
  onNavigate,
  isDark,
  onToggleTheme,
  memberName,
  isOwner = false,
  unreadNotificationCount = 0,
  onOpenNotificationBoard,
  onOwnerSignOut,
}: HeaderProps) {
  const { lang, toggleLang, tr, shopName } = useI18n();
  const [logoFailed, setLogoFailed] = useState(false);
  const isAuthenticated = Boolean(memberName) || isOwner;

  const desktopLinks: Array<{ id: AppView; label: string }> = isOwner
    ? [
        { id: 'owner', label: tr('Dashboard', 'لوحة التحكم') },
        { id: 'book', label: tr('Book', 'احجز') },
        { id: 'manage', label: tr('Bookings', 'الحجوزات') },
        { id: 'explore', label: tr('Explore', 'استكشف') },
        { id: 'help', label: tr('Help', 'المساعدة') },
      ]
    : [
        { id: 'home', label: tr('Home', 'الرئيسية') },
        { id: 'book', label: tr('Book', 'احجز') },
        { id: 'manage', label: tr('Bookings', 'حجوزاتي') },
        { id: 'explore', label: tr('Explore', 'استكشف') },
        { id: 'help', label: tr('Help', 'المساعدة') },
      ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-white/[0.07] glass-header backdrop-blur-md transition-colors">
      <div className="max-w-5xl mx-auto px-3 sm:px-6">
        <div className="h-[54px] sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Brand Title (Single line) */}
          <button
            type="button"
            onClick={() =>
              onNavigate(isOwner ? 'owner' : isAuthenticated ? 'home' : 'signup')
            }
            className="flex items-center gap-2 text-start whitespace-nowrap shrink-0 min-h-[42px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f06449] rounded-lg px-1 cursor-pointer"
          >
            {(BRAND as { logoUrl?: string }).logoUrl && !logoFailed ? (
              <img
                src={(BRAND as { logoUrl?: string }).logoUrl}
                alt={shopName}
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-8 h-8 rounded-lg object-cover border border-amber-500/30 shrink-0"
              />
            ) : (
              <span
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 transition-colors"
                style={{ background: `var(--brand-accent, ${BRAND.colors.accent})` }}
              >
                <Scissors className="w-4 h-4" />
              </span>
            )}
            <span className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate max-w-[140px] sm:max-w-none">
              {shopName}
            </span>
          </button>

          {/* Zone 2: Clean Desktop Navigation Links (Mobile uses BottomNavBar) */}
          {isAuthenticated ? (
            <nav
              aria-label={tr('Primary navigation', 'التنقل الرئيسي')}
              className="hidden md:flex items-center justify-center gap-6"
            >
              {desktopLinks.map((link) => {
                const isActive =
                  activeView === link.id ||
                  (link.id === 'home' && activeView === 'signup' && !isOwner);
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => onNavigate(link.id)}
                    className={`min-h-[40px] px-1 text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer relative ${
                      isActive
                        ? 'text-[#f06449] dark:text-[#ff785a] font-bold'
                        : 'text-slate-600 dark:text-slate-300 font-medium hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <span>{link.label}</span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 -bottom-[11px] h-0.5 rounded-full bg-[#f06449]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          ) : (
            <div aria-hidden="true" />
          )}

          {/* Zone 3: Actions (Notification Bell, Profile Hub, Language/Theme/Install) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />

            {!isOwner && isAuthenticated && onOpenNotificationBoard && (
              <button
                type="button"
                data-testid="customer-notification-board-btn"
                onClick={onOpenNotificationBoard}
                title={tr('Notifications', 'الإشعارات')}
                aria-label={tr(
                  `Notifications${unreadNotificationCount > 0 ? ` (${unreadNotificationCount} unread)` : ''}`,
                  `الإشعارات${unreadNotificationCount > 0 ? ` (${unreadNotificationCount} غير مقروءة)` : ''}`
                )}
                className="relative min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-xl bg-white dark:bg-[#161d2f] border border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 hover:border-[#f06449]/60 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4 shrink-0" />
                {unreadNotificationCount > 0 && (
                  <span
                    data-testid="customer-notification-badge"
                    className="absolute -top-1 -end-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#f06449] text-white font-bold text-[10px] leading-none flex items-center justify-center tabular-nums"
                  >
                    {unreadNotificationCount}
                  </span>
                )}
              </button>
            )}

            {!isOwner && isAuthenticated && memberName && (
              <button
                type="button"
                data-testid="header-profile-btn"
                onClick={() => onNavigate('profile')}
                title={tr('Account & Settings', 'حسابي والإعدادات')}
                aria-label={tr(`Member Hub for ${memberName}`, `حساب العضو ${memberName}`)}
                className={`min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeView === 'profile' || activeView === 'signup'
                    ? 'bg-[#f06449] border-[#f06449] text-white'
                    : 'bg-white dark:bg-[#161d2f] border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 hover:border-[#f06449]/60'
                }`}
              >
                <User className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline truncate max-w-[100px]">
                  {memberName.split(' ')[0]}
                </span>
              </button>
            )}

            <button
              type="button"
              data-testid="language-toggle-btn"
              onClick={toggleLang}
              aria-label={lang === 'en' ? 'التبديل إلى العربية' : 'Switch to English'}
              className={`min-h-[38px] sm:min-h-[40px] px-2 sm:px-3 items-center justify-center gap-1 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#161d2f] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#f06449]/60 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isAuthenticated && !isOwner ? 'hidden sm:inline-flex' : 'inline-flex'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-[#f06449] shrink-0" />
              <span>{lang === 'en' ? 'العربية' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                isDark
                  ? tr('Switch to light mode', 'التبديل إلى الوضع النهاري')
                  : tr('Switch to dark mode', 'التبديل إلى الوضع الليلي')
              }
              className={`min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] items-center justify-center rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#161d2f] text-slate-700 dark:text-slate-200 hover:border-[#f06449]/60 transition-colors cursor-pointer ${
                isAuthenticated && !isOwner ? 'hidden sm:inline-flex' : 'inline-flex'
              }`}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {isOwner && onOwnerSignOut ? (
              <button
                type="button"
                onClick={onOwnerSignOut}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 min-h-[38px] sm:min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#161d2f] text-slate-700 dark:text-slate-200 hover:border-[#f06449]/60 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 rtl:rotate-180" />
                <span className="hidden sm:inline">{tr('Sign Out', 'تسجيل الخروج')}</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
