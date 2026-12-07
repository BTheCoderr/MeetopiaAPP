ALTER TABLE "User" ADD COLUMN "moderationStatus" TEXT NOT NULL DEFAULT 'ACTIVE', ADD COLUMN "moderationVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD CONSTRAINT "User_moderationStatus_check" CHECK ("moderationStatus" IN ('ACTIVE','SUSPENDED','BANNED'));
CREATE TABLE "ModerationAction" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "reportId" TEXT NOT NULL,
 "previousStatus" TEXT NOT NULL,
 "nextStatus" TEXT NOT NULL,
 "reason" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ModerationAction_userId_createdAt_idx" ON "ModerationAction"("userId","createdAt");
ALTER TABLE "ModerationAction" ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE "ModerationAction" FROM anon, authenticated;
