# src/modules

One NestJS module per domain. Each module has its controller, service and DTOs, and only exposes what it exports.

```
<module>/
  dto/                 Validated request bodies and queries
  <module>.controller.ts
  <module>.service.ts
  <module>.module.ts
```
