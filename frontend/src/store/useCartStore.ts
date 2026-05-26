import { create } from 'zustand';
import type { Product } from '@/types';

interface CartState {
  selectedProduct: Product | null;
  quantity: number;
  selectProduct: (product: Product) => void;
  setQuantity: (qty: number) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartState>((set) => ({
  selectedProduct: null,
  quantity: 1,
  selectProduct: (product) => set({ selectedProduct: product, quantity: 1 }),
  setQuantity: (qty) => set({ quantity: qty }),
  clearCart: () => set({ selectedProduct: null, quantity: 1 }),
}));
