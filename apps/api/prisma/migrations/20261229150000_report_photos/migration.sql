-- Up to 3 optional images in a report. Files live in the private bucket and are deleted some days after the report is closed.
ALTER TABLE "reports" ADD COLUMN "photo_paths" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "photos_deleted_at" TIMESTAMP(3);
