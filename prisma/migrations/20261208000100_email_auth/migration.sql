-- Additive only; historical accounts remain explicitly unverified.
ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
 ADD COLUMN "emailAuthLinkHash" TEXT,
 ADD COLUMN "emailAuthCodeHash" TEXT,
 ADD COLUMN "emailAuthExpiresAt" TIMESTAMP(3),
 ADD COLUMN "emailAuthPurpose" TEXT,
 ADD COLUMN "emailAuthSessionHash" TEXT,
 ADD COLUMN "emailAuthVersion" INTEGER,
 ADD COLUMN "emailAuthAttempts" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "User_emailAuthLinkHash_key" ON "User"("emailAuthLinkHash");
