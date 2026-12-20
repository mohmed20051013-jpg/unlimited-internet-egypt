-- AlterTable
ALTER TABLE "admin_users" ADD COLUMN     "totp_last_step" INTEGER;

-- AlterTable
ALTER TABLE "verification_tokens" ADD COLUMN     "ip_hash" TEXT;

-- CreateIndex
CREATE INDEX "verification_tokens_phone_hash_created_at_idx" ON "verification_tokens"("phone_hash", "created_at");

-- CreateIndex
CREATE INDEX "verification_tokens_ip_hash_created_at_idx" ON "verification_tokens"("ip_hash", "created_at");
