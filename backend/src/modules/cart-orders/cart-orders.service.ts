import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

import { CartOrder, CartOrderStatus } from './entities/cart-order.entity';
import { CartOrderItem, CartOrderItemStatus } from './entities/cart-order-item.entity';
import { Product } from '../products/entities/product.entity';
import { RedisService } from '../../infra/redis/redis.service';
import { SqsService } from '../../infra/queue/sqs.service';
import { ErpService } from '../../lib/erp/erp.service';
import {
  InsufficientStockException,
  ErpTemporaryException,
  ErpTimeoutException,
} from '../../shared/errors/app.exceptions';
import { withRetry } from '../../shared/utils/retry';
import { CreateCartOrderDto } from './dto/create-cart-order.dto';

@Injectable()
export class CartOrdersService {
  private readonly logger = new Logger(CartOrdersService.name);

  constructor(
    @InjectRepository(CartOrder) private readonly cartOrderRepo: Repository<CartOrder>,
    @InjectRepository(CartOrderItem) private readonly itemRepo: Repository<CartOrderItem>,
    @InjectRepository(Product) private readonly productRepo: Repository<Product>,
    private readonly dataSource: DataSource,
    private readonly redisService: RedisService,
    private readonly sqsService: SqsService,
    private readonly erpService: ErpService,
  ) {}

  /**
   * Cria o CartOrder com status PENDING e dispara o processamento em background.
   * Retorna imediatamente com 202 — o cliente deve fazer polling em GET /cart-orders/:id.
   */
  async create(dto: CreateCartOrderDto): Promise<CartOrder> {
    const cartOrder = await this.cartOrderRepo.save(
      this.cartOrderRepo.create({ status: CartOrderStatus.PENDING }),
    );

    const items = dto.items.map((item) =>
      this.itemRepo.create({
        cartOrderId: cartOrder.id,
        productId: item.productId,
        quantity: item.quantity,
        idempotencyKey: item.idempotencyKey,
        status: CartOrderItemStatus.PENDING,
      }),
    );
    await this.itemRepo.save(items);

    // Dispara processamento assíncrono sem bloquear a resposta HTTP
    setImmediate(() => {
      this.processCartOrder(cartOrder.id).catch((err: unknown) => {
        this.logger.error({ err, cartOrderId: cartOrder.id }, 'Background processing failed');
      });
    });

    return this.findOne(cartOrder.id);
  }

