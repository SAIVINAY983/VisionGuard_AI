import { Global, Module } from '@nestjs/common';
import { DetectionModule } from '../detection/detection.module';
import { ViolationModule } from '../violation/violation.module';
import { KafkaConsumerService } from './kafka.service';

@Global()
@Module({
  imports: [DetectionModule, ViolationModule],
  providers: [KafkaConsumerService],
  exports: [KafkaConsumerService],
})
export class KafkaModule {}
