import { useCartOrders } from '@/hooks/useCartOrders';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import type { CartOrder, CartOrderItem } from '@/types';

const ORDER_STATUS: Record<string, { label: string; className: string }> = {
  CONFIRMED: { label: 'Confirmado', className: 'bg-green-100 text-green-700' },
  PARTIAL:   { label: 'Parcial', className: 'bg-yellow-100 text-yellow-700' },
  PENDING:   { label: 'Aguardando', className: 'bg-gray-100 text-gray-600' },
  PROCESSING:{ label: 'Processando', className: 'bg-blue-100 text-blue-700' },
  FAILED:    { label: 'Falhou', className: 'bg-red-100 text-red-700' },
};

const ITEM_STATUS_ICON: Record<string, string> = {
  CONFIRMED: '✅',
  FAILED: '❌',
  PROCESSING: '🔄',
  PENDING: '⏳',
};

function OrderCard({ order, index }: { order: CartOrder; index: number }) {
  const statusInfo = ORDER_STATUS[order.status] ?? ORDER_STATUS.PENDING;

  return (
    <div className="border border-gray-200 rounded-xl bg-white overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 bg-gray-50">
        <div>
          <p className="font-semibold text-gray-900">Pedido {index}</p>
          <p className="text-xs text-gray-400">
            {new Date(order.createdAt).toLocaleString('pt-BR')}
          </p>
        </div>
        <div className="text-right">
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${statusInfo.className}`}>
            {statusInfo.label}
          </span>
          {order.totalPrice != null && (
            <p className="text-sm font-bold text-gray-900 mt-1">
              R$ {Number(order.totalPrice).toFixed(2)}
            </p>
          )}
        </div>
      </div>

      <div className="divide-y divide-gray-100">
        {order.items.map((item) => (
          <ItemRow key={item.id} item={item} />
        ))}
      </div>
    </div>
  );
}

function ItemRow({ item }: { item: CartOrderItem }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      {item.product?.imageUrl && (
        <img
          src={item.product.imageUrl}
          alt={item.product.name}
          className="w-14 h-14 object-cover rounded-lg shrink-0"
        />
      )}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 truncate">
          {item.product?.name ?? item.productId}
        </p>
        <p className="text-xs text-gray-500 mt-0.5">
          {item.quantity}x
          {item.unitPrice != null &&
            ` · R$ ${(Number(item.unitPrice) * item.quantity).toFixed(2)}`}
        </p>
      </div>
      <span className="shrink-0 text-base">{ITEM_STATUS_ICON[item.status] ?? '⏳'}</span>
    </div>
  );
}

export function Orders() {
  const { cartOrders, isLoading, isError, refetch } = useCartOrders();

  if (isLoading) return <LoadingSpinner text="Carregando pedidos..." />;
  if (isError)
    return (
      <div className="max-w-2xl mx-auto px-4 py-8 text-center">
        <p className="text-red-500 mb-3">Erro ao carregar pedidos.</p>
        <button onClick={() => refetch()} className="text-sm text-blue-600 hover:underline">
          Tentar novamente
        </button>
      </div>
    );

  if (cartOrders.length === 0)
    return (
      <div className="max-w-2xl mx-auto px-4 py-8 text-center text-gray-500">
        Nenhum pedido encontrado.
      </div>
    );

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-900">Pedidos</h1>
        <button onClick={() => refetch()} className="text-sm text-blue-600 hover:underline">
          Atualizar
        </button>
      </div>

      <div className="space-y-4">
        {cartOrders.map((order, i) => (
          <OrderCard key={order.id} order={order} index={i + 1} />
        ))}
      </div>
    </div>
  );
}
