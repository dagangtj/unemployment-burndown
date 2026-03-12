import sgMail from '@sendgrid/mail'
import logger from './logger.mjs'
import { getSecret } from './secrets.mjs'

/** Escape HTML special characters to prevent XSS in email templates. */
export function escapeHtml(str) {
  if (typeof str !== 'string') return ''
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const FROM_EMAIL = process.env.SENDGRID_FROM_EMAIL || 'noreply@example.com'
const APP_URL = process.env.APP_URL || 'http://localhost:5173'

let _sgInitialized = false

/**
 * Lazily initializes SendGrid with the API key from Secrets Manager.
 * Returns the API key (or empty string if not configured).
 */
async function ensureSendGrid() {
  if (_sgInitialized) return _sgInitialized
  const apiKey = await getSecret('SENDGRID_API_KEY')
  if (apiKey) {
    sgMail.setApiKey(apiKey)
    _sgInitialized = apiKey
  } else {
    _sgInitialized = ''
  }
  return _sgInitialized
}

export async function sendPasswordResetEmail(toEmail, resetToken) {
  const resetUrl = `${APP_URL}/reset-password?token=${resetToken}`
  const apiKey = await ensureSendGrid()

  if (!apiKey) {
    logger.info(
      { email: toEmail, resetUrl },
      'DEV MODE: Password reset link (not sent via email)',
    )
    return
  }

  await sgMail.send({
    to: toEmail,
    from: FROM_EMAIL,
    subject: 'Reset your Financial Burndown password',
    text: [
      'You requested a password reset for your Financial Burndown account.',
      '',
      `Click here to reset your password: ${resetUrl}`,
      '',
      'This link expires in 1 hour. If you did not request this, you can safely ignore this email.',
    ].join('\n'),
    html: [
      '<p>You requested a password reset for your Financial Burndown account.</p>',
      `<p><a href="${escapeHtml(resetUrl)}">Click here to reset your password</a></p>`,
      '<p>This link expires in 1 hour. If you did not request this, you can safely ignore this email.</p>',
    ].join(''),
  })
}

export async function sendInviteEmail(toEmail, inviterEmail, orgName, inviteUrl) {
  const apiKey = await ensureSendGrid()

  if (!apiKey) {
    logger.info(
      { email: toEmail, inviterEmail, orgName, inviteUrl },
      'DEV MODE: Household invite link (not sent via email)',
    )
    return
  }

  await sgMail.send({
    to: toEmail,
    from: FROM_EMAIL,
    subject: `You've been invited to join ${escapeHtml(orgName)} on Financial Burndown`,
    text: [
      `${inviterEmail} has invited you to join the "${orgName}" household on Financial Burndown.`,
      '',
      `Click here to accept the invite: ${inviteUrl}`,
      '',
      'This invite expires in 7 days. You will need to set up two-factor authentication (SMS) during signup.',
    ].join('\n'),
    html: [
      `<p><strong>${escapeHtml(inviterEmail)}</strong> has invited you to join the <strong>"${escapeHtml(orgName)}"</strong> household on Financial Burndown.</p>`,
      `<p><a href="${escapeHtml(inviteUrl)}" style="display:inline-block;padding:12px 24px;background:#3b82f6;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">Accept Invite</a></p>`,
      '<p style="color:#999;font-size:12px;">This invite expires in 7 days. You will need to set up two-factor authentication (SMS) during signup.</p>',
    ].join(''),
  })
}
