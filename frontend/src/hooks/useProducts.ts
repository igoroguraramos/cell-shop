import { useQuery } from '@tanstack/react-query';
import { productsService } from '@/services/products.service';

export function useProducts() {
  return useQuery({
    queryKey: ['products'],
    queryFn: productsService.getAll,
    staleTime: 30_000,
  });
}
