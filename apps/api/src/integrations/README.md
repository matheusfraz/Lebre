# src/integrations

Thin clients for external services, with no business rules. Replacing a provider should only touch this folder and the module that uses it.

- `cep`: CEP lookup in ViaCEP, with BrasilAPI when ViaCEP is down, and the CEP of a street (state, city, street, number) in ViaCEP, for a phone location that gave only the city's general CEP. Free, no key. Faked in the tests (`test/support/fake-cep.ts`).
