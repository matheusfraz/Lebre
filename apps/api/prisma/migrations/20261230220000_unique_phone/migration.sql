-- One account per phone number. It fails, changing nothing, while two accounts still share a number.
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");
