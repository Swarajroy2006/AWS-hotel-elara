import nodemailer from 'nodemailer';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';
import { formatCurrency } from '../utils/currency.js';
import { formatDateDDMMYYYY, formatDateTextDDMMYYYY } from '../utils/dates.js';
import { logger } from '../utils/logger.js';
import { metricsRegistry } from '../observability/metrics.js';
import { recordProviderOutcome } from '../observability/health.js';

function classifyEmailFailure(error) {
  const code = String(error?.code || '').toUpperCase();
  if (code.includes('CONFIGURATION') || code === 'EMAIL_DELIVERY_DISABLED') return 'configuration';
  if (code.includes('AUTHENTICATION') || code === 'EAUTH') return 'authentication';
  if (code.includes('RATE_LIMITED')) return 'rate_limited';
  if (code === 'ETIMEDOUT' || /timed out/i.test(error?.message || '')) return 'timeout';
  if (code.includes('CONNECTION') || code === 'ENOTFOUND' || code === 'ECONNREFUSED') return 'network';
  return 'delivery_failed';
}

let transporter;
let brevoFetch = (...args) => globalThis.fetch(...args);

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function requireEmailConfiguration() {
  const provider = environment.email.provider || environment.smtp.provider || 'ses';
  const { host, port, secure, user, pass, from, fromName } = environment.smtp;
  if (!environment.email.enabled) {
    throw new AppError(503, 'Email delivery is disabled.', 'EMAIL_DELIVERY_DISABLED');
  }
  const missing = [];
  if (!from) missing.push('SMTP_FROM');
  if (provider === 'brevo-api') {
    if (!environment.email.brevoApiKey) missing.push('BREVO_API_KEY');
  } else {
    const hostSetting = provider === 'brevo-smtp' ? 'BREVO_SMTP_HOST' : 'SMTP_HOST';
    const userSetting = provider === 'brevo-smtp' ? 'BREVO_SMTP_USER' : 'SMTP_USER';
    const passSetting = provider === 'brevo-smtp' ? 'BREVO_SMTP_KEY' : 'SMTP_PASS';
    if (!host) missing.push(hostSetting);
    if (!user) missing.push(userSetting);
    if (!pass) missing.push(passSetting);
  }
  if (missing.length) {
    throw new AppError(
      503,
      `Email configuration is incomplete: ${missing.join(', ')}.`,
      'EMAIL_CONFIGURATION_ERROR'
    );
  }
  if (provider !== 'brevo-api' && port === 587 && secure) {
    throw new AppError(
      503,
      'SMTP secure mode must be false when using STARTTLS on port 587.',
      'EMAIL_CONFIGURATION_ERROR'
    );
  }
  if (provider !== 'brevo-api' && port === 465 && !secure) {
    throw new AppError(
      503,
      'SMTP secure mode must be true when using implicit TLS on port 465.',
      'EMAIL_CONFIGURATION_ERROR'
    );
  }
  return {
    provider,
    host,
    port,
    secure,
    user,
    pass,
    from,
    fromName,
    apiKey: environment.email.brevoApiKey,
  };
}

export function createSmtpTransporter(config = requireEmailConfiguration()) {
  if (config.provider === 'brevo-api') {
    throw new AppError(503, 'SMTP transport is not used by the Brevo API provider.', 'EMAIL_PROVIDER_MISMATCH');
  }
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: config.port === 587,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: { user: config.user, pass: config.pass },
    tls: { rejectUnauthorized: true },
  });
}

export function getSmtpTransporter() {
  if (!transporter) transporter = createSmtpTransporter();
  return transporter;
}

export function setSmtpTransporterForTests(value) {
  transporter = value || undefined;
}

export function setBrevoFetchForTests(value) {
  brevoFetch = value || ((...args) => globalThis.fetch(...args));
}

