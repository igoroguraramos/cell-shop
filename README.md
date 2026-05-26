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
| Roteamento | React Router DOM v6 |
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

Isso sobe **5 containers**:

| Container | URL | Descrição |
|---|---|---|
| `frontend` | http://localhost:3000 | Interface React |
| `backend` | http://localhost:3001/api | API NestJS |
| `erp-mock` | http://localhost:3002 | Serviço ERP externo mockado |
| `redis` | localhost:6379 | Lock distribuído + idempotência |
| `localstack` | localhost:4566 | SQS fake (AWS LocalStack) |

O backend faz auto-seed na primeira inicialização e adiciona produtos ausentes nas reinicializações.

---

## Fluxo da aplicação

```
Usuário → Adiciona produtos ao carrinho (multi-produto)
        → Ajusta quantidades / remove itens
        → Clica em "Finalizar compra"
        → Frontend: POST /api/cart-orders
        → Backend: cria CartOrder (PENDING) + CartOrderItems, retorna 202 imediatamente
        → Frontend: navega para /cart-orders/:id e inicia polling (a cada 2s)
        → Backend (background): processa cada item sequencialmente
            → Redis lock por produto (ordem determinística — evita deadlock)
            → Verifica estoque
            → Chama ERP externo HTTP (erp-mock:3002) com retry exponencial
            → Transação atômica: decrementa estoque + confirma item
            → Atualiza status do item: PROCESSING → CONFIRMED | FAILED
        → Backend: atualiza CartOrder para CONFIRMED | PARTIAL | FAILED
        → Frontend: polling detecta status final, exibe resultado por item
        → Frontend: redireciona automaticamente para /orders após 1,5s
        → /orders: exibe todos os CartOrders agrupados ("Pedido 1", "Pedido 2"...)
                   com status, total confirmado, data e itens com foto
```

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
# Sobe Redis, LocalStack e ERP mock
docker compose up redis localstack erp-mock
```

---

## Endpoints

### Backend API (`/api`)

| Método | Path | Status | Descrição |
|---|---|---|---|
| GET | `/api/health` | 200 | Status da aplicação e Redis |
| GET | `/api/products` | 200 | Lista todos os produtos com imageUrl |
| GET | `/api/products/:id` | 200 | Detalhe de um produto |
| POST | `/api/checkout` | 201 | Compra single-item (síncrono) |
| GET | `/api/orders` | 200 | Histórico de pedidos single-item (com produto) |
| GET | `/api/orders/:id` | 200 | Detalhe de um pedido single-item |
| **GET** | **`/api/cart-orders`** | **200** | **Lista todos os CartOrders (histórico agrupado)** |
| **POST** | **`/api/cart-orders`** | **202** | **Cria pedido de carrinho (assíncrono)** |
| **GET** | **`/api/cart-orders/:id`** | **200** | **Status do pedido — polling** |

### ERP Mock (`http://erp-mock:3002`)

| Método | Path | Descrição |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/process` | Processa pedido (simula instabilidade) |

---

### POST /api/cart-orders — Checkout assíncrono

O endpoint principal do carrinho. Retorna **202 Accepted** imediatamente e processa os itens em background.

**Body:**
```json
{
  "items": [
    {
      "productId": "uuid-do-produto",
      "quantity": 2,
      "idempotencyKey": "uuid-unico-por-item"
    }
  ]
}
```

**Resposta 202:**
```json
{
  "id": "uuid-do-cart-order",
  "status": "PENDING",
  "totalPrice": null,
  "items": [
    {
      "id": "uuid-item",
      "productId": "uuid-produto",
      "quantity": 2,
      "status": "PENDING",
      "errorCode": null,
      "erpOrderId": null
    }
  ],
  "createdAt": "2025-01-01T00:00:00.000Z"
}
```

**Ciclo de status do CartOrder:**

```
PENDING → PROCESSING → CONFIRMED   (todos os itens OK)
                     → PARTIAL     (alguns itens OK, outros falharam)
                     → FAILED      (todos os itens falharam)
```

**Ciclo de status de cada CartOrderItem:**

```
PENDING → PROCESSING → CONFIRMED   (ERP aceitou + estoque decrementado)
                     → FAILED      (INSUFFICIENT_STOCK | ERP_TEMPORARY | ERP_TIMEOUT | ...)
```

**Exemplo de polling:**
```bash
# 1. Criar pedido
CART_ORDER_ID=$(curl -s -X POST http://localhost:3001/api/cart-orders \
  -H "Content-Type: application/json" \
  -d '{"items":[{"productId":"<id>","quantity":1,"idempotencyKey":"<uuid>"}]}' \
  | jq -r '.id')

