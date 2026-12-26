# features/orders

Creating and following orders: open order (up to 5 quotes) and direct order (4 h deadline), photos, address, status and job timeline.

The list (`OrdersScreen`) has two parts. "Em andamento": each order looking for a professional in its own card (`OpenOrderCard`), with a purple line on top, yellow when there are quotes to choose from, then the booked ones. "Anteriores": the ones that ended (`OrderList`).

An order has no "when": it is just an order, and the professional proposes when to start in the quote.