async function brevoRequest(path, { apiKey, ...options }) {
  try {
    return await brevoFetch(`https://api.brevo.com/v3${path}`, {
      ...options,
      headers: {
        accept: 'application/json',
        'api-key': apiKey,
        ...(options.headers || {}),
      },
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    throw new AppError(
      503,
      timedOut ? 'The email provider request timed out.' : 'The email provider is unavailable.',
      'EMAIL_PROVIDER_CONNECTION_FAILED'
    );
  }
}

function brevoResponseError(status, operation) {
  if (status === 401 || status === 403) {
    return new AppError(503, 'Brevo API authentication failed.', 'BREVO_API_AUTHENTICATION_FAILED');
  }
  if (status === 429) {
    return new AppError(503, 'Brevo API rate limit reached.', 'EMAIL_PROVIDER_RATE_LIMITED');
  }
  return new AppError(
    503,
    operation === 'verify' ? 'Brevo API verification failed.' : 'Brevo rejected the email request.',
    operation === 'verify' ? 'EMAIL_PROVIDER_CONNECTION_FAILED' : 'EMAIL_DELIVERY_FAILED'
  );
}

async function verifyBrevoApi(config) {
  const response = await brevoRequest('/account', { method: 'GET', apiKey: config.apiKey });
  if (!response.ok) throw brevoResponseError(response.status, 'verify');
  return { verified: true };
}

function normalizeRecipients(to) {
  return (Array.isArray(to) ? to : String(to || '').split(','))
    .map((address) => address.trim())
    .filter(Boolean);
}

async function sendBrevoApiEmail(config, { to, subject, text, html, replyTo }) {
  const recipients = normalizeRecipients(to);
  const payload = {
    sender: { name: config.fromName, email: config.from },
    to: recipients.map((email) => ({ email })),
    subject,
    textContent: text,
    htmlContent: html,
    ...(replyTo ? { replyTo: { email: replyTo } } : {}),
  };
  const response = await brevoRequest('/smtp/email', {
    method: 'POST',
    apiKey: config.apiKey,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw brevoResponseError(response.status, 'send');

  let result;
  try {
    result = await response.json();
  } catch {
    throw new AppError(503, 'Brevo accepted the request without a valid response.', 'EMAIL_DELIVERY_FAILED');
  }
  if (typeof result?.messageId !== 'string' || !result.messageId) {
    throw new AppError(503, 'Brevo accepted the request without a message ID.', 'EMAIL_DELIVERY_FAILED');
  }
  return { messageId: result.messageId, accepted: recipients };
}

export async function verifyEmailProvider() {
  if (!environment.email.enabled) return { verified: false, reason: 'disabled' };
  const startedAt = process.hrtime.bigint();
  const config = requireEmailConfiguration();
  try {
    const result = config.provider === 'brevo-api'
      ? await verifyBrevoApi(config)
      : await (async () => {
          try {
            await getSmtpTransporter().verify();
            return { verified: true };
          } catch (error) {
            throw smtpDeliveryError(error);
          }
        })();
    const latencyMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
    metricsRegistry.observeHistogram('email_verification_duration_ms', {
      provider: config.provider,
      outcome: 'success',
      environment: environment.nodeEnv,
    }, latencyMs);
    recordProviderOutcome('email', { outcome: 'success', verified: true, latencyMs });
    logger.info('email.verify', { provider: config.provider, outcome: 'success', latencyMs });
    return result;
  } catch (error) {
    const latencyMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
    const failureCategory = classifyEmailFailure(error);
    metricsRegistry.observeHistogram('email_verification_duration_ms', {
      provider: config.provider,
      outcome: 'failed',
      failure_category: failureCategory,
      environment: environment.nodeEnv,
    }, latencyMs);
    recordProviderOutcome('email', { outcome: 'failed', failureCategory, latencyMs, verified: false });
    logger.warn('email.verify_failed', {
      provider: config.provider,
      outcome: 'failed',
      failureCategory,
      errorCode: error?.code || 'EMAIL_VERIFY_FAILED',
      latencyMs,
    });
    throw error;
  }
}

export const verifySmtpConnection = verifyEmailProvider;

function smtpDeliveryError(error) {
  if (error?.code === 'EAUTH') {
    return new AppError(503, 'SMTP authentication failed.', 'SMTP_AUTHENTICATION_FAILED');
  }
  if (error?.code === 'ETIMEDOUT') {
    return new AppError(503, 'The SMTP server timed out.', 'SMTP_CONNECTION_FAILED');
  }
  if (error?.code === 'ECONNECTION' || error?.code === 'ECONNREFUSED' || error?.code === 'ENOTFOUND') {
    return new AppError(503, 'The SMTP server is unavailable.', 'SMTP_CONNECTION_FAILED');
  }
  return new AppError(503, 'Email delivery could not be confirmed.', 'EMAIL_DELIVERY_FAILED');
}

function wrapTemplate({ subject, title, intro, bodyRows = [], callout = '' }) {
  const safeTitle = escapeHtml(title);
  const safeIntro = escapeHtml(intro);
  const safeCallout = escapeHtml(callout);
  const rows = bodyRows
    .map(([label, value]) => `<tr><td style="padding:7px 0;color:#68756d;width:42%">${escapeHtml(label)}</td><td style="padding:7px 0;color:#20352c;font-weight:600">${escapeHtml(value)}</td></tr>`)
    .join('');
  return {
    subject,
    text: [
      title,
      '',
      intro,
      '',
      ...bodyRows.map(([label, value]) => `${label}: ${value}`),
      ...(callout ? ['', callout] : []),
      '',
      'Hotel Elara',
      'https://hotelelara.xyz/',
    ].join('\n'),
    html: [
      '<div style="background:#f7f5ef;padding:32px 12px;font-family:Arial,sans-serif;color:#20352c">',
      '<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden">',
      '<div style="background:#20352c;padding:24px 32px"><div style="color:#fff;font-size:20px;letter-spacing:2px">HOTEL ELARA</div></div>',
      '<div style="padding:32px">',
      `<h1 style="font-size:26px;font-weight:500;margin:0 0 16px">${safeTitle}</h1>`,
      `<p style="font-size:15px;line-height:1.6">${safeIntro}</p>`,
      rows ? `<table style="width:100%;border-collapse:collapse;margin:20px 0">${rows}</table>` : '',
      safeCallout ? `<div style="font-size:24px;letter-spacing:5px;text-align:center;background:#f4f2ec;padding:16px;border-radius:8px;font-weight:600">${safeCallout}</div>` : '',
      '<p style="font-size:13px;line-height:1.6;color:#68756d;margin-top:24px">Thank you for choosing Hotel Elara.</p>',
      '</div></div></div>',
    ].join(''),
  };
}

export async function sendEmail({ to, subject, text, html, replyTo }) {
  const recipients = normalizeRecipients(to);
  if (recipients.length === 0) throw new AppError(400, 'An email recipient is required.', 'EMAIL_RECIPIENT_REQUIRED');
  const startedAt = process.hrtime.bigint();
  let config;
  try {
    config = requireEmailConfiguration();
  } catch (error) {
    const failureCategory = classifyEmailFailure(error);
    metricsRegistry.incCounter('email_send_attempts_total', {
      provider: environment.email.provider || 'ses',
      outcome: 'rejected',
      failure_category: failureCategory,
      environment: environment.nodeEnv,
    });
    recordProviderOutcome('email', { outcome: 'failed', failureCategory, verified: false });
    throw error;
  }

  try {
    let outcomeResult;
    if (config.provider === 'brevo-api') {
      outcomeResult = await sendBrevoApiEmail(config, { to: recipients, subject, text, html, replyTo });
    } else {
      let result;
      try {
        result = await getSmtpTransporter().sendMail({
          from: { name: environment.smtp.fromName, address: config.from },
          to: recipients.length === 1 ? recipients[0] : recipients,
          ...(replyTo ? { replyTo } : {}),
          subject,
          text,
          html,
        });
      } catch (error) {
        throw smtpDeliveryError(error);
      }
      if (!Array.isArray(result?.accepted) || result.accepted.length === 0) {
        throw new AppError(503, 'Email delivery could not be confirmed.', 'EMAIL_DELIVERY_FAILED');
      }
      outcomeResult = { messageId: result.messageId, accepted: result.accepted };
    }

    const latencyMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
    metricsRegistry.incCounter('email_send_attempts_total', {
      provider: config.provider,
      outcome: 'accepted',
      failure_category: 'none',
      environment: environment.nodeEnv,
    });
    metricsRegistry.observeHistogram('email_send_duration_ms', {
      provider: config.provider,
      outcome: 'accepted',
      environment: environment.nodeEnv,
    }, latencyMs);
    recordProviderOutcome('email', { outcome: 'accepted', latencyMs, verified: true });
    logger.info('email.send', {
      provider: config.provider,
      outcome: 'accepted',
      latencyMs,
    });
    return outcomeResult;
  } catch (error) {
    const latencyMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
    const failureCategory = classifyEmailFailure(error);
    const outcome = error?.code === 'EMAIL_DELIVERY_FAILED' ? 'rejected' : 'failed';
    metricsRegistry.incCounter('email_send_attempts_total', {
      provider: config.provider,
      outcome,
      failure_category: failureCategory,
      environment: environment.nodeEnv,
    });
    metricsRegistry.observeHistogram('email_send_duration_ms', {
      provider: config.provider,
      outcome,
      failure_category: failureCategory,
      environment: environment.nodeEnv,
    }, latencyMs);
    recordProviderOutcome('email', { outcome, failureCategory, latencyMs, verified: false });
    logger.warn('email.send_failed', {
      provider: config.provider,
      outcome,
      failureCategory,
      errorCode: error?.code || 'EMAIL_DELIVERY_FAILED',
      latencyMs,
    });
    throw error;
  }
}

export async function sendContactInquiry({ fullName, email, phone, topic, message }) {
  const template = wrapTemplate({
    subject: `Concierge inquiry: ${topic}`,
    title: 'New concierge inquiry',
    intro: 'A guest submitted a new message through the Hotel Elara contact form.',
    bodyRows: [
      ['Name', fullName],
      ['Email', email],
      ['Phone', phone || 'Not provided'],
      ['Topic', topic],
      ['Message', message],
    ],
  });
  return sendEmail({
    to: environment.email.contactRecipients || environment.email.contactRecipient,
    subject: template.subject,
    text: template.text,
    html: template.html,
    replyTo: email,
  });
}

export async function sendRegistrationOtp({ to, firstName, code, purpose = 'verify-email' }) {
  const isReset = purpose === 'password-reset';
  const isChange = purpose === 'change-email';
  const isLogin = purpose === 'login-otp';
  const copy = isReset
    ? { subject: 'Reset your Hotel Elara password', title: 'Password reset request', intro: `Dear ${firstName || 'Guest'}, use this code to reset your password.` }
    : isChange
      ? { subject: 'Verify your Hotel Elara email change', title: 'Confirm your new email address', intro: `Dear ${firstName || 'Guest'}, use this code to verify the new email address.` }
      : isLogin
        ? { subject: 'Your Hotel Elara sign-in code', title: 'Sign-in verification', intro: `Dear ${firstName || 'Guest'}, use this code to sign in to your account.` }
        : { subject: 'Verify your Hotel Elara account', title: 'Welcome to Hotel Elara', intro: `Dear ${firstName || 'Guest'}, use this code to verify your email address.` };
  const template = wrapTemplate({ ...copy, callout: code });
  const otpNotice = 'This code expires in five minutes. Never share it with anyone.';
  const html = template.html.replace(
    '<p style="font-size:13px;line-height:1.6;color:#68756d;margin-top:24px">',
    `<p style="font-size:13px;line-height:1.6;color:#68756d;margin-top:24px">${otpNotice}</p><p style="font-size:13px;line-height:1.6;color:#68756d;margin-top:12px">`
  );
  return sendEmail({
    to,
    subject: template.subject,
    text: `${template.text}\n\n${otpNotice}`,
    html,
  });
}

export async function sendTestOtpEmail({ to, code }) {
  const template = wrapTemplate({
    subject: 'Hotel Elara email delivery test',
    title: 'Your test verification code',
    intro: 'Use this code to verify that this inbox can receive email from Hotel Elara.',
    callout: code,
  });
  const notice = 'This test code expires in five minutes. It is for email delivery testing only.';
  return sendEmail({
    to,
    subject: template.subject,
    text: `${template.text}\n\n${notice}`,
    html: template.html.replace(
      '<p style="font-size:13px;line-height:1.6;color:#68756d;margin-top:24px">',
      `<p style="font-size:13px;line-height:1.6;color:#68756d;margin-top:24px">${escapeHtml(notice)}</p><p style="font-size:13px;line-height:1.6;color:#68756d;margin-top:12px">`
    ),
  });
}

export const sendOtpEmail = sendRegistrationOtp;

export async function sendPasswordResetConfirmation({ to, firstName }) {
  const template = wrapTemplate({
    subject: 'Your Hotel Elara password was changed',
    title: 'Password updated',
    intro: `Dear ${firstName || 'Guest'}, your password was changed successfully. If you did not make this change, contact Hotel Elara support immediately.`,
  });
  return sendEmail({ to, subject: template.subject, text: template.text, html: template.html });
}

export async function sendAccountSecurityNotification({ to, firstName, action }) {
  const template = wrapTemplate({
    subject: 'Hotel Elara account security notification',
    title: 'Account security notice',
    intro: `Dear ${firstName || 'Guest'}, ${action || 'an account security event'} was recorded.`,
  });
  return sendEmail({ to, subject: template.subject, text: template.text, html: template.html });
}

function formatBookingRoomSummary(booking) {
  if (Array.isArray(booking.rooms) && booking.rooms.length > 0) {
    return booking.rooms.map((room) => room.roomName || room.roomId).join(', ');
  }
  return booking.roomName || 'Suite';
}

export async function sendBookingConfirmation({ to, firstName, booking }) {
  const roomSummary = formatBookingRoomSummary(booking);
  const currency = booking.pricing?.currency || booking.currency || 'INR';
  const totalAmount = booking.pricing?.totalAmount ?? booking.totalPrice;
  const razorpayTxnId = booking.razorpayTransactionId || booking.razorpayPaymentId;
  const bodyRows = [
    ['Booking reference', booking.bookingId],
    ...(booking.invoiceId ? [['Invoice ID', booking.invoiceId]] : []),
    ...(razorpayTxnId ? [['Razorpay transaction ID', razorpayTxnId]] : []),
    ['Room(s)', roomSummary],
    ['Check-in', formatDateDDMMYYYY(booking.checkIn)],
    ['Check-out', formatDateDDMMYYYY(booking.checkOut)],
    ['Guests', booking.guestCount],
    ...(booking.pricing?.discountAmount
      ? [['Promo discount', `-${formatCurrency(booking.pricing.discountAmount, currency)}`]]
      : []),
    ...(booking.pricing?.taxAmount
      ? [['Taxes (GST)', formatCurrency(booking.pricing.taxAmount, currency)]]
      : []),
    ...(booking.pricing?.serviceFeeAmount
      ? [['Service fee', formatCurrency(booking.pricing.serviceFeeAmount, currency)]]
      : []),
    ['Total', formatCurrency(totalAmount, currency)],
    ...(booking.cancellationPolicy?.summary
      ? [['Cancellation policy', formatDateTextDDMMYYYY(booking.cancellationPolicy.summary)]]
      : []),
  ];
  const template = wrapTemplate({
    subject: `Booking confirmed - ${roomSummary}`,
    title: 'Your booking is confirmed',
    intro: `Dear ${firstName || 'Guest'}, your stay at Hotel Elara is confirmed.`,
    bodyRows,
  });
  return sendEmail({ to, subject: template.subject, text: template.text, html: template.html });
}

export async function sendBookingModification({ to, firstName, booking }) {
  const roomSummary = formatBookingRoomSummary(booking);
  const currency = booking.pricing?.currency || booking.currency || 'INR';
  const totalAmount = booking.pricing?.totalAmount ?? booking.totalPrice;
  const template = wrapTemplate({
    subject: `Booking updated - ${roomSummary}`,
    title: 'Your booking has been updated',
    intro: `Dear ${firstName || 'Guest'}, your Hotel Elara reservation details have been updated.`,
    bodyRows: [
      ['Booking reference', booking.bookingId],
      ['Room(s)', roomSummary],
      ['Check-in', formatDateDDMMYYYY(booking.checkIn)],
      ['Check-out', formatDateDDMMYYYY(booking.checkOut)],
      ['Guests', booking.guestCount],
      ['Updated total', formatCurrency(totalAmount, currency)],
    ],
  });
  return sendEmail({ to, subject: template.subject, text: template.text, html: template.html });
}

export async function sendBookingReminder({ to, firstName, booking }) {
  const roomSummary = formatBookingRoomSummary(booking);
  const template = wrapTemplate({
    subject: `Upcoming stay reminder - ${roomSummary}`,
    title: 'Your stay at Hotel Elara is approaching',
    intro: `Dear ${firstName || 'Guest'}, we look forward to welcoming you to Hotel Elara soon.`,
    bodyRows: [
      ['Booking reference', booking.bookingId],
      ['Room(s)', roomSummary],
      ['Check-in', `${formatDateDDMMYYYY(booking.checkIn)} (from 14:00)`],
      ['Check-out', `${formatDateDDMMYYYY(booking.checkOut)} (by 11:00)`],
      ['Guests', booking.guestCount],
      ...(booking.cancellationPolicy?.summary
        ? [['Cancellation policy', formatDateTextDDMMYYYY(booking.cancellationPolicy.summary)]]
        : []),
    ],
  });
  return sendEmail({ to, subject: template.subject, text: template.text, html: template.html });
}

export async function sendBookingCancellation({ to, firstName, booking }) {
  const roomSummary = formatBookingRoomSummary(booking);
  const currency = booking.pricing?.currency || booking.currency || 'INR';
  const template = wrapTemplate({
    subject: `Booking cancelled - ${roomSummary}`,
    title: 'Your booking was cancelled',
    intro: `Dear ${firstName || 'Guest'}, your Hotel Elara booking has been cancelled.`,
    bodyRows: [
      ['Booking reference', booking.bookingId],
      ['Room(s)', roomSummary],
      ['Check-in', formatDateDDMMYYYY(booking.checkIn)],
      ['Check-out', formatDateDDMMYYYY(booking.checkOut)],
      ...(booking.cancellation?.penaltyAmount > 0
        ? [['Cancellation fee', formatCurrency(booking.cancellation.penaltyAmount, currency)]]
        : []),
    ],
  });
  return sendEmail({ to, subject: template.subject, text: template.text, html: template.html });
}

export async function sendBookingStatusUpdate({ to, firstName, booking, status }) {
  const roomSummary = formatBookingRoomSummary(booking);
  const template = wrapTemplate({
    subject: `Booking update - ${roomSummary}`,
    title: 'Booking status updated',
    intro: `Dear ${firstName || 'Guest'}, your booking status is now ${status}.`,
    bodyRows: [['Room(s)', roomSummary], ['Check-in', formatDateDDMMYYYY(booking.checkIn)], ['Check-out', formatDateDDMMYYYY(booking.checkOut)], ['Status', status]],
  });
  return sendEmail({ to, subject: template.subject, text: template.text, html: template.html });
}

export async function sendEmailEvent(event) {
  const data = { to: event.recipientEmail, firstName: event.recipientName || 'Guest', ...(event.payload || {}) };
  switch (event.eventType) {
    case 'BOOKING_CONFIRMED': return sendBookingConfirmation({ ...data, booking: data.booking || data });
    case 'BOOKING_CANCELLED': return sendBookingCancellation({ ...data, booking: data.booking || data });
    case 'BOOKING_MODIFIED': return sendBookingModification({ ...data, booking: data.booking || data });
    case 'PASSWORD_RESET_REQUESTED': return sendRegistrationOtp({ ...data, purpose: 'password-reset' });
    case 'PASSWORD_CHANGED': return sendPasswordResetConfirmation(data);
    case 'PAYMENT_CAPTURED': return sendEventTemplate({ ...data, subject: 'Payment received - Hotel Elara', title: 'Payment received', intro: 'Your payment was accepted by Hotel Elara.', bodyRows: [['Booking reference', data.bookingId || data.booking?.bookingId], ...(data.amount ? [['Amount', formatCurrency(data.amount, data.currency || 'INR')]] : [])] });
    case 'PAYMENT_FAILED': return sendEventTemplate({ ...data, subject: 'Payment issue - Hotel Elara', title: 'Payment was not completed', intro: 'Hotel Elara could not confirm the payment for your booking.', bodyRows: [['Booking reference', data.bookingId || data.booking?.bookingId]] });
    case 'REFUND_CREATED': return sendEventTemplate({ ...data, subject: 'Refund created - Hotel Elara', title: 'Your refund was created', intro: 'A refund has been created for your Hotel Elara booking.', bodyRows: [['Booking reference', data.bookingId || data.booking?.bookingId], ...(data.amount ? [['Refund amount', formatCurrency(data.amount, data.currency || 'INR')]] : [])] });
    case 'EMAIL_ADDED': return sendAccountSecurityNotification({ ...data, action: 'A new email address was added to your account.' });
    case 'EMAIL_UPDATED': return sendAccountSecurityNotification({ ...data, action: 'Your email address was updated.' });
    case 'MOBILE_NUMBER_ADDED': return sendAccountSecurityNotification({ ...data, action: 'A mobile number was added to your account.' });
    case 'MOBILE_NUMBER_UPDATED': return sendAccountSecurityNotification({ ...data, action: 'Your mobile number was updated.' });
    case 'PROFILE_UPDATED': return sendAccountSecurityNotification({ ...data, action: 'Your profile details were updated.' });
    case 'SECURITY_SETTINGS_UPDATED': return sendAccountSecurityNotification({ ...data, action: 'Your security settings were updated.' });
    case 'LOGIN_SECURITY_ALERT':
    case 'ADMIN_ACCOUNT_CHANGE': return sendAccountSecurityNotification({ ...data, action: data.action || 'An account security event was recorded.' });
    default: throw Object.assign(new Error('Invalid email event type.'), { code: 'INVALID_EMAIL_EVENT' });
  }
}
async function sendEventTemplate({ to, firstName, subject, title, intro, bodyRows = [] }) {
  const template = wrapTemplate({ subject, title, intro: `Dear ${firstName || 'Guest'}, ${intro}`, bodyRows });
  return sendEmail({ to, subject: template.subject, text: template.text, html: template.html });
}
