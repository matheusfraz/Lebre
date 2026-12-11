# modules/legal

The Termos de Uso and the Política de Privacidade: their text (`terms.text.ts`, `privacy.text.ts`) and current version (`legal-documents.ts`), served at `GET /legal/terms` and `GET /legal/privacy` without sign-in. The app shows them from here, so a new text reaches every installed app without a new release.

Acceptance is recorded by the users module (`POST /users/me/consents`, one row per document with version, date and IP). Only the current version is accepted. `GET /users/me` returns `pendingConsents`: the documents whose current version the person has not accepted yet. The app asks for them on the name and phone sign-up step, and later, after a version change, on a screen of its own before anything else.

To publish a change people must agree to, edit the text and set its `version` to the date of the change. A typo fix can keep the version. The owner's CPF and contact address stay out of the code: the texts carry `{{OWNER_DOCUMENT}}` and `{{OWNER_ADDRESS}}`, filled in when served from `LEGAL_OWNER_DOCUMENT` and `LEGAL_OWNER_ADDRESS` (`.env`). While one is empty the text shows `[CPF]` or `[ENDEREÇO DE CONTATO]`.
