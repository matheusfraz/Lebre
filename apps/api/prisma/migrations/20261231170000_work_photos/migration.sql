-- Photos of finished work on the profile of a professional, and the one a report is about.
-- CreateTable
CREATE TABLE "work_photos" (
    "id" UUID NOT NULL,
    "professional_id" UUID NOT NULL,
    "photo_path" TEXT NOT NULL,
    "thumb_path" TEXT NOT NULL,
    "caption" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "work_photos_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "reports" ADD COLUMN     "work_photo_id" UUID;

-- CreateIndex
CREATE INDEX "work_photos_professional_id_idx" ON "work_photos"("professional_id");

-- CreateIndex
CREATE INDEX "reports_work_photo_id_idx" ON "reports"("work_photo_id");

-- AddForeignKey
ALTER TABLE "work_photos" ADD CONSTRAINT "work_photos_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "professional_profiles"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_work_photo_id_fkey" FOREIGN KEY ("work_photo_id") REFERENCES "work_photos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Only the API reads this table, never Supabase's public API.
ALTER TABLE "work_photos" ENABLE ROW LEVEL SECURITY;
