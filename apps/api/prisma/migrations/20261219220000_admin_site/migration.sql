-- Admin site: who closed a report and why, and a history of what admins did (documents opened, professionals
-- approved or refused, reports closed). The history is only ever inserted into.
ALTER TABLE "reports" ADD COLUMN "reviewer_id" UUID,
ADD COLUMN "reviewed_at" TIMESTAMP(3),
ADD COLUMN "resolution_note" TEXT;

CREATE TABLE "admin_actions" (
    "id" UUID NOT NULL,
    "admin_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "subject_id" UUID,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_actions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "admin_actions_created_at_idx" ON "admin_actions"("created_at");
CREATE INDEX "admin_actions_subject_id_idx" ON "admin_actions"("subject_id");
