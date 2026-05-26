import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CartOrder } from './entities/cart-order.entity';
import { CartOrderItem } from './entities/cart-order-item.entity';
import { Product } from '../products/entities/product.entity';
import { CartOrdersController } from './cart-orders.controller';
import { CartOrdersService } from './cart-orders.service';

@Module({
  imports: [TypeOrmModule.forFeature([CartOrder, CartOrderItem, Product])],
  controllers: [CartOrdersController],
  providers: [CartOrdersService],
})
export class CartOrdersModule {}
