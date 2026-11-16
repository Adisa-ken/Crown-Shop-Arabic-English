const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();

const DEFAULT_SHOP_NAME = 'Crown & Blade';
const DEFAULT_TIMEZONE = 'Africa/Lagos';

/**
 * Retries an async operation once after a brief delay before throwing/returning error.
 */
async function withRetryOnce(operation) {
  try {
    const result = await operation();
    return { ok: true, retried: false, result };
  } catch (firstErr) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    try {
      const retryResult = await operation();
      return { ok: true, retried: true, result: retryResult };
    } catch (secondErr) {
      return {
        ok: false,
        retried: true,
        error: secondErr instanceof Error ? secondErr.message : String(secondErr),
      };
    }
  }
}

/**
 * Computes the UTC epoch milliseconds of a local YYYY-MM-DD HH:MM string in a target IANA timezone.
 */
function zonedDateTimeToUtcMs(dateStr, timeStr, timeZone = DEFAULT_TIMEZONE) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const [hh, mm] = String(timeStr).split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return null;

  const naiveUtc = Date.UTC(y, m - 1, d, hh, mm, 0);
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = dtf.formatToParts(new Date(naiveUtc));
    const map = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = Number(p.value);
    }
    const tzWallAsUtc = Date.UTC(
      map.year,
      map.month - 1,
      map.day,
      map.hour === 24 ? 0 : map.hour,
      map.minute,
      map.second
    );
    const offsetMs = tzWallAsUtc - naiveUtc;
    return naiveUtc - offsetMs;
  } catch {
    // Fallback UTC+1 (Africa/Lagos)
    return naiveUtc - 60 * 60 * 1000;
  }
}

function renderTemplate(template, booking, shopName) {
  return String(template || '')
    .replace(/\{name\}/g, booking.customerName || 'Valued Client')
    .replace(/\{service\}/g, booking.serviceName || 'Appointment')
    .replace(/\{barber\}/g, booking.barberName || 'Your Barber')
    .replace(/\{time\}/g, booking.time || '')
    .replace(/\{date\}/g, booking.date || '')
    .replace(/\{code\}/g, booking.code || '')
    .replace(/\{shop\}/g, shopName || DEFAULT_SHOP_NAME);
}

