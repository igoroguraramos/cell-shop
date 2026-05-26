import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from './modules/products/entities/product.entity';
import { Order } from './modules/orders/entities/order.entity';
import { CartOrder } from './modules/cart-orders/entities/cart-order.entity';
import { CartOrderItem } from './modules/cart-orders/entities/cart-order-item.entity';
import { ProductsModule } from './modules/products/products.module';
import { OrdersModule } from './modules/orders/orders.module';
import { CheckoutModule } from './modules/checkout/checkout.module';
import { CartOrdersModule } from './modules/cart-orders/cart-orders.module';
import { HealthModule } from './modules/health/health.module';
import { SeedModule } from './modules/seed/seed.module';
import { RedisModule } from './infra/redis/redis.module';
import { SqsModule } from './infra/queue/sqs.module';
import { ErpModule } from './lib/erp/erp.module';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'sqlite',
        database: (process.env.DATABASE_URL ?? 'file:./data/dev.db').replace('file:', ''),
        entities: [Product, Order, CartOrder, CartOrderItem],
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
    CartOrdersModule,
    HealthModule,
  ],
})
export class AppModule {}
