# modules/orders

Order lifecycle (open, negotiating, closed, in progress, completed, cancelled, expired), direct orders with a 4 h deadline (the professional can refuse with a reason, freeing the client at once; so does the client rejecting its only quote), photos, address privacy and the no-quote escalation (2 h, 24 h, 72 h).

A professional without a subscription sees in `GET /orders/available` only the direct orders that still wait for their answer; `GET /orders/nearby-count` gives how many orders their city and categories had in the last 7 days, only the number.

Waves: the first wave goes to the 8 best-ranked professionals of the city, the second to all of them 2 h after the first wave went out (`waveStartedAt`), not after the order was created. Renewing an order, opening a direct order to everyone and reopening it after the professional cancelled or did not show up each release a new first wave, so it gets its 2 h again.

Urgent orders (`urgent.ts`): an order has no deadline of its own, unless the client marks it as urgent. Then the service must start within 24 h of the order (`urgentUntil`; quotes with a later start are refused), one at a time per client, and everyone nearby is called after 30 min without quotes instead of 2 h. When the 24 h end without anyone hired, the minute job turns it into a normal order, keeps its quotes and tells the client.
