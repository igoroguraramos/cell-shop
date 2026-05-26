import { Logger } from '@nestjs/common';
import { sleep } from './sleep';

const logger = new Logger('withRetry');

interface RetryOptions {
  maxAttempts: number;
  baseDelayMs: number;
  label?: string;
}

/**
 * Executa fn com retentativas exponenciais. Só retentra se error.isRetryable === true.
 */
export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions): Promise<T> {
  const { maxAttempts, baseDelayMs, label = 'operation' } = options;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error: unknown) {
      const isRetryable =
        error !== null &&
        typeof error === 'object' &&
        'isRetryable' in error &&
        (error as { isRetryable: unknown }).isRetryable === true;

      const isLastAttempt = attempt === maxAttempts;

      if (!isRetryable || isLastAttempt) throw error;

      const delay = baseDelayMs * Math.pow(2, attempt - 1);
      logger.warn(`[${label}] Attempt ${attempt}/${maxAttempts} failed. Retrying in ${delay}ms...`);
      await sleep(delay);
    }
  }

  // Nunca alcançado por causa do throw acima, mas satisfaz o compilador
  throw new Error('withRetry: unreachable');
}
