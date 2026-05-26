import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useCheckout } from '@/hooks/useCheckout';
import { useCartStore } from '@/store/useCartStore';
import { LoadingSpinner } from './LoadingSpinner';
import { StatusMessage } from './StatusMessage';

const formSchema = z.object({
  quantity: z
    .number({ invalid_type_error: 'Informe uma quantidade' })
    .int()
    .min(1, 'Mínimo 1')
    .max(100, 'Máximo 100'),
});

type FormValues = z.infer<typeof formSchema>;

export function CheckoutForm() {
  const { selectedProduct, quantity, setQuantity, clearCart } = useCartStore();
  const { submit, retry, reset, isPending, order, apiError, canRetry } = useCheckout();

  const {
    register,
    handleSubmit,
    watch,
    reset: resetForm,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { quantity: 1 },
  });

  // Sincroniza o campo do form com o store
  const watchedQty = watch('quantity');
  useEffect(() => {
    if (watchedQty) setQuantity(watchedQty);
  }, [watchedQty, setQuantity]);

  if (!selectedProduct) return null;

  const onSubmit = (values: FormValues) => {
    submit({ productId: selectedProduct.id, quantity: values.quantity });
  };

  const handleRetry = () => {
    retry({ productId: selectedProduct.id, quantity });
  };

  const handleReset = () => {
    reset();
    resetForm();
    clearCart();
  };

  // Se concluiu (sucesso ou erro não-retryable), mostra apenas o status
  if (order || (apiError && !canRetry && apiError.error !== 'RESOURCE_LOCKED')) {
    return (
      <div className="mt-6">
        <StatusMessage order={order} apiError={apiError} onReset={handleReset} />
      </div>
    );
  }

  return (
    <div className="mt-6 border-t pt-6">
      <h2 className="font-semibold text-gray-800 mb-4">
        Comprando: <span className="text-blue-600">{selectedProduct.name}</span>
      </h2>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Quantidade</label>
          <input
            type="number"
            {...register('quantity', { valueAsNumber: true })}
            min={1}
            max={selectedProduct.stock}
            disabled={isPending}
            className="w-24 border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 disabled:opacity-50"
          />
          {errors.quantity && (
            <p className="mt-1 text-xs text-red-600">{errors.quantity.message}</p>
          )}
          <p className="mt-1 text-xs text-gray-400">Disponível: {selectedProduct.stock}</p>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={isPending}
            className="bg-blue-600 text-white px-5 py-2 rounded text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isPending ? 'Processando...' : 'Comprar'}
          </button>

          {isPending && <LoadingSpinner text="Aguardando processamento (pode levar alguns segundos)..." />}
        </div>
      </form>

      {/* Exibe erro com opção de retry quando aplicável */}
      {apiError && (
        <div className="mt-4">
          <StatusMessage
            apiError={apiError}
            onRetry={canRetry ? handleRetry : undefined}
            onReset={handleReset}
          />
        </div>
      )}
    </div>
  );
}
