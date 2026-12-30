# modules/sanctions

What a warning, a suspension and a ban mean for an account. They are given by hand on the admin site (`modules/admin`, `account-sanctions.service.ts`), never automatically, always with a reason the person reads. This folder has only the rules the other modules check.

| | Warning | Suspension (7, 15 or 30 days) | Ban |
| --- | --- | --- | --- |
| Uses the app | Yes | Yes, without orders, quotes and search | No: only a screen with the reason and the support e-mail |
| Open orders and quotes | Stay | Closed | Closed |
| Booked services | Stay | Go on to the end | Cancelled; the other side is told |
| Professional subscription | Stays | Goes on | Cancelled in Asaas before anything else |
| Ends | - | By itself, at the end of the last day (Brasília) | Only when undone |

- **Where it is kept.** `account_sanctions` has one row for each, never deleted; undoing one fills `lifted_at`. `users.suspended_until` and `users.banned_at` are what the checks read. The suspension ends because every check compares its end with the clock (`account-standing.ts`); no job is involved.
- **Suspended.** Routes marked `@NotWhileSuspended()` answer 403 with `code: account_suspended`. The person leaves the search and the order waves, writes only to people they have a booked service with, and cannot delete the account until it ends.
- **Banned.** `AuthService` refuses every request with 403 and `code: account_banned`, plus `reason` and `supportEmail`. The account is kept, so its e-mail and its CPF cannot be used for another one. A client gives no CPF and could come back with another e-mail.
- **In the app.** `GET /users/me` has `suspension` (the one under way) and `notices` (not closed yet); "Entendi" calls `POST /users/me/notices/:id/seen`. The `account.updated` event makes an open app read it again.
- **The other side** only reads that the person cannot go on, never that they were punished.
- **Undoing** gives the account back at once, but what was closed or cancelled does not come back, nor does the subscription.

Admin accounts cannot be sanctioned.
