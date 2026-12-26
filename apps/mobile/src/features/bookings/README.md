# bookings

A booking is created when the client accepts a quote. `BookingScreen` continues the path of the order (`StepsPage`) for both sides, with the last three steps:

- Booked ("Agendado"): the client sees a code of 4 digits (`ShowCode`) and gives it to the professional on arrival, who types it (`TypeCode`), only on the booked day. The code is the only thing that starts the service, on both screens. Until then either side can cancel. When the professional is 30 minutes late the client is told that cancelling does not weigh on them. A day that ends without the code is "Serviço não realizado".
- Under way ("Iniciado"): the same "Concluir serviço" for both (`UnderWay`), and still "Cancelar serviço". The client's ends it at once. The professional's asks the client (`ClientAnswer`): their stars complete it, or "Ainda não terminou" puts it back under way. Meanwhile the professional rates the client, and those stars are kept until the service is completed.
- Completed ("Concluído"): whoever did not review yet has 7 days (`MyReview`).

`ServiceTicket` is the one card of the screen, like a receipt: the day on top (yellow while it runs, lilac once it ended), where, then its parts split by dashed lines. `CancelService` takes the place of the page: the reason, and on whom it weighs, before confirming. A service that was cancelled or did not start says who ended it and why, and the client can reopen the order from there.

`Schedule` shows the booked services of one side: "Agenda" in Trabalho, with yellow marks, and "Agendados" in Pedidos, with purple ones. It has the next service on top (`NextService`), with where it is and the chat with the other side one tap away, the month with the services of each day, and the services of the day picked. On the day of the service the client also finds the code there, and a service that waits for their answer comes before any other. A day with something to do has a "!" on its corner and one with everything done has a check; a cancelled or missed service leaves no mark but stays in the list of its day. It opens on today when there is something to do, or else on the day of the next service. A quote the client accepts shows by itself, on the day they picked. `schedule.ts` has these rules.

There is no live location tracking. In lists and notices a service is always shown with the day of the month: "Agendado para 27/12 às 9h" (`formatSchedule`), then "Em andamento" and "Concluído em 27/12", the day the professional said so.