async function writeNotificationLog(entry) {
  const id = `nlog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  try {
    await db
      .collection('notificationLogs')
      .doc(id)
      .set({
        id,
        ...entry,
        createdAt: new Date().toISOString(),
      });
  } catch (err) {
    console.error('Failed to write notification log:', err);
  }
}

async function sendEmailViaResend({ to, subject, text, fromEmail }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error('RESEND_API_KEY not configured in Cloud Functions secrets.');
  }
  const from = fromEmail || process.env.FROM_EMAIL || 'Crown & Blade <onboarding@resend.dev>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Resend HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
  return res.json();
}

async function sendWhatsAppTemplate({ phone, templateName, params }) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    throw new Error('WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID not configured.');
  }
  const to = String(phone || '').replace(/\D/g, '');
  if (!to) throw new Error('Invalid customer phone number.');

  const res = await fetch(`https://graph.facebook.com/v20.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: templateName || process.env.WHATSAPP_TEMPLATE_NAME || 'appointment_reminder',
        language: { code: 'en' },
        components: [
          {
            type: 'body',
            parameters: params.map((text) => ({ type: 'text', text: String(text) })),
          },
        ],
      },
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`WhatsApp API HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
  return res.json();
}

async function getShopSettingsDoc() {
  try {
    const snap = await db.collection('settings').doc('shop').get();
    return snap.exists ? snap.data() : {};
  } catch {
    return {};
  }
}

async function notifyOwners({ eventType, title, body, bookingCode }) {
  const settings = await getShopSettingsDoc();
  const config = settings.reminderConfig || {};
  if (config.ownerAlertsEnabled === false) {
    return;
  }

  // 1. Owner FCM Push Notifications
  const tokenSnap = await db
    .collection('notificationTokens')
    .where('role', '==', 'owner')
    .where('enabled', '==', true)
    .get();

  for (const tokenDoc of tokenSnap.docs) {
    const { token } = tokenDoc.data() || {};
    if (!token) continue;

    const outcome = await withRetryOnce(() =>
      admin.messaging().send({
        token,
        notification: { title, body },
        data: {
          title,
          body,
          eventType,
          bookingCode: bookingCode || '',
          url: '/#owner',
        },
        webpush: {
          fcmOptions: { link: '/#owner' },
        },
      })
    );

    if (!outcome.ok && String(outcome.error).includes('registration-token-not-registered')) {
      await tokenDoc.ref.update({ enabled: false }).catch(() => {});
    }

    await writeNotificationLog({
      eventType,
      channel: 'Push',
      recipientType: 'owner',
      recipientLabel: 'Owner Device',
      bookingCode,
      message: body,
      status: outcome.ok ? (outcome.retried ? 'retried_sent' : 'sent') : 'error',
      retried: outcome.retried,
      ...(outcome.error ? { error: outcome.error } : {}),
    });
  }

  // 2. Owner Backup Email
  const ownerEmail =
    config.ownerAlertEmail ||
    (Array.isArray(settings.adminEmails) && settings.adminEmails[0]) ||
    process.env.OWNER_ALERT_EMAIL;

  if (ownerEmail && process.env.RESEND_API_KEY) {
    const emailOutcome = await withRetryOnce(() =>
      sendEmailViaResend({
        to: ownerEmail,
        subject: `${title} — ${bookingCode || DEFAULT_SHOP_NAME}`,
        text: `${body}\n\nOpen your Owner Dashboard to manage this appointment.`,
      })
    );

    await writeNotificationLog({
      eventType,
      channel: 'Email',
      recipientType: 'owner',
      recipientLabel: ownerEmail,
      bookingCode,
      message: body,
      status: emailOutcome.ok ? (emailOutcome.retried ? 'retried_sent' : 'sent') : 'error',
      retried: emailOutcome.retried,
      ...(emailOutcome.error ? { error: emailOutcome.error } : {}),
    });
  }
}

/**
 * 1. Verify Paystack Payment & Create Booking Atomically (Prevents Double-Bookings)
 */
exports.verifyPaystackAndBook = onCall(
  { secrets: ['PAYSTACK_SECRET_KEY'] },
  async (request) => {
    const { reference, booking, reminders } = request.data || {};
    if (!reference || !booking || !booking.date || !booking.time || !booking.barberId) {
      throw new HttpsError('invalid-argument', 'Missing booking or payment reference.');
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      throw new HttpsError('failed-precondition', 'PAYSTACK_SECRET_KEY is not configured.');
    }

    const verifyRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${secretKey}` } }
    );
    const verifyJson = await verifyRes.json();
    if (!verifyJson.status || verifyJson.data?.status !== 'success') {
      throw new HttpsError('permission-denied', 'Paystack payment verification failed.');
    }

    await db.runTransaction(async (tx) => {
      const existingSnap = await tx.get(
        db
          .collection('bookings')
          .where('date', '==', booking.date)
          .where('barberId', '==', booking.barberId)
          .where('status', '==', 'confirmed')
      );

      const conflict = existingSnap.docs.some((d) => d.data().time === booking.time);
      if (conflict) {
        throw new HttpsError('already-exists', 'This time slot was just booked.');
      }

      tx.set(db.collection('bookings').doc(booking.id), {
        reminder30Sent: false,
        reminder24Sent: false,
        ...booking,
      });

      if (Array.isArray(reminders)) {
        for (const r of reminders) {
          tx.set(db.collection('reminders').doc(r.id), r);
        }
      }
    });

    return { ok: true, bookingId: booking.id };
  }
);

/**
 * 2. Owner Push + Backup Email Alert on New Booking
 */
exports.onBookingCreated = onDocumentCreated(
  {
    document: 'bookings/{bookingId}',
    secrets: ['RESEND_API_KEY', 'FROM_EMAIL'],
  },
  async (event) => {
    const booking = event.data?.data();
    if (!booking) return;
    const settings = await getShopSettingsDoc();
    const config = settings.reminderConfig || {};
    if (config.ownerAlertsEnabled === false || config.alertOnNewBooking === false) return;

    const message = `New booking: ${booking.customerName}, ${booking.serviceName}, ${booking.barberName}, ${booking.date} at ${booking.time}.`;
    await notifyOwners({
      eventType: 'new_booking',
      title: 'New Booking Received',
      body: message,
      bookingCode: booking.code,
    });
  }
);

/**
 * 3. Owner Push + Backup Email Alert on Cancellation or Refund Request
 */
exports.onBookingUpdated = onDocumentUpdated(
  {
    document: 'bookings/{bookingId}',
    secrets: ['RESEND_API_KEY', 'FROM_EMAIL'],
  },
  async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!before || !after) return;

    const settings = await getShopSettingsDoc();
    const config = settings.reminderConfig || {};
    if (config.ownerAlertsEnabled === false) return;

    const justCancelled = before.status !== 'cancelled' && after.status === 'cancelled';
    const justRequestedRefund =
      before.refundStatus !== 'requested' && after.refundStatus === 'requested';

    if (justCancelled && config.alertOnCancellation !== false) {
      await notifyOwners({
        eventType: 'booking_cancelled',
        title: 'Booking Cancelled',
        body: `Booking cancelled: ${after.customerName} (${after.code}) — ${after.serviceName} on ${after.date} at ${after.time}.`,
        bookingCode: after.code,
      });
    }

    if (justRequestedRefund && config.alertOnRefundRequest !== false) {
      await notifyOwners({
        eventType: 'refund_requested',
        title: 'Refund Requested',
        body: `Refund requested: ${after.customerName} (${after.code}) — ₦${Number(after.depositAmount || 0).toLocaleString()}.`,
        bookingCode: after.code,
      });
    }
  }
);

