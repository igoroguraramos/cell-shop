import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useCartOrderStatus } from '@/hooks/useCartOrderStatus';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import type { CartOrderItem, CartOrderStatus } from '@/types';

const ITEM_STATUS_ICON: Record<string, string> = {
  PENDING: '⏳',
  PROCESSING: '🔄',
  CONFIRMED: '✅',
  FAILED: '❌',
};

const ITEM_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Aguardando',
  PROCESSING: 'Processando ERP...',
  CONFIRMED: 'Confirmado',
  FAILED: 'Falhou',
};

const ERROR_LABEL: Record<string, string> = {
  INSUFFICIENT_STOCK: 'Estoque insuficiente',
  PRODUCT_NOT_FOUND: 'Produto não encontrado',
  RESOURCE_LOCKED: 'Recurso bloqueado — tente novamente',
  ERP_TEMPORARY: 'Falha temporária no ERP',
  ERP_TIMEOUT: 'Timeout no ERP',
  UNKNOWN: 'Erro inesperado',
};

const ORDER_STATUS_CONFIG: Record<CartOrderStatus, { label: string; className: string }> = {
  PENDING: { label: 'Aguardando início', className: 'text-gray-600' },
  PROCESSING: { label: 'Processando pedido...', className: 'text-blue-600' },
  CONFIRMED: { label: 'Pedido confirmado!', className: 'text-green-600' },
  PARTIAL: { label: 'Pedido parcial — alguns itens falharam', className: 'text-yellow-600' },
  FAILED: { label: 'Pedido falhou', className: 'text-red-600' },
};

function ItemRow({ item }: { item: CartOrderItem }) {
  const isActive = item.status === 'PROCESSING';
  const confirmed = item.status === 'CONFIRMED';
  const failed = item.status === 'FAILED';

  return (
    <div
      className={[
        'border rounded-lg overflow-hidden transition-all',
        confirmed ? 'border-green-300 bg-green-50' : failed ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-white',
      ].join(' ')}
    >
      <div className="flex items-center gap-3 p-3">
        {item.product?.imageUrl && (
          <img
            src={item.product.imageUrl}
            alt={item.product?.name}
            className="w-14 h-14 object-cover rounded shrink-0"
          />
        )}

        <div className="flex-1 min-w-0">
          <p className="font-medium text-gray-900 text-sm truncate">
            {item.product?.name ?? item.productId}
          </p>
          <p className="text-xs text-gray-500 mt-0.5">
            {item.quantity}x
            {item.unitPrice != null &&
              ` · R$ ${(Number(item.unitPrice) * item.quantity).toFixed(2)}`}
          </p>
          {item.erpOrderId && (
            <p className="text-xs text-gray-400 font-mono mt-0.5">{item.erpOrderId}</p>
          )}
          {item.errorCode && (
            <p className="text-xs text-red-500 mt-0.5">
              {ERROR_LABEL[item.errorCode] ?? item.errorCode}
            </p>
          )}
        </div>

        <div className="shrink-0 text-right">
          <span className="text-lg">{ITEM_STATUS_ICON[item.status]}</span>
          <p className={`text-xs mt-0.5 ${isActive ? 'text-blue-500 animate-pulse' : 'text-gray-500'}`}>
            {ITEM_STATUS_LABEL[item.status]}
          </p>
        </div>
      </div>
    </div>
  );
}

export function CartOrderStatus() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: cartOrder, isLoading, isError } = useCartOrderStatus(id!);

  useEffect(() => {
    if (!cartOrder) return;
    if (['CONFIRMED', 'PARTIAL', 'FAILED'].includes(cartOrder.status)) {
      const timer = setTimeout(() => navigate('/orders'), 1500);
      return () => clearTimeout(timer);
    }
  }, [cartOrder?.status, navigate]);

  if (isLoading && !cartOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <LoadingSpinner text="Carregando pedido..." />
      </div>
    );
  }

  if (isError || !cartOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8 text-center">
        <p className="text-red-500 mb-3">Pedido não encontrado.</p>
        <button onClick={() => navigate('/')} className="text-blue-600 text-sm hover:underline">
          Voltar ao início
        </button>
      </div>
    );
  }

  const config = ORDER_STATUS_CONFIG[cartOrder.status];
  const isTerminal = ['CONFIRMED', 'PARTIAL', 'FAILED'].includes(cartOrder.status);
  const isProcessing = ['PENDING', 'PROCESSING'].includes(cartOrder.status);

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      {/* Cabeçalho do pedido */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          {isProcessing && <span className="animate-spin text-lg">🔄</span>}
          <h1 className={`text-xl font-bold ${config.className}`}>{config.label}</h1>
        </div>
        <p className="text-xs text-gray-400 font-mono">{cartOrder.id}</p>
        <p className="text-xs text-gray-400">
          {new Date(cartOrder.createdAt).toLocaleString('pt-BR')}
        </p>
        {isProcessing && (
          <p className="text-sm text-gray-500 mt-2">
            Atualizando automaticamente a cada 2 segundos...
          </p>
        )}
      </div>

      {/* Lista de itens com status individual */}
      <div className="space-y-2 mb-6">
        {cartOrder.items.map((item) => (
          <ItemRow key={item.id} item={item} />
        ))}
      </div>

      {/* Total */}
      {cartOrder.totalPrice != null && (
        <div className="border border-gray-200 rounded-lg p-4 bg-white mb-6">
          <div className="flex justify-between font-bold text-gray-900">
            <span>Total confirmado</span>
            <span>R$ {Number(cartOrder.totalPrice).toFixed(2)}</span>
          </div>
        </div>
      )}

      {/* Ações */}
      {isTerminal && (
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => navigate('/orders')}
            className="bg-blue-600 text-white px-5 py-2 rounded text-sm font-medium hover:bg-blue-700"
          >
            Ver todos os pedidos
          </button>
          <button
            onClick={() => navigate('/')}
            className="text-gray-500 px-5 py-2 rounded text-sm hover:text-gray-800 hover:bg-gray-100"
          >
            Continuar comprando
          </button>
        </div>
      )}
    </div>
  );
}
