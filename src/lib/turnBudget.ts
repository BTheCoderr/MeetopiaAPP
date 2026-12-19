import { createHash } from 'node:crypto'
import { prisma } from './prisma'

// Hashed account buckets avoid storing account ids. One row per account, reset each window.
async function take(bucket: string, start: Date, limit: number) {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "PasswordResetBudget" ("bucket", "windowStart", "count")
    VALUES (${bucket}, ${start}, 1)
    ON CONFLICT ("bucket") DO UPDATE SET
      "windowStart" = EXCLUDED."windowStart",
      "count" = CASE WHEN "PasswordResetBudget"."windowStart" < EXCLUDED."windowStart" THEN 1
                     ELSE "PasswordResetBudget"."count" + 1 END
    WHERE "PasswordResetBudget"."windowStart" < EXCLUDED."windowStart"
       OR ("PasswordResetBudget"."windowStart" = EXCLUDED."windowStart" AND "PasswordResetBudget"."count" < ${limit})
    RETURNING "count"
  `
  return rows.length === 1
}

/** Twelve relay issuances per account per five minutes, and 240 per minute for the whole site. */
export async function consumeTurnBudget(userId: string): Promise<boolean> {
  const account = 'turn-user-' + createHash('sha256').update(userId).digest('hex').slice(0, 24)
  const accountStart = new Date(Math.floor(Date.now() / 300000) * 300000)
  if (!(await take(account, accountStart, 12))) return false
  const siteStart = new Date(Math.floor(Date.now() / 60000) * 60000)
  return take('turn-minute', siteStart, 240)
}
