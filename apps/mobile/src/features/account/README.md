# features/account

What a person sees when the admin warned, suspended or banned their account (`apps/api/src/modules/sanctions`).

- **Warning and suspension**: `AccountNotice`, over the tabs, shows each one once with the reason, until "Entendi" (`me.notices`).
- **Suspended** (`me.suspension`, read with `useSuspension`): `SuspensionCard` takes the place of the new order card on Início and says it on Pedidos and Trabalho. Novo pedido shows only `SuspendedOrder`. Anything else the API refuses answers with `code: 'account_suspended'` and a message for the person. It ends by itself at `endsAt`.
- **Banned**: every request answers 403 with `code: 'account_banned'`. The root layout then shows only `BannedScreen`: the reason, the support e-mail and the way out.
- **Deleted** (on another phone, or by the support): every request answers 401 with `code: 'account_deleted'`. The app signs out by itself (`features/auth/session.tsx`). Any other 401 on opening shows "Entrar de novo", without signing out alone: the API also answers it when it could not check the token.

Any answer with one of the three codes reads `me` again (`lib/query.ts`), and so does the `account.updated` event, so the app changes at once.
