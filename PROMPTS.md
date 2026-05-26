# PROMPTS.md

# Instruções para Agentes IA

Antes de gerar código, analisar os arquivos do diretório `.ai`.

O diretório `.ai` contém:

* contexto do projeto
* decisões arquiteturais
* padrões de código
* regras de negócio
* restrições técnicas
* convenções

Prioridade de leitura:

1. `.ai/context.md`
2. `.ai/architecture.md`
3. `.ai/decisions.md`
4. `.ai/tasks.md`
5. `README.md`
6. `PROMPTS.md`

Regras obrigatórias:

* respeitar a arquitetura definida
* manter consistência de código
* evitar duplicação
* nunca ignorar regras descritas em `.ai`
* preferir simplicidade e legibilidade
* não introduzir novas libs sem justificativa

Sempre considerar `.ai` como source of truth do projeto.

# Contexto do Projeto

Mini aplicação fullstack de checkout para compra de capinhas de celular.

Objetivo:
demonstrar arquitetura backend/frontend, concorrência, idempotência, resiliência e organização de código.

Stack:

* NestJS
* TypeScript
* TypeORM
* SQLite
* Redis
* Jest
* React
* Vite
* Docker
* LocalStack

---

# Diretrizes Arquiteturais

## Backend

Estrutura esperada:

```txt id="1pfxl8"
src/
  modules/
  common/
  infra/
  config/
```

Cada módulo deve conter:

* controller
* service
* repository
* dto
* entities
* tests

Regras:

* usar TypeScript strict
* evitar any
* validar requests com class-validator
* usar DTOs
* tratamento global de erros
* logs estruturados
* usar providers corretamente
* separar regras de negócio da camada HTTP

---

## Frontend

Estrutura:

```txt id="vwxqtm"
src/
  components/
  pages/
  hooks/
  services/
  store/
  types/
```

Regras:

* evitar lógica excessiva em componentes
* usar React Query para chamadas HTTP
* usar React Hook Form + Zod

---

# Regras de Negócio

A aplicação deve:

* listar produtos
* permitir tentativa de compra
* validar entradas
* impedir estoque negativo
* tratar concorrência
* evitar pedidos duplicados
* simular ERP lento/instável

Cenários obrigatórios:

* sucesso
* erro de validação
* estoque insuficiente
* falha temporária
* retry

---

# Estratégias Técnicas

## Concorrência

Implementar:

* lock utilizando Redis
  OU
* transação segura com TypeORM

Garantir:

* consistência de estoque
* ausência de race conditions

---

## Idempotência

Implementar:

* Idempotency-Key
* prevenção de requests duplicados

---

## ERP Fake

Criar serviço fake simulando:

* delays aleatórios
* timeout
* falha temporária

Objetivo:
demonstrar resiliência do sistema.

---

# Infraestrutura

Docker Compose deve subir:

* frontend
* backend
* redis
* localstack

Comando esperado:

```bash id="3m2zh5"
docker compose up --build
```

---

# AWS Fake

Usar LocalStack para simular SQS.

Fluxo:

* checkout publica evento
* consumidor fake processa mensagem

---

# Testes

Backend:

* Jest
* testes unitários
* testes de integração
* teste de concorrência

Frontend:

* pelo menos 1 teste simples

---

# Qualidade Esperada

Implementar:

* ESLint
* Prettier
* .env.example
* README completo

README deve conter:

* setup
* execução
* decisões técnicas
* tradeoffs
* limitações
* melhorias futuras

---

# Prompt Principal

Você é um engenheiro de software senior especialista em NestJS, TypeScript, React, Docker e arquitetura fullstack.

Crie um boilerplate FULLSTACK production-ready para uma mini aplicação de checkout de compra de capinhas de celular.

IMPORTANTE:
O foco NÃO é UI bonita.
O foco é:
- arquitetura
- organização
- robustez
- concorrência
- resiliência
- clareza técnica
- código limpo
- Docker
- experiência de desenvolvimento local

==================================================
STACK OBRIGATÓRIA
==================================================

Backend:
- NestJS
- TypeScript
- TypeORM
- SQLite
- Redis
- Jest
- Docker
- LocalStack

Frontend:
- React
- TypeScript
- Vite
- TanStack Query
- React Hook Form
- Zod
- Axios

Infra:
- Docker Compose
- containers separados:
  - frontend
  - backend
  - redis
  - localstack

==================================================
OBJETIVO DA APLICAÇÃO
==================================================

Implementar um pequeno fluxo de checkout para compra de capinhas de celular.

O sistema deve permitir:
1. listar produtos
2. selecionar produto
3. informar quantidade
4. realizar tentativa de compra

O sistema deve tratar:
- sucesso
- erro de validação
- estoque insuficiente
- pedido duplicado
- falha temporária de processamento
- retry

==================================================
REGRAS DE NEGÓCIO
==================================================

Produtos possuem:
- id
- nome
- preço
- estoque

A compra:
- reduz estoque
- não pode vender além do estoque disponível
- deve ser protegida contra concorrência

Implementar:
- idempotency key para evitar pedidos duplicados
- lock simples usando Redis
OU
- transação segura

Simular ERP lento/instável:
- delay aleatório
- timeout ocasional
- falha temporária aleatória

==================================================
QUALIDADE
==================================================

Implementar:
- ESLint
- Prettier
- logs estruturados
- tratamento global de erros
- DTOs
- testes com Jest
- README completo
- .env.example
- Docker funcional

Tudo deve subir com:
docker compose up --build

Sempre gere código completo e funcional.


---

# Observações

A IA foi utilizada como apoio de produtividade para:

* geração de boilerplate
* estruturação arquitetural
* setup inicial
* documentação

Toda implementação foi revisada e ajustada manualmente.
