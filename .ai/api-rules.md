# API Rules

Sempre:
- validar entrada com Zod
- usar DTOs
- retornar erros padronizados
- usar status HTTP corretos

Erros:
- 400 validação
- 409 estoque insuficiente
- 429 duplicado
- 503 ERP indisponível