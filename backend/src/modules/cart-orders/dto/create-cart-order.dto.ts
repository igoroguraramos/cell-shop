import { z } from 'zod';

export const createCartOrderItemSchema = z.object({
  productId: z.string().uuid('productId deve ser um UUID válido'),
  quantity: z.number().int().min(1, 'Mínimo 1').max(100, 'Máximo 100'),
  idempotencyKey: z.string().uuid('idempotencyKey deve ser um UUID válido'),
});

export const createCartOrderSchema = z.object({
  items: z
    .array(createCartOrderItemSchema)
    .min(1, 'O carrinho está vazio')
    .max(20, 'Máximo 20 itens por pedido'),
});

export type CreateCartOrderDto = z.infer<typeof createCartOrderSchema>;
