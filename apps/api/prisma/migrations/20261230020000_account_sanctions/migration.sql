-- Warnings, suspensions and bans given on the admin site, and where each account stands now.
-- CreateEnum
CREATE TYPE "SanctionKind" AS ENUM ('WARNING', 'SUSPENSION', 'BAN');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "banned_at" TIMESTAMP(3),
ADD COLUMN     "suspended_until" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "account_sanctions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "SanctionKind" NOT NULL,
    "reason" TEXT NOT NULL,
    "ends_at" TIMESTAMP(3),
    "report_id" UUID,
    "admin_id" UUID NOT NULL,
    "seen_at" TIMESTAMP(3),
    "lifted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_sanctions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "account_sanctions_user_id_created_at_idx" ON "account_sanctions"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "account_sanctions" ADD CONSTRAINT "account_sanctions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Only the API reads it (service connection): closed to Supabase's own REST API, like the other tables.
ALTER TABLE "account_sanctions" ENABLE ROW LEVEL SECURITY;
