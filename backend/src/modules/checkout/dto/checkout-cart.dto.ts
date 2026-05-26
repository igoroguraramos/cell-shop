import { z } from 'zod';
import { Order } from '../../orders/entities/order.entity';

export const cartCheckoutItemSchema = z.object({
  productId: z.string().uuid('productId deve ser um UUID válido'),
  quantity: z.number().int().min(1, 'Mínimo 1').max(100, 'Máximo 100'),
  idempotencyKey: z.string().uuid('idempotencyKey deve ser um UUID válido'),
});

export const cartCheckoutSchema = z.object({
  items: z
    .array(cartCheckoutItemSchema)
    .min(1, 'O carrinho está vazio')
    .max(20, 'Máximo 20 itens por pedido'),
});

export type CartCheckoutItemDto = z.infer<typeof cartCheckoutItemSchema>;
export type CartCheckoutDto = z.infer<typeof cartCheckoutSchema>;

export interface CartItemResult {
  productId: string;
  order?: Order;
  error?: {
    code: string;
    message: string;
    retryable: boolean;
  };
}
