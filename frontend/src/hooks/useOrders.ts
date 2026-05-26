import { useQuery } from '@tanstack/react-query';
import { ordersService } from '@/services/orders.service';

export function useOrders() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['orders'],
    queryFn: ordersService.findAll,
    staleTime: 0,
  });

  return { orders: data ?? [], isLoading, isError, refetch };
}
