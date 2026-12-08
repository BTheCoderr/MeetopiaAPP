import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto'
import { passwordResetConfig } from './passwordResetEmail'

export function emailAuthConfig(env: NodeJS.ProcessEnv = process.env) {
  const secret = env.MEETOPIA_EMAIL_AUTH_SECRET?.trim()
  const mail = passwordResetConfig(env)
  if (env.MEETOPIA_EMAIL_AUTH_ENABLED !== 'true' || !secret || secret.length < 32 || !mail || mail.provider !== 'brevo' || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(mail.from)) return null
  // Only the canonical production origin or an explicitly isolated environment.
  if (env.MEETOPIA_DEPLOY_ENV !== 'staging' && mail.origin !== 'https://meetopia-live.netlify.app') return null
  return { secret, mail }
}
export const hashLink = (token: string) => createHash('sha256').update(token).digest('hex')
export const hashCode = (secret: string, userId: string, code: string) => createHmac('sha256', secret).update('meetopia-email-code:' + userId + ':' + code).digest('hex')
export const clearEmailChallenge = { emailAuthLinkHash: null, emailAuthCodeHash: null, emailAuthExpiresAt: null, emailAuthPurpose: null, emailAuthSessionHash: null, emailAuthVersion: null, emailAuthAttempts: 0 }
export function newEmailChallenge(secret: string, userId: string, purpose: 'signin' | 'verify', version: number, sessionId?: string) {
  const token = randomBytes(32).toString('hex')
  const code = randomInt(0, 1000000).toString().padStart(6, '0')
  return { token, code, data: {
    emailAuthLinkHash: hashLink(token), emailAuthCodeHash: hashCode(secret,userId,code),
    emailAuthExpiresAt: new Date(Date.now() + 10 * 60 * 1000), emailAuthPurpose: purpose,
    emailAuthSessionHash: purpose === 'verify' && sessionId ? hashLink(sessionId) : null,
    emailAuthVersion: version, emailAuthAttempts: 0,
  } }
}
