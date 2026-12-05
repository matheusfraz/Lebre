# src/modules

Um módulo NestJS por domínio. Cada módulo tem seu controller, service, DTOs e testes, e só expõe para os outros o que estiver exportado no próprio módulo.

```
<modulo>/
  dto/      Entrada e saída das rotas (validadas)
  tests/    Testes unitários do módulo
```
