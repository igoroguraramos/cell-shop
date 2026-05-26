import type { ApiError, Order } from '@/types';

const ERROR_MESSAGES: Record<string, string> = {
  INSUFFICIENT_STOCK: 'Estoque insuficiente para este produto.',
  PRODUCT_NOT_FOUND: 'Produto não encontrado.',
  DUPLICATE_ORDER: 'Este pedido já foi processado.',
  RESOURCE_LOCKED: 'Sistema ocupado. Aguarde um momento e tente novamente.',
  ERP_TEMPORARY: 'Erro temporário no processamento. Você pode tentar novamente.',
  ERP_TIMEOUT: 'O processamento demorou demais. Tente novamente.',
  VALIDATION_ERROR: 'Dados inválidos. Verifique os campos.',
  MISSING_IDEMPOTENCY_KEY: 'Erro interno de sessão. Recarregue a página.',
  NETWORK_ERROR: 'Erro de conexão. Verifique sua internet.',
};

interface Props {
  order?: Order | null;
  apiError?: ApiError | null;
  onRetry?: () => void;
  onReset?: () => void;
}

export function StatusMessage({ order, apiError, onRetry, onReset }: Props) {
  if (order) {
    return (
      <div className="rounded-md bg-green-50 border border-green-200 p-4 space-y-1">
        <p className="font-semibold text-green-800">Compra realizada com sucesso!</p>
        <p className="text-sm text-green-700">Pedido: <code className="font-mono">{order.id}</code></p>
        <p className="text-sm text-green-700">
          Total: <strong>R$ {Number(order.totalPrice).toFixed(2)}</strong>
        </p>
        <button
          onClick={onReset}
          className="mt-2 text-sm text-green-700 underline hover:text-green-900"
        >
          Fazer nova compra
        </button>
      </div>
    );
  }

  if (apiError) {
    const friendlyMessage = ERROR_MESSAGES[apiError.error] ?? apiError.message;
    const isRetryable = ['ERP_TEMPORARY', 'ERP_TIMEOUT', 'RESOURCE_LOCKED'].includes(apiError.error);

    return (
      <div className="rounded-md bg-red-50 border border-red-200 p-4 space-y-2">
        <p className="font-semibold text-red-800">Erro ao processar compra</p>
        <p className="text-sm text-red-700">{friendlyMessage}</p>
        <div className="flex gap-3 pt-1">
          {isRetryable && onRetry && (
            <button
              onClick={onRetry}
              className="text-sm text-red-700 underline hover:text-red-900"
            >
              Tentar novamente
            </button>
          )}
          {onReset && (
            <button
              onClick={onReset}
              className="text-sm text-gray-500 underline hover:text-gray-700"
            >
              Cancelar
            </button>
          )}
        </div>
      </div>
    );
  }

  return null;
}
