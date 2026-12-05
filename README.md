# Lebre

Aplicativo para encontrar profissionais de serviços (eletricistas, pintores, encanadores, pedreiros e outros) perto de você, com preço combinado antes.

Monorepo em TypeScript, do app ao servidor, organizado com **pnpm workspaces** e **Turborepo**.

## Estrutura

```
apps/
  mobile/        App React Native + Expo (cliente e profissional), organizado por features
  api/           API NestJS, módulos por domínio, Prisma + SQL (PostGIS)
packages/
  shared/        Tipos, enums, constantes de regra e validações comuns (app e API)
  config/        Configurações compartilhadas (tsconfig, ESLint, Prettier)
assets/          Marca (logo) e arquivos visuais de origem
docs/            Arquitetura, decisões (ADRs), fluxos, design e guias
infra/           Supabase, Fly.io, Docker e scripts de operação
.github/         CI/CD (GitHub Actions)
```

## Stack

| Camada | Escolha |
| --- | --- |
| App | React Native + Expo, build e publicação pelo EAS |
| API | NestJS (Node, TypeScript) no Fly.io, região São Paulo (gru) |
| Banco | Postgres + PostGIS gerenciado pelo Supabase |
| Acesso ao banco | Prisma, com SQL direto nas consultas de distância e placar |
| Login | Supabase Auth (SMS, Google, Apple), token validado pela API |
| Fotos | Supabase Storage, com links assinados pela API |
| Tempo real | Socket.IO no NestJS |
| Tarefas agendadas | @nestjs/schedule (ondas, prazos, push) |
| Push | Expo Push |
| Cobrança | Asaas (assinatura do profissional) |

Detalhes em [docs/arquitetura](docs/arquitetura).

## Próximos passos

Esta é só a estrutura de pastas, ainda sem código. Os próximos arquivos a criar são `package.json`, `pnpm-workspace.yaml` e `turbo.json` na raiz, e depois o projeto Expo em `apps/mobile` e o projeto NestJS em `apps/api`.
