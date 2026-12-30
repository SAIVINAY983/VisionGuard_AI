import { Global, Module } from '@nestjs/common';
import { ViolationsGateway } from './violations.gateway';

@Global()
@Module({
  providers: [ViolationsGateway],
  exports: [ViolationsGateway],
})
export class WebsocketModule {}
