import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CheckoutService } from './checkout.service';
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

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockProduct = {
  id: 'product-uuid-1',
  name: 'Capinha iPhone',
  price: 34.9,
  stock: 5,
};

const mockOrder: Partial<Order> = {
  id: 'order-uuid-1',
  productId: mockProduct.id,
  quantity: 2,
  totalPrice: 69.8,
  status: OrderStatus.CONFIRMED,
  idempotencyKey: 'idem-key-1',
};

const mockProductRepo = {
  findOne: jest.fn(),
};

const mockManager = {
  createQueryBuilder: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  execute: jest.fn().mockResolvedValue({ affected: 1 }),
  create: jest.fn().mockReturnValue(mockOrder),
  save: jest.fn().mockResolvedValue(mockOrder),
};

const mockDataSource = {
  transaction: jest.fn().mockImplementation(async (cb: (manager: typeof mockManager) => Promise<Order>) =>
    cb(mockManager),
  ),
};

const mockRedisService = {
  getIdempotentResult: jest.fn().mockResolvedValue(null),
  setIdempotentResult: jest.fn().mockResolvedValue(undefined),
  acquireLock: jest.fn().mockResolvedValue(true),
  releaseLock: jest.fn().mockResolvedValue(undefined),
};

const mockSqsService = {
  sendOrderEvent: jest.fn().mockResolvedValue(undefined),
};

const mockErpService = {
  processOrder: jest.fn().mockResolvedValue({ erpOrderId: 'ERP-12345' }),
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('CheckoutService', () => {
  let service: CheckoutService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CheckoutService,
        { provide: getRepositoryToken(Product), useValue: mockProductRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: RedisService, useValue: mockRedisService },
        { provide: SqsService, useValue: mockSqsService },
        { provide: ErpService, useValue: mockErpService },
      ],
    }).compile();

    service = module.get<CheckoutService>(CheckoutService);
  });

  describe('checkout', () => {
    const dto = { productId: mockProduct.id, quantity: 2 };
    const idempotencyKey = 'test-idem-key';

    it('deve processar o checkout com sucesso', async () => {
      mockProductRepo.findOne.mockResolvedValue(mockProduct);

      const result = await service.checkout(dto, idempotencyKey);

      expect(result).toEqual(mockOrder);
      expect(mockErpService.processOrder).toHaveBeenCalledWith(dto);
      expect(mockRedisService.setIdempotentResult).toHaveBeenCalledWith(idempotencyKey, mockOrder);
      expect(mockRedisService.releaseLock).toHaveBeenCalled();
    });

    it('deve retornar resultado cacheado se a chave de idempotência já existe', async () => {
      mockRedisService.getIdempotentResult.mockResolvedValueOnce(mockOrder);

      const result = await service.checkout(dto, idempotencyKey);

      expect(result).toEqual(mockOrder);
      expect(mockErpService.processOrder).not.toHaveBeenCalled();
      expect(mockProductRepo.findOne).not.toHaveBeenCalled();
    });

    it('deve lançar ResourceLockedException se o lock não for adquirido', async () => {
      mockRedisService.acquireLock.mockResolvedValueOnce(false);

      await expect(service.checkout(dto, idempotencyKey)).rejects.toBeInstanceOf(ResourceLockedException);
    });

    it('deve lançar ProductNotFoundException se o produto não existir', async () => {
      mockProductRepo.findOne.mockResolvedValue(null);

      await expect(service.checkout(dto, idempotencyKey)).rejects.toBeInstanceOf(ProductNotFoundException);
      expect(mockRedisService.releaseLock).toHaveBeenCalled();
    });

    it('deve lançar InsufficientStockException se o estoque for insuficiente', async () => {
      mockProductRepo.findOne.mockResolvedValue({ ...mockProduct, stock: 1 });
      // quantity = 2, stock = 1

      await expect(service.checkout(dto, idempotencyKey)).rejects.toBeInstanceOf(InsufficientStockException);
      expect(mockRedisService.releaseLock).toHaveBeenCalled();
    });

    it('deve liberar o lock mesmo quando o ERP falha', async () => {
      mockProductRepo.findOne.mockResolvedValue(mockProduct);
      mockErpService.processOrder.mockRejectedValue(new Error('ERP down'));

      await expect(service.checkout(dto, idempotencyKey)).rejects.toThrow();
      expect(mockRedisService.releaseLock).toHaveBeenCalled();
    });

    it('deve publicar evento SQS após checkout bem-sucedido', async () => {
      mockProductRepo.findOne.mockResolvedValue(mockProduct);

      await service.checkout(dto, idempotencyKey);

      expect(mockSqsService.sendOrderEvent).toHaveBeenCalledWith(mockOrder);
    });
  });
});
