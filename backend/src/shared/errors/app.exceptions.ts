import { ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';

export class InsufficientStockException extends ConflictException {
  constructor() {
    super({ error: 'INSUFFICIENT_STOCK', message: 'Estoque insuficiente para este produto' });
  }
}

export class DuplicateOrderException extends ConflictException {
  constructor() {
    super({ error: 'DUPLICATE_ORDER', message: 'Pedido já processado com esta chave de idempotência' });
  }
}

export class ResourceLockedException extends ServiceUnavailableException {
  constructor() {
    super({ error: 'RESOURCE_LOCKED', message: 'Recurso temporariamente bloqueado, tente novamente' });
  }
}

export class ProductNotFoundException extends NotFoundException {
  constructor(id: string) {
    super({ error: 'PRODUCT_NOT_FOUND', message: `Produto ${id} não encontrado` });
  }
}

export class OrderNotFoundException extends NotFoundException {
  constructor(id: string) {
    super({ error: 'ORDER_NOT_FOUND', message: `Pedido ${id} não encontrado` });
  }
}

// ERP exceptions — marcadas como retryable para o withRetry
export class ErpTemporaryException extends ServiceUnavailableException {
  readonly isRetryable = true;

  constructor(message = 'ERP service temporarily unavailable') {
    super({ error: 'ERP_TEMPORARY', message });
  }
}

export class ErpTimeoutException extends ServiceUnavailableException {
  readonly isRetryable = true;

  constructor() {
    super({ error: 'ERP_TIMEOUT', message: 'ERP request timed out' });
  }
}
