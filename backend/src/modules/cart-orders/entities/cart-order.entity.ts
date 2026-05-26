import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { CartOrderItem } from './cart-order-item.entity';

export enum CartOrderStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  CONFIRMED = 'CONFIRMED',
  PARTIAL = 'PARTIAL',
  FAILED = 'FAILED',
}

@Entity('cart_orders')
export class CartOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', default: CartOrderStatus.PENDING })
  status: CartOrderStatus;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  totalPrice: number | null;

  @OneToMany(() => CartOrderItem, (item) => item.cartOrder, { cascade: true })
  items: CartOrderItem[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
