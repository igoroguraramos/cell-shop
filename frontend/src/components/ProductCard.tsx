import type { Product } from '@/types';

interface Props {
  product: Product;
  isSelected: boolean;
  onSelect: (product: Product) => void;
}

export function ProductCard({ product, isSelected, onSelect }: Props) {
  const outOfStock = product.stock === 0;

  return (
    <button
      onClick={() => !outOfStock && onSelect(product)}
      disabled={outOfStock}
      data-testid="product-card"
      className={[
        'w-full text-left border rounded-lg p-4 transition-all',
        isSelected ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-300' : 'border-gray-200 hover:border-gray-400',
        outOfStock ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
      ].join(' ')}
    >
      <div className="flex justify-between items-start">
        <div>
          <p className="font-medium text-gray-900">{product.name}</p>
          <p className="text-sm text-gray-500 mt-1">
            Estoque: {outOfStock ? <span className="text-red-500 font-medium">Esgotado</span> : product.stock}
          </p>
        </div>
        <span className="font-semibold text-gray-800">R$ {Number(product.price).toFixed(2)}</span>
      </div>
    </button>
  );
}
