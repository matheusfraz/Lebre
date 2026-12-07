# modules/quotes

Sending, accepting, rejecting and withdrawing quotes. The cap of 5 quotes per order and the professional's job cap are checked in a transaction with row locks.

`GET /quotes/mine` lists the quotes the professional sent, with the order each one answers and the client's name only (no phone or full address before a booking). The app shows them in the "Trabalho" tab.
