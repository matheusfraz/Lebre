# packages/shared

Código comum entre app e API, sem dependência de React nem de NestJS.

```
src/
  types/        Tipos de domínio e contratos da API (pedido, orçamento, profissional...)
  enums/        Status e listas fixas (status do pedido, do orçamento, do serviço, planos)
  schemas/      Validações compartilhadas (as mesmas regras no formulário e na API)
  constants/    Números de regra: 5 orçamentos por pedido, 3 ou 6 vagas, ondas de 2 h, prazo de 4 h
  utils/        Funções puras (formatação de moeda, telefone, CEP)
```
