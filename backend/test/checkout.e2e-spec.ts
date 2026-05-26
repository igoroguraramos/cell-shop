// Definir antes de qualquer import que use process.env
process.env.DATABASE_URL = 'file:./data/test-checkout.db';
process.env.SQS_QUEUE_URL = '';

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/shared/filters/all-exceptions.filter';
import { RedisService } from '../src/infra/redis/redis.service';
import { ErpService } from '../src/lib/erp/erp.service';
import { SqsService } from '../src/infra/queue/sqs.service';
import { SqsConsumer } from '../src/infra/queue/sqs.consumer';
import { REDIS_CLIENT } from '../src/infra/redis/redis.module';

/**
 * Testes E2E do endpoint POST /api/checkout.
 * SQLite real (em memória via synchronize), Redis/ERP/SQS mockados.
 */

const mockRedisService = {
  getIdempotentResult: jest.fn().mockResolvedValue(null),
  setIdempotentResult: jest.fn().mockResolvedValue(undefined),
  acquireLock: jest.fn().mockResolvedValue(true),
  releaseLock: jest.fn().mockResolvedValue(undefined),
  ping: jest.fn().mockResolvedValue('PONG'),
};

const mockErpService = { processOrder: jest.fn().mockResolvedValue({ erpOrderId: 'ERP-TEST-001' }) };
const mockSqsService = { sendOrderEvent: jest.fn().mockResolvedValue(undefined) };
const mockSqsConsumer = { startPolling: jest.fn() };
const mockRedisClient = { get: jest.fn(), set: jest.fn(), eval: jest.fn(), ping: jest.fn() };

describe('Checkout E2E', () => {
  let app: INestApplication;
  let productId: string;

  beforeAll(async () => {
    // Garante que o diretório existe antes do TypeORM criar o arquivo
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

    const res = await request(app.getHttpServer()).get('/api/products');
    productId = res.body[0]?.id;
  });

  afterAll(async () => {
    await app.close();
    // Limpa o banco de teste
    try { fs.unlinkSync('./data/test-checkout.db'); } catch {}
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockRedisService.getIdempotentResult.mockResolvedValue(null);
    mockRedisService.acquireLock.mockResolvedValue(true);
    mockErpService.processOrder.mockResolvedValue({ erpOrderId: 'ERP-TEST-001' });
  });

  it('GET /api/health deve retornar status ok', async () => {
    const res = await request(app.getHttpServer()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /api/products deve retornar lista de produtos', async () => {
    const res = await request(app.getHttpServer()).get('/api/products');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0]).toMatchObject({ id: expect.any(String), name: expect.any(String) });
  });

  it('POST /api/checkout deve criar pedido com sucesso (201)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/checkout')
      .set('x-idempotency-key', uuidv4())
      .send({ productId, quantity: 1 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: expect.any(String), productId, quantity: 1, status: 'CONFIRMED' });
  });

  it('POST /api/checkout sem x-idempotency-key deve retornar 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/checkout')
      .send({ productId, quantity: 1 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('MISSING_IDEMPOTENCY_KEY');
  });

  it('POST /api/checkout com quantity inválida deve retornar 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/checkout')
      .set('x-idempotency-key', uuidv4())
      .send({ productId, quantity: -1 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('POST /api/checkout com productId inválido deve retornar 404', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/checkout')
      .set('x-idempotency-key', uuidv4())
      .send({ productId: uuidv4(), quantity: 1 });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('PRODUCT_NOT_FOUND');
  });

  it('POST /api/checkout deve retornar 409 quando estoque é insuficiente', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/checkout')
      .set('x-idempotency-key', uuidv4())
      .send({ productId, quantity: 9999 });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('INSUFFICIENT_STOCK');
  });

  it('POST /api/checkout deve retornar 503 quando lock não é adquirido', async () => {
    mockRedisService.acquireLock.mockResolvedValueOnce(false);

    const res = await request(app.getHttpServer())
      .post('/api/checkout')
      .set('x-idempotency-key', uuidv4())
      .send({ productId, quantity: 1 });

    expect(res.status).toBe(503);
    expect(res.body.error).toBe('RESOURCE_LOCKED');
  });

  it('POST /api/checkout idempotente deve retornar resultado cacheado', async () => {
    const cachedOrder = { id: 'cached-order-id', status: 'CONFIRMED' };
    mockRedisService.getIdempotentResult.mockResolvedValueOnce(cachedOrder);

    const res = await request(app.getHttpServer())
      .post('/api/checkout')
      .set('x-idempotency-key', uuidv4())
      .send({ productId, quantity: 1 });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('cached-order-id');
    expect(mockErpService.processOrder).not.toHaveBeenCalled();
  });
});
