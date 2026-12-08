# modules/users

Account (name, phone, photo), saved addresses, consents (accepted terms version), push devices, LGPD data export and account deletion (anonymization).

An address starts from its CEP: `GET /users/me/addresses/cep/:cep` returns street, neighborhood and city, and on `POST /users/me/addresses` the API looks the CEP up again and takes them from it. The user sends only the number and the complement (plus street and neighborhood for a CEP that covers a whole city), and the point must be inside a city Lebre serves. Afterwards only the classification and the complement can change.

`GET /users/me` also says whether the professional subscription is in good standing (`professional.subscriptionActive`): free trial running, paid, or a late payment within the grace days. The app shows the "Trabalho" tab only then.

Sign-in is a 6-digit code sent to the e-mail (Supabase Auth); the first request creates the user with that e-mail, which cannot be changed through `PATCH /users/me`. `GET /users/me` then says `onboarded: false` until the account has a name, a phone (a Brazilian mobile number, saved as +55…) and an address, and the app asks for them before anything else. The typed phone is not confirmed and not unique, so a wrong or false number cannot block its real owner. Only a professional confirms theirs by SMS: the app adds it to the Supabase account (phone change) and, once the code is right, `POST /users/me/phone/confirm` saves the number in the token as the account phone with `phoneVerifiedAt`. Changing the phone later clears `phoneVerifiedAt`, and the identity verification (`POST /professionals/me/verification`) needs it. The last address cannot be deleted, so an account stays onboarded. No CPF for clients: it is asked only when becoming a professional.
