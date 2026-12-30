# modules/reviews

1 to 5 star reviews, one per side, from the moment the professional finishes a service until 7 days after it is completed. Only a completed service has reviews: one cancelled or not started weighs on the percentage of kept services instead (`modules/bookings`).

- The client rates the professional with stars and an optional comment; these feed the adjusted rating used by the ranking. Reviewing a service the professional finished also completes it.
- The professional rates the client with stars only (`about: CLIENT`).
- Reviews show at once. The professional's, when sent before the client answered, waits with an empty `revealAt` until the service is completed, so the client does not answer a bad rating with another (`GET /users/me/reviews` counts it in `waiting`). If the client answers "Ainda não terminou" it is erased, and asked again at the end.
- Each person counts once in a rating, of a professional or of a client: with the average of the stars they gave, however many services they had together (`ratingSql`, and `refreshMetrics` for the ranking). `count` is the number of people. Lists of reviews show each person once too, with their latest review and `services`, how many services the two completed together (`latest-reviews.ts`). Every service still counts as done.
- Professionals see a client's rating (`clientRating`) on available orders and on the order: the average shows only from 3 different professionals; below that it is null and the app shows "Novo no Lebre".
