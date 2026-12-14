# src/lib

App clients and integrations:

- API HTTP client (sends the Supabase token on every call)
- Supabase SDK, used only for sign-in and signed photo uploads
- Socket.IO connection
- push token registration (Expo Push)

`photo-picker.ts` has the gallery options for every uploaded photo: on iOS they ask for a JPEG (`Compatible`), since the picker otherwise returns an iPhone photo as HEIC, which Android cannot show.

`format.ts` has `personName`, `personFirstName` and `isDeleted`: every screen that shows another person goes through them, so someone who deleted the account reads "Conta excluída" everywhere (chat list and chat, services, orders, quotes, Trabalho, reviews).