# 2. Consultar status até status final
curl http://localhost:3001/api/cart-orders/$CART_ORDER_ID
```

---

### POST /api/checkout — Checkout single-item (síncrono)

Mantido para compatibilidade e testes. Processa um produto por vez de forma síncrona.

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

---

## Testes

### Unit tests

```bash
cd backend && npm test
```

### E2E tests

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

### Checkout assíncrono com polling (CartOrders)

O fluxo principal do carrinho usa o padrão **202 Accepted + polling**, demonstrando:

- Desacoplamento entre recebimento do pedido e processamento
- Respostas rápidas ao cliente independente do tempo do ERP
- Visibilidade do progresso item a item em tempo real
- Idempotência por item (retry seguro sem duplicação)

O processamento em background usa `setImmediate` — simples e sem dependências extras. Em produção, substituir por BullMQ (Redis) ou SQS consumer dedicado.

### Modelo de dados — CartOrder

```
CartOrder (cart_orders)
  id, status, totalPrice, createdAt, updatedAt
  └── CartOrderItem[] (cart_order_items)
        id, cartOrderId, productId, quantity, unitPrice,
        status, errorCode, erpOrderId, idempotencyKey
```

Os itens são processados em ordem determinística por `productId` (sort lexicográfico) para evitar deadlock na aquisição de múltiplos Redis locks.

### ERP externo real (HTTP)

O `ErpService` faz chamada HTTP via `fetch` nativo (Node 20) para `http://erp-mock:3002/process`. Demonstra:

- Resiliência de comunicação entre serviços (retry sobre rede)
- Tratamento de falhas HTTP (503 → temporário, 504 → timeout)
- Timeout de requisição via `AbortSignal.timeout(6000)`
- Separação de responsabilidades entre contêineres

O `erp-mock` é um servidor Node.js puro (sem frameworks):
- Delay aleatório 500ms–3s
- 10% → HTTP 504 (timeout)
- 25% → HTTP 503 (falha temporária)
- 65% → HTTP 200 com `{ erpOrderId }`

### Proteção contra concorrência — dupla camada

**Camada 1 — Redis lock (distribuído)**
```
SET lock:product:{id} {lockValue} NX PX 15000
```
Impede processamento simultâneo do mesmo produto. Liberado via Lua script atômico.

**Camada 2 — UPDATE condicional (atômico)**
```sql
UPDATE products SET stock = stock - :qty WHERE id = :id AND stock >= :qty
```
Garante que o estoque nunca vai negativo mesmo se o Redis lock falhar. `affected === 0` → `InsufficientStockException`.

### Idempotência

Cada item do carrinho recebe um UUID no momento da adição ao store. Esse UUID é enviado como `idempotencyKey` no payload e o backend armazena o resultado em Redis por 24h. Retentativas com o mesmo key retornam o resultado cacheado sem reprocessar.

### Retry com backoff exponencial

`withRetry` envolve a chamada ao ERP: até 3 tentativas com delays 800ms → 1.6s → 3.2s. Apenas erros com `isRetryable = true` disparam retentativa.

### Mensageria assíncrona com SQS

Após cada item confirmado, um evento é publicado no SQS (LocalStack). `SqsConsumer` faz long polling em background. Publicação fire-and-forget — falhas no SQS não bloqueiam o checkout.

---

## Estrutura de pastas

```
cell-shop/
├── docker-compose.yml
├── localstack-init/init.sh
├── erp-mock/                        # Serviço ERP externo (Node.js puro)
│   ├── index.js
│   └── Dockerfile
├── backend/
│   ├── src/
│   │   ├── app.module.ts
│   │   ├── main.ts
│   │   ├── modules/
│   │   │   ├── products/            # GET /products, GET /products/:id
│   │   │   ├── orders/              # GET /orders, GET /orders/:id
│   │   │   ├── checkout/            # POST /checkout (single-item, síncrono)
│   │   │   ├── cart-orders/         # GET (lista), POST (async 202), GET /:id (polling)
│   │   │   │   ├── entities/
│   │   │   │   │   ├── cart-order.entity.ts
│   │   │   │   │   └── cart-order-item.entity.ts
│   │   │   │   ├── dto/
│   │   │   │   ├── cart-orders.controller.ts
│   │   │   │   └── cart-orders.service.ts
│   │   │   ├── health/              # GET /health
│   │   │   └── seed/                # Auto-seed com 18 produtos
│   │   ├── infra/
│   │   │   ├── redis/               # Lock + idempotência
│   │   │   └── queue/               # SQS producer + consumer
│   │   ├── lib/erp/                 # Client HTTP para o ERP externo
│   │   └── shared/
│   │       ├── errors/              # Exceções customizadas (isRetryable)
│   │       ├── filters/             # Global exception filter
│   │       ├── pipes/               # ZodValidationPipe
│   │       ├── decorators/          # @IdempotencyKey()
│   │       └── utils/               # sleep, withRetry
│   └── test/
│       ├── checkout.e2e-spec.ts
│       └── concurrency.e2e-spec.ts
└── frontend/
    └── src/
        ├── components/              # Navbar (ícone SVG), ProductCard (imagem), LoadingSpinner
        ├── pages/
        │   ├── Home.tsx             # Grid 3 colunas, 18 produtos com foto
        │   ├── Cart.tsx             # Carrinho com imagens + botão checkout
        │   ├── CartOrderStatus.tsx  # Polling de status por item + auto-redirect para /orders
        │   └── Orders.tsx           # CartOrders agrupados: "Pedido N" com status, total e itens
        ├── services/
        │   ├── api.ts
        │   ├── products.service.ts
        │   ├── checkout.service.ts
        │   ├── orders.service.ts
        │   └── cart-orders.service.ts
        ├── hooks/
        │   ├── useProducts.ts
        │   ├── useOrders.ts
        │   ├── useCheckout.ts
        │   ├── useCreateCartOrder.ts   # POST /cart-orders + navega para status
        │   ├── useCartOrderStatus.ts   # Polling com refetchInterval: 2000 + auto-redirect
        │   └── useCartOrders.ts        # GET /cart-orders (lista para /orders)
        ├── store/                   # useCartStore (Zustand — CartItem[] multi-produto)
        └── types/                   # Product, Order, CartItem, CartOrder, CartOrderItem
```

