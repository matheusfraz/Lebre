# integrations/asaas

Customers, card subscriptions and webhook token check (constant-time) for Asaas, plus the Asaas date format in Brasília time (`asaas-dates.ts`).

- Card data passes through in the request that creates the subscription and is never stored, logged or returned.
- Errors are logged with the method, the path without ids or query, the status and Asaas error codes only, never a body.
- `AsaasRejectedError`: Asaas answered 400/422, nothing was created (e.g. `invalid_creditCard`, a declined card). `AsaasUnavailableError`: timeout (75 s, Asaas asks for at least 60 s), network failure or 5xx, the outcome is unknown: look up by `externalReference` before trying again (`findActiveSubscription`, `findCustomer`). Both are 502 for callers that do not handle them.
- Cancelling a subscription Asaas no longer has (404) counts as done.
