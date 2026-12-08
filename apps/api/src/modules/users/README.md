# modules/users

Account (name, phone, photo), saved addresses, consents (accepted terms version), push devices, LGPD data export and account deletion (anonymization).

An address starts from its CEP: `GET /users/me/addresses/cep/:cep` returns street, neighborhood and city, and on `POST /users/me/addresses` the API looks the CEP up again and takes them from it. The user sends only the number and the complement (plus street and neighborhood for a CEP that covers a whole city), and the point must be inside a city Lebre serves. Afterwards only the classification and the complement can change.

`GET /users/me` also says whether the professional subscription is in good standing (`professional.subscriptionActive`): free trial running, paid, or a late payment within the grace days. The app shows the "Trabalho" tab only then.

Sign-up is the phone and its SMS code (Supabase Auth); the first request creates the user with that phone. `GET /users/me` then says `onboarded: false` until the account has a name, an e-mail (unique, saved in lower case) and an address, and the app asks for them before anything else. The last address cannot be deleted, so an account stays onboarded. No CPF for clients: it is asked only when becoming a professional.
