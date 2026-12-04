import nodemailer from 'nodemailer';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

let transporter;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function emailCopy(purpose) {
  const templates = {
    'verify-email': {
      subject: 'Verify your Hotel Elara account',
      title: 'Welcome to Hotel Elara',
      intro: 'Use this code to verify your email address and complete your guest account setup.',
    },
    'password-reset': {
      subject: 'Reset your Hotel Elara password',
      title: 'Password reset request',
      intro: 'Use this code to reset your Hotel Elara password. If you did not request this, you can ignore this email.',
    },
    'email-change': {
      subject: 'Verify your new Hotel Elara email address',
      title: 'Confirm your new email address',
      intro: 'Use this code to confirm the new email address for your Hotel Elara account.',
    },
  };
  return templates[purpose] || templates['verify-email'];
}

function getTransporter() {
  const { host, port, secure, user, pass } = environment.smtp;
  if (!host || !environment.smtp.from || (user && !pass)) {
    throw new AppError(503, 'Email delivery is not configured.', 'EMAIL_DELIVERY_UNAVAILABLE');
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      ...(user ? { auth: { user, pass } } : {}),
    });
  }
  return transporter;
}

export async function sendOtpEmail({ to, firstName, code, purpose }) {
  const copy = emailCopy(purpose);
  const safeName = escapeHtml(firstName || 'Guest');
  const result = await getTransporter().sendMail({
    from: {
      name: environment.smtp.fromName,
      address: environment.smtp.from,
    },
    to,
    subject: copy.subject,
    text: `${copy.title}\n\n${copy.intro}\n\nYour verification code is ${code}. It expires in five minutes. Never share this code with anyone.`,
    html: [
      '<div style="font-family:Arial,sans-serif;color:#20352c;max-width:560px;margin:0 auto;padding:32px">',
      `<p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#718075">${escapeHtml(environment.smtp.fromName)}</p>`,
      `<h1 style="font-size:26px;font-weight:500">${copy.title}</h1>`,
      `<p style="font-size:15px;line-height:1.6">Dear ${safeName}, ${copy.intro}</p>`,
      `<p style="font-size:30px;letter-spacing:8px;font-weight:600;background:#f4f2ec;padding:18px;text-align:center">${escapeHtml(code)}</p>`,
      '<p style="font-size:13px;line-height:1.6;color:#68756d">This code expires in five minutes. Hotel Elara staff will never ask you to share it.</p>',
      '</div>',
    ].join(''),
  });

  if (!result.accepted?.length) {
    throw new AppError(503, 'Email delivery could not be confirmed.', 'EMAIL_DELIVERY_UNAVAILABLE');
  }
  return { messageId: result.messageId };
}
