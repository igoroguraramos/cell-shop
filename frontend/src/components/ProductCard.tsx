import { useState } from 'react';
import { useCartStore } from '@/store/useCartStore';
import type { Product } from '@/types';

function ProductImage({ src, alt, name }: { src: string | null; alt: string; name: string }) {
  const [imgError, setImgError] = useState(false);

  const colors = [
    'bg-blue-100 text-blue-400',
    'bg-teal-100 text-teal-400',
    'bg-orange-100 text-orange-400',
    'bg-purple-100 text-purple-400',
    'bg-green-100 text-green-400',
    'bg-rose-100 text-rose-400',
  ];
  const colorClass = colors[name.charCodeAt(0) % colors.length];

  if (!src || imgError) {
    return (
      <div className={`w-full h-40 flex items-center justify-center ${colorClass}`}>
        <span className="text-5xl">📱</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className="w-full h-40 object-cover"
      loading="lazy"
      onError={() => setImgError(true)}
    />
  );
}

interface Props {
  product: Product;
}

export function ProductCard({ product }: Props) {
  const { items, addItem } = useCartStore();
  const outOfStock = product.stock === 0;
  const cartItem = items.find((i) => i.product.id === product.id);
  const inCart = !!cartItem;

  return (
    <div
      data-testid="product-card"
      className={[
        'border rounded-lg overflow-hidden flex flex-col bg-white transition-all',
        outOfStock ? 'opacity-60' : '',
        inCart
          ? 'border-blue-400 ring-2 ring-blue-200'
          : 'border-gray-200 hover:border-gray-300 hover:shadow-sm',
      ].join(' ')}
    >
      <ProductImage src={product.imageUrl} alt={product.name} name={product.name} />

      <div className="p-3 flex flex-col gap-2 flex-1">
        <div className="flex-1">
          <p className="font-medium text-gray-900 text-sm leading-tight">{product.name}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            {outOfStock ? (
              <span className="text-red-500 font-medium">Esgotado</span>
            ) : (
              `${product.stock} em estoque`
            )}
          </p>
        </div>

        <div className="flex items-center justify-between">
          <span className="font-bold text-gray-900">
            R$ {Number(product.price).toFixed(2)}
          </span>
          {inCart && (
            <span className="text-xs text-blue-600 font-medium bg-blue-50 px-2 py-0.5 rounded-full">
              {cartItem.quantity}x
            </span>
          )}
        </div>

        <button
          onClick={() => !outOfStock && addItem(product)}
          disabled={outOfStock}
          className={[
            'w-full text-sm font-medium py-2 rounded transition-colors',
            outOfStock
              ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
              : inCart
                ? 'bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-300'
                : 'bg-blue-600 text-white hover:bg-blue-700',
          ].join(' ')}
        >
          {outOfStock ? 'Esgotado' : inCart ? '+ Adicionar mais' : 'Adicionar ao carrinho'}
        </button>
      </div>
    </div>
  );
}