/**
 * 4. Scheduled Customer Reminders (Runs every 5 minutes, Africa/Lagos or configured timezone)
 * Checks confirmed bookings starting in ~30 minutes (and optional 24 hours).
 * Strictly skips cancelled & completed bookings, retries once on failure, and sets flags so no one is reminded twice.
 */
exports.sendScheduledReminders = onSchedule(
  {
    schedule: 'every 5 minutes',
    timeZone: DEFAULT_TIMEZONE,
    secrets: ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'RESEND_API_KEY', 'FROM_EMAIL'],
  },
  async () => {
    const settings = await getShopSettingsDoc();
    const config = settings.reminderConfig || {};
    const featureFlags = settings.featureFlags || {};
    const templates = settings.reminderTemplates || {};

    const timeZone = config.timezone || DEFAULT_TIMEZONE;
    const shopName = settings.businessName || DEFAULT_SHOP_NAME;
    const shortLeadMinutes = Number(config.shortLeadMinutes || 30);
    const longLeadHours = Number(config.longLeadHours || 24);
    const send30m = config.send30mBefore !== false;
    const send24h = config.send24hBefore !== false;
    const whatsappEnabled = featureFlags.whatsappCloudReminders === true;

    const snap = await db
      .collection('bookings')
      .where('status', '==', 'confirmed')
      .get();

    if (snap.empty) return;
    const nowMs = Date.now();

    for (const docSnap of snap.docs) {
      const booking = docSnap.data();
      if (booking.status !== 'confirmed') continue;

      const apptMs = zonedDateTimeToUtcMs(booking.date, booking.time, timeZone);
      if (!apptMs) continue;

      const minsUntil = (apptMs - nowMs) / (60 * 1000);
      const needs30m =
        send30m &&
        booking.reminder30Sent !== true &&
        minsUntil <= shortLeadMinutes + 5 &&
        minsUntil >= -5;

      const needs24h =
        send24h &&
        booking.reminder24Sent !== true &&
        minsUntil <= longLeadHours * 60 + 5 &&
        minsUntil > longLeadHours * 60 - 20;

      if (!needs30m && !needs24h) continue;

      const channels = booking.reminderChannels || {
        push: Boolean(booking.customerPushToken),
        email: Boolean(booking.customerEmail),
        whatsapp: false,
      };

      const dispatchStage = async (stageType, templateText, fallbackText, sentFlagField) => {
        const message = renderTemplate(templateText || fallbackText, booking, shopName);
        const recipientName = booking.customerName || 'Customer';

        // Channel 1: Web Push (individual customer token only)
        if (channels.push && booking.customerPushToken) {
          const pushRes = await withRetryOnce(() =>
            admin.messaging().send({
              token: booking.customerPushToken,
              notification: {
                title: `${shopName} Appointment Reminder`,
                body: message,
              },
              data: {
                title: `${shopName} Appointment Reminder`,
                body: message,
                bookingCode: booking.code || '',
                url: `/#manage`,
              },
            })
          );
          await writeNotificationLog({
            eventType: stageType,
            channel: 'Push',
            recipientType: 'customer',
            recipientLabel: recipientName,
            bookingCode: booking.code,
            message,
            status: pushRes.ok ? (pushRes.retried ? 'retried_sent' : 'sent') : 'error',
            retried: pushRes.retried,
            ...(pushRes.error ? { error: pushRes.error } : {}),
          });
        }

        // Channel 2: Email (Resend)
        if (channels.email && booking.customerEmail && process.env.RESEND_API_KEY) {
          const emailRes = await withRetryOnce(() =>
            sendEmailViaResend({
              to: booking.customerEmail,
              subject: `Appointment Reminder (${booking.code}) — ${shopName}`,
              text: message,
            })
          );
          await writeNotificationLog({
            eventType: stageType,
            channel: 'Email',
            recipientType: 'customer',
            recipientLabel: `${recipientName} (${booking.customerEmail})`,
            bookingCode: booking.code,
            message,
            status: emailRes.ok ? (emailRes.retried ? 'retried_sent' : 'sent') : 'error',
            retried: emailRes.retried,
            ...(emailRes.error ? { error: emailRes.error } : {}),
          });
        }

        // Channel 3: Official WhatsApp Cloud API utility template (Feature Switch gated, off by default)
        if (whatsappEnabled && channels.whatsapp && booking.customerPhone) {
          const waRes = await withRetryOnce(() =>
            sendWhatsAppTemplate({
              phone: booking.customerPhone,
              templateName: config.whatsappTemplateName || 'appointment_reminder',
              params: [
                booking.customerName || 'Client',
                booking.serviceName || 'Appointment',
                booking.barberName || 'Barber',
                `${booking.date} ${booking.time}`,
              ],
            })
          );
          await writeNotificationLog({
            eventType: stageType,
            channel: 'WhatsApp',
            recipientType: 'customer',
            recipientLabel: recipientName,
            bookingCode: booking.code,
            message,
            status: waRes.ok ? (waRes.retried ? 'retried_sent' : 'sent') : 'error',
            retried: waRes.retried,
            ...(waRes.error ? { error: waRes.error } : {}),
          });
        }

        await docSnap.ref.update({
          [sentFlagField]: true,
          [`${sentFlagField}At`]: new Date().toISOString(),
        });
      };

      if (needs30m) {
        await dispatchStage(
          'reminder_30m',
          templates.before30m,
          'Hi {name}, your {service} with {barber} at {shop} starts at {time}. See you soon!',
          'reminder30Sent'
        );
      }

      if (needs24h) {
        await dispatchStage(
          'reminder_24h',
          templates.before24h,
          'Hi {name}, reminder from {shop}: your {service} with {barber} is tomorrow at {time}.',
          'reminder24Sent'
        );
      }
    }
  }
);

