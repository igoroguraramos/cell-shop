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

---

# Contexto do Projeto

Mini aplicação fullstack de checkout para compra de capinhas de celular.

Objetivo:
demonstrar arquitetura backend/frontend, concorrência, idempotência, resiliência, checkout assíncrono e organização de código.

Stack:

* NestJS
* TypeScript
* TypeORM
* SQLite
* Redis
* Jest
* React
* React Router DOM v6
* Vite
* Docker
* LocalStack

---

# Estado atual da aplicação

## Containers Docker (5 serviços)

| Serviço | Porta | Descrição |
|---|---|---|
| `frontend` | 3000 | React + Vite |
| `backend` | 3001 | NestJS API |
| `erp-mock` | 3002 | ERP externo mockado (Node.js puro) |
| `redis` | 6379 | Lock distribuído + idempotência |
| `localstack` | 4566 | SQS fake |

## Produtos no seed (18 produtos)

iPhone 16, iPhone 15 Pro, iPhone 15, iPhone 14, Samsung S24 Ultra, Samsung S24, Samsung A55, Samsung A35, Xiaomi Redmi Note 13 Pro, Xiaomi Redmi Note 13, Poco X6 Pro, Poco F6, Motorola Edge 50 Pro, Motorola Moto G85, Motorola Moto G Power, Google Pixel 8 Pro, Google Pixel 8, Nokia G42.

Seed é incremental: insere ausentes e **sempre** atualiza `imageUrl` nos existentes (force-update a cada restart). Não apaga dados.

Imagens: Unsplash CDN (`images.unsplash.com`) com foto específica por produto — 18 IDs curados, todos capinhas ou smartphones em contexto de produto. URL com `?w=400&h=280&fit=crop&auto=format`.

## Fluxo principal implementado (assíncrono)

```
1. Home (/)          → Grid de produtos com foto + "Adicionar ao carrinho"
2. Cart (/cart)      → Lista itens com imagem, ajuste de qtd, total
3. Checkout          → POST /api/cart-orders → 202 Accepted + id
4.                   → Navega para /cart-orders/:id (carrinho limpo)
5. CartOrderStatus   → Polling GET /api/cart-orders/:id a cada 2s
6.                   → Exibe status por item (⏳ PENDING → 🔄 PROCESSING → ✅/❌)
7.                   → Para polling quando CONFIRMED | PARTIAL | FAILED
8.                   → Redireciona automaticamente para /orders após 1,5s
9. Orders (/orders)  → Histórico agrupado por CartOrder ("Pedido 1", "Pedido 2"...)
                       → cada pedido exibe: status, total, data, itens com foto
```

---

# Diretrizes Arquiteturais

## Backend

Estrutura:

```
src/
  modules/
    products/       → GET /products, GET /products/:id
    orders/         → GET /orders, GET /orders/:id
    checkout/       → POST /checkout (single-item, síncrono — mantido para testes)
    cart-orders/    → GET /cart-orders (lista), POST /cart-orders (202), GET /cart-orders/:id (polling)
    health/         → GET /health
    seed/           → Auto-seed incremental com 18 produtos
  infra/
    redis/          → Lock distribuído + idempotência
    queue/          → SQS producer + consumer
  lib/erp/          → Client HTTP para ERP externo
  shared/
    errors/         → Exceções customizadas (isRetryable)
    filters/        → Global exception filter
    pipes/          → ZodValidationPipe
    decorators/     → @IdempotencyKey()
    utils/          → sleep, withRetry
```

Regras:

* usar TypeScript strict, evitar `any`
* validar requests com Zod + ZodValidationPipe
* usar DTOs para todas as entradas
* tratamento global de erros via AllExceptionsFilter
* logs estruturados com NestJS Logger
* separar regras de negócio da camada HTTP

### Entidades principais

**`Product`** (`products`)
- `id`, `name`, `price`, `stock`, `imageUrl` (nullable), timestamps

**`Order`** (`orders`) — pedido single-item do endpoint `/checkout`
- `id`, `productId`, `quantity`, `totalPrice`, `status`, `idempotencyKey`, timestamps

**`CartOrder`** (`cart_orders`) — pedido do carrinho (N produtos)
- `id`, `status` (PENDING | PROCESSING | CONFIRMED | PARTIAL | FAILED), `totalPrice`, timestamps

**`CartOrderItem`** (`cart_order_items`) — cada produto do carrinho
- `id`, `cartOrderId`, `productId`, `quantity`, `unitPrice`, `status` (PENDING | PROCESSING | CONFIRMED | FAILED), `errorCode`, `erpOrderId`, `idempotencyKey`, timestamps

### Módulo cart-orders — fluxo assíncrono

