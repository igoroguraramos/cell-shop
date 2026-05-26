import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  DeleteMessageCommand,
  Message,
  ReceiveMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { SQS_CLIENT } from './sqs.constants';
import { sleep } from '../../shared/utils/sleep';

@Injectable()
export class SqsConsumer {
  private readonly logger = new Logger(SqsConsumer.name);
  private readonly queueUrl = process.env.SQS_QUEUE_URL ?? '';
  private running = false;

  constructor(@Inject(SQS_CLIENT) private readonly client: SQSClient) {}

  startPolling(): void {
    if (!this.queueUrl) {
      this.logger.warn('[Consumer] SQS_QUEUE_URL not set — skipping polling');
      return;
    }
    this.running = true;
    this.poll();
    this.logger.log('[Consumer] SQS polling started');
  }

  stopPolling(): void {
    this.running = false;
  }

  private async poll(): Promise<void> {
    while (this.running) {
      try {
        const response = await this.client.send(
          new ReceiveMessageCommand({
            QueueUrl: this.queueUrl,
            MaxNumberOfMessages: 10,
            WaitTimeSeconds: 5, // long polling
          }),
        );

        const messages = response.Messages ?? [];
        await Promise.all(messages.map((msg) => this.processMessage(msg)));
      } catch (error) {
        this.logger.error({ error }, '[Consumer] Poll error — retrying in 5s');
        await sleep(5_000);
      }
    }
  }

  private async processMessage(message: Message): Promise<void> {
    try {
      const body = JSON.parse(message.Body ?? '{}');
      this.logger.log({ body }, `[Consumer] Processing event: ${body.eventType ?? 'unknown'}`);

      // Simula processamento (ERP interno, envio de email, etc.)
      await sleep(200);

      await this.client.send(
        new DeleteMessageCommand({
          QueueUrl: this.queueUrl,
          ReceiptHandle: message.ReceiptHandle!,
        }),
      );

      this.logger.log(`[Consumer] Message ${message.MessageId} processed and deleted`);
    } catch (error) {
      this.logger.error({ error, messageId: message.MessageId }, '[Consumer] Failed to process message');
    }
  }
}