/**
 * 5. Owner Test Notification Callable
 */
exports.sendTestNotification = onCall(
  { secrets: ['RESEND_API_KEY', 'FROM_EMAIL'] },
  async (request) => {
    const { message } = request.data || {};
    const body =
      message ||
      'Test alert: Crown & Blade push notifications and email backup alerts are connected.';

    await notifyOwners({
      eventType: 'test_notification',
      title: 'Crown & Blade — Test Alert',
      body,
      bookingCode: 'TEST-ALERT',
    });

    return { ok: true, sentAt: new Date().toISOString() };
  }
);

// ============================================================================
// DATA & ACCOUNT MANAGEMENT (OWNER-ONLY, CHUNKED BATCHES, AUDIT LOGGED)
// ============================================================================

const SOFT_DELETE_RECOVERY_DAYS = 7;
const MAX_BATCH_OPS = 350;

async function assertVerifiedOwner(request) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Owner sign-in is required.');
  }
  const token = request.auth.token || {};
  const email = String(token.email || '').trim().toLowerCase();
  if (!email || token.email_verified !== true) {
    throw new HttpsError(
      'permission-denied',
      'A verified owner email account is required to run data management actions.'
    );
  }
  const settings = await getShopSettingsDoc();
  const adminEmails = Array.isArray(settings.adminEmails)
    ? settings.adminEmails.map((e) => String(e).trim().toLowerCase())
    : [];
  const defaultOwners = ['kadisa2030@gmail.com', 'kchop2030@gmail.com'];
  const adminDoc = await db.collection('admins').doc(request.auth.uid).get().catch(() => null);
  const isAdminDoc = Boolean(adminDoc && adminDoc.exists);

  if (!isAdminDoc && !adminEmails.includes(email) && !defaultOwners.includes(email)) {
    throw new HttpsError('permission-denied', 'Only verified shop owners can perform this action.');
  }
  return { uid: request.auth.uid, email, settings };
}

async function commitBatchOps(ops) {
  let committed = 0;
  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const slice = ops.slice(i, i + MAX_BATCH_OPS);
    const batch = db.batch();
    for (const op of slice) {
      if (op.type === 'delete') {
        batch.delete(op.ref);
      } else if (op.type === 'update') {
        batch.update(op.ref, op.data);
      } else {
        batch.set(op.ref, op.data, op.merge ? { merge: true } : undefined);
      }
    }
    await batch.commit();
    committed += slice.length;
  }
  return committed;
}

