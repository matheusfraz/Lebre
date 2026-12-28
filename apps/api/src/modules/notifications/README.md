# modules/notifications

Push queue table sent through Expo Push, with sound, retries and cleanup of dead tokens. New-order preference and hourly limit.

Services enqueue inside their transaction and call `sendSoon()` after it commits, so messages, orders and quotes ring the phone at once. The minute job sends what scheduled steps queued and retries what failed (up to 5 times).

An open order notifies each professional when it becomes visible to them (`ranking`): verified, serving the order's city and category, available, with no block between the two. The first wave rings right away, the others when the second wave is released.

When the client cancels an order, it rings for the professionals with an active quote on it and for the one a direct order was still waiting for (`orders/cancelled-for.ts`).

`GET /notifications` is the list behind the bell of the app: the last 30 days, without chat messages, each marked `unread` when it is newer than `users.notifications_seen_at`. `POST /notifications/seen` moves that mark. `notification.created` tells the open app to read the list again.
