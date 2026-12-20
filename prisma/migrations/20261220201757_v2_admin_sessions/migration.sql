-- AlterTable
ALTER TABLE "admin_sessions" ADD COLUMN     "user_agent" VARCHAR(200);

-- CreateIndex
CREATE INDEX "admin_sessions_expires_at_idx" ON "admin_sessions"("expires_at");