---

## Produtos disponíveis (seed — 18 produtos)

| Marca | Produto | Preço | Estoque |
|---|---|---|---|
| Apple | Capinha iPhone 16 | R$ 44,90 | 8 |
| Apple | Capinha iPhone 15 Pro | R$ 49,90 | 6 |
| Apple | Capinha iPhone 15 | R$ 34,90 | 10 |
| Apple | Capinha iPhone 14 | R$ 29,90 | 12 |
| Samsung | Capinha Samsung Galaxy S24 Ultra | R$ 39,90 | 5 |
| Samsung | Capinha Samsung Galaxy S24 | R$ 29,90 | 8 |
| Samsung | Capinha Samsung Galaxy A55 | R$ 24,90 | 20 |
| Samsung | Capinha Samsung Galaxy A35 | R$ 22,90 | 25 |
| Xiaomi | Capinha Xiaomi Redmi Note 13 Pro | R$ 22,90 | 18 |
| Xiaomi | Capinha Xiaomi Redmi Note 13 | R$ 19,90 | 15 |
| Poco | Capinha Poco X6 Pro | R$ 21,90 | 14 |
| Poco | Capinha Poco F6 | R$ 19,90 | 16 |
| Motorola | Capinha Motorola Edge 50 Pro | R$ 27,90 | 9 |
| Motorola | Capinha Motorola Moto G85 | R$ 19,90 | 22 |
| Motorola | Capinha Motorola Moto G Power | R$ 16,90 | 30 |
| Google | Capinha Google Pixel 8 Pro | R$ 49,90 | 4 |
| Google | Capinha Google Pixel 8 | R$ 39,90 | 5 |
| Nokia | Capinha Nokia G42 | R$ 14,90 | 30 |

O seed é incremental: insere produtos ausentes e **sempre** atualiza `imageUrl` nos existentes (force-update a cada restart). Não apaga dados.

Imagens: Unsplash CDN (`images.unsplash.com`) com foto específica por produto — 18 IDs curados, todos capinhas ou smartphones em contexto de produto. URL com `?w=400&h=280&fit=crop&auto=format`.

---

## Tradeoffs e limitações

| Decisão | Tradeoff |
|---|---|
| SQLite | Zero dependências externas, mas não escala horizontalmente. Produção: PostgreSQL |
| `synchronize: true` | Conveniente em dev, perigoso em produção. Use migrations TypeORM |
| `setImmediate` para background | Simples, sem dependências extras. Produção: BullMQ (Redis) ou SQS consumer dedicado |
| Itens processados sequencialmente | Sem paralelismo por item. Produção: processar em paralelo com controle de concorrência |
| Polling a cada 2s | Simples. Produção: WebSocket ou Server-Sent Events para push real-time |
| CartOrder sem autenticação | Qualquer um pode consultar qualquer pedido pelo ID. Produção: JWT + ownership check |
| Redis single node | Sem replicação. Produção: Redis Cluster ou Sentinel |
| SQS consumer no mesmo processo | Produção: worker separado |
| `fetch` nativo para ERP | Node 20+ nativo. Produção: `@nestjs/axios` + interceptors para observabilidade |

---

## Próximos passos

- [ ] Migrar SQLite para PostgreSQL com migrations TypeORM
- [ ] Autenticação JWT + ownership de CartOrders
- [ ] Processamento paralelo de itens do carrinho com semáforo
- [ ] BullMQ para fila de background (substituir `setImmediate`)
- [ ] WebSocket ou SSE para push de status em vez de polling
- [ ] Dead-letter queue para mensagens SQS com falha
- [ ] Rate limiting por IP com `@nestjs/throttler`
- [ ] Documentação Swagger com `@nestjs/swagger`
- [ ] Observabilidade: Prometheus + OpenTelemetry
- [ ] CI/CD: GitHub Actions com lint + test + build
- [ ] Persistência do carrinho em localStorage
- [ ] Paginação na listagem de pedidos
