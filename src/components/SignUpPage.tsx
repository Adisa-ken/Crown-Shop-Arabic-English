import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Gift,
  Globe,
  Heart,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Mail,
  Scissors,
  Share2,
  Shield,
  SlidersHorizontal,
  Sparkles,
  User,
  UserCheck,
  UserPen,
} from 'lucide-react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { BRAND } from '../brand';
import { auth, formatFirebaseAuthError } from '../firebase';
import { useI18n } from '../i18n';
import { trackUserSignIn, trackUserSignUp } from '../utils/analytics';
import type { Booking, MemberProfile, ShopSettings } from '../types';
import {
  DEFAULT_LOYALTY_CONFIG,
  findCustomerCutNote,
  getMemberLoyaltySummary,
  getMemberTierProgress,
  getNextUpcomingBookingForMember,
} from '../utils/booking';
import { resolveFeatureFlags } from '../utils/features';
import {
  checkMemberEmailExists,
  isOwnerEmail,
  registerLocalMember,
  saveCurrentMember,
  setOwnerAuthenticated,
  signInLocalMember,
  syncGoogleMemberProfile,
  updateCurrentMemberProfile,
  verifyOwnerSignIn,
} from '../utils/storage';
import { verifyTesterPasscodeAgainstList } from '../utils/testerPasscodes';
import logoImg from '../assets/images/crown_blade_logo_1794530402611.jpg';

const SHOP_INTERIOR_IMAGE = '/assets/aistudio/Screenshot_2026-11-15_232710_24a68220.png';

interface SignUpPageProps {
  settings: ShopSettings;
  bookings?: Booking[];
  currentMember: MemberProfile | null;
  pendingReferralCode?: string;
  isDark?: boolean;
  onToggleTheme?: () => void;
  onBackHome?: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationCount?: number;
  onMemberChange: (member: MemberProfile | null) => void;
  onOwnerSuccess: () => void;
  onBookNow: () => void;
  onOpenManage: () => void;
}

type AuthStep = 'email' | 'signin' | 'signup' | 'owner' | 'tester';

