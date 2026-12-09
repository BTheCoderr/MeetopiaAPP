import { createHash } from 'crypto'
import { prisma } from './prisma'

// Per-account failed sign-in limit, stored in the existing server-only
// "PasswordResetBudget" table (no migration needed). The bucket key is a
// one-way hash of the account id, never an email, username or IP address.
// Only failures create a row; a successful sign-in deletes it.
const LIMIT = 10
const WINDOW_MS = 15 * 60 * 1000

const bucketFor = (userId: string) => 'signin-fail:' + createHash('sha256').update(userId).digest('hex').slice(0, 40)
const windowStart = () => new Date(Math.floor(Date.now() / WINDOW_MS) * WINDOW_MS)

export async function signinLocked(userId: string): Promise<boolean> {
  const row = await prisma.passwordResetBudget.findUnique({ where: { bucket: bucketFor(userId) } })
  return Boolean(row && row.windowStart.getTime() === windowStart().getTime() && row.count >= LIMIT)
}

export async function recordSigninFailure(userId: string): Promise<void> {
  const bucket = bucketFor(userId)
  const start = windowStart()
  await prisma.$executeRaw`
    INSERT INTO "PasswordResetBudget" ("bucket", "windowStart", "count")
    VALUES (${bucket}, ${start}, 1)
    ON CONFLICT ("bucket") DO UPDATE SET
      "count" = CASE WHEN "PasswordResetBudget"."windowStart" < EXCLUDED."windowStart" THEN 1
                     ELSE "PasswordResetBudget"."count" + 1 END,
      "windowStart" = EXCLUDED."windowStart"
  `
}

export async function clearSigninFailures(userId: string): Promise<void> {
  await prisma.passwordResetBudget.deleteMany({ where: { bucket: bucketFor(userId) } })
}

export const SIGNIN_LOCK_MESSAGE = 'Too many incorrect passwords. Wait 15 minutes or reset your password.'
