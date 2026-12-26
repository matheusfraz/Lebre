# features/orders

Creating and following orders: open order (up to 5 quotes) and direct order (4 h deadline), photos, address, status and job timeline.

Each order is in one place of the list (`OrdersScreen`) at a time:

- "Pedidos", under "Em andamento": it looks for a professional. Each has its own card (`OpenOrderCard`), with a purple line on top, yellow when there are quotes to choose from.
- "Agendados": from the accepted quote until the service is finished, also while it is under way or waits for the client's answer. It is a calendar (`Schedule` of `features/bookings`), where the past days also keep the services that are over.
- "Pedidos", under "Anteriores" (`PastOrders`): it is over. One that had a service shows its price and the day it was finished ("Concluído em 24/12"), and opens the service.

An order that ended without a service (cancelled by either side, the code not typed, no answer, expired) stays under "Anteriores", and the client can reopen it (`ReopenButton`): the same order goes to every professional of the category in the city, its days count again, and it is back under "Em andamento". Nothing reopens by itself. The service it had before is only history (`isCurrentService`).

`OrderDetailScreen` opens `ClientOrder`, with every moment of the order for who made it, or `ProOrder`, for a professional. As soon as there is a service, the order of the client opens it (`/bookings/:id`), which has the same look and continues the same steps (`stepsOf`): Pedido, Escolha (Resposta in a direct order), Agendado, Iniciado, Concluído. The order itself is one line, "Seu pedido" (`OrderBrief`), and the tap shows the whole text, the photos and the address.

In a new order the client says until when they want the service (`DeadlineOptions`): "O mais cedo possível" or within 3, 7 or 30 days, always with the date. The professional sees it before quoting.
