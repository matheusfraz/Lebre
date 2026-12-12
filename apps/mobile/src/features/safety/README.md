# features/safety

The "⋯" menu of a profile (`ProfileMenu`, on the professional profile and on the profile of someone who is only a client), Denunciar (`report/[id]`) and Usuários bloqueados (`profile/blocked`, a row of Perfil > Conta).

The menu has "Compartilhar perfil" (the system share sheet, so WhatsApp and the rest, with "Conheça Ana, eletricista em Leopoldina, no Lebre: link") and "Copiar link do perfil", then, apart and in red, "Denunciar" and "Bloquear" ("Desbloquear" when I blocked them). On my own profile only the sharing rows show.

The link (`profileLink.ts`) opens the same profile screen in the app. Lebre has no web domain yet, so it uses the app scheme (`lebre://professionals/:id`, or `exp://…` in Expo Go), which only opens on a phone with the app and which WhatsApp does not show as a tappable link. Once there is a domain with universal links (iOS) and app links (Android), set `EXPO_PUBLIC_PROFILE_LINK_BASE` (e.g. `https://lebre.com.br`) and links become `https://lebre.com.br/professionals/:id`; that domain also needs a page for people without the app.

Denunciar asks for a reason (assédio, golpe, perfil falso, spam, outro), an optional text and "Também bloquear esta pessoa", checked by default. Bloquear asks for a confirmation. A block is mutual and silent (see `apps/api/src/modules/safety`); when services are still booked between the two, the app says the block did not cancel them and to cancel in Pedidos with a reason. After a block the app goes back to the home screen: the person shows only in Usuários bloqueados. Their chat leaves the list (unblocking brings it back) and an old link to their profile shows `BlockedProfile`. Every query is fetched again after a block, since it changes search, favorites, chats and orders.
