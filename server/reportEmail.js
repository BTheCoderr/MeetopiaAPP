// Explicit server-only provider selection. Never mail from CI or staging.
function reportEmailConfig(env = process.env) {
  if (env.MEETOPIA_DEPLOY_ENV === 'ci' || env.MEETOPIA_DEPLOY_ENV === 'staging' || env.REPORT_EMAIL_ENABLED !== 'true') return null;
  const provider = env.REPORT_EMAIL_PROVIDER;
  const key = (provider === 'brevo' ? env.BREVO_API_KEY : provider === 'resend' ? env.RESEND_API_KEY : '')?.trim();
  const from = env.REPORT_FROM_EMAIL?.trim(), to = env.REPORT_NOTIFY_EMAIL?.trim();
  const email = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
  if (!key || !from || !to || !email.test(to) || !email.test(from)) return null;
  return { provider, key, from, to };
}

async function sendReportAlert(config, reportId, durableConfigured, transport = fetch) {
  if (!config || !['brevo', 'resend'].includes(config.provider)) return false;
  const subject = 'Meetopia: new video safety report';
  // No profile, chat, socket identifiers, or user-supplied category in email.
  const text = 'A video safety report requires review.\nReport ID: ' + reportId + '\nReview via the protected signaling report queue.\n' + (durableConfigured ? 'Check report storage and delivery status.' : 'Warning: durable report storage is not configured.');
  const brevo = config.provider === 'brevo';
  try {
    const response = await transport(brevo ? 'https://api.brevo.com/v3/smtp/email' : 'https://api.resend.com/emails', {
      method: 'POST', redirect: 'error', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...(brevo ? { 'api-key': config.key } : { Authorization: 'Bearer ' + config.key }) },
      body: JSON.stringify(brevo ? { sender: { name: 'Meetopia', email: config.from }, to: [{ email: config.to }], subject, textContent: text, tags: ['meetopia-safety'] } : { from: config.from, to: [config.to], subject, text }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return false;
    const body = await response.json();
    return typeof (brevo ? body?.messageId : body?.id) === 'string' && Boolean(brevo ? body.messageId : body.id);
  } catch { return false; }
}
module.exports = { reportEmailConfig, sendReportAlert };
