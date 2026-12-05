# src/features

Uma pasta por domínio do produto. Cada feature segue o mesmo formato:

```
<feature>/
  api/          Chamadas à API e chaves de cache dessa feature
  components/   Componentes usados só nessa feature
  hooks/        Hooks de estado e regras de tela
  screens/      Telas completas, importadas pelas rotas em src/app
```

Uma feature não importa arquivos internos de outra; o que for comum sobe para `src/components`, `src/hooks` ou `packages/shared`.
