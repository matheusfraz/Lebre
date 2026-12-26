# modules/quotes

Sending, accepting, rejecting and withdrawing quotes. In an open order the client only chooses: accepting one rejects the others. If the 5 places are taken and none will do, `POST /orders/:id/quotes/dismiss` refuses all of them at once and the order goes to the other professionals of the city. Rejecting a single quote is the answer to a direct order. The cap of 5 quotes per order and the professional's job cap are checked in a transaction with row locks.

A quote offers up to 5 days and hours (`quote_starts`), none twice and all within the order's deadline. The client picks one of them when accepting, and that is what gets booked. An hour the professional already has a service booked for cannot be offered, and leaves the quotes that offered it (`starts.ts`); the hours next to it stay, because the app does not know how long a service takes. A quote expires when the last option is gone.

`GET /quotes/mine` lists the quotes the professional sent, with the order each one answers and the client's name only (no phone or full address before a booking). The app shows them in the "Trabalho" tab.

One quote per professional per order. When the order is reopened (after the hired professional cancelled or did not show up), a quote rejected or withdrawn before that no longer counts (`stale-quote.ts`): the professional sees the order again and a new quote takes the old one's place. The professional who had the service does not.
