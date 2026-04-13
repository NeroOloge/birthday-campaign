import { Module } from '@nestjs/common';
import { BirthdayProducer } from './birthday.producer';
import { BirthdayConsumer } from './birthday.consumer';
import { BullModule } from '@nestjs/bullmq';
import { BIRTHDAY_QUEUE } from './queue.constants';
import { RecommendationModule } from 'src/recommendation/recommendation.module';
import { DiscountModule } from 'src/discount/discount.module';
import { EmailModule } from 'src/email/email.module';

@Module({
  imports: [
    BullModule.registerQueue({ name: BIRTHDAY_QUEUE }),
    RecommendationModule,
    DiscountModule,
    EmailModule,
  ],
  providers: [BirthdayProducer, BirthdayConsumer],
  exports: [BirthdayProducer],
})
export class QueueModule {}
