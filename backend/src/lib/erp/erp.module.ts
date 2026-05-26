import { Global, Module } from '@nestjs/common';
import { ErpService } from './erp.service';

@Global()
@Module({
  providers: [ErpService],
  exports: [ErpService],
})
export class ErpModule {}
