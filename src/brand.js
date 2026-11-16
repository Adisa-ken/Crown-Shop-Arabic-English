// Single brand configuration file for Smartcuts Barbershop (Riyadh, Saudi Arabia).
// Swap values here to rebrand for any new client in seconds.
export const BRAND = {
  businessName: "Smartcuts Barbershop",
  businessNameAr: "حلاق قصات الشعر الأنيقة",
  tagline: "Precision cuts, hot towel shaves, and modern grooming in Riyadh.",
  taglineAr: "قصات دقيقة، حلاقة بالمنشفة الساخنة، وعناية رجالية حديثة في الرياض.",
  address: "2761 Abi Jafar Al Mansour St, Ghirnatah, Riyadh 14232, Saudi Arabia",
  addressAr: "2761 شارع أبي جعفر المنصور، غرناطة، الرياض 14232، المملكة العربية السعودية",
  plusCode: "QPVX+J5 Ghirnatah, Riyadh Saudi Arabia",
  plusCodeAr: "QPVX+J5 غرناطة، الرياض المملكة العربية السعودية",
  phone: "+966 58 284 0145",
  social: {
    instagramUrl: "https://www.instagram.com/smartcuts.riyadh",
    tiktokUrl: "https://www.tiktok.com/@smartcuts.riyadh",
    googleBusinessUrl:
      "https://maps.google.com/?q=2761+Abi+Jafar+Al+Mansour+St,+Ghirnatah,+Riyadh+14232,+Saudi+Arabia",
    websiteUrl: "https://www.fresha.com",
    whatsappNumber: "+966582840145",
    phoneNumber: "+966 58 284 0145",
  },
  currency: "SAR",
  currencySymbol: "SAR ",
  depositPercentage: 25,
  allowPayOnArrival: false,
  homeService: {
    enabled: true,
    fee: 60,
    zones: "Ghirnatah, Al Hamra, Al Shuhada, Al Olaya & Al Malqa, Riyadh",
    zonesAr: "غرناطة، الحمراء، الشهداء، العليا والملقا — الرياض",
  },
  // Owner login credentials (demo defaults — update before production launch)
  ownerPin: "1234",
  ownerEmail: "kadisa2030@gmail.com",
  ownerPassword: "adisa123",
  // Replace with your live Paystack public key
  paystackPublicKey: "pk_test_replace_with_owner_paystack_key",
  colors: {
    accent: "linear-gradient(135deg, #f59e0b 0%, #b45309 100%)",
    accentSolid: "#d97706",
    background: "#f8f9fa",
    surface: "#ffffff",
    text: "#18181b",
  },
  services: [
    {
      id: "svc-fade",
      name: "Precision Skin Fade",
      description: "Clean foil razor blend, tailored top trim, and conditioning wash.",
      price: 65,
      vipPrice: 110,
      durationMinutes: 30,
      imageUrl: "",
    },
    {
      id: "svc-cut-beard",
      name: "Haircut & Beard Combo",
      description: "Signature haircut plus sharp hot-towel beard sculpt & line-up.",
      price: 95,
      vipPrice: 150,
      durationMinutes: 45,
      imageUrl: "",
    },
    {
      id: "svc-beard",
      name: "Beard Sculpt & Hot Towel",
      description: "Steam towel, conditioning beard oil, and crisp straight-razor line-up.",
      price: 45,
      vipPrice: 75,
      durationMinutes: 25,
      imageUrl: "",
    },
    {
      id: "svc-kids",
      name: "Junior Gentlemen Cut (Under 12)",
      description: "Clean, patient scissor & clipper trim with gentle finish.",
      price: 50,
      vipPrice: 80,
      durationMinutes: 30,
      imageUrl: "",
    },
    {
      id: "svc-vip",
      name: "Full Royal Grooming Session",
      description: "Haircut, razor beard shave, scalp massage, charcoal mask & facial scrub.",
      price: 160,
      vipPrice: 220,
      durationMinutes: 60,
      imageUrl: "",
    },
    {
      id: "svc-vip-executive",
      name: "VIP Executive Suite (Private Lounge)",
      description: "Private chair treatment with Arabic coffee, essential oil steam, facial, & priority styling.",
      price: 200,
      vipPrice: 200,
      durationMinutes: 75,
      isVipOnly: true,
      imageUrl: "",
    },
  ],
  addOns: [
    {
      id: "addon-beard-trim",
      name: "Beard Trim & Line-Up",
      description: "Sharp moustache trim and crisp straight-razor cheek edges",
      price: 25,
      durationMinutes: 15,
    },
    {
      id: "addon-hot-towel",
      name: "Hot Towel & Beard Oil",
      description: "Aromatherapy steam towel with soothing argan beard oil",
      price: 20,
      durationMinutes: 10,
    },
    {
      id: "addon-black-mask",
      name: "Black Charcoal Peel Mask",
      description: "Deep pore detox and blackhead removal",
      price: 30,
      durationMinutes: 15,
    },
    {
      id: "addon-hair-dye",
      name: "Express Hair & Beard Tint",
      description: "Clean semi-permanent black or natural dark brown enhancement",
      price: 35,
      durationMinutes: 20,
    },
    {
      id: "addon-lineup",
      name: "Razor Edge-Up Refresh",
      description: "Quick crisp hairline and neck taper cleanup",
      price: 15,
      durationMinutes: 10,
    },
  ],
  staff: [
    {
      id: "barber-tunde",
      name: "Fahad Al-Qahtani",
      role: "Master Barber",
      specialty: "Skin fades & razor work",
      imageUrl: "",
    },
    {
      id: "barber-chidi",
      name: "Bilal Ahmed",
      role: "Senior Stylist",
      specialty: "Beard sculpting & texture",
      imageUrl: "",
    },
    {
      id: "barber-malik",
      name: "Usman Raza",
      role: "Barber",
      specialty: "Precision fades & classic cuts",
      imageUrl: "",
    },
  ],
  openingHours: {
    start: "10:00",
    end: "23:30",
    slotIntervalMinutes: 30,
  },
  // Days of week closed: empty = open 7 days a week (10:00 AM - 11:30 PM)
  closedDays: [],
  // Optional date-specific holiday closures: [{ id, date: 'YYYY-MM-DD', name, recurringYearly }]
  holidayDates: [],
  // Optional feature toggles (owner can pause/activate any module at any time in Owner Dashboard -> Features)
  features: {
    vipPricing: true,
    homeService: true,
    serviceAddOns: true,
    lookbookGallery: true,
    loyaltyPoints: true,
    referralProgram: true,
    promoCodes: true,
    giftCards: true,
    liveChairQueue: true,
    barberChat: true,
    barberTipping: true,
    postCutReviews: true,
    calendarAndCycle: true,
    whatsappCloudReminders: false,
  },
  loyalty: {
    pointsPer1000Ngn: 100, // 10 points per 100 SAR spent
    nairaPer100Points: 10, // 100 points = SAR 10 discount
    minRedeemPoints: 100,
    referralRewardNgn: 25, // SAR 25 off for referred friend + SAR 25 credit for referrer
  },
  reminders: {
    channel: "In-App & Email",
    minutesBefore: [1440, 120, 30], // 24 hours, 2 hours & 30 minutes before appointment
    timezone: "Asia/Riyadh",
    provider: "hybrid",
    ownerAlertEmail: "kadisa2030@gmail.com",
    sendEmailToCustomer: true,
    sendWhatsappToCustomer: false,
    whatsappTemplateName: "appointment_reminder",
    autoSendOnBooking: true,
    templates: {
      before30m:
        "Hi {name}, your {service} with {barber} at {shop} starts at {time} (in 30 mins). Code: {code}",
      before24h:
        "Reminder: {name}, you are booked for {service} with {barber} tomorrow at {time}. Code: {code}",
      before2h:
        "See you soon {name}! Your {service} with {barber} starts in 2 hours ({time}). Code: {code}",
      thankYou:
        "Thanks for visiting {shop}, {name}! Loved your cut? Tap Manage Booking to leave a quick star review or book your next cut.",
    },
  },
  faqs: [
    {
      id: "faq-1",
      question: "Do I need an account to book a cut?",
      answer: "No. You can book as a guest in seconds or sign in as a member to save your appointments, loyalty points, and referral link.",
      active: true,
    },
    {
      id: "faq-2",
      question: "How much is the booking deposit and what if I cancel?",
      answer: "Bookings can be confirmed with an upfront deposit or pay-on-arrival depending on shop policy. Cancelled deposits requested in time are processed back within 3 to 5 business days.",
      active: true,
    },
    {
      id: "faq-3",
      question: "What are Smartcuts Barbershop's Riyadh opening hours?",
      answer: "We are open daily in Ghirnatah, Riyadh (2761 Abi Jafar Al Mansour St) from 10:00 AM to 11:30 PM.",
      active: true,
    },
    {
      id: "faq-4",
      question: "How do loyalty points and friend referrals work?",
      answer: "Earn loyalty points automatically when your appointment is completed, and share your referral link so friends get SAR 25 off while you earn referral credits.",
      active: true,
    },
  ],
};
