import nodemailer from 'nodemailer';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

let transporter;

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
  const {
    provider,
    host,
    port,
    secure,
    user,
    pass,
    from,
  } = environment.smtp;
  const hostSetting = provider === 'brevo' ? 'BREVO_SMTP_HOST' : 'SMTP_HOST';
  const userSetting = provider === 'brevo' ? 'BREVO_SMTP_USER' : 'SMTP_USER';
  const passSetting = provider === 'brevo' ? 'BREVO_SMTP_KEY' : 'SMTP_PASS';
  if (!environment.email.enabled) {
    throw new AppError(503, 'Email delivery is disabled.', 'EMAIL_DELIVERY_DISABLED');
  }
  const missing = [];
  if (!host) missing.push(hostSetting);
  if (!from) missing.push('SMTP_FROM');
  if (!user) missing.push(userSetting);
  if (!pass) missing.push(passSetting);
  if (missing.length) {
    throw new AppError(
      503,
      `SMTP configuration is incomplete: ${missing.join(', ')}.`,
      'EMAIL_CONFIGURATION_ERROR'
    );
  }
  if (port === 587 && secure) {
    throw new AppError(
      503,
      'SMTP secure mode must be false when using STARTTLS on port 587.',
      'EMAIL_CONFIGURATION_ERROR'
    );
  }
  if (port === 465 && !secure) {
    throw new AppError(
      503,
      'SMTP secure mode must be true when using implicit TLS on port 465.',
      'EMAIL_CONFIGURATION_ERROR'
    );
  }
  return { host, port, secure, user, pass, from };
}

export function createSmtpTransporter(config = requireEmailConfiguration()) {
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

export async function verifySmtpConnection() {
  if (!environment.email.enabled) return { verified: false, reason: 'disabled' };
  try {
    await getSmtpTransporter().verify();
    return { verified: true };
  } catch (error) {
    throw smtpDeliveryError(error);
  }
}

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
  if (!to) throw new AppError(400, 'An email recipient is required.', 'EMAIL_RECIPIENT_REQUIRED');
  const config = requireEmailConfiguration();
  let result;
  try {
    result = await getSmtpTransporter().sendMail({
      from: { name: environment.smtp.fromName, address: config.from },
      to,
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
  return { messageId: result.messageId, accepted: result.accepted };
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

export async function sendBookingConfirmation({ to, firstName, booking }) {
  const template = wrapTemplate({
    subject: `Booking confirmed - ${booking.roomName}`,
    title: 'Your booking is confirmed',
    intro: `Dear ${firstName || 'Guest'}, your stay at Hotel Elara is confirmed.`,
    bodyRows: [
      ['Room', booking.roomName],
      ['Check-in', booking.checkIn],
      ['Check-out', booking.checkOut],
      ['Guests', booking.guestCount],
      ['Total', `${booking.currency || 'USD'} ${booking.totalPrice}`],
    ],
  });
  return sendEmail({ to, subject: template.subject, text: template.text, html: template.html });
}

export async function sendBookingCancellation({ to, firstName, booking }) {
  const template = wrapTemplate({
    subject: `Booking cancelled - ${booking.roomName}`,
    title: 'Your booking was cancelled',
    intro: `Dear ${firstName || 'Guest'}, your Hotel Elara booking has been cancelled.`,
    bodyRows: [['Room', booking.roomName], ['Check-in', booking.checkIn], ['Check-out', booking.checkOut]],
  });
  return sendEmail({ to, subject: template.subject, text: template.text, html: template.html });
}

export async function sendBookingStatusUpdate({ to, firstName, booking, status }) {
  const template = wrapTemplate({
    subject: `Booking update - ${booking.roomName}`,
    title: 'Booking status updated',
    intro: `Dear ${firstName || 'Guest'}, your booking status is now ${status}.`,
    bodyRows: [['Room', booking.roomName], ['Check-in', booking.checkIn], ['Check-out', booking.checkOut], ['Status', status]],
  });
  return sendEmail({ to, subject: template.subject, text: template.text, html: template.html });
}
