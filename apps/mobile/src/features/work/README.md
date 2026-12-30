# work

The "Trabalho" tab, shown to every professional. Before the admin approves the documents it says what is missing. When the subscription ends (cancelled and the paid days over, not paid after the grace days, free period over) nothing they had is taken away: "Orçamentos" and "Agenda" stay, and "Novos" shows `RenewSubscriptionCard` and only the direct orders that came before and still wait, with "Assinar para responder" in place of the quote. `WorkScreen` says under the title if the professional is free and how many of the services of the plan are taken, and has three cards (`TabCards`), one for each list: new orders ("Novos"), quotes sent with the client's answer ("Orçamentos", from `GET /quotes/mine`) and the schedule ("Agenda").

The lists say only what the order is, where and until when; the rest (stars of the client, photos, places left for quotes) is on the screen of the order, one tap away. A direct order is the exception: it has a card of its own (`DirectOrderCard`), with the time left to answer and the button to send the quote.

"Agenda" is the `Schedule` of `features/bookings`, the same one the client sees in Pedidos.

The rest of the app is the client app, the same for everyone. Pedidos holds what the person ordered as a client; for a professional it also opens with the direct orders waiting for their answer, the same cards as in "Novos", which lists them before the open ones. The tab icon shows how many direct orders wait.
