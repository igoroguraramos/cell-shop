import { Inject, Injectable, Logger } from '@nestjs/common';
import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { Order } from '../../modules/orders/entities/order.entity';
import { SQS_CLIENT } from './sqs.constants';

@Injectable()
export class SqsService {
  private readonly logger = new Logger(SqsService.name);
  private readonly queueUrl = process.env.SQS_QUEUE_URL ?? '';

  constructor(@Inject(SQS_CLIENT) private readonly client: SQSClient) {}

  async sendOrderEvent(order: Order): Promise<void> {
    const payload = {
      eventType: 'order.created',
      orderId: order.id,
      productId: order.productId,
      quantity: order.quantity,
      totalPrice: order.totalPrice,
      status: order.status,
      createdAt: order.createdAt,
    };

    try {
      await this.client.send(
        new SendMessageCommand({
          QueueUrl: this.queueUrl,
          MessageBody: JSON.stringify(payload),
          MessageAttributes: {
            eventType: { DataType: 'String', StringValue: 'order.created' },
          },
        }),
      );
      this.logger.log(`[SQS] Event published for order ${order.id}`);
    } catch (error) {
      // Publicação falhou — logamos mas não bloqueamos o checkout
      this.logger.error({ error, orderId: order.id }, '[SQS] Failed to publish order event');
    }
  }
}
