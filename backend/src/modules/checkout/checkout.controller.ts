import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CheckoutService } from './checkout.service';
import { CheckoutDto, checkoutSchema } from './dto/checkout.dto';
import { IdempotencyKey } from '../../shared/decorators/idempotency-key.decorator';
import { ZodValidationPipe } from '../../shared/pipes/zod-validation.pipe';
import { Order } from '../orders/entities/order.entity';

@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  // Pipe aplicado só ao @Body — não ao @IdempotencyKey que tem validação própria
  checkout(
    @Body(new ZodValidationPipe(checkoutSchema)) dto: CheckoutDto,
    @IdempotencyKey() key: string,
  ): Promise<Order> {
    return this.checkoutService.checkout(dto, key);
  }
}