  async findAll(): Promise<CartOrder[]> {
    return this.cartOrderRepo.find({
      relations: { items: { product: true } },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<CartOrder> {
    const cartOrder = await this.cartOrderRepo.findOne({
      where: { id },
      relations: { items: { product: true } },
    });
    if (!cartOrder) throw new NotFoundException(`CartOrder ${id} não encontrado`);
    return cartOrder;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Processamento assíncrono (roda fora do contexto HTTP)
  // ─────────────────────────────────────────────────────────────────────────

  private async processCartOrder(cartOrderId: string): Promise<void> {
    await this.cartOrderRepo.update(cartOrderId, { status: CartOrderStatus.PROCESSING });
    this.logger.log({ cartOrderId }, 'Cart order processing started');

    const cartOrder = await this.findOne(cartOrderId);

    // Ordena por productId — garante aquisição de locks em ordem determinística (evita deadlock)
    const items = [...cartOrder.items].sort((a, b) => a.productId.localeCompare(b.productId));

    let totalPrice = 0;

    for (const item of items) {
      const itemTotal = await this.processItem(item);
      if (itemTotal !== null) totalPrice += itemTotal;
    }

    // Calcula status final do pedido com base no resultado dos itens
    const finalItems = await this.itemRepo.find({ where: { cartOrderId } });
    const confirmed = finalItems.filter((i) => i.status === CartOrderItemStatus.CONFIRMED).length;
    const failed = finalItems.filter((i) => i.status === CartOrderItemStatus.FAILED).length;

    let finalStatus: CartOrderStatus;
    if (confirmed === finalItems.length) finalStatus = CartOrderStatus.CONFIRMED;
    else if (failed === finalItems.length) finalStatus = CartOrderStatus.FAILED;
    else finalStatus = CartOrderStatus.PARTIAL;

    await this.cartOrderRepo.update(cartOrderId, {
      status: finalStatus,
      totalPrice: totalPrice > 0 ? totalPrice : null,
    });

    this.logger.log({ cartOrderId, finalStatus, confirmed, failed }, 'Cart order done');
  }

  /**
   * Processa um único item: lock → estoque → ERP (com retry) → transação atômica.
   * Retorna o valor total do item se confirmado, null se falhou.
   */
  private async processItem(item: CartOrderItem): Promise<number | null> {
    // ── Idempotência ─────────────────────────────────────────────────────────
    const cached = await this.redisService.getIdempotentResult<{ erpOrderId: string }>(
      item.idempotencyKey,
    );
    if (cached) {
      this.logger.log({ idempotencyKey: item.idempotencyKey }, '[CartOrder] Idempotent hit');
      await this.itemRepo.update(item.id, {
        status: CartOrderItemStatus.CONFIRMED,
        unitPrice: item.product.price,
        erpOrderId: cached.erpOrderId,
      });
      return Number(item.product.price) * item.quantity;
    }

    await this.itemRepo.update(item.id, { status: CartOrderItemStatus.PROCESSING });

    const lockKey = `lock:product:${item.productId}`;
    const lockValue = uuidv4();
    let acquired = false;

    try {
      acquired = await this.redisService.acquireLock(lockKey, lockValue);
      if (!acquired) {
        await this.itemRepo.update(item.id, {
          status: CartOrderItemStatus.FAILED,
          errorCode: 'RESOURCE_LOCKED',
        });
        return null;
      }

      // ── Verificação de estoque ─────────────────────────────────────────────
      const product = await this.productRepo.findOne({ where: { id: item.productId } });
      if (!product) {
        await this.itemRepo.update(item.id, {
          status: CartOrderItemStatus.FAILED,
          errorCode: 'PRODUCT_NOT_FOUND',
        });
        return null;
      }
      if (product.stock < item.quantity) {
        await this.itemRepo.update(item.id, {
          status: CartOrderItemStatus.FAILED,
          errorCode: 'INSUFFICIENT_STOCK',
        });
        return null;
      }

      // ── ERP com retry ────────────────────────────────────────────────────
      const erpResult = await withRetry(
        () => this.erpService.processOrder({ productId: item.productId, quantity: item.quantity }),
        { maxAttempts: 3, baseDelayMs: 800, label: `ERP[${item.productId.substring(0, 8)}]` },
      );

      // ── Transação atômica: decrementa estoque + confirma item ────────────
      await this.dataSource.transaction(async (manager) => {
        const result = await manager
          .createQueryBuilder()
          .update(Product)
          .set({ stock: () => `stock - ${item.quantity}` })
          .where('id = :id AND stock >= :qty', { id: item.productId, qty: item.quantity })
          .execute();

        if (result.affected === 0) throw new InsufficientStockException();

        await manager.update(CartOrderItem, item.id, {
          status: CartOrderItemStatus.CONFIRMED,
          unitPrice: product.price,
          erpOrderId: erpResult.erpOrderId,
        });
      });

      await this.redisService.setIdempotentResult(item.idempotencyKey, {
        erpOrderId: erpResult.erpOrderId,
      });

      this.logger.log(
        { itemId: item.id, productId: item.productId, erpOrderId: erpResult.erpOrderId },
        '[CartOrder] Item confirmed',
      );

      // Publica evento SQS com estrutura compatível com o consumer existente
      this.sqsService.sendOrderEvent({
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        totalPrice: Number(product.price) * item.quantity,
        status: 'CONFIRMED',
      } as any);

      return Number(product.price) * item.quantity;
    } catch (err: unknown) {
      let errorCode = 'UNKNOWN';
      if (err instanceof ErpTemporaryException) errorCode = 'ERP_TEMPORARY';
      else if (err instanceof ErpTimeoutException) errorCode = 'ERP_TIMEOUT';
      else if (err instanceof InsufficientStockException) errorCode = 'INSUFFICIENT_STOCK';

      this.logger.warn({ errorCode, itemId: item.id }, '[CartOrder] Item failed');
      await this.itemRepo.update(item.id, {
        status: CartOrderItemStatus.FAILED,
        errorCode,
      });
      return null;
    } finally {
      if (acquired) await this.redisService.releaseLock(lockKey, lockValue);
    }
  }
}
