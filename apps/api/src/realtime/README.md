# src/realtime

Socket.IO gateway: verifies the token on connection (with a per-IP connection limit), puts each socket in its own user room and closes it when the token expires or the account is deleted; the app reconnects with a fresh token. Services emit events to the rooms of the people involved; the app sends no events. With more than one instance, add the Redis adapter.
