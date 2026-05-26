import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

import { Product } from '../products/entities/product.entity';
import { Order, OrderStatus } from '../orders/entities/order.entity';
import { RedisService } from '../../infra/redis/redis.service';
import { SqsService } from '../../infra/queue/sqs.service';
import { ErpService } from '../../lib/erp/erp.service';
import {
  InsufficientStockException,
  ProductNotFoundException,
  ResourceLockedException,
  ErpTemporaryException,
  ErpTimeoutException,
} from '../../shared/errors/app.exceptions';
import { withRetry } from '../../shared/utils/retry';
import { CheckoutDto } from './dto/checkout.dto';
import { CartCheckoutDto, CartCheckoutItemDto, CartItemResult } from './dto/checkout-cart.dto';

@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    @InjectRepository(Product) private readonly productRepo: Repository<Product>,
    private readonly dataSource: DataSource,
    private readonly redisService: RedisService,
    private readonly sqsService: SqsService,
    private readonly erpService: ErpService,
  ) {}

  async checkout(dto: CheckoutDto, idempotencyKey: string): Promise<Order> {
    // ── 1. Idempotência ──────────────────────────────────────────────────────
    const cached = await this.redisService.getIdempotentResult<Order>(idempotencyKey);
    if (cached) {
      this.logger.log({ idempotencyKey }, 'Returning cached idempotent result');
      return cached;
    }

    // ── 2. Lock distribuído por produto ──────────────────────────────────────
    const lockKey = `lock:product:${dto.productId}`;
    const lockValue = uuidv4();
    const acquired = await this.redisService.acquireLock(lockKey, lockValue);

    if (!acquired) throw new ResourceLockedException();

    try {
      // ── 3. Verificação de estoque (rápida, antes de chamar ERP) ──────────
      const product = await this.productRepo.findOne({ where: { id: dto.productId } });
      if (!product) throw new ProductNotFoundException(dto.productId);
      if (product.stock < dto.quantity) throw new InsufficientStockException();

      // ── 4. Integração ERP com retry e backoff exponencial ────────────────
      await withRetry(() => this.erpService.processOrder(dto), {
        maxAttempts: 3,
        baseDelayMs: 800,
        label: 'ERP',
      });

      // ── 5. Transação: decremento atômico de estoque + criação de pedido ──
      const order = await this.dataSource.transaction(async (manager) => {
        const updateResult = await manager
          .createQueryBuilder()
          .update(Product)
          .set({ stock: () => `stock - ${dto.quantity}` })
          .where('id = :id AND stock >= :qty', { id: dto.productId, qty: dto.quantity })
          .execute();

        if (updateResult.affected === 0) {
          throw new InsufficientStockException();
        }

        const newOrder = manager.create(Order, {
          productId: dto.productId,
          quantity: dto.quantity,
          totalPrice: Number(product.price) * dto.quantity,
          status: OrderStatus.CONFIRMED,
          idempotencyKey,
        });

        return manager.save(Order, newOrder);
      });

      this.logger.log({ orderId: order.id, productId: dto.productId }, 'Checkout successful');
      this.sqsService.sendOrderEvent(order);
      await this.redisService.setIdempotentResult(idempotencyKey, order);

      return order;
    } finally {
      await this.redisService.releaseLock(lockKey, lockValue);
    }
  }

  /**
   * Processa todos os itens do carrinho em uma única chamada.
   * Cada item tem seu próprio idempotencyKey — falhas em itens individuais
   * não bloqueiam os demais. Locks adquiridos em ordem determinística
   * (por productId) para evitar deadlock.
   */
  async checkoutCart(dto: CartCheckoutDto): Promise<CartItemResult[]> {
    // Ordena por productId para aquisição determinística de locks (evita deadlock)
    const items = [...dto.items].sort((a, b) => a.productId.localeCompare(b.productId));

    const results: CartItemResult[] = [];

    for (const item of items) {
      const result = await this.processCartItem(item);
      results.push(result);
    }

    const successCount = results.filter((r) => r.order).length;
    this.logger.log(
      { successCount, total: results.length },
      'Cart checkout completed',
    );

    // Retorna na ordem original do carrinho
    return dto.items.map(
      (item) => results.find((r) => r.productId === item.productId)!,
    );
  }

  private async processCartItem(item: CartCheckoutItemDto): Promise<CartItemResult> {
    // ── Idempotência ─────────────────────────────────────────────────────────
    const cached = await this.redisService.getIdempotentResult<Order>(item.idempotencyKey);
    if (cached) {
      this.logger.log({ idempotencyKey: item.idempotencyKey }, '[Cart] Returning cached result');
      return { productId: item.productId, order: cached };
    }

    // ── Lock ─────────────────────────────────────────────────────────────────
    const lockKey = `lock:product:${item.productId}`;
    const lockValue = uuidv4();
    const acquired = await this.redisService.acquireLock(lockKey, lockValue);

    if (!acquired) {
      return {
        productId: item.productId,
        error: { code: 'RESOURCE_LOCKED', message: 'Recurso temporariamente bloqueado', retryable: true },
      };
    }

    try {
      const product = await this.productRepo.findOne({ where: { id: item.productId } });
      if (!product) {
        return {
          productId: item.productId,
          error: { code: 'PRODUCT_NOT_FOUND', message: `Produto ${item.productId} não encontrado`, retryable: false },
        };
      }

      if (product.stock < item.quantity) {
        return {
          productId: item.productId,
          error: { code: 'INSUFFICIENT_STOCK', message: 'Estoque insuficiente', retryable: false },
        };
      }

      // ── ERP com retry ────────────────────────────────────────────────────
      await withRetry(
        () => this.erpService.processOrder({ productId: item.productId, quantity: item.quantity }),
        { maxAttempts: 3, baseDelayMs: 800, label: `ERP[${item.productId.substring(0, 8)}]` },
      );

      // ── Transação atômica ─────────────────────────────────────────────────
      const order = await this.dataSource.transaction(async (manager) => {
        const updateResult = await manager
          .createQueryBuilder()
          .update(Product)
          .set({ stock: () => `stock - ${item.quantity}` })
          .where('id = :id AND stock >= :qty', { id: item.productId, qty: item.quantity })
          .execute();

        if (updateResult.affected === 0) throw new InsufficientStockException();

        return manager.save(
          Order,
          manager.create(Order, {
            productId: item.productId,
            quantity: item.quantity,
            totalPrice: Number(product.price) * item.quantity,
            status: OrderStatus.CONFIRMED,
            idempotencyKey: item.idempotencyKey,
          }),
        );
      });

      this.logger.log({ orderId: order.id, productId: item.productId }, '[Cart] Item confirmed');
      this.sqsService.sendOrderEvent(order);
      await this.redisService.setIdempotentResult(item.idempotencyKey, order);

      return { productId: item.productId, order };
    } catch (err: unknown) {
      if (err instanceof ErpTemporaryException) {
        return { productId: item.productId, error: { code: 'ERP_TEMPORARY', message: 'ERP temporariamente indisponível', retryable: true } };
      }
      if (err instanceof ErpTimeoutException) {
        return { productId: item.productId, error: { code: 'ERP_TIMEOUT', message: 'ERP timeout', retryable: true } };
      }
      if (err instanceof InsufficientStockException) {
        return { productId: item.productId, error: { code: 'INSUFFICIENT_STOCK', message: 'Estoque insuficiente', retryable: false } };
      }
      this.logger.error({ err, productId: item.productId }, '[Cart] Unexpected error');
      return { productId: item.productId, error: { code: 'UNKNOWN', message: 'Erro inesperado', retryable: false } };
    } finally {
      await this.redisService.releaseLock(lockKey, lockValue);
    }
  }
}
