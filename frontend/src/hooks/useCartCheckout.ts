import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { checkoutService } from '@/services/checkout.service';
import { useCartStore } from '@/store/useCartStore';
import { extractApiError } from '@/services/api';
import type { CartItemResult } from '@/types';

export function useCartCheckout() {
  const queryClient = useQueryClient();
  const { items, clearCart } = useCartStore();
  const [results, setResults] = useState<CartItemResult[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDone, setIsDone] = useState(false);

  const processCart = async () => {
    if (items.length === 0 || isProcessing) return;

    setIsProcessing(true);
    setIsDone(false);
    setResults([]);

    try {
      const cartItems = items.map((i) => ({
        productId: i.product.id,
        quantity: i.quantity,
        idempotencyKey: i.idempotencyKey,
      }));

      const response = await checkoutService.checkoutCart(cartItems);
      setResults(response);

      const allSucceeded = response.every((r) => r.order);
      if (allSucceeded) clearCart();

      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    } catch (err: unknown) {
      // Erro de rede ou validação global — trata como falha de todos os itens
      const apiError = extractApiError(err);
      const fallback: CartItemResult[] = items.map((i) => ({
        productId: i.product.id,
        error: { code: apiError.error, message: apiError.message, retryable: false },
      }));
      setResults(fallback);
    } finally {
      setIsProcessing(false);
      setIsDone(true);
    }
  };

  const reset = () => {
    setResults([]);
    setIsDone(false);
  };

  const allSucceeded = isDone && results.length > 0 && results.every((r) => r.order);
  const hasErrors = isDone && results.some((r) => r.error);

  return { processCart, results, isProcessing, isDone, allSucceeded, hasErrors, reset };
}
