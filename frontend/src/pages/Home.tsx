import { ProductCard } from '@/components/ProductCard';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { useProducts } from '@/hooks/useProducts';

export function Home() {
  const { data: products = [], isLoading, isError } = useProducts();

  if (isLoading) return <LoadingSpinner text="Carregando produtos..." />;
  if (isError)
    return <p className="text-center text-red-500 py-10">Erro ao carregar produtos.</p>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-xl font-bold text-gray-900 mb-1">Capinhas disponíveis</h1>
      <p className="text-sm text-gray-500 mb-6">
        Adicione itens ao carrinho e finalize seu pedido.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </div>
  );
}