export function SignUpPage({
  settings,
  bookings = [],
  currentMember,
  pendingReferralCode = '',
  isDark = true,
  onToggleTheme,
  onBackHome,
  onOpenNotifications,
  unreadNotificationCount = 0,
  onMemberChange,
  onOwnerSuccess,
  onBookNow,
  onOpenManage,
}: SignUpPageProps) {
  const {
    lang,
    toggleLang,
    isAr,
    dir,
    tr,
    shopName,
    shopTagline,
    shopAddress,
    shopPlusCode,
    shopHoursSummary,
    localizeService,
    localizeStaff,
    localizeTier,
  } = useI18n();
  const [step, setStep] = useState<AuthStep>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tester') === '1') return 'tester';
    }
    return 'email';
  });
  const [mobileSlide, setMobileSlide] = useState<0 | 1>(() => {
    if (currentMember) return 1;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tester') === '1') return 1;
    }
    return 0;
  });
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );
  const touchStartX = useRef<number | null>(null);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredBarberId, setPreferredBarberId] = useState('any');
  const [password, setPassword] = useState('');
  const [ownerPinInput, setOwnerPinInput] = useState('');
  const [testerCodeInput, setTesterCodeInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justSignedUp, setJustSignedUp] = useState(false);
  const [copiedReferral, setCopiedReferral] = useState<'link' | 'code' | 'promo' | null>(null);
  const [portraitFailed, setPortraitFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [hubTab, setHubTab] = useState<'overview' | 'rewards' | 'referrals'>('overview');
  const [activePanel, setActivePanel] = useState<'none' | 'personal' | 'formula' | 'promo' | 'security'>('none');
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editBarberId, setEditBarberId] = useState('any');
  const [profileSavedNotice, setProfileSavedNotice] = useState<string | null>(null);

  const loyaltyConfig = settings.loyaltyConfig ?? DEFAULT_LOYALTY_CONFIG;
  const featureFlags = resolveFeatureFlags(settings);
  const loyalty = getMemberLoyaltySummary(currentMember, bookings, loyaltyConfig, undefined, 'SC');
  const tierProgress = getMemberTierProgress(loyalty.completedCuts, loyalty.totalPointsEarned);
  const nextUpcomingBooking = getNextUpcomingBookingForMember(currentMember, bookings);
  const memberCutNote = currentMember
    ? findCustomerCutNote(settings.customerNotes, currentMember.phone, currentMember.fullName)
    : null;

  const handleCopyReferralLink = () => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(loyalty.referralLink).catch(() => {});
    }
    setCopiedReferral('link');
    setTimeout(() => setCopiedReferral(null), 2500);
  };

  const handleCopyReferralCode = () => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(loyalty.referralCode).catch(() => {});
    }
    setCopiedReferral('code');
    setTimeout(() => setCopiedReferral(null), 2500);
  };

  const handleShareReferral = async () => {
    const shareText = tr(
      `Book your next cut at ${shopName} using my link and get ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} off: ${loyalty.referralLink}`,
      `احجز قصتك القادمة في ${shopName} عبر رابطي واحصل على خصم ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()}: ${loyalty.referralLink}`
    );
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: tr(`${shopName} Friend Invite`, `دعوة صديق من ${shopName}`),
          text: tr(
            `Get ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} off your booking at ${shopName}`,
            `احصل على خصم ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} على حجزك في ${shopName}`
          ),
          url: loyalty.referralLink,
        });
        return;
      } catch {
        // Fallback to clipboard copy if share sheet dismissed or unsupported
      }
    }
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareText).catch(() => {});
    }
    setCopiedReferral('link');
    setTimeout(() => setCopiedReferral(null), 2500);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (currentMember) {
      setMobileSlide(1);
    }
  }, [currentMember]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isDesktop || currentMember || step !== 'email') return;
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isDesktop || currentMember || step !== 'email' || touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    if (delta < -45 && mobileSlide === 0) {
      setMobileSlide(1);
    } else if (delta > 45 && mobileSlide === 1) {
      setMobileSlide(0);
    }
    touchStartX.current = null;
  };

  const matchedStaff = settings.staff.find(
    (s) => s.id === (currentMember?.preferredBarberId || preferredBarberId)
  );
  const preferredBarberName = matchedStaff
    ? localizeStaff(matchedStaff.id, matchedStaff.name, matchedStaff.role).name
    : tr('Any Available Barber', 'أي حلاق متاح');

  const handleEmailContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg(tr('Please enter a valid email address.', 'يرجى إدخال بريد إلكتروني صحيح.'));
      return;
    }

    if (isOwnerEmail(trimmedEmail, settings.adminEmails)) {
      setPassword('');
      setOwnerPinInput('');
      setStep('owner');
      return;
    }

    const exists = checkMemberEmailExists(trimmedEmail);
    setPassword('');
    setStep(exists ? 'signin' : 'signup');
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedEmail = email.trim();

    if (step === 'tester') {
      if (!testerCodeInput.trim()) {
        setErrorMsg(
          tr(
            'Please enter the tester passcode provided by the shop owner.',
            'يرجى إدخال رمز المعاينة المرسل من مالك الصالون.'
          )
        );
        return;
      }
      setIsSubmitting(true);
      try {
        const result = await verifyTesterPasscodeAgainstList(
          testerCodeInput,
          settings.testerPasscodes || []
        );
        if (!result.ok || !result.matched) {
          const reasonMap: Record<string, string> = {
            revoked: tr(
              'This tester passcode has been revoked by the owner.',
              'تم إلغاء صلاحية رمز المعاينة هذا من قِبل المالك.'
            ),
            paused: tr(
              'This tester passcode is currently paused.',
              'تم إيقاف رمز المعاينة هذا مؤقتاً.'
            ),
            expired: tr(
              'This tester passcode has expired. Request a new passcode from the owner.',
              'انتهت صلاحية رمز المعاينة هذا. اطلب رمزاً جديداً من المالك.'
            ),
            empty: tr(
              'Please enter a valid tester passcode.',
              'يرجى إدخال رمز معاينة صحيح.'
            ),
            invalid: tr(
              'Invalid tester passcode. Check the code and try again.',
              'رمز المعاينة غير صحيح. تحقق من الرمز وحاول مرة أخرى.'
            ),
          };
          setErrorMsg(reasonMap[result.reason || 'invalid'] || reasonMap.invalid);
          return;
        }
        setOwnerAuthenticated(true, {
          role: 'tester',
          passcodeId: result.matched.id,
          label: result.matched.label,
          authenticatedAt: new Date().toISOString(),
        });
        trackUserSignIn('tester_passcode', 'tester');
        onOwnerSuccess();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (step === 'owner') {
      if (!password) {
        setErrorMsg(tr('Please enter your owner password.', 'يرجى إدخال كلمة مرور المالك.'));
        return;
      }
      if (!ownerPinInput.trim()) {
        setErrorMsg(tr('Please enter your security PIN.', 'يرجى إدخال رمز الحماية السري (PIN).'));
        return;
      }

      setIsSubmitting(true);
      try {
        if (auth) {
          try {
            await signInWithEmailAndPassword(auth, trimmedEmail, password);
          } catch {
            // Fall through to configured owner verification
          }
        }
        const check = verifyOwnerSignIn(
          trimmedEmail,
          password,
          ownerPinInput,
          settings.ownerPin,
          settings.adminEmails
        );
        if (!check.ok) {
          setErrorMsg(check.error || tr('Invalid owner credentials.', 'بيانات دخول المالك غير صحيحة.'));
          setIsSubmitting(false);
          return;
        }
        trackUserSignIn('owner_pin', 'owner');
        onOwnerSuccess();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg(tr('Password must be at least 6 characters.', 'يجب أن تكون كلمة المرور 6 أحرف على الأقل.'));
      return;
    }

    if (step === 'signup') {
      if (fullName.trim().length < 2) {
        setErrorMsg(tr('Please enter your full name.', 'يرجى إدخال اسمك الكامل.'));
        return;
      }
      if (phone.trim().length < 7) {
        setErrorMsg(
          tr(
            'Please enter a valid phone number for booking reminders.',
            'يرجى إدخال رقم جوال صحيح لتذكيرات المواعيد.'
          )
        );
        return;
      }
    }

    setIsSubmitting(true);

    try {
      if (step === 'signup') {
        if (auth) {
          try {
            const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
            await updateProfile(cred.user, { displayName: fullName.trim() });
          } catch (firebaseErr: unknown) {
            const msg =
              firebaseErr instanceof Error ? firebaseErr.message : 'Unable to create account.';
            if (msg.includes('email-already-in-use')) {
              setErrorMsg('This email is already registered. Switching to sign in.');
              setStep('signin');
              setIsSubmitting(false);
              return;
            }
          }
        }

        const result = await registerLocalMember({
          fullName,
          email: trimmedEmail,
          phone,
          preferredBarberId,
          password,
          ...(pendingReferralCode ? { referredByCode: pendingReferralCode } : {}),
        });

        if (result.error) {
          setErrorMsg(result.error);
          setIsSubmitting(false);
          return;
        }

        if (result.member) {
          trackUserSignUp('email', 'customer', Boolean(pendingReferralCode));
          setJustSignedUp(true);
          onMemberChange(result.member);
        }
      } else {
        if (auth) {
          try {
            const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
            const profile: MemberProfile = {
              id: cred.user.uid,
              fullName: cred.user.displayName || trimmedEmail.split('@')[0],
              email: trimmedEmail.toLowerCase(),
              phone: phone.trim(),
              preferredBarberId: 'any',
              createdAt: new Date().toISOString(),
            };
            saveCurrentMember(profile);
            trackUserSignIn('email', 'customer');
            onMemberChange(profile);
            onBookNow();
            return;
          } catch {
            // Fall through to local member lookup
          }
        }

        const result = signInLocalMember(trimmedEmail, password);
        if (result.error) {
          setErrorMsg(result.error);
          setIsSubmitting(false);
          return;
        }
        if (result.member) {
          trackUserSignIn('email', 'customer');
          onMemberChange(result.member);
          onBookNow();
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleContinue = async () => {
    setErrorMsg(null);

    if (!auth) {
      setErrorMsg(
        tr(
          'Google Sign-In activates once Firebase Auth environment keys are connected. Enter your email above to continue.',
          'يتفعل تسجيل الدخول بحساب قوقل عند ربط مفاتيح Firebase Auth. أدخل بريدك الإلكتروني أعلاه للمتابعة.'
        )
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      const signedEmail = (cred.user.email || '').toLowerCase();

      if (isOwnerEmail(signedEmail, settings.adminEmails)) {
        setOwnerAuthenticated(true);
        trackUserSignIn('google', 'owner');
        onOwnerSuccess();
        return;
      }

      const existedBefore = checkMemberEmailExists(signedEmail);
      const profile = await syncGoogleMemberProfile({
        uid: cred.user.uid,
        fullName: cred.user.displayName || 'Smartcuts Member',
        email: signedEmail,
        phone: cred.user.phoneNumber || '',
        ...(pendingReferralCode ? { referredByCode: pendingReferralCode } : {}),
      });
      if (existedBefore) {
        trackUserSignIn('google', 'customer');
      } else {
        trackUserSignUp('google', 'customer', Boolean(pendingReferralCode));
      }
      onMemberChange(profile);
      onBookNow();
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    saveCurrentMember(null);
    onMemberChange(null);
    setJustSignedUp(false);
    setStep('email');
    setMobileSlide(0);
    setPassword('');
    setOwnerPinInput('');
    setErrorMsg(null);
    if (auth) {
      try {
        await signOut(auth);
      } catch {
        // ignore
      }
    }
  };

  if (currentMember) {
    const activeHubTab =
      hubTab === 'rewards' && !featureFlags.loyaltyPoints
        ? 'overview'
        : hubTab === 'referrals' && !featureFlags.referralProgram
        ? 'overview'
        : hubTab;

    const milestoneNameAr: Record<string, string> = {
      Member: 'عضو',
      'Gold Chair': 'الكرسي الذهبي',
      'Crown VIP': 'كبار الشخصيات VIP',
    };
    const milestonePerkAr: Record<string, string> = {
      'member': 'حفظ الحلاق المفضل وكسب النقاط تلقائياً',
      'gold': 'تنبيهات أولوية قائمة الانتظار ومزايا العناية السريعة',
      'vip': 'أولوية مواعيد الذروة ودخول مبكر لمواعيد الأعياد',
    };
    const vipPerkAr: Record<string, string> = {
      'Priority booking slots during peak weekend hours': 'أولوية الحجز في ساعات الذروة ونهاية الأسبوع',
      'Early access to holiday calendar slots': 'حجز مبكر لمواعيد الإجازات والأعياد',
      'Complimentary hot-towel & finish upgrade': 'ترقية مجانية بالمنشفة الساخنة والعناية النهائية',
    };

    const activePromo = (settings.promoCodes || []).find((p) => p.active);

    const openPersonalEditor = () => {
      setEditName(currentMember.fullName);
      setEditPhone(currentMember.phone);
      setEditBarberId(currentMember.preferredBarberId || 'any');
      setProfileSavedNotice(null);
      setActivePanel((prev) => (prev === 'personal' ? 'none' : 'personal'));
    };

    const handleSavePersonalDetails = async (e: React.FormEvent) => {
      e.preventDefault();
      if (editName.trim().length < 2) return;
      const updated = await updateCurrentMemberProfile(currentMember.id, {
        fullName: editName,
        phone: editPhone,
        preferredBarberId: editBarberId,
      });
      if (updated) {
        onMemberChange(updated);
        setProfileSavedNotice(tr('Profile updated!', 'تم تحديث بياناتك!'));
        setTimeout(() => setProfileSavedNotice(null), 2500);
      }
    };

    return (
      <div
        data-testid="customer-member-hub"
        className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6"
      >
        {/* Top Profile Header Card (IMG_0455 style: Back chevron + Centered Avatar + Name) */}
        <section className="relative rounded-3xl card-gradient border border-slate-200/80 dark:border-white/[0.07] pt-10 pb-6 px-5 mt-5 text-center">
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              aria-label={tr('Back to Home', 'العودة للرئيسية')}
              className="absolute top-3.5 start-3.5 w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-white/[0.12] cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
          )}

          <div
            className="w-16 h-16 rounded-full mx-auto -mt-16 mb-3 flex items-center justify-center text-white border-4 border-[#f4f6fb] dark:border-[#0b101b] shadow-md"
            style={{ background: settings.accentColor || BRAND.colors.accent }}
          >
            <User className="w-7 h-7" />
          </div>

          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
            {currentMember.fullName}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center justify-center gap-x-2">
            <span className="font-semibold text-[#f06449]">{localizeTier(loyalty.tierLabel)}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {isAr ? `${loyalty.completedCuts} زيارات` : `${loyalty.completedCuts} cuts`}
            </span>
            <span aria-hidden="true">·</span>
            <span>{preferredBarberName}</span>
          </p>

          {justSignedUp && (
            <div className="mt-4 flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {tr(
                  'Account created! Your details pre-fill automatically at checkout.',
                  'تم إنشاء حسابك! ستُعبّأ بياناتك تلقائياً عند الدفع.'
                )}
              </span>
            </div>
          )}
        </section>

        {/* 3 Square Action Tiles (IMG_0455: Language / Appearance / Tier & Limits) */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
          <button
            type="button"
            onClick={toggleLang}
            className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-[#f06449]/60 py-4 px-2 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-all"
          >
            <Globe className="w-5 h-5 text-slate-800 dark:text-slate-100" />
            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'en' ? 'العربية' : 'English'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onToggleTheme?.()}
            className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-[#f06449]/60 py-4 px-2 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-all"
          >
            <Sparkles className="w-5 h-5 text-slate-800 dark:text-slate-100" />
            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isDark ? tr('Appearance', 'المظهر') : tr('Appearance', 'المظهر')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setHubTab(activeHubTab === 'rewards' ? 'overview' : 'rewards')}
            className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] hover:border-[#f06449]/60 py-4 px-2 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-all"
          >
            <SlidersHorizontal className="w-5 h-5 text-slate-800 dark:text-slate-100" />
            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tr('VIP & Stamps', 'الولاء والباقة')}
            </span>
          </button>
        </div>

        {/* Featured Promo / Booking Card (IMG_0455 middle featured banner) */}
        <section className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] p-5 flex items-center justify-between gap-4">
          <div className="space-y-2.5 min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              {nextUpcomingBooking
                ? tr(
                    `Next Cut: ${nextUpcomingBooking.date} · ${nextUpcomingBooking.time}`,
                    `موعدك القادم: ${nextUpcomingBooking.date} · ${nextUpcomingBooking.time}`
                  )
                : tr(
                    `Book & Earn ${loyaltyConfig.pointsPer1000Ngn} Loyalty Points`,
                    `احجز واكسب نقاط الولاء والأختام`
                  )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-md">
              {nextUpcomingBooking
                ? `${localizeService(nextUpcomingBooking.serviceId, nextUpcomingBooking.serviceName, '').name} · ${localizeStaff(nextUpcomingBooking.barberId, nextUpcomingBooking.barberName, '').name}`
                : tr(
                    'Complete 5 cuts to unlock Crown VIP perks & complimentary hot-towel upgrades.',
                    'أكمل 5 زيارات لفتح مزايا VIP وترقية المنشفة الساخنة المجانية.'
                  )}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-0.5">
              <button
                type="button"
                onClick={onBookNow}
                className="min-h-[40px] px-4 rounded-xl bg-[#f06449] hover:bg-[#e1553b] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <span>{tr('Book a Cut', 'احجز موعداً')}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </button>
              <button
                type="button"
                onClick={onOpenManage}
                className="text-xs font-semibold text-[#f06449] hover:underline cursor-pointer"
              >
                {tr('My Bookings', 'حجوزاتي')}
              </button>
            </div>
          </div>

          <div className="hidden sm:flex w-16 h-16 rounded-2xl bg-[#f06449]/15 text-[#f06449] items-center justify-center shrink-0">
            <Crown className="w-8 h-8" />
          </div>
        </section>

        {/* PERSONAL SECTION (IMG_0455 grouped list card) */}
        <section className="space-y-2.5">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 px-1">
            {tr('Personal', 'الشخصي')}
          </h2>

          <div className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] divide-y divide-slate-200/70 dark:divide-white/[0.06] overflow-hidden">
            {/* Row 1: Personal Details + Inline Setup Editor */}
            <div>
              <button
                type="button"
                data-testid="profile-personal-details-btn"
                onClick={openPersonalEditor}
                className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <User className="w-4.5 h-4.5 text-slate-700 dark:text-slate-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {tr('Personal Details', 'البيانات الشخصية')}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {currentMember.phone || tr('Tap to set phone & preferred barber', 'اضغط لتعديل الاسم، الجوال والحلاق المفضل')}
                    </p>
                  </div>
                </div>
                <ChevronRight
                  className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                    activePanel === 'personal' ? 'rotate-90' : 'rtl:rotate-180'
                  }`}
                />
              </button>

              {activePanel === 'personal' && (
                <form
                  onSubmit={handleSavePersonalDetails}
                  className="px-4 pb-4 pt-2 space-y-3 bg-slate-50/70 dark:bg-black/20 border-t border-slate-200/60 dark:border-white/[0.05]"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {tr('Full Name', 'الاسم الكامل')}
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0b101b] text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {tr('Phone Number', 'رقم الجوال')}
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0b101b] text-sm text-slate-900 dark:text-slate-100 tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {tr('Preferred Barber', 'الحلاق المفضل')}
                    </label>
                    <select
                      value={editBarberId}
                      onChange={(e) => setEditBarberId(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0b101b] text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="any">{tr('Any Available Barber', 'أي حلاق متاح')}</option>
                      {settings.staff.map((b) => {
                        const loc = localizeStaff(b.id, b.name, b.role);
                        return (
                          <option key={b.id} value={b.id}>
                            {loc.name} · {loc.role}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    {profileSavedNotice ? (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {profileSavedNotice}
                      </span>
                    ) : (
                      <span />
                    )}
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-xl bg-[#f06449] hover:bg-[#e1553b] text-white text-xs font-bold cursor-pointer"
                    >
                      {tr('Save Changes', 'حفظ التغييرات')}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Row 2: Manage Info & Cut Formula */}
            <div>
              <button
                type="button"
                onClick={() => setActivePanel((prev) => (prev === 'formula' ? 'none' : 'formula'))}
                className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <UserPen className="w-4.5 h-4.5 text-slate-700 dark:text-slate-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {tr('Manage Your Information & Cut Formula', 'إدارة معلوماتك ومواصفات القصة')}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {memberCutNote ? memberCutNote.formula : tr('Saved clipper guards & barber preferences', 'أرقام الماكينة وتفاصيل قصتك المحفوظة')}
                    </p>
                  </div>
                </div>
                <ChevronRight
                  className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                    activePanel === 'formula' ? 'rotate-90' : 'rtl:rotate-180'
                  }`}
                />
              </button>
              {activePanel === 'formula' && (
                <div className="px-4 pb-4 pt-2 bg-slate-50/70 dark:bg-black/20 border-t border-slate-200/60 dark:border-white/[0.05] space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <p>
                    <strong className="text-slate-900 dark:text-slate-100">{tr('Email:', 'البريد:')}</strong>{' '}
                    <span dir="ltr">{currentMember.email}</span>
                  </p>
                  <p>
                    <strong className="text-slate-900 dark:text-slate-100">{tr('Saved Cut Formula:', 'مواصفات قصتك:')}</strong>{' '}
                    {memberCutNote
                      ? memberCutNote.formula
                      : tr(
                          'After your next visit, your barber can record your exact guard numbers and line-up details here.',
                          'بعد زيارتك القادمة، يمكن لحلاقك حفظ أرقام ماكينة الحلاقة وتفاصيل التحديد هنا.'
                        )}
                  </p>
                </div>
              )}
            </div>

            {/* Row 3: Got a Promo / Gift Code? */}
            <div>
              <button
                type="button"
                onClick={() => setActivePanel((prev) => (prev === 'promo' ? 'none' : 'promo'))}
                className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Gift className="w-4.5 h-4.5 text-slate-700 dark:text-slate-200 shrink-0" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tr('Got a promo or gift code?', 'هل لديك كود خصم أو هدية؟')}
                  </p>
                </div>
                <ChevronRight
                  className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                    activePanel === 'promo' ? 'rotate-90' : 'rtl:rotate-180'
                  }`}
                />
              </button>
              {activePanel === 'promo' && (
                <div className="px-4 pb-4 pt-2 bg-slate-50/70 dark:bg-black/20 border-t border-slate-200/60 dark:border-white/[0.05] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {activePromo
                      ? tr(
                          `Active promo ${activePromo.code}: ${activePromo.discountPercent}% off (${activePromo.description})`,
                          `الكود الفعال ${activePromo.code}: خصم ${activePromo.discountPercent}%`
                        )
                      : tr('Apply promo or gift cards during booking checkout.', 'أدخل كود الخصم أو بطاقة الهدية عند الدفع.')}
                  </p>
                  {activePromo && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activePromo.code).catch(() => {});
                        setCopiedReferral('promo');
                        setTimeout(() => setCopiedReferral(null), 2000);
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-[#f06449] text-white text-xs font-bold cursor-pointer"
                    >
                      {copiedReferral === 'promo' ? tr('Copied!', 'تم النسخ!') : tr(`Copy ${activePromo.code}`, `نسخ ${activePromo.code}`)}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Row 4: Invite Friends */}
            {featureFlags.referralProgram && (
              <button
                type="button"
                onClick={() => setHubTab(activeHubTab === 'referrals' ? 'overview' : 'referrals')}
                className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <Heart className="w-4.5 h-4.5 text-slate-700 dark:text-slate-200 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {tr(`Invite Friends to ${shopName}`, `ادعُ أصدقاءك إلى ${shopName}`)}
                    </p>
                    <p className="text-xs text-[#2dd4bf] dark:text-[#2dd4bf] mt-0.5 leading-snug">
                      {tr(
                        `Invite your friends so they get ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} off and earn rewards!`,
                        `شارك رابطك ليحصل أصدقاؤك على خصم ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} وتربح رصيداً!`
                      )}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
              </button>
            )}
          </div>
        </section>

        {/* SETTINGS, SECURITY & PRIVACY + LOGOUT SECTION (IMG_0455 bottom section) */}
        <section className="space-y-2.5">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 px-1">
            {tr('Settings, Security & Privacy', 'الإعدادات والأمان والخصوصية')}
          </h2>

          <div className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] divide-y divide-slate-200/70 dark:divide-white/[0.06] overflow-hidden">
            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Bell className="w-4.5 h-4.5 text-slate-700 dark:text-slate-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {tr('Notifications & Alert Board', 'الإشعارات والتنبيهات')}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {unreadNotificationCount > 0
                        ? tr(`${unreadNotificationCount} unread alerts`, `${unreadNotificationCount} تنبيهات غير مقروءة`)
                        : tr('Booking reminders & shop updates', 'تذكيرات المواعيد وتحديثات الصالون')}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180 shrink-0" />
              </button>
            )}

            <div>
              <button
                type="button"
                onClick={() => setActivePanel((prev) => (prev === 'security' ? 'none' : 'security'))}
                className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Shield className="w-4.5 h-4.5 text-slate-700 dark:text-slate-200 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {tr('Security & Privacy', 'الأمان والخصوصية')}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {tr('Account email protection & Riyadh booking privacy', 'حماية الحساب وخصوصية بيانات الحجز')}
                    </p>
                  </div>
                </div>
                <ChevronRight
                  className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                    activePanel === 'security' ? 'rotate-90' : 'rtl:rotate-180'
                  }`}
                />
              </button>
              {activePanel === 'security' && (
                <div className="px-4 pb-4 pt-2 bg-slate-50/70 dark:bg-black/20 border-t border-slate-200/60 dark:border-white/[0.05] text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                  <p>
                    {tr(
                      'Signed in securely as:',
                      'تم تسجيل الدخول بأمان عبر:'
                    )}{' '}
                    <span dir="ltr" className="font-semibold text-slate-900 dark:text-slate-100">{currentMember.email}</span>
                  </p>
                  <p>
                    {tr(
                      'Your contact details and cut formulas are only shared with your assigned Smartcuts Riyadh barber for appointment reminders and check-in.',
                      'تُستخدم بياناتك وتفاصيل قصتك فقط لإدارة مواعيدك وتذكيراتك داخل فروعنا في الرياض.'
                    )}
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-start text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <LogOut className="w-4.5 h-4.5 rtl:rotate-180 shrink-0" />
                <span className="text-sm font-bold">{tr('Sign Out', 'تسجيل الخروج')}</span>
              </div>
              <ChevronRight className="w-4 h-4 opacity-60 rtl:rotate-180 shrink-0" />
            </button>
          </div>
        </section>

        {/* Member Loyalty Tier Progress & Rewards / Referrals Tabs */}
        <section className="space-y-4">
          <div
            role="tablist"
            aria-label={tr('Member hub sections', 'أقسام حساب العضو')}
            data-testid="member-hub-tabs"
            className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-[#141a29] border border-slate-200/70 dark:border-white/[0.07]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeHubTab === 'overview'}
              onClick={() => setHubTab('overview')}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                activeHubTab === 'overview'
                  ? 'bg-[#f06449] text-white font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tr('VIP Tier', 'مستوى VIP')}
            </button>
            {featureFlags.loyaltyPoints && (
              <button
                type="button"
                role="tab"
                aria-selected={activeHubTab === 'rewards'}
                onClick={() => setHubTab('rewards')}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                  activeHubTab === 'rewards'
                    ? 'bg-[#f06449] text-white font-bold shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tr('Rewards & Stamps', 'المكافآت والأختام')}
              </button>
            )}
            {featureFlags.referralProgram && (
              <button
                type="button"
                role="tab"
                aria-selected={activeHubTab === 'referrals'}
                onClick={() => setHubTab('referrals')}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                  activeHubTab === 'referrals'
                    ? 'bg-[#f06449] text-white font-bold shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tr('Refer & Earn', 'ادعُ واربح')}
              </button>
            )}
          </div>

          {activeHubTab === 'overview' && (
            <div
              data-testid="loyalty-tier-card"
              className="rounded-2xl card-gradient border border-amber-500/30 dark:border-amber-500/20 p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Crown className="w-4.5 h-4.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                        {tr('Loyalty Tier', 'مستوى العضوية')} ·{' '}
                        <span className="text-[#f06449]">{localizeTier(tierProgress.currentTier)}</span>
                      </h3>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {tierProgress.isVip ? (
                        tr(
                          'Crown VIP Status Unlocked — All exclusive perks active on your account',
                          'تم تفعيل مستوى كبار الشخصيات VIP — جميع المزايا الحصرية مفعّلة في حسابك'
                        )
                      ) : (
                        <>
                          <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {isAr
                              ? `متبقي ${tierProgress.cutsToVip} زيارات`
                              : `${tierProgress.cutsToVip} more ${tierProgress.cutsToVip === 1 ? 'haircut' : 'haircuts'}`}
                          </span>{' '}
                          {tr('needed to reach', 'للوصول إلى')}{' '}
                          <span className="font-semibold text-amber-600 dark:text-amber-300">
                            {localizeTier('Crown VIP')}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="text-start sm:text-end shrink-0 tabular-nums">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {tierProgress.completedCuts} / {tierProgress.vipThreshold} {tr('haircuts', 'زيارات')}
                  </span>
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    {tierProgress.progressPercent}% {tr('to VIP', 'نحو VIP')}
                  </p>
                </div>
              </div>

              <div
                role="progressbar"
                aria-label={tr('Loyalty tier progress toward Crown VIP', 'تقدم العضوية نحو مستوى VIP')}
                aria-valuenow={tierProgress.completedCuts}
                aria-valuemin={0}
                aria-valuemax={tierProgress.vipThreshold}
                className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#f06449] to-amber-400 transition-all duration-500"
                  style={{ width: `${Math.max(tierProgress.progressPercent, tierProgress.completedCuts > 0 ? 8 : 0)}%` }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {tierProgress.milestones.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl px-3 py-2 border text-xs flex items-start justify-between gap-2 ${
                      m.unlocked
                        ? 'bg-white/80 dark:bg-white/[0.05] border-amber-500/40 text-slate-900 dark:text-slate-100'
                        : 'bg-slate-100/70 dark:bg-black/20 border-slate-200/70 dark:border-white/[0.06] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold flex items-center gap-1.5">
                        {m.unlocked ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className="truncate">{isAr ? milestoneNameAr[m.name] || m.name : m.name}</span>
                      </p>
                      <p className="text-[11px] opacity-85 mt-0.5 leading-snug">
                        {isAr ? milestonePerkAr[m.id] || m.perkSummary : m.perkSummary}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold shrink-0 tabular-nums">
                      {m.minCuts} {tr('cuts', 'زيارات')}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-1 space-y-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>{tr('Exclusive VIP Perks', 'مزايا VIP الحصرية')}</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {tierProgress.exclusiveVipPerks.map((perk) => (
                    <div
                      key={perk}
                      className="rounded-xl px-3 py-2 border border-slate-200/80 dark:border-white/[0.06] bg-white/60 dark:bg-black/20 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2"
                    >
                      <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span className="leading-snug">{isAr ? vipPerkAr[perk] || perk : perk}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeHubTab === 'rewards' && featureFlags.loyaltyPoints && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-[#f06449] shrink-0" />
                      <span>{tr('Loyalty Points', 'نقاط الولاء')}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {tr(
                        `${loyaltyConfig.minRedeemPoints} pts = ${BRAND.currencySymbol}${Math.round((loyaltyConfig.minRedeemPoints * loyaltyConfig.nairaPer100Points) / 100).toLocaleString()} off`,
                        `${loyaltyConfig.minRedeemPoints} نقطة = خصم ${BRAND.currencySymbol}${Math.round((loyaltyConfig.minRedeemPoints * loyaltyConfig.nairaPer100Points) / 100).toLocaleString()}`
                      )}
                    </p>
                  </div>
                  <div className="text-end tabular-nums shrink-0">
                    <p className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 leading-none">
                      {loyalty.availablePoints.toLocaleString()} {tr('pts', 'نقطة')}
                    </p>
                    <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 mt-1">
                      {tr(
                        `Worth ${BRAND.currencySymbol}${loyalty.pointsWorthNgn.toLocaleString()} off`,
                        `بقيمة خصم ${BRAND.currencySymbol}${loyalty.pointsWorthNgn.toLocaleString()}`
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#f06449] shrink-0" />
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {tr('Loyalty Stamp Card', 'بطاقة الأختام الرقمية')}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {loyalty.stampsInCycle} / 5
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5].map((slot) => {
                    const filled = slot <= loyalty.stampsInCycle;
                    return (
                      <div
                        key={slot}
                        className={`h-11 rounded-xl border flex items-center justify-center text-xs font-bold tabular-nums ${
                          filled
                            ? 'text-white border-transparent bg-[#f06449]'
                            : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/25 text-slate-400'
                        }`}
                      >
                        {filled ? <Check className="w-4 h-4" /> : slot}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeHubTab === 'referrals' && featureFlags.referralProgram && (
            <div className="rounded-2xl card-gradient border border-slate-200/80 dark:border-white/[0.07] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Gift className="w-4 h-4 text-[#f06449] shrink-0" />
                    <span>
                      {tr(
                        `Give ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()}, Earn ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} Credit`,
                        `امنح صديقك ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} واحصل على ${BRAND.currencySymbol}${loyaltyConfig.referralRewardNgn.toLocaleString()} رصيد`
                      )}
                    </span>
                  </p>
                </div>
                <div className="text-end tabular-nums shrink-0">
                  <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                    {BRAND.currencySymbol}
                    {loyalty.availableReferralCredits.toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-black/25 border border-slate-200/70 dark:border-white/[0.08]">
                <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  aria-label={tr('Your unique referral link', 'رابط الإحالة الخاص بك')}
                  value={loyalty.referralLink}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 bg-transparent text-xs font-mono text-slate-700 dark:text-slate-300 focus:outline-none truncate"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCopyReferralLink}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-white/[0.08] text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedReferral === 'link' ? tr('Copied', 'تم النسخ') : tr('Copy Link', 'نسخ الرابط')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyReferralCode}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-white/[0.08] text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span dir="ltr">{copiedReferral === 'code' ? tr('Copied', 'تم النسخ') : loyalty.referralCode}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareReferral}
                  className="min-h-[40px] px-3 rounded-xl text-xs font-bold text-white bg-[#f06449] hover:bg-[#e1553b] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{tr('Share', 'مشاركة')}</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-8 lg:py-12">
      {/* Mobile Viewport Wrapper (horizontal 2-page slider) -> Desktop 12-col split */}
      <div
        dir={!isDesktop ? 'ltr' : dir}
        className={`overflow-hidden lg:overflow-visible ${
          !isDesktop && mobileSlide === 0 ? 'h-[calc(100dvh-11.5rem)] min-h-[440px]' : ''
        }`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="flex items-start lg:grid lg:grid-cols-12 lg:gap-8 lg:items-stretch transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={
            !isDesktop
              ? { transform: `translateX(-${mobileSlide * 100}%)` }
              : undefined
          }
        >
          {/* Slide 1 (Mobile) / Left Column (Desktop): Smartcuts Barbershop Riyadh Interior Showcase */}
          <aside
            dir={dir}
            className="w-full shrink-0 lg:w-auto lg:shrink lg:col-span-5 relative rounded-3xl overflow-hidden border border-stone-200/80 dark:border-stone-800/80 h-[calc(100dvh-11.5rem)] min-h-[440px] lg:h-auto lg:min-h-[600px] bg-stone-900 flex flex-col justify-between shadow-sm"
          >
            {!portraitFailed ? (
              <img
                src={SHOP_INTERIOR_IMAGE}
                alt={tr(
                  'Interior grooming stations and barber chairs at Smartcuts Barbershop in Ghirnatah, Riyadh',
                  'داخل حلاق قصات الشعر الأنيقة في حي غرناطة بالرياض'
                )}
                referrerPolicy="no-referrer"
                onError={() => setPortraitFailed(true)}
                className="absolute inset-0 w-full h-full object-cover object-bottom scale-[1.08]"
              />
            ) : (
              <div
                className="absolute inset-0 w-full h-full flex items-center justify-center bg-gradient-to-br from-stone-900 via-stone-800 to-amber-950"
                aria-hidden="true"
              >
                <Scissors className="w-16 h-16 text-amber-500/40" />
              </div>
            )}

            {/* Measured contrast scrim for 4.5:1 text legibility */}
            <div
              className="absolute inset-0 bg-gradient-to-t from-stone-950/95 via-stone-950/55 to-stone-950/35 pointer-events-none"
              aria-hidden="true"
            />

            {/* Top Brand Emblem */}
            <div className="relative z-10 p-5 sm:p-8 flex items-center gap-3">
              {!logoFailed ? (
                <img
                  src={logoImg}
                  alt={shopName}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-11 h-11 rounded-xl object-cover border border-amber-400/30 shadow-md shrink-0"
                />
              ) : (
                <span
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                  style={{ background: settings.accentColor || BRAND.colors.accent }}
                >
                  <Scissors className="w-5 h-5" />
                </span>
              )}
              <div>
                <p className="font-display text-lg font-bold tracking-tight text-white">
                  {shopName}
                </p>
                <p className="text-xs text-stone-300">
                  {tr('Ghirnatah · Riyadh · 4.6 ★ (563)', 'غرناطة · الرياض · 4.6 ★ (563 تقييم)')}
                </p>
              </div>
            </div>

            {/* Bottom Brand Story + Mobile Slide CTA */}
            <div className="relative z-10 p-5 sm:p-8">
              <h2 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-white text-balance leading-tight">
                {shopTagline}
              </h2>
              <p className="mt-3 text-sm text-stone-200 leading-relaxed max-w-md">
                {tr(
                  'Reserve your barber, manage appointments, and receive automated reminders in seconds.',
                  'احجز حلاقك المفضل، أدر مواعيدك، واستلم تذكيراتك الآلية خلال ثوانٍ.'
                )}
              </p>
              <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-300">
                <span>{shopAddress}</span>
                <span aria-hidden="true">·</span>
                <span dir="ltr">{shopPlusCode}</span>
                <span aria-hidden="true">·</span>
                <span>{shopHoursSummary}</span>
                <span aria-hidden="true">·</span>
                <span dir="ltr">{BRAND.phone}</span>
              </div>

              <button
                type="button"
                onClick={() => setMobileSlide(1)}
                className="mt-5 w-full min-h-[48px] px-6 rounded-full text-sm font-semibold text-stone-950 bg-white hover:bg-stone-100 flex items-center justify-center gap-2 lg:hidden cursor-pointer shadow-md transition-colors"
              >
                <span>{tr('Continue to Sign In', 'المتابعة لتسجيل الدخول')}</span>
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </div>
          </aside>

          {/* Slide 2 (Mobile) / Right Column (Desktop): Clean Login or Sign Up Interface */}
          <section
            dir={dir}
            className="w-full shrink-0 lg:w-auto lg:shrink lg:col-span-7 rounded-3xl bg-white dark:bg-stone-900/95 border border-stone-200/80 dark:border-stone-800/80 p-4 sm:p-10 lg:p-12 min-h-[440px] lg:min-h-0 flex flex-col justify-center shadow-xs"
          >
            {step === 'email' ? (
              /* STEP 1: Clean Email-First Entry */
              <div className="max-w-md w-full mx-auto">
                <button
                  type="button"
                  onClick={() => setMobileSlide(0)}
                  className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 min-h-[36px] -ms-1 px-1 lg:hidden cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                  <span>{tr('Back', 'رجوع')}</span>
                </button>
                <div className="text-center mb-6 sm:mb-8">
                  <div className="inline-flex items-center justify-center mb-4 sm:mb-5">
                    {!logoFailed ? (
                      <img
                        src={logoImg}
                        alt={shopName}
                        referrerPolicy="no-referrer"
                        onError={() => setLogoFailed(true)}
                        className="w-12 h-12 rounded-2xl object-cover border border-amber-500/30 shadow-sm"
                      />
                    ) : (
                      <span
                        className="w-12 h-12 rounded-2xl flex items-center justify-center text-white"
                        style={{ background: settings.accentColor || BRAND.colors.accent }}
                      >
                        <Scissors className="w-5 h-5" />
                      </span>
                    )}
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-stone-950 dark:text-stone-50">
                    {tr('Login or sign up', 'تسجيل الدخول أو إنشاء حساب')}
                  </h1>
                  <p className="mt-2 text-sm text-stone-500 dark:text-stone-400">
                    {tr(
                      'Sign in or create an account to book your next session.',
                      'سجّل دخولك أو أنشئ حساباً جديداً لحجز جلستك القادمة في الرياض.'
                    )}
                  </p>
                </div>

                {featureFlags.referralProgram && pendingReferralCode && (
                  <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
                    <Gift className="w-4 h-4 mt-0.5 text-amber-600 shrink-0" />
                    <span>
                      {tr('Friend invite active', 'دعوة صديق مفعّلة')} (<strong className="font-mono" dir="ltr">{pendingReferralCode}</strong>):{' '}
                      {tr(
                        `sign up or sign in to apply ${BRAND.currencySymbol}${(loyaltyConfig?.referralRewardNgn ?? 25).toLocaleString()} off your booking!`,
                        `سجّل دخولك أو أنشئ حساباً للحصول على خصم ${BRAND.currencySymbol}${(loyaltyConfig?.referralRewardNgn ?? 25).toLocaleString()} على حجزك!`
                      )}
                    </span>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-300"
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleEmailContinue} className="space-y-4" noValidate>
                  <div>
                    <label htmlFor="landing-email" className="sr-only">
                      {tr('Email address', 'البريد الإلكتروني')}
                    </label>
                    <div className="relative">
                      <Mail
                        className="w-4 h-4 text-stone-400 dark:text-stone-500 absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="landing-email"
                        type="email"
                        dir="ltr"
                        autoComplete="email"
                        placeholder="name@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full min-h-[50px] ps-11 pe-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-base text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 focus-visible:border-amber-500 transition-shadow"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[50px] px-6 rounded-full text-sm font-semibold text-white bg-stone-950 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 transition-colors cursor-pointer"
                  >
                    {tr('Get started', 'ابدأ الآن')}
                  </button>
                </form>

                <div className="my-6 flex items-center gap-3">
                  <div className="h-px flex-1 bg-stone-200/80 dark:bg-stone-800" />
                  <span className="text-xs text-stone-400 dark:text-stone-500">{tr('or', 'أو')}</span>
                  <div className="h-px flex-1 bg-stone-200/80 dark:bg-stone-800" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleContinue}
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] px-5 rounded-full border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 hover:bg-stone-50 dark:hover:bg-stone-900 text-sm font-medium text-stone-800 dark:text-stone-200 flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.77 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.91 6.16-4.91z"
                    />
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                  </svg>
                  <span>{tr('Continue with Google', 'المتابعة باستخدام Google')}</span>
                </button>

                <div className="mt-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/80 text-center">
                  <button
                    type="button"
                    data-testid="tester-passcode-entry-btn"
                    onClick={() => {
                      setErrorMsg(null);
                      setTesterCodeInput('');
                      setShowPassword(false);
                      setStep('tester');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-stone-400 hover:text-amber-700 dark:hover:text-amber-400 min-h-[36px] px-3 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800/70 transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{tr('Client / Tester Passcode Access', 'دخول برمز المعاينة للعملاء')}</span>
                  </button>
                </div>
              </div>
            ) : (
              /* STEP 2: Progressive Customer Sign In / Sign Up OR Owner Verification OR Tester Passcode */
              <div className="max-w-md w-full mx-auto">
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setErrorMsg(null);
                    setShowPassword(false);
                  }}
                  className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-100 min-h-[40px] -ms-1 px-1 rounded-lg cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                  <span>{tr('Back', 'رجوع')}</span>
                </button>

                <div className="flex items-center gap-2.5">
                  {(step === 'owner' || step === 'tester') && (
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{ background: settings.accentColor || BRAND.colors.accent }}
                    >
                      {step === 'tester' ? <KeyRound className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    </span>
                  )}
                  <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-stone-950 dark:text-stone-50">
                    {step === 'tester'
                      ? tr('Client & Tester Preview', 'معاينة الإدارة للعملاء')
                      : step === 'owner'
                      ? tr('Owner Verification', 'تحقق دخول المالك')
                      : step === 'signin'
                      ? tr('Welcome back', 'أهلاً بعودتك')
                      : tr('Finish creating your account', 'أكمل إنشاء حسابك')}
                  </h1>
                </div>

                {step === 'tester' ? (
                  <p className="mt-2 text-sm text-stone-500 dark:text-stone-400">
                    {tr(
                      'Enter the access passcode shared by the shop owner. No owner email or password required.',
                      'أدخل رمز المعاينة الذي شاركه معك مالك الصالون بدون الحاجة لبريد أو كلمة مرور المالك.'
                    )}
                  </p>
                ) : (
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-sm text-stone-500 dark:text-stone-400">
                    <span dir="ltr" className="truncate">{email}</span>
                    {step !== 'owner' && (
                      <button
                        type="button"
                        onClick={() => {
                          setStep(step === 'signin' ? 'signup' : 'signin');
                          setErrorMsg(null);
                        }}
                        className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {step === 'signin'
                          ? tr('New here? Sign up', 'عضو جديد؟ سجل الآن')
                          : tr('Already a member? Sign in', 'لديك حساب؟ سجل الدخول')}
                      </button>
                    )}
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-300"
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4" noValidate>
                  {step === 'tester' ? (
                    <div>
                      <label
                        htmlFor="tester-passcode-input"
                        className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
                      >
                        {tr('Client / Tester Passcode', 'رمز المعاينة للعملاء')}
                      </label>
                      <div className="relative">
                        <input
                          id="tester-passcode-input"
                          data-testid="tester-passcode-input"
                          type={showPassword ? 'text' : 'password'}
                          dir="ltr"
                          autoComplete="one-time-code"
                          placeholder="SC-XXXX-XXXX"
                          value={testerCodeInput}
                          onChange={(e) => setTesterCodeInput(e.target.value)}
                          className="w-full min-h-[48px] ps-4 pe-12 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-base sm:text-sm tracking-wider text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={
                            showPassword
                              ? tr('Hide passcode', 'إخفاء رمز المعاينة')
                              : tr('Show passcode', 'إظهار رمز المعاينة')
                          }
                          className="absolute end-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {step === 'signup' && (
                        <>
                          <div>
                            <label
                              htmlFor="profile-name"
                              className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
                            >
                              {tr('Full Name', 'الاسم الكامل')}
                            </label>
                            <input
                              id="profile-name"
                              type="text"
                              autoComplete="name"
                              placeholder={tr('e.g. Abdullah Al-Rashid', 'مثال: عبدالله الراشد')}
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              className="w-full min-h-[48px] px-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="profile-phone"
                              className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
                            >
                              {tr(
                                'Phone Number (for WhatsApp/SMS reminders)',
                                'رقم الجوال (لتذكيرات المواعيد عبر واتساب / SMS)'
                              )}
                            </label>
                            <input
                              id="profile-phone"
                              type="tel"
                              dir="ltr"
                              autoComplete="tel"
                              placeholder="+966 55 000 0000"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              className="w-full min-h-[48px] px-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 tabular-nums"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="profile-barber"
                              className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
                            >
                              {tr('Preferred Barber', 'الحلاق المفضل')}
                            </label>
                            <select
                              id="profile-barber"
                              value={preferredBarberId}
                              onChange={(e) => setPreferredBarberId(e.target.value)}
                              className="w-full min-h-[48px] px-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
                            >
                              <option value="any">
                                {tr('Any Available Barber (Fastest)', 'أي حلاق متاح (الأسرع)')}
                              </option>
                              {settings.staff.map((barber) => {
                                const loc = localizeStaff(barber.id, barber.name, barber.role);
                                return (
                                  <option key={barber.id} value={barber.id}>
                                    {loc.name} · {loc.role}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                        </>
                      )}

                      <div>
                        <label
                          htmlFor="profile-password"
                          className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
                        >
                          {tr('Password', 'كلمة المرور')}
                        </label>
                        <div className="relative">
                          <input
                            id="profile-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete={step === 'signup' ? 'new-password' : 'current-password'}
                            placeholder={
                              step === 'owner'
                                ? tr('Enter owner password', 'أدخل كلمة مرور المالك')
                                : tr('At least 6 characters', '6 أحرف على الأقل')
                            }
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full min-h-[48px] ps-4 pe-12 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={
                              showPassword
                                ? tr('Hide password', 'إخفاء كلمة المرور')
                                : tr('Show password', 'إظهار كلمة المرور')
                            }
                            className="absolute end-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {step === 'owner' && (
                        <div>
                          <label
                            htmlFor="owner-pin-step"
                            className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
                          >
                            {tr('Security PIN', 'رمز الحماية (PIN)')}
                          </label>
                          <input
                            id="owner-pin-step"
                            type="password"
                            dir="ltr"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            placeholder={tr('Enter your PIN', 'أدخل رمز PIN')}
                            value={ownerPinInput}
                            onChange={(e) => setOwnerPinInput(e.target.value)}
                            className="w-full min-h-[48px] px-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-base sm:text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 tabular-nums"
                          />
                        </div>
                      )}
                    </>
                  )}

                  <button
                    type="submit"
                    data-testid={step === 'tester' ? 'tester-passcode-submit-btn' : undefined}
                    disabled={isSubmitting}
                    className="w-full min-h-[50px] px-6 rounded-full text-sm font-semibold text-white bg-stone-950 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <span>
                      {isSubmitting
                        ? tr('Verifying...', 'جاري التحقق...')
                        : step === 'tester'
                        ? tr('Enter Admin Preview', 'دخول معاينة الإدارة')
                        : step === 'owner'
                        ? tr('Open Owner Dashboard', 'فتح لوحة تحكم المالك')
                        : step === 'signin'
                        ? tr('Sign in & continue', 'تسجيل الدخول والمتابعة')
                        : tr('Create account & book', 'إنشاء الحساب والحجز')}
                    </span>
                    <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                  </button>
                </form>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Mobile Slide Indicator (hidden on desktop) */}
      {!currentMember && step === 'email' && (
        <div
          className="mt-3 grid grid-cols-2 gap-2 lg:hidden"
          role="tablist"
          aria-label={tr('Welcome and sign in pages', 'صفحتا الترحيب وتسجيل الدخول')}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileSlide === 0}
            onClick={() => setMobileSlide(0)}
            className="py-1.5 flex flex-col items-center gap-1 cursor-pointer"
          >
            <span
              className={`h-1 w-full rounded-full transition-colors ${
                mobileSlide === 0
                  ? 'bg-stone-900 dark:bg-amber-500'
                  : 'bg-stone-200 dark:bg-stone-800'
              }`}
            />
            <span
              className={`text-xs ${
                mobileSlide === 0
                  ? 'font-semibold text-stone-900 dark:text-stone-100'
                  : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              {tr('Welcome', 'مرحباً بك')}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileSlide === 1}
            onClick={() => setMobileSlide(1)}
            className="py-1.5 flex flex-col items-center gap-1 cursor-pointer"
          >
            <span
              className={`h-1 w-full rounded-full transition-colors ${
                mobileSlide === 1
                  ? 'bg-stone-900 dark:bg-amber-500'
                  : 'bg-stone-200 dark:bg-stone-800'
              }`}
            />
            <span
              className={`text-xs ${
                mobileSlide === 1
                  ? 'font-semibold text-stone-900 dark:text-stone-100'
                  : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              {tr('Sign In', 'تسجيل الدخول')}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
