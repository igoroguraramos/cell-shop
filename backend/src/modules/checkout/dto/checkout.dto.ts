import { z } from 'zod';

export const checkoutSchema = z.object({
  productId: z.string().uuid({ message: 'productId deve ser um UUID válido' }),
  quantity: z
    .number({ invalid_type_error: 'quantity deve ser um número' })
    .int({ message: 'quantity deve ser um inteiro' })
    .min(1, { message: 'quantity deve ser no mínimo 1' })
    .max(100, { message: 'quantity não pode exceder 100' }),
});

export type CheckoutDto = z.infer<typeof checkoutSchema>;
