# modules/reviews

1 to 5 star reviews, one per side, within 7 days of a completed booking (or of a booked service the client cancelled, or a no-show the admin dismissed, when only the professional reviews).

- The client rates the professional with stars and an optional comment; these feed the adjusted rating used by the ranking.
- The professional rates the client with stars only (`about: CLIENT`).
- Reviews are blind: each one has a `revealAt` and stays hidden from everyone but its author until the other side also reviews (then both show at once) or the 7-day window ends. Nothing reads a review before `revealAt`: the ranking, profiles, `GET /users/me/reviews` (which counts the hidden ones in `waiting`) and the booking.
- Professionals see a client's rating (`clientRating`) on available orders and on the order: the average shows only from 3 ratings; below that it is null and the app shows "Novo no Lebre".
