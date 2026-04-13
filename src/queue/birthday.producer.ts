// queue/birthday.producer.ts

import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { BIRTHDAY_QUEUE, JobName } from './queue.constants';
import { BirthdayEmailJob } from './jobs/birthday-email.job';

@Injectable()
export class BirthdayProducer {
  private readonly logger = new Logger(BirthdayProducer.name);

  constructor(
    @InjectQueue(BIRTHDAY_QUEUE)
    private readonly birthdayQueue: Queue,
  ) {}

  async enqueueBirthdayEmail(payload: BirthdayEmailJob): Promise<void> {
    await this.birthdayQueue.add(JobName.SEND_BIRTHDAY_EMAIL, payload, {
      attempts: 3, // retry up to 3 times on failure
      backoff: {
        type: 'exponential',
        delay: 5000, // 5s → 25s → 125s
      },
      removeOnComplete: true, // keep Redis clean
      removeOnFail: false, // keep failed jobs for inspection
      jobId: `birthday-${payload.customerId}-${payload.campaignYear}`,
      // ↑ Idempotency key — BullMQ won't add a duplicate jobId
    });

    this.logger.log(
      `Enqueued birthday job for customer ${payload.customerId}, year ${payload.campaignYear}`,
    );
  }
}
