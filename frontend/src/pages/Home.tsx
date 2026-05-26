import { ProductList } from '@/components/ProductList';
import { CheckoutForm } from '@/components/CheckoutForm';
import { useCartStore } from '@/store/useCartStore';

export function Home() {
  const selectedProduct = useCartStore((s) => s.selectedProduct);

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Cell Shop</h1>
      <p className="text-sm text-gray-500 mb-8">Selecione uma capinha para continuar</p>

      <ProductList />

      {selectedProduct && <CheckoutForm />}
    </div>
  );
}
