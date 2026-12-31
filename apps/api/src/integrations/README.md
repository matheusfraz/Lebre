# src/integrations

Thin clients for external services, with no business rules. Replacing a provider should only touch this folder and the module that uses it.

- `cep`: CEP lookup in ViaCEP, with BrasilAPI when ViaCEP is down, and the CEP of a street (state, city, street, number) in ViaCEP, for a phone location that gave only the city's general CEP. Free, no key. Faked in the tests (`test/support/fake-cep.ts`).
- `apple`: Sign in with Apple's token exchange and revocation, for the account deletion. Faked in the tests (`test/support/fake-apple.ts`).
- `stores`: App Store Server API and Google Play Developer API: the state of a purchase, and the signed notifications of both. Faked in the tests (`test/support/fake-app-store.ts`, `fake-google-play.ts`; `apple-test-certs` signs as Apple would).
