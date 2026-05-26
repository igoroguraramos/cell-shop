# Cell Shop — Checkout de Capinhas de Celular

Boilerplate fullstack production-ready para um mini sistema de checkout. Construído como projeto de demonstração de arquitetura, qualidade de engenharia e decisões técnicas defensivas.

---

## Stack

| Camada | Tecnologia |
|---|---|
| Backend | NestJS + TypeScript |
| ORM | TypeORM + SQLite |
| Cache / Lock | Redis (ioredis) |
| Fila | AWS SQS via LocalStack |
| Validação | Zod |
| Testes | Jest (unit + e2e + concorrência) |
| Frontend | React + Vite + TypeScript |
| Estado | TanStack Query + Zustand |
| Formulário | React Hook Form + Zod |
| Estilo | TailwindCSS |
| HTTP | Axios |
| Infra | Docker + Docker Compose |

---

## Como subir o projeto

### Pré-requisitos
- Docker >= 24
- Docker Compose >= 2

### 1 comando

```bash
docker compose up --build
```

Isso sobe 4 containers:
- **frontend** — http://localhost:3000
- **backend** — http://localhost:3001/api
- **redis** — localhost:6379
- **localstack** (SQS) — localhost:4566

O backend faz auto-seed na primeira inicialização com 3 produtos de exemplo.

---

## Desenvolvimento local (sem Docker)

### Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

### Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

### Serviços externos via Docker

```bash
# Sobe apenas Redis e LocalStack
docker compose up redis localstack
```

---

## Endpoints

| Método | Path | Descrição |
|---|---|---|
| GET | `/api/health` | Status da aplicação e Redis |
| GET | `/api/products` | Lista todos os produtos |
| GET | `/api/products/:id` | Detalhe de um produto |
| POST | `/api/checkout` | Realiza uma compra |
| GET | `/api/orders/:id` | Detalhe de um pedido |

### POST /api/checkout

**Headers obrigatórios:**
```
x-idempotency-key: <UUID v4>
Content-Type: application/json
```

**Body:**
```json
{
  "productId": "uuid-do-produto",
  "quantity": 2
}
```

**Respostas:**

| Status | Código | Situação |
|---|---|---|
| 201 | — | Compra realizada com sucesso |
| 400 | `VALIDATION_ERROR` | Dados inválidos |
| 400 | `MISSING_IDEMPOTENCY_KEY` | Header ausente ou inválido |
| 404 | `PRODUCT_NOT_FOUND` | Produto não existe |
| 409 | `INSUFFICIENT_STOCK` | Estoque insuficiente |
| 503 | `RESOURCE_LOCKED` | Lock temporário — retry seguro |
| 503 | `ERP_TEMPORARY` | ERP instável — retry seguro |
| 504 | `ERP_TIMEOUT` | ERP timeout — retry seguro |

**Exemplo curl:**
```bash
curl -X POST http://localhost:3001/api/checkout \
  -H "Content-Type: application/json" \
  -H "x-idempotency-key: $(uuidgen)" \
  -d '{"productId": "<id>", "quantity": 1}'
```

---

## Testes

### Unit tests (mocks de todas as dependências)

```bash
cd backend && npm test
```

### E2E tests (SQLite real, Redis e ERP mockados)

```bash
cd backend && npm run test:e2e
```

### Teste de concorrência

```bash
cd backend && npm run test:e2e -- --testPathPattern concurrency
```

Dispara 10 requests simultâneas para um produto com estoque 5 e verifica:
- Exatamente 5 retornam 201
- Exatamente 5 retornam 409
- Estoque final é exatamente 0

### Frontend

```bash
cd frontend && npm test
```

---

## Arquitetura e decisões técnicas

### Proteção contra concorrência — dupla camada

**Camada 1 — Redis lock (distribuído)**
```
SET lock:product:{id} {lockValue} NX PX 15000
```
Impede que dois requests para o mesmo produto entrem na zona crítica simultaneamente. O lock é liberado via Lua script atômico para evitar race condition na liberação.

