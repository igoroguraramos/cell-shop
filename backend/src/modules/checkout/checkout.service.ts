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
} from '../../shared/errors/app.exceptions';
import { withRetry } from '../../shared/utils/retry';
import { CheckoutDto } from './dto/checkout.dto';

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
        // UPDATE atômico com condição — garante que stock nunca vai negativo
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

      // ── 6. Publicação do evento SQS (fire-and-forget) ────────────────────
      this.sqsService.sendOrderEvent(order);

      // ── 7. Armazena resultado para idempotência ───────────────────────────
      await this.redisService.setIdempotentResult(idempotencyKey, order);

      return order;
    } finally {
      // Libera lock mesmo em caso de erro
      await this.redisService.releaseLock(lockKey, lockValue);
    }
  }
}
