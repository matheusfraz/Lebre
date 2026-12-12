# modules/subscriptions

Asaas subscription of the professional: free period, card registration, 3 and 6 slot plans, overdue handling.

- **Free period:** every professional is free until `BusinessRules.FREE_UNTIL` (31/07/2027, as the terms say); the first charge is on the next day (`free-trial.ts`). Who becomes a professional after it has no free period.
- `SubscriptionsService`: what the professional does in the app (see, register the card, change plan, cancel).
  - `GET /subscriptions/me` returns what the app shows: status, dates, price, the card as brand and last 4 digits, and `cpfOnFile` (the card form asks for the CPF while it is false). No Asaas ids.
  - `POST /subscriptions/me/activate` gets the card from the app and creates the monthly card subscription in Asaas in the same request (Asaas checks the card right away; nothing is charged before the first due date). The card is never stored, logged or returned: only the brand and the last 4 digits are kept. Checked before anything reaches Asaas: card check digit, expiry (also against the first charge month), CPF, an address with CEP (the holder's data for the card company's anti-fraud). The professional's CPF typed here is saved for the verification too.
  - Money safety: a claim on the row makes a double tap fail with `activation_in_progress`; before creating, Asaas is asked for a subscription already made for this row (`externalReference` = our subscription id), so a request whose answer was lost is never repeated into a second subscription; when Asaas gives no clear answer (timeout, 5xx) the claim is kept until it expires (2 min, longer than the Asaas timeout) and the app tells the person to wait.
  - Errors carry a `code` the app turns into Portuguese: `card_declined`, `billing_rejected`, `card_expired`, `card_expires_before_first_charge`, `cpf_required`, `invalid_cpf`, `invalid_holder_cpf`, `cpf_in_use`, `cpf_mismatch`, `address_required`, `contact_required`, `already_active`, `activation_in_progress`, `billing_unavailable`.
  - Daily job: 7 days before the free period ends, professionals with a card are told when and how much the first charge is; those without one, to register it.
- `AsaasWebhookService`: the Asaas webhook. Every event is stored under its Asaas id before it is processed (repeats are ignored, failures are retried by the minute job), a payment status only moves forward, and the subscription status is computed from all its payments, so the order in which events arrive does not matter.

The iPhone app does not ask for the card for now (App Store rules on payments outside Apple): it only shows the free period.
