import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { CartOrder } from './cart-order.entity';
import { Product } from '../../products/entities/product.entity';

export enum CartOrderItemStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  CONFIRMED = 'CONFIRMED',
  FAILED = 'FAILED',
}

@Entity('cart_order_items')
export class CartOrderItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  cartOrderId: string;

  @ManyToOne(() => CartOrder, (co) => co.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'cartOrderId' })
  cartOrder: CartOrder;

  @Column()
  productId: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'productId' })
  product: Product;

  @Column('int')
  quantity: number;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  unitPrice: number | null;

  @Column({ type: 'varchar', default: CartOrderItemStatus.PENDING })
  status: CartOrderItemStatus;

  @Column({ nullable: true, type: 'varchar' })
  errorCode: string | null;

  @Column({ nullable: true, type: 'varchar' })
  erpOrderId: string | null;

  @Column({ unique: true })
  idempotencyKey: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
