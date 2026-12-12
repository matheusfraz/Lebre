# features/conversations

Chat per quote between client and professional, in real time (Socket.IO), with photos.

A chat with a deleted account, or where one of the two blocked the other (`blocked` on the conversation), stays readable but has no composer and no "Fazer pedido". The one who blocked reads "Você bloqueou esta pessoa" with a "Desbloquear" button; the other only reads that the chat cannot be answered. For the one who blocked, the chat also leaves the list until they unblock. The chat has no "⋯" menu: blocking and reporting are on the person's profile (`features/safety`).
