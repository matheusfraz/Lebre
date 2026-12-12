# modules/safety

Block and report, from the "⋯" menu of someone's profile in the app.

- `PUT /users/:id/block`, `DELETE /users/:id/block`, `GET /users/me/blocks` (Perfil > Conta > Usuários bloqueados).
- `POST /users/:id/reports` with `reason` (`HARASSMENT`, `SCAM`, `FAKE_PROFILE`, `SPAM`, `OTHER`), an optional `details` text and `block` (the app sends `true` by default, "Também bloquear esta pessoa"). Reports are listed in `GET /admin/reports`.

A block works both ways, whoever made it: neither person can message (403), start a chat, make a direct order to, quote, accept a quote from or favorite the other, and each leaves the other's professional search, favorites (hidden while the block lasts), order waves and available orders. The chat stays readable: `GET /conversations` marks it `blocked` (and `blockedByMe` for the one who blocked) and the app hides the composer. The blocked person is not told: no notification, no chat note, and their profile still opens for the blocker with `blockedByMe: true`, while the blocker's profile answers 404 to them, the same as a deleted account.

When the block is made, what is still open between the two ends without notes: the professional's active quotes on the client's open orders are withdrawn (the order is open again for the others), those orders leave the professional's list, and a direct order between them stops waiting: cancelled when the client blocked, or treated as a refusal without a reason when the professional blocked (no ranking penalty; the client is told only that the professional cannot take it and can open it to everyone). Booked services are not cancelled: the answer has `bookedServices` so the app can tell the blocker to cancel them with a reason. Reviews stay. Unblocking allows contact again but brings back nothing the block closed.

For the one who blocked, the person disappears from the app except in Usuários bloqueados: besides search and favorites, their quotes leave the client's order (an accepted one stays) and the reviews they wrote leave other professionals' profiles (the average does not change). The app hides the chat from the list and the profile. Past orders and services keep the name.

`blocks.ts` has the checks other modules use: `isBlockedBetween`, `hasBlocked`, `notBlockedWith` and `notBlockedBy` (Prisma filters, both directions and one) and `notBlockedSql` (raw SQL). Deleting an account also deletes its blocks.
