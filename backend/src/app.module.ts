import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from './modules/products/entities/product.entity';
import { Order } from './modules/orders/entities/order.entity';
import { ProductsModule } from './modules/products/products.module';
import { OrdersModule } from './modules/orders/orders.module';
import { CheckoutModule } from './modules/checkout/checkout.module';
import { HealthModule } from './modules/health/health.module';
import { SeedModule } from './modules/seed/seed.module';
import { RedisModule } from './infra/redis/redis.module';
import { SqsModule } from './infra/queue/sqs.module';
import { ErpModule } from './lib/erp/erp.module';

@Module({
  imports: [
    // forRootAsync garante que process.env é lido em runtime (necessário para testes E2E)
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'sqlite',
        database: (process.env.DATABASE_URL ?? 'file:./data/dev.db').replace('file:', ''),
        entities: [Product, Order],
        synchronize: true,
        logging: false,
      }),
    }),
    RedisModule,
    SqsModule,
    ErpModule,
    SeedModule,
    ProductsModule,
    OrdersModule,
    CheckoutModule,
    HealthModule,
  ],
})
export class AppModule {}
