process.env.DATABASE_URL = 'file:./data/test-concurrency.db';
process.env.SQS_QUEUE_URL = '';

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as fs from 'fs';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/shared/filters/all-exceptions.filter';
import { Product } from '../src/modules/products/entities/product.entity';
import { RedisService } from '../src/infra/redis/redis.service';
import { ErpService } from '../src/lib/erp/erp.service';
import { SqsService } from '../src/infra/queue/sqs.service';
import { SqsConsumer } from '../src/infra/queue/sqs.consumer';
import { REDIS_CLIENT } from '../src/infra/redis/redis.module';

/**
 * Teste de concorrência: 10 requests simultâneas para produto com stock = 5.
 * Verifica que exatamente 5 têm sucesso e o estoque final é 0 (nunca negativo).
 *
 * O Redis lock é mockado como "sempre concedido" — o foco aqui é o UPDATE
 * condicional do SQLite que protege contra race conditions no banco.
 */

const mockRedisService = {
  getIdempotentResult: jest.fn().mockResolvedValue(null),
  setIdempotentResult: jest.fn().mockResolvedValue(undefined),
  acquireLock: jest.fn().mockResolvedValue(true),
  releaseLock: jest.fn().mockResolvedValue(undefined),
  ping: jest.fn().mockResolvedValue('PONG'),
};

const mockErpService = { processOrder: jest.fn().mockResolvedValue({ erpOrderId: 'ERP-CONCURRENT' }) };
const mockSqsService = { sendOrderEvent: jest.fn().mockResolvedValue(undefined) };
const mockSqsConsumer = { startPolling: jest.fn() };
const mockRedisClient = { get: jest.fn(), set: jest.fn(), eval: jest.fn(), ping: jest.fn() };

describe('Checkout — Concorrência', () => {
  let app: INestApplication;
  let productId: string;
  let productRepo: Repository<Product>;

  const INITIAL_STOCK = 5;
  const CONCURRENT_REQUESTS = 10;

  beforeAll(async () => {
    if (!fs.existsSync('./data')) fs.mkdirSync('./data', { recursive: true });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(REDIS_CLIENT).useValue(mockRedisClient)
      .overrideProvider(RedisService).useValue(mockRedisService)
      .overrideProvider(ErpService).useValue(mockErpService)
      .overrideProvider(SqsService).useValue(mockSqsService)
      .overrideProvider(SqsConsumer).useValue(mockSqsConsumer)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    productRepo = moduleFixture.get<Repository<Product>>(getRepositoryToken(Product));

    // Produto de teste com estoque controlado
    const product = await productRepo.save({
      name: 'Capinha Concorrência Test',
      price: 9.99,
      stock: INITIAL_STOCK,
    });
    productId = product.id;
  });

  afterAll(async () => {
    await app.close();
    try { fs.unlinkSync('./data/test-concurrency.db'); } catch {}
  });

  it(`deve processar ${CONCURRENT_REQUESTS} requests simultâneas sem deixar estoque negativo`, async () => {
    const results = await Promise.allSettled(
      Array.from({ length: CONCURRENT_REQUESTS }, () =>
        request(app.getHttpServer())
          .post('/api/checkout')
          .set('x-idempotency-key', uuidv4())
          .send({ productId, quantity: 1 }),
      ),
    );

    const responses = results
      .filter((r): r is PromiseFulfilledResult<request.Response> => r.status === 'fulfilled')
      .map((r) => r.value);

    const successes = responses.filter((r) => r.status === 201);
    const failures = responses.filter((r) => r.status !== 201);

    expect(successes.length).toBe(INITIAL_STOCK);
    expect(failures.length).toBe(CONCURRENT_REQUESTS - INITIAL_STOCK);
    failures.forEach((r) => expect(r.status).toBe(409));

    const product = await productRepo.findOne({ where: { id: productId } });
    expect(product!.stock).toBe(0);
  });
});
