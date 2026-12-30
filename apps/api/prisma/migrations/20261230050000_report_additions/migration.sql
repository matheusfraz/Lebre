-- What the author adds to a report that is still open. Its images join the report's own list (3 in total).
-- CreateTable
CREATE TABLE "report_additions" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "details" TEXT,
    "photo_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_additions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "report_additions_report_id_created_at_idx" ON "report_additions"("report_id", "created_at");

-- AddForeignKey
ALTER TABLE "report_additions" ADD CONSTRAINT "report_additions_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "reports_author_id_target_id_idx" ON "reports"("author_id", "target_id");

-- Only the API reads it (service connection): closed to Supabase's own REST API, like the other tables.
ALTER TABLE "report_additions" ENABLE ROW LEVEL SECURITY;
