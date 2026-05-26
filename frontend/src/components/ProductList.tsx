import { useProducts } from '@/hooks/useProducts';
import { useCartStore } from '@/store/useCartStore';
import { ProductCard } from './ProductCard';
import { LoadingSpinner } from './LoadingSpinner';
import type { Product } from '@/types';

export function ProductList() {
  const { data: products, isLoading, isError, error } = useProducts();
  const { selectedProduct, selectProduct } = useCartStore();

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
    <div className="space-y-3">
      {products.map((product: Product) => (
        <ProductCard
          key={product.id}
          product={product}
          isSelected={selectedProduct?.id === product.id}
          onSelect={selectProduct}
        />
      ))}
    </div>
  );
}
