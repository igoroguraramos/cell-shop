import { Injectable, Logger } from '@nestjs/common';
import { ErpTemporaryException, ErpTimeoutException } from '../../shared/errors/app.exceptions';

interface ErpOrderInput {
  productId: string;
  quantity: number;
}

interface ErpOrderResult {
  erpOrderId: string;
}

/**
 * Integração com o serviço ERP externo (http://erp-mock:3002).
 *
 * O ERP mock simula um sistema legado instável:
 *   - Delay aleatório entre 500ms e 3s
 *   - 10% chance de timeout (504 → ErpTimeoutException, retryable)
 *   - 25% chance de falha temporária (503 → ErpTemporaryException, retryable)
 *   - 65% de sucesso
 *
 * O CheckoutService envolve esta chamada com withRetry (até 3 tentativas, backoff exponencial).
 */
@Injectable()
export class ErpService {
  private readonly logger = new Logger(ErpService.name);
  private readonly erpUrl = process.env.ERP_URL ?? 'http://erp-mock:3002';

  async processOrder(input: ErpOrderInput): Promise<ErpOrderResult> {
    this.logger.debug({ input, erpUrl: this.erpUrl }, '[ERP] Sending order to external ERP...');

    let response: Response;

    try {
      response = await fetch(`${this.erpUrl}/process`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        // AbortSignal.timeout disponível no Node 18+ — aborta a requisição HTTP caso o ERP
        // demore mais de 6s (o mock pode demorar até 3s de delay + processamento)
        signal: AbortSignal.timeout(6_000),
      });
    } catch (err: unknown) {
      const error = err as Error;
      this.logger.warn({ message: error.message }, '[ERP] Network error or timeout');
      if (error.name === 'TimeoutError' || error.name === 'AbortError') {
        throw new ErpTimeoutException();
      }
      throw new ErpTemporaryException('ERP service unreachable');
    }

    if (response.status === 504) {
      this.logger.warn('[ERP] Timeout reported by ERP');
      throw new ErpTimeoutException();
    }

    if (response.status === 503) {
      this.logger.warn('[ERP] Temporary failure reported by ERP');
      throw new ErpTemporaryException('ERP service temporarily unavailable');
    }

    if (!response.ok) {
      this.logger.warn({ status: response.status }, '[ERP] Unexpected HTTP error from ERP');
      throw new ErpTemporaryException(`ERP returned unexpected status ${response.status}`);
    }

    const result = (await response.json()) as ErpOrderResult;
    this.logger.log({ erpOrderId: result.erpOrderId }, '[ERP] Order accepted by external ERP');
    return result;
  }
}
