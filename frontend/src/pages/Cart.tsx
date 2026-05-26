import { useNavigate } from 'react-router-dom';
import { useCartStore } from '@/store/useCartStore';
import { useCreateCartOrder } from '@/hooks/useCreateCartOrder';

export function Cart() {
  const navigate = useNavigate();
  const { items, removeItem, updateQuantity, clearCart, getTotalPrice } = useCartStore();
  const { createOrder, isLoading, apiError } = useCreateCartOrder();

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <p className="text-5xl mb-4">🛒</p>
        <p className="text-gray-600 font-medium mb-1">Seu carrinho está vazio</p>
        <p className="text-sm text-gray-400 mb-6">Adicione produtos para continuar</p>
        <button
          onClick={() => navigate('/')}
          className="bg-blue-600 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          Ver produtos
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-900">
          Carrinho ({items.length} {items.length === 1 ? 'item' : 'itens'})
        </h1>
        <button
          onClick={clearCart}
          disabled={isLoading}
          className="text-sm text-red-500 hover:text-red-700 disabled:opacity-40"
        >
          Limpar tudo
        </button>
      </div>

      <div className="space-y-3 mb-6">
        {items.map((item) => (
          <div key={item.product.id} className="border border-gray-200 rounded-lg overflow-hidden bg-white">
            <div className="flex items-center gap-3 p-3">
              {item.product.imageUrl && (
                <img
                  src={item.product.imageUrl}
                  alt={item.product.name}
                  className="w-16 h-16 object-cover rounded shrink-0"
                />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-900 text-sm truncate">{item.product.name}</p>
                <p className="text-xs text-gray-500">
                  R$ {Number(item.product.price).toFixed(2)} / un
                </p>
              </div>
              <button
                onClick={() => removeItem(item.product.id)}
                disabled={isLoading}
                className="text-xs text-gray-400 hover:text-red-500 disabled:opacity-40 shrink-0"
              >
                Remover
              </button>
            </div>

            <div className="border-t border-gray-100 px-3 py-2 flex items-center justify-between bg-gray-50">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                  disabled={item.quantity <= 1 || isLoading}
                  className="w-7 h-7 rounded border border-gray-300 bg-white text-sm font-medium hover:bg-gray-100 disabled:opacity-40"
                >
                  −
                </button>
                <span className="w-8 text-center text-sm font-semibold">{item.quantity}</span>
                <button
                  onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                  disabled={item.quantity >= item.product.stock || isLoading}
                  className="w-7 h-7 rounded border border-gray-300 bg-white text-sm font-medium hover:bg-gray-100 disabled:opacity-40"
                >
                  +
                </button>
              </div>
              <span className="font-semibold text-gray-900 text-sm">
                R$ {(Number(item.product.price) * item.quantity).toFixed(2)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Resumo + botão */}
      <div className="border border-gray-200 rounded-lg p-4 bg-white">
        <div className="flex justify-between text-sm text-gray-600 mb-1">
          <span>{items.reduce((s, i) => s + i.quantity, 0)} itens</span>
          <span>R$ {getTotalPrice().toFixed(2)}</span>
        </div>
        <div className="flex justify-between font-bold text-gray-900 text-base border-t pt-2 mt-2">
          <span>Total estimado</span>
          <span>R$ {getTotalPrice().toFixed(2)}</span>
        </div>
        <p className="text-xs text-gray-400 mt-1">
          O valor final é confirmado após processamento no ERP.
        </p>

        <button
          onClick={createOrder}
          disabled={isLoading}
          className="w-full mt-4 bg-blue-600 text-white py-3 rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isLoading
            ? 'Enviando pedido...'
            : `Finalizar compra · R$ ${getTotalPrice().toFixed(2)}`}
        </button>

        {apiError && (
          <p className="mt-2 text-xs text-red-600 text-center">{apiError.message}</p>
        )}
      </div>
    </div>
  );
}
