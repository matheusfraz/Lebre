# features/legal

Termos de Uso and Política de Privacidade. The text and its current version come from the API (`GET /legal/:document`, `modules/legal`), so a new text reaches installed apps without a release; `LegalText` renders its markdown subset.

`TermsCheckbox` ("Li e aceito os Termos de Uso e a Política de Privacidade", the two names open `legal/[document]`) sits on the name and phone sign-up step: Continuar stays off until it is checked, and the acceptance (`useAcceptLegal`, one `POST /users/me/consents` per document, with the version) is saved before the name and phone. After a new version, `me.pendingConsents` is not empty and the root layout shows only `terms-update` (`UpdatedTermsScreen`) until it is accepted again. `legal/[document]` opens signed in or out.
