# modules/bookings

A booking is created when the client accepts a quote, with a 4-digit code only the client sees (`BookingCode`). It is booked (`SCHEDULED`), under way (`startedAt` set) and completed.

- **Starting** (`start`): the professional types the code, only on the booked day (Brasília), and only that starts a service. After 5 wrong ones it pauses for 15 minutes. A booked day that ends without it is a `NO_SHOW`, "Não realizado" (`processNotStarted`, every minute).
- **Finishing**, by either side, once under way. The client's (`confirm`, or their review) completes it at once. The professional's (`done`) frees their slot at once, opens the reviews and gives the client 3 days to answer.
- **"Ainda não terminou"** (`not-done`): under way again. The slot stays free, so a client cannot hold the professional's schedule.
- **By itself**: completed 3 days after the professional finished it, or 30 days after it started when nobody did, with a reminder every week (`processAutoComplete`, `processReminders`, hourly).
- **Cancelling** (`cancel`), by either side with a reason, booked or under way. Not while the client is asked whether it finished. The order is cancelled, and the client can reopen it (`POST /orders/:id/reopen`).

`blamedId` says whose percentage of kept services ("96% dos serviços cumpridos", `kept-services.ts`, shown from 5 services) one that did not happen lowers: who cancelled, or the professional when the client cancelled after 30 minutes without the code or the day ended without it. Nothing else happens to anyone: no reports, no suspension. Payment is outside the app, so there is no fee.

`processDayReminders` tells both when to use the code: at the booked time, when the professional is 30 minutes late (client) and at 20h (or an hour after the booked time, when later).
