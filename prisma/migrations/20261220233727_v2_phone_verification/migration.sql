-- CreateEnum
CREATE TYPE "PhoneChallengeStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED');

-- AlterEnum
ALTER TYPE "VerificationMethod" ADD VALUE 'TELEGRAM_CONTACT';

-- AlterTable
ALTER TABLE "votes" ADD COLUMN     "phone_verified" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "phone_challenges" (
    "id" UUID NOT NULL,
    "token" VARCHAR(48) NOT NULL,
    "status" "PhoneChallengeStatus" NOT NULL DEFAULT 'PENDING',
    "phone_hash" VARCHAR(64),
    "telegram_id" VARCHAR(32),
    "country" VARCHAR(4),
    "ip_hash" VARCHAR(64),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "verified_at" TIMESTAMP(3),

    CONSTRAINT "phone_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "phone_challenges_token_key" ON "phone_challenges"("token");

-- CreateIndex
CREATE INDEX "phone_challenges_created_at_idx" ON "phone_challenges"("created_at");

-- CreateIndex
CREATE INDEX "phone_challenges_status_expires_at_idx" ON "phone_challenges"("status", "expires_at");