async function writeActivityLog({
  actorEmail,
  actorRole = 'owner',
  action,
  summary,
  affectedCount = 0,
  status = 'success',
  error,
  metadata,
}) {
  const id = `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const entry = {
    id,
    actorEmail: actorEmail || 'Owner',
    actorRole,
    action,
    summary,
    affectedCount,
    status,
    ...(error ? { error: String(error) } : {}),
    ...(metadata ? { metadata } : {}),
    createdAt: new Date().toISOString(),
  };
  await db.collection('activityLogs').doc(id).set(entry);
  return entry;
}

function isBookingProtectedServer(booking) {
  if (!booking) return true;
  if (booking.refundStatus === 'requested') return true;
  const ref = String(booking.paystackRef || '').trim();
  const hasDepositDue = Number(booking.depositAmount || 0) > 0;
  if (hasDepositDue && !ref) return true;
  const isArrivalOrPendingBank =
    booking.paymentMethodUsed === 'arrival' ||
    ref === 'PAY-ON-ARRIVAL' ||
    ref.startsWith('BANK-PENDING');
  if (
    hasDepositDue &&
    isArrivalOrPendingBank &&
    booking.status !== 'completed' &&
    booking.status !== 'cancelled'
  ) {
    return true;
  }
  return false;
}

function computeBookingNetTotalServer(booking) {
  const addonsTotal = Array.isArray(booking.addOns)
    ? booking.addOns.reduce((sum, a) => sum + Number(a.price || 0), 0)
    : 0;
  const raw =
    Number(booking.servicePrice || 0) +
    addonsTotal +
    Number(booking.homeServiceFee || 0) -
    Number(booking.discountAmount || 0) -
    Number(booking.loyaltyDiscountAmount || 0) -
    Number(booking.referralCreditUsed || 0) -
    Number(booking.giftCardAmountUsed || 0);
  return Math.max(0, raw);
}

/**
 * 6. Batch Archive & Delete Old Bookings (Owner-Only, Protects Pending Refunds & Unpaid Deposits)
 */
exports.archiveAndDeleteBookings = onCall(async (request) => {
  const owner = await assertVerifiedOwner(request);
  const { bookingIds, fromDate, toDate, csvExported, cutoffLabel, writeAuditLog = true } =
    request.data || {};

  if (csvExported !== true) {
    throw new HttpsError(
      'failed-precondition',
      'CSV backup export is required before deleting archived bookings.'
    );
  }
  if (!Array.isArray(bookingIds) || bookingIds.length === 0 || bookingIds.length > MAX_BATCH_OPS) {
    throw new HttpsError(
      'invalid-argument',
      `Provide between 1 and ${MAX_BATCH_OPS} booking IDs per batch.`
    );
  }

  const snaps = await Promise.all(
    bookingIds.map((id) => db.collection('bookings').doc(String(id)).get())
  );

  const eligibleDocs = [];
  let protectedSkipped = 0;

  for (const snap of snaps) {
    if (!snap.exists) continue;
    const data = snap.data();
    if (toDate && data.date && data.date > toDate) continue;
    if (fromDate && data.date && data.date < fromDate) continue;
    if (isBookingProtectedServer(data)) {
      protectedSkipped += 1;
      continue;
    }
    eligibleDocs.push({ ref: snap.ref, id: snap.id, data });
  }

  if (eligibleDocs.length === 0) {
    return { ok: true, deletedCount: 0, protectedSkipped, updatedMonths: [] };
  }

  const monthsNeeded = Array.from(
    new Set(eligibleDocs.map((d) => String(d.data.date || '').slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m)))
  );

  const monthSnaps = await Promise.all(
    monthsNeeded.map((m) => db.collection('monthlySummaries').doc(m).get())
  );
  const summaryMap = {};
  monthSnaps.forEach((ms, idx) => {
    const m = monthsNeeded[idx];
    summaryMap[m] = ms.exists
      ? { ...ms.data(), byBarber: { ...(ms.data().byBarber || {}) } }
      : {
          month: m,
          totalBookings: 0,
          completedCount: 0,
          noShowCount: 0,
          cancelledCount: 0,
          completedRevenue: 0,
          retainedDeposits: 0,
          tipsTotal: 0,
          archivedCount: 0,
          byBarber: {},
          archivedAt: new Date().toISOString(),
        };
  });

  const nowIso = new Date().toISOString();
  const ops = [];

  for (const item of eligibleDocs) {
    const b = item.data;
    const m = String(b.date || '').slice(0, 7);
    if (summaryMap[m]) {
      const s = summaryMap[m];
      const netTotal = computeBookingNetTotalServer(b);
      const tip = Number(b.tipAmount || 0);
      const deposit = Number(b.depositAmount || 0);
      s.totalBookings += 1;
      s.archivedCount += 1;
      s.archivedAt = nowIso;
      if (b.status === 'completed') {
        s.completedCount += 1;
        s.completedRevenue += netTotal;
      } else if (b.status === 'no-show') {
        s.noShowCount += 1;
      } else if (b.status === 'cancelled') {
        s.cancelledCount += 1;
      }
      if (b.status !== 'cancelled' && b.refundStatus !== 'refunded') {
        s.retainedDeposits += deposit;
      }
      if (b.status !== 'cancelled') {
        s.tipsTotal += tip;
      }
      if (b.barberId) {
        const bs = s.byBarber[b.barberId]
          ? { ...s.byBarber[b.barberId] }
          : {
              barberId: b.barberId,
              barberName: b.barberName || 'Barber',
              totalBookings: 0,
              completedCuts: 0,
              revenue: 0,
              tips: 0,
            };
        if (b.status !== 'cancelled') {
          bs.totalBookings += 1;
          bs.tips += tip;
        }
        if (b.status === 'completed') {
          bs.completedCuts += 1;
          bs.revenue += netTotal;
        }
        s.byBarber[b.barberId] = bs;
      }
    }
    ops.push({ type: 'delete', ref: item.ref });
  }

  for (const [m, summary] of Object.entries(summaryMap)) {
    ops.push({ type: 'set', ref: db.collection('monthlySummaries').doc(m), data: summary, merge: true });
  }

  await commitBatchOps(ops);

  if (writeAuditLog) {
    await writeActivityLog({
      actorEmail: owner.email,
      action: 'archive_old_bookings',
      summary: `Archived & deleted ${eligibleDocs.length} bookings (${cutoffLabel || toDate || 'custom range'}); skipped ${protectedSkipped} protected bookings.`,
      affectedCount: eligibleDocs.length,
      metadata: { protectedSkipped },
    });
  }

  return {
    ok: true,
    deletedCount: eligibleDocs.length,
    protectedSkipped,
    updatedMonths: monthsNeeded,
  };
});

/**
 * 7. Anonymize Customer Personal Data (GDPR / Privacy Erasure — Keeps Financial Totals)
 */
exports.anonymizeCustomerData = onCall(async (request) => {
  const owner = await assertVerifiedOwner(request);
  const {
    bookingIds = [],
    memberIds = [],
    waitlistIds = [],
    queueIds = [],
    messageIds = [],
    reminderIds = [],
    noteKeys = [],
    anonRefCode = 'ANON-USER',
    writeAuditLog = true,
  } = request.data || {};

  const nowIso = new Date().toISOString();
  const ops = [];

  for (const id of bookingIds) {
    ops.push({
      type: 'update',
      ref: db.collection('bookings').doc(String(id)),
      data: {
        customerName: 'Anonymized Client',
        customerPhone: 'REDACTED',
        customerEmail: '',
        customerNotes: '',
        homeAddress: '',
        homeLandmark: '',
        refundBankDetails: '',
        customerPushToken: '',
        memberId: '',
        anonymizedAt: nowIso,
      },
    });
  }

  for (const id of waitlistIds) {
    ops.push({
      type: 'update',
      ref: db.collection('waitlist').doc(String(id)),
      data: {
        customerName: 'Anonymized Client',
        customerPhone: 'REDACTED',
        customerEmail: '',
        memberId: '',
      },
    });
  }

  for (const id of queueIds) {
    ops.push({
      type: 'update',
      ref: db.collection('queue').doc(String(id)),
      data: {
        customerName: 'Anonymized Client',
        customerPhone: 'REDACTED',
        memberId: '',
      },
    });
  }

  for (const id of messageIds) {
    ops.push({
      type: 'update',
      ref: db.collection('messages').doc(String(id)),
      data: { senderName: 'Anonymized Client' },
    });
  }

  for (const id of reminderIds) {
    ops.push({
      type: 'update',
      ref: db.collection('reminders').doc(String(id)),
      data: {
        customerName: 'Anonymized Client',
        customerPhone: 'REDACTED',
        message: '[Customer details anonymized]',
      },
    });
  }

  for (const id of memberIds) {
    ops.push({
      type: 'delete',
      ref: db.collection('members').doc(String(id)),
    });
  }

  if (Array.isArray(noteKeys) && noteKeys.length > 0) {
    const existingNotes = { ...(owner.settings.customerNotes || {}) };
    for (const k of noteKeys) {
      delete existingNotes[k];
    }
    ops.push({
      type: 'update',
      ref: db.collection('settings').doc('shop'),
      data: { customerNotes: existingNotes },
    });
  }

  const committed = await commitBatchOps(ops);

  if (writeAuditLog) {
    await writeActivityLog({
      actorEmail: owner.email,
      action: 'anonymize_customer',
      summary: `Scrubbed personal data for ${anonRefCode} across ${bookingIds.length} bookings & ${memberIds.length} profile(s) while preserving financial totals.`,
      affectedCount: committed,
      metadata: {
        anonRefCode,
        bookingsScrubbed: bookingIds.length,
        membersRemoved: memberIds.length,
      },
    });
  }

  return { ok: true, affectedCount: committed, anonRefCode };
});

/**
 * 8. Selective Soft Account Reset (7-Day Recovery Window; Services/Staff/Branding Preserved)
 */
exports.softResetAccount = onCall(async (request) => {
  const owner = await assertVerifiedOwner(request);
  const { scopes = [], confirmShopName = '', csvExported = false } = request.data || {};

  if (csvExported !== true) {
    throw new HttpsError('failed-precondition', 'Full CSV backup export is required before reset.');
  }

  const expectedName = String(owner.settings.businessName || DEFAULT_SHOP_NAME).trim().toLowerCase();
  if (String(confirmShopName).trim().toLowerCase() !== expectedName) {
    throw new HttpsError('permission-denied', 'Shop name confirmation does not match.');
  }

  if (!Array.isArray(scopes) || scopes.length === 0) {
    throw new HttpsError('invalid-argument', 'Select at least one data scope to reset.');
  }

  const now = new Date();
  const createdAt = now.toISOString();
  const recoverUntil = new Date(
    now.getTime() + SOFT_DELETE_RECOVERY_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  const backupId = `reset-${now.getTime()}`;

  const eraseBookings = scopes.includes('bookings');
  const eraseCustomers = scopes.includes('customers');
  const eraseLoyalty = scopes.includes('loyalty');
  const erasePromos = scopes.includes('promos');

  const collectionsToBackup = [];
  if (eraseBookings) collectionsToBackup.push('bookings', 'reminders', 'messages');
  else if (eraseLoyalty) collectionsToBackup.push('bookings');
  if (eraseCustomers) collectionsToBackup.push('members', 'waitlist', 'queue');

  const uniqueCols = Array.from(new Set(collectionsToBackup));
  const counts = {
    bookings: 0,
    members: 0,
    waitlist: 0,
    queue: 0,
    reminders: 0,
    messages: 0,
    promos: erasePromos ? (owner.settings.promoCodes || []).length : 0,
    customerNotes: eraseCustomers ? Object.keys(owner.settings.customerNotes || {}).length : 0,
    giftCards: eraseLoyalty ? (owner.settings.giftCards || []).length : 0,
  };

  const backupMeta = {
    id: backupId,
    createdAt,
    recoverUntil,
    actorEmail: owner.email,
    scopes,
    counts,
    ...(erasePromos ? { promoCodesSnapshot: owner.settings.promoCodes || [] } : {}),
    ...(eraseCustomers ? { customerNotesSnapshot: owner.settings.customerNotes || {} } : {}),
    ...(eraseLoyalty ? { giftCardsSnapshot: owner.settings.giftCards || [] } : {}),
  };

  const ops = [
    { type: 'set', ref: db.collection('softDeleteBackups').doc(backupId), data: backupMeta },
  ];

  let shardIdx = 0;
  for (const colName of uniqueCols) {
    const snap = await db.collection(colName).get();
    const docs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    counts[colName] = docs.length;

    // Store snapshot shards (100 docs per shard) to stay comfortably under 1 MiB doc limit
    for (let i = 0; i < docs.length; i += 100) {
      shardIdx += 1;
      ops.push({
        type: 'set',
        ref: db
          .collection('softDeleteBackups')
          .doc(backupId)
          .collection('chunks')
          .doc(`shard-${shardIdx}`),
        data: { collection: colName, items: docs.slice(i, i + 100) },
      });
    }

    for (const d of snap.docs) {
      if (colName === 'bookings' && !eraseBookings && eraseLoyalty) {
        ops.push({
          type: 'update',
          ref: d.ref,
          data: {
            pointsEarned: 0,
            pointsRedeemed: 0,
            loyaltyDiscountAmount: 0,
            referralCreditUsed: 0,
          },
        });
      } else {
        ops.push({ type: 'delete', ref: d.ref });
      }
    }
  }

  backupMeta.counts = counts;
  const settingsUpdate = {
    activeSoftReset: {
      id: backupId,
      resetAt: createdAt,
      recoverUntil,
      scopes,
      actorEmail: owner.email,
    },
    ...(erasePromos ? { promoCodes: [] } : {}),
    ...(eraseCustomers ? { customerNotes: {} } : {}),
    ...(eraseLoyalty ? { giftCards: [] } : {}),
  };

  ops.push({
    type: 'set',
    ref: db.collection('settings').doc('shop'),
    data: settingsUpdate,
    merge: true,
  });

  const committed = await commitBatchOps(ops);
  const affectedCount =
    counts.bookings +
    counts.members +
    counts.waitlist +
    counts.queue +
    counts.reminders +
    counts.messages +
    counts.promos +
    counts.customerNotes +
    counts.giftCards;

  await writeActivityLog({
    actorEmail: owner.email,
    action: 'soft_reset_account',
    summary: `Soft-reset scopes (${scopes.join(', ')}) with 7-day recovery window until ${recoverUntil.slice(0, 10)}. Services, staff, branding & settings preserved.`,
    affectedCount,
    metadata: { backupId, batchesOps: committed },
  });

  return { ok: true, backupId, recoverUntil, counts };
});

/**
 * 9. Restore Account Data Within 7-Day Soft-Delete Window
 */
exports.restoreSoftReset = onCall(async (request) => {
  const owner = await assertVerifiedOwner(request);
  const { backupId } = request.data || {};
  if (!backupId) {
    throw new HttpsError('invalid-argument', 'Missing backupId to restore.');
  }

  const backupRef = db.collection('softDeleteBackups').doc(String(backupId));
  const backupSnap = await backupRef.get();
  if (!backupSnap.exists) {
    throw new HttpsError('not-found', 'Recovery snapshot not found or already purged.');
  }

  const meta = backupSnap.data();
  if (Date.now() > new Date(meta.recoverUntil).getTime()) {
    throw new HttpsError('failed-precondition', 'The 7-day recovery window has expired.');
  }

  const chunksSnap = await backupRef.collection('chunks').get();
  const ops = [];
  let restoredCount = 0;

  for (const chunkDoc of chunksSnap.docs) {
    const chunk = chunkDoc.data();
    const colName = chunk.collection;
    const items = Array.isArray(chunk.items) ? chunk.items : [];
    for (const item of items) {
      ops.push({
        type: 'set',
        ref: db.collection(colName).doc(String(item.id)),
        data: item.data,
        merge: true,
      });
      restoredCount += 1;
    }
    ops.push({ type: 'delete', ref: chunkDoc.ref });
  }

  const settingsRestore = {
    activeSoftReset: admin.firestore.FieldValue.delete(),
    ...(meta.promoCodesSnapshot ? { promoCodes: meta.promoCodesSnapshot } : {}),
    ...(meta.customerNotesSnapshot ? { customerNotes: meta.customerNotesSnapshot } : {}),
    ...(meta.giftCardsSnapshot ? { giftCards: meta.giftCardsSnapshot } : {}),
  };

  ops.push({
    type: 'set',
    ref: db.collection('settings').doc('shop'),
    data: settingsRestore,
    merge: true,
  });
  ops.push({ type: 'delete', ref: backupRef });

  await commitBatchOps(ops);

  await writeActivityLog({
    actorEmail: owner.email,
    action: 'restore_account_data',
    summary: `Restored ${restoredCount} records from soft-delete backup (${backupId}).`,
    affectedCount: restoredCount,
    metadata: { backupId },
  });

  return { ok: true, restoredCount };
});

/**
 * 10. Manual Permanent Purge (Owner-Only) & Scheduled Post-7-Day Auto-Purge
 */
exports.purgeExpiredSoftResets = onCall(async (request) => {
  const owner = await assertVerifiedOwner(request);
  const { backupId } = request.data || {};
  const nowIso = new Date().toISOString();

  const targets = [];
  if (backupId) {
    const snap = await db.collection('softDeleteBackups').doc(String(backupId)).get();
    if (snap.exists) targets.push(snap);
  } else {
    const snap = await db
      .collection('softDeleteBackups')
      .where('recoverUntil', '<', nowIso)
      .get();
    targets.push(...snap.docs);
  }

  if (targets.length === 0) {
    return { ok: true, purgedCount: 0 };
  }

  const ops = [];
  for (const docSnap of targets) {
    const chunksSnap = await docSnap.ref.collection('chunks').get();
    chunksSnap.docs.forEach((c) => ops.push({ type: 'delete', ref: c.ref }));
    ops.push({ type: 'delete', ref: docSnap.ref });
  }

  ops.push({
    type: 'set',
    ref: db.collection('settings').doc('shop'),
    data: { activeSoftReset: admin.firestore.FieldValue.delete() },
    merge: true,
  });

  await commitBatchOps(ops);

  await writeActivityLog({
    actorEmail: owner.email,
    action: 'purge_expired_backup',
    summary: `Permanently purged ${targets.length} soft-delete recovery snapshot(s).`,
    affectedCount: targets.length,
  });

  return { ok: true, purgedCount: targets.length };
});

exports.purgeScheduledSoftResets = onSchedule(
  { schedule: 'every 24 hours', timeZone: DEFAULT_TIMEZONE },
  async () => {
    const nowIso = new Date().toISOString();
    const expiredSnap = await db
      .collection('softDeleteBackups')
      .where('recoverUntil', '<', nowIso)
      .get();

    if (expiredSnap.empty) return;

    const ops = [];
    for (const docSnap of expiredSnap.docs) {
      const chunksSnap = await docSnap.ref.collection('chunks').get();
      chunksSnap.docs.forEach((c) => ops.push({ type: 'delete', ref: c.ref }));
      ops.push({ type: 'delete', ref: docSnap.ref });
    }

    const settings = await getShopSettingsDoc();
    if (
      settings.activeSoftReset &&
      expiredSnap.docs.some((d) => d.id === settings.activeSoftReset.id)
    ) {
      ops.push({
        type: 'set',
        ref: db.collection('settings').doc('shop'),
        data: { activeSoftReset: admin.firestore.FieldValue.delete() },
        merge: true,
      });
    }

    await commitBatchOps(ops);

    await writeActivityLog({
      actorEmail: 'system-scheduler',
      actorRole: 'system',
      action: 'purge_expired_backup',
      summary: `Auto-purged ${expiredSnap.size} expired 7-day soft-delete recovery snapshot(s).`,
      affectedCount: expiredSnap.size,
    });
  }
);

