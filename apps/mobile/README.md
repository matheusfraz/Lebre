# apps/mobile

App do Lebre em React Native + Expo, um código só para Android e iPhone, com os dois lados (cliente e profissional) na mesma conta.

- Expo Go só para testes rápidos; no dia a dia, development builds.
- Build e publicação nas lojas pelo **EAS** (`eas.json` fica aqui na raiz do app).
- O app fala com a API para tudo, menos login (direto no Supabase Auth) e envio de fotos (direto no Storage, com link assinado pela API).

## Organização

```
src/
  app/          Rotas e navegação (telas finas que montam as features)
  features/     Uma pasta por domínio do produto
  components/   Componentes de UI reutilizáveis (botões, cards, inputs)
  theme/        Cores, tipografia, espaçamentos
  lib/          Clientes de API, Supabase, Socket.IO, push
  hooks/        Hooks genéricos (não ligados a uma feature)
  utils/        Funções puras (formatação de moeda, distância, datas)
  config/       Variáveis de ambiente e constantes do app
assets/         Imagens, ícones e fontes empacotados no app
```

Regra principal: código de uma feature fica dentro da feature. Só vai para `components/`, `hooks/` ou `lib/` o que for usado por mais de uma.
