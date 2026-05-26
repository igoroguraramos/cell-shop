import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { cartOrdersService } from '@/services/cart-orders.service';
import { useCartStore } from '@/store/useCartStore';
import { extractApiError } from '@/services/api';
import type { ApiError } from '@/types';

export function useCreateCartOrder() {
  const navigate = useNavigate();
  const { items, clearCart } = useCartStore();

  const mutation = useMutation({
    mutationFn: () => {
      const cartItems = items.map((i) => ({
        productId: i.product.id,
        quantity: i.quantity,
        idempotencyKey: i.idempotencyKey,
      }));
      return cartOrdersService.create(cartItems);
    },
    onSuccess: (cartOrder) => {
      clearCart();
      navigate(`/cart-orders/${cartOrder.id}`);
    },
  });

  const apiError: ApiError | null = mutation.error
    ? extractApiError(mutation.error)
    : null;

  return {
    createOrder: () => mutation.mutate(),
    isLoading: mutation.isPending,
    apiError,
  };
}
