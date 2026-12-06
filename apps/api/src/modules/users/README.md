# modules/users

Account (name, phone, photo), saved addresses, consents (accepted terms version), push devices, LGPD data export and account deletion (anonymization).

`GET /users/me` also says whether the professional subscription is in good standing (`professional.subscriptionActive`): free trial running, paid, or a late payment within the grace days. The app shows the "Trabalho" tab only then.
