-- CreateTable
CREATE TABLE "favorite_professionals" (
    "client_id" UUID NOT NULL,
    "professional_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorite_professionals_pkey" PRIMARY KEY ("client_id","professional_id")
);

-- CreateIndex
CREATE INDEX "favorite_professionals_professional_id_idx" ON "favorite_professionals"("professional_id");

-- AddForeignKey
ALTER TABLE "favorite_professionals" ADD CONSTRAINT "favorite_professionals_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorite_professionals" ADD CONSTRAINT "favorite_professionals_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "professional_profiles"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;
