import { useProducts } from '@/hooks/useProducts';
import { ProductCard } from './ProductCard';
import { LoadingSpinner } from './LoadingSpinner';
import type { Product } from '@/types';

export function ProductList() {
  const { data: products, isLoading, isError, error } = useProducts();

  if (isLoading) return <LoadingSpinner text="Carregando produtos..." />;

  if (isError) {
    return (
      <p className="text-sm text-red-600">
        Erro ao carregar produtos: {error instanceof Error ? error.message : 'tente novamente'}
      </p>
    );
  }

  if (!products?.length) {
    return <p className="text-sm text-gray-500">Nenhum produto disponível.</p>;
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {products.map((product: Product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