```
GET /api/cart-orders
  → retorna todos os CartOrders com items e products, ordenados por createdAt DESC

POST /api/cart-orders
  → valida com Zod (items: [{productId, quantity, idempotencyKey}])
  → cria CartOrder (PENDING) + CartOrderItems (PENDING)
  → retorna 202 com CartOrder
  → setImmediate → processCartOrder() em background:
      → CartOrder: PENDING → PROCESSING
      → para cada item (sort por productId — evita deadlock):
          → idempotência: Redis cache check
          → PENDING → PROCESSING
          → Redis lock por produto (SET NX PX 15000)
          → verifica estoque
          → ERP HTTP (withRetry: 3 tentativas, 800ms backoff exponencial)
          → transação atômica: stock decrement + item CONFIRMED
          → publica SQS event (fire-and-forget)
          → ou item FAILED + errorCode
      → CartOrder: CONFIRMED | PARTIAL | FAILED + totalPrice

GET /api/cart-orders/:id
  → retorna CartOrder com items e products
  → usado pelo frontend para polling
```

### ERP externo

`backend/src/lib/erp/erp.service.ts` faz HTTP call via `fetch` nativo (Node 20):

* URL: `${ERP_URL}/process` (env var `ERP_URL`, default `http://erp-mock:3002`)
* HTTP 503 → `ErpTemporaryException` (retryable)
* HTTP 504 → `ErpTimeoutException` (retryable)
* Timeout: `AbortSignal.timeout(6000)`
* `withRetry`: 3 tentativas, 800ms base, backoff exponencial

`erp-mock/index.js` — Node.js puro:
* delay 500ms–3s
* 10% → 504 (timeout)
* 25% → 503 (falha temporária)
* 65% → 200 + `{ erpOrderId }`

---

## Frontend

Estrutura:

```
src/
  components/
    Navbar.tsx           → links + ícone SVG de carrinho com badge
    ProductCard.tsx      → foto do produto + Add to Cart
    LoadingSpinner.tsx
    StatusMessage.tsx
  pages/
    Home.tsx             → grid 3 colunas de produtos
    Cart.tsx             → carrinho com imagens + botão "Finalizar compra"
    CartOrderStatus.tsx  → polling de status item a item
    Orders.tsx           → histórico de pedidos
  services/
    api.ts
    products.service.ts
    checkout.service.ts
    orders.service.ts
    cart-orders.service.ts
  hooks/
    useProducts.ts
    useOrders.ts
    useCheckout.ts
    useCreateCartOrder.ts   → mutation POST /cart-orders + navigate para status
    useCartOrderStatus.ts   → useQuery com refetchInterval: 2000 + auto-redirect para /orders
    useCartOrders.ts        → GET /cart-orders (lista para página Orders)
  store/
    useCartStore.ts         → CartItem[] (product, quantity, idempotencyKey)
  types/
    index.ts                → Product, Order, CartItem, CartOrder, CartOrderItem
```

### Rotas

| Path | Componente | Descrição |
|---|---|---|
| `/` | `Home` | Grid de produtos com Add to Cart |
| `/cart` | `Cart` | Carrinho + botão checkout |
| `/cart-orders/:id` | `CartOrderStatus` | Polling de status do pedido |
| `/orders` | `Orders` | Histórico de pedidos |

### Cart Store (Zustand)

`useCartStore` gerencia `CartItem[]`:
* `product: Product` — dados completos incluindo `imageUrl`
* `quantity: number`
* `idempotencyKey: string` — UUID gerado na adição, estável por item

Ações: `addItem` (auto-incrementa se já existe), `removeItem`, `updateQuantity`, `clearCart`, `getTotalItems`, `getTotalPrice`.

### Hooks principais

| Hook | Responsabilidade |
|---|---|
| `useProducts` | GET /api/products |
| `useOrders` | GET /api/orders (pedidos single-item) |
| `useCartOrders` | GET /api/cart-orders (CartOrders agrupados para /orders) |
| `useCreateCartOrder` | POST /api/cart-orders → navigate para status |
| `useCartOrderStatus(id)` | GET /api/cart-orders/:id com polling a cada 2s + auto-redirect ao finalizar |

### Polling de status e redirecionamento automático

`useCartOrderStatus` usa `refetchInterval` dinâmico:
```typescript
refetchInterval: (query) => {
  const status = query.state.data?.status;
  if (['CONFIRMED', 'PARTIAL', 'FAILED'].includes(status)) return false;
  return 2_000; // continua polling
}
```

`CartOrderStatus` redireciona automaticamente para `/orders` após 1,5s quando o status é terminal (CONFIRMED | PARTIAL | FAILED), permitindo que o usuário veja brevemente o resultado antes de ir ao histórico.

### Página Orders — CartOrders agrupados

`Orders.tsx` usa `useCartOrders` (GET /api/cart-orders) e exibe cada `CartOrder` como um card numerado ("Pedido 1", "Pedido 2"...) com:
- Badge de status do pedido (Confirmado | Parcial | Aguardando | Processando | Falhou)
- Total confirmado (quando disponível)
- Data/hora de criação
- Lista de itens com foto, nome, quantidade, valor e ícone de status individual

### ProductCard com imagem

`ProductImage` usa `useState` para fallback:
* Se `product.imageUrl` existe e carrega → exibe a imagem
* Se erro no load → exibe placeholder emoji 📱 com cor por inicial do nome

