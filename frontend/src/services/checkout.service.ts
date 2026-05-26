import { api } from './api';
import type { CheckoutPayload, Order } from '@/types';

export const checkoutService = {
  checkout: async (payload: CheckoutPayload, idempotencyKey: string): Promise<Order> => {
    const { data } = await api.post<Order>('/checkout', payload, {
      headers: { 'x-idempotency-key': idempotencyKey },
    });
    return data;
  },
};
