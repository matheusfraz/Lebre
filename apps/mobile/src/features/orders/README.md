# features/orders

Creating and following orders: open order (up to 5 quotes) and direct order (4 h deadline), photos, address, status and job timeline.

Each order is in one place of the list (`OrdersScreen`) at a time:

- "Pedidos", under "Em andamento": it looks for a professional. Each has its own card (`OpenOrderCard`), with a purple line on top, yellow when there are quotes to choose from.
- "Agendados": from the accepted quote until the service is finished, also on its day and while someone still has to confirm.
- "Pedidos", under "Anteriores" (`PastOrders`): it is over. One that had a service shows its price and the day it was finished ("Concluído em 24/12"), and opens the service.

If the professional cancels or does not come, the order looks for someone again and is back under "Em andamento".

`OrderDetailScreen` opens `ClientOrder`, with every moment of the order for who made it, or `ProOrder`, for a professional. As soon as there is a service, the order of the client opens it (`/bookings/:id`), which has the same look and continues the same steps (`stepsOf`): Pedido, Escolha (Resposta in a direct order), Agendado, Concluído. The order itself is one line, "Seu pedido" (`OrderBrief`), and the tap shows the whole text, the photos and the address.

An order has no "when": it is just an order, and the professional proposes when to start in the quote.
