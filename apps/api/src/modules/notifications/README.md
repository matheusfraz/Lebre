# modules/notifications

Push queue table sent through Expo Push, with sound, retries and cleanup of dead tokens. New-order preference and hourly limit.

Services enqueue inside their transaction and call `sendSoon()` after it commits, so messages, orders and quotes ring the phone at once. The minute job sends what scheduled steps queued and retries what failed (up to 5 times).

An open order notifies each professional when it becomes visible to them (`ranking`): verified, serving the order's city and category, available, with no block between the two. The first wave rings right away, the others when the second wave is released.
