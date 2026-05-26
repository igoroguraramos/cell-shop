import { useQuery } from '@tanstack/react-query';
import { cartOrdersService } from '@/services/cart-orders.service';
import type { CartOrderStatus } from '@/types';

const TERMINAL_STATUSES: CartOrderStatus[] = ['CONFIRMED', 'PARTIAL', 'FAILED'];

export function useCartOrderStatus(id: string) {
  return useQuery({
    queryKey: ['cart-orders', id],
    queryFn: () => cartOrdersService.findOne(id),
    // Para de fazer polling quando o status é final
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status && TERMINAL_STATUSES.includes(status)) return false;
      return 2_000; // Consulta a cada 2s enquanto PENDING ou PROCESSING
    },
    staleTime: 0,
  });
}
