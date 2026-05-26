import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { CartOrdersService } from './cart-orders.service';
import { CartOrder } from './entities/cart-order.entity';
import { CreateCartOrderDto, createCartOrderSchema } from './dto/create-cart-order.dto';
import { ZodValidationPipe } from '../../shared/pipes/zod-validation.pipe';

@Controller('cart-orders')
export class CartOrdersController {
  constructor(private readonly cartOrdersService: CartOrdersService) {}

  /**
   * Cria um pedido de carrinho e inicia o processamento em background.
   * Retorna 202 Accepted com o CartOrder em status PENDING.
   * O cliente deve fazer polling em GET /cart-orders/:id até status final.
   */
  @Get()
  findAll(): Promise<CartOrder[]> {
    return this.cartOrdersService.findAll();
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  create(
    @Body(new ZodValidationPipe(createCartOrderSchema)) dto: CreateCartOrderDto,
  ): Promise<CartOrder> {
    return this.cartOrdersService.create(dto);
  }

  /**
   * Retorna o estado atual do pedido.
   * Status possíveis: PENDING | PROCESSING | CONFIRMED | PARTIAL | FAILED
   */
  @Get(':id')
  findOne(@Param('id') id: string): Promise<CartOrder> {
    return this.cartOrdersService.findOne(id);
  }
}
