import { BadRequestException, createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';

// Extrai e valida o header x-idempotency-key da requisição
export const IdempotencyKey = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const request = ctx.switchToHttp().getRequest<Request>();
  const key = request.headers['x-idempotency-key'];

  if (!key || typeof key !== 'string') {
    throw new BadRequestException({
      error: 'MISSING_IDEMPOTENCY_KEY',
      message: 'Header x-idempotency-key é obrigatório',
    });
  }

  // Validação simples de formato UUID
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(key)) {
    throw new BadRequestException({
      error: 'INVALID_IDEMPOTENCY_KEY',
      message: 'Header x-idempotency-key deve ser um UUID válido',
    });
  }

  return key;
});
