# bookings

A booking is created when the client accepts a quote. `BookingScreen` shows the two steps (booked, completed), the agreed amount and the full address. `ServiceProgress` holds what each side can do to end it: the same "Concluir serviço" for both from the booked day on, the client's answers to a service the professional finished ("Concluir e avaliar", "Ainda não terminou" once, "Não veio") and the professional's answer to a no-show ("Eu fui"). Then the review.

There is no live location tracking. A service is always shown with the day of the month: "Agendado para 27/12 às 9h" (`formatSchedule`), then "Concluído em 27/12", the day the professional said so.
