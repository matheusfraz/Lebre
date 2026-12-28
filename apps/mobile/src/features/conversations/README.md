# features/conversations

Chat between a client and a professional, in real time (Socket.IO).

The list (`ConversationsScreen`) shows the chats with a new message first, under "Esperando você", then the ones already read. Each row (`ChatRow`) says where things stand between the two (`standing`, from the API).

A chat (`ChatScreen`) has two tabs. "Mensagens" is the talk with each step of their orders in a thin line (`HistoryLine`), put together by `timeline.ts`: the steps the API keeps as messages, plus the end of each service, which comes from the list of services. "Serviços" (`ChatServices`) has the next service, the others booked and the past ones. A small button beside the send button starts an order, for the client and also for a professional whose client is a professional too (`canOrder`); the order of the latter goes to the other chat of the two, which opens after it is sent. With an order or service still open with that professional (`myDeal`), it is quieter and a tap explains that it is one at a time.

A chat with a deleted account, or where one of the two blocked the other (`blocked` on the conversation), stays readable but has no composer and no order button. The one who blocked reads "Você bloqueou esta pessoa" with a "Desbloquear" button; the other only reads that the chat cannot be answered. For the one who blocked, the chat also leaves the list until they unblock. The chat has no "⋯" menu: blocking and reporting are on the person's profile (`features/safety`).
