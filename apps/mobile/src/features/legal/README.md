# features/legal

Termos de Uso and Política de Privacidade. The text and its current version come from the API (`GET /legal/:document`, `modules/legal`), so a new text reaches installed apps without a release; `LegalText` renders its markdown subset.

Whenever `me.pendingConsents` is not empty, the root layout shows only `terms-update` (`UpdatedTermsScreen`): the mascot, one card per document (each opens `legal/[document]`), a summary of the main points and, at the end of the scroll, `TermsCheckbox` ("Li e aceito os Termos de Uso e a Política de Privacidade") with "Aceitar e continuar", off until it is checked. The acceptance (`useAcceptLegal`, one `POST /users/me/consents` per document, with the version) is saved, then the index route goes on. A new account sees it right after the e-mail code, before name and phone, as "Antes de começar"; an existing one after a new version, as "atualizamos nossas regras". `legal/[document]` opens signed in or out.
