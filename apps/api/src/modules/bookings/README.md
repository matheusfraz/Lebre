# modules/bookings

A booking is created when the client accepts a quote. It has two steps: booked (`SCHEDULED`) and completed. There is no "start".

- **Finishing**, by either side, from the start of the booked day (Brasília). The client's (`confirm`) completes it at once. The professional's (`done`) frees their slot at once and gives the client 3 days to disagree.
- **"Ainda não terminou"** (`not-done`): once per service. The professional finishes again when it is; the slot stays free, so a client cannot hold their schedule.
- **By itself**: completed 3 days after the professional finished it, or 7 days after the booked time when nobody did (`processAutoComplete`, hourly). No service stays booked forever.
- **"Não veio"** (`incidents`, `NO_SHOW`): after the booked time, even if the professional finished it. Ends the service and reopens the order. The client's word alone never counts against the professional (`NoShowsService`): they have 24 h to answer **"Eu fui"** (`contest`). Not answered, it counts; contested, the admin panel decides (`/admin/no-shows`). No-shows that count, from 2 different clients in 30 days, suspend the professional from open orders for 7 days. One the admin dismissed lets the professional review the client.

Cancelling needs a reason, and is not possible after the professional finished the service. Payment happens outside the app, so there is no fee: when the client cancels, it counts in their history (professionals see the count on the client's next orders) and the professional can review them.
