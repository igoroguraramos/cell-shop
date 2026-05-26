import { Global, Module, OnModuleInit } from '@nestjs/common';
import { SqsService } from './sqs.service';
import { SqsConsumer } from './sqs.consumer';
import { SQSClient } from '@aws-sdk/client-sqs';
import { SQS_CLIENT } from './sqs.constants';

export { SQS_CLIENT } from './sqs.constants';

@Global()
@Module({
  providers: [
    {
      provide: SQS_CLIENT,
      useFactory: () =>
        new SQSClient({
          region: process.env.AWS_REGION ?? 'us-east-1',
          endpoint: process.env.AWS_ENDPOINT_URL,
          credentials: {
            accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? 'test',
            secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? 'test',
          },
        }),
    },
    SqsService,
    SqsConsumer,
  ],
  exports: [SqsService],
})
export class SqsModule implements OnModuleInit {
  constructor(private readonly consumer: SqsConsumer) {}

  onModuleInit() {
    this.consumer.startPolling();
  }
}
