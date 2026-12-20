# features/subscription

Professional subscription on Asaas: free period until 31/03/2027 (`FREE_UNTIL` in packages/shared), card registration, 3 or 6 slot plan, payment status.

- `pro/payment` (`SubscriptionPaymentScreen`): opens right after "Criar meu perfil" (`?from=signup`, from the end of the sign-up or from "Quero trabalhar no Lebre") and from Perfil > Assinatura > Cadastrar cartão. On Android it is the card form: number (check digit and brand while typing), validity (refused if it ends before the first charge), CVV, name on the card, the professional's CPF while the profile has none, and the holder's CPF when the card is someone else's. After the sign-up, "Cadastrar o cartão depois" goes on to the Trabalho tab. Once the card is in, the same route shows the "Pronto" summary (free until, first charge, value, card •••• last digits).
- iPhone: no card for now (App Store rules on payments outside Apple). The route only shows the free period and "Continuar"; Perfil > Assinatura says no card is needed yet.
- The card lives only in the form's state and goes once to `POST /subscriptions/me/activate`; it is never saved on the phone or retried by the app. Errors come with a `code` that `activationErrorMessage` turns into Portuguese.
- `pro/subscription` (`SubscriptionScreen`): status, free period, the card or the button to register one, "Cancelar assinatura" (a confirmation says what happens: free until the last day, working until the end of the month paid, or paused at once when the payment is late), and the plans.
- `dates.ts` shows dates in Brasília time by hand; `card.ts` formats and checks the card and CPF fields.
