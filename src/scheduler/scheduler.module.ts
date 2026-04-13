import { Module } from '@nestjs/common';
import { QueueModule } from 'src/queue/queue.module';
import { BirthdayScheduler } from './birthday.scheduler';

@Module({
  imports: [QueueModule],
  providers: [BirthdayScheduler],
})
export class SchedulerModule {}
