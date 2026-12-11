# modules/professionals

Professional profile: categories (`PUT /professionals/me/categories`: active categories only, repeats ignored), the one served city they work in (clients see the professionals of the city they are looking at), slot plan, status (available, busy, suspended), identity verification, client search and favorites (the heart on the profile, listed on the client home). Sending the verification documents needs a phone confirmed by SMS only while `BusinessRules.PHONE_SMS_VERIFICATION` is on (off for now): the admin reviews the document and the selfie by hand. `CapacityService` keeps the Busy status in sync with the 3 or 6 job cap.

The CPF belongs to this module (`cpf.ts`): validated, encrypted with the user id bound to it, and stored with a lookup hash so the same CPF cannot verify two accounts. Other modules ask `ProfessionalsService.getCpf` instead of reading the column.
