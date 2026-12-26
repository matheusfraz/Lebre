# modules/orders

Order lifecycle (open, negotiating, closed, in progress, completed, cancelled, expired), direct orders with a 4 h deadline (the professional can refuse with a reason, freeing the client at once; so does the client rejecting its only quote), photos, address privacy and the no-quote escalation (2 h, 24 h, 72 h).

A professional without a subscription sees in `GET /orders/available` only the direct orders that still wait for their answer; `GET /orders/nearby-count` gives how many orders their city and categories had in the last 7 days, only the number.

Waves: the first wave goes to the 8 best-ranked professionals of the city, the second to all of them 2 h after the first wave went out (`waveStartedAt`), not after the order was created. Renewing an order, opening a direct order to everyone and reopening it after the professional cancelled or did not show up each release a new first wave, so it gets its 2 h again and rings again the professionals who saw it before and can still quote it (not one who refused it, had the service or has a quote that counts).

The client says until when they want the service: as soon as possible (no last day, nothing else changes) or within 3, 7 or 30 days (`startWithinDays`). `startBy` is the end of that last day in Brasília. A quote proposes one day and hour, never after it, and accepting the quote books it. Whenever the order starts over (renewed, opened to everyone, reopened after a cancelled or missed service) the days count again from then. If the last day ends with nobody chosen, the order expires (`processPassedDeadlines`).

Quotes whose proposed start passed without an answer become EXPIRED (`processPassedStarts`): they cannot be accepted, free their place among the 5, and the professional is told and can send another time in place of the old one. A direct order then gives that professional a new deadline.
