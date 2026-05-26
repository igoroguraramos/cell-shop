import { Injectable, Logger } from '@nestjs/common';
import { ErpTemporaryException, ErpTimeoutException } from '../../shared/errors/app.exceptions';
import { sleep } from '../../shared/utils/sleep';
import { v4 as uuidv4 } from 'uuid';

interface ErpOrderInput {
  productId: string;
  quantity: number;
}

interface ErpOrderResult {
  erpOrderId: string;
}

/**
 * ERP fake que simula latência e instabilidade de sistemas legados.
 *
 * Comportamento:
 *   - Delay aleatório entre 500ms e 3s (simula integração lenta)
 *   - 10% chance de timeout (ErpTimeoutException — retryable)
 *   - 25% chance de falha temporária (ErpTemporaryException — retryable)
 *   - 65% de sucesso
 */
@Injectable()
export class ErpService {
  private readonly logger = new Logger(ErpService.name);

  async processOrder(input: ErpOrderInput): Promise<ErpOrderResult> {
    const delayMs = this.randomBetween(500, 3_000);
    this.logger.debug({ input, delayMs }, '[ERP] Processing order...');

    await sleep(delayMs);

    const roll = Math.random();

    if (roll < 0.10) {
      this.logger.warn('[ERP] Request timed out (simulated)');
      throw new ErpTimeoutException();
    }

    if (roll < 0.35) {
      this.logger.warn('[ERP] Temporary failure (simulated)');
      throw new ErpTemporaryException('ERP service temporarily unavailable');
    }

    const erpOrderId = `ERP-${uuidv4().substring(0, 8).toUpperCase()}`;
    this.logger.log({ erpOrderId }, '[ERP] Order accepted');

    return { erpOrderId };
  }

  private randomBetween(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }
}
