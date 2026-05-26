import { api } from './api';
import type { CartCheckoutItem, CartOrder } from '@/types';

export const cartOrdersService = {
  findAll: async (): Promise<CartOrder[]> => {
    const { data } = await api.get<CartOrder[]>('/cart-orders');
    return data;
  },

  create: async (items: CartCheckoutItem[]): Promise<CartOrder> => {
    const { data } = await api.post<CartOrder>('/cart-orders', { items });
    return data;
  },

  findOne: async (id: string): Promise<CartOrder> => {
    const { data } = await api.get<CartOrder>(`/cart-orders/${id}`);
    return data;
  },
};
