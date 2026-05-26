import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { checkoutService } from '@/services/checkout.service';
import { extractApiError } from '@/services/api';
import type { ApiError, CheckoutPayload, Order } from '@/types';

interface CheckoutState {
  order: Order | null;
  apiError: ApiError | null;
  canRetry: boolean;
}

/**
 * Hook que gerencia o fluxo de checkout com idempotência e suporte a retry.
 *
 * A chave de idempotência é gerada uma vez por "sessão de compra" e reutilizada
 * em retentativas, garantindo que o backend processe o pedido apenas uma vez.
 */
export function useCheckout() {
  const queryClient = useQueryClient();
  // A ref mantém a mesma chave entre renders e retries
  const idempotencyKeyRef = useRef<string>(uuidv4());

  const [state, setState] = useState<CheckoutState>({
    order: null,
    apiError: null,
    canRetry: false,
  });

  const mutation = useMutation({
    mutationFn: (payload: CheckoutPayload) =>
      checkoutService.checkout(payload, idempotencyKeyRef.current),

    onSuccess: (order) => {
      setState({ order, apiError: null, canRetry: false });
      // Invalida a lista de produtos para atualizar o estoque exibido
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },

    onError: (error) => {
      const apiError = extractApiError(error);

      // Erros temporários permitem retry com a mesma chave de idempotência
      const canRetry = ['ERP_TEMPORARY', 'ERP_TIMEOUT', 'RESOURCE_LOCKED'].includes(apiError.error);

      setState({ order: null, apiError, canRetry });
    },
  });

  const submit = (payload: CheckoutPayload) => mutation.mutate(payload);

  const retry = (payload: CheckoutPayload) => {
    // Mantém a mesma chave — se o pedido foi criado no backend mas a resposta se perdeu,
    // o resultado cacheado no Redis é retornado automaticamente
    mutation.mutate(payload);
  };

  const reset = () => {
    // Nova tentativa com produto diferente gera nova chave
    idempotencyKeyRef.current = uuidv4();
    setState({ order: null, apiError: null, canRetry: false });
    mutation.reset();
  };

  return {
    submit,
    retry,
    reset,
    isPending: mutation.isPending,
    order: state.order,
    apiError: state.apiError,
    canRetry: state.canRetry,
  };
}
