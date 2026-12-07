# modules/subscriptions

Asaas subscription: free trial, customer and subscription creation with a tokenized card, 3 and 6 slot plans, overdue handling.

- `SubscriptionsService`: what the professional does in the app (see, activate, change plan, cancel). Activation holds a claim on the subscription row so a double tap cannot create two Asaas subscriptions.
- `AsaasWebhookService`: the Asaas webhook. Every event is stored under its Asaas id before it is processed (repeats are ignored, failures are retried by the minute job), a payment status only moves forward, and the subscription status is computed from all its payments, so the order in which events arrive does not matter.
