# modules/orders

Order lifecycle (open, negotiating, closed, in progress, completed, cancelled, expired), direct orders with a 4 h deadline (the professional can refuse with a reason, freeing the client at once), photos, address privacy and the no-quote escalation (2 h, 24 h, 72 h).

Waves: the first wave goes to the 8 best-ranked professionals of the city, the second to all of them 2 h after the first wave went out (`waveStartedAt`), not after the order was created. Renewing an order, opening a direct order to everyone and reopening it after the professional cancelled or did not show up each release a new first wave, so it gets its 2 h again.
