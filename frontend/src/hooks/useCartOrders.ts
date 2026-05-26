import { useQuery } from '@tanstack/react-query';
import { cartOrdersService } from '@/services/cart-orders.service';

export function useCartOrders() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['cart-orders'],
    queryFn: cartOrdersService.findAll,
    staleTime: 0,
  });

  return { cartOrders: data ?? [], isLoading, isError, refetch };
}
