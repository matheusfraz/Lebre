# apps/api

API do Lebre em NestJS. Toda regra de negócio mora aqui; o app nunca fala direto com o banco.

- Roda num container Docker no **Fly.io**, região São Paulo (gru), perto do Supabase.
- Valida o token (JWT) do Supabase Auth em cada chamada e no WebSocket.
- Acessa o Postgres com Prisma, e usa SQL direto onde o Prisma não entende PostGIS (busca por raio, placar).

## Organização

```
src/
  modules/      Um módulo NestJS por domínio
  common/       Guards, decorators, filtros, interceptors e pipes
  config/       Leitura e validação das variáveis de ambiente
  database/     Serviço do Prisma, transações e consultas SQL
  integrations/ Clientes de serviços externos (Supabase, Asaas, Expo Push, geocodificação)
  realtime/     Gateway Socket.IO e salas
prisma/         schema, migrações e SQL de PostGIS
test/           Testes e2e e testes de permissão por rota
```
