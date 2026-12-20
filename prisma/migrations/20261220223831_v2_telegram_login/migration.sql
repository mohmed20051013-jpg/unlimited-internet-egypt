-- AlterTable
ALTER TABLE "votes" ADD COLUMN     "telegram_id" VARCHAR(32);

-- CreateIndex
CREATE UNIQUE INDEX "votes_telegram_id_key" ON "votes"("telegram_id");

-- CreateIndex
CREATE INDEX "votes_telegram_id_idx" ON "votes"("telegram_id");

