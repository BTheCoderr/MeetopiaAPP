import { sendPasswordResetEmail } from './passwordResetEmail'

// Alert delivery is supplemental. The Report table is the durable queue.
// No content, personal profile, or message transcript is sent via email.
export async function notifyModerator(reportId: string, transport: typeof fetch = fetch) {
  if (process.env.MEETOPIA_DEPLOY_ENV === 'ci' || process.env.REPORT_EMAIL_ENABLED !== 'true') return false
  const provider = process.env.REPORT_EMAIL_PROVIDER
  const key = (provider === 'smtp2go' ? process.env.SMTP2GO_API_KEY : provider === 'resend' ? process.env.RESEND_API_KEY : provider === 'brevo' ? process.env.BREVO_API_KEY : '')?.trim()
  const from = process.env.REPORT_FROM_EMAIL?.trim()
  const to = process.env.REPORT_NOTIFY_EMAIL?.trim()
  if ((provider !== 'smtp2go' && provider !== 'resend' && provider !== 'brevo') || !key || !from || !to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return false
  if (process.env.MEETOPIA_DEPLOY_ENV === 'staging' && to === 'ermias6822@gmail.com') return false
  return sendPasswordResetEmail({ provider, key, from, origin: '' }, {
    to, subject: 'Meetopia: new safety report',
    text: 'A report is waiting in the protected Meetopia moderation queue. Report ID: ' + reportId + '. Sign in to your moderator console to review it.',
  }, transport)
}
