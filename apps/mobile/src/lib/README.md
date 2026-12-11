# src/lib

App clients and integrations:

- API HTTP client (sends the Supabase token on every call)
- Supabase SDK, used only for sign-in and signed photo uploads
- Socket.IO connection
- push token registration (Expo Push)

`format.ts` has `personName`, `personFirstName` and `isDeleted`: every screen that shows another person goes through them, so someone who deleted the account reads "Conta excluída" everywhere (chat list and chat, services, orders, quotes, Trabalho, reviews).