---

# Regras de Negócio

A aplicação deve:

* listar 18 produtos com foto
* carrinho multi-produto com quantidades ajustáveis
* checkout assíncrono: 202 Accepted + polling até status final
* impedir estoque negativo (dupla proteção)
* tratar concorrência entre pedidos simultâneos (Redis lock + UPDATE condicional)
* evitar pedidos duplicados (idempotencyKey por item, Redis 24h)
* comunicar com ERP externo via HTTP com retry e backoff
* exibir status individual por item (PENDING → PROCESSING → CONFIRMED | FAILED)
* publicar evento SQS após cada item confirmado

Cenários tratados:

* sucesso total (CartOrder: CONFIRMED)
* sucesso parcial (CartOrder: PARTIAL)
* falha total (CartOrder: FAILED)
* estoque insuficiente (item: FAILED + INSUFFICIENT_STOCK)
* ERP temporariamente indisponível (retry automático, depois FAILED + ERP_TEMPORARY)
* ERP timeout (retry automático, depois FAILED + ERP_TIMEOUT)
* recurso bloqueado (item: FAILED + RESOURCE_LOCKED)
* pedido duplicado (idempotency hit no Redis — retorna cacheado)

---

# Estratégias Técnicas

## Checkout assíncrono (padrão 202 + polling)

```
POST → 202 Accepted + { id, status: PENDING }
         ↓
     background processing (setImmediate)
         ↓
GET /:id → { status: PROCESSING, items: [...] }   ← polling a cada 2s
         ↓
GET /:id → { status: CONFIRMED | PARTIAL | FAILED }  ← polling para
```

Em produção: substituir `setImmediate` por BullMQ ou SQS consumer.

## Concorrência

**Camada 1 — Redis lock**
```
SET lock:product:{id} {lockValue} NX PX 15000
```
Locks adquiridos em ordem lexicográfica por `productId` — evita deadlock com múltiplos itens.

**Camada 2 — UPDATE condicional**
```sql
UPDATE products SET stock = stock - :qty WHERE id = :id AND stock >= :qty
```
`affected === 0` → `InsufficientStockException`.

## Idempotência

UUID por item gerado no `addItem()` do store. Backend armazena resultado em Redis por 24h. Retentativas retornam cacheado sem reprocessar ERP.

## Retry

`withRetry(fn, { maxAttempts: 3, baseDelayMs: 800 })` — backoff exponencial: 800ms → 1.6s → 3.2s. Só retenta erros com `isRetryable = true`.

---

# Infraestrutura

Docker Compose sobe 5 serviços:

| Serviço | Porta | Depende de |
|---|---|---|
| `erp-mock` | 3002 | — |
| `redis` | 6379 | — |
| `localstack` | 4566 | — |
| `backend` | 3001 | redis (healthy), localstack (healthy), erp-mock (healthy) |
| `frontend` | 3000 | backend |

```bash
docker compose up --build
```

Variáveis de ambiente do backend:
```
ERP_URL=http://erp-mock:3002
REDIS_URL=redis://redis:6379
DATABASE_URL=file:/app/data/dev.db
SQS_QUEUE_URL=http://localstack:4566/000000000000/orders
```

---

# AWS Fake

LocalStack simula SQS.

Fluxo:
* `CartOrdersService` publica evento por item confirmado (fire-and-forget)
* `SqsConsumer` faz long polling em background e processa mensagens
* Falhas no SQS não bloqueiam o checkout

---

# Testes

Backend (Jest):
* testes unitários com mocks
* testes E2E com SQLite real e Redis/ERP mockados
* teste de concorrência: 10 requests simultâneas, estoque 5

Frontend (Vitest + Testing Library):
* `ProductCard.test.tsx` — renderização, Add to Cart, estoque esgotado

---

# Qualidade

* ESLint + Prettier
* Zod em todos os DTOs (backend e frontend)
* Global exception filter com logs 5xx
* Logs estruturados com contexto (NestJS Logger)
* .env.example
* README completo

---

# Prompt Principal

Você é um engenheiro de software senior especialista em NestJS, TypeScript, React, Docker e arquitetura fullstack.

O projeto é um boilerplate FULLSTACK production-ready para checkout de capinhas de celular.

O foco é:
- arquitetura limpa e modular
- checkout assíncrono (202 Accepted + polling)
- concorrência e idempotência
- resiliência (ERP externo instável, retry, backoff)
- código limpo sem over-engineering
- Docker funcional com 5 serviços

Nunca introduzir novas libs sem justificativa clara.
Manter consistência com o padrão já estabelecido no projeto.
Sempre ler o contexto em `.ai/` e `README.md` antes de gerar código.

---

# Observações

A IA foi utilizada como apoio de produtividade para:

* geração de boilerplate
* estruturação arquitetural
* setup inicial
* evolução do carrinho, ERP externo e checkout assíncrono
* documentação

Toda implementação foi revisada e ajustada manualmente.
