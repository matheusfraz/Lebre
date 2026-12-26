# bookings

A booking is created when the client accepts a quote. `BookingScreen` continues the path of the order (`StepsPage`) for both sides, with the last two steps (booked, completed). `ServiceTicket` is its one card, like a receipt: the day on top (yellow while booked, lilac once it ended), where, then the other person, the agreed amount and the buttons to call and talk. `ServiceProgress` holds what each side can do to end it: the same "Concluir serviço" for both from the booked time on, the client's answers to a service the professional finished ("Concluir e avaliar", "Ainda não terminou" once, "Não veio") and the professional's answer to a no-show ("Eu fui"). Then the review.

There is no live location tracking. In lists and notices a service is always shown with the day of the month: "Agendado para 27/12 às 9h" (`formatSchedule`), then "Concluído em 27/12", the day the professional said so.