**Camada 2 — UPDATE condicional (atômico no SQLite)**
```sql
UPDATE products SET stock = stock - :qty WHERE id = :id AND stock >= :qty
```
Mesmo que o Redis lock falhe, a query garante que o estoque nunca vai negativo. `affected === 0` lança `InsufficientStockException`.

### Idempotência

O frontend gera um UUID uma vez por sessão de compra e o reutiliza em todas as retentativas. O backend armazena o resultado em Redis por 24h. Requests duplicados retornam o resultado cacheado sem processar novamente.

### ERP instável — retry com backoff exponencial

O `ErpService` simula um sistema legado com delay aleatório 500ms–3s, 10% de timeout e 25% de falha temporária. O `withRetry` retentar até 3 vezes com delays 800ms → 1.6s → 3.2s. Apenas erros com `isRetryable = true` disparam retentativa.

### Mensageria assíncrona com SQS

Após checkout bem-sucedido, um evento `order.created` é publicado no SQS (LocalStack). O `SqsConsumer` faz long polling em background. A publicação é fire-and-forget — falhas no SQS não bloqueiam a resposta ao cliente.

---

## Estrutura de pastas

```
cell-shop/
├── docker-compose.yml
├── localstack-init/init.sh
├── backend/
│   ├── src/
│   │   ├── app.module.ts
│   │   ├── main.ts
│   │   ├── modules/
│   │   │   ├── products/      # GET /products
│   │   │   ├── orders/        # GET /orders/:id
│   │   │   ├── checkout/      # POST /checkout (lógica principal)
│   │   │   ├── health/        # GET /health
│   │   │   └── seed/          # Auto-seed na inicialização
│   │   ├── infra/
│   │   │   ├── redis/         # Lock + idempotência
│   │   │   └── queue/         # SQS producer + consumer
│   │   ├── lib/erp/           # ERP fake com delay e falha
│   │   └── shared/
│   │       ├── errors/        # Exceções customizadas (isRetryable)
│   │       ├── filters/       # Global exception filter
│   │       ├── pipes/         # ZodValidationPipe
│   │       ├── decorators/    # @IdempotencyKey()
│   │       └── utils/         # sleep, withRetry
│   └── test/
│       ├── checkout.e2e-spec.ts
│       └── concurrency.e2e-spec.ts
└── frontend/
    └── src/
        ├── components/        # ProductCard, CheckoutForm, StatusMessage, etc.
        ├── pages/Home.tsx
        ├── services/          # api.ts, products.service, checkout.service
        ├── hooks/             # useProducts, useCheckout
        ├── store/             # useCartStore (Zustand)
        └── types/             # Product, Order, ApiError
```

---

## Tradeoffs e limitações

| Decisão | Tradeoff |
|---|---|
| SQLite | Zero dependências externas, mas não escala horizontalmente. Produção: PostgreSQL |
| `synchronize: true` | Conveniente em dev, perigoso em produção. Use migrations TypeORM |
| ERP síncrono | Simples. Em produção: 202 Accepted + polling em GET /orders/:id |
| Redis single node | Sem replicação. Produção: Redis Cluster ou Sentinel |
| SQS consumer no mesmo processo | Mais simples para demo. Produção: serviço separado |

---

## Próximos passos

- [ ] Migrar SQLite para PostgreSQL com migrations TypeORM
- [ ] Autenticação JWT
- [ ] Dead-letter queue para mensagens SQS com falha
- [ ] Rate limiting por IP com `@nestjs/throttler`
- [ ] Documentação Swagger com `@nestjs/swagger`
- [ ] Observabilidade: Prometheus + OpenTelemetry
- [ ] CI/CD: GitHub Actions com lint + test + build
- [ ] Checkout assíncrono: 202 Accepted + polling
